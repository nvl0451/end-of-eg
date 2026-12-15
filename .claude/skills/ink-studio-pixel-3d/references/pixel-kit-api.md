# Ink Studio Pixel 3D API (distilled)

Source of truth: `references/kpx-pixel.source.js` (copy of `src/kit/kpx-pixel.js`), `src/sculpt.js`, `src/builder.js`, `src/sprite-surface.js`, `src/webgl/renderer.mjs`. This file is the working subset you need for pixel-art 3D scenes.

## 1. Bootstrapping

```js
const kit = require('ink-studio').load();          // Node
// or in the browser bundle: globals KIT, makeBuilder, makeSculpt, PixelLook, SpriteSurface, TexturedSurface
const { KIT: K, makeBuilder, makeSculpt, SpriteSurface } = kit;
const B = makeBuilder(seed, palette);               // palette: array of 0xRRGGBB ints (≤64 for WebGL resolve)
const S = K.sculpt(makeSculpt(B));                  // adds the pixel kit + decorators to the base sculptor
S.pixel = true;
S.pixelSize(H);                                     // sets S.px = 1/H world units per art pixel (and K.pixel.px)
```

- `palette` may be plain hex ints; `padPalette(env)` in Elderglen appends the 30 cast swatches so env 0..33 + cast 34..63 = 64.
- `S.pixel` must be true **before** geometry is built; `S.pixelSize(H)` before or immediately after; `H = art px per world unit at camera target = (artH/2) / (dist * tan(fov/2))`.

## 2. Sculptor state

| Field | Meaning |
|---|---|
| `S.pixel` | Per-pixel material resolve. Each dab keeps ramp, lit value, pattern, true facing; renderer colours each art pixel. Requires `world.look.pixel = true`. |
| `S.pixelSize(H)` | `S.px = 1/H`. Sets the world size of one art pixel, used by all `K.pixel` patterns and `S.window/door/barrel/crate/canopy/pine/facet/trim` |
| `S.px` | Current world size of one screen pixel |
| `S.sun` | Normalized direction **to** the sun/key (`V.norm([x,y,z])`) |
| `S.sunK` | Sun intensity (0.045 night interior → 0.8 exterior stylised) |
| `S.amb` | Ambient term (0.075–0.09 dark night interior; 0.2–0.3 brighter dioramas) |
| `S.sky` | Upward sky fill added as `sky * (0.5 + 0.5*ny)` |
| `S.aoK` | Ambient-occlusion strength at bake (0.25–0.35) |
| `S.wob` | Small random lit variation |
| `S.lights` | Array of point lights: `{ p:[x,y,z], r:radius, s:strength, sh:bool }`. Optional `c` (ramp) on some examples |
| `S.fine` | 1 → 4×4 inked detail per dab (CPU renderer; not needed with S.pixel) |
| `S.bake()` | Finalises splats; call before `B.finish()` |
| `K.deform.tags(S)` | Map of tag → splat ids (used by rigs/variants) |

### How lighting resolves per dab
```
t = ambient*ao + sky*(0.5+0.5*ny) + sunK*max(n·L,0)*shadow
  + Σ_lights  fa*fa*s*(0.2+0.8*max(n·lightDir,0))   where fa = 1 - dist/r
  + mod(x,y,z,ny,AA) + wob*(noise-0.5)
ramp index = clamp(floor(t * ramp.length), 0, ramp.length-1)   (per pixel under S.pixel with patterns)
emissive: t = v (default 1)
```
- If local light sum `pl > 0.8 * (ambient part)`, material `g` replaces the ramp (used for "strongly lit" alternate ramps).
- `S.lights` are baked into splat lit values at `S.bake()`. Changing lights later requires a rebake.

## 3. Primitives (signatures used in pixel scenes)

