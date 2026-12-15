# Imported 3D characters (GLB → native Ink Studio scene meshes)

**Do not rebuild a GLB character out of splats or hand-painted face sprites.** Splat clouds lose faces (features land on
sub-pixel grids and turn to mush) and hand-painted sprites stop looking like the model. Ink Studio already has a native
pipeline for real meshes with textures in a pixel-art world: **`KIT.sceneMeshes`** (indexed triangles + an indexed-pigment
texture, rendered depth-tested with the splats and resolved through the scene palette + dither). A 2.5M-triangle Tripo GLB
becomes a crisp, faithful 40k-triangle pixel character that reads exactly like the source art.

Verified on Elderglen's Mira & Bram (`examples/elderglen/tools/*`, `cast.js`, `tavern.js`).

---

## 1. Pipeline at a glance

```
GLB ──decode──▶ raw arrays ──▶ cell+UV-chart pre-collapse ──▶ Ink QEM simplify ──▶ SceneMeshes + palette atlas
     decode_glb.mjs            prep_cast_mesh.py                simplify_cast.mjs       build_ink_cast.py
```

1. **Decode** the GLB (meshopt or not) to `pos.f32 / norm.f32 / uv.f32 / idx.u32` + the baseColor image
   (`tools/decode_glb.mjs`, uses `src/vendor/meshoptimizer/meshopt_decoder.mjs`).
2. **Split characters & pre-collapse** (`tools/prep_cast_mesh.py`). A Tripo GLB can hold two characters in one mesh and
   millions of triangles — far above Ink's QEM limits (≤ 260k vertices, ≤ 500k triangles input). Collapse each character
   onto `CELL`-sized cells (e.g. 0.009 world units on a 2.0-tall character) **per UV chart**:
   - find UV charts first (union-find over triangles joined across edges whose corner UVs agree);
   - cluster key = (position cell, chart) → one vertex per pair, position/UV = mean of members;
   - drop degenerate triangles, deduplicate index triples, keep only referenced vertices.
   Typical result: 2.45M tris → ~145k tris / 81k verts, 422 charts, in ~20 s of NumPy. Emit Ink's `ink-studio/uv-mesh`
   JSON (`{format, version:1, points, triangles, uvs}` where `uvs[face] = [[u,v],[u,v],[u,v]]`).
3. **Ink QEM simplify** (`tools/simplify_cast.mjs`): call the engine's own seam-locking quadric simplifier:

   ```js
   const studio = require('./index.js'); const QEM = studio.load().KIT.procedural.geometry.simplifyQEM;
   const res = QEM({ points, triangles, uvs }, { target: 20000, preserveBoundary: true });
   // → { status, points, triangles, uvs (per-corner, vertex-UVs stay consistent), sourceFaces, pointMap, work }
   ```

   With UV seams locked and `minNormal` protection it often stops at `status: 'constrained'` (~40k tris from 145k) —
   that is fine: well under the scene-mesh budget (250k tris/mesh, 500k/scene) and edges are ~1 cm on a 2 m character.
   ~14–17 s per character.
4. **Pack the character** (`tools/build_ink_cast.py`):
   - **Indexed pigment atlas**: downsample the GLB baseColor (4096²) to `TEXRES²` (512² is plenty: the game art grid is
     47 px per world unit at 640×360, 94 at 720p) with area averaging (PIL `BOX`), then map every texel to the nearest
     swatch of the scene's 30-swatch **cast palette** (weighted RGB distance, optional saturation lock). Store as
     `{width, height, indices: Uint8Array, palette: [0xRRGGBB…]}`. 512² = 262 kB raw, 350 kB base64 — shared by both leads.
   - **Geometry**: quantize positions to uint16 over the character bbox, UVs to uint16, indices uint16 (verts < 65536).
     Total ≈ 0.85 MB base64 for two 27–29k-vertex characters (vs 34 MB GLB). Decode to typed arrays in the browser.
