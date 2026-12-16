---
name: ink-studio-pixel-3d
description: "Author crisp, richly detailed dark-fantasy pixel-art 3D scenes in Ink Studio (splat sculpting + per-pixel material patterns + baked lights + painted SpriteSurface faces) and iterate them fast at 1280x720 through headless Chrome/Metal WebGL. Use when building or fixing Ink Studio interiors, exteriors, dioramas, hubs, props, palettes, pixel lighting, or when a scene looks blobby/soapy/muddy/duotone and needs to become clean retro pixel art."
---

# Ink Studio Pixel-Art 3D Scene Craft

A complete, battle-tested workflow for building Ink Studio 3D scenes that render as **crisp retro pixel art** (etched dark-fantasy mood, multi-hue palette, painted detail, real light pools) — and for diagnosing and fixing renders that come out blobby, soapy, muddy or duotone.

Read `references/tavern.reference.js` first if you want one complete, working, high-quality scene to copy patterns from. It is the canon for this skill.

---

## 0. The one-paragraph mental model

Ink Studio draws a 3D world of **splats** (soft discs laid on solids) to an **art grid** and then resolves each art pixel to a palette swatch with optional dithering. Two things make it look like crisp pixel art instead of soap bubbles:

1. **The art grid is the WebGL canvas buffer.** Render at a low resolution (e.g. **640×360**) and enlarge nearest-neighbour to the delivery size (e.g. 1280×720, 2×). Never render 1280×720 directly to the buffer if you want pixel art.
2. **Per-pixel materials** (`S.pixel = true` + `S.pixelSize(N)` + `look: { pixel: true }` + `K.pixel.*` pattern materials). Each splat only carries a ramp + lit value + pattern reference; the renderer colours **every art pixel** from the pattern at that exact surface point, so bricks/planks/shingles get whole 1-pixel joints and flat lit bands even when the splats themselves are 2–3× bigger than a pixel.

Everything else (palette ramps, `rf` hue zones, `S.lights`, `SpriteSurface` paintings, dither) is craft on top of those two facts.

---

## 1. Non-negotiable rules (learned the hard way)

| # | Rule | Why |
|---|------|-----|
| 1 | Deliver **1280×720** previews from a **640×360** art buffer (`art: 2`), nearest upscaled. | 2 px blocks read as crisp retro detail; 1 px mosaic looks noisy, 3 px loses small props. |
| 2 | `S.pixel = true; S.pixelSize(H);` right after creating the sculptor, **before** building geometry. `look: { pixel: true }` in `B.finish`. | Without these, patterns are not resolved per pixel and shapes turn into soft dabs. |
| 3 | `H = Math.round((artH / 2) / (dist * Math.tan(fov / 2)))` (art px per world unit at the camera target). Also set `detail: H`. | Makes `K.pixel` pattern sizes (in px) and `res` math predictable; `detail` is metadata/fallback in WebGL, `S.pixelSize` is what matters. |
| 4 | Never use `look.tone` (duotone stipple) — the user rejected it. Never rely on `look.ink` in WebGL (not applied automatically). No raw `--colored` smoothing. | Duotone collapses the palette; ink is CPU/CLI-only. |
| 5 | Build the palette deliberately: **34 env swatches (0..33) + 30 cast swatches (34..63) = 64**, the WebGL resolve limit. Each material gets a **hue-shifted dark→light ramp** through that shared palette. | Palette resolve picks the nearest swatch + dither; arbitrary many swatches just produce gradient soup and mud. |
| 6 | Warm light pools + cool shadow zones are made by **baked `S.lights` (brightness) + `rf` zone ramps (hue)**. | Baked `t` selects the ramp step; `rf(x,y,z)` returns a warm or cool ramp per position. Fire light alone cannot turn indigo into amber unless the ramp contains warm steps. |
| 7 | Keep `rf` cool zones **small and local** (e.g. radius ~2.6 around a window) so they never touch hero stone (hearth piers). | A cool-zone circle crossing a fire-lit wall creates blue/white "icy" bricks next to amber ones. |
| 8 | Large surfaces get **coarse splat `res`** (≈ 2–3× the world size of one pixel); only props smaller than ~0.3 world units need fine `res`. | Per-pixel materials decouple crispness from splat density. 500–800k splats build in ~20–30 s and render in <1 s at 640×360. Uncontrolled `res: 0.016` on big shapes balloons to millions. |
| 9 | Painted `SpriteSurface` faces need a **unique `id`** and **clearance ≥ ~0.08 world units** in front of the splat surface (splat discs poke through closer than that). | Duplicate ids throw; too-close faces render as garbled z-fighting. |
| 10 | Match painted region resolution to world size: `wPx = worldW * H`, `hPx = worldH * H`. | Otherwise pixel art gets stretched/smeared. |
| 11 | Emissive materials use **single-entry** ramps: `{ r: [idx], em: true }` (multi-entry ramps resolve to the last colour anyway). Object ids like `'hearth-fire'`, `'candle-flame'` connect them to `emissiveFinishes`. | Predictable colour + valid finish selection. |
| 12 | After every render, **zoom-crop ×2 nearest** into focal areas (crest, hearth, tables, bar, window) and inspect. Never judge from the full frame alone. | Blobbly props, clipped hero elements and broken text only show up when zoomed. |
| 13 | Never leave a focal element cut by the frame edge (crest, window, chandelier, signs). Compute its projected screen position from the camera formula before placing it. | The camera is fixed; placement must be computed, not guessed. |

