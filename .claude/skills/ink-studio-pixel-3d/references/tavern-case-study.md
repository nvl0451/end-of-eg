# Case Study — The Gilded Ram tavern (canon scene)

Canonical source: `references/tavern.reference.js` (copied from `examples/elderglen/tavern.js`). Final preview: `/tmp/eg/tavern_final.png` (1280×720 from 640×360, 799k splats, compat clean).

## Brief & mood
"EPIC DARK FANTASY DETECTIVE RPG, 80s RETRO ANIME STYLE": dark, grainy etched reference paintings — deep indigo/black shadow, warm amber firelight pools, gold/brass filigree, crimson cloth, bottle-green glass, bone highlights, huge ochre moon. Crisp pixel textures, no blobs, no duotone.

## Camera & room coordinates
```
cam = { target: [-0.05, 1.82, -1.85], dist: 6.9, yaw: -0.2, pitch: 0.09, fov: 56° }
eye ≈ target + 6.9*[cos(.09)*sin(-.2), sin(.09), cos(.09)*cos(-.2)] = [-1.42, 2.44, 4.92]
H (art px/world at target) = (360/2) / (6.9 * tan(28°)) ≈ 49 → S.pixelSize(47), detail 47
room: x ∈ [-5.6, 5.6], back wall inner face z = -4.5, ceiling y = 6.75, floor extends to z ≈ 5.4
hearth centre HX = -0.9; chimney half width CHW = 1.95, front face CHZ = -3.84
firebox: x ∈ HX±0.92, y ∈ 0.34..2.5, recessed to z ≈ -4.3
left gothic window WZ1 = -3.0 (drawn moon, rain, tracery), y 1.5..4.8
bar counter front x ≈ 3.1..3.7, z ∈ [-3.2, 1.1], top y = 1.27
back-bar hutch on right wall x ≈ 5.0..5.5, shelves y = 1.62/2.06/2.5/2.94
minstrel gallery: back wall left bay x ∈ [-5.55, -2.95], floor y = 4.12, front z = -3.72
tables: A centre (-2.62, 0.55) half 1.42×0.48 top y 0.87; B centre (1.55, 1.5) half 0.98×0.44
runner rug: x ∈ [-0.6, 0.4], z ∈ [-2.5, 3.63], top y ≈ 0.08
chandelier: centre (2.35, 3.72, 0.75), wheel radius 0.66, 8 candles
```

## Palette & materials
34 env swatches as in `palette-and-lighting.md`. Ramps: STONE_W `[0,1,2,9,10,11,12,12,13,14]`, STONE_C `[0,1,2,3,3,4,5,6]`, WOOD_F `[0,1,8,9,10,11,12,13]`, WOOD_W `[0,1,8,9,10,11,12,13,14]`, IRON `[0,1,2,2,3,4,8,9]`, PEWTER `[0,1,8,9,10,3,4,5]`, BRASS `[8,9,10,11,15,16,17]`, GOLD `[10,11,15,16,17,28]`, RED `[0,1,8,18,19,20,21,26]`, GREEN `[0,1,29,30,31,32,33]`, AMBER `[8,9,22,23,24,25,26,27]`, BLUE `[0,1,2,3,4,5,6,7]`, BONE `[1,2,9,10,11,12,13,14,33,28]`.

Pattern materials:
- walls: `PIX.masonry({ r: STONE_W, joint: 2, stone: [14, 7], vary: 0.32, seed: 7 })` + `rf` warm/cool
- chimney big stone: `stone: [17, 9], vary: 0.34, seed: 19`; hearth blocks: `stone: [11, 6], joint: 1, seed: 31`
- floor: `PIX.planks({ r: WOOD_F, width: 12, along: 'z', seed: 11 })` + cool `rf`
- table tops: `PIX.planks({ r: WOOD_W, width: 8, along: 'x', seed })`; bar front: `along:'y', width: 10`; wall wainscot: `along:'y', width: 9`; hutch: `width 6..10`
- plain ramps for beams, mantel, props, metal, glass, cloth