```js
S.box(center, [hx,hy,hz], mat, { res, rd, ax, tag, objectId, ghost, mod })
S.ball(center, radius | [rx,ry,rz], mat, opts)
S.lathe([x,y,zBase], height, radiusOrFn(t), mat, opts)     // radiusFn gets t in [0,1] bottom→top
S.torus(center, R, r, mat, opts)                           // hoop / ring; pass ax to tilt
S.tube(pointsArray, r0, r1, mat, opts)                     // chains, rails, branches, frames
S.solid(center, boundRadius, sdfFn(x,y,z), samplerFn(res, emit), mat, { res, reach, ... })
S.rock(at, size, mat, opts)
S.canopy({ at, size:[rx,ry,rz], lobes, mat, cluster, bump, mix, seed, res, leaf, opts })
S.pine({ at:[x,y,z], h, w, tiers, teeth, tooth, mat, trunk, cluster, bump, seed, res })
S.facet({ at, size, mat, top, faces, edge, sink, seed, tilt, tilt opts })
S.window({ at, face:[nx,nz], w, h, frame, glass, cross, sill, box, flowers, shutters, seed, t })
S.door({ at, face, w, h, mat, frame, iron, arch, t })       // at = middle of foot on wall face
S.trim(points, { w, t, mat })                               // boards along edges
S.barrel({ at:[x,y,zFoot], h, r, mat, hoop, lid })          // mat: K.pixel.planks along 'y'
S.crate({ at:[x,y,zFoot], size:[hx,hy,hz], mat, edge })
S.lip(points, { drop, tuft, depth, mat, out, seed })
```

Common options:
- `res`: surface sampling spacing in world units (smaller = more splats). **The main performance knob.**
- `rd`: rounding/bevel amount for boxes (0.02–0.04 for crisp stone/wood edges; 0 = sharp).
- `ax`: orientation frame `B.frame(yaw, pitch, roll)` or 3 basis vectors `[[ux,uy,uz],[vx,vy,vz],[wx,wy,wz]]`.
- `tag`: group name (for rigs/animation); `objectId`: name that `emissiveFinishes` / hotspots select.
- `ghost: true`: drawn without ordinary solid occlusion (thin decals, chains, flames, glass, small bright/emissive parts).

## 4. Material objects

A material is a plain object. Recognised keys (from `sculpt.js` / `kpx-pixel.js`):

| Key | Type | Meaning |
|---|---|---|
| `r` | `[idx,...]` | Ramp: palette indices dark→light. Index chosen by lit `t`. |
| `rf` | `(x,y,z) => ramp` | Dynamic ramp per surface point (hue zones: warm near fire, cool near windows). |
| `g` | `[idx,...]` | Alternate ramp used where local point-light contribution is strong. |
| `s` | `[idx,...]` | Alternate ramp for sunlit surfaces (`sunK*sun > 0.2`). |
| `top` | `{ min:0.72, r:[...], ... }` | Material override for upward-facing surfaces (grass/moss on rock). |
| `mod` | `(x,y,z,ny,AA) => ±dt` | Lit-level perturbation (grain, noise). |
| `em` | `true` | Emissive: `t = v` (default 1 → ramp index len−1). |
| `v` | `0..1` | Emissive level (default 1). |
| `a` | `0..1` | Alpha (glass/water). |
| `tex` | function | Per-dab or pattern tex callback (patterns set `tex` themselves; custom callbacks are not per-pixel in WebGL). |
| `pat` | pattern spec | Set automatically by `K.pixel.masonry/planks/tiles/...`; serialised for the GPU resolver. |
| `cellAt` | function | Pattern cell id for line drawing (set by K.pixel patterns). |
| `materialId` | string | Name for palette constraints/selectors. |

**Do not** use invented keys expecting engine behaviour. In particular `rf` (dynamic ramp) and `mod` exist; custom `cellAt`/`tex` only matter through `K.pixel.*` constructors.

### Emissive materials
```js
const EM_ORANGE = { r: [24], em: true };   // single entry = exact palette index
S.ball([x,y,z], 0.05, EM_ORANGE, { res: 0.02, ghost: true, objectId: 'candle-flame' });
```
Multiple ramp entries with `em:true` resolve to the last colour, so keep one entry per emissive material.

## 5. `K.pixel` — per-pixel surface patterns

All return a material object to pass straight to sculpt primitives (or wrap with `rf`/`mod` via `Object.assign`). Sizes are in **art pixels** (multiplied by `S.px`), so a stone of `[14, 7]` is 14×7 art pixels at the current pixel size.