---

## 2. The iteration loop (fast WebGL previews)

Workflow used to build the tavern in ~10 iterations at ~25–40 s each:

```sh
# 1. Static server from the ink-studio checkout root (once)
cd <ink-studio-repo>
/usr/local/bin/python3 -m http.server 8799 --bind 127.0.0.1 &

# 2. Shot list (output is always 1280x720; art:2 renders 640x360 then upscales nearest)
cat > /tmp/eg/shots.json <<'EOF'
[{"name":"my_scene","scene":"tavern","t":1.3,"actors":[],"art":2}]
EOF

# 3. Render through headless Chrome + Metal (Playwright from Python 3.12)
/Library/Frameworks/Python.framework/Versions/3.12/bin/python3 preview.py \
  --w 1280 --h 720 --outdir /tmp/eg --shots-file /tmp/eg/shots.json
# → my_scene: /tmp/eg/my_scene.png 1280x720 (art 640x360) | splats N | build Xms | frame Yms | compat {"issues": []}

# 4. Zoom crops for craft review
/Library/Frameworks/Python.framework/Versions/3.12/bin/python3 - <<'EOF'
from PIL import Image
im = Image.open('/tmp/eg/my_scene.png')
for name, box in [('crest',(360,10,760,230)), ('hearth',(360,230,740,500))]:
    c = im.crop(box); c.resize((c.width*2, c.height*2), Image.NEAREST).save(f'/tmp/eg/crop_{name}.png')
EOF
```

`scripts/preview.py` + `scripts/preview.template.html` are the harness (copy them into `examples/<project>/` and point the `<script>` tags at your scene modules). Key points:
- `runPreview(o)` sets `canvas.width = W/art`, `canvas.height = H/art`, builds the scene, calls `renderer.render(world, { width: AW, height: AH, time, dither, camera, fov, colored: false })`, returns the PNG from `canvas.toDataURL()`.
- Python enlarges the PNG to `W×H` with `Image.NEAREST` when `art > 1`.
- Pass `actors: []` for environment-only renders; pass `cam`/`dither`/`look`/`detail` overrides per shot.
- Browser globals: `KIT`, `makeBuilder`, `makeSculpt`, `PixelLook`, `SpriteSurface`, `TexturedSurface` are top-level lexical globals of `dist/ink-studio.browser.js` (in a module script reference them by bare name with `typeof X !== 'undefined'`; they are **not** on `window`). Pass them into your scene factory: `{ KIT, makeBuilder, makeSculpt, PixelLook, SpriteSurface, TexturedSurface }`.
- If Chrome ever reports `Ink Studio WebGL context is lost`, just rerun; it is transient.

---

## 3. Scene construction recipe (step by step)

