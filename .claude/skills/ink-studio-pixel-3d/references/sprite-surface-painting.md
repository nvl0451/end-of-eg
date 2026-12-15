# Painted Pixel-Art Faces with SpriteSurface

`SpriteSurface` lets you paint exact pixel art (glass, heraldry, cloth, signs, posters, portraits) and hang it in the 3D world as a textured quadrilateral. The WebGL renderer draws it with nearest-texel sampling, depth-tested against the splats. The tavern uses it for: moon window (63×155), Gilded Ram crest (114×82), two long banners (28×99), gallery banner (28×68), tapestry (56×82), arched door (64×120), stair doorway (50×74).

## 1. API

```js
const atlas = SpriteSurface.make(1024);      // sheet size; regions are shelf-packed automatically
const reg = atlas.reserve(w, h, (x, y) => ENV[idx] | undefined);
// w,h in texels; paint returns 24-bit RGB integer (e.g. 0x9c2731) or undefined = transparent cutout
atlas.faceRegion(origin, right, up, reg, { id: 'unique-name' });
// ... build splats ...
const W = B.finish({ spriteSurfaces: atlas.finish() });
```

- `paint(x,y)` runs top-down: `y=0` is the top row of the image as the viewer sees it.
- Option keys allowed in the 5th arg: `id, objectId, materialId, partId, sampling, projection, castsShadow, shadowShell, engraving`. Only `id` is needed normally.
- **`id` must be unique** — duplicates throw `TypeError: A named surface needs a distinct nonempty ID and valid options`.
- In the browser bundle, `SpriteSurface` is a top-level lexical global (NOT `window.SpriteSurface`). Resolve it as `typeof SpriteSurface !== 'undefined' ? SpriteSurface : undefined` and pass it into the scene factory.

## 2. Face orientation & basis vectors

`origin` is the bottom-left corner of the texture **as a viewer standing in front of the face sees it**; `right` is the vector to the viewer's right edge; `up` is the vector to the top edge. Both vectors are full edge lengths.

| Wall / surface | Facing normal | Viewer's right | origin | right | up |
|---|---|---|---|---|---|
| Back wall | +Z | +X | `[xLeft, yBottom, zFace]` | `[W, 0, 0]` | `[0, H, 0]` |
| Left wall | +X | −Z | `[xFace, yBottom, zLeft]` (zLeft = larger z) | `[0, 0, -W]` | `[0, H, 0]` |
| Right wall | −X | +Z | `[xFace, yBottom, zRightSmall]` | `[0, 0, +W]` | `[0, H, 0]` |
| Floor (seen from front) | +Y | +X | `[xLeft, yFace, zBack]` (bottom of image far) | `[W, 0, 0]` | `[0, 0, +D]` |
| Billboard facing camera (+Z) | +Z | +X | `[xLeft, yBottom, zFace]` | `[W, 0, 0]` | `[0, H, 0]` |

Tavern examples:
```js
// crest on chimney front (back-wall style)
atlas.faceRegion([HX - crestW/HK/2, 3.62, CHZ + 0.085], [crestW/HK, 0, 0], [0, crestH/HK, 0], crest, { id: 'crest' });
// gothic window on the LEFT wall (face +X, viewer's right = -Z)
atlas.faceRegion([LX + 0.1, 1.5, WZ1 + ww/2], [0, 0, -ww], [0, wh, 0], reg, { id: 'window-moon' });
```
- `LX=-5.6` wall inner face; `xFace = LX + 0.1 = -5.5` gives 0.10 clearance from the wall splats.
- Painted faces are opaque splat-depth surfaces: keep them **≥0.08 world units** in front of the splat surface. Too close → garble/stripes (the splat discs poke through). In a wall recess, push the splat geometry back or move the face further out.
- Windows/panels are full rectangles: paint your own stone/frame border *inside* the region (the tavern windows paint the coursed stone jamb around the pointed arch inside the 63×155 region) and add 3D sill/jamb boxes in front for depth.

## 3. Resolution & sizing rule
`wPx = round(worldW * H)`, `hPx = round(worldH * H)` where `H = art px per world unit at target` (tavern H=47).
- A 28×99 banner = 0.60 × 2.11 world units.
- A stretched paint job (e.g. 56 px painted over 2.85 world = 134 px) turns crisp art into mush. Check every face size.

## 4. Painting helpers & style

