// The Gilded Ram — the great common room at night.
// Built with the Ink Studio pixel kit: per-pixel material patterns (S.pixel + S.pixelSize), hue-shifted ramps,
// baked point lights, and painted SpriteSurface faces for glass, heraldry and cloth.
// 34 environment swatches (0..33) + 30 cast swatches (34..63) = 64, the WebGL palette limit.
(function (root) {
  function makeTavernScene(kit, G) {
    const { KIT: K, makeBuilder, makeSculpt } = kit;
    const { padPalette, ALL_IDS, lookOf, patrol } = G;
    const V = K.V, PIX = K.pixel;
    const DEG = Math.PI / 180;

    // ---------------------------------------------------------------- palette (34 swatches)
    const ENV = [
      0x05070d, 0x0a1422, 0x122338, 0x1d3550, 0x2d5070, 0x4a7a98, 0x8fbcc8, 0xd6ecec, // 0-7  ink, indigo, navy, slate, steel, moon blue, pale moon, cold white
      0x1a120e, 0x2b1c14, 0x42291a, 0x5f3c22, 0x83572d, 0xac7840, 0xd4a35c,             // 8-14 umber, dark oak, oak, warm oak, light oak, pale wood
      0x8f6a26, 0xcfa040, 0xffe08a,                                                       // 15-17 bronze, brass, gold light
      0x3b0e16, 0x681722, 0x9c2731, 0xcf4338,                                             // 18-21 wine, crimson dark, crimson, bright crimson
      0x4a1e0c, 0x7e3710, 0xb95614, 0xea7c1e, 0xffa63a, 0xffd06e, 0xfff0c0,               // 22-28 ember, burnt orange, flame, orange, amber, light amber, pale flame
      0x0f231c, 0x1d4433, 0x327048, 0x62ad62,                                             // 29-32 green black, deep green, bottle green, bright green
      0xd8c9a6                                                                            // 33 bone / parchment
    ];

    // ---------------------------------------------------------------- ramps (dark -> light, hue shifted)
    const STONE_W = [0, 1, 2, 9, 10, 11, 12, 12, 13, 14];
    const STONE_C = [0, 1, 2, 3, 3, 4, 5, 6];
    const WOOD_W = [0, 1, 8, 9, 10, 11, 12, 13, 14];
    const WOOD_F = [0, 1, 8, 9, 10, 11, 12, 13];
    const WOOD_C = [0, 1, 2, 3, 4, 5, 3, 4, 5];
    const IRON = [0, 1, 2, 2, 3, 4, 8, 9];
    const PEWTER = [0, 1, 8, 9, 10, 3, 4, 5];
    const BRASS = [8, 9, 10, 11, 15, 16, 17];
    const GOLD = [10, 11, 15, 16, 17, 28];
    const RED = [0, 1, 8, 18, 19, 20, 21, 26];
    const RED_C = [0, 1, 2, 18, 19, 20, 21, 27];
    const GREEN = [0, 1, 29, 30, 31, 32, 33];
    const GREEN_C = [0, 1, 2, 29, 30, 31, 32];
    const AMBER = [8, 9, 22, 23, 24, 25, 26, 27];
    const BLUE = [0, 1, 2, 3, 4, 5, 6, 7];
    const BONE = [1, 2, 9, 10, 11, 12, 13, 14, 33, 28];

    function sceneTavern(seed, opts = {}) {
      const PAL = padPalette(ENV);
      const B = makeBuilder(seed || 11, PAL), S = K.sculpt(makeSculpt(B));
      const SSurf = kit.SpriteSurface || (typeof SpriteSurface !== 'undefined' ? SpriteSurface : undefined);
      S.pixel = true;
      S.pixelSize(47);
      // Splat budget: large surfaces use coarse dabs (≈2.5–3.5 art pixels of world spacing). Per-pixel materials
      // (K.pixel masonry/planks) still resolve every 1-pixel brick joint and plank seam, so the retro look does
      // not depend on millions of tiny overlapping dabs. TAVERN_SPACING keeps the environment at ~110–120k splats
      // on Medium (the old 0.015–0.03 res values produced ~525k and buried the GPU in overdraw). Cast characters
      // keep their own authored density (only the user's detail setting applies) so faces and silhouettes stay crisp;
      // scene + five characters stays under 130k, inside the 150k budget.
      const DS = root.EGGraphics && typeof root.EGGraphics.detailScale === 'function' ? root.EGGraphics.detailScale() : 1;
      // Phones show a cropped band of the 640x360 frame (<= ~430 art px wide in the Lab stage) and the pixel materials
      // resolve bricks/planks/seams for every output pixel, so coarser environment dabs stay dense enough there while
      // cutting the splat count (and bake + sort + vertex work) ~4x against desktop. Cast characters keep their own
      // authored density (meshes, not splats; ink_cast_lod.js supplies the phone mesh LOD).
      const mobile = !!(root.EGGraphics && root.EGGraphics.isMobile);
      const smallScreen = Math.min((root.screen && root.screen.width) || 9999, (root.screen && root.screen.height) || 9999) <= 500;
      const TAVERN_SPACING = Number(root.__TAVERN_SPACING__) || (mobile ? (smallScreen ? 4.5 : 3.2) : 2.05);
      const envSpacing = DS * TAVERN_SPACING;
      let spacingScale = envSpacing;
      // Tag stack: every sculpt solid emitted inside withTag(name, fn) inherits that puppet-part tag (so whole
      // helper-built groups like a table + mugs + candles, bar + stools, hutch + bottles move/burn as one part).
      let tagStack = null;
      for (const [fn, oi] of [['box', 3], ['ball', 3], ['lathe', 4], ['tube', 4], ['torus', 4]]) {
        const orig = S[fn].bind(S);
        S[fn] = (...a) => { const o = a[oi] ? { ...a[oi] } : {}; o.res = (o.res !== undefined ? o.res : (S.res || 0.09)) * spacingScale; if (tagStack) o.tag = tagStack; a[oi] = o; return orig(...a); };
      }
      const withCastSpacing = fn => { const prev = spacingScale; spacingScale = DS; try { return fn(); } finally { spacingScale = prev; } };
      // Living simulation scene data (see living.js): object tags / painted faces feed the burnable + movable set.
      const LSim = root.EGLiving || null;
      const LS = LSim ? LSim.DEFAULT_SCENE : null;
      const withTag = (name, fn) => { const prev = tagStack; tagStack = name; try { return fn(); } finally { tagStack = prev; } };
      S.sun = V.norm([-0.35, 0.85, 0.42]); S.sunK = 0.045; S.amb = 0.08; S.sky = 0.04; S.aoK = 0.3;
      // Baked shadow march budget: a short march is indistinguishable at 640×360 art scale and keeps baking fast.
      S.shSteps = 4; S.shLen = 6;

      const HK = 47; // art pixels per world unit at the camera target
      const hs = (i, j, k) => { const v = Math.sin(i * 127.1 + j * 311.7 + (k || 0) * 74.7) * 43758.5453; return v - Math.floor(v); };
      const near = (x, y, z, list) => { let best = 9; for (const l of list) { const d = Math.hypot(x - l[0], y - l[1], z - l[2]) / l[3]; if (d < best) best = d; } return best; };

      // ---------------------------------------------------------------- architecture coordinates
      const HX = -0.9;                         // hearth centre
      const LX = -5.6, RX = 5.6, ZB = -4.5, H = 6.75;
      const WZ1 = -3.0;                        // gothic window on the left wall
      const CHW = 1.95, CHZ = -3.84;           // chimney breast half width / front face
      // cool zones around the two windows (moonlight) — warm elsewhere
      const COOL = [[-5.0, 3.0, WZ1, 2.6]];
      const isCool = (x, y, z) => near(x, y, z, COOL) < 1;

      // ---------------------------------------------------------------- baked lights
      const L = (p, r, s, sh) => S.lights.push({ p, r, s, sh: !!sh });
      L([HX, 1.35, -3.0], 7.8, 1.95, true);            // hearth key
      L([HX, 1.05, -3.4], 3.0, 0.6);                    // embers
      L([2.55, 4.1, 0.75], 5.8, 0.85);                 // chandelier
      L([HX - 1.35, 3.4, -3.42], 2.5, 0.5);             // mantel candles
      L([HX + 1.35, 3.4, -3.42], 2.5, 0.5);
      L([-2.62, 1.35, 0.55], 3.2, 0.8);                 // table A candles
      L([1.55, 1.35, 1.5], 3.0, 0.7);                   // table B candles
      L([3.45, 1.85, -1.15], 4.4, 1.05);                // bar candles
      L([3.2, 1.85, -2.65], 3.4, 0.7);
      L([4.95, 2.35, -1.05], 3.6, 0.7);                 // shelf glint
      L([-4.9, 3.1, WZ1], 3.9, 0.42);                   // window moon fill
      L([-4.4, 0.5, WZ1 + 0.3], 2.7, 0.5);              // moon pool on the floor boards
      L([-5.1, 2.42, -4.02], 4.4, 1.05);                // lantern by the door
      L([-2.95, 4.95, -3.6], 3.0, 0.55);                // gallery lantern
      L([HX, 2.55, -3.25], 4.0, 0.5);                   // mantel & crest wash

      // ---------------------------------------------------------------- materials
      const rf = (warm, cool) => (x, y, z) => isCool(x, y, z) ? cool : warm;
      const wallStone = Object.assign(PIX.masonry({ r: STONE_W, joint: 2, stone: [14, 7], vary: 0.32, seed: 7 }), { rf: rf(STONE_W, STONE_C) });
      const bigStone = Object.assign(PIX.masonry({ r: STONE_W, joint: 2, stone: [17, 9], vary: 0.34, seed: 19 }), { rf: rf(STONE_W, STONE_C) });
      const hearthStone = Object.assign(PIX.masonry({ r: STONE_W, joint: 1, stone: [11, 6], vary: 0.3, seed: 31 }), { rf: rf(STONE_W, STONE_C) });
      const floorPlanks = Object.assign(PIX.planks({ r: WOOD_F, width: 12, along: 'z', seed: 11 }), { rf: (x, y, z) => isCool(x, y, z) ? WOOD_C : WOOD_F });
      const tablePlanks = (seed2) => Object.assign(PIX.planks({ r: WOOD_W, width: 8, along: 'x', seed: seed2 }), { rf: (x, y, z) => isCool(x, y, z) ? WOOD_C : WOOD_W });
      const barPlanks = Object.assign(PIX.planks({ r: WOOD_W, width: 10, along: 'y', seed: 23 }), { rf: (x, y, z) => isCool(x, y, z) ? WOOD_C : WOOD_W });
      const wallPlanks = Object.assign(PIX.planks({ r: WOOD_W, width: 9, along: 'y', seed: 29 }), { rf: (x, y, z) => isCool(x, y, z) ? WOOD_C : WOOD_W });
      const ceilWood = { r: [0, 1, 8, 9, 10] };
      const oak = { r: WOOD_W, rf: rf(WOOD_W, WOOD_C) };
      const oakDark = { r: [0, 1, 8, 9, 10, 11, 12], rf: rf([0, 1, 8, 9, 10, 11, 12], [0, 1, 2, 3, 4]) };
      const iron = { r: IRON };
      const brass = { r: BRASS };
      const gold = { r: GOLD };
      const pewter = { r: PEWTER };
      const red = { r: RED };
      const redC = { r: RED_C };
      const glassG = { r: GREEN };
      const glassA = { r: AMBER };
      const glassB = { r: BLUE };
      const glassR = { r: RED };
      const bone = { r: BONE };
      const ink = { r: [0, 1] };
      const EM_DEEP = { r: [23], em: true }, EM_ORANGE = { r: [24], em: true }, EM_AMBER = { r: [26], em: true }, EM_GOLD = { r: [27], em: true }, EM_CANDLE = { r: [27], em: true }, EM_CORE = { r: [28], em: true };
      const EM_SPIRIT = { r: [32], em: true };

      // ================================================================
      //  SHELL: floor, walls, ceiling, timbers
      // ================================================================
      S.box([0, -0.12, 0.45], [RX + 0.1, 0.12, 5.45], floorPlanks, { res: 0.052, rd: 0.02, tag: 'floor' });
      // back wall, left wall, right wall (per-pixel masonry)
      S.box([0, H / 2, ZB - 0.1], [RX + 0.1, H / 2, 0.1], wallStone, { res: 0.06, rd: 0.02, tag: 'wall' });
      S.box([LX - 0.1, H / 2, 0.45], [0.1, H / 2, 5.45], wallStone, { res: 0.06, rd: 0.02, tag: 'wall' });
      S.box([RX + 0.1, H / 2, 0.45], [0.1, H / 2, 5.45], wallStone, { res: 0.062, rd: 0.02, tag: 'wall' });
      // ceiling and great trusses
      S.box([0, H + 0.1, 0.45], [RX + 0.1, 0.1, 5.45], ceilWood, { res: 0.09, tag: 'ceil' });
      for (const z of [-2.7, -0.4, 1.9]) {
        S.box([0, 5.82, z], [RX + 0.05, 0.17, 0.17], { r: [8, 9, 10, 11] }, { res: 0.05, tag: 'beam' });
        S.box([0, 6.3, z], [0.16, 0.34, 0.15], oakDark, { res: 0.032, tag: 'beam' });
        for (const s of [-1, 1]) S.box([s * 1.25, 6.14, z], [0.12, 0.38, 0.13], oakDark, { res: 0.03, ax: B.frame(0, 0, s * 0.8), tag: 'beam' });
      }
      for (const x of [-3.4, 0.5, 3.8]) S.box([x, 6.32, 0.45], [0.15, 0.17, 5.35], oakDark, { res: 0.06, tag: 'beam' });

      // ================================================================
      //  THE GREAT HEARTH — chimney breast, firebox, mantel, crest
      // ================================================================
      const FB0 = 0.34, FB1 = 2.5, FHX = 0.92; // firebox floor/ceiling/inner half width
      // chimney breast: piers left and right of the firebox, upper breast above the lintel
      for (const s of [-1, 1]) {
        const cx = HX + s * (FHX + (CHW - FHX) / 2), hw = (CHW - FHX) / 2;
        S.box([cx, FB1 / 2 + 0.05, (CHZ + ZB) / 2], [hw, FB1 / 2 + 0.05, (CHZ - ZB) / 2], bigStone, { res: 0.05, rd: 0.025, tag: 'hearth' });
        // plinth and carved impost blocks
        S.box([cx, 0.2, CHZ + 0.05], [hw + 0.07, 0.2, (CHZ - ZB) / 2 + 0.05], hearthStone, { res: 0.036, rd: 0.03, tag: 'hearth' });
        S.box([cx, FB1 + 0.06, CHZ + 0.06], [hw + 0.08, 0.1, (CHZ - ZB) / 2 + 0.06], hearthStone, { res: 0.034, rd: 0.03, tag: 'hearth' });
        // dressed stone quoins on the outer edge
        for (let b = 0; b < 6; b++) S.box([HX + s * (CHW - 0.11), 0.62 + b * 0.36, CHZ + 0.02], [0.14 + (b % 2) * 0.04, 0.15, 0.1], hearthStone, { res: 0.03, rd: 0.02, tag: 'hearth' });
      }
      // firebox back, cheeks, hearth slab
      S.box([HX, 1.45, ZB + 0.08], [FHX + 0.15, 1.25, 0.09], { r: [0, 1], em: true, v: 0.04 }, { res: 0.045, ghost: true, tag: 'firebox' });
      for (const s of [-1, 1]) S.box([HX + s * (FHX + 0.02), 1.44, -4.06], [0.05, 1.16, 0.3], hearthStone, { res: 0.036, rd: 0.02, tag: 'firebox' });
      // iron frame around the firebox mouth
      for (const s of [-1, 1]) S.box([HX + s * (FHX + 0.05), 1.44, CHZ + 0.03], [0.06, 1.14, 0.05], iron, { res: 0.03, tag: 'firebox' });
      S.box([HX, FB1 + 0.04, CHZ + 0.06], [FHX + 0.2, 0.095, 0.12], oakDark, { res: 0.032, rd: 0.03, tag: 'firebox' });
      for (const sd of [-1, 1]) S.box([HX + sd * (FHX + 0.17), FB1 + 0.04, CHZ + 0.09], [0.075, 0.13, 0.1], oakDark, { res: 0.028, rd: 0.025, tag: 'firebox' });
      // raised hearthstone dais and step
      S.box([HX, 0.11, -3.42], [1.5, 0.11, 0.46], hearthStone, { res: 0.034, rd: 0.03, tag: 'hearth' });
      S.box([HX, 0.05, -2.86], [1.18, 0.05, 0.22], hearthStone, { res: 0.036, rd: 0.025, tag: 'hearth' });
      // upper chimney breast with shoulder
      S.box([HX, (FB1 + H) / 2 + 0.04, (CHZ + ZB) / 2], [CHW, (H - FB1) / 2 - 0.02, (CHZ - ZB) / 2], bigStone, { res: 0.06, rd: 0.02, tag: 'hearth' });
      S.box([HX, 5.56, CHZ - 0.02], [CHW + 0.1, 0.08, 0.18], hearthStone, { res: 0.04, rd: 0.025, tag: 'hearth' });
      S.box([HX, 6.5, CHZ + 0.02], [CHW + 0.16, 0.12, 0.12], hearthStone, { res: 0.04, rd: 0.03, tag: 'hearth' });
      // carved mantel beam with corbels
      S.box([HX, 2.84, CHZ + 0.12], [CHW + 0.12, 0.095, 0.36], Object.assign(PIX.planks({ r: WOOD_W, width: 7, along: 'x', seed: 37 }), { rf: rf(WOOD_W, WOOD_C) }), { res: 0.028, rd: 0.03, tag: 'mantel' });
      S.box([HX, 2.7, CHZ + 0.34], [CHW + 0.04, 0.06, 0.16], oakDark, { res: 0.026, rd: 0.025, tag: 'mantel' });
      for (const s of [-1, 1]) {
        S.box([HX + s * (CHW - 0.32), 2.54, CHZ + 0.3], [0.09, 0.22, 0.14], oakDark, { res: 0.026, ax: B.frame(0, 0, s * -0.22), tag: 'mantel' });
        S.box([HX + s * (CHW - 0.08), 2.56, CHZ + 0.34], [0.11, 0.24, 0.16], oakDark, { res: 0.026, tag: 'mantel' });
      }

      // ---- the fire
      for (const [a2, b2, r] of [[[HX - 0.62, 0.46, -3.62], [HX + 0.5, 0.54, -3.8], 0.085], [[HX + 0.6, 0.46, -3.62], [HX - 0.5, 0.56, -3.84], 0.08], [[HX - 0.1, 0.52, -3.4], [HX + 0.2, 0.62, -3.86], 0.065]]) S.tube([a2, b2], r, r * 0.85, { r: [8, 9, 10, 22] }, { res: 0.022, ghost: true, tag: 'logs' });
      for (let i = 0; i < 9; i++) S.ball([HX + (i - 4) * 0.13, 0.47 + (i % 2) * 0.05, -3.74 + (i % 3) * 0.07], [0.085, 0.07, 0.075], i % 3 === 0 ? EM_AMBER : i % 3 === 1 ? EM_ORANGE : EM_DEEP, { res: 0.02, ghost: true, objectId: 'hearth-fire', tag: 'flame' });
      const flameShape = (r, taper) => t => r * Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.86)), 0.9) * (1 - t * taper);
      for (const [dx, dz, h, r, mat, lean] of [
        [0.0, -3.68, 1.95, 0.28, EM_DEEP, 0.02], [-0.06, -3.64, 1.55, 0.2, EM_ORANGE, -0.04], [0.07, -3.6, 1.1, 0.15, EM_AMBER, 0.05], [0.0, -3.58, 0.72, 0.1, EM_GOLD, 0.0],
        [-0.42, -3.66, 1.2, 0.19, EM_DEEP, -0.08], [-0.36, -3.62, 0.82, 0.13, EM_ORANGE, -0.05], [-0.3, -3.58, 0.5, 0.08, EM_GOLD, 0.0],
        [0.42, -3.64, 1.1, 0.18, EM_DEEP, 0.09], [0.36, -3.6, 0.74, 0.12, EM_ORANGE, 0.05], [0.3, -3.58, 0.46, 0.075, EM_GOLD, 0.0],
        [-0.66, -3.64, 0.66, 0.12, EM_DEEP, -0.1], [0.66, -3.64, 0.62, 0.12, EM_DEEP, 0.1], [0.14, -3.64, 1.5, 0.11, EM_ORANGE, 0.08], [-0.18, -3.66, 1.25, 0.1, EM_AMBER, -0.06],
        [0.05, -3.62, 1.25, 0.07, EM_CORE, 0.03], [-0.04, -3.6, 0.85, 0.055, EM_CORE, 0.0], [-0.28, -3.62, 0.6, 0.05, EM_GOLD, -0.03], [0.33, -3.62, 0.55, 0.05, EM_GOLD, 0.03]
      ]) S.lathe([HX + dx, 0.42, dz], h, flameShape(r, 0.42), mat, { res: 0.024, ghost: true, objectId: 'hearth-fire', tag: 'flame', ax: [[1, 0, 0], [lean, 1, 0], [0, 0, 1]] });
      for (let i = 0; i < 14; i++) S.ball([HX - 0.72 + i * 0.11 + Math.sin(i * 2.1) * 0.06, 2.28 + (i % 5) * 0.17, -3.66 + (i % 2) * 0.12], [0.03, 0.036, 0.03], i % 3 ? EM_ORANGE : EM_AMBER, { res: 0.018, ghost: true, objectId: 'hearth-fire', tag: 'flame' });
      // andirons
      for (const s of [-1, 1]) { S.box([HX + s * 0.72, 0.52, -3.34], [0.034, 0.24, 0.034], iron, { res: 0.02 }); S.ball([HX + s * 0.72, 0.79, -3.34], [0.062, 0.062, 0.062], brass, { res: 0.02 }); S.box([HX + s * 0.72, 0.31, -3.42], [0.034, 0.034, 0.11], iron, { res: 0.02 }); }
      // iron crane and cauldron in the right front of the firebox
      S.tube([[HX + 0.88, 2.12, -3.88], [HX + 0.88, 2.12, -3.4], [HX + 0.62, 2.12, -3.38], [HX + 0.62, 1.94, -3.38]], 0.028, 0.028, iron, { res: 0.018, ghost: true });
      S.tube([[HX + 0.62, 1.92, -3.38], [HX + 0.62, 1.66, -3.38]], 0.022, 0.022, iron, { res: 0.016, ghost: true });
      S.lathe([HX + 0.62, 1.24, -3.38], 0.4, t => 0.15 + 0.075 * Math.sin(Math.PI * (0.1 + t * 0.86)), iron, { res: 0.022 });
      S.torus([HX + 0.62, 1.63, -3.38], 0.2, 0.026, iron, { res: 0.02 });
      // firewood stack left of the hearth
      for (let i = 0; i < 12; i++) { const col = i % 6, row = Math.floor(i / 6); S.tube([[-3.32 + col * 0.125 + row * 0.05, 0.11 + row * 0.125, -4.26], [-3.32 + col * 0.125 + row * 0.05, 0.11 + row * 0.125, -3.92]], 0.06, 0.06, Object.assign(PIX.planks({ r: [8, 9, 10, 11], width: 4, along: 'z', seed: 41 }), { rf: rf([9, 10, 11, 12], [2, 3, 4]) }), { res: 0.02, ghost: true }); S.ball([-3.32 + col * 0.125 + row * 0.05, 0.11 + row * 0.125, -3.91], [0.057, 0.057, 0.018], { r: [11, 12, 13] }, { res: 0.02, ghost: true }); }

      // ---- mantel still life
      const MY = 2.95;
      const dishCandle = (x, z, y, h, oid) => { S.lathe([x, y, z], 0.03, [0.15, 0.12], pewter, { res: 0.022 }); S.lathe([x, y + 0.03, z], h, [0.03, 0.024], bone, { res: 0.02 }); S.ball([x, y + h + 0.085, z], [0.026, 0.055, 0.026], EM_CANDLE, { res: 0.016, ghost: true, objectId: oid || 'candle-flame' }); S.ball([x, y + h + 0.07, z], [0.015, 0.028, 0.015], EM_CORE, { res: 0.015, ghost: true, objectId: oid || 'candle-flame' }); };
      const candlestick = (x, z, y, h) => { S.lathe([x, y, z], 0.05, [0.11, 0.085], brass, { res: 0.022 }); S.lathe([x, y + 0.04, z], 0.13, [0.03, 0.02], brass, { res: 0.02 }); S.lathe([x, y + 0.16, z], h, [0.03, 0.024], bone, { res: 0.02 }); S.ball([x, y + 0.17 + h, z], [0.026, 0.055, 0.026], EM_CANDLE, { res: 0.016, ghost: true, objectId: 'candle-flame' }); S.ball([x, y + 0.17 + h - 0.015, z], [0.015, 0.028, 0.015], EM_CORE, { res: 0.015, ghost: true, objectId: 'candle-flame' }); };
      const mug = (x, z, y, s) => { s = (s || 1) * 1.15; S.lathe([x, y, z], 0.2 * s, t => (0.062 + 0.008 * t) * s, pewter, { res: 0.02 }); S.torus([x, y + 0.2 * s, z], 0.07 * s, 0.014 * s, pewter, { res: 0.02 }); S.torus([x + 0.095 * s, y + 0.115 * s, z], 0.042 * s, 0.015 * s, pewter, { res: 0.02 }); };
      const jug = (x, z, y, s, mat) => { s = (s || 1) * 1.0; S.lathe([x, y, z], 0.27 * s, t => (0.05 + 0.055 * Math.pow(1 - t, 0.75) + 0.012 * Math.sin(t * Math.PI)) * s, mat || pewter, { res: 0.02 }); S.torus([x, y + 0.27 * s, z], 0.052 * s, 0.015 * s, mat || pewter, { res: 0.018 }); S.torus([x + 0.09 * s, y + 0.17 * s, z], 0.06 * s, 0.016 * s, mat || pewter, { res: 0.018 }); };
      const bottle = (x, z, y, h, mat) => { S.lathe([x, y, z], h, t => t < 0.66 ? 0.05 * (0.9 + 0.14 * Math.sin(Math.PI * t / 0.66)) : 0.05 * (1 - (t - 0.66) / 0.34 * 0.68), mat, { res: 0.028 }); S.lathe([x, y + h * 0.93, z], h * 0.24, [0.02, 0.018], mat, { res: 0.024 }); S.ball([x, y + h * 1.2, z], [0.024, 0.022, 0.024], { r: [10, 11] }, { res: 0.024 }); };
      candlestick(HX - 1.5, -3.46, MY, 0.28);
      candlestick(HX + 1.5, -3.46, MY, 0.24);
      dishCandle(HX - 1.04, -3.52, MY, 0.22);
      mug(HX - 0.74, -3.5, MY, 1.1); jug(HX - 0.4, -3.56, MY, 1.05); bottle(HX + 0.96, -3.5, MY, 0.34, glassA); bottle(HX + 1.14, -3.54, MY, 0.28, glassG);
      // skull
      S.ball([HX + 0.6, MY + 0.1, -3.5], [0.115, 0.12, 0.125], bone, { res: 0.02 }); S.box([HX + 0.6, MY + 0.0, -3.44], [0.06, 0.036, 0.04], bone, { res: 0.018 });
      for (const ss of [-1, 1]) S.ball([HX + 0.6 + ss * 0.05, MY + 0.065, -3.4], [0.028, 0.032, 0.024], ink, { res: 0.016, ghost: true });
      // hourglass and books
      S.lathe([HX + 0.2, MY, -3.54], 0.22, [0.075, 0.085], brass, { res: 0.022 }); S.box([HX + 0.2, MY + 0.22, -3.54], [0.095, 0.028, 0.095], oakDark, { res: 0.02 }); S.ball([HX + 0.2, MY + 0.11, -3.54], [0.05, 0.075, 0.05], EM_AMBER, { res: 0.018, ghost: true });
      for (let i = 0; i < 3; i++) S.box([HX - 0.14, MY + 0.035 + i * 0.07, -3.5], [0.17 - i * 0.014, 0.032, 0.115], i === 1 ? { r: [29, 30, 31] } : red, { res: 0.02, ax: B.frame(0.12 * (i - 1), 0, 0) });

      // ================================================================
      //  PAINTED FACES (SpriteSurface): crest, banners, tapestry, windows, door, doorway
      // ================================================================
      const atlas = SSurf ? SSurf.make(1024) : null;
      const paintedFaces = {};
      const col = i => ENV[i];
      const bx = (x, y, w, h) => x >= 0 && y >= 0 && x < w && y < h;
      // tiny 3x5 pixel font for heraldic ribbons
      const FONT = { G: ['111', '100', '101', '101', '111'], I: ['111', '010', '010', '010', '111'], L: ['100', '100', '100', '100', '111'], D: ['110', '101', '101', '101', '110'], E: ['111', '100', '110', '100', '111'], R: ['110', '101', '110', '101', '101'], A: ['010', '101', '111', '101', '101'], M: ['101', '111', '111', '101', '101'], T: ['111', '010', '010', '010', '010'], H: ['101', '101', '111', '101', '101'] };
      const text = (ctx, x, y, str, color) => { for (const ch of str) { const g = FONT[ch]; if (g) for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) if (g[r][c] === '1') ctx(x + c, y + r, color); x += 4; } };

      // ---- the Gilded Ram crest (chimney breast, above the mantel)
      const crestW = 114, crestH = 82;
      const seg = (px, py, ax, ay, bx2, by2) => { const vx = bx2 - ax, vy = by2 - ay, L = Math.hypot(vx, vy), ux = vx / L, uy = vy / L, wx = px - ax, wy = py - ay, t = (wx * ux + wy * uy) / L, perp = Math.abs(-wx * uy + wy * ux); return [t, perp]; };
      const swordAt = (x, y, ax, ay, bx2, by2) => {
        const [t, perp] = seg(x, y, ax, ay, bx2, by2);
        if (t < 0.0) return null;
        if (t < 0.05) { const d = Math.hypot((x - ax) * 1, y - ay); return d < 3.6 ? col(d < 2 ? 17 : 15) : null; }
        if (t < 0.17 && perp < 2.3) return col(hs(x, y, 4) > 0.5 ? 9 : 10);
        if (t >= 0.19 && t < 0.25 && perp < 9.5) return col(perp < 2.2 ? 17 : perp < 5.5 ? 16 : 15);
        if (t >= 0.25 && t <= 1 && perp < 1.5) return col(perp < 0.6 ? 5 : (hs(x, y, 5) > 0.35 ? 4 : 3));
        return null;
      };
      const crest = atlas ? atlas.reserve(crestW, crestH, (x, y) => {
        const cx = 57, cy = 38;
        const edge = Math.min(x, y, crestW - 1 - x, crestH - 1 - y);
        if (edge < 1) return col(0);
        if (edge < 3) return col(edge === 1 ? 12 : 10);
        if (edge === 3) return col(8);
        // heater shield first, so the swords sit behind it
        const dx = x - cx;
        const hw = y < 6 || y > 76 ? -1 : (y <= cy + 2 ? 33 : 33 * (1 - Math.pow((y - (cy + 2)) / 37, 1.7)));
        const inShield = hw > 0 && Math.abs(dx) <= hw;
        if (!inShield) { const sw = swordAt(x, y, 12, 76, 101, 4) ?? swordAt(x, y, 101, 76, 12, 4); if (sw !== null) return sw; }
        if (inShield) {
          if (Math.abs(dx) > hw - 3) return col(y < 30 ? (hs(x, y, 3) > 0.45 ? 17 : 16) : (hs(x, y, 3) > 0.5 ? 16 : 15));
          if (Math.abs(dx) > hw - 4) return col(8);
        }
        // ram horns: ridged curls left and right
        for (const sd of [-1, 1]) {
          const hx = cx + sd * 20.5, hy = 27;
          const rx = (x - hx) * sd, ry = y - hy, rr = Math.hypot(rx, ry);
          const ang = Math.atan2(ry, rx);
          if (rr > 5.2 && rr < 14.2 && ang > -2.55 && ang < 1.85) {
            const t = (rr - 5.2) / 9, ridge = Math.sin(ang * 2.6 + rr * 0.95 + 0.4);
            let c = ridge > 0.3 ? (t < 0.4 ? 15 : 16) : (t > 0.72 ? 17 : 11);
            if (t > 0.78 && ridge > -0.2) c = hs(x, y, 6) > 0.35 ? 17 : 16;
            if (t < 0.16) c = 10;
            return col(c);
          }
        }
        // ram skull: forehead + long muzzle
        const fh = (x - cx) / 10.5, fy = (y - 25) / 11;
        const fore = fh * fh + fy * fy < 1;
        const mw = y >= 31 && y < 54 ? 9.6 - (y - 31) * 0.22 : 0;
        const snout = mw > 0 && Math.abs(dx) < mw;
        if (fore || snout) {
          const lit = 0.52 + dx * -0.045 + (32 - y) * 0.028 + (hs(x, y, 8) - 0.5) * 0.22;
          let c = lit > 0.74 ? 17 : lit > 0.56 ? 16 : lit > 0.4 ? 15 : lit > 0.26 ? 11 : 10;
          // eye sockets and brow
          for (const sd of [-1, 1]) { const ex = dx - sd * 5.4, ey = y - 27.5; if ((ex * ex) / 6.8 + (ey * ey) / 4.6 < 1) c = 8; if (y >= 23 && y <= 24 && Math.abs(dx - sd * 5.4) < 4.6) c = 11; }
          if (Math.abs(dx) < 1.1 && y > 30 && y < 47) c = lit > 0.5 ? 16 : 11;
          if (y >= 46 && y <= 49 && Math.abs(dx) < 3.2) c = 9;
          if (y >= 50 && y <= 52 && Math.abs(dx) < 4.6 - (y - 50) * 1.2) c = (x + y) % 2 === 0 ? 33 : 8;
          return col(c);
        }
        // crimson ribbon with the house name
        if (y >= 58 && y <= 68) {
          const rw = 25 - Math.abs(y - 63) * 0.7;
          if (Math.abs(dx) <= rw) {
            if (y === 58 || y === 68) return col(17);
            if (y === 59 || y === 67) return col(15);
            const tx = 57 - 19, ty = y - 61, ix = x - tx;
            if (ix >= 0 && ix < 39 && ty >= 0 && ty < 5) {
              const str = 'GILDED RAM'; let k = 0;
              for (const ch of str) { const g = FONT[ch]; if (g && ix >= k && ix < k + 3 && g[ty][ix - k] === '1') return col(17); k += 4; }
            }
            return col(hs(x, y, 9) > 0.45 ? 19 : 18);
          }
        }
        // sheet of the shield under the device
        if (hw > 0 && Math.abs(dx) <= hw) {
          const v = hs(x, y, 7) + 0.22 * Math.sin(dx * 0.2 + y * 0.06);
          return col(v < 0.4 ? 18 : v < 0.78 ? 19 : 20);
        }
        // plaque background: dark oak boards with grain
        const g = Math.floor((x + 2) / 9);
        return col(hs(g, 7, 9) > 0.5 ? (hs(x, Math.floor(y / 4), 10) > 0.6 ? 9 : 8) : (hs(x, Math.floor(y / 5), 11) > 0.62 ? 10 : 9));
      }) : null;
      // Painted faces sit a little proud of their wall so the (coarse) wall dabs behind them can never pass the
      // sprite depth test and leak wall pattern ownership into heraldry/cloth (the flag/crest "bites" glitch).
      if (crest) { atlas.faceRegion([HX - crestW / 2 / HK, 3.62, CHZ + 0.16], [crestW / HK, 0, 0], [0, crestH / HK, 0], crest, { id: 'crest' }); paintedFaces.crest = { region: crest, kind: 'door' }; }

      // ---- long crimson banners flanking the crest
      const bannerPaint = (seed2) => (x, y) => {
        const w = 28, h = 99, cx = 13.5;
        if (y > 86) { const cut2 = (y - 86) * 0.6; if (Math.abs(x - cx) < cut2) return undefined; }
        if (x < 1 || x > w - 2) return y > 0 ? col(9) : undefined;
        if (x === 1 || x === w - 2) return col(x === 1 ? 16 : 15);
        if (y < 5) return col(y === 0 || y === 4 ? 10 : 11);
        if (y > 96) return undefined;
        // soft vertical folds: broad bands with dithered edges (not per-pixel static)
        const f = Math.sin((x + 0.5) * 0.52 + seed2 * 1.2) * 0.5 + 0.5;
        const v = f * 3.0 + (y > 56 ? -0.45 : 0) + (hs(Math.floor(x / 2), Math.floor(y / 4), seed2) - 0.5) * 0.5;
        const i = Math.max(0, Math.min(2, Math.floor(v))), fr = v - Math.floor(v);
        const ramp = [18, 19, 20, 21];
        let c = ramp[i + (hs(x, y, seed2 + 3) < (fr - 0.5) * 1.3 ? 1 : 0)];
        if (x === 3 || x === w - 4) c = hs(x, Math.floor(y / 3), 3) > 0.3 ? 16 : 15;
        // gold ram-head roundel
        const dx = x - cx, dy = y - 42, rr = Math.hypot(dx, dy);
        if (Math.abs(rr - 8.2) < 1.3) c = hs(x, Math.floor(y / 2), 4) > 0.35 ? 17 : 16;
        if (rr < 6.0) {
          if (Math.abs(dx) < 1.1 && dy > -4 && dy < 5) c = 16;
          for (const sd of [-1, 1]) if (Math.abs(Math.hypot(dx - sd * 3.4, dy + 1) - 2.8) < 1.05) c = sd < 0 ? 15 : 16;
          if (dy > 3 && Math.abs(dx) < 2.2) c = 13;
        }
        if (y > 70 && y < 82 && Math.abs(Math.abs(x - cx) - (82 - y)) < 1.2) c = 15;
        return col(c);
      };
      for (const sd of [-1, 1]) {
        const reg = atlas ? atlas.reserve(28, 99, bannerPaint(sd + 2)) : null;
        const bw = 28 / HK, bh = 99 / HK;
        const fid = sd < 0 ? 'banner-L' : 'banner-R';
        if (reg) { atlas.faceRegion([HX + sd * 1.63 - bw / 2, 5.78 - bh, CHZ + 0.155], [bw, 0, 0], [0, bh, 0], reg, { id: fid }); paintedFaces[fid] = { region: reg, kind: 'cloth' }; }
      }

      // ---- gothic window on the left wall
      const winPaint = (moon) => (x, y) => {
        const w = 63, h = 155, cx = 31, base = 147, top = 7, spring = 60, hw = 28;
        const halfAt = yy => yy < spring ? Math.max(0, hw * Math.pow(Math.max(0, (yy - top) / (spring - top)), 0.62)) : hw;
        const inside = y >= top && y <= base && Math.abs(x - cx) <= halfAt(y);
        const inside2 = y >= top + 5 && y <= base - 5 && Math.abs(x - cx) <= halfAt(y) - 5;
        if (!inside2) {
          // coursed stone surround
          const row = Math.floor(y / 13), off = (row % 2) * 7, colx = Math.floor((x + off) / 14);
          const blk = hs(colx, row, 11);
          if (!inside) {
            const edge = Math.min(x, w - 1 - x, y, h - 1 - y);
            if (edge < 1) return col(0);
            return col(blk > 0.7 ? 4 : blk > 0.3 ? 3 : 2);
          }
          const dEdge = Math.min(Math.abs(Math.abs(x - cx) - (halfAt(y) - 5)), y - (top + 5), base - 5 - y);
          if (dEdge < 1.6) return col(x < cx ? 5 : 2);
          return col(blk > 0.66 ? 4 : blk > 0.25 ? 3 : 2);
        }
        // sky glass: banded, ordered dither
        const vert = (y - top) / (base - top);
        const bay = ((x + (y >> 1)) & 1) === 0 ? 0.22 : -0.22;
        const n = Math.sin(x * 0.3 + y * 0.15) * 0.5 + Math.sin(y * 0.27 - x * 0.1 + 1.7) * 0.5;
        const band = vert * 3 + bay * 0.5 + n * 0.25;
        let c = band < 1 ? (bay > 0 ? 2 : 1) : band < 2 ? (bay > 0 ? 3 : 2) : (bay > 0 ? 4 : 3);
        if (n > 0.36) c = bay > 0 ? 4 : 3;
        if (n > 0.58) c = bay > 0 ? 5 : 4;
        // stars
        for (let k = 0; k < 18; k++) { const sx = 6 + Math.floor(hs(k, 1, 31) * 50), sy = 12 + Math.floor(hs(k, 2, 31) * 74); if (x === sx && y === sy) c = k % 3 ? 6 : 7; if (x === sx && y === sy + 1 && k % 5 === 0) c = 5; }
        // moon (clean disc, lit upper-left, dither terminator, dark maria)
        if (moon) {
          const mx = x - 40, my = y - 42, mr = Math.hypot(mx, my);
          if (mr < 13.6) {
            if (mr > 12.3) c = (-mx - my) > 4 ? 17 : 15;
            else {
              const lit = (-mx * 0.55 - my * 0.85) / 15.5;
              const maria = Math.sin(x * 0.6 + 1) * Math.sin(y * 0.65) + Math.sin((x + y) * 0.36) * 0.6;
              const th = (lit + 0.55) * 3 + bay * 0.5 - (maria > 0.55 ? 0.85 : 0);
              c = th > 2.55 ? 28 : th > 1.85 ? 27 : th > 1.15 ? 26 : th > 0.62 ? 25 : 16;
              if (maria > 0.8 && th > 1.2) c = th > 2 ? 26 : 25;
            }
          }
        }
        // rain streaks (a few crisp slants)
        for (let k = 0; k < 9; k++) {
          const rx = 7 + Math.floor(hs(k, 5, 41) * 48), ry = 46 + Math.floor(hs(k, 6, 41) * 78), len = 6 + Math.floor(hs(k, 7, 41) * 5);
          const dy = y - ry, dx = x - rx - Math.floor(dy / 2);
          if (dy >= 0 && dy < len && (dx === 0 || (dx === 1 && dy > 1))) c = dy > len - 3 ? 5 : 6;
        }
        // leaded diamond lattice (thin dark leading)
        const lat = ((x + y) % 11 + 11) % 11, lat2 = ((x - y) % 11 + 11) % 11;
        if (lat === 0 || lat2 === 0) c = hs(x, y, 43) > 0.75 ? c : 1;
        // tracery over the glass
        if (Math.abs(x - cx) <= 1) return col(x === cx - 1 ? 4 : 2);
        if (Math.abs(y - (spring + 16)) <= 1 && Math.abs(x - cx) < 25) return col(y === spring + 15 ? 4 : 2);
        const sx = x < cx ? 16 : 46;
        if (y > 76 && y < 100) { const r = Math.hypot(x - sx, y - 100); if (Math.abs(r - 13.5) < 1.3) return col(r > 13.5 ? 2 : 4); }
        if (y > spring - 6 && y < spring + 20) { const r = Math.hypot(x - cx, y - (spring + 18)); if (Math.abs(r - 6.5) < 1.3) return col(r > 6.5 ? 2 : 4); }
        if (y < spring - 2 && y > top + 4) {
          // crossed tracery arcs in the head of the window
          const r1 = Math.hypot(Math.abs(x - cx), y - (spring - 2));
          if (Math.abs(r1 - 24) < 1.3) return col(3);
        }
        return col(c);
      };
      {
        const ww = 63 / HK, wh = 155 / HK, x0 = LX + 0.1, y0 = 1.5;
        const reg = atlas ? atlas.reserve(63, 155, winPaint(true)) : null;
        if (reg) atlas.faceRegion([x0, y0, WZ1 + ww / 2], [0, 0, -ww], [0, wh, 0], reg, { id: 'window-moon' });
        S.box([LX + 0.2, 1.4, WZ1], [0.24, 0.075, ww / 2 + 0.24], hearthStone, { res: 0.035, rd: 0.028, tag: 'windowsill' });
        for (const sd of [-1, 1]) S.box([LX + 0.13, 3.1, WZ1 + sd * (ww / 2 + 0.07)], [0.16, 1.66, 0.085], hearthStone, { res: 0.036, rd: 0.03, tag: 'windowframe' });
        S.box([LX + 0.14, 4.82, WZ1], [0.17, 0.09, ww / 2 + 0.2], hearthStone, { res: 0.035, rd: 0.03, tag: 'windowframe' });
        S.box([LX + 0.16, 5.0, WZ1], [0.19, 0.1, 0.13], hearthStone, { res: 0.035, rd: 0.03, tag: 'windowframe' });
      }

      // ---- entrance door beneath the gallery (back wall left)
      const doorReg = atlas ? atlas.reserve(64, 120, (x, y) => {
        const cx = 31.5, w = 64, h = 120, hw = 25, spring = 30;
        const halfAt = yy => yy < spring ? Math.max(0, hw * Math.sqrt(Math.max(0, 1 - ((spring - yy) / (spring + 1)) ** 2))) : hw;
        const inDoor = y >= 8 && y <= 115 && Math.abs(x - cx) <= halfAt(y) - 8;
        const inArch = y >= 4 && y <= 117 && Math.abs(x - cx) <= halfAt(y);
        if (!inArch) return Math.min(x, w - 1 - x, y, h - 1 - y) < 2 ? col(0) : col(hs(x, y, 31) > 0.55 ? 3 : 2);
        if (!inDoor) return col(Math.abs(Math.abs(x - cx) - (halfAt(y) - 7)) < 1.4 ? 5 : hs(x, y, 32) > 0.5 ? 4 : 3);
        // door leaf: vertical oak boards with iron straps
        const g = Math.floor((x - cx + 30) / 7);
        let c = hs(g, 5, 33) > 0.5 ? (hs(x, Math.floor(y / 4), 34) > 0.6 ? 9 : 8) : (hs(x, Math.floor(y / 5), 35) > 0.55 ? 10 : 9);
        if ((x - cx + 30) % 7 === 0) c = 7;
        for (const yy of [26, 60, 94]) if (Math.abs(y - yy) < 2.2 && Math.abs(x - cx) < 20) c = hs(x, y, 36) > 0.4 ? 3 : 2;
        if (Math.abs(x - cx) < 1 && y > 12) c = 7;
        // iron ring handle
        const rr = Math.hypot(x - (cx + 10), y - 74);
        if (Math.abs(rr - 4.2) < 1.2) c = 4;
        // space under the door: a sliver of cold moonlight
        if (y > 111) c = hs(x, y, 37) > 0.35 ? 5 : 6;
        return col(c);
      }) : null;
      if (doorReg) { atlas.faceRegion([-4.2 - 0.5, 0.03, ZB + 0.17], [1.0, 0, 0], [0, 120 / 64, 0], doorReg, { id: 'front-door' }); paintedFaces['front-door'] = { region: doorReg, kind: 'door' }; }
      S.box([-4.2, 2.04, ZB + 0.1], [0.66, 0.09, 0.12], oakDark, { res: 0.03, rd: 0.03, tag: 'doorframe' });
      for (const s of [-1, 1]) S.box([-4.2 + s * 0.58, 1.06, ZB + 0.08], [0.09, 1.0, 0.12], hearthStone, { res: 0.03, rd: 0.03, tag: 'doorframe' });

      // ---- gallery doorway (dark stair arch on the back wall)
      const stairReg = atlas ? atlas.reserve(50, 74, (x, y) => {
        const cx = 24.5, hw = 20, spring = 22;
        const halfAt = yy => yy < spring ? Math.max(0, hw * Math.sqrt(Math.max(0, 1 - ((spring - yy) / (spring + 2)) ** 2))) : hw;
        const inArch = y >= 3 && y <= 73 && Math.abs(x - cx) <= halfAt(y);
        if (!inArch) return col(Math.min(x, 49 - x, y) < 2 ? 1 : hs(x, y, 41) > 0.55 ? 3 : 2);
        if (Math.abs(x - cx) > halfAt(y) - 3 || y < 6) return col(hs(x, y, 42) > 0.5 ? 4 : 3);
        // dark interior with a faint candle far up the stair
        const d = Math.hypot(x - 30, y - 54);
        const f = hs(x, y, 43);
        if (d < 6) return col(d < 2 ? 27 : d < 4 ? 23 + (f > 0.5 ? 1 : 0) : 19);
        return col(f > 0.72 ? 2 : 1);
      }) : null;
      if (stairReg) atlas.faceRegion([-4.35 - 0.53, 4.22, ZB + 0.17], [1.06, 0, 0], [0, 74 / 50, 0], stairReg, { id: 'gallery-door' });

      // ---- tapestry on the back wall, right of the hearth
      const tapReg = atlas ? atlas.reserve(56, 82, (x, y) => {
        const w = 56, h = 82;
        if (y > 76) { if (y > 80 || (x % 4 === 0)) return undefined; return col(x % 8 < 4 ? 16 : 20); }
        if (x < 3 || x > w - 4) return col(hs(x, y, 51) > 0.5 ? 15 : 16);
        if (y < 4) return col(y === 0 ? 9 : 10);
        if (x < 6 || x > w - 7 || y < 7) return col(hs(x, y, 52) > 0.45 ? (x === 3 || x === w - 4 || y === 5 ? 17 : 19) : 18);
        // field: deep forest green with woven dither
        const f = hs(x, y, 53), fold = Math.sin(x * 0.42 + y * 0.1) * 0.5 + 0.5;
        let c = f < 0.3 + fold * 0.32 ? (f < 0.16 ? 29 : 30) : (f > 0.78 ? 31 : 30);
        // gold tree
        const tx = 27;
        if (Math.abs(x - tx) < 1.4 && y > 22 && y < 70) c = f > 0.4 ? 16 : 15;
        for (const [dx, dy, a] of [[-8, 34, 0.80], [8, 34, -0.80], [-11, 46, 0.95], [11, 46, -0.95], [-7, 58, 0.7], [7, 58, -0.7]]) {
          const u = (x - tx - dx * 0.44), v = y - dy; if (Math.abs(u * Math.cos(a) + v * Math.sin(a)) < 1.3 && Math.abs(-u * Math.sin(a) + v * Math.cos(a)) < 7.5) c = f > 0.45 ? 16 : 15;
        }
        // ram skull at the tree's crown
        const rx = x - tx, ry = y - 20;
        if (Math.hypot(rx / 6.2, ry / 6.6) < 1) c = hs(x, y, 54) > 0.5 ? 16 : 15;
        for (const s of [-1, 1]) if (Math.abs(Math.hypot(rx - s * 7.6, ry + 1.5) - 3.6) < 1.2) c = 15;
        if (ry > 0 && Math.abs(rx) < 1.1) c = 10;
        // roots and ground line
        if (y > 68 && y < 71 && Math.abs(rx) < 16 - (y - 68) * 4) c = f > 0.45 ? 16 : 15;
        return col(c);
      }) : null;
      if (tapReg) { atlas.faceRegion([3.25 - 0.62, 3.92, ZB + 0.17], [1.24, 0, 0], [0, 82 / 56 * 1.24, 0], tapReg, { id: 'tapestry' }); paintedFaces.tapestry = { region: tapReg, kind: 'cloth' }; }
      S.box([3.25, 5.76, ZB + 0.22], [0.68, 0.045, 0.045], iron, { res: 0.032, tag: 'tapestry' });
      for (const s of [-1, 1]) S.ball([3.25 + s * 0.66, 5.72, ZB + 0.22], [0.055, 0.055, 0.055], brass, { res: 0.026 });

      // ================================================================
      //  MINSTREL'S GALLERY (back wall, left bay)
      // ================================================================
      const GY = 4.12, GX0 = -5.55, GX1 = -2.95, GZ = -3.72;
      S.box([(GX0 + GX1) / 2, GY, (GZ + ZB) / 2], [(GX1 - GX0) / 2, 0.085, (GZ - ZB) / 2], Object.assign(PIX.planks({ r: WOOD_F, width: 9, along: 'x', seed: 61 }), { rf: rf(WOOD_W, WOOD_C) }), { res: 0.03, rd: 0.025, tag: 'gallery' });
      S.box([(GX0 + GX1) / 2, GY - 0.12, GZ - 0.04], [GX1 - GX0, 0.055, 0.05], oakDark, { res: 0.026, tag: 'gallery' });
      for (const bx2 of [-5.35, -4.25, -3.15]) S.box([bx2, GY - 0.42, GZ - 0.28], [0.075, 0.34, 0.075], oakDark, { res: 0.028, tag: 'gallery' }), S.box([bx2, GY - 0.5, GZ - 0.16], [0.06, 0.38, 0.07], oakDark, { res: 0.026, ax: B.frame(0, 0, bx2 < -4.2 ? 0.6 : -0.6), tag: 'gallery' });
      // rail, balusters, newels
      S.box([(GX0 + GX1) / 2, GY + 1.02, GZ - 0.04], [(GX1 - GX0) / 2, 0.05, 0.06], oak, { res: 0.024, tag: 'rail' });
      S.box([(GX0 + GX1) / 2, GY + 0.14, GZ - 0.04], [(GX1 - GX0) / 2, 0.045, 0.05], oakDark, { res: 0.024, tag: 'rail' });
      for (let i = 0; i < 11; i++) { const bx2 = GX0 + 0.3 + i * 0.225; if (Math.abs(bx2 + 4.05) < 0.14) continue; S.lathe([bx2, GY + 0.15, GZ - 0.04], 0.86, t => 0.034 + 0.024 * Math.sin(Math.PI * (0.15 + t * 0.7)), oakDark, { res: 0.02, tag: 'rail' }); }
      for (const bx2 of [GX0 + 0.14, GX1 - 0.14]) { S.box([bx2, GY + 0.5, GZ - 0.04], [0.075, 0.5, 0.085], oakDark, { res: 0.024, tag: 'rail' }); S.ball([bx2, GY + 1.08, GZ - 0.04], [0.095, 0.09, 0.095], oak, { res: 0.022, tag: 'rail' }); }
      // banner draped over the gallery rail
      const gbReg = atlas ? atlas.reserve(28, 68, (x, y) => {
        const w = 28, cx = 13.5;
        if (y > 56) { const cut = (y - 56) * 0.55; if (Math.abs(x - cx) < cut) return undefined; }
        if (x < 1 || x > w - 2) return col(hs(x, y, 71) > 0.5 ? 15 : 16);
        if (x === 2 || x === w - 3) return col(hs(x, y, 72) > 0.4 ? 17 : 16);
        const fold = Math.sin(x * 0.62 + 0.6) * 0.5 + 0.5, f = hs(x, y, 73);
        const t = 0.25 + fold * 0.5;
        let c = f < t ? (f < t * 0.45 ? 18 : 19) : f > t + 0.25 ? 21 : 20;
        const dx = x - cx, dy = y - 30, rr = Math.hypot(dx, dy);
        if (Math.abs(rr - 8) < 1.2) c = hs(x, y, 74) > 0.4 ? 17 : 16;
        if (rr < 6) { if (Math.abs(dx) < 1.1 && dy > -4 && dy < 4) c = 16; if (dy < 1 && Math.abs(Math.abs(dx) - 3.2) < 1.1 && dy > -3) c = 15; if (dy > 2 && Math.abs(dx) < 2) c = 13; }
        return col(c);
      }) : null;
      if (gbReg) { atlas.faceRegion([-4.05 - 0.3, GY - 0.56, GZ + 0.13], [0.6, 0, 0], [0, 68 / 28 * 0.6, 0], gbReg, { id: 'gallery-banner' }); paintedFaces['gallery-banner'] = { region: gbReg, kind: 'cloth' }; }

      // ================================================================
      //  LEFT WALL WAINSCOT & BACK WALL WAINSCOT
      // ================================================================
      S.box([LX + 0.055, 0.66, 0.4], [0.05, 0.66, 4.95], wallPlanks, { res: 0.04, tag: 'wainscot' });
      S.box([LX + 0.09, 1.34, 0.4], [0.085, 0.055, 4.95], oakDark, { res: 0.034, tag: 'wainscot' });
      S.box([LX + 0.085, 0.07, 0.4], [0.075, 0.07, 4.95], oakDark, { res: 0.036, tag: 'wainscot' });
      S.box([-4.2, 0.66, ZB + 0.06], [1.36, 0.66, 0.05], Object.assign(PIX.planks({ r: WOOD_W, width: 9, along: 'y', seed: 67 }), { rf: rf(WOOD_W, WOOD_C) }), { res: 0.038, tag: 'wainscot' });
      S.box([-4.2, 1.34, ZB + 0.1], [1.36, 0.05, 0.08], oakDark, { res: 0.032, tag: 'wainscot' });

      // ================================================================
      //  THE BAR (right side) + back-bar hutch + bottles
      // ================================================================
      const BX = 3.62, TOPY = 1.27, BZ0 = -3.2, BZ1 = 1.1, BZC = (BZ0 + BZ1) / 2, BHL = (BZ1 - BZ0) / 2;
      // counter front: vertical boards between pilasters (counter + brass rail + stools = one burnable/movable part)
      withTag('barCounter', () => {
      S.box([3.16, 0.63, BZC], [0.04, 0.5, BHL - 0.04], barPlanks, { res: 0.03, tag: 'bar' });
      for (let i = 0; i < 6; i++) {
        const pz = BZ0 + 0.1 + i * (2 * BHL - 0.2) / 5;
        S.box([3.1, 0.63, pz], [0.075, 0.56, 0.07], oakDark, { res: 0.028, tag: 'bar' });
        S.box([3.08, 1.12, pz], [0.095, 0.055, 0.085], oak, { res: 0.024, tag: 'bar' });
        S.box([3.09, 0.14, pz], [0.09, 0.07, 0.085], oakDark, { res: 0.026, tag: 'bar' });
      }
      S.box([3.13, 0.1, BZC], [0.085, 0.1, BHL], oakDark, { res: 0.036, tag: 'bar' });
      // oak slab top with a rounded front lip
      S.box([BX, TOPY - 0.065, BZC], [0.49, 0.065, BHL + 0.12], Object.assign(PIX.planks({ r: WOOD_W, width: 7, along: 'z', seed: 71 }), { rf: rf(WOOD_W, WOOD_C) }), { res: 0.032, rd: 0.028, tag: 'bar' });
      S.tube([[BX - 0.49, TOPY - 0.055, BZ0 - 0.11], [BX - 0.49, TOPY - 0.055, BZ1 + 0.11]], 0.062, 0.062, oak, { res: 0.026, tag: 'bar' });
      // brass foot rail
      S.tube([[2.9, 0.24, BZ0 + 0.15], [2.9, 0.24, BZ1 - 0.15]], 0.036, 0.036, brass, { res: 0.024, ghost: true });
      for (const pz of [BZ0 + 0.4, BZC, BZ1 - 0.4]) { S.box([3.05, 0.24, pz], [0.15, 0.032, 0.032], brass, { res: 0.024, tag: 'bar' }); S.ball([2.88, 0.24, pz], [0.05, 0.05, 0.05], brass, { res: 0.022 }); }
      // stools
      const stool = (x, z) => { S.lathe([x, 0, z], 0.68, t => 0.1 + 0.15 * Math.pow(t, 0.7), oakDark, { res: 0.022 }); S.lathe([x, 0.68, z], 0.05, 0.24, oak, { res: 0.026, rd: 0.03 }); for (let i = 0; i < 3; i++) { const a = i * 2.094 + x; S.tube([[x + Math.cos(a) * 0.11, 0.06, z + Math.sin(a) * 0.11], [x + Math.cos(a) * 0.2, 0.62, z + Math.sin(a) * 0.2]], 0.03, 0.028, oakDark, { res: 0.02 }); } };
      for (const pz of [-2.55, -1.7, -0.85, 0.1]) stool(2.56, pz);
      });
      // back-bar hutch along the right wall (shelves + bottles + decanters + shelf candles = one burnable part)
      withTag('hutch', () => {
      S.box([5.45, 2.35, -1.05], [0.09, 1.3, 2.2], Object.assign(PIX.planks({ r: [0, 1, 8, 9, 10], width: 6, along: 'z', seed: 75 }), { rf: rf([0, 1, 8, 9, 10, 11], [0, 1, 2, 3]) }), { res: 0.045, tag: 'hutch' });
      S.box([5.22, 0.54, -1.05], [0.3, 0.54, 2.2], Object.assign(PIX.planks({ r: WOOD_W, width: 10, along: 'y', seed: 77 }), { rf: rf(WOOD_W, WOOD_C) }), { res: 0.034, tag: 'hutch' });
      S.box([5.14, 1.11, -1.05], [0.4, 0.055, 2.28], Object.assign(PIX.planks({ r: WOOD_W, width: 7, along: 'z', seed: 79 }), { rf: rf(WOOD_W, WOOD_C) }), { res: 0.032, rd: 0.025, tag: 'hutch' });
      for (const sy of [1.62, 2.06, 2.5, 2.94]) {
        S.box([5.2, sy, -1.05], [0.24, 0.035, 2.08], oak, { res: 0.026, tag: 'hutch' });
        S.box([4.98, sy + 0.045, -1.05], [0.04, 0.045, 2.06], oakDark, { res: 0.024, tag: 'hutch' });
      }
      for (const pz of [-3.22, -1.05, 1.1]) {
        S.box([5.0, 2.38, pz], [0.09, 1.24, 0.085], oakDark, { res: 0.03, tag: 'hutch' });
        S.box([4.95, 3.6, pz], [0.13, 0.09, 0.11], oak, { res: 0.026, tag: 'hutch' });
        S.box([4.96, 1.16, pz], [0.1, 0.08, 0.1], oak, { res: 0.026, tag: 'hutch' });
      }
      S.box([5.12, 3.78, -1.05], [0.34, 0.085, 2.36], Object.assign(PIX.planks({ r: WOOD_W, width: 7, along: 'z', seed: 81 }), { rf: rf(WOOD_W, WOOD_C) }), { res: 0.032, rd: 0.025, tag: 'hutch' });
      S.box([5.06, 3.98, -1.05], [0.2, 0.08, 1.9], oakDark, { res: 0.03, tag: 'hutch' });
      for (const pz of [-2.5, -1.05, 0.4]) S.box([5.02, 4.12, pz], [0.12, 0.13, 0.13], oakDark, { res: 0.03, ax: B.frame(0.78, 0, 0), tag: 'hutch' });
      // bottles and tankards on the shelves
      const glassMats = [glassG, glassA, glassB, glassR, glassG, glassA, pewter, glassB];
      for (let sy = 0; sy < 4; sy++) {
        const baseY = [1.655, 2.095, 2.535, 2.975][sy];
        for (let i = 0; i < 17; i++) {
          const bn = sy * 31 + i, r0 = hs(bn, 1.7, 5), pz = -2.96 + i * 0.238 + (r0 - 0.5) * 0.05, px = 5.13;
          if (r0 < 0.15) { S.lathe([px, baseY, pz], 0.19, [0.06, 0.076], pewter, { res: 0.02 }); S.torus([px + 0.07, baseY + 0.1, pz], 0.04, 0.016, pewter, { res: 0.018 }); continue; }
          if (r0 < 0.24) { jug(px - 0.02, pz, baseY, 0.82, pewter); continue; }
          const h = 0.24 + 0.12 * hs(bn, 2.3, 3) + (sy === 0 ? 0.04 : 0), bm = glassMats[Math.floor(hs(bn, sy, 9) * 8) % 8];
          bottle(px, pz, baseY, h * 1.15, bm);
        }
      }
      // glowing decanters (emerald spirit) + shelf candles
      for (const [sy2, pz] of [[1.63, -0.32], [2.07, -2.3], [2.52, 0.72]]) { S.lathe([5.13, sy2, pz], 0.34, t => 0.085 * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.75))), EM_SPIRIT, { res: 0.02, ghost: true, objectId: 'spirit-bottle' }); S.ball([5.13, sy2 + 0.4, pz], [0.03, 0.04, 0.03], EM_SPIRIT, { res: 0.018, ghost: true, objectId: 'spirit-bottle' }); }
      });
      // bar top clutter (merges into the barCounter part)
      withTag('barCounter', () => {
      mug(BX - 0.08, -2.55, TOPY, 1.12); mug(BX + 0.05, -2.32, TOPY, 1.0); jug(BX + 0.02, -1.95, TOPY, 1.2, pewter);
      mug(BX - 0.02, -0.25, TOPY, 1.0); mug(BX + 0.1, 0.0, TOPY, 0.92);
      dishCandle(BX - 0.12, -1.25, TOPY, 0.24); S.lathe([BX + 0.14, TOPY, -2.8], 0.03, [0.14, 0.11], pewter, { res: 0.024 }); S.lathe([BX + 0.14, TOPY + 0.03, -2.8], 0.22, [0.03, 0.024], bone, { res: 0.022 }); S.ball([BX + 0.14, TOPY + 0.315, -2.8], [0.03, 0.06, 0.03], EM_CANDLE, { res: 0.018, ghost: true, objectId: 'candle-flame' });
      S.box([BX + 0.1, TOPY + 0.03, 0.52], [0.13, 0.045, 0.19], redC, { res: 0.022, ax: B.frame(0.22, 0, 0) }); S.box([BX + 0.02, TOPY + 0.06, 0.76], [0.12, 0.014, 0.07], bone, { res: 0.02, ax: B.frame(0.22, 0, 0) });
      for (let i = 0; i < 6; i++) S.ball([BX - 0.14 + ((i * 0.07) % 0.24), TOPY + 0.02, -0.72 + ((i * 0.13) % 0.2)], [0.028, 0.012, 0.028], gold, { res: 0.02, ghost: true });
      });
      // barrels by the bar (tagged so the living sim can move / burn them as one splat part)
      withTag('barrelR1', () => S.barrel({ at: [4.85, 0, 1.8], h: 1.12, r: 0.46, mat: Object.assign(PIX.planks({ r: WOOD_W, width: 3, along: 'y', seed: 85 }), { rf: rf(WOOD_W, WOOD_C) }), hoop: iron, lid: oakDark }));
      withTag('barrelR2', () => S.barrel({ at: [4.45, 0, 2.55], h: 0.98, r: 0.42, mat: Object.assign(PIX.planks({ r: WOOD_W, width: 3, along: 'y', seed: 86 }), { rf: rf(WOOD_W, WOOD_C) }), hoop: iron, lid: oakDark }));

      // hanging lanterns: by the front door and on the gallery post
      const hangLantern = (x, y, z, arm) => {
        if (arm) S.box([x, y + 0.42, z + 0.2], [0.03, 0.03, 0.26], iron, { res: 0.026, tag: 'lantern' });
        S.tube([[x, y + 0.42, z + (arm ? 0 : 0)], [x, y + 0.2, z]], 0.018, 0.018, iron, { res: 0.02, ghost: true });
        S.lathe([x, y + 0.18, z], 0.06, [0.12, 0.05], iron, { res: 0.024, tag: 'lantern' });
        S.box([x, y + 0.03, z], [0.085, 0.1, 0.085], EM_CANDLE, { res: 0.022, ghost: true, objectId: 'lantern-flame' });
        S.box([x, y + 0.03, z], [0.045, 0.075, 0.045], EM_CORE, { res: 0.022, ghost: true, objectId: 'lantern-flame' });
        for (const [ox, oz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) S.box([x + ox * 0.085, y + 0.03, z + oz * 0.085], [0.016, 0.1, 0.016], iron, { res: 0.022, tag: 'lantern' });
        S.box([x, y - 0.085, z], [0.105, 0.028, 0.105], iron, { res: 0.026, tag: 'lantern' });
      };
      hangLantern(-5.18, 2.42, -4.12, true);
      hangLantern(-3.02, 4.72, -3.62, false);

      // ================================================================
      //  CHANDELIER (iron wheel with candles, hung top right of the hearth)
      // ================================================================
      // The chandelier hangs far closer to the camera than the back wall, so coarse environment dabs smear it into a
      // soft cloud there; on desktop sculpt its iron wheel, candles and chains with much finer dabs (mobile keeps the
      // cheaper spacing to protect the frame budget).
      const chandSpacing = spacingScale;
      if (!mobile) spacingScale = DS * 0.72;
      const CX = 2.55, CY = 4.14, CZ = 0.75, CR = 0.44, ironD = { r: [0, 1, 8, 9, 2] }, ironL = { r: [1, 2, 3, 9, 10, 4] };
      S.torus([CX, CY, CZ], CR, 0.03, ironL, { res: 0.03, tag: 'chand' });
      S.torus([CX, CY - 0.015, CZ], CR * 0.55, 0.02, ironD, { res: 0.028, tag: 'chand' });
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.2; S.ball([CX + Math.cos(a) * CR, CY + 0.01, CZ + Math.sin(a) * CR], [0.048, 0.05, 0.048], ironL, { res: 0.026, tag: 'chand' }); }
      S.ball([CX, CY, CZ], [0.095, 0.075, 0.095], ironL, { res: 0.028, tag: 'chand' });
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + 0.45, x0 = CX + Math.cos(a) * CR, z0 = CZ + Math.sin(a) * CR;
        S.tube([[CX + Math.cos(a) * 0.07, CY, CZ + Math.sin(a) * 0.07], [x0, CY, z0]], 0.022, 0.022, ironD, { res: 0.024, tag: 'chand' });
        S.tube([[x0, CY, z0], [CX + Math.cos(a) * CR * 0.55, CY - 0.015, CZ + Math.sin(a) * CR * 0.55]], 0.02, 0.02, ironD, { res: 0.024, tag: 'chand' });
        const n = 8; for (let k = 0; k < n; k++) { const f = k / (n - 1), px = x0 + (CX - x0) * f * 0.86, pz = z0 + (CZ - z0) * f * 0.86, py = CY + 0.05 + ((6.2 - CY) * f * f); S.torus([px, py, pz], 0.042, 0.012, ironD, { res: 0.022, tag: 'chandchain', ax: k % 2 ? B.frame(0.3, 1.2, 0) : B.frame(0.2, 0, 0.3) }); }
      }
      S.lathe([CX, CY - 0.32, CZ], 0.24, t => 0.13 * (1 - t * 0.86), ironD, { res: 0.028, tag: 'chand' });
      S.ball([CX, CY - 0.35, CZ], [0.035, 0.04, 0.035], ironL, { res: 0.026, tag: 'chand' });
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2 + 0.2, px = CX + Math.cos(a) * CR, pz = CZ + Math.sin(a) * CR, hh = 0.15 + (i % 3) * 0.05;
        S.lathe([px, CY + 0.03, pz], 0.04, [0.08, 0.055], ironL, { res: 0.024, tag: 'chand' });
        S.lathe([px, CY + 0.06, pz], hh, [0.032, 0.027], bone, { res: 0.022, tag: 'chand' });
        S.ball([px, CY + 0.13 + hh, pz], [0.034, 0.072, 0.034], EM_CANDLE, { res: 0.02, ghost: true, objectId: 'chandelier-flame', tag: 'chand' });
        S.ball([px, CY + 0.145 + hh, pz], [0.021, 0.04, 0.021], EM_CORE, { res: 0.02, ghost: true, objectId: 'chandelier-flame', tag: 'chand' });
      }
      if (!mobile) spacingScale = chandSpacing;

      // ================================================================
      //  WALL SCONCES & HANGING RACK
      // ================================================================
      const sconce = (x, y, z) => { S.box([x, y - 0.12, z], [0.035, 0.14, 0.05], iron, { res: 0.022 }); S.box([x, y - 0.02, z + 0.14], [0.03, 0.03, 0.16], iron, { res: 0.022 }); S.lathe([x, y, z + 0.27], 0.05, [0.11, 0.075], iron, { res: 0.022 }); S.lathe([x, y + 0.04, z + 0.27], 0.2, [0.035, 0.028], bone, { res: 0.02 }); S.ball([x, y + 0.31, z + 0.27], [0.035, 0.075, 0.035], EM_CANDLE, { res: 0.018, ghost: true, objectId: 'candle-flame' }); S.ball([x, y + 0.325, z + 0.27], [0.022, 0.04, 0.022], EM_CORE, { res: 0.018, ghost: true, objectId: 'candle-flame' }); L([x, y + 0.35, z + 0.4], 2.8, 0.62); };
      sconce(2.2, 3.3, ZB + 0.1); sconce(4.5, 3.25, ZB + 0.1);
      // ================================================================
      //  TABLES, BENCHES, RUNNER, CLUTTER, FOREGROUND PROPS
      // ================================================================
      const tableTop = (cx, cz, hl, hd, seed2, tg) => S.box([cx, 0.87, cz], [hl, 0.06, hd], tablePlanks(seed2), { res: 0.03, rd: 0.028, tag: tg || 'table' });
      const tableBase = (cx, cz, hl, hd, tg) => {
        for (const s of [-1, 1]) { const tx = cx + s * (hl - 0.32); S.box([tx, 0.42, cz], [0.085, 0.42, hd * 0.78], oakDark, { res: 0.028, tag: tg || 'table' }); S.box([tx, 0.05, cz], [0.15, 0.05, hd * 1.0], oakDark, { res: 0.03, tag: tg || 'table' }); S.box([tx, 0.84, cz], [0.11, 0.055, hd * 0.94], oakDark, { res: 0.028, tag: tg || 'table' }); S.box([tx, 0.6, cz], [0.035, 0.035, hd * 0.82], oakDark, { res: 0.026, tag: tg || 'table' }); }
        S.tube([[cx - hl + 0.45, 0.34, cz], [cx + hl - 0.45, 0.34, cz]], 0.042, 0.042, oakDark, { res: 0.028, tag: tg || 'table' });
      };
      const bench = (cx, cz, hl, seed2, tg) => { S.box([cx, 0.47, cz], [hl, 0.05, 0.17], tablePlanks(seed2), { res: 0.026, rd: 0.025, tag: tg || 'bench' }); for (const s of [-1, 1]) S.box([cx + s * (hl - 0.26), 0.235, cz], [0.06, 0.23, 0.15], oakDark, { res: 0.026, tag: tg || 'bench' }); };
      // table A (left foreground) + benches + its clutter (one burnable/movable splat part)
      withTag('tableA', () => {
        tableTop(-2.62, 0.55, 1.42, 0.48, 91, 'tableA'); tableBase(-2.62, 0.55, 1.42, 0.48, 'tableA'); bench(-2.62, 1.34, 1.38, 92, 'tableA'); bench(-2.62, -0.24, 1.38, 93, 'tableA');
        dishCandle(-3.05, 0.42, 0.93, 0.25); dishCandle(-2.2, 0.72, 0.93, 0.15);
        mug(-2.36, 0.74, 0.93, 1.12); mug(-1.62, 0.36, 0.93, 1.0); jug(-1.86, 0.76, 0.93, 1.15); bottle(-3.42, 0.74, 0.93, 0.32, glassG);
        S.box([-1.42, 0.94, 0.64], [0.16, 0.014, 0.11], bone, { res: 0.022, ax: B.frame(0.5, 0, 0) });
        for (const [ox, oz] of [[-0.05, 0.0], [0.03, -0.05], [-0.02, 0.07]]) S.box([-2.26 + ox, 0.95, 0.34 + oz], [0.028, 0.028, 0.028], { r: [12, 13, 14] }, { res: 0.02, ghost: true, ax: B.frame(0.4, 0, 0.3) }); // bread
        for (let i = 0; i < 5; i++) S.ball([-2.75 + ((i * 0.06) % 0.22), 0.94, 0.26 + ((i * 0.1) % 0.12)], [0.026, 0.012, 0.026], gold, { res: 0.02, ghost: true });
        S.ball([-3.24, 0.99, 0.36], [0.14, 0.05, 0.085], { r: [11, 12, 13] }, { res: 0.024 });
      });
      // table B (right foreground) + benches + clutter
      withTag('tableB', () => {
        tableTop(1.55, 1.5, 0.98, 0.44, 95, 'tableB'); tableBase(1.55, 1.5, 0.98, 0.44, 'tableB'); bench(1.55, 2.22, 0.95, 96, 'tableB'); bench(1.55, 0.78, 0.95, 97, 'tableB');
        dishCandle(1.28, 1.42, 0.93, 0.26); mug(1.9, 1.66, 0.93, 1.1); mug(2.2, 1.34, 0.93, 1.0); jug(1.7, 1.28, 0.93, 1.12); bottle(2.34, 1.62, 0.93, 0.3, glassA);
        S.lathe([1.02, 0.93, 1.72], 0.02, [0.13, 0.11], pewter, { res: 0.022, ghost: true });
        S.ball([1.02, 0.99, 1.72], [0.09, 0.05, 0.07], { r: [11, 12, 13] }, { res: 0.022 });
      });
      // crimson runner with gold borders and woven bands, from the foreground to the hearth — split into 4 burnable segments
      const RY = 0.07;
      const RUN_SEG = [
        { z: -1.895, half: 0.63, bands: [-1.95], diams: [-1.55] },
        { z: -0.635, half: 0.63, bands: [-1.15, -0.35], diams: [-0.75] },
        { z: 0.625, half: 0.63, bands: [0.45, 1.25], diams: [0.05, 0.85] },
        { z: 1.885, half: 0.63, bands: [2.05], diams: [1.65, 2.32] }
      ];
      RUN_SEG.forEach((sg, si) => {
        const tg = 'runner' + (si + 1);
        S.box([-0.1, RY - 0.025, sg.z], [0.5, 0.025, sg.half], { r: [0, 1, 8, 18, 19, 20] }, { res: 0.036, rd: 0.02, tag: tg });
        for (const s of [-1, 1]) {
          S.box([-0.1 + s * 0.445, RY + 0.006, sg.z], [0.03, 0.014, sg.half - 0.02], { r: [8, 9, 10, 15, 16] }, { res: 0.026, ghost: true, tag: tg });
          S.box([-0.1 + s * 0.52, RY - 0.008, sg.z], [0.02, 0.02, sg.half], { r: [8, 9, 18] }, { res: 0.026, tag: tg });
        }
        for (const zz of sg.bands) S.box([-0.1, RY + 0.004, zz], [0.39, 0.012, 0.03], { r: [8, 9, 15] }, { res: 0.024, ghost: true, tag: tg });
        for (const zz of sg.diams) S.box([-0.1, RY + 0.006, zz], [0.1, 0.012, 0.1], { r: [8, 9, 10, 15, 16] }, { res: 0.024, ghost: true, ax: B.frame(0.785, 0, 0), tag: tg });
      });
      // foreground barrels and crates
      withTag('barrelL', () => S.barrel({ at: [-4.75, 0, 2.75], h: 1.22, r: 0.48, mat: Object.assign(PIX.planks({ r: WOOD_W, width: 3, along: 'y', seed: 101 }), { rf: rf(WOOD_W, WOOD_C) }), hoop: iron, lid: oakDark }));
      withTag('crateL', () => S.crate({ at: [-3.95, 0, 3.1], size: [0.32, 0.3, 0.3], mat: Object.assign(PIX.planks({ r: WOOD_W, width: 4, along: 'x', seed: 102 }), { rf: rf(WOOD_W, WOOD_C) }), edge: oakDark }));
      withTag('crateR', () => S.crate({ at: [4.1, 0, 2.75], size: [0.34, 0.32, 0.34], mat: Object.assign(PIX.planks({ r: WOOD_W, width: 4, along: 'z', seed: 103 }), { rf: rf(WOOD_W, WOOD_C) }), edge: oakDark }));
      // straw tufts near the door
      for (let i = 0; i < 14; i++) S.box([-4.0 + hs(i, 3, 1) * 1.2, 0.045, -3.4 + hs(i, 4, 1) * 0.9], [0.09, 0.012, 0.018], { r: [11, 12, 13, 14] }, { res: 0.02, ghost: true, ax: B.frame(i * 1.3, 0, 0) });

      // embers rising from the fire and dust motes in the moon shaft
      for (let i = 0; i < 22; i++) { const ex = HX + (hs(i, 3, 5) - 0.5) * 1.5, ey = 0.9 + hs(i, 5, 7) * 2.6, ez = -3.5 + hs(i, 7, 3) * 0.5; S.ball([ex, ey, ez], [0.022, 0.028, 0.022], i % 3 ? EM_ORANGE : EM_CANDLE, { res: 0.02, ghost: true, tag: 'ember' }); }
      for (let i = 0; i < 10; i++) { const t2 = hs(i, 9, 3), dx = -4.8 + t2 * 2.0 + (hs(i, 11, 2) - 0.5) * 0.5, dy = 0.7 + hs(i, 13, 2) * 2.5, dz = WZ1 - t2 * 0.8 + (hs(i, 15, 2) - 0.5) * 0.6; S.ball([dx, dy, dz], [0.012, 0.012, 0.012], { r: [5], em: true }, { res: 0.02, ghost: true, tag: 'mote' }); }

      // ================================================================
      //  CAST SOLIDS (only when actors are requested): imported ink Mira & Bram + sculpted others
      // ================================================================
      const withCast = !!(opts.actors && (opts.actors === true || opts.actors.length)) && G && ALL_IDS;
      const wanted = new Set(Array.isArray(opts.actors) ? opts.actors.map(a => a && a.id) : ALL_IDS);
      let inkTags = null, inkActors = null;
      if (withCast) {
        inkTags = {}; inkActors = {};
        for (const id of ['mira', 'bram']) {
          const r = G.restFor(id);
          const tk = withCastSpacing(() => G.sculptInkMark ? G.sculptInkMark(S, B, id, r, {}) : null);
          if (tk) Object.assign(inkTags, tk);
          const actor = G.makeInkActor ? G.makeInkActor(K, id) : null;
          if (actor) inkActors[id] = actor; else withCastSpacing(() => G.sculptPerson(S, B, id, lookOf(id), r[0], r[1], r[2]));
        }
        for (const id of ALL_IDS) { if (id === 'mira' || id === 'bram' || !wanted.has(id)) continue; const r = G.restFor(id); withCastSpacing(() => G.sculptPerson(S, B, id, lookOf(id), r[0], r[1], r[2])); }
      }
      const tags = K.deform.tags(S);   // wrap S.emit BEFORE baking so every tagged part is recorded
      if (inkTags) Object.assign(tags, inkTags);
      S.bake();

      // Runtime staging state read by the animation loop. The v2 stage director writes here; no rebake is needed.
      // hearth/candles/moon = 0..1 light levels; chand holds the falling-chandelier animation state.
      const finishedAtlas = atlas ? atlas.finish() : null;
      const W = B.finish({
        cam: { target: [-0.05, 1.82, -1.85], dist: 6.9, yaw: -0.2, pitch: 0.09, sway: 0, fov: 56 * DEG },
        detail: HK, radius: 10.5, dither: 0.34,
        look: { pixel: true },
        ...(inkActors ? { meshes: Object.values(inkActors).flatMap(a => a.meshes || [a.mesh]) } : {}),
        ...(finishedAtlas ? { spriteSurfaces: finishedAtlas } : {}),
        atmosphere: [
          K.atmosphere.fog({ top: 6.8, bottom: 0.0, density: 0.008, color: '#0a1424', near: 8, far: 20 }),
          K.atmosphere.shaft({ from: [-5.2, 4.1, WZ1], to: [-2.4, 0.05, WZ1 - 0.9], radius: 0.7, density: 0.17, color: '#7fb2c8' })
        ],
        volumeQuality: { scale: 4, steps: 12 },
        emissiveFinishes: [
          { id: 'hearth', select: { object: 'hearth-fire' }, core: { color: '#ffe3a0', strength: 1.22 },
            spill: { color: '#ff8a3c', at: [HX, 1.35, -2.72], normal: [0, 0.12, 1], size: [2.0, 1.7], radius: 8.6, intensity: 11, shadowSteps: 7, sampleGrid: 2 },
            glow: { color: '#ff9442', radius: 6, strength: 0.7, depthBias: 0.03, small: { belowPixels: 96, radius: 2, strength: 0.5 } } },
          { id: 'chandelier', select: { object: 'chandelier-flame' }, core: { color: '#ffe6a8', strength: 1.16 },
            spill: { color: '#ffb050', at: [CX, CY - 0.05, CZ], normal: [0, -1, 0.15], shape: 'disk', size: [1.6, 1.6], radius: 6.0, intensity: 6.0, sampleGrid: 2, shadows: false },
            glow: { color: '#ffbe62', radius: 4, strength: 0.5, depthBias: 0.03, small: { belowPixels: 96, radius: 1, strength: 0.4 } } },
          { id: 'candles', select: { object: 'candle-flame' }, core: { color: '#fff0c0', strength: 1.16 },
            spill: { color: '#ffb347', offset: [0, 0.07, 0.17], shape: 'disk', size: [0.34, 0.34], radius: 2.6, intensity: 4.6, sampleGrid: 2, shadows: false },
            glow: { color: '#ffb347', radius: 3, strength: 0.55, depthBias: 0.03, small: { belowPixels: 96, radius: 1, strength: 0.4 } } },
          { id: 'lantern', select: { object: 'lantern-flame' }, core: { color: '#ffecb8', strength: 1.22 },
            spill: { color: '#ffaa55', at: [-5.15, 2.42, -3.9], normal: [0.4, -0.1, 1], size: [0.34, 0.38], radius: 3.8, intensity: 6.2, sampleGrid: 2, shadows: false },
            glow: { color: '#ffb25e', radius: 4, strength: 0.62, depthBias: 0.03, small: { belowPixels: 96, radius: 1, strength: 0.42 } } },
          { id: 'moon', select: { object: 'window-moon' }, core: { color: '#ffe9b0', strength: 1.06 },
            glow: { color: '#8fd0d8', radius: 4, strength: 0.42, depthBias: 0.035, small: { belowPixels: 96, radius: 1, strength: 0.32 } } },
          { id: 'spirit', select: { object: 'spirit-bottle' }, core: { color: '#c8fff0', strength: 1.1 }, glow: { color: '#4fe0c0', radius: 3, strength: 0.5, depthBias: 0.03 } }
        ]
      });

      // Runtime scene staging: the v2 Stage Director writes light levels / effects here every frame.
      // No splats, materials or shaders are rebuilt when the Director changes the scene.
      W.stageFx = {
        hearth: 1, candles: 1, chandelier: 1, lamps: 1, moon: 1,
        chand: { falling: false, fallen: false, t: 0, impact: false }
      };
      W.actorOverride = {};
      W.setActorOverride = (id, state) => { if (state) W.actorOverride[id] = state; else delete W.actorOverride[id]; };
      W.clearActorOverrides = () => { for (const id of Object.keys(W.actorOverride)) delete W.actorOverride[id]; };
      W.dropChandelier = () => { const c = W.stageFx.chand; c.falling = true; c.fallen = false; c.t = 0; c.impact = false; W.stageFx.chandelier = 0.15; };
      W.resetChandelier = () => { const c = W.stageFx.chand; c.falling = false; c.fallen = false; c.t = 0; c.impact = false; W.stageFx.chandelier = 1; };
      // Living simulation hooks: atlas + painted face regions (runtime burn repaint), scene config, extraPose part poses,
      // and the choreo delegate (set by the stage once the sim exists).
      W.atlas = finishedAtlas;
      W.paintedFaces = paintedFaces;
      W.livingScene = LS || null;
      W.palOriginal = Array.isArray(W.pal) ? W.pal.slice() : null;
      W.livingParts = {};
      if (LS && LS.extraParts) for (const n of Object.keys(LS.extraParts)) W.livingParts[n] = (tags[LS.extraParts[n].tag] || []).length;
      W.stageFx.parts = {};

      // ================================================================
      //  CAST CHOREOGRAPHY — Mira waits the tables; Bram minds the bar
      // ================================================================
      const objects = [
        { id: 'go_square', label: 'Front door', sub: 'Out to the village square', prompt: 'Go to the village square', x: -4.2, y: 1.5, z: ZB + 0.3 },
        { id: 'hearth', label: 'The great hearth', sub: 'Fire, cauldron and a black iron crane', prompt: 'Examine the hearth and what hangs over the fire', x: HX, y: 1.25, z: -3.55 },
        { id: 'crest', label: 'The Gilded Ram', sub: 'Gilded crest above the mantel', prompt: 'Study the Gilded Ram crest above the mantel', x: HX, y: 5.0, z: -3.75 },
        { id: 'bar', label: 'The bar', sub: 'Ledger, tankards, coins', prompt: 'Examine the bar counter and the ledger', x: BX, y: 1.4, z: -1.05 },
        { id: 'bottles', label: 'Back-bar', sub: 'Bottles, pewter and a faint green decanter', prompt: 'Look over the bottles and shelves behind the bar', x: 5.05, y: 2.35, z: -1.05 },
        { id: 'window', label: 'Gothic window', sub: 'Moonlight and rain', prompt: 'Look out of the gothic window at the moon and the rain', x: LX + 0.3, y: 3.05, z: WZ1 },
        { id: 'gallery', label: "Minstrel's gallery", sub: 'Dark doorway above', prompt: "Look up at the minstrel's gallery and the dark doorway", x: -4.2, y: 4.7, z: -4.2 },
        { id: 'tapestry', label: 'Woven tapestry', sub: 'The ram beneath the green tree', prompt: 'Examine the tapestry on the wall', x: 3.25, y: 4.8, z: ZB + 0.2 }
      ];
      if (withCast) {
        // Patrol nodes: [x, z, holdSeconds, faceYawDeg, actionWhileHolding].
        // Each node is both where the actor arrives and where it dwells: hold at this node playing the action
        // (crossfaded in/out by G.attachCast), then walk to the next node. holdSeconds 0 = a pure corner.
        // Add new actions in the `actions` option below and reference them by name here.
        const MIRA_PATH = [
          [2.70, -1.25, 3.4, 90, 'serve'],       // at the bar, collecting orders
          [1.45, 0.35, 4.0, 8, 'serve'],         // serving table B from the hearth side
          [0.30, -0.80, 0, 180],                 // back across the runner
          [-0.75, -2.20, 4.4, 180, 'idle'],      // warms herself by the fire
          [-1.05, -0.95, 0, 0],                  // round the end of table A
          [-0.95, -0.35, 3.6, -95, 'serve'],     // serving table A from the aisle
          [0.15, -0.70, 0, 0]                    // back to the bar
        ];
        const BRAM_PATH = [
          [4.42, -1.95, 7.0, -90, 'work'],       // behind the bar, wiping tankards
          [4.42, -0.65, 5.5, -90, 'idle'],       // watching the room from the far end
          [4.42, -1.30, 0, 0]
        ];
        const spot = {};
        const VISITORS = [[2.2, 0.55, -30], [-3.4, -0.2, 20], [0.55, 0.25, 5], [-1.6, 1.75, 20], [3.1, 2.0, -35], [-0.1, 1.2, 0], [-2.2, 2.2, 15], [0.7, -0.7, 0]];
        // Actions are plain functions of local action time: (t, ph, info, ctx) -> partial pose channels
        // ({ bob, lean, roll, armLx/Lz, armRx/Rz, legL/R, headX/Y/Z, mark }). Missing channels rest at G.REST_POSE.
        // To add one: `actions: { wave: { fn(t) { return { armRx: -140 }; }, blend: 0.3 } }` on G.attachCast,
        // then return mode 'wave' from `choreo` (or put 'wave' in a patrol node). Built-ins live in G.DEFAULT_ACTIONS.
        const choreo = (state, id, info, t) => {
          // Animation Lab / Director override: park an actor at a chosen mark and play an explicit action.
          const ov = W.actorOverride && W.actorOverride[id];
          if (ov) return { x: ov.x == null ? 0 : ov.x, z: ov.z == null ? 1.4 : ov.z, yaw: ov.yaw || 0, mode: ov.mode || 'idle', walking: !!ov.walking, speed: ov.speed || 0.62 };
          // Living simulation delegates all autonomous actors (routine, panic, escape, fight club, LLM steering).
          if (W.living && typeof W.living.choreo === 'function') { const c = W.living.choreo(state, id, info, t); if (c) return c; }
          if (id === 'mira') { const p = patrol(MIRA_PATH, t, 0.4, 0.6); return { x: p.x, z: p.z, yaw: p.yaw, speed: p.speed, mode: p.walking ? 'walk' : (p.mode || 'serve'), walking: p.walking }; }
          if (id === 'bram') { const p = patrol(BRAM_PATH, t, 1.6, 0.5); return { x: p.x, z: p.z, yaw: p.yaw, speed: p.speed, mode: p.walking ? 'walk' : (p.mode || 'idle'), walking: p.walking }; }
          let slot = spot[id];
          if (slot === undefined) { let n = 0; for (const k of state.order) { if (k === id) break; n++; } slot = spot[id] = n % VISITORS.length; }
          const v = VISITORS[slot];
          return { x: v[0], z: v[1], yaw: v[2], mode: 'idle' };
        };
        // Seated life + carrying gait for the living simulation (composed from the built-in actions).
        const baseAct = G.DEFAULT_ACTIONS;
        const sitUpper = (up, props, blend) => ({
          group: 'Seated', label: 'Seated · ' + up, blend: blend || 0.34, loop: true, props: props || null,
          fn: (t, ph, info, ctx) => {
            const sit = baseAct.sit.fn(t, ph, info, ctx), u = baseAct[up].fn(t, ph, info, ctx);
            return Object.assign({}, u, {
              bob: sit.bob + (u.bob || 0) * 0.3, lean: 2 + (u.lean || 0) * 0.45, roll: sit.roll, twist: (u.twist || 0) * 0.5,
              legL: sit.legL, legR: sit.legR, kneeL: sit.kneeL, kneeR: sit.kneeR, legLz: sit.legLz, legRz: sit.legRz, squash: 0
            });
          }
        });
        const sceneActions = {
          walk_tray: {
            group: 'Movement', label: 'Walk with tray', blend: 0.3, loop: true, gait: true, props: ['tray'],
            fn: (t, ph, info, ctx) => {
              const p = G.walkPose(ctx.walkPhase, ctx.spirit), s = Math.sin(ctx.walkPhase), c2 = Math.cos(ctx.walkPhase * 2);
              return Object.assign({}, p, {
                lean: (p.lean || 0) - 1, twist: 1.5 * s,
                armLx: -28.9 + 1.2 * s, armLy: -35.2, armLz: 1.6, elbowL: -20.6 + 1.2 * c2, elbowLy: -14.8, elbowLz: 52, wristLx: 27.8, wristLy: -68.2, wristLz: 36.1,
                armRx: -24.5 - 1.2 * s, armRy: -30.5, armRz: -14.2, elbowR: -88.1 - 1.2 * c2, elbowRy: 19.1, elbowRz: 0.7, wristRx: 42.1, wristRy: 63.7, wristRz: -49.3
              });
            }
          },
          sit_talk: sitUpper('talk', null, 0.34), sit_listen: sitUpper('listen', null, 0.34), sit_laugh: sitUpper('laugh', null, 0.32),
          sit_drink: sitUpper('drink', ['mug'], 0.36), sit_toast: sitUpper('toast', ['goblet'], 0.34), sit_clap: sitUpper('clap', null, 0.3), sit_think: sitUpper('think', null, 0.38)
        };
        G.attachCast(W, K, tags, {
          playerSpot: [0.4, 3.0], choreo, objects, rigs: G.INK_RIGS, inkActors, actions: sceneActions,
          extraParts: (() => {
            const ep = {
              flame: { tag: 'flame', pivot: [HX, 0.42, -3.62] },
              chand: { tag: 'chand', pivot: [CX, CY, CZ] },
              chandchain: { tag: 'chandchain', pivot: [CX, 6.25, CZ] }
            };
            if (LS && LS.extraParts) for (const name of Object.keys(LS.extraParts)) { const d = LS.extraParts[name]; ep[name] = { tag: d.tag, pivot: d.pivot.slice() }; }
            return ep;
          })(),
          extraPose(p, t, dt) {
            const fx = W.stageFx || {};
            const step = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0.016;
            // Living sim scene parts: burnable / movable furniture & runner segments (layout offsets, collapse, hide).
            const parts = fx.parts;
            if (parts) for (const name in parts) {
              const q = parts[name]; if (!q) continue;
              const po = {};
              if (q.show === 0) po.show = 0;
              else {
                if (q.pos) po.pos = q.pos;
                if (q.rot) po.rot = q.rot;
                if (q.scale) po.scale = q.scale;
              }
              p.pose['scene.' + name] = po;
            }
            const hearth = fx.hearth == null ? 1 : fx.hearth;
            const flick = 0.82 + 0.18 * Math.sin(t * 10.5) + 0.12 * Math.sin(t * 16.7 + 1);
            const h = Math.max(0.12, hearth);
            p.pose['scene.flame'] = {
              stretch: (1 + 0.07 * Math.sin(t * 10.5) + 0.05 * Math.sin(t * 16.7 + 1)) * (0.35 + 0.65 * h),
              scale: [(1 + 0.05 * Math.sin(t * 12.3 + 0.5)) * (0.45 + 0.55 * h), (0.5 + 0.5 * h) * flick, (1 + 0.05 * Math.sin(t * 9.1)) * (0.45 + 0.55 * h)],
              rot: [0, 0, 2.4 * Math.sin(t * 8.3)]
            };
            const c = fx.chand || {};
            const chainSway = [(c.falling || c.fallen ? 1.2 : 0.5) * Math.sin(t * 0.55 + 0.7), 0.2 * Math.sin(t * 0.4), (c.falling || c.fallen ? 2.2 : 0.7) * Math.sin(t * 0.7 + 0.4)];
            p.pose['scene.chandchain'] = { rot: chainSway };
            if (c.falling || c.fallen) {
              if (c.falling) c.t = (c.t || 0) + step;
              const tt = c.t || 0;
              const fall = Math.min(1, tt / 0.92);
              const drop = 3.02 * fall * fall;
              const bounce = tt > 0.92 ? Math.exp(-(tt - 0.92) * 7.5) * Math.sin((tt - 0.92) * 24) * 0.14 : 0;
              const settled = tt > 0.92;
              if (c.falling && tt >= 0.92) { c.falling = false; c.fallen = true; c.impact = true; }
              p.pose['scene.chand'] = {
                pos: [0.34 * fall, -drop + bounce, 0.22 * fall],
                rot: [18 * fall + 4 * Math.sin(tt * 9) * (settled ? 0.3 : 1), 10 * fall, -25 * fall]
              };
            } else {
              p.pose['scene.chand'] = { rot: [0.7 * Math.sin(t * 0.55 + 0.7), 0.25 * Math.sin(t * 0.4), 1.0 * Math.sin(t * 0.7)] };
            }
          }
        }, opts);
      } else {
        W.getHotspots = () => objects.map(o => ({ kind: 'object', ...o }));
        W.playerSpot = [0.4, 3.0];
      }
      return W;
    }
    // Isolated character/prop viewer: black backdrop, only Mira & Bram ink meshes + held props + rage marks.
    // Used by the Animation Lab "Isolated" toggle and for close-up visual checks of poses and props.
    function sceneStudio(seed = 11, opts = {}) {
      const PAL = padPalette(ENV);
      const B = makeBuilder(seed || 11, PAL), S = K.sculpt(makeSculpt(B));
      S.pixel = true; S.pixelSize(47);
      S.sun = V.norm([-0.35, 0.85, 0.42]); S.sunK = 0.12; S.amb = 0.22; S.sky = 0.12; S.aoK = 0.2;
      // One far-away ghost splat keeps the splat buffer valid; the studio backdrop itself is pure black.
      S.ball([0, -40, 0], [0.02, 0.02, 0.02], { r: [0] }, { res: 0.02, ghost: true });
      const inkTags = {}, inkActors = {};
      for (const id of ['mira', 'bram']) {
        const r = G.restFor(id);
        const tk = G.sculptInkMark ? G.sculptInkMark(S, B, id, r, {}) : null;
        if (tk) Object.assign(inkTags, tk);
        const actor = G.makeInkActor ? G.makeInkActor(K, id) : null;
        if (actor) inkActors[id] = actor;
      }
      const tags = K.deform.tags(S); Object.assign(tags, inkTags);
      S.bake();
      const meshes = Object.values(inkActors).flatMap(a => a.meshes || [a.mesh]);
      const W = B.finish({
        cam: { target: [0, 1.05, 1.25], dist: 5.2, yaw: 0.04, pitch: 0.07, sway: 0, fov: 56 * DEG },
        detail: 47, radius: 10.5, dither: 0.2, look: { pixel: true }, meshes, atmosphere: []
      });
      W.stageFx = { hearth: 1, candles: 1, chandelier: 1, lamps: 1, moon: 1, chand: { falling: false, fallen: false, t: 0, impact: false } };
      W.actorOverride = {};
      W.setActorOverride = (id, state) => { if (state) W.actorOverride[id] = state; else delete W.actorOverride[id]; };
      W.clearActorOverrides = () => { for (const k of Object.keys(W.actorOverride)) delete W.actorOverride[k]; };
      W.dropChandelier = () => {}; W.resetChandelier = () => {};
      const SPOTS = { mira: { x: -0.86, z: 1.25, yaw: 7 }, bram: { x: 0.86, z: 1.25, yaw: -7 } };
      const choreo = (state, id, info, t, idx) => {
        const o = W.actorOverride && W.actorOverride[id], s = SPOTS[id] || { x: 0, z: 1.25, yaw: 0 };
        const mode = o ? (o.mode || 'idle') : 'idle';
        return { x: s.x, z: s.z, yaw: s.yaw, mode, walking: mode === 'walk' };
      };
      G.attachCast(W, K, tags, { rigs: G.INK_RIGS, inkActors, choreo, objects: [], playerSpot: [0, 0.2] }, opts);
      W.studio = true;
      return W;
    }
    return { id: 'tavern', name: 'The Gilded Ram', blurb: 'Ale, rumours and old debts.', seed: 11, interior: true, build: sceneTavern, studio: sceneStudio };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = makeTavernScene;
  else root.EGMakeTavern = makeTavernScene;
})(typeof globalThis !== 'undefined' ? globalThis : this);