### Step 1 — Decide the picture before the geometry
1. Pick a **focal hierarchy**: one hero light source (hearth / moon / forge) + 1–2 secondary accents (bar candles, window, lantern). Everything else is quiet dark.
2. Fix frame + camera:
   `cam = { target, dist, yaw, pitch, fov }` with `fov` in **radians**.
   Eye position: `eye = target + dist * [cos(pitch)*sin(yaw), sin(pitch), cos(pitch)*cos(yaw)]`.
   Forward azimuth ≈ `atan2(eye.x - target.x, eye.z - target.z)` measured from −Z toward +X.
   Projection test for any point `P`: `rel = P - eye`; `az = atan2(rel.x, -rel.z)`; screen fraction `x = 0.5 + (az - forwardAz) / (2 * hfov/2)`; `elev = atan2(rel.y, hypot(rel.x, rel.z)) + pitch`; `yFromTop = 0.5 - elev / vfov`. `halfH = atan(tan(fov/2) * aspect)`.
   Use this to place crest/window/chandelier inside the frame and to size the room (visible width at the back wall ≈ `2 * distToWall * tan(fov/2) * aspect`).
3. Sketch the **zone map** on paper: room box, wall openings, hero piece, secondary furniture, foreground darkeners.

### Step 2 — Palette (34 swatches) + ramps
Use the tavern palette as the default for dark-fantasy night scenes (`references/palette-and-lighting.md` has the full table and ready-made ramps):
- 0–7 ink/indigo/navy/slate/steel/moon-blue/cold-white
- 8–14 umber → oak → pale wood
- 15–17 bronze/brass/gold light
- 18–21 wine/crimson/bright crimson
- 22–28 ember/burnt orange/flame/orange/amber/light amber/pale flame
- 29–32 green black/deep green/bottle green/bright leaf
- 33 bone/parchment

Ramps concatenate steps from one family, dark→light, **monotonic in luminance**. Typical:
`STONE_W=[0,1,2,9,10,11,12,12,13,14]`, `STONE_C=[0,1,2,3,3,4,5,6]`, `WOOD_W=[0,1,8,9,10,11,12,13,14]`, `IRON=[0,1,2,2,3,4,8,9]`, `PEWTER=[0,1,8,9,10,3,4,5]`, `BRASS=[8,9,10,11,15,16,17]`, `RED=[0,1,8,18,19,20,21,26]`, `GREEN=[0,1,29,30,31,32,33]`, `AMBER=[8,9,22,23,24,25,26,27]`, `BONE=[1,2,9,10,11,12,13,14,33,28]`.
Rule: **top step must not be near-white** unless it is a flame/glint, or close lights blow surfaces to white.

### Step 3 — Materials
```js
const wallStone = Object.assign(PIX.masonry({ r: STONE_W, joint: 2, stone: [14, 7], vary: 0.32, seed: 7 }),
                                { rf: (x, y, z) => isCool(x, y, z) ? STONE_C : STONE_W });
const floorPlanks = Object.assign(PIX.planks({ r: WOOD_F, width: 12, along: 'z', seed: 11 }), { rf: floorRF });
const oak = { r: WOOD_W };                       // small props / legs / trims: plain ramps are fine
const ember = { r: [24], em: true };             // single-entry emissive
```
- Use `K.pixel.masonry / planks / tiles / thatch / lawn / water` for ALL large patterned surfaces (GPU per-pixel patterns).
- Plain `{ r: [...] }` is fine for small props, trims, metal fittings, cloth patches, emissive cores.
- `rf(x,y,z) -> ramp` chooses a ramp per bake point (hue zones).
- `g` = secondary ramp used where local point light is strong (`pl > 0.8*v`); `top` = material for upward faces; `mod` = ±t noise; `s` = sunlit ramp. (See `references/pixel-kit-api.md`.)
- **Do not** invent material keys (`rf/mod` are real; `cellAt` is only for custom `K.pixel.*`-style materials). Custom `tex` callbacks are evaluated at dab centres in WebGL — not per pixel — so don't rely on them for crisp patterns; use `K.pixel.*` or `SpriteSurface`.