Hue zone: `COOL = [[-5.0, 3.0, WZ1, 2.6]]` → left-wall bricks, window joinery, moon pool are cool `STONE_C`; everything else warm `STONE_W` (including hearth piers — distance from window to left pier ≈ 2.75 > 2.6).

## Light rig (S.lights)
```
sun V.norm([-0.35,0.85,0.42]) sunK 0.045 | amb 0.08 | sky 0.04 | aoK 0.3
hearth key   [HX, 1.35, -3.0]  r 7.8  s 1.95  sh true
embers       [HX, 1.05, -3.4]  r 3.0  s 0.6
chandelier   [2.35, 3.55, 0.75] r 5.8 s 0.85
mantel cndl  [HX±1.35, 3.4, -3.42] r 2.5 s 0.5
table A      [-2.62, 1.35, 0.55] r 3.2 s 0.8
table B      [1.55, 1.35, 1.5] r 3.0 s 0.7
bar candles  [3.45, 1.85, -1.15] r 4.4 s 1.05 ; [3.2, 1.85, -2.65] r 3.4 s 0.7
shelf glint  [4.95, 2.35, -1.05] r 3.6 s 0.7
window moon  [-4.9, 3.1, WZ1] r 3.9 s 0.42
moon pool    [-4.4, 0.5, WZ1+0.3] r 2.7 s 0.5
door lantern [-5.1, 2.42, -4.02] r 4.4 s 1.05
gallery lant [-2.95, 4.95, -3.6] r 3.0 s 0.55
mantel wash  [HX, 2.55, -3.25] r 4.0 s 0.5
```

## Emissive materials
`EM_DEEP {r:[23]}`, `EM_ORANGE {r:[24]}`, `EM_AMBER {r:[26]}`, `EM_GOLD {r:[27]}`, `EM_CANDLE {r:[27]}`, `EM_CORE {r:[28]}`, `EM_SPIRIT {r:[32]}` (all `em:true`). Fire tongues: teardrop lathe `r * sin(π * min(1, .16 + t*.86))^0.9 * (1 - t*.42)` placed in nested layers deep→orange→amber→gold→core, leaning via `ax` shear; embers as small emissive balls above; logs as tubes. Object ids: `hearth-fire`, `candle-flame`, `chandelier-flame`, `lantern-flame`, `window-moon`, `spirit-bottle`.

## Painted faces (SpriteSurface)
| face | region px | world size | placement |
|---|---|---|---|
| crest | 114×82 | 2.42×1.74 | chimney front, origin `[HX-1.21, 3.62, CHZ+0.085]`, id `crest` |
| banners | 28×99 | 0.60×2.11 | chimney sides `HX±1.63`, top y 5.78, z `CHZ+0.08`, ids `banner-L/R` |
| window (moon) | 63×155 | 1.34×3.30 | left wall `x=LX+0.10`, y0 1.5, centre z `WZ1`, origin z `WZ1+ww/2`, right `[0,0,-ww]`, id `window-moon` |
| door | 64×120 | 1.0×1.875 | back wall x -4.2, z `ZB+0.09`, id `front-door` |
| gallery doorway | 50×74 | 1.06×1.48 | x -4.35, y 4.22, z `ZB+0.09`, id `gallery-door` |
| tapestry | 56×82 | 1.24×1.82 | x 3.25, y 3.92, z `ZB+0.09`, id `tapestry` |
| gallery banner | 28×68 | 0.6×1.46 | x -4.05, y `GY-0.56`, z `GZ+0.06`, id `gallery-banner` |

3D frames/sills/jambs/rods are added in front around the painted faces for depth.