5. **Create the scene mesh** at scene build time (`cast.js: makeInkActor`):

   ```js
   const mesh = KIT.sceneMeshes.create({
     id: 'actor-mira', positions, uvs, indices,
     materials: [{ id: 'mira-pigment', texture: { width, height, indices, palette },
                   mipmaps: { ambient: 1, protectCoverage: 0.06 } /* semantic mipmaps: default on for indexed pigment */ }]
   });
   // B.finish({ ..., meshes: [mira.mesh, bram.mesh] })
   ```

   - Positions/UVs/indices are **flat typed arrays**; UV (0,0) is the **upper-left** texel center (matches glTF/Texture).
   - `mipmaps: { ambient: 1 }` keeps the pigment unlit (pure palette colours from the GLB texture); lower `ambient`
     (0.25–0.5) + `light:[…]` adds baked directional shading. Indexed pigment mips vote by covered area and keep exact
     palette swatches, so minification stays clean instead of sparkling.
   - Keep the total scene palette at 64 swatches (34 env + 30 cast). The renderer's final palette resolve + dither
     (0.3–0.34) still applies to the mesh, so it grains and hue-shifts exactly like the room around it.
6. **Animate by skinning + `SceneMeshes.pose`** (see §3).

---

## 2. Character space & model facts (Tripo two-character GLB)

- Local axes of the GLB: Y up, **+X = facing direction**, Z = width; both characters stand side-by-side along Z.
  Mapping to world: `X = -localZ`, `Y = localY`, `Z = localX` (a proper rotation, winding preserved) → faces +Z.
- Normalise: scale so height = 2.0, feet at Y = 0, spine on X = 0, Z centred on the torso band median.
- Split by `pos.localZ > 0` (one character) vs `< 0` (the other); skip the handful of triangles with mixed side.
- Per-vertex UV is consistent after chart-preserving collapse + QEM (verify max corner-vs-vertex UV diff = 0) → one UV
  per vertex for `SceneMeshes.create`. (If you pass per-corner different UVs, split vertices instead.)
- At 640×360 with the tavern camera (47 px/unit) a character is ~94–120 art px tall; at 1280×720 the same mesh renders
  2× sharper with no change.

---

## 3. Rigid-part skinning of a mesh (puppet without tags)

`KIT.puppet` only deforms splat rows. For a mesh actor reuse the same pose channels and apply them yourself:

1. In the scene's `W.anim` pose callback (inside `attachCast`'s `pose(t, dt)`), compute per actor the channels
   `{x, z, rootY, yaw, lean, roll, armLx, armLz, armRx, armRz, legL, legR, headX, headY, headZ, armDrop}`.
   Rotation convention: **R = Rx(rot[0]) · Ry(rot[1]) · Rz(rot[2])** (degrees) — same as `K.deform.euler`/puppet `rot`.
2. Precompute per-vertex weights once (`inkWeight`): `part[i] ∈ {0 root, 1 head, 2 armL, 3 armR, 4 legL, 5 legR}` and a
   weight `w[i]`. Zones blend smoothly (smoothstep) so cloth stretches instead of tearing:
   - arms: tapered capsule shoulder→hand, weight fades in with `s*x` (0.205→0.30) and `t` (−0.10→0.02);
   - head/hair: ramp across the neck (`y` 1.555→1.635); scarf below stays with root;
   - legs: below the tunic hem (`y` 0.87→0.70) and within radial distance of the leg axes; skirt/apron stay on root.
3. Matrices: `A_root = R`, `t_root = [x, rootY, z]`. For each limb `p` about its pivot `pv`:
   `L_p = euler(rot_p)`, `A_p = R·L_p`, `t_p = R·(pv − L_p·pv) + t_root`.
   Per vertex: `v' = (1−w)(A_root v + t_root) + w(A_p v + t_p)`; then **`SM.pose(mesh, posedFloat32Array)`**
   (length = vertices×3, same order) + `mesh.revision` handled inside `pose`.
