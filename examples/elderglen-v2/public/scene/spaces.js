// Elderglen v2 — minimal village space prototypes (S1): stables, forest, herbalist hut interior, keep great hall.
// Built with the same Ink Studio pixel kit as tavern.js (S.box / S.ball / S.tube + per-pixel materials + baked lights),
// but with a coarse splat budget so every space loads fast and holds 60 fps on desktop and phone.
// Classic script: exposes window.EGMakeSpace(name, kit, G) -> { id, name, seed, interior, build(seed, opts) }.
// The tavern square (village_square) is the preliminary legacy scene square.js (EGMakeSquare); the castle and hut
// exteriors live in the branch worktree (see docs/STORY_CORE_V2.md §2.2) and can be mapped in later without touching this file.
(function (root) {
  'use strict';
  const DEG = Math.PI / 180;

  // 34 environment swatches (same ordering as tavern.js; indices 0..33, cast swatches are appended by padPalette).
  const ENV = [
    0x05070d, 0x0a1422, 0x122338, 0x1d3550, 0x2d5070, 0x4a7a98, 0x8fbcc8, 0xd6ecec,
    0x1a120e, 0x2b1c14, 0x42291a, 0x5f3c22, 0x83572d, 0xac7840, 0xd4a35c,
    0x8f6a26, 0xcfa040, 0xffe08a,
    0x3b0e16, 0x681722, 0x9c2731, 0xcf4338,
    0x4a1e0c, 0x7e3710, 0xb95614, 0xea7c1e, 0xffa63a, 0xffd06e, 0xfff0c0,
    0x0f231c, 0x1d4433, 0x327048, 0x62ad62,
    0xd8c9a6
  ];
  // ramps (palette index lists, dark -> light)
  const STONE_W = [0, 1, 2, 9, 10, 11, 12, 13, 14];
  const STONE_C = [0, 1, 2, 3, 3, 4, 5, 6];
  const STONE_D = [0, 1, 2, 3, 4, 5];
  const WOOD_W = [0, 1, 8, 9, 10, 11, 12, 13, 14];
  const WOOD_D = [0, 1, 8, 9, 10, 11, 12];
  const WOOD_C = [0, 1, 2, 3, 4, 5];
  const STRAW = [9, 10, 11, 12, 13, 14, 15, 16];
  const GRASS = [0, 1, 29, 30, 31];
  const LEAF_D = [0, 1, 29, 30, 30, 31];
  const LEAF_M = [0, 29, 30, 31, 31, 32];
  const MOSS = [0, 1, 29, 30, 31, 32, 33];
  const EARTH = [0, 1, 8, 9, 10, 11];
  const EARTH_D = [0, 1, 8, 9, 10];
  const WATER = [0, 1, 2, 3, 4, 5, 6];
  const WATER_D = [0, 1, 2, 3, 4];
  const IRON = [0, 1, 2, 2, 3, 4, 8, 9];
  const GOLD = [10, 11, 15, 16, 17, 28];
  const RED = [8, 18, 19, 20, 21];
  const RED_D = [0, 1, 8, 18, 19, 20];
  const BONE = [1, 2, 9, 10, 11, 12, 13, 14, 33, 28];
  const HORSE = [8, 9, 10, 11, 12];
  const EM_FIRE = { r: [24, 25, 26, 27], em: true };
  const EM_GOLD = { r: [26, 27, 28], em: true };
  const EM_SPIRIT = { r: [31, 32, 6], em: true };
  const EM_MOON = { r: [5, 6, 7], em: true };
  const RAMPS = { STONE_W, STONE_C, STONE_D, WOOD_W, WOOD_D, WOOD_C, STRAW, GRASS, LEAF_D, LEAF_M, MOSS, EARTH, EARTH_D, WATER, WATER_D, IRON, GOLD, RED, RED_D, BONE, HORSE };

  // ---------------------------------------------------------------- scene builders (each: (h) => void with helpers in h)
  const BUILD = {
    // ============================================================ STABLES — barn, stalls and yard
    stables(h) {
      const { box, ball, tube, L, hs } = h;
      const floor = { r: EARTH }, straw = { r: STRAW }, wood = { r: WOOD_W }, dark = { r: WOOD_D }, iron = { r: IRON }, water = { r: WATER }, hay = { r: [11, 12, 13, 14, 15, 16] };
      box(0, -0.2, 0, 9.2, 0.2, 6.6, floor, 0.17, 'floor');
      // straw bedding
      for (let i = 0; i < 9; i++) box(-3.6 + hs(i, 1, 3) * 7.2, 0.02, -2.2 + hs(i, 2, 3) * 4.0, 1.0 + hs(i, 3, 3) * 0.9, 0.03, 0.7 + hs(i, 4, 3) * 0.5, straw, 0.14, 'straw');
      // back wall + beams + low side walls
      box(0, 0, -3.0, 8.8, 3.2, 0.26, dark, 0.17, 'wall');
      for (const y of [1.15, 2.35]) box(0, y, -2.84, 8.9, 0.15, 0.14, { r: [0, 1, 8, 9] }, 0.13, 'beam');
      for (const x of [-4.35, -1.5, 1.5, 4.35]) tube([x, 0, -2.78], [x, 3.35, -2.78], 0.11, 0.1, { r: [0, 1, 8, 9, 10] }, 0.12, 'beam');
      box(-4.4, 0, -0.1, 0.22, 1.95, 5.7, wood, 0.17, 'wall');
      box(4.4, 0, -0.1, 0.22, 1.95, 5.7, wood, 0.17, 'wall');
      box(0, 3.3, -1.6, 8.9, 0.16, 3.4, { r: [0, 1, 8, 9] }, 0.2, 'roof');
      // stall partitions
      for (const x of [-1.55, 1.55]) {
        box(x, 0.1, -1.85, 0.14, 1.35, 2.0, wood, 0.13, 'stall');
        box(x, 1.45, -1.85, 0.2, 0.1, 2.1, dark, 0.11, 'stall');
      }
      // left stall: hay + horse (body, neck, head, legs, tail)
      ball(-3.15, 0.3, -2.3, 0.85, 0.42, 0.62, hay, 0.13);
      box(-2.85, 0.78, -1.95, 1.5, 0.72, 0.58, { r: HORSE }, 0.11, 'horse');
      box(-2.2, 1.38, -1.95, 0.34, 0.78, 0.3, { r: [8, 9, 10, 11] }, 0.09, 'horse');
      box(-2.02, 2.06, -1.95, 0.56, 0.3, 0.26, { r: [9, 10, 11, 12] }, 0.08, 'horse');
      for (const [lx, lz] of [[-3.35, -2.12], [-2.35, -2.12], [-3.35, -1.78], [-2.35, -1.78]]) box(lx, 0, lz, 0.14, 0.8, 0.14, { r: [8, 9, 10] }, 0.09, 'horse');
      tube([-3.62, 1.3, -1.95], [-3.82, 0.55, -1.88], 0.07, 0.03, { r: [0, 1, 8, 9] }, 0.08, 'horse');
      // right stall: trough with water + hay + saddle on the rail
      box(2.75, 0.05, -2.2, 1.45, 0.5, 0.6, dark, 0.12, 'trough');
      box(2.75, 0.55, -2.2, 1.28, 0.04, 0.44, water, 0.12, 'trough');
      ball(3.4, 0.3, -1.35, 0.65, 0.36, 0.5, hay, 0.13);
      ball(1.55, 1.78, -1.5, 0.28, 0.2, 0.34, { r: RED }, 0.1, 'stall');
      // middle stall: hay bale, rope coil, bucket
      box(0, 0.05, -2.25, 1.3, 0.62, 0.75, hay, 0.12, 'stall');
      ball(0.4, 0.72, -2.2, 0.24, 0.1, 0.24, { r: [12, 13, 14, 15] }, 0.09, 'stall');
      ball(-0.45, 0.75, -1.75, 0.2, 0.2, 0.2, iron, 0.09, 'stall');
      // lanterns on the posts
      for (const [lx, ly, lz] of [[-1.5, 2.25, -2.4], [1.5, 2.25, -2.4]]) {
        box(lx, ly, lz, 0.2, 0.26, 0.2, iron, 0.08, 'lantern');
        ball(lx, ly + 0.02, lz + 0.02, 0.09, 0.13, 0.09, EM_GOLD, 0.06, 'lantern');
        L([lx, ly, lz + 0.3], 5.6, 1.12);
      }
      // barrels + crates + pitchfork by the right fence (yard side)
      for (const [bx, bz] of [[3.2, 1.4], [3.75, 1.95]]) { tube([bx, 0, bz], [bx, 0.86, bz], 0.3, 0.3, { r: WOOD_W }, 0.13, 'yard'); box(bx, 0.18, bz, 0.66, 0.08, 0.66, iron, 0.12, 'yard'); }
      box(-3.5, 0, 1.7, 0.85, 0.7, 0.85, wood, 0.14, 'yard');
      tube([-2.5, 0.05, 1.3], [-2.25, 1.75, 1.55], 0.045, 0.04, { r: [9, 10, 11] }, 0.09, 'yard');
      for (const dx of [-0.14, 0, 0.14]) tube([-2.25, 1.75, 1.55], [-2.2 + dx, 2.05, 1.6], 0.03, 0.015, { r: [0, 1, 2, 3] }, 0.06, 'yard');
      // saddles + harness on the back wall
      ball(-0.5, 1.75, -2.62, 0.34, 0.3, 0.16, { r: RED_D }, 0.1, 'wall');
      ball(0.5, 1.85, -2.62, 0.3, 0.26, 0.14, { r: [9, 10, 11, 12] }, 0.1, 'wall');
      L([0, 2.6, 1.2], 7.5, 0.5);
    },

    // ============================================================ FOREST — moonlit path, trees and the black mere
    forest(h) {
      const { box, ball, tube, L, hs } = h;
      const earth = { r: EARTH_D }, path = { r: STONE_W }, trunk = { r: [0, 1, 8, 9, 10] }, leafD = { r: LEAF_D }, leafM = { r: LEAF_M }, grass = { r: GRASS }, water = { r: WATER_D }, stone = { r: STONE_C };
      box(0, -0.26, 0, 13, 0.26, 11, earth, 0.22, 'ground');
      // winding path
      box(-0.5, 0.0, 2.7, 1.7, 0.05, 1.7, path, 0.17, 'path');
      box(0.1, 0.0, 1.2, 1.6, 0.05, 1.9, path, 0.17, 'path');
      box(0.7, 0.0, -0.4, 1.5, 0.05, 1.7, path, 0.17, 'path');
      box(1.3, 0.0, -1.9, 1.4, 0.05, 1.6, path, 0.17, 'path');
      // the black mere (left) with moon glints
      box(-2.6, 0.0, -1.8, 3.0, 0.06, 2.5, water, 0.18, 'mere');
      for (const [gx, gz, gw] of [[-3.1, -2.2, 0.7], [-2.2, -1.5, 0.5], [-3.4, -1.1, 0.4], [-1.9, -2.5, 0.45]]) box(gx, 0.07, gz, gw, 0.02, 0.14, EM_MOON, 0.1, 'mere');
      // trees: trunk + layered canopy
      const trees = [[-5.0, -2.9, 4.8, 0.2], [-3.2, -3.6, 5.4, -0.15], [-1.0, -3.5, 4.4, 0.1], [1.2, -3.7, 5.2, -0.1], [3.3, -3.3, 4.6, 0.2], [5.1, -2.5, 5.0, -0.15], [-5.3, -0.3, 4.2, 0.1], [5.2, -0.6, 4.6, -0.1], [-4.9, 2.0, 3.7, -0.1], [4.9, 2.1, 3.9, 0.12], [-5.2, 3.6, 4.0, 0.1], [5.3, 3.5, 4.1, -0.1]];
      for (let i = 0; i < trees.length; i++) {
        const [x, z, hgt, lean] = trees[i];
        tube([x, 0, z], [x + lean, hgt * 0.72, z], 0.26, 0.16, trunk, 0.17, 'tree');
        ball(x + lean, hgt * 0.8, z, 1.45, 1.05, 1.25, leafD, 0.19, 'tree');
        ball(x + lean - 0.8, hgt * 0.7, z + 0.3, 0.95, 0.75, 0.9, leafD, 0.18, 'tree');
        ball(x + lean + 0.85, hgt * 0.74, z - 0.25, 1.0, 0.8, 0.9, leafM, 0.18, 'tree');
        ball(x + lean + 0.1, hgt * 0.94, z, 0.8, 0.6, 0.75, leafM, 0.17, 'tree');
      }
      // bushes and grass tufts
      for (const [bx, bz, r] of [[-1.6, 2.9, 0.55], [2.9, 2.6, 0.6], [3.4, 0.6, 0.5], [-3.9, 0.9, 0.55], [2.2, -2.9, 0.5], [-0.5, -2.9, 0.5]]) ball(bx, 0.32, bz, r, r * 0.7, r * 0.85, leafD, 0.15, 'bush');
      for (let i = 0; i < 22; i++) { const gx = -5 + hs(i, 31, 2) * 10, gz = -3 + hs(i, 37, 2) * 6.4; if (Math.abs(gx - 0.3) < 1.4 && Math.abs(gz + 0.3) < 2.6) continue; box(gx, 0.0, gz, 0.12, 0.3 + hs(i, 41, 2) * 0.25, 0.12, grass, 0.1, 'grass'); }
      // rune stone in the clearing with a faint glow
      box(-0.7, 0.0, -1.05, 0.55, 1.55, 0.32, stone, 0.13, 'rune');
      box(-0.7, 0.55, -0.86, 0.2, 0.12, 0.05, EM_SPIRIT, 0.08, 'rune');
      box(-0.7, 0.85, -0.86, 0.2, 0.2, 0.05, EM_SPIRIT, 0.08, 'rune');
      box(-0.7, 1.2, -0.86, 0.12, 0.12, 0.05, EM_SPIRIT, 0.08, 'rune');
      // reeds at the mere edge
      for (let i = 0; i < 12; i++) { const rx = -4.0 + hs(i, 51, 2) * 2.5, rz = -0.7 + hs(i, 57, 2) * 1.1; tube([rx, 0.05, rz], [rx + (hs(i, 59, 2) - 0.5) * 0.3, 0.9 + hs(i, 61, 2) * 0.5, rz], 0.03, 0.015, { r: [30, 31, 32] }, 0.08, 'reed'); }
      // fireflies
      for (let i = 0; i < 18; i++) ball(-3.2 + hs(i, 67, 2) * 6.2, 0.5 + hs(i, 71, 2) * 2.4, -2.4 + hs(i, 73, 2) * 4.2, 0.035, 0.035, 0.035, { r: [31, 32, 6], em: true }, 0.05, 'firefly');
      // moon glow pool + cool fill
      L([-2.6, 2.4, -1.9], 7.0, 0.75);
      L([0.4, 4.2, 1.4], 9.5, 0.42);
    },

    // ============================================================ HUT INTERIOR — the herbalist's hearth, shelves and table
    hut_in(h) {
      const { box, ball, tube, L, hs } = h;
      const floor = { r: WOOD_C.concat([10, 11]) }, wood = { r: WOOD_W }, dark = { r: WOOD_D }, stone = { r: STONE_W }, moss = { r: MOSS }, iron = { r: IRON }, oak = { r: [9, 10, 11, 12, 13] }, herb = { r: [30, 31, 32, 33] };
      box(0, -0.2, 0, 6.8, 0.2, 5.8, floor, 0.17, 'floor');
      ball(0.3, 0.03, 0.7, 1.35, 0.03, 1.05, { r: [18, 19, 20, 30] }, 0.12, 'rug');
      box(0, 0, -2.7, 6.8, 3.3, 0.26, moss, 0.18, 'wall');
      box(-3.3, 0, 0, 0.24, 3.3, 5.8, dark, 0.19, 'wall');
      box(3.3, 0, 0, 0.24, 3.3, 5.8, dark, 0.19, 'wall');
      for (const x of [-1.7, 0.4, 2.2]) box(x, 3.18, -0.5, 0.2, 0.24, 5.4, { r: [0, 1, 8, 9, 10] }, 0.17, 'beam');
      // hearth + chimney breast + cauldron
      box(-2.15, 0, -2.25, 1.8, 1.9, 0.86, stone, 0.15, 'hearth');
      box(-2.15, 0.18, -1.86, 0.96, 1.08, 0.2, { r: [0, 1, 2] }, 0.11, 'hearth');
      box(-2.15, 1.95, -2.35, 1.55, 1.4, 0.7, stone, 0.18, 'hearth');
      ball(-2.15, 0.5, -1.74, 0.4, 0.34, 0.18, EM_FIRE, 0.09, 'hearth');
      ball(-1.95, 0.42, -1.7, 0.2, 0.2, 0.12, { r: [27, 28], em: true }, 0.07, 'hearth');
      ball(-2.15, 0.98, -1.45, 0.44, 0.34, 0.44, { r: [0, 1, 2, 3] }, 0.1, 'cauldron');
      for (const dx of [-0.3, 0, 0.3]) tube([-2.15 + dx, 0, -1.45], [-2.15 + dx * 0.7, 0.68, -1.45], 0.04, 0.04, iron, 0.07, 'cauldron');
      ball(-2.15, 1.33, -1.45, 0.33, 0.05, 0.33, EM_SPIRIT, 0.08, 'cauldron');
      // shelves with jars on the back wall (right)
      for (let i = 0; i < 3; i++) {
        const sy = 1.15 + i * 0.56;
        box(1.55, sy, -2.46, 2.5, 0.08, 0.36, oak, 0.11, 'shelf');
        for (let j = 0; j < 8; j++) {
          const jx = 0.42 + j * 0.32, kind = (i * 3 + j) % 4;
          const mat = kind === 0 ? { r: [31, 32, 6] } : kind === 1 ? { r: [15, 16, 17, 28] } : kind === 2 ? { r: [22, 23, 24, 25] } : { r: [5, 6, 7] };
          ball(jx, sy + 0.14, -2.42, 0.085, 0.12 + (j % 2) * 0.03, 0.085, mat, 0.07, 'jar');
        }
      }
      // hanging herb bundles from the beams
      for (const [hx, hz] of [[0.5, -1.25], [1.25, -1.65], [-0.45, -1.5], [2.0, -1.1]]) {
        tube([hx, 3.08, hz], [hx, 2.5, hz], 0.02, 0.02, { r: [0, 1] }, 0.06, 'herb');
        ball(hx, 2.36, hz, 0.15, 0.2, 0.15, herb, 0.08, 'herb');
      }
      // table + legs + things on it
      box(-0.1, 0.82, -0.25, 1.95, 0.14, 1.1, oak, 0.12, 'table');
      for (const [lx, lz] of [[-0.95, -0.65], [0.75, -0.65], [-0.95, 0.15], [0.75, 0.15]]) box(lx, 0, lz, 0.14, 0.82, 0.14, dark, 0.1, 'table');
      ball(-0.55, 0.99, -0.3, 0.16, 0.1, 0.16, { r: STONE_C }, 0.08, 'table');
      ball(-0.25, 0.98, -0.1, 0.13, 0.08, 0.13, { r: [30, 31, 32] }, 0.07, 'table');
      ball(0.35, 1.0, -0.35, 0.08, 0.16, 0.08, { r: [5, 6, 7] }, 0.07, 'table');
      ball(0.55, 0.99, -0.1, 0.09, 0.14, 0.09, { r: [22, 23, 24] }, 0.07, 'table');
      for (const cx of [-0.05, 0.22]) { box(cx, 0.96, -0.55, 0.06, 0.22, 0.06, { r: BONE }, 0.06, 'table'); ball(cx, 1.24, -0.55, 0.045, 0.07, 0.045, EM_GOLD, 0.055, 'table'); }
      // stool, door slab, broom
      box(0.95, 0, 0.75, 0.5, 0.46, 0.5, oak, 0.1, 'stool');
      box(3.16, 0, 1.35, 0.14, 1.95, 0.98, { r: [0, 1, 8, 9, 10, 11] }, 0.13, 'door');
      tube([2.55, 0.05, 1.95], [2.8, 1.55, 1.6], 0.04, 0.04, { r: [9, 10, 11] }, 0.08, 'broom');
      box(2.56, 0.0, 1.96, 0.26, 0.3, 0.2, { r: [11, 12, 13, 14] }, 0.09, 'broom');
      // light
      L([-2.15, 1.0, -1.25], 6.2, 1.25);
      L([0.1, 1.95, -0.45], 4.4, 0.72);
      L([1.7, 2.35, -2.05], 3.8, 0.52);
    },

    // ============================================================ KEEP GREAT HALL — columns, dais, long table, braziers
    castle_in(h) {
      const { box, ball, tube, L, hs } = h;
      const floor = { r: STONE_W }, stone = { r: STONE_C }, darkStone = { r: STONE_D }, col = { r: [0, 1, 2, 3, 4, 5, 6] }, oak = { r: [8, 9, 10, 11, 12] }, iron = { r: IRON }, red = { r: RED }, redD = { r: RED_D };
      box(0, -0.2, 0, 10.4, 0.2, 7.8, floor, 0.22, 'floor');
      box(0, 0.0, 0.7, 1.6, 0.04, 5.8, redD, 0.17, 'runner');
      box(0, 0, -3.75, 10.4, 5.2, 0.34, stone, 0.24, 'wall');
      box(-5.1, 0, 0, 0.34, 5.2, 7.8, stone, 0.26, 'wall');
      box(5.1, 0, 0, 0.34, 5.2, 7.8, stone, 0.26, 'wall');
      // columns
      for (const [x, z] of [[-2.95, -1.3], [2.95, -1.3], [-2.95, 1.1], [2.95, 1.1]]) {
        box(x, 0, z, 0.86, 0.35, 0.86, darkStone, 0.15, 'column');
        tube([x, 0.35, z], [x, 4.55, z], 0.31, 0.27, col, 0.18, 'column');
        box(x, 4.55, z, 0.92, 0.3, 0.92, darkStone, 0.14, 'column');
      }
      // dais + throne
      box(0, 0, -2.65, 3.8, 0.24, 2.05, darkStone, 0.16, 'dais');
      box(0, 0.24, -2.85, 2.8, 0.24, 1.6, darkStone, 0.16, 'dais');
      box(0, 0.48, -3.0, 1.05, 0.52, 0.75, { r: [0, 1, 2, 3, 4] }, 0.12, 'throne');
      box(0, 1.0, -3.32, 1.15, 1.65, 0.22, { r: [0, 1, 2, 3, 4] }, 0.12, 'throne');
      box(0, 0.98, -2.98, 0.8, 0.1, 0.6, red, 0.1, 'throne');
      for (const fx of [-0.55, 0.55]) ball(fx, 2.68, -3.32, 0.11, 0.13, 0.11, { r: GOLD }, 0.08, 'throne');
      // banners on the back wall
      for (const bx of [-2.6, 2.6]) { box(bx, 2.5, -3.55, 1.15, 2.05, 0.07, { r: [18, 19, 20, 21] }, 0.13, 'banner'); ball(bx, 3.55, -3.48, 0.23, 0.23, 0.05, { r: [15, 16, 17, 28], em: true }, 0.08, 'banner'); }
      // long table + benches + candles
      box(-0.1, 0.82, 1.05, 3.3, 0.15, 0.95, oak, 0.14, 'table');
      for (const [lx, lz] of [[-1.5, 0.7], [1.3, 0.7], [-1.5, 1.4], [1.3, 1.4]]) box(lx, 0, lz, 0.16, 0.82, 0.16, { r: [0, 1, 8, 9, 10] }, 0.11, 'table');
      for (const bz of [0.2, 1.9]) { box(-0.1, 0.36, bz, 3.1, 0.1, 0.36, { r: [8, 9, 10, 11] }, 0.12, 'bench'); for (const bx of [-1.35, 1.15]) box(bx, 0, bz, 0.14, 0.36, 0.32, { r: [0, 1, 8, 9] }, 0.1, 'bench'); }
      for (const cx of [-1.2, -0.45, 0.35, 1.1]) { box(cx, 0.97, 1.05, 0.07, 0.16, 0.07, { r: BONE }, 0.06, 'table'); ball(cx, 1.2, 1.05, 0.05, 0.075, 0.05, EM_GOLD, 0.055, 'table'); }
      ball(0.0, 1.04, 1.0, 0.16, 0.1, 0.16, { r: [15, 16, 17] }, 0.08, 'table');
      // braziers
      for (const bx of [-4.1, 4.1]) {
        for (const dx of [-0.22, 0.22]) tube([bx + dx, 0, -2.0 + dx], [bx + dx * 0.4, 1.1, -2.0], 0.045, 0.04, iron, 0.08, 'brazier');
        ball(bx, 1.2, -2.0, 0.36, 0.2, 0.36, { r: [0, 1, 2, 3] }, 0.1, 'brazier');
        ball(bx, 1.46, -2.0, 0.26, 0.26, 0.26, EM_FIRE, 0.09, 'brazier');
        L([bx, 1.75, -1.8], 5.8, 1.18);
      }
      // iron chandelier ring with candles
      tube([0, 5.2, 0.6], [0, 4.35, 0.6], 0.035, 0.035, iron, 0.08, 'chandelier');
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; ball(Math.cos(a) * 0.62, 4.3, 0.6 + Math.sin(a) * 0.62 * 0.5, 0.06, 0.09, 0.06, EM_GOLD, 0.06, 'chandelier'); }
      L([0, 4.2, 0.6], 8.0, 0.95);
      L([0, 3.0, 2.2], 6.5, 0.42);
    }
  };

  const META = {
    stables: { id: 'stables', name: 'The Stables', spaceId: 'stables_in', kernelLoc: 'stables', interior: true, seed: 21, cam: { target: [0, 1.15, -0.85], dist: 7.3, yaw: 0.035, pitch: 0.14, fov: 56 * DEG }, radius: 9.5, sun: [0.3, 0.82, 0.45], sunK: 0.16, amb: 0.23, sky: 0.1, aoK: 0.22, playerSpot: [0, 2.5],
      hotspots: [{ id: 'go_square', label: 'The stable yard gate', sub: 'Out to the village square', x: 0, y: 1.3, z: 2.8 }, { id: 'middle_stall', label: 'The middle stall', sub: 'Hay, rope and a bucket', x: 0, y: 1.3, z: -2.2 }, { id: 'horse', label: 'Igan\'s grey', sub: 'A tired plough-horse', x: -2.8, y: 1.8, z: -1.95 }, { id: 'trough', label: 'The trough', sub: 'Cold water', x: 2.75, y: 1.0, z: -2.2 }] },
    forest: { id: 'forest', name: 'The Forest', spaceId: 'forest', kernelLoc: 'forest', interior: false, seed: 33, cam: { target: [0, 1.6, -1.0], dist: 10.2, yaw: -0.05, pitch: 0.13, fov: 56 * DEG }, radius: 12, sun: [0.32, 0.8, 0.46], sunK: 0.06, amb: 0.095, sky: 0.085, aoK: 0.3, playerSpot: [0.2, 3.2],
      hotspots: [{ id: 'go_square', label: 'The square road', sub: 'Back to the village', x: 0.2, y: 1.2, z: 3.6 }, { id: 'mere', label: 'The black mere', sub: 'Moon glints on still water', x: -2.6, y: 0.7, z: -1.8 }, { id: 'rune_stone', label: 'The rune stone', sub: 'Old marks, faintly glowing', x: -0.7, y: 1.5, z: -1.0 }] },
    hut_in: { id: 'hut_in', name: 'The Herbalist\'s Hut', spaceId: 'hut_in', kernelLoc: 'herbalist_shack', interior: true, seed: 41, cam: { target: [0, 1.25, -0.9], dist: 6.9, yaw: 0.02, pitch: 0.09, fov: 56 * DEG }, radius: 8, sun: [0.4, 0.75, 0.45], sunK: 0.04, amb: 0.2, sky: 0.04, aoK: 0.24, fire: true, playerSpot: [1.6, 1.2],
      hotspots: [{ id: 'go_square', label: 'The crooked door', sub: 'Back to the forest edge', x: 3.0, y: 1.3, z: 1.35 }, { id: 'hearth', label: 'The hearth & cauldron', sub: 'Something green simmers', x: -2.15, y: 1.25, z: -1.9 }, { id: 'shelves', label: 'Drying shelves', sub: 'Jars, phials and hanging herbs', x: 1.55, y: 1.9, z: -2.4 }, { id: 'table', label: 'The work table', sub: 'Mortar, bowls and candles', x: -0.1, y: 1.15, z: -0.25 }] },
    castle_in: { id: 'castle_in', name: 'The Keep — Great Hall', spaceId: 'castle_in', kernelLoc: 'lord_castle', interior: true, seed: 53, cam: { target: [0, 1.85, -1.2], dist: 10.0, yaw: -0.02, pitch: 0.1, fov: 56 * DEG }, radius: 11, sun: [0.2, 0.8, 0.5], sunK: 0.05, amb: 0.13, sky: 0.05, aoK: 0.26, fire: true, playerSpot: [0, 3.1],
      hotspots: [{ id: 'go_square', label: 'The keep gate', sub: 'Out to the square', x: 0, y: 1.3, z: 3.5 }, { id: 'throne', label: 'The Lord\'s seat', sub: 'A cold chair on a stone dais', x: 0, y: 1.9, z: -2.95 }, { id: 'table', label: 'The long table', sub: 'Candles, benches and old stains', x: -0.1, y: 1.25, z: 1.05 }, { id: 'banner_w', label: 'Serpent banner', sub: 'The Harmon sigil on crimson', x: -2.6, y: 3.5, z: -3.5 }] }
  };

  function buildSpace(def, seed, opts) {
    opts = opts || {};
    const kit = opts.kit, G = opts.G || root.EGCast;
    const PAL = G && G.padPalette ? G.padPalette(ENV) : ENV.slice();
    const KIT = kit.KIT, V = KIT.V;
    const B = kit.makeBuilder(seed || def.seed || 7, PAL), S = KIT.sculpt(kit.makeSculpt(B));
    const HK = 44;
    S.pixel = true; S.pixelSize(HK);
    S.sun = V.norm(def.sun || [0.25, 0.85, 0.4]); S.sunK = def.sunK == null ? 0.1 : def.sunK; S.amb = def.amb == null ? 0.16 : def.amb; S.sky = def.sky == null ? 0.06 : def.sky; S.aoK = def.aoK == null ? 0.24 : def.aoK;
    const L = (p, r, s, sh) => S.lights.push({ p, r, s, sh: !!sh });
    const hs = (i, j, k) => { const v = Math.sin(i * 127.1 + j * 311.7 + (k || 0) * 74.7) * 43758.5453; return v - Math.floor(v); };
    // RS = authored splat density factor; opts.spacing coarsens everything for phone / low detail (1.55 → ~2.4x fewer splats).
    // RF is mutable: cast sculpting temporarily restores the authored density (DS) so people stay crisp.
    const RS = 0.5, SP = opts.spacing != null ? +opts.spacing : 1; let RF = RS * SP;
    const box = (x, yBase, z, w, hgt, d, mat, res, tag) => S.box([x, yBase + hgt / 2, z], [w / 2, hgt / 2, d / 2], mat, { res: (res || 0.14) * RF, ...(tag ? { tag } : {}) });
    const ball = (x, y, z, rx, ry, rz, mat, res, tag) => S.ball([x, y, z], [rx, ry, rz], mat, { res: (res || 0.12) * RF, ...(tag ? { tag } : {}) });
    const tube = (a, b, r1, r2, mat, res, tag) => S.tube([a, b], r1, r2, mat, { res: (res || 0.12) * RF, ...(tag ? { tag } : {}) });
    BUILD[def.id]({ S, B, V, L, box, ball, tube, hs });
    // cast (optional, same pattern as tavern.js): Mira & Bram as imported ink meshes, the rest as splat puppets
    const ALL = (G && G.ALL_IDS) || [];
    const actorList = Array.isArray(opts.actors) ? opts.actors.map(a => (a && a.id) ? a : { id: a, mood: 'calm' }) : [];
    const wanted = new Set(actorList.map(a => a.id));
    let inkTags = null, inkActors = null;
    if (wanted.size && ALL.length) {
      const DS = (root.EGGraphics && typeof root.EGGraphics.detailScale === 'function') ? root.EGGraphics.detailScale() : 1;
      const prevRF = RF; RF = DS;
      inkTags = {}; inkActors = {};
      for (const id of ['mira', 'bram']) {
        if (!wanted.has(id)) continue;
        const r = G.restFor(id);
        const tk = G.sculptInkMark ? G.sculptInkMark(S, B, id, r, {}) : null;
        if (tk) Object.assign(inkTags, tk);
        const actor = G.makeInkActor ? G.makeInkActor(KIT, id) : null;
        if (actor) inkActors[id] = actor; else G.sculptPerson(S, B, id, G.lookOf(id), r[0], r[1], r[2]);
      }
      for (const id of ALL) { if (id === 'mira' || id === 'bram' || !wanted.has(id)) continue; const r = G.restFor(id); G.sculptPerson(S, B, id, G.lookOf(id), r[0], r[1], r[2]); }
      RF = prevRF;
    }
    const tags = KIT.deform.tags(S);
    if (inkTags) Object.assign(tags, inkTags);
    S.bake();
    const W = B.finish({ cam: Object.assign({ sway: 0 }, def.cam), detail: HK, radius: def.radius || 9, dither: 0.32, look: { pixel: true } });
    W.spaceId = def.spaceId; W.kernelLoc = def.kernelLoc; W.spaceName = def.name;
    W.playerSpot = (def.playerSpot || [0, 2.6]).slice();
    W.actorOverride = {};
    W.setActorOverride = (id, st) => { if (st) W.actorOverride[id] = st; else delete W.actorOverride[id]; };
    W.clearActorOverrides = () => { for (const k of Object.keys(W.actorOverride)) delete W.actorOverride[k]; };
    W.stageFx = { hearth: def.fire ? 1 : 0, lamps: 1, candles: 1, chandelier: 0, moon: 1 };
    W.getHotspots = () => (def.hotspots || []).map(o => Object.assign({ kind: 'object' }, o));
    W.livingScene = null; W.livingParts = {}; W.paintedFaces = null; W.atlas = null; W.palOriginal = null;
    if (wanted.size && G && G.attachCast) {
      // simple per-space choreography: k-th present actor stands on the k-th spot (idle); the stage re-directs actors each turn
      const spots = def.spots || [[0, 1.3, 180], [-1.5, 1.1, 20], [1.5, 1.1, -20], [0, 2.1, 0]];
      const placed = {};
      const choreo = (state, id) => {
        let k = placed[id];
        if (k === undefined) { let n = 0; for (const o of state.order) { if (o === id) break; n++; } k = placed[id] = n % spots.length; }
        const sp = spots[k]; return { x: sp[0], z: sp[1], yaw: sp[2] || 0, mode: 'idle' };
      };
      const objects = (def.hotspots || []).map(o => ({ id: o.id, label: o.label, sub: o.sub || '', prompt: o.prompt || o.label, x: o.x, y: o.y, z: o.z }));
      const castOpts = Object.assign({}, opts, { actors: actorList });
      G.attachCast(W, KIT, tags, { playerSpot: W.playerSpot, choreo, objects, rigs: G.INK_RIGS, inkActors }, castOpts);
    }
    W._tags = tags; W._space = true;
    return W;
  }

  function makeSpace(name, kit, G) {
    const def = META[name];
    if (!def) throw new Error('Unknown space: ' + name);
    return { id: def.id, name: def.name, spaceId: def.spaceId, kernelLoc: def.kernelLoc, interior: !!def.interior, seed: def.seed,
      build(seed, opts) { return buildSpace(def, seed || def.seed, Object.assign({ kit, G }, opts || {})); } };
  }

  makeSpace.META = META;
  const api = { makeSpace, META, BUILD, ENV, RAMPS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EGMakeSpace = makeSpace;
})(typeof globalThis !== 'undefined' ? globalThis : this);