## Finish
```
B.finish({ cam, detail: 47, radius: 10.5, dither: 0.34, look:{pixel:true}, spriteSurfaces,
  atmosphere: [fog(top 6.8, bottom 0, density .008, color '#0a1424', near 8, far 20),
               shaft(from [-5.2,4.1,WZ1] to [-2.4,0.05,WZ1-0.9], radius .7, density .17, color '#7fb2c8')],
  volumeQuality:{scale:4, steps:12},
  emissiveFinishes:[hearth, chandelier, candles, lantern, moon, spirit] })
```

## Iteration history (what failed → what fixed it)
1. **Full-res buffer + large soft splats** (tv15–tv20, cur_a2): soapy blobs, muddy browns → switch to 640×360 art buffer + upscale; visible pixel blocks appear immediately but shapes still blobby.
2. **Per-pixel kit test** (pxtest v1): S.pixel + S.pixelSize(47) + K.pixel.masonry/planks → crisp bricks, planks, barrel, crate with only 417k splats and 5 s build. Confirmed the pipeline.
3. **Baked lights + ramps** (pxtest v2/v3): added S.lights + hue ramps → warm fire pool vs cool shadow; fixed circular `rf` zone artifacts by using cool zones only near windows and a monotonic warm ramp elsewhere.
4. **SpriteSurface tests**: faces at 0.02 clearance garbled (splats poked through) → moved to 0.10 clearance; learned regions were stretched until sized `world × 47`; learned bundle globals are not on `window`.
5. **Tavern v3 draft** (tv3_01): 1.08M splats, 31 s — crest drawing broken (swords drawn over ram, huge black eye holes), chandelier giant bright steel blob, windows noisy/hidden, mugs read as blue boulders, runner garish, pale icy hearth bricks. Fixes: rewrote crest (shield first, sword behind, proper ram geometry, 3×5 font ribbon); chandelier dark iron + smaller + repositioned several times; tone ramps (STONE ends at 14; IRON/PEWTER darkened); `COOL` radius reduced; `S.amb` 0.085→0.08; runner muted; peyter/tankard reshape; window moved/repositioned & redesigned twice; single window instead of two; door/gallery lanterns added; removed herb rack; chandelier simplified to wheel + spokes + small hub; extra props enlarged.
6. **Final polish** (tv3_06–09 / final): chandelier at top-right fully in frame; moon moved inside glass; tankards/jugs read as vessels (straight lathes, rim + handle, warm-shadow/cool-highlight pewter); moon pool light added; camera yaw -0.2 with window at z=-3.0 keeps the whole arch inside the left edge; flame splat res raised (0.016→0.024) to trim count; `art: 3` tested and rejected vs `art: 2` (2× keeps detail).

## Reusable prop recipes from the tavern
- **Barrel**: `S.barrel({ at, h, r, mat: Object.assign(PIX.planks({ r: WOOD_W, width: 3, along: 'y', seed }), { rf }), hoop: iron, lid: oakDark })`
- **Crate**: `S.crate({ at, size:[hx,hy,hz], mat: planks along x/z, edge: oakDark })`
- **Tankard/mug**: straight lathe `(0.062+0.008t)*s`, rim torus, offset handle torus, pewter ramp.
- **Jug**: `(0.05 + 0.055*(1-t)^0.75 + 0.012 sin(πt))*s` height 0.27, neck rim torus, handle torus.
- **Bottle**: body lathe (bulbous to 66% then tapering neck), neck lathe, cork ball; glass ramps GREEN/AMBER/BLUE/RED.
- **Dish candle**: pewter dish `[0.15,0.12]` h 0.03, bone candle lathe, EM_CANDLE flame ball + EM_CORE heart.
- **Candlestick**: brass base lathe `[0.11,0.085]` + stem + candle + flame.
- **Stool**: lathe tapered leg column + round seat + 3 angled leg tubes.
- **Table**: 3-plank tabletop plank material + trestle legs (box frames + rail tube) + benches.
- **Hanging lantern**: bracket/chain tube, iron cap lathe, emissive box core + gold shell, 4 corner posts, bottom plate.
- **Sconce**: iron wall plate + arm + cup + candle + flame (+ local light).