### Step 4 — Lights
```js
S.sun = V.norm([-0.35, 0.85, 0.42]); S.sunK = 0.045; S.amb = 0.08; S.sky = 0.04; S.aoK = 0.3;
const L = (p, r, s, sh) => S.lights.push({ p, r, s, sh: !!sh });
L([HX, 1.35, -3.0], 7.8, 1.95, true);   // hero key with SDF shadows
L([HX, 1.05, -3.4], 3.0, 0.6);          // ember fill
L([candle], 3.4, 1.0);                  // local candle pool
L([-4.9, 3.1, WZ], 3.9, 0.42);          // cool window fill
L([-4.4, 0.5, WZ+0.3], 2.7, 0.5);       // cool moon pool on the floor (inside the cool rf zone!)
```
- `t = amb + sky*(0.5+0.5*ny) + sunK*max(nd·L,0) + Σ light falloff` → ramp index `floor(t*len)`.
- Ambient ~0.075–0.085 for night interiors (far surfaces land on index 0–2, near-black). Lighting a surface to `t≈0.45–0.9` walks it up to warm ochre/gold.
- One shadow-casting hero light (`sh:true`) is enough; it is costly at bake.
- Add `emissiveFinishes` in `B.finish` for flame cores/spills/glow (object ids must match primitive `objectId`s); keep it subtle — baked lights do the heavy lifting.

### Step 5 — Geometry
- Shell: thin boxes for floor/walls/ceiling with pattern materials; coarser `res` (0.05–0.07 for a room at H≈47).
- Hero piece: break into pieces that create real recesses (chimney piers + upper breast + firebox back + lintel) rather than pasting a decal.
- Furniture & props: use the prop helpers in `references/tavern.reference.js` (barrel, crate, tankard/mug, jug, bottle, dishCandle, candlestick, stool, lantern, bench, tables) — straight-sided lathes read as objects; bulging lathes read as bread/potatoes.
- Foreground darkeners at frame corners (barrels/crates) frame the image.
- Splat budget: after building, watch the reported `splats N`. Target ≤ ~800k for a room. If over: raise `res` on the biggest boxes first (`floor`, `walls`, `ceil`, chimney), cut hidden/duplicate layers, simplify tiny detail parts.

### Step 6 — Painted faces (`SpriteSurface`)
For glass with moons/tracery/rain, heraldry/crests, banners with swallowtails, tapestries, doors, signs: paint exact pixel art. Full guide in `references/sprite-surface-painting.md`. Essentials:
```js
const atlas = SpriteSurface.make(1024);
const reg = atlas.reserve(wPx, hPx, (x, y) => ENV[idx] /* 24-bit int */ | undefined /* cutout */);
atlas.faceRegion(originBottomLeft, rightVector, upVector, reg, { id: 'unique-id' });
// ... B.finish({ spriteSurfaces: atlas.finish() })
```
- Region paint coords: `x` right, `y` **down** from the top row; `undefined` = transparent cutout.
- Face basis: `right` and `up` are full edge vectors from origin (bottom-left of the texture as seen by a viewer in front of it). For a back wall facing +Z: `origin=[xLeft,yBottom,zFace]`, `right=[W,0,0]`, `up=[0,H,0]`. For the left wall (faces +X): viewer sees +Z on their left → `origin=[xFace,yBottom,zLeft]` with `zLeft` the larger z, `right=[0,0,-W]`, `up=[0,H,0]`.
- Faces are unlit textures: paint the lighting in (windows are self-lit; heraldry uses the warm/cool palette directly). Dither with `hs(x,y,seed)` thresholds, not white noise.
- Keep painted edges inside the region and the face clear of splats by ≥0.08.

### Step 7 — Finish
```js
const W = B.finish({
  cam: { target: [-0.05, 1.82, -1.85], dist: 6.9, yaw: -0.2, pitch: 0.09, sway: 0, fov: 56 * DEG },
  detail: H, radius: 10.5, dither: 0.34,
  look: { pixel: true },
  spriteSurfaces: atlas.finish(),
  atmosphere: [ K.atmosphere.fog({...}), K.atmosphere.shaft({...}) ],
  volumeQuality: { scale: 4, steps: 12 },
  emissiveFinishes: [ /* hearth, chandelier, candles, lantern, moon, spirit */ ]
});
```
- `dither` (world / render option) is the palette-resolve dither amount: `0` = flat cel clusters; `0.08–0.12` subtle; `0.28–0.36` grainy etched look (tavern = 0.34); `>0.5` noisy.
- `radius` is the splat footprint scale at finish (room ~10).
- `detail: H` matches `S.pixelSize(H)`.

