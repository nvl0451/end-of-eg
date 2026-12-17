#!/usr/bin/env node
// Re-palette the imported Mira/Bram pigment atlas (public/scene/ink_cast.js) to the tavern's dark-fantasy palette.
//
// The Tripo source atlas kept its own muted 30-swatch palette (grey-browns, dusty pinks) which made the cast look
// like a smooth 3D render pasted over the pixel-art tavern. The atlas is palette-indexed, so remapping is a pure
// palette swap (texture indices, UVs, geometry and rigging stay untouched): the five skin swatches keep the cast's
// warmer fair/tan/deep/pale/shadow ramp, and every cloth, leather, hair, metal, glow and special swatch is mapped onto
// the matching tavern environment colours (ember browns, wine reds, bottle greens, moonlight blues, brass/gold, bone).
// Every resulting colour already exists in the 64-colour world palette (ENV 0..33 + CAST_PAL 34..63), so the stage's
// final palette nearest pass keeps the cast pixels exact instead of approximating them.
//
// Run this BEFORE `node tools/gen-lod.cjs` so the phone/tablet LOD picks up the same palette/atlas.
// Usage: node tools/restyle-cast-palette.cjs
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const FILE = path.join(ROOT, 'public', 'scene', 'ink_cast.js');
const ENV = {
  ink: 0x05070d, indigo: 0x0a1422, navy: 0x122338, slate: 0x1d3550,
  umber: 0x1a120e, darkOak: 0x2b1c14, warmOak: 0x5f3c22, lightOak: 0x83572d, bone: 0xd8c9a6,
  brass: 0xcfa040, crimD: 0x681722, crim: 0x9c2731, brightCrim: 0xcf4338,
  flame: 0xb95614, orange: 0xea7c1e, deepGreen: 0x1d4433, bottle: 0x327048,
  moon: 0x4a7a98, paleMoon: 0x8fbcc8, steel: 0x2d5070, coldWhite: 0xd6ecec
};
// Index-aligned with the original CAST_PAL: 0-4 skin (unchanged), 5-9 hair, 10-15 cloth, 16-20 leather/linen/metal,
// 21-25 ember/ink/eyes/glow, 26-29 violet/rage/bone/ochre.
const HYBRID = [
  0xe6b092, 0xc98a66, 0x94614a, 0xf3d1ba, 0x75503b,
  0x16110f, ENV.darkOak, ENV.flame, ENV.coldWhite, ENV.warmOak,
  ENV.crimD, ENV.crim, ENV.deepGreen, ENV.bottle, ENV.navy, ENV.slate,
  ENV.warmOak, ENV.bone, ENV.moon, ENV.slate, ENV.brass,
  ENV.orange, ENV.ink, ENV.moon, ENV.bottle, ENV.paleMoon,
  ENV.steel, ENV.brightCrim, ENV.bone, ENV.lightOak
];
let src = fs.readFileSync(FILE, 'utf8');
const a = src.indexOf('pal: ['), b = src.indexOf(']', a);
if (a < 0 || b < a) { console.error('ink_cast.js palette array not found'); process.exit(1); }
const next = src.slice(0, a) + 'pal: [' + HYBRID.join(', ') + src.slice(b);
if (next !== src) { fs.writeFileSync(FILE, next); console.log('restyled palette in public/scene/ink_cast.js (' + HYBRID.length + ' swatches)'); }
else console.log('palette already restyled');