```js
const col = i => ENV[i];                             // palette ints
const hs  = (i,j,k=0) => { const v = Math.sin(i*127.1 + j*311.7 + k*74.7) * 43758.5453; return v - Math.floor(v); };
```
- **Ordered/banded dither** instead of per-pixel white noise: compute a smooth field `v` (0..1) and add a small 2-pixel checker bias `bay = ((x + (y>>1)) & 1) ? 0.22 : -0.22`, then threshold through ramp steps. This gives the "pixel-art dither" texture of the reference images.
- Cloth folds: `fold = sin(x*0.5 + seed)*0.5+0.5`, `v = fold*3` → step through `[18,19,20,21]` with dither only near step edges. Avoid per-pixel random speckle on large cloth fields (reads as TV static).
- Heraldry: build geometric primitives with distance functions — heater shield (`hw(y)` taper), ellipse skull, ring/arc horns (`r, angle`), line-segment swords (`project onto segment → t, perp`), 3×5 pixel font for ribbon text.
- Metal/gold: use 15/16/17/28 in bands; highlight upper-left, dark 10/11 lower-right; dither only at transitions.
- Night glass: banded indigo→navy→slate via `vert*3 + bay + noise*0.25`; sparse single-pixel stars; crisp 1–2 px tracery lines (2/4 for shadow/lit side) drawn after the sky; a few 1-px-wide slant rain streaks; leaded diamond lattice lines with low opacity look (`(x+y)%11===0` → index 1, only when the pixel isn't tracery).
- Moon: clean disc, lit from upper-left (`lit = (-mx*0.55 - my*0.85)/r`), dither terminator, a couple of darker "maria" patches (25/16), thin rim 15/17. Place the disc so it isn't cut by the arch/mullion unless intended.
- Transparent cutouts: return `undefined` for swallowtail V-notches, fringe gaps, ornamental edges.
- Clamp everything inside the reserved region; return the background colour first if unsure.

## 5. Worked example — gothic window (63×155, moon)

Key blocks (see `tavern.reference.js` for the full function):
1. Geometry of the pointed arch: `halfAt(y) = y < spring ? hw * ((y-top)/(spring-top))^0.62 : hw`; `inside` = within arch; `inside2` = 5 px inset glass area.
2. Outside `inside` → coursed stone surround: `row=floor(y/13)`, offset rows, per-block hash picks 2/3/4; thin dark 0 edge.
3. Between `inside` and `inside2` → stone bevel (light 5 on left/top, dark 2 right).
4. Sky: banded ordered dither; stars (18 fixed positions), clouds via 2-sine noise thresholds.
5. Moon: disc at (40, 42), r≈13.6 with lit gradient + dither + maria.
6. Rain: 9 fixed slanted streaks.
7. Lattice + tracery: mullion x=cx±1, transom, two sub-arches circles, rose ring, head arcs — drawn last so they sit over sky/moon.
8. Place on left wall at `x=-5.5`, `y0=1.5`, centered at `WZ1`; add 3D sill/jamb boxes in `hearthStone` around it.

## 6. Worked example — Gilded Ram crest (114×82)
1. Edge frame: 1 px ink, 2 px oak border, 1 px dark inner line.
2. Sword blades behind the shield only (check `inShield` first; draw the swords only outside the shield so the ram isn't crossed out).
3. Heater shield: `hw = y<=cy+2 ? 33 : 33*(1 - ((y-(cy+2))/37)^1.7)`; gold rim 3 px (17/16/15), inner dark line, crimson field with banded dither + subtle fold sine.
4. Ram horns: for each side, ring/spiral around `(cx±20.5, 27)`, `5.2<r<14.2`, arc window `-2.55<ang<1.85`, ridged bands by `sin(ang*2.6 + r*0.95)`, highlights outward.
5. Skull: ellipse forehead `(cx,25,10.5,11)` + tapering muzzle `mw=9.6-(y-31)*0.22`; lit from upper-left; eye sockets ellipses (dark 8), brow line, nose ridge, teeth row `(x+y)%2`.
6. Ribbon across y=58..68 with gold edges and 3×5 font text `GILDED RAM` (tx = cx−19, glyph 3 px wide + 1 px gap = 4 px/char → 39 px).
7. Fallback outside shield: dark oak boards.

## 7. Debug list
- Garbled diagonal smear → face too close to splats (increase clearance ≥0.08–0.10) or splats of a different object crossing the face.
- Text/art squeezed → region px ≠ world × H.
- `A named surface needs a distinct nonempty ID…` → duplicate `id` (e.g. two banners both `'banner'`; use `'banner-L'`/`'banner-R'`).
- Face upside down or mirrored → swap `right`/`up` sign (remember viewer-facing basis).
- SpriteSurface undefined → read from bundle lexical global, not `window`.
