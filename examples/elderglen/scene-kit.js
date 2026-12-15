// Shared palette, materials and prop builders for the Elderglen scenes (same 34-swatch environment palette everywhere).
(function (root) {
  function sceneKit(kit, G) {
    const { KIT: K, makeBuilder, makeSculpt } = kit;
    const { padPalette, ALL_IDS, lookOf } = G;
    const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
    const DEG = Math.PI / 180;
    const ENV = [
      0x04060a, 0x0b1220, 0x14213a, 0x1f3350, 0x2f4a66, 0x4a6b86, 0x7fa3b5, 0xb0d2d6, // 0-7 ink, indigo, slate, steel blue, moonlight
      0x1a1310, 0x2a1d15, 0x3f2c1e, 0x5a3d23, 0x7a522c, 0x9e6e3a,                         // 8-13 wood ink -> oak highlight
      0x4a171b, 0x6e2026, 0x982c30, 0xc33f37,                                           // 14-17 oxblood -> crimson
      0x6b3a19, 0x99551e, 0xc97426, 0xf09a36, 0xffc35e, 0xffe9b0,                       // 18-23 amber -> hot core
      0x163024, 0x245540, 0x3d7f4e, 0x6aa85e, 0xc4b697, 0xe8dcc1, 0xf5efdd,             // 24-30 greens, parchment, bone, white
      0x8a5a24, 0xd9a441, 0xffdc8a                                            // 31-33 brass, gold, gold light
    ];
    const WARM = [], COOL = [];
    const near = (x, y, z, list) => { let best = 9; for (const l of list) { const d = Math.hypot(x - l[0], y - l[1], z - l[2]) / l[3]; if (d < best) best = d; } return best; };
    const rf = (warm, cold, dark) => (x, y, z) => { const w = near(x, y, z, WARM), c = near(x, y, z, COOL); if (w < 1 || c < 1) return w <= c ? warm : cold; return dark; };
    const setPools = (warm, cool) => { WARM.length = 0; COOL.length = 0; WARM.push(...warm); COOL.push(...cool); };
    // Splat cell size: larger spacing = fewer splats. Scene detail in Graphics settings scales the authored base.
    function defaultRes(base = 0.74) {
      const scale = root.EGGraphics && typeof root.EGGraphics.detailScale === 'function' ? root.EGGraphics.detailScale() : 1;
      return base * scale;
    }
    function begin(seed, { rs = defaultRes(0.74), sun = [0.5, 0.62, 0.4], sunK = 0.16, amb = 0.15, sky = 0.09 } = {}) {
      const B = makeBuilder(seed, padPalette(ENV)), S = K.sculpt(makeSculpt(B));
      for (const [fn, oi] of [['ball', 3], ['box', 3], ['lathe', 4], ['tube', 4], ['torus', 4]]) {
        const orig = S[fn].bind(S);
        S[fn] = (...a) => { const o = a[oi] ? { ...a[oi] } : {}; o.res = (o.res !== undefined ? o.res : (S.res || 0.09)) * rs; a[oi] = o; return orig(...a); };
      }
      S.pixel = true; S.sun = norm(sun); S.sunK = sunK; S.amb = amb; S.sky = sky;
      const lights = [];
      return { B, S, lights, addLight: (p, r, s) => lights.push({ p, r, s, sh: false }) };
    }
    // material factory bound to the current light pools (ramps use the shared 34-swatch palette)
    function materials(B) {
      const M = {
        stoneWarm: [10, 11, 12, 13, 19], stoneCool: [3, 4, 5, 6], stoneDark: [1, 2, 3, 4],
        woodWarm: [11, 12, 13], woodCool: [2, 3, 4, 5], woodDark: [8, 9, 10],
        floorWarm: [11, 12, 13, 18], floorCool: [3, 4, 5], floorDark: [1, 2, 3],
        ironWarm: [3, 4, 5, 6], ironCool: [4, 5, 6, 7], ironDark: [1, 2, 3, 4],
        goldWarm: [31, 32, 33], goldCool: [4, 5, 6, 7], goldDark: [18, 31, 32],
        redWarm: [15, 16, 17], redCool: [14, 15, 16], redDark: [14, 15],
        linenWarm: [19, 21, 28, 29, 30], linenCool: [5, 6, 7, 29, 30], linenDark: [3, 4, 28, 29],
        greenWarm: [25, 26, 27], greenCool: [24, 25, 26], greenDark: [24, 25, 26],
        amberWarm: [19, 20, 21, 22], amberCool: [4, 5, 6, 29], amberDark: [18, 19, 20]
      };
      return {
        STONE: { r: [2, 3, 4], rf: rf(M.stoneWarm, M.stoneCool, M.stoneDark) },
        STONEFINE: { r: [3, 4, 5], rf: rf(M.stoneWarm, M.stoneCool, M.stoneDark) },
        WOOD: { r: [9, 10, 11], rf: rf(M.woodWarm, M.woodCool, M.woodDark), mod: (x, y, z) => 0.28 * (Math.sin(x * 17.3 + y * 4.1 + z * 13.7) * 0.5 + B.n3(x * 3.2, y * 1.2, z * 3.2) - 0.5) },
        WOODDARK: { r: [8, 9, 10], rf: rf([10, 11, 12], [2, 3, 4], [8, 9, 10]), mod: (x, y, z) => 0.28 * (B.n3(x * 4.2, y * 1.1 + z * 0.5, z * 4.2) - 0.5) },
        BEAM: { r: [8, 9, 10], rf: rf([9, 10, 11], [2, 3, 4], [8, 9, 10]), mod: (x, y, z) => 0.26 * (B.n3(x * 2.2, y * 5, z * 2.6) - 0.5) },
        FLOOR: { r: [9, 10, 11], rf: rf(M.floorWarm, M.floorCool, M.floorDark), mod: (x, y, z) => 0.15 * (B.n3(x * 0.7, 0.4, z * 0.5) - 0.5) },
        IRON: { r: [1, 2, 3], rf: rf(M.ironWarm, M.ironCool, M.ironDark) },
        PEWTER: { r: [2, 3, 4], rf: rf([5, 6, 7, 13], [4, 5, 6, 7], [2, 3, 4, 5]) },
        BRASS: { r: [18, 31, 32], rf: rf(M.goldWarm, M.goldCool, M.goldDark) },
        GOLD: { r: [20, 31, 32, 33], rf: rf(M.goldWarm, M.goldCool, M.goldDark) },
        RED: { r: [14, 15, 16], rf: rf(M.redWarm, M.redCool, M.redDark), mod: (x, y, z) => 0.3 * Math.sin(x * 9 + z * 4 + y * 1.5) * 0.5 + 0.14 * (B.n3(x * 2.5, y * 3, z * 3) - 0.5) },
        LINEN: { r: [3, 4, 28, 29], rf: rf(M.linenWarm, M.linenCool, M.linenDark) },
        LEAF: { r: [24, 25, 26], rf: rf([25, 26, 27], [24, 25, 26], [24, 25, 26]), mod: (x, y, z) => 0.3 * (B.n3(x * 2.4, y * 2.4, z * 2.4) - 0.5) },
        LEAF2: { r: [24, 25, 26, 27], rf: rf([26, 27, 25, 26], [24, 25, 26], [24, 25, 26]) },
        GLASS_G: { r: [24, 25, 26], rf: rf(M.greenWarm, M.greenCool, M.greenDark) },
        GLASS_A: { r: [18, 19, 20], rf: rf(M.amberWarm, M.amberCool, M.amberDark) },
        GLASS_B: { r: [2, 3, 4], rf: rf([5, 6, 7, 30], [4, 5, 6, 7], [2, 3, 4, 5]) },
        CORK: { r: [10, 11] },
        EM_ORANGE: { r: [20], em: true }, EM_AMBER: { r: [21], em: true }, EM_GOLD: { r: [22], em: true }, EM_CORE: { r: [23], em: true }, EM_EMBER: { r: [19], em: true },
        EM_MOON: { r: [22], em: true }, EM_MOONG: { r: [23], em: true }, EM_COLD: { r: [6], em: true }, EM_SPIRIT: { r: [27], em: true }, EM_STAR: { r: [7], em: true },
        INK: { r: [0, 0, 1] }
      };
    }
    // prop builders taking the material set
    function props(S, B, P) {
      const barrel = (at, s, mat) => { const [x, y, z] = at; s = s || 1; S.lathe([x, y, z], 0.86 * s, t => (0.32 + 0.065 * Math.sin(Math.PI * t)) * s, mat || P.WOODDARK, { res: 0.07 }); for (const yy of [0.13, 0.43, 0.73]) S.torus([x, y + yy * s, z], (yy === 0.43 ? 0.386 : 0.34) * s, 0.03 * s, P.IRON, { res: 0.055 }); S.lathe([x, y + 0.86 * s, z], 0.025, 0.29 * s, P.WOOD, { res: 0.07, ghost: true }); };
      const crate = (at, s, ry) => { const [x, y, z] = at; S.box([x, y + s / 2, z], [s / 2, s / 2, s * 0.42], P.WOOD, { res: 0.065, ax: B.frame(ry || 0, 0, 0) }); };
      const tankard = (at, s) => { const [x, y, z] = at; s = s || 1; S.lathe([x, y, z], 0.2 * s, [0.06 * s, 0.076 * s], P.PEWTER, { res: 0.05 }); S.torus([x + 0.08 * s, y + 0.11 * s, z], 0.045 * s, 0.017 * s, P.PEWTER, { res: 0.045 }); };
      const bottle = (at, h, mat) => { const [x, y, z] = at; S.box([x, y + h * 0.32, z], [0.048, h * 0.32, 0.048], mat, { res: 0.055 }); S.box([x, y + h * 0.74, z], [0.022, h * 0.12, 0.022], mat, { res: 0.05 }); S.ball([x, y + h + 0.01, z], [0.03, 0.028, 0.03], P.CORK, { res: 0.05 }); };
      const jug = (at, s, mat) => { const [x, y, z] = at; s = s || 1; S.lathe([x, y, z], 0.24 * s, t => (0.07 + 0.05 * Math.sin(Math.PI * (0.2 + t * 0.7))) * s, mat || P.PEWTER, { res: 0.055 }); S.torus([x + 0.1 * s, y + 0.17 * s, z], 0.06 * s, 0.02 * s, mat || P.PEWTER, { res: 0.046 }); };
      const candle = (at, h, oid) => { const [x, y, z] = at; S.lathe([x, y, z], h, [0.032, 0.026], P.LINEN, { res: 0.05 }); S.ball([x, y + h + 0.055, z], [0.032, 0.07, 0.032], P.EM_GOLD, { res: 0.048, ghost: true, objectId: oid || 'candle-flame' }); };
      const chainLinks = (x0, y0, z0, x1, y1, z1, r) => { const n = Math.max(4, Math.round(Math.hypot(x1 - x0, y1 - y0, z1 - z0) / (r * 3.2))); for (let i = 0; i < n; i++) { const f = i / (n - 1), cx = x0 + (x1 - x0) * f, cy = y0 + (y1 - y0) * f, cz = z0 + (z1 - z0) * f; S.torus([cx, cy, cz], r, r * 0.32, P.IRON, { res: 0.048, ghost: true, ax: i % 2 ? B.frame(0.5, 0, 0.4) : B.frame(0.2, 1.57, 0) }); } };
      const lamp = (at, size) => { const [x, y, z] = at, s = size || 1; return S.ball([x, y, z], [0.09 * s, 0.12 * s, 0.09 * s], P.EM_GOLD, { res: 0.05, ghost: true, objectId: 'lantern-flame' }); };
      const pine = (x, z, h, r) => { S.tube([[x, -0.1, z], [x + 0.08, h * 0.5, z + 0.04], [x - 0.05, h * 0.82, z]], r, r * 0.35, P.WOODDARK, { res: 0.085 }); for (let i = 0; i < 4; i++) { const t = i / 4, rr = (1.05 - t * 0.72) * (h / 4); S.lathe([x + (i % 2 ? 0.05 : -0.05) * h * 0.14, h * (0.3 + t * 0.6), z], rr * 1.4, t2 => rr * (1 - t2 * 0.93), i % 2 ? P.LEAF : P.LEAF2, { res: 0.085 }); } };
      const tree = (x, z, h, r) => { S.tube(B.spline([[x, -0.1, z], [x + 0.1 * h * 0.08, h * 0.36, z + 0.04], [x - 0.06, h * 0.62, z]], 4), r, r * 0.5, P.WOODDARK, { res: 0.09 }); for (const [dx, fy, dz, br] of [[0, 0.88, 0, 0.42], [-0.26, 0.72, 0.06, 0.3], [0.26, 0.74, -0.05, 0.31], [0.02, 0.68, 0.22, 0.27], [0.03, 1.06, 0, 0.25]]) { const rad = br * h * 0.52; S.ball([x + dx * h * 0.42, h * fy, z + dz * h * 0.3], [rad, rad * 0.86, rad], P.LEAF, { res: 0.085 }); } };
      const flame = (S2, at, h, r, mat, tag) => S2.lathe(at, h, t => r * Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.86)), 0.9) * (1 - t * 0.42), mat, { res: 0.06, ghost: true, objectId: tag || 'hearth-fire' });
      return { barrel, crate, tankard, bottle, jug, candle, chainLinks, lamp, pine, tree, flame };
    }
    const look = (extra = {}) => ({
      pixel: true,
      ink: { occlusionSilhouettes: true, depthGap: 0.24, creaseCosine: 0.42, silhouette: { shadow: '#04080d', highlight: '#d99a45' }, crease: { shadow: '#050b11', highlight: '#8a6238', steps: 1, litSteps: 0 }, boundary: { color: '#0a121c' }, light: [-0.42, 0.5, 0.56], litAt: 0.52 },
      effects: { glow: { radius: 3, bands: 2, colors: ['#2a1c14', '#ff9a3c'], threshold: 0.52 } },
      ...extra
    });
    const standardFinishes = ({ hearthAt, hearthSize = [1.8, 1.5], hearthRadius = 8, hearthIntensity = 16, chandAt, chandSize = 1.6, lanternAt, moonAt, moonNormal }) => [
      { id: 'hearth', select: { object: 'hearth-fire' }, core: { color: '#ffe3a0', strength: 1.22 }, spill: { color: '#ff8a3c', at: hearthAt, normal: [0, 0.12, 1], size: hearthSize, radius: hearthRadius, intensity: hearthIntensity, shadowSteps: 7, sampleGrid: 2 }, glow: { color: '#ff9442', radius: 7, strength: 0.8, depthBias: 0.03, small: { belowPixels: 96, radius: 2, strength: 0.55 } } },
      ...(chandAt ? [{ id: 'chandelier', select: { object: 'chandelier-flame' }, core: { color: '#ffe6a8', strength: 1.16 }, spill: { color: '#ffb050', at: chandAt, normal: [0, -1, 0.15], shape: 'disk', size: [chandSize, chandSize], radius: 6.4, intensity: 8.0, sampleGrid: 2, shadows: false }, glow: { color: '#ffbe62', radius: 4, strength: 0.55, depthBias: 0.03, small: { belowPixels: 96, radius: 1, strength: 0.42 } } }] : []),
      { id: 'candles', select: { object: 'candle-flame' }, core: { color: '#fff0c0', strength: 1.16 }, spill: { color: '#ffb347', offset: [0, 0.07, 0.17], shape: 'disk', size: [0.36, 0.36], radius: 2.8, intensity: 5.6, sampleGrid: 2, shadows: false }, glow: { color: '#ffb347', radius: 3, strength: 0.6, depthBias: 0.03, small: { belowPixels: 96, radius: 1, strength: 0.42 } } },
      ...(lanternAt ? [{ id: 'lantern', select: { object: 'lantern-flame' }, core: { color: '#ffe0a0', strength: 1.15 }, spill: { color: '#ff9a44', at: lanternAt, normal: [0.3, -0.2, -1], size: [0.34, 0.4], radius: 4.0, intensity: 7.0, sampleGrid: 2, shadows: false }, glow: { color: '#ffaa55', radius: 4, strength: 0.62, depthBias: 0.03, small: { belowPixels: 96, radius: 1, strength: 0.42 } } }] : []),
      ...(moonAt ? [{ id: 'moon', select: { object: 'window-moon' }, core: { color: '#ffe9b0', strength: 1.1 }, spill: { color: '#4f9fae', at: moonAt, normal: moonNormal || [1, 0.15, 0.2], size: [1.2, 2.4], radius: 6.4, intensity: 5.6, sampleGrid: 2, shadows: false }, glow: { color: '#8fd0d8', radius: 5, strength: 0.5, depthBias: 0.035, small: { belowPixels: 96, radius: 1, strength: 0.36 } } }] : []),
      { id: 'spirit', select: { object: 'spirit-bottle' }, core: { color: '#c8fff0', strength: 1.1 }, glow: { color: '#4fe0c0', radius: 3, strength: 0.5, depthBias: 0.03 } }
    ];
    return { ENV, norm, DEG, setPools, rf, near, defaultRes, begin, materials, props, look, standardFinishes };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = sceneKit;
  else root.EGSceneKit = sceneKit;
})(typeof globalThis !== 'undefined' ? globalThis : this);