---

## 4. Diagnostics: symptom → cause → fix

| Symptom | Cause | Fix |
|---|---|---|
| Soft blobs / "soapy" washes, no crisp edges | Rendered at full 1280×720 buffer and/or no `S.pixel` pipeline | Render at 640×360 (`art: 2`) and enable `S.pixel`/`S.pixelSize`/`look.pixel` + `K.pixel.*` materials |
| Large 3-px+ pixel blocks but still blobby shapes | Art grid too coarse (art 4+) or splat `res` too large on props | `art: 2`; lower `res` on props (< 0.025), use per-pixel patterns for big surfaces |
| Muddy brown/teal mush, only 2 hues | Palette/swatches collapse to few colours; ramps jump hue mid-luminance; dithering across blue↔brown | Rework ramps to monotonic luminance; use `rf` hue zones; keep transition steps dark and low-saturation |
| Blue/white "icy" bricks next to warm bricks | Cool `rf` zone radius reaches fire-lit geometry; or cool ramp ends in bright moon-blue/white | Shrink/move `COOL` zones; cap cool ramp at mid steps; remove 33/28 from stone ramps |
| Big circular warm pool with hard edge | `rf` zone boundary or single light falloff too tight | Let ramp brightness (`S.lights`) do most of falloff; keep `rf` zones out of hero areas |
| Washed-out white surfaces near fire | Ramp top steps are near-white; light strength too high | End stone/wood ramps at 13/14; cut light `s`; raise cool/low steps instead |
| Painted window/crest garbled or striped | Face too close to splats (z-fight) or duplicate `id` (throws) or wrong aspect (region px ≠ world × H) | Move face ≥0.08 in front; unique ids; size regions `world * H` |
| Text/sign pokes through face | Same as above | Same |
| Blobby tankards/jugs look like boulders | Bulging lathe profiles + bright/cool metallic ramp | Straight/tapered profiles with rim torus + handle; `PEWTER=[0,1,8,9,10,3,4,5]`; keep props small/clear |
| Splat count > 1.2M / build > 45 s | Small `res` on big boxes (especially fire lathes, walls, floor, ceiling, long pipes) | Raise `res` on the largest areas first; thin slabs; fewer hidden faces; target 500–800k |
| Chandelier/shelf blob at frame corner | Object centre outside frame / overlapping hero | Reproject with camera formula; move it; simplify hub/spokes |
| Focal element clipped by frame | Placed by eye without projection math | Use Step 1 projection formula |
| `compat.issues` non-empty / palette warning | >64 swatches or unsupported look feature | Keep palette total ≤64 (env 34 + cast 30); avoid `tone`; treat `look.ink` as CLI-only |
| `SpriteSurface is not defined` | Reading `window.SpriteSurface` (bundle exposes lexical globals, not window props) | Use `typeof SpriteSurface !== 'undefined' ? SpriteSurface : undefined` and pass via the kit object |

---

## 5. Quality bar & review checklist

Use `references/quality-checklist.md` after every significant edit. The short version:

**Composition** — focal point unambiguous; hero + secondary lights; frame corners dark; nothing focal clipped; eye leads to the hero; foreground/mid/background layers read.
**Palette & light** — ≥4 hue families visible (indigo, amber/gold, crimson, green/emerald, bone); deepest darks near-black; warm pools and cool shadow zones; no muddy in-between speckle; hue-shifted ramps.
**Craft (zoom ×2)** — brick joints/plank seams are 1-px crisp; dither grain looks intentional; painted art reads (moon, crest, text, banners); props have clean silhouettes (no bread-blobs); no z-fighting/poke-through; emissive cores sit inside dark frames.
**Tech** — 1280×720 delivered from 640×360 art (2× nearest); **splats 100–150k including up to five characters**; **locked 60 FPS at 720p**; poster unfolding while the world bakes + live reveal; dragging never freezes fire/cast; `compat.issues: []`; no console errors; cast excluded / `actors: []` when doing environment-only work. See `references/character-animation.md`.