```js
K.pixel.masonry({ r, stone:[longPx, highPx], joint: 2, vary: 0.3, seed: 7 })
//  courses of stone blocks; each block one flat lit tone + lit top edge (+1) + dark joints (−joint);
//  some blocks are a step darker/lighter (vary); boards run long/short with variable joints.

K.pixel.planks({ r, width: 9, along: 'x' | 'y' | 'z', seed: 11 })
//  boards with 1-px dark gaps, occasional grain line (−1) and butt joints.
//  along = grain direction; across-direction depends on face orientation automatically.

K.pixel.tiles({ r, tile:[wPx,hPx], seed: 13, notch: 0.5 })      // roof shingles: shadow under each row, lit lower lip, side seams
K.pixel.thatch({ r, course: 5, bundle: 2, droop: 2, seed: 31 })  // straw courses
K.pixel.lawn({ r, tufts: 0.22, cell: 6, patch: 1.6, flowers: [[idx, share], ...], seed: 17 })
K.pixel.water({ r, ripple: 7, ripples: 0.35, twinkle: 0.6, yaw, glint: 0.05, shore(x,z), foam, shallow, seed })
K.pixel.leaves({ r, cluster: 6, mix: 0.55, marks: 0.3, sunK: 0.6, sun, seed }) // tree crowns; usually via S.canopy
K.pixel.needles({ tier, seed })                                  // conifer tiers; via S.pine
K.pixel.rock({ r, mark: 5, marks: 0.3, seed })                   // faceted stone faces via S.facet
```

