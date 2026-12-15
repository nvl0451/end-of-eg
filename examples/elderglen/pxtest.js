// Probe 3: hue-shifted ramps + baked point lights + pixel patterns + dither.
(function (root) {
  function makePxTest(kit, G) {
    const { KIT: K, makeBuilder, makeSculpt } = kit;
    const V = K.V;
    function build(seed) {
      const pal = [
        0x05070d, 0x0a1422, 0x122338, 0x1d3550, 0x2d5070, 0x4a7a98, 0x8fbcc8, 0xd6ecec,
        0x1a120e, 0x2b1c14, 0x42291a, 0x5f3c22, 0x83572d, 0xac7840, 0xd4a35c,
        0x8f6a26, 0xcfa040, 0xffe08a,
        0x3b0e16, 0x681722, 0x9c2731, 0xcf4338,
        0x4a1e0c, 0x7e3710, 0xb95614, 0xea7c1e, 0xffa63a, 0xffd06e, 0xfff0c0,
        0x0f231c, 0x1d4433, 0x327048, 0x62ad62,
        0xd8c9a6
      ];
      const B = makeBuilder(seed || 21, pal), S = K.sculpt(makeSculpt(B));
      S.pixel = true;
      S.pixelSize(47);
      S.sun = V.norm([-0.35, 0.85, 0.4]); S.sunK = 0.05; S.amb = 0.085; S.sky = 0.05; S.aoK = 0.3;
      const near = (x, y, z, list) => { let best = 9; for (const l of list) { const d = Math.hypot(x - l[0], y - l[1], z - l[2]) / l[3]; if (d < best) best = d; } return best; };
      // hue zones: warm ramps near the fire & candles, cool near the window, dark elsewhere
      const WARM = [[0.6, 1.2, -3.7, 4.2], [2.6, 1.6, -0.6, 2.2], [-1.9, 1.2, -0.8, 1.8], [-0.2, 1.2, -1.1, 1.8]];
      const COOL = [[-4.7, 3.0, -2.0, 3.2], [-4.7, 3.0, 0.6, 2.6]];
      const stoneW = [0, 1, 2, 9, 10, 11, 12, 13, 14, 33, 28];
      const stoneC = [0, 1, 2, 3, 4, 5, 6, 7, 33];
      const woodR = [0, 1, 8, 9, 10, 11, 12, 13, 14];
      const woodC = [0, 1, 2, 3, 4, 3, 4, 5];
      const ironR = [0, 1, 2, 3, 4, 5, 6, 7];
      const isCool = (x, y, z) => near(x, y, z, COOL) < 1;
      const stone = Object.assign(K.pixel.masonry({ r: stoneW, joint: 2, stone: [13, 6], vary: 0.3, seed: 7 }), { rf: (x, y, z) => isCool(x, y, z) ? stoneC : stoneW });
      const planks = K.pixel.planks({ r: woodR, width: 11, along: 'z', seed: 11 });
      const floorM = Object.assign({}, planks, { rf: (x, y, z) => isCool(x, y, z) ? woodC : woodR });
      const oak = { r: woodR };
      const oakM = K.pixel.planks({ r: woodR, width: 8, along: 'x', seed: 3 });
      const iron = { r: ironR };
      const dark = { r: [0, 1, 2] };
      S.lights.push({ p: [0.6, 1.35, -3.05], r: 7.8, s: 2.25, sh: true });
      S.lights.push({ p: [0.6, 1.1, -3.4], r: 3.2, s: 0.75 });
      S.lights.push({ p: [2.6, 1.7, -0.6], r: 3.4, s: 1.0 });
      S.lights.push({ p: [-1.9, 1.5, -0.75], r: 3.2, s: 1.0 });
      S.lights.push({ p: [-0.2, 1.5, -1.1], r: 3.2, s: 1.0 });
      S.lights.push({ p: [-4.7, 3.0, -2.0], r: 4.2, s: 0.5 });
      S.lights.push({ p: [-4.7, 3.0, 0.6], r: 3.8, s: 0.45 });

      S.box([0, -0.12, -1], [4.6, 0.12, 4.4], floorM, { res: 0.03, rd: 0.03, tag: 'floor' });
      S.box([0, 2.4, -4.65], [4.65, 2.55, 0.1], stone, { res: 0.034, rd: 0.03, tag: 'wall' });
      S.box([-4.65, 2.4, -1], [0.1, 2.55, 3.75], stone, { res: 0.03, rd: 0.03, tag: 'wall' });
      S.box([4.65, 2.4, -1], [0.1, 2.55, 3.75], stone, { res: 0.036, rd: 0.03, tag: 'wall' });
      S.box([0, 5.0, -1], [4.65, 0.1, 3.75], { r: [0, 1, 8, 9, 10] }, { res: 0.04, tag: 'ceil' });
      for (const z of [-3.6, -1.9, -0.2, 1.5, 3.2]) S.box([0, 4.78, z], [4.6, 0.12, 0.13], { r: [8, 9, 10, 11, 12] }, { res: 0.028, tag: 'beam' });
      // table
      S.box([-1.2, 0.86, -0.9], [1.7, 0.06, 0.58], oakM, { res: 0.016, rd: 0.03, tag: 'table' });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) S.box([-1.2 + sx * 1.45, 0.42, -0.9 + sz * 0.44], [0.07, 0.42, 0.07], oak, { res: 0.018, tag: 'table' });
      S.box([-1.2, 0.46, 0.02], [1.6, 0.045, 0.16], oakM, { res: 0.018, tag: 'bench' });
      for (const sx of [-1, 1]) S.box([-1.2 + sx * 1.3, 0.22, 0.02], [0.07, 0.22, 0.14], { r: [8, 9, 10] }, { res: 0.018 });
      S.barrel({ at: [2.9, 0, -1.6], h: 1.1, r: 0.44, mat: K.pixel.planks({ r: woodR, width: 3, along: 'y', seed: 4 }), hoop: iron });
      S.crate({ at: [3.3, 0, 0.4], size: [0.36, 0.36, 0.36], mat: K.pixel.planks({ r: woodR, width: 4, along: 'x', seed: 5 }), edge: { r: [9, 10, 11] } });
      // hearth
      S.box([0.6, 1.15, -4.28], [1.35, 1.25, 0.45], stone, { res: 0.03, rd: 0.04, tag: 'hearth' });
      S.box([0.6, 0.55, -3.78], [0.72, 0.58, 0.08], { r: [0, 1], em: true, v: 0.05 }, { res: 0.03, ghost: true, tag: 'hearth' });
      S.box([0.6, 3.0, -3.72], [1.7, 0.09, 0.5], K.pixel.planks({ r: woodR, width: 6, along: 'x', seed: 9 }), { res: 0.02, rd: 0.03, tag: 'mantel' });
      for (const [dx, h, r, m1] of [[0, 1.1, 0.32, 24], [-0.34, 0.8, 0.2, 24], [0.34, 0.85, 0.21, 24], [0.05, 0.7, 0.16, 25], [-0.12, 0.5, 0.1, 26]]) S.lathe([0.6 + dx, 0.42, -3.66], h, t => r * Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.86)), 0.9) * (1 - t * 0.45), { r: [m1], em: true }, { res: 0.012, ghost: true, objectId: 'hearth-fire', tag: 'flame' });
      for (const [cx, cz] of [[-1.9, -0.75], [-0.2, -1.1]]) {
        S.lathe([cx, 0.92, cz], 0.03, [0.15, 0.12], { r: [2, 3, 4] }, { res: 0.014 });
        S.lathe([cx, 0.95, cz], 0.24, [0.03, 0.024], { r: [33, 28] }, { res: 0.012 });
        S.ball([cx, 1.24, cz], [0.028, 0.065, 0.028], { r: [26], em: true }, { res: 0.01, ghost: true, objectId: 'candle-flame' });
        S.ball([cx, 1.225, cz], [0.017, 0.035, 0.017], { r: [27], em: true }, { res: 0.012, ghost: true, objectId: 'candle-flame' });
      }
      S.bake();
      const W = B.finish({
        cam: { target: [0.15, 1.8, -1.8], dist: 7.2, yaw: -0.2, pitch: 0.085, sway: 0, fov: 56 * Math.PI / 180 },
        detail: 47, radius: 10, dither: 0.36,
        look: { pixel: true }
      });
      return W;
    }
    return { id: 'pxtest', name: 'Pixel test', seed: 21, build };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = makePxTest;
  else root.EGMakePxTest = makePxTest;
})(typeof globalThis !== 'undefined' ? globalThis : this);