---

## 6. Imported 3D characters (GLB → native Ink Studio scene meshes)

Never rebuild an imported character out of splats or hand-paint its face into a sprite — it will not look like the model. Use Ink Studio's native mesh path instead (`references/imported-characters.md` has the full recipe):

1. Decode the GLB → split by character → pre-collapse each character per UV chart onto a small cell grid (must get under QEM's 260k verts / 500k tris input limit) → run **`KIT.procedural.geometry.simplifyQEM({points, triangles, uvs}, {target, preserveBoundary:true})`** (Ink's own seam-locking simplifier; 2.5M → ~40k tris, ~15 s).
2. Bake the baseColor atlas into an **indexed pigment texture**: downsample to 512², map texels to the 30-swatch cast palette (scene palette stays 34 env + 30 cast = 64).
3. Create **`KIT.sceneMeshes.create({positions, uvs, indices, materials:[{texture:{width,height,indices,palette}, mipmaps:{ambient:1, protectCoverage:0.06}}]})`**, pass `meshes:[…]` to `B.finish`. Meshes depth-test with splats and resolve through the same palette + dither, so the imported character grains and hue-shifts like the room.
4. Animate with `KIT.sceneMeshes.pose(mesh, posedFloat32Array)` (skinning weights for root/head/arms/legs, same Euler `Rx·Ry·Rz` channels as the splat puppet) inside the world's `anim` pose callback; force full redraws while posed meshes exist.
5. Gotchas: UV (0,0) is top-left; positions/UVs/indices are flat typed arrays; bone-splat rows are culled by their rest positions (keep free splat marks near the room or set `W.moving`); the first renderer frame can use a stale bone buffer (render twice in single-shot previews).
6. Cast animation: `cast.js` has an action registry + snapshot crossfade mixer + continuous `patrol` schedules + distance-driven walk with knee bend; Mira/Bram use a **13-bone chain** with **anatomical sides** (armL/legL at +X = character's left / screen right, armR/legR at -X = character's right / screen left) and **37 pose channels** including `bodyLean/bodyRoll`, torso `lean/twist/roll`, `elbowL/R(x,y,z)`, hand-local `wristL/R(x,y,z)` and `kneeL/R`. Two-bone skin blends rotate around the shared joint pivot with nlerp'ed bone quaternions (volume-preserving wrist pronation/elbow/knee bends); **arm membership is a 3D tapered capsule around the rest A-pose arm axis** (includes Z; narrow at the shoulder, wide over the puffed sleeves, then narrow forearm/hand), and the elbow (`smooth(0.43,0.60,t)`) / wrist (`smooth(0.655,0.745,t)`) blends apply **only when `armW >= 0.999`** — never renormalize `armW` away, or torso cloth in the elbow/wrist bands snaps to 100% arm and tears into "sails" (this was the left-arm texture-stretch bug in cheer/cry, fixed in commit `75eee47`; full symptom→cause table in `references/character-animation.md` §"Deformation / skinning regressions"). `handFrame` local +Y = wrist→fingers, +Z = across the palm toward the thumb side, +X = Y×Z = palm-plane normal; the **anatomical palm outward normal is +localX on the left hand and -localX on the right hand** (the earlier "-localZ" note was a mislabel that produced palm-out jazz hands). Solve gestures with arm/elbow FK (`solve5.mjs` targeting grip, finger dir, anatomical palm normal, elbow + body hull clearance with the real hand-mesh support points) keeping |wx|≤32°, |wz|≤48°, |wy|≤75–85° only for pronation; per-rig `N_*B*` sets handle Mira/Bram forearm-length differences (select with `info.id === 'bram'`). All 40 Ambient/Social actions were re-checked with the mesh-level clipping detector (`clipdet.mjs`/`clipcheck.mjs`: Z-ray body solid + nearest-triangle penetration depth, rest baseline subtracted, class tolerances hand 1.6 cm / wrist-side forearm 2 cm / elbow-side forearm 5.5 cm / upper arm 8.0 cm, rear-armpit skin excluded): 0 flagged over Mira+Bram across full loops; clap now interpolates only elbows+wrists (shoulders fixed) and hands actually meet; `P_HIP_L`/hip hands, sit/kneel/crouch, think/talk/cry/plead/confess/clap/yawn/flirt/bow/curtsey/offer/help/laugh all use the new sets. `mug` right-hand prop offset `[0.103,-0.08,0]` (drinking grip) vs `mugL` `[0.103,-0.02,0]`. Sign conventions: armX negative raises forward, armLz positive / armRz negative tuck in, elbowLz positive / elbowRz negative fold forearms inward. Held props live in one extra scene-mesh layer per actor (`makePropSystem`: sword, broom, hammer, ladle, bottle, mug/mugL, goblet, rag/ragL, tray, crate, sack, lute, juggling) selected by action metadata `props: [...]`; shafts/cups/swords use grip frame +Y→hand-local +X (across the fist), cloth uses +Y→-localZ (palm), carry the sword in the **right hand** (bone 8, screen left) and remember `{props:['sword']}` on slash/stab/parry. 82 actions (incl. `sneak_carry`, clean sit/think/talk/listen/cry/wave/salute/flex/clap/plead/yawn/drink/toast, run/sneak/flee/guard, and combat with `SEQ` keyframes and prone `dead` at bob ~0.17, bold Metal-Gear-style rage `!` mark + lab Rage toggle). The v2 Animation Lab (`examples/elderglen-v2/public/scene/tavern-stage.js`) has a **Tavern / Isolated black** preview (studio scene in `tavern.js` showing only Mira, Bram and their props), exposes all 82 actions, and interprets Director `VisualState`/`visualCues` (light, smoke/fog, weather, chandelier drop, camera, scene frames) on the baked tavern without rebaking. Always verify from multiple angles on Mira **and** Bram at close zoom in Isolated black, not just full-body. See `references/character-animation.md`.