Notes:
- `r` inside a pattern is the **ramp the pattern indexes into** (`step(r, band(r,t), delta)`), so the material's `rf` / ramp is what gives warm/cool.
- Patterns demand a `look.pixel = true` world to resolve per pixel; without it they fall back to dab-centre evaluation.
- Pattern work at GPU level: masonry=1, planks=2, tiles=3, lawn=4, leaves=5, thatch=6, turf=7, water=8, needles=9, rock=10. (Custom patterns not in this list won't resolve per pixel in WebGL.)

### Pixel grade helper
`K.pixel.grade(pal, { cool:0.3, warm:0.22, hueCool:250, hueWarm:52, sat:0.15, contrast:1.08, keep:[...] })` — pixel-artist palette grading: shadows toward violet-blue, lights toward warm yellow, mids saturated, spread widened. Handy to generate a balanced 34-swatch palette from any starting list.

## 6. `SpriteSurface` — painted pixel-art faces

```js
const atlas = SpriteSurface.make(1024);              // atlas size arg optional
const region = atlas.reserve(wPx, hPx, (x, y) => 0xRRGGBB /* or undefined = transparent cutout */);
atlas.faceRegion(originBottomLeft, rightVector, upVector, region, { id: 'unique-id' });
// optional 5th arg options: { id, objectId, materialId, partId, sampling, projection, castsShadow, shadowShell, engraving }
const surfaces = atlas.finish();
const W = B.finish({ spriteSurfaces: surfaces, ... });
```
- `atlas.reserve(w, h, paint)` — `paint(x, y)` returns a 24-bit RGB int (e.g. `ENV[i]` from a palette of hex ints) or `undefined` for transparent.
- Paint coordinates: `(0,0)` is the **top-left** of the image; `y` increases downward.
- `faceRegion(origin, right, up, region, options)`:
  - `origin` = world position of the texture's bottom-left corner **as seen by a viewer in front of the face**.
  - `right` = full edge vector across the face; `up` = full edge vector up the face. Their lengths are the world width/height; the texture is mapped linearly across the parallelogram.
  - For a face on the **back wall** (normal +Z, seen from +Z): `right=[W,0,0]`, `up=[0,H,0]`, `origin=[xLeft,yBottom,zFace]`.
  - For a face on the **left wall** (normal +X, seen from +X): viewer's right is −Z. `origin=[xFace,yBottom,zLeft]` where `zLeft` is the larger z; `right=[0,0,-W]`, `up=[0,H,0]`.
  - For a floor face (normal +Y, seen from above looking −Z): `right=[W,0,0]`, `up=[0,0,-D]` typically.
- **IDs must be unique per face** — reusing an id throws `TypeError: A named surface needs a distinct nonempty ID and valid options`.
- **Depth**: the face sorts against splat depth but nearby splats' discs poke through if the face is within ~0.05–0.08 world units of the splat surface. Put the face 0.08–0.10 in front of the wall/floor surface (or on a recessed geometry). Faces partially poking through render as garbled diagonal stripes.
- **Resolution must match world size**: `wPx = round(worldW * H)`, `hPx = round(worldH * H)`; otherwise the painted art is stretched.
- **Lighting**: painted RGB is the final surface colour (no ramp resolve/baked S.lights applied). Paint it in final lit colours from the palette (windows self-lit; cloth/heraldry mid-lit; use dither bands).
- Transparent cutouts make swallowtail banner ends, fringe, irregular ornaments.
- `SpriteSurface.update`, `normal` maps, `projection` (PS1 affine/snap) exist (see `docs/textured-surfaces.md`) but are optional.

## 7. Atmosphere & finishes (`B.finish`)

```js
B.finish({
  cam: { target:[x,y,z], dist, yaw, pitch, fov /* radians */, sway:0 },
  detail: H, radius: 10, dither: 0.34,
  look: { pixel: true },                       // add paletteConstraints/stable/etc only if needed
  spriteSurfaces: atlas.finish(),
  atmosphere: [
    K.atmosphere.fog({ top, bottom, density, color, near, far }),
    K.atmosphere.shaft({ from:[x,y,z], to:[x,y,z], radius, density, color }),
    K.atmosphere.sphere({ at:[x,y,z], radius, density, color })
  ],
  volumeQuality: { scale: 4, steps: 12 },
  emissiveFinishes: [
    { id:'hearth', select:{ object:'hearth-fire' },
      core:{ color:'#ffe3a0', strength:1.22 },
      spill:{ color:'#ff8a3c', at:[...], normal:[0,0.12,1], size:[2.0,1.7], radius:8.6, intensity:11, shadowSteps:7, sampleGrid:2 },
      glow:{ color:'#ff9442', radius:6, strength:0.7, depthBias:0.03, small:{ belowPixels:96, radius:2, strength:0.5 } } }
  ]
});
```
- All `finish` keys are stored on the world (`Object.assign({...}, meta)`), so `world.dither`, `world.cam`, `world.look`, `world.detail` can be mutated/tested at runtime.
- `emissiveFinishes.select.object` matches primitives built with `objectId: '...'`. They add live core glow/spill/glow around emissive geometry; baked `S.lights` remain the primary light model.
- `K.atmosphere.shaft` gives light shafts from windows; keep densities low (0.1–0.2) to avoid washing the image. WebGL compatibility report lists known differences (our scenes returned `issues: []`).
- `dither`: palette resolve dither amount 0..1 (world-level). `B.finish({ dither })` + renderer `dither` option; the preview passes `world.dither`.
- Do **not** pass `colored: true` (smoothing) for pixel look; the preview passes `colored: false`.
- `look.tone` is a duotone mapping we intentionally avoid. `look.ink` is CPU/CLI only.

## 8. Camera maths

```
fov = vertical field of view in radians
eye = target + dist * [ cos(pitch)*sin(yaw), sin(pitch), cos(pitch)*cos(yaw) ]
forward = normalize(target - eye)
hfovHalf = atan( tan(fov/2) * aspect )
screenX(P) = 0.5 + ( atan2(P.x-eye.x, -(P.z-eye.z)) - forwardAz ) / (2*hfovHalf)
elev(P)    = atan2(P.y-eye.y, hypot(P.x-eye.x, P.z-eye.z))
screenYTop(P) = 0.5 - (elev + pitch) / fov          // pitch positive = camera above target looking down
pxPerWorldAt(target) = (artH/2) / (dist * tan(fov/2))
```
Use this to size visible extents, place hero elements inside the frame, and compute `H` for `S.pixelSize(H)`.

---

## 9. Node usage

Scenes can be built and rendered headlessly too:
```sh
node cli/ink-studio.js render examples/<scene>.js --w 1280 --h 720 --out out.png
```
CPU CLI renders derive their own art grid from `detail` and camera distance (slow, 15–60 s) — WebGL previews via headless Chrome are the fast iteration loop. `scenes.js` factories should work in both Node (`require`) and browser (globals) if you want CLI compatibility.
