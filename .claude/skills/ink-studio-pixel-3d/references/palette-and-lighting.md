# Palette, Ramps, Hue Zones, Lights & Dither

## 1. The 34-swatch dark-fantasy night palette (canonical)

Total palette limit for WebGL resolve is 64 swatches; Elderglen reserves 0..33 for environment and 34..63 (30 entries) for the character cast. Use these exact ints:

| idx | hex | role |
|---|---|---|
| 0 | `0x05070d` | ink / near-black blue |
| 1 | `0x0a1422` | deep indigo |
| 2 | `0x122338` | navy |
| 3 | `0x1d3550` | slate blue |
| 4 | `0x2d5070` | steel blue |
| 5 | `0x4a7a98` | pale steel / moon blue |
| 6 | `0x8fbcc8` | moon highlight |
| 7 | `0xd6ecec` | cold white |
| 8 | `0x1a120e` | umber black |
| 9 | `0x2b1c14` | dark umber |
| 10 | `0x42291a` | dark oak |
| 11 | `0x5f3c22` | oak |
| 12 | `0x83572d` | warm oak |
| 13 | `0xac7840` | light oak |
| 14 | `0xd4a35c` | pale wood / warm highlight |
| 15 | `0x8f6a26` | bronze |
| 16 | `0xcfa040` | brass |
| 17 | `0xffe08a` | gold light |
| 18 | `0x3b0e16` | wine deep |
| 19 | `0x681722` | crimson dark |
| 20 | `0x9c2731` | crimson |
| 21 | `0xcf4338` | bright crimson |
| 22 | `0x4a1e0c` | ember |
| 23 | `0x7e3710` | burnt orange |
| 24 | `0xb95614` | flame deep |
| 25 | `0xea7c1e` | orange |
| 26 | `0xffa63a` | amber |
| 27 | `0xffd06e` | light amber |
| 28 | `0xfff0c0` | pale flame / candle white |
| 29 | `0x0f231c` | green black |
| 30 | `0x1d4433` | deep green |
| 31 | `0x327048` | bottle green |
| 32 | `0x62ad62` | bright leaf / emerald |
| 33 | `0xd8c9a6` | bone / parchment |

Notes:
- The cool family only carries 0–7; warm families carry the rest. Night interiors stay mostly in 0–2 for shadow; 3–6 only in cool (moon) zones.
- 28/33/17 are "blow-out" steps: keep them out of stone/wood ramps unless the surface is meant to clip white under a close light.

## 2. Ramp library (dark → light, monotonic luminance)

```js
const STONE_W = [0, 1, 2, 9, 10, 11, 12, 12, 13, 14];   // indigo shadow → umber → oak → warm highlight
const STONE_C = [0, 1, 2, 3, 3, 4, 5, 6];               // moonlit stone (no white!)
const WOOD_W  = [0, 1, 8, 9, 10, 11, 12, 13, 14];       // table tops, beams, props
const WOOD_F  = [0, 1, 8, 9, 10, 11, 12, 13];           // floor planks (slightly darker top)
const WOOD_C  = [0, 1, 2, 3, 4, 5, 3, 4, 5];            // cool-floor substitute (monotonic only in pairs)
const IRON    = [0, 1, 2, 2, 3, 4, 8, 9];               // dark steel, NO bright whites
const PEWTER  = [0, 1, 8, 9, 10, 3, 4, 5];              // dark→warm shadow, cool grey highlights
const BRASS   = [8, 9, 10, 11, 15, 16, 17];
const GOLD    = [10, 11, 15, 16, 17, 28];
const RED     = [0, 1, 8, 18, 19, 20, 21, 26];
const GREEN   = [0, 1, 29, 30, 31, 32, 33];
const GREEN_C = [0, 1, 2, 29, 30, 31, 32];
const AMBER   = [8, 9, 22, 23, 24, 25, 26, 27];         // amber glass
const BLUE    = [0, 1, 2, 3, 4, 5, 6, 7];               // blue glass / moon
const BONE    = [1, 2, 9, 10, 11, 12, 13, 14, 33, 28];  // candles, skull, paper
```
Guidelines:
- **Monotonic luminance**: each ramp step brighter than the one before. If hue shifts (indigo → umber → oak → gold) keep the brightness strictly rising so dither doesn't produce "dirty" dark-bright speckles.
- **Steel/iron ramps should not end in pale blue/white** in firelight: iron frames, cauldrons, chains, lantern housings blow out into bright blue-white and read as ice. End at dark steel (idx 3–4) or warm glints (8/9).
- Wood/warm metal near fire naturally turns gold from the same ramp; crimson shifts to orange at its top step (21→26).
- If a material is small and always in warm candlelight you can skip cool steps (e.g. `BRASS`, `AMBER`) and start at 8.

## 3. `rf` hue zones

`rf(x,y,z) -> ramp` is evaluated per surface point at bake. Typical helper:
```js
const near = (x,y,z,list) => { let best = 9; for (const l of list) { const d = Math.hypot(x-l[0], y-l[1], z-l[2]) / l[3]; if (d < best) best = d; } return best; };
const COOL = [[-5.0, 3.0, WZ, 2.6]];            // [x,y,z,radius] around the gothic window
const isCool = (x,y,z) => near(x,y,z,COOL) < 1;
const rf = (warm, cool) => (x,y,z) => isCool(x,y,z) ? cool : warm;
const wallStone = Object.assign(K.pixel.masonry({...}), { rf: rf(STONE_W, STONE_C) });
```
- Keep cool zones **tight** (radius ~2.3–3.0) and centered on the window/ice source; test that they don't touch fire-lit hero bricks (compute distance from cool centre to the hero stone corners).
- `rf` also works on plain materials (`{ r:[...], rf }`).
- The **brightness** within the chosen ramp still comes from baked lights, so the warm/cool transition is controlled by light falloff, not by hard zone circles.