---

## 7. Bundled references

- `references/pixel-kit-api.md` — every relevant Ink Studio sculptor / material / pixel-kit / SpriteSurface / atmosphere / finish API, distilled from the source.
- `references/palette-and-lighting.md` — palette table, ramp library, hue-zone `rf` patterns, light rig recipes, dither tuning, emissive finishes.
- `references/sprite-surface-painting.md` — painted face workflow, orientation math, dither helpers, transparent cutouts, worked examples (window, crest, banners, tapestry, doors).
- `references/imported-characters.md` — GLB → Ink Studio character pipeline: decode, chart-preserving pre-collapse, Ink QEM, indexed pigment atlas, `sceneMeshes`, rigid-part skinning, bone-splat gotchas, budgets and Elderglen wiring.
- `references/character-animation.md` - cast animation system: continuous `patrol` schedule, action registry + snapshot crossfade, **13-bone rig** (anatomical L/R sides, waist, real elbows/knees, hand-local wrists) with quaternion joint blends and splat-tag mirrors, 37 pose channels, **held-prop layer** (swords, broom, hammer, ladle, bottle/mugs/goblet, rags, tray, crate, sack, lute, juggling balls), 82-action FK/screenshot-tuned library verified on Mira and Bram, staged one-shots with `pulse()`, bold `!` rage mark + Rage toggle, smooth run/flee/sneak cycles, prone faint/dead, natural walk, Animation Lab with **Isolated black studio preview**, and the v2 Stage Director bridge (VisualState/visualCues: lights, smoke/fog, weather, chandelier drop, camera, scene frames).
- `references/rendering-webgl-preview.md` — art-grid vs buffer, WebGL renderer options, preview harness, debugging, performance notes.
- `references/tavern-case-study.md` — the Gilded Ram tavern: coordinates, camera, light list, material list, iteration history and what each fix changed.
- `references/quality-checklist.md` — printable checklist.
- `references/tavern.reference.js` — the full working tavern scene (canonical example).
- `references/kpx-pixel.source.js` — untouched copy of Ink Studio's pixel kit source (`src/kit/kpx-pixel.js`) for when you need the last word.
- `scripts/preview.py`, `scripts/preview.template.html` — the fast WebGL preview harness.

For other projects, mirror the tavern structure: one scene module per location + a shared palette/kit module, and register scenes in a small `scenes.js` factory passed to both Node and the preview page.