4. Hide inactive mesh actors by posing them far below the room (y = −80) instead of removing them; `W.direct(list)`
   should also park them, and set **`W.castDriven = true` whenever mesh actors exist** so the stage keeps calling
   `world.anim.update` even when nobody is present (otherwise a hidden "!" splat part stays visible).
5. In the app stage (`stageFrame`), force a full redraw every frame while ink actors exist — the splat-row
   `changedRows` optimisation only tracks splat rows, not posed meshes.

### Bone-splat gotchas (rage "!" mark)

- A tiny free-floating splat part (e.g. the "!" over a provoked actor) still makes sense beside a mesh actor. Make it a
  **parentless puppet part** with pivot at the mark centre and set its pose `pos = [x, rootY + bob, z]` (do not bake rest
  offsets into it).
- **CPU frustum culling reads rest positions** and would cull a far-away boned mark: bake the mark at character space
  (near the room) and, if the world has no `moving` rows, set `W.moving = Int32Array.of(ids[0])` to stand the opaque cull
  down. With no stage/moving splats this is the difference between the mark rendering and vanishing.
- The **first `renderer.render` call** after creating a renderer can draw bone-driven rows with a stale bone buffer
  (one-frame glitch; fine in animation loops). Single-shot preview harnesses should render twice before grabbing the PNG.

---

## 4. Budgets & packaging

| | GLB | Ink asset (per character) |
|---|---|---|
| Triangles | 4.99M (2 chars) | ~38–41k |
| Vertices | 2.58M | ~27–29k |
| Texture | 4096² JPG | shared 512² indexed (1 byte/texel), 30-colour palette |
| JS payload | 34 MB | ~1.7 MB base64 total |

- `SceneMeshes` limits: 250k triangles/mesh, 64 materials, 2048² texture atlas (indexed pigment ≤ 1024²), 32 meshes and
  500k triangles per scene.
- Decode cost at load ≈ 0.3 s; `create()` + semantic mip chain ≈ a few ms.
- `ink_cast.js` layout used by Elderglen: `{ pal, texW, texH, tex: b64(indices), mira: { nv, nt, idxType, pos, uv, idx }, bram: … }`
  with `EGInkCast.get(id)` returning `{ points, uvs, indices, tex, pal, w, h }` as typed arrays.

---

## 5. Elderglen wiring (reference)

- `cast.js`: `INK_RIGS` (pivots + armDrop), `makeInkActor(K, id)`, `inkWeight`, `inkPose`, `inkHide`, `sculptInkMark`,
  `attachCast` (accepts `sceneCfg.inkActors`).
- `tavern.js`: `withCast` builds mesh actors for Mira & Bram (+ procedural splat puppets only for the other requested
  actors), passes `meshes` to `B.finish`, hands `inkActors` to `attachCast`; patrol paths `MIRA_PATH` / `BRAM_PATH` are
  authored in **screen-visible floor space** (compute projections with a proper pinhole camera:
  `eye = target + dist·[cos(pitch)sin(yaw), sin(pitch), cos(pitch)cos(yaw)]`, `f = norm(target−eye)`,
  `r = norm(f×up)`, `u = r×f`, `x = 0.5 + 0.5·(rel·r)/(d·tan(fov/2)·aspect)`, `y = 0.5 − 0.5·(rel·u)/(d·tan(fov/2))`).
- `square.js`: same pattern (mesh Mira & Bram, splat puppets for everyone else).
- `chartest.js`: isolate one character (`scene:'chartest'`, `opts {char, pose: idle|walk|serve|work|angry, t, yaw, cam}`).
- Rebuild assets: `python3 tools/decode_glb.mjs` → `python3 tools/prep_cast_mesh.py /tmp/eg/glb /tmp/eg/meshwork` →
  `node tools/simplify_cast.mjs /tmp/eg/meshwork 20000` → `python3 tools/build_ink_cast.py /tmp/eg/meshwork /tmp/eg/glb ../assets/ink_cast.js`.