## 4. Light rig recipes

### Night interior (tavern recipe)
```js
S.sun = V.norm([-0.35, 0.85, 0.42]); S.sunK = 0.045; S.amb = 0.08; S.sky = 0.04; S.aoK = 0.3;
L([HX, 1.35, -3.0], 7.8, 1.95, true);   // hearth key (shadow caster)
L([HX, 1.05, -3.4], 3.0, 0.6);          // ember fill low in firebox
L([HX, 2.55, -3.25], 4.0, 0.5);         // mantel/crest wash
L([chandX, chandY - 0.17, chandZ], 5.8, 0.85);
L([HX-1.35, 3.4, -3.42], 2.5, 0.5);     // mantel candles
L([HX+1.35, 3.4, -3.42], 2.5, 0.5);
L([tableAx, 1.35, tableAz], 3.2, 0.8);  // table candle clusters (one light per table)
L([barX, 1.85, barZ], 4.4, 1.05);       // bar candles (illuminates counter front + bottles)
L([shelfX, 2.35, shelfZ], 3.6, 0.7);    // shelf glint
L([-4.9, 3.1, WZ], 3.9, 0.42);          // cool window fill
L([-4.4, 0.5, WZ+0.3], 2.7, 0.5);       // cool moon pool on floor (inside cool zone)
L([lanternX, lanternY, lanternZ], 4.4, 1.05); // wall lanterns
```
- Hero light `s` 1.9–2.3 with radius 7–8 for a room ~11×6×10; too high washes stone to white.
- Candle clusters `s` 0.8–1.0, radius ~3–3.5; scale light count to objects, not to every candle.
- Keep `S.amb` low: 0.075–0.085. At 0.12+ walls turn bright blue and the mood flattens.
- Shadow-casting lights (`sh:true`) use SDF marching at bake: one hero light is enough.

### Night exterior (square recipe — suggested starting point)
```js
S.sun = V.norm([0.35, 0.75, 0.55]); S.sunK = 0.12; S.amb = 0.11; S.sky = 0.08; S.aoK = 0.25;
// moon key from behind the castle (cool, no shadow or one shadow)
L([2.0, 9.0, -12.0], 16.0, 0.75);
// warm building windows / lanterns / tavern doorway / market lamps (local pools)
L([tavernDoor], 4.5, 1.0); L([lampPost], 4.0, 0.9); ...
// cool fill near the well/fountain maybe
```
- Exterior scenes see more sky; ambient can rise to 0.10–0.13 but keep buildings' walls mostly in indices 0–3 with warm windows/lanterns popping (17/28/26) and the huge ochre moon as a painted/emissive disc (16/17/25/26/27/28).
- Stars: sparse single emissive mote balls (EM cold 5/6) or painted on a sky SpriteSurface plane behind the world.

## 5. Dither & palette resolve
- `world.dither` (0..1, passed to renderer as `dither`) mixes the two nearest palette swatches with a threshold pattern. This is what produces the grainy etched texture.
- Reference values: Hush Wood 0.28 (10 colours), Flooded Shrine 0.11 (24 colours), Water Garden 0.08, Gear Lantern 0.11, Tavern **0.34** (34 colours, dark grainy refs).
- With many swatches and a rich ramp, 0.3–0.36 gives grain in gradients without destroying clusters. >0.5 gets noisy. 0 = pure cel blocks.
- Pattern materials already add crisp 1-px lines/specks (`vary`, grain); dither adds the gradient grain between palette steps.

## 6. Emissive materials and finishes
- Emissive ramps: `{ r: [idx], em: true }`; use distinct materials per tone: deep 23, orange 24, amber 26, gold/candle 27, core 28, spirit green 32.
- `objectId` tags: `'hearth-fire'`, `'candle-flame'`, `'chandelier-flame'`, `'lantern-flame'`, `'window-moon'`, `'spirit-bottle'` (the tavern also uses `tag:'flame'`/`tag:'chand'` for animation rigs).
- `emissiveFinishes` in `B.finish` adds cores (live bright color), directional spill, and glow halos. Keep glow radius 3–7, strength 0.4–0.8, depthBias 0.03–0.05. They enhance but do not replace baked lights.

## 7. Atmosphere
```js
atmosphere: [
  K.atmosphere.fog({ top: 6.8, bottom: 0, density: 0.008, color: '#0a1424', near: 8, far: 20 }),
  K.atmosphere.shaft({ from: [-5.2, 4.1, WZ], to: [-2.4, 0.05, WZ - 0.9], radius: 0.7, density: 0.17, color: '#7fb2c8' })
],
volumeQuality: { scale: 4, steps: 12 }
```
- Fog density 0.006–0.012 for subtle depth; shafts 0.1–0.2 density at window; use 1–2 shafts max so the picture stays crisp.
- `compat.issues` should stay `[]`; check the preview output line.
