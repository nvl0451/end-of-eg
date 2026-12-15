// Skeleton for a crisp Ink Studio pixel-art 3D scene (copy & fill in).
// Canonical complete example: references/tavern.reference.js
(function (root) {
  function makeMyScene(kit, G) {
    const { KIT: K, makeBuilder, makeSculpt } = kit;
    const { padPalette } = G;
    const V = K.V, PIX = K.pixel;
    const DEG = Math.PI / 180;

    // 34 env swatches (+ cast 30 = 64)
    const ENV = [
      0x05070d, 0x0a1422, 0x122338, 0x1d3550, 0x2d5070, 0x4a7a98, 0x8fbcc8, 0xd6ecec,
      0x1a120e, 0x2b1c14, 0x42291a, 0x5f3c22, 0x83572d, 0xac7840, 0xd4a35c,
      0x8f6a26, 0xcfa040, 0xffe08a,
      0x3b0e16, 0x681722, 0x9c2731, 0xcf4338,
      0x4a1e0c, 0x7e3710, 0xb95614, 0xea7c1e, 0xffa63a, 0xffd06e, 0xfff0c0,
      0x0f231c, 0x1d4433, 0x327048, 0x62ad62,
      0xd8c9a6
    ];

    function build(seed, opts = {}) {
      const PAL = padPalette(ENV);
      const B = makeBuilder(seed || 1, PAL), S = K.sculpt(makeSculpt(B));
      const SpriteSurface = kit.SpriteSurface || (typeof globalThis !== 'undefined' ? globalThis.SpriteSurface : undefined);

      // --- camera & art grid first
      const artH = 360, fovDeg = 56, dist = 7.0, fov = fovDeg * DEG;
      const H = Math.round((artH / 2) / (dist * Math.tan(fov / 2)));
      S.pixel = true; S.pixelSize(H);
      S.sun = V.norm([-0.35, 0.85, 0.42]); S.sunK = 0.045; S.amb = 0.08; S.sky = 0.04; S.aoK = 0.3;

      // --- lights
      const L = (p, r, s, sh) => S.lights.push({ p, r, s, sh: !!sh });
      L([0, 1.35, -3.0], 7.8, 1.95, true);

      // --- ramps & materials
      const STONE_W = [0, 1, 2, 9, 10, 11, 12, 12, 13, 14];
      const STONE_C = [0, 1, 2, 3, 3, 4, 5, 6];
      const WOOD_W = [0, 1, 8, 9, 10, 11, 12, 13, 14];
      const COOL = [[-5.0, 3.0, -3.0, 2.6]];
      const near = (x, y, z, list) => { let b = 9; for (const l of list) { const d = Math.hypot(x - l[0], y - l[1], z - l[2]) / l[3]; if (d < b) b = d; } return b; };
      const isCool = (x, y, z) => near(x, y, z, COOL) < 1;
      const wallStone = Object.assign(PIX.masonry({ r: STONE_W, joint: 2, stone: [14, 7], vary: 0.32, seed: 7 }), { rf: (x, y, z) => isCool(x, y, z) ? STONE_C : STONE_W });
      const floorPlanks = PIX.planks({ r: [0, 1, 8, 9, 10, 11, 12, 13], width: 12, along: 'z', seed: 11 });
      const oak = { r: WOOD_W };

      // --- shell & props (thin boxes, coarse res on big planes, fine on small props)
      S.box([0, -0.12, 0.4], [5.6, 0.12, 5.2], floorPlanks, { res: 0.052, rd: 0.02 });
      S.box([0, 3.3, -4.6], [5.6, 3.3, 0.1], wallStone, { res: 0.06, rd: 0.02 });

      // --- painted faces
      const atlas = SpriteSurface ? SpriteSurface.make(1024) : null;

      S.bake();
      const W = B.finish({
        cam: { target: [0, 1.8, -1.85], dist, yaw: -0.2, pitch: 0.09, sway: 0, fov },
        detail: H, radius: 10.5, dither: 0.34, look: { pixel: true },
        ...(atlas ? { spriteSurfaces: atlas.finish() } : {})
      });
      W.getHotspots = () => [];
      return W;
    }
    return { id: 'my_scene', name: 'My scene', blurb: '', seed: 1, build };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = makeMyScene;
  else root.EGMakeMyScene = makeMyScene;
})(typeof globalThis !== 'undefined' ? globalThis : this);
