// Elderglen 3D cast. Procedural villagers are sculpted as splats and driven as Ink Studio puppets; the imported leads
// (Mira and Bram, see tools/{prep_cast_mesh.py,simplify_cast.mjs,build_ink_cast.py}) are native Ink Studio scene meshes
// (QEM-reduced UV mesh + indexed pigment atlas) skinned from the same pose channels.
// Palette layout shared with every scene: indices 0..33 = environment, 34..63 = this cast palette (64 total, the WebGL limit).
(function (root) {
  const CAST_PAL = [
    0xe6b092, 0xc98a66, 0x94614a, 0xf3d1ba, 0x75503b, // 0-4 skin: fair, tan, deep, pale highlight, shadow
    0x16110f, 0x38281d, 0xa44c28, 0xcdc9c1, 0x82735e, // 5-9 hair: black, dark brown, auburn, silver-white, warm grey
    0x65222a, 0x973c34, 0x294d41, 0x4f7a62, 0x1c2a3a, 0x44265e, // 10-15 crimson, red, deep green, green, navy, purple
    0x66503c, 0xcdb995, 0x9aa3a8, 0x44505a, 0xc9973f, // 16-20 leather brown, linen, steel, steel dark, gold
    0xe08a3a, 0x0d0a09, 0x3b6ea5, 0x4f9a66, 0x6fe0d0, // 21-25 ember, ink dark, eye blue, eye green, cyan glow
    0xa274ff, 0xff3b3b, 0xeee5d2, 0x8c6f52       // 26-29 violet glow, rage red, bone white, ochre
  ];
  const CB = 34;
  const C = { S0: 0, S1: 1, S2: 2, S3: 3, SSH: 4, HBLK: 5, HBRN: 6, HAUB: 7, HSILV: 8, HGREY: 9, CRIM: 10, RED: 11, EMER: 12, GREEN: 13, NAVY: 14, PURP: 15, LEATH: 16, LINEN: 17, STEEL: 18, STEELD: 19, GOLD: 20, EMBER: 21, DARK: 22, EBLUE: 23, EGREEN: 24, CYAN: 25, VIOLET: 26, RAGE: 27, WHITE: 28, OCHRE: 29 };
  // each colour maps to [shadow, lit] entries of the cast palette
  const PAIR = {
    [C.S0]: [C.SSH, C.S0], [C.S1]: [C.SSH, C.S1], [C.S2]: [C.SSH, C.S2], [C.S3]: [C.SSH, C.S3],
    [C.HBLK]: [C.DARK, C.HBLK], [C.HBRN]: [C.DARK, C.HBRN], [C.HAUB]: [C.HBRN, C.HAUB], [C.HSILV]: [C.HGREY, C.HSILV], [C.HGREY]: [C.HGREY, C.HGREY],
    [C.CRIM]: [C.CRIM, C.CRIM], [C.RED]: [C.CRIM, C.RED], [C.EMER]: [C.EMER, C.EMER], [C.GREEN]: [C.EMER, C.GREEN],
    [C.NAVY]: [C.DARK, C.NAVY], [C.PURP]: [C.NAVY, C.PURP], [C.LEATH]: [C.DARK, C.LEATH], [C.LINEN]: [C.LINEN, C.LINEN],
    [C.STEEL]: [C.STEELD, C.STEEL], [C.STEELD]: [C.DARK, C.STEELD], [C.GOLD]: [C.OCHRE, C.GOLD], [C.OCHRE]: [C.LEATH, C.OCHRE],
    [C.EMBER]: [C.EMBER, C.EMBER], [C.DARK]: [C.DARK, C.DARK], [C.EBLUE]: [C.DARK, C.EBLUE], [C.EGREEN]: [C.DARK, C.EGREEN],
    [C.CYAN]: [C.EMER, C.CYAN], [C.VIOLET]: [C.PURP, C.VIOLET], [C.RAGE]: [C.RAGE, C.RAGE], [C.WHITE]: [C.LINEN, C.WHITE], [C.TEAL]: [C.EMER, C.CYAN], [C.HRED]: [C.HBRN, C.HAUB]
  };
  const M = (a, b) => ({ r: [CB + a, CB + (b === undefined ? a : b)] });
  const CM = main => { const p = PAIR[main] || [main, main]; return M(p[0], p[1]); };
  const E = a => ({ r: [CB + a], em: true });
  const skinMat = skin => CM(skin);

  function padPalette(env) {
    const p = env.slice(0, CB);
    while (p.length < CB) p.push(env[env.length - 1]);
    return p.concat(CAST_PAL);
  }

  const LOOKS = {
    // ---- core six (tall, cloaked, severe) ----
    lord_harmon: { skin: C.S0, hair: C.HBLK, hairStyle: 'short', cloth: C.NAVY, cloth2: C.CRIM, legs: C.NAVY, cape: C.CRIM, collar: C.CRIM, chain: true, stern: true, belt: C.GOLD, height: 1.08, build: 1.04, coat: 0.62 },
    lady_harmon: { skin: C.S0, hair: C.HBLK, hairStyle: 'updo', cloth: C.PURP, cloth2: C.NAVY, skirt: 1.02, skirtCloth: C.PURP, lips: true, eyes: C.EBLUE, build: 0.84, height: 1.0, belt: C.GOLD, coat: 0.8, shawl: C.NAVY },
    elyra: { skin: C.S3, hair: C.HSILV, hairStyle: 'flow', cloth: C.PURP, cloth2: C.EMER, skirt: 0.95, skirtCloth: C.EMER, cape: C.EMER, ears: true, eyes: C.EBLUE, build: 0.86, height: 1.04, belt: C.GOLD, hoodDown: true },
    igan: { skin: C.S1, hair: C.HBRN, hairStyle: 'messy', cloth: C.LEATH, cloth2: C.OCHRE, legs: C.HBRN, belt: C.DARK, stubble: true, height: 1.0, build: 0.96, apron: C.OCHRE },
    bram: { skin: C.S1, hair: C.HGREY, hairStyle: 'bald', cloth: C.OCHRE, cloth2: C.LEATH, apron: C.LINEN, belt: C.LEATH, moustache: true, build: 1.14, height: 0.99, stubble: true },
    mira: { skin: C.S0, hair: C.HAUB, hairStyle: 'long', cloth: C.LINEN, cloth2: C.EMER, skirt: 0.72, skirtCloth: C.EMER, apron: C.LINEN, belt: C.LEATH, lips: true, eyes: C.EGREEN, build: 0.88, height: 0.98, legs: C.LINEN },
    // ---- archetype pool (18) ----
    guard_adder: { skin: C.S0, hair: C.HBRN, hairStyle: 'helmet', cloth: C.CRIM, cloth2: C.STEELD, legs: C.STEELD, belt: C.STEELD, height: 0.98, build: 0.9, eyes: C.EBLUE, cloak: C.CRIM },
    guard_viper: { skin: C.S1, hair: C.HBLK, hairStyle: 'helmet', cloth: C.CRIM, cloth2: C.STEELD, legs: C.STEELD, belt: C.STEELD, height: 1.04, build: 1.0, stern: true, cloak: C.STEELD },
    guard_cobra: { skin: C.S1, hair: C.HBLK, hairStyle: 'helmet', cloth: C.CRIM, cloth2: C.GOLD, legs: C.STEELD, belt: C.GOLD, cape: C.CRIM, height: 1.07, build: 1.08, stern: true, stubble: true },
    guard_mamba: { skin: C.S2, hair: C.HBLK, hairStyle: 'helmet', cloth: C.NAVY, cloth2: C.CRIM, legs: C.STEELD, belt: C.STEELD, cape: C.NAVY, collar: C.CRIM, height: 1.1, build: 1.02, stern: true },
    spy_red: { skin: C.S0, hair: C.HAUB, hairStyle: 'hood', cloth: C.CRIM, cloth2: C.LEATH, skirt: 0.72, skirtCloth: C.CRIM, lips: true, eyes: C.EGREEN, build: 0.84, height: 0.97, cloak: C.LEATH },
    spy_black: { skin: C.S0, hair: C.HBLK, hairStyle: 'hood', cloth: C.NAVY, cloth2: C.DARK, skirt: 0.82, skirtCloth: C.NAVY, lips: true, eyes: C.EBLUE, build: 0.86, height: 0.99, belt: C.STEELD },
    spy_ghost: { skin: C.S3, hair: C.HSILV, hairStyle: 'hood', cloth: C.EMER, cloth2: C.STEELD, skirt: 0.9, skirtCloth: C.EMER, eyes: C.EBLUE, build: 0.82, height: 1.0 },
    hand_haystack: { skin: C.S1, hair: C.HBRN, hairStyle: 'straw', cloth: C.OCHRE, cloth2: C.LEATH, apron: C.LINEN, legs: C.LEATH, belt: C.LEATH, height: 0.95, build: 0.92 },
    hand_stablehand: { skin: C.S2, hair: C.HBLK, hairStyle: 'short', cloth: C.LEATH, cloth2: C.OCHRE, legs: C.LEATH, belt: C.DARK, height: 1.06, build: 1.16, stubble: true },
    hand_foreman: { skin: C.S1, hair: C.HBRN, hairStyle: 'short', cloth: C.LEATH, cloth2: C.OCHRE, legs: C.HBRN, belt: C.GOLD, height: 1.04, build: 1.0, stern: true, stubble: true, widehat: C.LEATH },
    local_heckler: { skin: C.S0, hair: C.HBRN, hairStyle: 'messy', cloth: C.EMER, cloth2: C.OCHRE, legs: C.LEATH, belt: C.LEATH, height: 1.0, build: 1.02 },
    local_comedian: { skin: C.S1, hair: C.HBLK, hairStyle: 'cap', cloth: C.PURP, cloth2: C.GOLD, legs: C.NAVY, belt: C.GOLD, height: 1.02, build: 0.92, cloak: C.PURP, coat: 0.45 },
    rebel_rogue: { skin: C.S0, hair: C.HBRN, hairStyle: 'hood', cloth: C.GREEN, cloth2: C.LEATH, legs: C.LEATH, belt: C.LEATH, height: 0.95, build: 0.88, cloak: C.LEATH },
    rebel_guerilla: { skin: C.S1, hair: C.HBLK, hairStyle: 'hood', cloth: C.EMER, cloth2: C.LEATH, legs: C.LEATH, belt: C.LEATH, stubble: true, height: 1.01, build: 0.98, cloak: C.LEATH },
    rebel_boss: { skin: C.S2, hair: C.HGREY, hairStyle: 'short', cloth: C.EMER, cloth2: C.LEATH, cape: C.LEATH, legs: C.LEATH, belt: C.GOLD, beard: true, stern: true, height: 1.08, build: 1.06, coat: 0.55 },
    spirit_influence: { spirit: C.CYAN, spirit2: C.WHITE, height: 0.95, build: 0.9 },
    spirit_madness: { spirit: C.VIOLET, spirit2: C.CYAN, height: 1.0, build: 0.95 },
    spirit_serpent: { spirit: C.GREEN, spirit2: C.CYAN, height: 1.15, build: 1.05, crown: true }
  };
  const CORE_IDS = ['lord_harmon', 'lady_harmon', 'elyra', 'igan', 'bram', 'mira'];
  const EXTRA_IDS = ['guard_adder', 'guard_viper', 'guard_cobra', 'guard_mamba', 'spy_red', 'spy_black', 'spy_ghost', 'hand_haystack', 'hand_stablehand', 'hand_foreman', 'local_heckler', 'local_comedian', 'rebel_rogue', 'rebel_guerilla', 'rebel_boss', 'spirit_influence', 'spirit_madness', 'spirit_serpent'];
  const ALL_IDS = CORE_IDS.concat(EXTRA_IDS);
  const lookOf = id => LOOKS[id] || LOOKS.mira;

  function offsetSculpt(S, ox, oy, oz) {
    const off = p => [ox + p[0], oy + p[1], oz + p[2]];
    return {
      ball: (p, r, m, o) => S.ball(off(p), r, m, o),
      box: (p, h, m, o) => S.box(off(p), h, m, o),
      lathe: (c, h, rf, m, o) => S.lathe(off(c), h, rf, m, o),
      tube: (pts, r0, r1, m, o) => S.tube(pts.map(off), r0, r1, m, o),
      torus: (c, R, r, m, o) => S.torus(off(c), R, r, m, o)
    };
  }

  // Realistic dark-fantasy proportions: ~7.5 heads tall, narrow waist, long limbs, cloak/coat/hat options.
  function sculptPerson(S0, B, id, L, ox, oy, oz) {
    const tag = n => id + '.' + n, res = L.res || 0.08;
    if (L.spirit !== undefined) { sculptSpirit(S0, B, id, L, tag, res, ox, oy, oz); return; }
    const S = offsetSculpt(S0, ox || 0, oy || 0, oz || 0);
    const h = L.height || 1, w = L.build || 1;
    const skin = skinMat(L.skin), cloth = CM(L.cloth), cloth2 = CM(L.cloth2 === undefined ? L.cloth : L.cloth2);
    const dark = M(C.DARK, C.LEATH), hair = CM(L.hair || C.HBRN), legMat = CM(L.legs === undefined ? C.LEATH : L.legs);
    const o = (n, extra) => ({ tag: tag(n), res, ...(extra || {}) });
    const hipY = 1.0 * h, shY = 1.56 * h, headY = 1.83 * h, hr = 0.15;
    // ---- torso (root) ----
    S.lathe([0, hipY - 0.06, 0], (shY - hipY) + 0.14, t => (0.155 + 0.06 * Math.sin(Math.PI * (0.12 + t * 0.72))) * w, cloth, o('root'));
    for (const s of [-1, 1]) S.ball([s * 0.225 * w, shY - 0.03, 0], [0.085 * w, 0.075, 0.09], cloth, o('root'));
    S.tube([[0, shY + 0.04, 0], [0, shY + 0.17, 0.01]], 0.058, 0.052, skin, o('root', { res: res * 0.85 }));
    S.tube([[0, hipY - 0.24, 0], [0, hipY - 0.02, 0]], 0.17 * w, 0.185 * w, legMat, o('root', { res: res * 0.9 })); // pelvis
    if (L.coat) { const len = L.coat; S.lathe([0, hipY + 0.03 - len, 0], len, t => (0.255 - 0.07 * t) * w, cloth, o('root')); } // long coat tails
    if (L.skirt) { const len = L.skirt, rb = 0.28 * w, rt = 0.19 * w; S.lathe([0, hipY + 0.04 - len, 0], len + 0.04, t => rb + (rt - rb) * Math.pow(t, 0.85), L.skirtCloth === undefined ? cloth2 : CM(L.skirtCloth), o('root')); }
    if (L.belt) { S.torus([0, hipY + 0.07, 0], 0.18 * w, 0.034, CM(L.belt), { tag: tag('root'), res: res * 0.92 }); S.box([0, hipY + 0.07, 0.175 * w], [0.045, 0.045, 0.02], CM(C.GOLD), o('root')); }
    if (L.apron) S.box([0, hipY + 0.02, 0.15 * w], [0.135 * w, (shY - hipY) * 0.52, 0.045], CM(L.apron), o('root'));
    if (L.cape || L.cloak) { const cm2 = CM(L.cape || L.cloak); S.ball([0, shY - 0.34 * h, -0.14 * w], [0.33 * w, 0.5 * h, 0.13], cm2, o('root')); S.ball([0, shY - 0.84 * h, -0.16 * w], [0.3 * w, 0.45 * h, 0.12], cm2, o('root')); }
    if (L.shawl) { S.ball([0, shY - 0.08, -0.02], [0.29 * w, 0.13, 0.19], CM(L.shawl), o('root')); S.ball([0, shY - 0.36, 0.02], [0.25 * w, 0.26, 0.16], CM(L.shawl), o('root')); }
    if (L.collar) { S.torus([0, shY + 0.05, 0], 0.135, 0.05, CM(L.collar), { tag: tag('root'), res: res * 0.92 }); S.box([0, shY + 0.13, -0.11], [0.19, 0.13, 0.04], CM(L.collar), o('root')); }
    if (L.chain) { S.tube([[-0.11, shY - 0.04, 0.13], [0, shY - 0.22, 0.17], [0.11, shY - 0.04, 0.13]], 0.02, 0.02, CM(C.GOLD), o('root', { res: res * 0.8 })); S.ball([0, shY - 0.26, 0.175], [0.045, 0.05, 0.03], CM(C.GOLD), o('root')); }
    // ---- arms (upper arm armL/R, forearm foreL/R, hand handL/R so wrists can rotate) ----
    for (const s of [-1, 1]) {
      const n = s < 0 ? 'armL' : 'armR', fn = s < 0 ? 'foreL' : 'foreR', hn = s < 0 ? 'handL' : 'handR';
      const sh = [s * 0.255 * w, shY - 0.03, 0], el = [s * 0.3 * w, shY - 0.24 * h, 0.015];
      const wr = [s * 0.305 * w, hipY + 0.16 * h, 0.062], hd = [s * 0.31 * w, hipY + 0.04 * h, 0.075];
      S.tube([sh, el], 0.082, 0.062, cloth, o(n, { res: res * 0.85 }));
      S.tube([el, wr], 0.062, 0.056, cloth, o(fn, { res: res * 0.85 }));
      S.ball(hd, [0.05, 0.062, 0.046], skin, o(hn, { res: res * 0.8 }));
      S.tube([wr, hd], 0.05, 0.048, skin, o(hn, { res: res * 0.85 }));
    }
    // ---- legs (two segments: thigh tagged legL/R, shin+foot tagged shinL/R) ----
    for (const s of [-1, 1]) {
      const n = s < 0 ? 'legL' : 'legR', sn = s < 0 ? 'shinL' : 'shinR';
      S.box([s * 0.092 * w, hipY * 0.74, 0], [0.078 * w, hipY * 0.22, 0.085], legMat, o(n, { res: res * 0.86 }));
      S.box([s * 0.098 * w, hipY * 0.3, 0], [0.064 * w, hipY * 0.22, 0.072], legMat, o(sn, { res: res * 0.86 }));
      S.box([s * 0.1 * w, 0.06, 0.04], [0.072 * w, 0.06, 0.135], dark, o(sn, { res: res * 0.82 }));
    }
    // ---- head ----
    const hy = headY, hd = tag('head'), k = hr / 0.2;
    S.ball([0, hy, 0.015], [hr, hr * 1.15, hr * 1.04], skin, o('head', { res: res * 0.74 }));
    S.ball([0, hy - 0.2 * k, 0.02], [hr * 0.72, 0.05, hr * 0.7], skin, o('head', { res: res * 0.8 })); // jaw
    S.ball([0, hy - 0.025 * k, 0.012 + hr * 0.98], [0.026 * k, 0.038 * k, 0.035 * k], skin, o('head', { res: res * 0.7 })); // nose
    for (const s of [-1, 1]) {
      S.ball([s * 0.4 * hr, hy + 0.16 * hr, hr * 0.88], [0.042 * k, 0.026 * k, 0.02], M(C.DARK, C.WHITE), o('head', { res: res * 0.66 }));
      S.ball([s * 0.4 * hr, hy + 0.16 * hr, hr * 0.95], [0.02 * k, 0.022 * k, 0.016], CM(L.eyes === undefined ? C.DARK : L.eyes), o('head', { res: res * 0.64 }));
      if (L.brow !== false) S.box([s * 0.4 * hr, hy + 0.44 * hr + (L.stern ? -0.02 * k : 0), hr * 0.9], [0.05 * k, 0.014 * k + (L.stern ? 0.02 * k : 0), 0.02], hair, { tag: hd, res: res * 0.66, ax: B.frame(0, 0, s * (L.stern ? -0.3 : 0.08)) });
    }
    S.box([0, hy - 0.4 * hr, hr * 0.9], [L.lips ? 0.052 * k : 0.045 * k, 0.013 * k + (L.lips ? 0.012 * k : 0), 0.02], L.lips ? CM(C.RED) : M(C.DARK, C.DARK), { tag: hd, res: res * 0.66 });
    const hs = L.hairStyle || 'short', bare = hs === 'hood' || hs === 'helmet' || hs === 'straw' || hs === 'cap' || hs === 'widehat';
    if (hs !== 'bald' && !bare) {
      S.ball([0, hy + 0.5 * hr, -0.02], [hr + 0.025, hr * 0.72, hr + 0.02], hair, o('head'));
      S.ball([0, hy - 0.02, -0.07], [hr + 0.005, hr * 0.95, hr * 0.68], hair, o('head'));
    }
    if (hs === 'long' || hs === 'flow') {
      for (const s of [-1, 1]) S.tube([[s * 0.8 * hr, hy + 0.05, -0.06], [s * 0.86 * hr, hy - 0.35 * h, -0.09], [s * 0.8 * hr, hy - 0.62 * h, -0.1]], 0.085 * k, 0.06 * k, hair, o('head', { res: res * 0.9 }));
      S.ball([0, hy - 0.42 * h, -0.12], [hr * 1.05, 0.3 * h, 0.09], hair, o('head', { res: res * 0.9 }));
    }
    if (hs === 'updo') { S.ball([0, hy + 0.26, -0.06], [0.095, 0.1, 0.095], hair, o('head')); S.ball([0, hy + 0.11, 0.07], [0.13, 0.075, 0.085], hair, o('head')); }
    if (hs === 'messy') { S.ball([0.06, hy + 0.22, 0], [0.08, 0.07, 0.085], hair, o('head')); S.ball([-0.08, hy + 0.2, 0.03], [0.075, 0.06, 0.08], hair, o('head')); }
    if (hs === 'bald') { for (const s of [-1, 1]) S.ball([s * 1.02 * hr, hy - 0.02, -0.03], [0.05, 0.09, 0.1], hair, o('head')); }
    if (hs === 'hood') { const hm = CM(L.cloak || L.cloth); S.ball([0, hy + 0.06, -0.055], [hr + 0.065, hr * 1.32, hr + 0.06], hm, o('head')); S.ball([0, hy + 0.17, 0.1], [hr * 1.0, 0.085, 0.085], hm, o('head')); S.ball([0, hy - 0.2, -0.11], [hr + 0.02, 0.12, hr * 0.6], hm, o('root')); }
    if (hs === 'helmet') { const st = CM(C.STEEL); S.ball([0, hy + 0.1, -0.01], [hr + 0.035, hr * 0.92, hr + 0.04], st, o('head')); S.box([0, hy + 0.03, 0.02 + hr * 0.96], [0.024, hr * 0.72, 0.026], st, o('head')); S.box([0, hy + 0.2, 0.0], [0.02, 0.05, hr * 1.1], CM(C.CRIM), o('head')); }
    if (hs === 'straw') { const ha = CM(C.OCHRE); S.lathe([0, hy + 0.13, 0], 0.05, [0.3, 0.16], ha, { tag: hd, res: res * 0.95 }); S.lathe([0, hy + 0.18, 0], 0.13, t => 0.155 * (1 - t * 0.8), ha, { tag: hd, res: res * 0.95 }); }
    if (hs === 'cap') { S.ball([0, hy + 0.16, -0.01], [hr + 0.03, 0.07, hr + 0.035], CM(L.cloth2), o('head')); S.box([0, hy + 0.1, hr + 0.09], [hr * 0.9, 0.02, 0.08], CM(L.cloth2), o('head')); }
    if (hs === 'widehat' || L.widehat) { const hm = CM(L.widehat || C.LEATH); S.lathe([0, hy + 0.15, 0], 0.045, [0.34, 0.2], hm, { tag: hd, res: res * 0.95 }); S.lathe([0, hy + 0.16, 0], 0.17, t => 0.175 * (1 - t * 0.55), hm, { tag: hd, res: res * 0.95 }); }
    if (L.stubble) S.ball([0, hy - 0.26 * k, 0.045], [hr * 0.78, 0.075, hr * 0.7], CM(C.HBRN), o('head'));
    if (L.moustache) S.box([0, hy - 0.25 * k, hr * 0.9], [0.085 * k, 0.03 * k, 0.03], hair, o('head'));
    if (L.beard) { S.ball([0, hy - 0.48 * hr, 0.06], [hr * 0.82, 0.15, hr * 0.72], hair, o('head', { res: res * 0.9 })); S.box([0, hy - 0.28 * hr, hr * 0.82], [0.085 * k, 0.035 * k, 0.03], hair, o('head')); }
    if (L.ears) for (const s of [-1, 1]) S.box([s * (hr + 0.04), hy + 0.04, 0], [0.062, 0.02, 0.028], skin, { tag: hd, res: res * 0.72, ax: B.frame(0, 0, s * 0.55) });
    // rage mark: a floating red "!" (tapered wedge + dot) that only shows when provoked
    const mk = tag('mark'), my = 2.32 * h;
    S.box([0, my + 0.27, 0], [0.075, 0.06, 0.05], E(C.RAGE), { tag: mk, res: 0.06, ghost: true });
    S.box([0, my + 0.14, 0], [0.055, 0.075, 0.05], E(C.RAGE), { tag: mk, res: 0.06, ghost: true });
    S.box([0, my + 0.01, 0], [0.035, 0.08, 0.05], E(C.RAGE), { tag: mk, res: 0.06, ghost: true });
    S.ball([0, my - 0.22, 0], [0.078, 0.078, 0.06], E(C.RAGE), { tag: mk, res: 0.055, ghost: true });
  }

  function sculptSpirit(S0, B, id, L, tag, res, ox, oy, oz) {
    const S = offsetSculpt(S0, ox || 0, oy || 0, oz || 0);
    const h = L.height || 1, w = L.build || 1, root = tag('root'), body = E(L.spirit), accent = E(L.spirit2);
    const o = (n, extra) => ({ tag: tag(n), res, ...(extra || {}) });
    S.lathe([0, 0.22 * h, 0], 1.15 * h, t => (0.3 - 0.2 * t + 0.05 * Math.sin(t * 7)) * w, body, o('root', { res: res * 1.05 }));
    S.ball([0, 1.02 * h, 0], [0.26 * w, 0.34, 0.22 * w], body, o('root', { res: res * 1.05 }));
    for (const s of [-1, 1]) S.ball([s * 0.3 * w, 1.08 * h, 0.02], [0.085, 0.26, 0.085], body, o(s < 0 ? 'armL' : 'armR', { res: res * 1.05 }));
    S.ball([0, 1.52 * h, 0.01], [0.21 * w, 0.27, 0.21 * w], body, o('head', { res: res * 0.95 }));
    S.ball([0, 1.57 * h, -0.06], [0.25 * w, 0.28, 0.23], body, o('head', { res: res }));
    for (const s of [-1, 1]) S.ball([s * 0.075 * w, 1.53 * h, 0.17], [0.04, 0.05, 0.03], accent, o('head', { res: res * 0.8 }));
    if (L.crown) for (let i = -1; i <= 1; i++) S.box([i * 0.11, 1.88 * h, 0], [0.03, 0.12, 0.03], accent, o('head', { res: res * 0.8 }));
    const mk = tag('mark'), my = 2.32 * h, mcol = { r: [CB + C.RAGE], em: true, ghost: true };
    S.box([0, my + 0.27, 0], [0.075, 0.06, 0.05], mcol, { tag: mk, res: 0.06 });
    S.box([0, my + 0.14, 0], [0.055, 0.075, 0.05], mcol, { tag: mk, res: 0.06 });
    S.box([0, my + 0.01, 0], [0.035, 0.08, 0.05], mcol, { tag: mk, res: 0.06 });
    S.ball([0, my - 0.22, 0], [0.078, 0.078, 0.06], mcol, { tag: mk, res: 0.055 });
  }

  // Imported ink characters (see tools/prep_cast_mesh.py, simplify_cast.mjs, build_ink_cast.py):
  // native Ink Studio indexed scene meshes (QEM-reduced UV mesh + indexed pigment atlas from the Tripo GLB),
  // skinned here with rigid puppet-part weights driven by the same pose channels as the splat cast.
  const INK_IDS = ['mira', 'bram'];
  const INK_RIGS = {
    mira: {
      armDrop: 34, pivots: {
        torso: [0, 1.05, 0], head: [0, 1.62, 0], armL: [-0.275, 1.50, 0.02], elbowL: [-0.527, 1.245, 0.0], wristL: [-0.630, 1.146, 0.012], gripL: [-0.752, 1.032, 0.046],
        armR: [0.275, 1.50, 0.02], elbowR: [0.527, 1.245, 0.0], wristR: [0.630, 1.146, 0.012], gripR: [0.752, 1.032, 0.046],
        legL: [-0.105, 1.0, 0], kneeL: [-0.11, 0.55, 0.0], legR: [0.105, 1.0, 0], kneeR: [0.11, 0.55, 0.0], mark: [0, 2.30, 0]
      }
    },
    bram: {
      armDrop: 32, pivots: {
        torso: [0, 1.05, 0], head: [0, 1.62, 0], armL: [-0.28, 1.50, 0.02], elbowL: [-0.545, 1.245, 0.0], wristL: [-0.632, 1.148, 0.012], gripL: [-0.742, 1.022, 0.048],
        armR: [0.28, 1.50, 0.02], elbowR: [0.545, 1.245, 0.0], wristR: [0.632, 1.148, 0.012], gripR: [0.742, 1.022, 0.048],
        legL: [-0.115, 1.0, 0], kneeL: [-0.12, 0.55, 0.0], legR: [0.115, 1.0, 0], kneeR: [0.12, 0.55, 0.0], mark: [0, 2.30, 0]
      }
    }
  };
  // Skinning bones: 0 root/pelvis, 1 torso (waist), 2 head, 3 armL upper, 4 foreL, 5 handL, 6 armR upper, 7 foreR,
  // 8 handR, 9 legL thigh, 10 shinL, 11 legR thigh, 12 shinR. Elbows, wrists and knees are real child joints.
  const BONE_NAMES = ['torso', 'head', 'armL', 'elbowL', 'wristL', 'armR', 'elbowR', 'wristR', 'legL', 'kneeL', 'legR', 'kneeR'];
  const DEG = Math.PI / 180;
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const smooth = (a, b, t) => { const u = clamp01((t - a) / (b - a)); return u * u * (3 - 2 * u); };

  // Floating rage "!" mark (hidden until provoked) stays a splat part; the character body is the mesh.
  function sculptInkMark(S, B, id, rest, opts = {}) {
    if (opts.mark === false) return null;
    // Bold Metal-Gear-style "!" : tapered upper wedge + round dot, with a dark crimson outline layer behind the bright red face.
    const red = B.P[CB + C.RAGE], dark = B.P[CB + C.CRIM], mids = [];
    const stamp = (x, y, z, rad, color) => { mids.push(B.count()); B.iso(x, y, z, rad, color, 3); };
    const layers = [{ z: -0.03, rad: 0.056, color: dark, grow: 0.018 }, { z: 0.035, rad: 0.044, color: red, grow: 0 }];
    for (const L of layers) {
      for (let y = 2.42; y <= 2.846; y += 0.03) {
        const hw = 0.034 + (Math.min(2.84, y) - 2.42) / 0.42 * 0.062 + L.grow;
        for (let x = -hw; x <= hw + 1e-6; x += 0.027) stamp(x, y, L.z, L.rad, L.color);
      }
      const rd = 0.092 + L.grow;
      for (let dy = -rd; dy <= rd + 1e-6; dy += 0.027) {
        const hw = Math.sqrt(Math.max(0, rd * rd - dy * dy));
        for (let x = -hw; x <= hw + 1e-6; x += 0.027) stamp(x, 2.225 + dy, L.z, L.rad, L.color);
      }
    }
    return { [id + '.mark']: mids };
  }

  // Skin weights: [boneA, weightA, boneB] — vertices are transformed by weightA * boneA + (1-weightA) * boneB.
  // Bone ids: 0 root/pelvis, 1 torso (child of root), 2 head (child of torso), 3 armL, 4 foreL, 5 armR, 6 foreR
  // (children of torso), 7 legL, 8 shinL, 9 legR, 10 shinR (children of root).
  // Zones blend smoothly across waist, shoulders, elbows, hips, knees, neck and hem.
  function inkWeight(id, x, y, z) {
    const ax = Math.abs(x), s = x < 0 ? -1 : 1;
    // arm: tapered capsule shoulder -> hand, fading in near the shoulder cap; split at the elbow (~mid-line)
    const sx = s * 0.275, sy = 1.50, hx = s * 0.78, hy = 0.99, vx = hx - sx, vy = hy - sy, L2 = vx * vx + vy * vy;
    const t = ((x - sx) * vx + (y - sy) * vy) / L2, tc = clamp01(t);
    {
      const px = sx + vx * tc, py = sy + vy * tc, d = Math.hypot(x - px, y - py), rad = 0.158 - 0.05 * tc;
      const radial = clamp01((rad + 0.035 - d) / 0.075);
      const along = smooth(0.205, 0.30, s * x) * smooth(-0.10, 0.02, t);
      const armW = radial * along;
      if (armW > 0.001) {
        const upper = s < 0 ? 3 : 6, fore = s < 0 ? 4 : 7, hand = s < 0 ? 5 : 8;
        const foreW = smooth(0.43, 0.60, t), handW = smooth(0.682, 0.718, t);
        if (foreW <= 0.001) return [upper, armW, 1]; // shoulder blends into torso
        if (foreW < 0.999) {
          // around the elbow: blend upper arm <-> forearm (normalize so weights sum to 1)
          const wf = armW * foreW, wu = armW * (1 - foreW), sum = wf + wu || 1;
          return [fore, wf / sum, upper];
        }
        if (handW <= 0.001) return [fore, 1, 0];
        if (handW >= 0.999) return [hand, 1, hand];
        // wrist: blend forearm <-> hand across the wrist line (normalized)
        const wh = armW * handW, wf = armW * (1 - handW), sum = wh + wf || 1;
        return [hand, wh / sum, fore];
      }
    }
    // head and hair: ramp across the neck line into the torso
    const head = smooth(1.555, 1.635, y);
    if (head > 0.001) return [2, head, 1];
    // legs: hip -> knee -> ankle; skirt/coat above the knee blends with pelvis/root near the hem
    if (y < 0.90) {
      const hem = 1 - smooth(0.70, 0.87, y);
      const radial = clamp01((0.24 - Math.hypot(ax - 0.105, z)) / 0.07);
      const legW = hem * (y < 0.70 ? 1 : radial);
      if (legW > 0.001) {
        const thigh = x < 0 ? 9 : 11, shin = x < 0 ? 10 : 12;
        const shinW = 1 - smooth(0.44, 0.62, y); // 0 on thigh, 1 below the knee
        if (shinW <= 0.001) return [thigh, legW, 0];
        if (shinW >= 0.999) return [shin, legW, 0];
        // knee zone (y 0.44..0.62): legW = 1, smoothly blend thigh <-> shin
        return [shin, shinW, thigh];
      }
    }
    // torso bends at the waist; pelvis and below stay on the root bone
    const torsoW = smooth(0.90, 1.14, y);
    if (torsoW > 0.001) return [1, torsoW, 0];
    return [0, 1, 0];
  }

  // Rx(rx) * Ry(ry) * Rz(rz), degrees, row-major 3x3 (same convention as K.deform.euler / puppet 'rot')
  function eulerDeg(rx, ry, rz) {
    const cx = Math.cos(rx * DEG), sx = Math.sin(rx * DEG), cy = Math.cos(ry * DEG), sy = Math.sin(ry * DEG), cz = Math.cos(rz * DEG), sz = Math.sin(rz * DEG);
    return [cy * cz, -cy * sz, sy, sx * sy * cz + cx * sz, cx * cz - sx * sy * sz, -sx * cy, sx * sz - cx * sy * cz, sx * cz + cx * sy * sz, cx * cy];
  }
  function mul3(a, b) {
    return [a[0] * b[0] + a[1] * b[3] + a[2] * b[6], a[0] * b[1] + a[1] * b[4] + a[2] * b[7], a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
            a[3] * b[0] + a[4] * b[3] + a[5] * b[6], a[3] * b[1] + a[4] * b[4] + a[5] * b[7], a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
            a[6] * b[0] + a[7] * b[3] + a[8] * b[6], a[6] * b[1] + a[7] * b[4] + a[8] * b[7], a[6] * b[2] + a[7] * b[5] + a[8] * b[8]];
  }
  function transpose3(a) { return [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]]; }
  // Inverse of eulerDeg (Rx * Ry * Rz), degrees, for handing conjugated wrist rotations to splat puppet parts.
  function matToEuler(m) {
    const sy = Math.max(-1, Math.min(1, m[2])), ry = Math.asin(sy), cy = Math.cos(ry);
    const rx = cy > 1e-6 ? Math.atan2(-m[5], m[8]) : Math.atan2(m[3], m[4]);
    const rz = cy > 1e-6 ? Math.atan2(-m[1], m[0]) : 0;
    return [rx / DEG, ry / DEG, rz / DEG];
  }
  // Hand-local orthonormal frame: canonical +Y runs wrist -> fingers, +Z is the forward-tilted palm normal,
  // +X = Y x Z. Wrist channels rotate about these anatomical axes (wx flex, wy twist, wz side-bend).
  function handFrame(wrist, grip) {
    let yx = grip[0] - wrist[0], yy = grip[1] - wrist[1], yz = grip[2] - wrist[2];
    const yl = Math.hypot(yx, yy, yz) || 1; yx /= yl; yy /= yl; yz /= yl;
    let zx = -yx * yz, zy = -yy * yz, zz = 1 - yz * yz; // +Z projected perpendicular to Y
    const zl = Math.hypot(zx, zy, zz) || 1; zx /= zl; zy /= zl; zz /= zl;
    const xx = yy * zz - yz * zy, xy = yz * zx - yx * zz, xz = yx * zy - yy * zx;
    const H = [xx, yx, zx, xy, yy, zy, xz, yz, zz];
    return { H, HT: transpose3(H) };
  }
  function wristRot(frame, wx, wy, wz) { return mul3(mul3(frame.H, eulerDeg(wx || 0, wy || 0, wz || 0)), frame.HT); }

  // ---------------------------------------------------------------- held props
  // Small low-poly ink props welded to hand/torso bones and drawn through one extra scene-mesh layer per actor.
  // Colours are muted to sit in the tavern's hearth/moon palette; every prop lives in the same layer and unused
  // props are parked far below the floor, so the cost is one extra draw call per actor.
  const PROP_COL = {
    wood: 0x8a6239, woodL: 0xb48a58, woodD: 0x54371f, leather: 0x4a3122, leatherL: 0x6e4a30,
    gold: 0xc79b3f, goldD: 0x8a6625, steel: 0xaeb8c0, steelL: 0xdde5ea, steelD: 0x6d7880, iron: 0x3d4248,
    glass: 0x355c47, glassL: 0x5f8f74, wine: 0x6e1f2c, ale: 0xc18f3a, cream: 0xe9dcc0, rag: 0xcfc4a4, ragB: 0x5d7691,
    straw: 0xbf9a48, strawD: 0x87672b, clothR: 0x933b32, clothB: 0x3f5e7a, paper: 0xd9cfb2, sack: 0x8a704e, sackD: 0x5d4931,
    ballR: 0xb3403a, ballB: 0x3d6b8a, ballG: 0x4d8a55, rope: 0xa88a5b, cork: 0x9a7648, foam: 0xf0e4c4, ink: 0x241c18
  };
  function makePropSystem(SM, id, frames, gripL, gripR) {
    const matList = [], matMap = new Map();
    const mat = name => { if (!matMap.has(name)) { matMap.set(name, matList.length); matList.push(name); } return matMap.get(name); };
    const pos = [], uvs = [], idx = [], fm = [];
    let cursor = 0, def = null; const defs = [];
    const V = (x, y, z) => { pos.push(x, y, z); uvs.push(0.5, 0.5); return cursor++; };
    const tri = (a, b, c, m) => { idx.push(a, b, c); fm.push(mat(m)); };
    const quad = (a, b, c, d, m) => { tri(a, b, c, m); tri(a, c, d, m); };
    const box = (cx, cy, cz, hx, hy, hz, m, top, bot) => {
      const x0 = cx - hx, x1 = cx + hx, y0 = cy - hy, y1 = cy + hy, z0 = cz - hz, z1 = cz + hz;
      const t = top || m, b = bot || m;
      quad(V(x0, y0, z1), V(x1, y0, z1), V(x1, y1, z1), V(x0, y1, z1), m);
      quad(V(x1, y0, z0), V(x0, y0, z0), V(x0, y1, z0), V(x1, y1, z0), m);
      quad(V(x1, y0, z1), V(x1, y0, z0), V(x1, y1, z0), V(x1, y1, z1), m);
      quad(V(x0, y0, z0), V(x0, y0, z1), V(x0, y1, z1), V(x0, y1, z0), m);
      quad(V(x0, y1, z1), V(x1, y1, z1), V(x1, y1, z0), V(x0, y1, z0), t);
      quad(V(x0, y0, z0), V(x1, y0, z0), V(x1, y0, z1), V(x0, y0, z1), b);
    };
    const cyl = (cx, y0, y1, cz, r0, r1, seg, side, top, bot) => {
      const a0 = [], a1 = [];
      for (let k = 0; k < seg; k++) {
        const an = k / seg * Math.PI * 2, c = Math.cos(an), s = Math.sin(an);
        a0.push(V(cx + c * r0, y0, cz + s * r0)); a1.push(V(cx + c * r1, y1, cz + s * r1));
      }
      for (let k = 0; k < seg; k++) { const k2 = (k + 1) % seg; quad(a0[k], a1[k], a1[k2], a0[k2], side); }
      if (top) { const c = V(cx, y1, cz); for (let k = 0; k < seg; k++) tri(a1[k], c, a1[(k + 1) % seg], top); }
      if (bot) { const c = V(cx, y0, cz); for (let k = 0; k < seg; k++) tri(a0[k], a0[(k + 1) % seg], c, bot); }
    };
    const ball = (cx, cy, cz, rx, ry, rz, m, seg = 8, rings = 5) => {
      const rows = [];
      for (let i = 0; i <= rings; i++) {
        const lat = (-0.5 + i / rings) * Math.PI, row = [];
        for (let j = 0; j < seg; j++) {
          const lon = j / seg * Math.PI * 2;
          row.push(V(cx + Math.cos(lat) * Math.cos(lon) * rx, cy + Math.sin(lat) * ry, cz + Math.cos(lat) * Math.sin(lon) * rz));
        }
        rows.push(row);
      }
      for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const j2 = (j + 1) % seg; quad(rows[i][j], rows[i + 1][j], rows[i + 1][j2], rows[i][j2], m); }
    };
    pos.length = 0; cursor = 0;
    // ---- geometry in canonical local frames (+Y along grip/up, +Z palm/front normal) ----
    // sword
    def = { name: 'sword', v0: cursor };
    cyl(0, -0.085, 0.085, 0, 0.021, 0.021, 8, 'leather', null, null);
    for (const yy of [-0.062, 0, 0.062]) cyl(0, yy - 0.008, yy + 0.008, 0, 0.025, 0.025, 8, 'gold', null, null);
    ball(0, -0.108, 0, 0.034, 0.034, 0.034, 'gold', 8, 4);
    box(0, 0.10, 0, 0.125, 0.018, 0.028, 'gold', 'goldD', 'goldD');
    box(0, 0.36, 0, 0.036, 0.25, 0.008, 'steel', 'steelL', 'steelD');
    box(0, 0.34, 0.009, 0.006, 0.19, 0.002, 'steelD');
    box(0, 0.635, 0, 0.026, 0.03, 0.007, 'steelL', 'steelL', 'steelD');
    box(0, 0.685, 0, 0.014, 0.026, 0.006, 'steelL', 'steelL', 'steelD');
    def.v1 = cursor; defs.push({ ...def, hand: 'R' });
    // broom (long tavern besom: right hand high on the shaft, bristles ~0.99m below the grip)
    def = { name: 'broom', v0: cursor };
    cyl(0, -0.38, 0.80, 0, 0.021, 0.023, 8, 'wood', 'woodL', 'woodD');
    cyl(0, 0.78, 0.82, 0, 0.03, 0.03, 8, 'rope');
    box(0, 0.885, 0, 0.095, 0.075, 0.045, 'straw', 'straw', 'strawD');
    box(0, 0.995, 0, 0.150, 0.105, 0.036, 'straw', 'straw', 'strawD');
    box(0, 0.995, 0.04, 0.04, 0.105, 0.012, 'strawD');
    box(0, 0.995, -0.04, 0.04, 0.105, 0.012, 'strawD');
    box(0.088, 0.995, 0.04, 0.03, 0.10, 0.012, 'strawD');
    box(-0.088, 0.995, 0.04, 0.03, 0.10, 0.012, 'strawD');
    def.v1 = cursor; defs.push({ ...def, hand: 'R' });
    // hammer
    def = { name: 'hammer', v0: cursor };
    cyl(0, -0.27, 0.30, 0, 0.021, 0.022, 8, 'wood', 'woodL', 'woodD');
    cyl(0, -0.07, 0.07, 0, 0.024, 0.024, 8, 'leather');
    box(0, 0.335, 0, 0.115, 0.057, 0.062, 'steelD', 'steel', 'steelD');
    box(0.112, 0.335, 0, 0.018, 0.064, 0.068, 'steelL');
    box(-0.112, 0.335, 0, 0.018, 0.064, 0.068, 'steel');
    box(0, 0.398, 0, 0.03, 0.012, 0.064, 'goldD');
    def.v1 = cursor; defs.push({ ...def, hand: 'R' });
    // ladle
    def = { name: 'ladle', v0: cursor };
    cyl(0, -0.27, 0.40, 0, 0.015, 0.017, 8, 'wood', 'woodL', 'woodD');
    ball(0, -0.275, 0, 0.024, 0.024, 0.024, 'goldD', 6, 3);
    cyl(0, 0.40, 0.47, 0, 0.018, 0.022, 8, 'steelD');
    ball(0, 0.485, 0, 0.082, 0.05, 0.082, 'steelD', 10, 4);
    cyl(0, 0.50, 0.512, 0, 0.086, 0.080, 10, 'steel', 'steelD', 'steelD');
    def.v1 = cursor; defs.push({ ...def, hand: 'R' });
    // bottle
    def = { name: 'bottle', v0: cursor };
    cyl(0, -0.15, 0.06, 0, 0.076, 0.076, 10, 'glass', 'glass', 'glass');
    cyl(0, -0.035, 0.03, 0, 0.079, 0.079, 10, 'paper');
    cyl(0, 0.06, 0.128, 0, 0.076, 0.028, 10, 'glass');
    cyl(0, 0.128, 0.195, 0, 0.028, 0.028, 8, 'glass');
    cyl(0, 0.195, 0.21, 0, 0.038, 0.036, 8, 'glassL', 'glassL');
    cyl(0, 0.21, 0.245, 0, 0.022, 0.024, 8, 'cork', 'cork');
    def.v1 = cursor; defs.push({ ...def, hand: 'R' });
    // mug (pewter tankard with ale foam) — right-hand tankard + left-hand twin
    const buildMug = () => {
      cyl(0, -0.14, 0.068, 0, 0.075, 0.078, 10, 'steelD', 'steelD', 'steelD');
      cyl(0, -0.105, -0.075, 0, 0.08, 0.08, 10, 'goldD');
      cyl(0, 0.03, 0.056, 0, 0.081, 0.081, 10, 'goldD');
      box(0.103, -0.02, 0, 0.016, 0.055, 0.02, 'steelD');
      box(0.086, 0.04, 0, 0.03, 0.015, 0.02, 'steelD');
      box(0.086, -0.08, 0, 0.03, 0.015, 0.02, 'steelD');
      ball(0, 0.082, 0, 0.07, 0.028, 0.07, 'foam', 10, 4);
      ball(0.032, 0.099, 0.012, 0.036, 0.028, 0.036, 'foam', 8, 4);
      ball(-0.03, 0.10, -0.015, 0.034, 0.026, 0.034, 'foam', 8, 4);
    };
    for (const [pn, hand] of [['mug', 'R'], ['mugL', 'L']]) { def = { name: pn, v0: cursor }; buildMug(); def.v1 = cursor; defs.push({ ...def, hand }); }
    // goblet (toast)
    def = { name: 'goblet', v0: cursor };
    cyl(0, -0.045, -0.022, 0, 0.062, 0.058, 10, 'gold', 'gold', 'goldD');
    cyl(0, -0.022, 0.06, 0, 0.017, 0.015, 8, 'gold');
    cyl(0, 0.06, 0.175, 0, 0.03, 0.086, 10, 'gold', null, null);
    cyl(0, 0.175, 0.192, 0, 0.088, 0.086, 10, 'goldD', 'gold', 'gold');
    cyl(0, 0.178, 0.186, 0, 0.075, 0.075, 10, 'wine', 'wine', 'wine');
    def.v1 = cursor; defs.push({ ...def, hand: 'R' });
    // rag / cloth — right-hand and left-hand copies
    const buildRag = () => {
      box(0, 0.015, 0, 0.09, 0.022, 0.07, 'rag', 'rag', 'rag');
      box(0.025, 0.038, 0.012, 0.07, 0.016, 0.055, 'clothB', 'clothB', 'clothB');
      box(-0.035, -0.035, 0.025, 0.035, 0.055, 0.04, 'rag', 'rag', 'rag');
      box(0.045, 0.012, 0.072, 0.07, 0.018, 0.012, 'ragB');
    };
    for (const [pn, hand] of [['rag', 'R'], ['ragL', 'L']]) { def = { name: pn, v0: cursor }; buildRag(); def.v1 = cursor; defs.push({ ...def, hand }); }
    // tray with a tankard, plate and bread (carried in front of the torso)
    def = { name: 'tray', v0: cursor };
    box(0, 0, 0, 0.275, 0.012, 0.185, 'woodD', 'wood', 'woodD');
    box(0, 0.02, 0.172, 0.275, 0.02, 0.012, 'woodL'); box(0, 0.02, -0.172, 0.275, 0.02, 0.012, 'woodL');
    box(0.263, 0.02, 0, 0.012, 0.02, 0.185, 'woodL'); box(-0.263, 0.02, 0, 0.012, 0.02, 0.185, 'woodL');
    cyl(-0.13, 0.012, 0.13, 0.03, 0.052, 0.056, 8, 'steelD', 'steelD', 'steelD');
    ball(-0.13, 0.15, 0.03, 0.052, 0.022, 0.052, 'foam', 8, 3);
    cyl(0.09, 0.012, 0.028, 0.02, 0.10, 0.10, 12, 'cream', 'cream', 'cream');
    ball(0.09, 0.062, 0.02, 0.062, 0.036, 0.042, 'straw', 8, 4);
    cyl(0.20, 0.012, 0.165, -0.03, 0.032, 0.032, 8, 'glass', 'glass', 'glass');
    cyl(0.20, 0.165, 0.19, -0.03, 0.017, 0.017, 8, 'glassL', 'glassL');
    def.v1 = cursor; defs.push({ ...def, origin: [0, 1.09, 0.45] });
    // crate (walk carrying)
    def = { name: 'crate', v0: cursor };
    box(0, 0, 0, 0.22, 0.15, 0.16, 'woodD', 'wood', 'woodD');
    for (const yy of [-0.095, 0, 0.095]) { box(0, yy, 0.162, 0.225, 0.026, 0.008, 'woodL'); box(0, yy, -0.162, 0.225, 0.026, 0.008, 'woodL'); }
    for (const xx of [-0.215, 0.215]) { box(xx, 0, 0.0, 0.012, 0.155, 0.165, 'wood'); box(xx, 0, 0, 0.015, 0.155, 0.03, 'steelD'); }
    def.v1 = cursor; defs.push({ ...def, origin: [0, 1.07, 0.43] });
    // sack (sneak carrying)
    def = { name: 'sack', v0: cursor };
    ball(0, 0, 0, 0.19, 0.22, 0.16, 'sack', 10, 6);
    cyl(0, 0.19, 0.30, 0, 0.075, 0.045, 8, 'sackD', 'sackD');
    cyl(0, 0.20, 0.218, 0, 0.082, 0.082, 8, 'rope');
    box(0.02, -0.02, 0.152, 0.06, 0.06, 0.014, 'sackD');
    def.v1 = cursor; defs.push({ ...def, origin: [0, 1.03, 0.42] });
    // lute
    def = { name: 'lute', v0: cursor };
    ball(0, 0.02, 0, 0.16, 0.2, 0.06, 'wood', 12, 6);
    ball(0, 0.02, 0.046, 0.118, 0.15, 0.024, 'woodL', 10, 5);
    ball(0, 0.035, 0.068, 0.044, 0.05, 0.014, 'ink', 8, 4);
    box(0, -0.085, 0.07, 0.05, 0.012, 0.012, 'woodD');
    box(0, 0.31, 0.0, 0.03, 0.17, 0.022, 'woodD');
    box(0, 0.31, 0.022, 0.026, 0.16, 0.007, 'ink');
    box(0, 0.515, 0.0, 0.042, 0.07, 0.028, 'woodD', 'wood');
    for (const yy of [0.49, 0.535]) { box(0.058, yy, 0, 0.025, 0.012, 0.012, 'goldD'); box(-0.058, yy, 0, 0.025, 0.012, 0.012, 'goldD'); }
    for (const xx of [-0.012, 0, 0.012]) box(xx, 0.21, 0.074, 0.003, 0.285, 0.004, 'steelL');
    def.v1 = cursor; defs.push({ ...def, origin: [0.02, 1.04, 0.29], rot: [12, 0, 34] });
    // juggling balls
    def = { name: 'juggling', v0: cursor, kind: 'juggle' };
    const juggleOrigin = [0, 1.36, 0.43], jballs = [];
    for (let k = 0; k < 3; k++) {
      const a = k * 2.0944, lx = Math.cos(a) * 0.16, ly = Math.sin(a) * 0.12, lz = 0.035, b0 = cursor;
      ball(lx, ly, lz, 0.058, 0.058, 0.058, k === 0 ? 'ballR' : k === 1 ? 'ballB' : 'ballG', 8, 4);
      jballs.push({ v0: b0, v1: cursor, cx: juggleOrigin[0] + lx, cy: juggleOrigin[1] + ly, cz: juggleOrigin[2] + lz, lx, ly, lz });
    }
    def.v1 = cursor; defs.push({ ...def, origin: juggleOrigin, balls: jballs });

    const rest = new Float32Array(pos.length), meta = [];
    for (const d of defs) {
      let bone = 1, origin, G;
      if (d.hand === 'L') { bone = 5; origin = gripL; G = frames.L.H; }
      else if (d.hand === 'R') { bone = 8; origin = gripR; G = frames.R.H; }
      else { bone = 1; origin = d.origin || [0, 0, 0]; G = d.rot ? eulerDeg(d.rot[0], d.rot[1], d.rot[2]) : [1, 0, 0, 0, 1, 0, 0, 0, 1]; }
      for (let i = d.v0; i < d.v1; i++) {
        const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
        rest[i * 3] = origin[0] + G[0] * x + G[1] * y + G[2] * z;
        rest[i * 3 + 1] = origin[1] + G[3] * x + G[4] * y + G[5] * z;
        rest[i * 3 + 2] = origin[2] + G[6] * x + G[7] * y + G[8] * z;
      }
      meta.push({ id: d.name, bone, v0: d.v0, v1: d.v1, kind: d.kind || '', origin, balls: d.balls || null });
    }
    const materials = matList.map(n => ({ id: id + '-prop-' + n, color: PROP_COL[n] === undefined ? 0xff00ff : PROP_COL[n] }));
    const mesh = SM.create({ id: id + '-props', objectId: id + '-props', positions: rest, uvs, indices: idx, materials, faceMaterials: fm });
    const internals = mesh[Symbol.for('ink-studio.sceneMesh')];
    const layer = internals?.layer, di = internals?.drawIndices, nv = rest.length / 3;
    let slotStart = null, slotList = null;
    if (di && di.length && layer && layer.vertices instanceof Float32Array && layer.vertices.length >= di.length * 5) {
      const counts = new Uint32Array(nv + 1); let ok = true;
      for (let j = 0; j < di.length; j++) { const v = di[j]; if (v < 0 || v >= nv) { ok = false; break; } counts[v + 1]++; }
      if (ok) {
        for (let i = 0; i < nv; i++) counts[i + 1] += counts[i];
        const starts = counts.slice(); slotList = new Int32Array(di.length);
        for (let j = 0; j < di.length; j++) slotList[starts[di[j]]++] = j;
        slotStart = counts;
      }
    }
    return { mesh, layer, internals, rest, slotStart, slotList, meta, nv };
  }

  function makeInkActor(K, id) {
    const IC = (typeof window !== 'undefined' && window.EGInkCast) || (typeof globalThis !== 'undefined' && globalThis.EGInkCast);
    const SM = (K && K.sceneMeshes) || (typeof SceneMeshes !== 'undefined' ? SceneMeshes : null);
    if (!IC || !IC.DATA || !IC.DATA[id] || !SM || typeof SM.create !== 'function') return null;
    const D = IC.get(id); if (!D) return null;
    const mesh = SM.create({
      id: 'actor-' + id, objectId: 'actor-' + id, positions: D.points, uvs: D.uvs, indices: D.indices,
      materials: [{ id: id + '-pigment', texture: { width: D.w, height: D.h, indices: D.tex, palette: D.pal }, mipmaps: { ambient: 1, protectCoverage: 0.06 } }]
    });
    const nv = D.points.length / 3, part = new Uint8Array(nv), part2 = new Uint8Array(nv), w = new Float32Array(nv);
    for (let i = 0; i < nv; i++) {
      const r = inkWeight(id, D.points[i * 3], D.points[i * 3 + 1], D.points[i * 3 + 2]);
      part[i] = r[0]; w[i] = r[1]; part2[i] = r[2] || 0;
    }
    const rig = INK_RIGS[id] || INK_RIGS.mira;
    const pivots = [null].concat(BONE_NAMES.map(n => (rig.pivots[n] || [0, 0, 0]).slice()));
    const internals = mesh[Symbol.for('ink-studio.sceneMesh')];
    // Map each source vertex to the draw-order slot(s) that reference it, so inkPose can write posed positions
    // straight into the layer's interleaved position+UV buffer (one pass, no intermediate array or copy loop).
    const di = internals?.drawIndices;
    let slotStart = null, slotList = null;
    if (di && di.length && layerHasVertices(internals, di)) {
      const counts = new Uint32Array(nv + 1); let ok = true;
      for (let j = 0; j < di.length; j++) { const v = di[j]; if (v < 0 || v >= nv) { ok = false; break; } counts[v + 1]++; }
      if (ok) {
        for (let i = 0; i < nv; i++) counts[i + 1] += counts[i];
        const starts = counts.slice(); slotList = new Int32Array(di.length);
        for (let j = 0; j < di.length; j++) slotList[starts[di[j]]++] = j;
        slotStart = counts;
      }
    }
    const gripL = (rig.pivots.gripL || [pivots[5][0] * 1.1, pivots[5][1] - 0.07, 0.04]);
    const gripR = (rig.pivots.gripR || [pivots[8][0] * 1.1, pivots[8][1] - 0.07, 0.04]);
    const actor = { id, mesh, SM, base: D.points, posed: new Float32Array(D.points.length), part, part2, w, nv, pivots, rig, mats: null,
      internals, layer: internals?.layer, drawIndices: di, slotStart, slotList, F: new Float32Array(117), B: new Float32Array(39),
      wristL: handFrame(pivots[5], gripL), wristR: handFrame(pivots[8], gripR), gripL: gripL.slice(), gripR: gripR.slice() };
    actor.propSys = makePropSystem(SM, id, { L: actor.wristL, R: actor.wristR }, gripL, gripR);
    actor.meshes = [mesh, actor.propSys.mesh];
    inkHide(actor);
    return actor;
  }
  function layerHasVertices(internals, di) {
    const layer = internals?.layer;
    return !!(layer && layer.vertices instanceof Float32Array && layer.vertices.length >= di.length * 5);
  }
  // park a mesh actor far outside the room until the director casts it
  function inkHide(actor) { inkPose(actor, { x: 0, z: 0, y: -80, yaw: 0, lean: 0, roll: 0, armLx: 0, armLz: 0, armRx: 0, armRz: 0, legL: 0, legR: 0, headX: 0, headY: 0, headZ: 0, ad: actor.rig.armDrop }); }

  // Forward kinematics for the 10-bone skeleton (root -> head, root -> arm -> forearm, root -> leg -> shin) and
  // linear-blend skinning across up to two bones. Elbows and knees are real child joints, so sitting, kneeling,
  // crossed arms, trays and combat poses bend instead of rotating straight limbs.
  function inkPose(actor, c) {
    const R = eulerDeg(c.bodyLean || 0, c.yaw || 0, c.bodyRoll || 0), tx = c.x, ty = c.y || 0, tz = c.z, ad = c.ad || 0;
    const F = actor.F, B = actor.B, pa = actor.pivots;
    // root/pelvis bone (0): whole-body yaw/spin and fall tilt (bodyLean/bodyRoll)
    for (let k = 0; k < 9; k++) F[k] = R[k];
    B[0] = tx; B[1] = ty; B[2] = tz;
    // child bone: final(child) = parentTransform(pivot + L * (v - pivot))
    const bone = (idx, parent, L, pv) => {
      const o = idx * 9, b = idx * 3, po = parent * 9, pb = parent * 3;
      const lx = L[0] * pv[0] + L[1] * pv[1] + L[2] * pv[2], ly = L[3] * pv[0] + L[4] * pv[1] + L[5] * pv[2], lz = L[6] * pv[0] + L[7] * pv[1] + L[8] * pv[2];
      const dx = pv[0] - lx, dy = pv[1] - ly, dz = pv[2] - lz;
      const p0 = F[po], p1 = F[po + 1], p2 = F[po + 2], p3 = F[po + 3], p4 = F[po + 4], p5 = F[po + 5], p6 = F[po + 6], p7 = F[po + 7], p8 = F[po + 8];
      F[o] = p0 * L[0] + p1 * L[3] + p2 * L[6]; F[o + 1] = p0 * L[1] + p1 * L[4] + p2 * L[7]; F[o + 2] = p0 * L[2] + p1 * L[5] + p2 * L[8];
      F[o + 3] = p3 * L[0] + p4 * L[3] + p5 * L[6]; F[o + 4] = p3 * L[1] + p4 * L[4] + p5 * L[7]; F[o + 5] = p3 * L[2] + p4 * L[5] + p5 * L[8];
      F[o + 6] = p6 * L[0] + p7 * L[3] + p8 * L[6]; F[o + 7] = p6 * L[1] + p7 * L[4] + p8 * L[7]; F[o + 8] = p6 * L[2] + p7 * L[5] + p8 * L[8];
      B[b] = B[pb] + p0 * dx + p1 * dy + p2 * dz;
      B[b + 1] = B[pb + 1] + p3 * dx + p4 * dy + p5 * dz;
      B[b + 2] = B[pb + 2] + p6 * dx + p7 * dy + p8 * dz;
    };
    // 1 torso (waist: lean/twist/roll), 2 head, 3 armL, 4 foreL, 5 handL, 6 armR, 7 foreR, 8 handR, 9 legL, 10 shinL, 11 legR, 12 shinR
    bone(1, 0, eulerDeg(c.lean || 0, c.twist || 0, c.roll || 0), pa[1]);
    bone(2, 1, eulerDeg(c.headX || 0, c.headY || 0, c.headZ || 0), pa[2]);
    const armL = eulerDeg(c.armLx || 0, c.armLy || 0, (c.armLz || 0) + ad);
    bone(3, 1, armL, pa[3]);
    bone(4, 3, eulerDeg(c.elbowL || 0, c.elbowLy || 0, c.elbowLz || 0), pa[4]);
    bone(5, 4, wristRot(actor.wristL, c.wristLx, c.wristLy, c.wristLz), pa[5]);
    const armR = eulerDeg(c.armRx || 0, c.armRy || 0, (c.armRz || 0) - ad);
    bone(6, 1, armR, pa[6]);
    bone(7, 6, eulerDeg(c.elbowR || 0, c.elbowRy || 0, c.elbowRz || 0), pa[7]);
    bone(8, 7, wristRot(actor.wristR, c.wristRx, c.wristRy, c.wristRz), pa[8]);
    const legL = eulerDeg(c.legL || 0, c.legLy || 0, c.legLz || 0);
    bone(9, 0, legL, pa[9]);
    bone(10, 9, eulerDeg(c.kneeL || 0, 0, 0), pa[10]);
    const legR = eulerDeg(c.legR || 0, c.legRy || 0, c.legRz || 0);
    bone(11, 0, legR, pa[11]);
    bone(12, 11, eulerDeg(c.kneeR || 0, 0, 0), pa[12]);

    const base = actor.base, out = actor.posed, part = actor.part, part2 = actor.part2, w = actor.w, nv = actor.nv;
    const sq = c.squash || 0, sx = 1 - sq * 0.5, sy = 1 + sq, hasScale = Math.abs(sx - 1) > 1e-5 || Math.abs(sy - 1) > 1e-5;
    // held props ride the same final bone transforms (hand/torso), with squash applied about the actor root
    const ps = actor.propSys;
    if (ps && ps.layer && ps.slotStart && ps.layer.vertices instanceof Float32Array) {
      const pv = ps.layer.vertices, rest = ps.rest, SS = ps.slotStart, SL = ps.slotList, props = c.props;
      const isOn = name => props === name || (Array.isArray(props) && props.indexOf(name) >= 0) || !!(props && typeof props === 'object' && props[name]);
      for (const m of ps.meta) {
        if (!isOn(m.id)) {
          for (let i = m.v0; i < m.v1; i++) for (let k = SS[i]; k < SS[i + 1]; k++) { const q = SL[k] * 5; pv[q] = 0; pv[q + 1] = -80; pv[q + 2] = 0; }
          continue;
        }
        const o = m.bone * 9, b3 = m.bone * 3;
        const f0 = F[o], f1 = F[o + 1], f2 = F[o + 2], f3 = F[o + 3], f4 = F[o + 4], f5 = F[o + 5], f6 = F[o + 6], f7 = F[o + 7], f8 = F[o + 8];
        const bx = B[b3], by = B[b3 + 1], bz = B[b3 + 2];
        if (m.kind === 'juggle' && m.balls) {
          const lt = c.lt || 0;
          for (let bi = 0; bi < m.balls.length; bi++) {
            const bb = m.balls[bi], an = lt * 4.6 + bi * 2.0944;
            const dx = Math.cos(an) * 0.17 - bb.lx, dy = Math.sin(an) * 0.12 - bb.ly, dz = 0.03 * Math.sin(an * 2 + bi) - bb.lz;
            for (let i = bb.v0; i < bb.v1; i++) {
              const rx = rest[i * 3] + dx, ry = rest[i * 3 + 1] + dy, rz = rest[i * 3 + 2] + dz;
              let x = f0 * rx + f1 * ry + f2 * rz + bx, y = f3 * rx + f4 * ry + f5 * rz + by, z = f6 * rx + f7 * ry + f8 * rz + bz;
              if (hasScale) { x = tx + (x - tx) * sx; y = ty + (y - ty) * sy; z = tz + (z - tz) * sx; }
              for (let k = SS[i]; k < SS[i + 1]; k++) { const q = SL[k] * 5; pv[q] = x; pv[q + 1] = y; pv[q + 2] = z; }
            }
          }
          continue;
        }
        for (let i = m.v0; i < m.v1; i++) {
          const rx = rest[i * 3], ry = rest[i * 3 + 1], rz = rest[i * 3 + 2];
          let x = f0 * rx + f1 * ry + f2 * rz + bx, y = f3 * rx + f4 * ry + f5 * rz + by, z = f6 * rx + f7 * ry + f8 * rz + bz;
          if (hasScale) { x = tx + (x - tx) * sx; y = ty + (y - ty) * sy; z = tz + (z - tz) * sx; }
          for (let k = SS[i]; k < SS[i + 1]; k++) { const q = SL[k] * 5; pv[q] = x; pv[q + 1] = y; pv[q + 2] = z; }
        }
      }
      ps.internals.revision = (ps.internals.revision || 0) + 1;
      ps.layer.geometryRevision = (ps.layer.geometryRevision || 0) + 1;
      ps.layer.__fastGeometry = true;
    }
    const layer = actor.layer, internals = actor.internals, slotStart = actor.slotStart, slotList = actor.slotList;
    const verts = layer && slotStart && slotList && layer.vertices instanceof Float32Array ? layer.vertices : null;
    if (verts) {
      // One pass: skin every source vertex (up to two bones) and write straight into the layer's draw-order slot(s).
      for (let i = 0, j = 0; i < nv; i++, j += 3) {
        const vx = base[j], vy = base[j + 1], vz = base[j + 2];
        const p1 = part[i], f = w[i], p2 = part2[i];
        let x, y, z;
        if (p1 === p2 || f >= 0.999) {
          const o = p1 * 9, b = p1 * 3;
          x = F[o] * vx + F[o + 1] * vy + F[o + 2] * vz + B[b];
          y = F[o + 3] * vx + F[o + 4] * vy + F[o + 5] * vz + B[b + 1];
          z = F[o + 6] * vx + F[o + 7] * vy + F[o + 8] * vz + B[b + 2];
        } else if (f <= 0.001) {
          const o = p2 * 9, b = p2 * 3;
          x = F[o] * vx + F[o + 1] * vy + F[o + 2] * vz + B[b];
          y = F[o + 3] * vx + F[o + 4] * vy + F[o + 5] * vz + B[b + 1];
          z = F[o + 6] * vx + F[o + 7] * vy + F[o + 8] * vz + B[b + 2];
        } else {
          const o1 = p1 * 9, b1 = p1 * 3, o2 = p2 * 9, b2 = p2 * 3, g = 1 - f;
          x = g * (F[o2] * vx + F[o2 + 1] * vy + F[o2 + 2] * vz + B[b2]) + f * (F[o1] * vx + F[o1 + 1] * vy + F[o1 + 2] * vz + B[b1]);
          y = g * (F[o2 + 3] * vx + F[o2 + 4] * vy + F[o2 + 5] * vz + B[b2 + 1]) + f * (F[o1 + 3] * vx + F[o1 + 4] * vy + F[o1 + 5] * vz + B[b1 + 1]);
          z = g * (F[o2 + 6] * vx + F[o2 + 7] * vy + F[o2 + 8] * vz + B[b2 + 2]) + f * (F[o1 + 6] * vx + F[o1 + 7] * vy + F[o1 + 8] * vz + B[b1 + 2]);
        }
        if (hasScale) { x = tx + (x - tx) * sx; y = ty + (y - ty) * sy; z = tz + (z - tz) * sx; }
        for (let k = slotStart[i], ke = slotStart[i + 1]; k < ke; k++) { const q = slotList[k] * 5; verts[q] = x; verts[q + 1] = y; verts[q + 2] = z; }
      }
      internals.revision = (internals.revision || 0) + 1;
      layer.geometryRevision = (layer.geometryRevision || 0) + 1;
      layer.__fastGeometry = true;
      return;
    }
    for (let i = 0; i < nv; i++) {
      const j = i * 3, vx = base[j], vy = base[j + 1], vz = base[j + 2];
      const p1 = part[i], f = w[i], p2 = part2[i];
      let x, y, z;
      if (p1 === p2 || f >= 0.999) {
        const o = p1 * 9, b = p1 * 3;
        x = F[o] * vx + F[o + 1] * vy + F[o + 2] * vz + B[b];
        y = F[o + 3] * vx + F[o + 4] * vy + F[o + 5] * vz + B[b + 1];
        z = F[o + 6] * vx + F[o + 7] * vy + F[o + 8] * vz + B[b + 2];
      } else if (f <= 0.001) {
        const o = p2 * 9, b = p2 * 3;
        x = F[o] * vx + F[o + 1] * vy + F[o + 2] * vz + B[b];
        y = F[o + 3] * vx + F[o + 4] * vy + F[o + 5] * vz + B[b + 1];
        z = F[o + 6] * vx + F[o + 7] * vy + F[o + 8] * vz + B[b + 2];
      } else {
        const o1 = p1 * 9, b1 = p1 * 3, o2 = p2 * 9, b2 = p2 * 3, g = 1 - f;
        x = g * (F[o2] * vx + F[o2 + 1] * vy + F[o2 + 2] * vz + B[b2]) + f * (F[o1] * vx + F[o1 + 1] * vy + F[o1 + 2] * vz + B[b1]);
        y = g * (F[o2 + 3] * vx + F[o2 + 4] * vy + F[o2 + 5] * vz + B[b2 + 1]) + f * (F[o1 + 3] * vx + F[o1 + 4] * vy + F[o1 + 5] * vz + B[b1 + 1]);
        z = g * (F[o2 + 6] * vx + F[o2 + 7] * vy + F[o2 + 8] * vz + B[b2 + 2]) + f * (F[o1 + 6] * vx + F[o1 + 7] * vy + F[o1 + 8] * vz + B[b1 + 2]);
      }
      if (hasScale) { x = tx + (x - tx) * sx; y = ty + (y - ty) * sy; z = tz + (z - tz) * sx; }
      out[j] = x; out[j + 1] = y; out[j + 2] = z;
    }
    // Fallback: copy into draw order and bump the geometry revision without SM.pose's validation passes.
    const di = actor.drawIndices;
    if (layer && di && internals && layer.vertices instanceof Float32Array && di.length * 5 <= layer.vertices.length) {
      const lv = layer.vertices, n = di.length;
      for (let i = 0, q = 0; i < n; i++, q += 5) { const at = di[i] * 3; lv[q] = out[at]; lv[q + 1] = out[at + 1]; lv[q + 2] = out[at + 2]; }
      internals.positions = out;
      internals.revision = (internals.revision || 0) + 1;
      layer.geometryRevision = (layer.geometryRevision || 0) + 1;
      layer.__fastGeometry = true;
    } else actor.SM.pose(actor.mesh, out);
  }

  // ------------------------------------------------------------------ action scheduler & character animation
  // A waypoint describes what happens ON ARRIVAL at that point:
  //   [x, z, dwellSeconds, facingYawDegrees, actionName]  (or object { x, z, hold, yaw, mode, speed })
  // Timeline per waypoint: dwell (perform action, facing yaw) → walk to next waypoint → repeat.
  // The old implementation walked to the next point first and then jumped back to hold at the start point,
  // which is why characters teleported every time an action ended. Positions are now continuous by construction:
  // arrival == dwell point == start of the next walk.
  const scheduleCache = new WeakMap();
  function makeSchedule(path, speed) {
    speed = speed || 0.65;
    let bySpeed = scheduleCache.get(path);
    if (!bySpeed) scheduleCache.set(path, bySpeed = new Map());
    let sched = bySpeed.get(speed);
    if (sched) return sched;
    const pts = path.map(n => Array.isArray(n)
      ? { x: +n[0], z: +n[1], hold: Math.max(0, +n[2] || 0), yaw: n[3] === undefined ? 0 : +n[3], mode: n[4] || 'idle', speed }
      : { x: +(n.x ?? n.at?.[0] ?? 0), z: +(n.z ?? n.at?.[1] ?? 0), hold: Math.max(0, +(n.hold ?? n.dwell ?? 0)), yaw: +(n.yaw ?? 0), mode: n.mode || n.action || 'idle', speed: n.speed || speed });
    const n = pts.length, segs = []; let total = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      if (a.hold > 0) { segs.push({ kind: 'hold', start: total, dur: a.hold, x: a.x, z: a.z, yaw: a.yaw, mode: a.mode }); total += a.hold; }
      const dx = b.x - a.x, dz = b.z - a.z, dist = Math.hypot(dx, dz);
      const sp = Math.max(0.05, a.speed || speed), dur = dist / sp;
      if (dur > 1e-6) {
        segs.push({ kind: 'walk', start: total, dur, ax: a.x, az: a.z, bx: b.x, bz: b.z, yaw: Math.atan2(dx, dz) * 180 / Math.PI, speed: sp });
        total += dur;
      }
    }
    sched = { segs, total, start: pts[0] || { x: 0, z: 0, yaw: 0, mode: 'idle' } };
    bySpeed.set(speed, sched);
    return sched;
  }
  // Sample the continuous schedule at time t. Dwell happens at the arrival point, then the character walks to the
  // next point; loop wrap walks from the last point back to the first. No discontinuities anywhere.
  function patrol(path, t, offset, speed) {
    const sched = makeSchedule(path, speed), total = sched.total;
    if (!total) { const s = sched.start; return { x: s.x, z: s.z, yaw: s.yaw || 0, walking: false, stop: true, mode: s.mode || 'idle' }; }
    const u = (((t + (offset || 0)) % total) + total) % total;
    let lo = 0, hi = sched.segs.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (sched.segs[mid].start <= u) lo = mid; else hi = mid - 1; }
    const s = sched.segs[lo];
    if (s.kind === 'hold') return { x: s.x, z: s.z, yaw: s.yaw, walking: false, stop: true, mode: s.mode };
    const f = Math.min(1, Math.max(0, (u - s.start) / s.dur));
    return { x: s.ax + (s.bx - s.ax) * f, z: s.az + (s.bz - s.az) * f, yaw: s.yaw, walking: true, stop: false, mode: 'walk', speed: s.speed };
  }

  // ---------------------------------------------------------------- actions
  // Every action is a small pure function `(t, ph, info, ctx) -> partial channels`:
  //   t   seconds spent in THIS action (starts at 0 when the action begins; ctx.now is scene time)
  //   ph  stable per-character phase offset
  //   info the actor entry passed to W.direct (id, mood, ...)
  //   ctx { id, look, rig, spirit, walking, speed, walkPhase, now }
  // Missing channels fall back to REST_POSE, so adding a new action only means describing what moves.
  // attachCast crossfades from the current pose into the new action over `blend` seconds (no snapping), and
  // walk/stop transitions use the same mixer. Register project actions through `actions: { name: fn | { fn, blend } }`
  // in the attachCast config (scene actions override defaults with the same name).
  // Full channel set: root (bob / lean / roll / spin / squash), head 3-axis, arms 3-axis, legs 3-axis.
  // Conventions (character faces +Z): armX negative = raise forward/up; armLz negative / armRz positive = raise out sideways;
  // armLy/armRy twist the arm. legL/legR X negative = raise forward, positive = swing back; legLz negative / legRz positive = open stance.
  // spin adds yaw (shortest-arc blended); squash +0.1 = 10% taller and 5% narrower.
  // `lean` / `twist` / `roll` bend the torso at the waist (legs stay planted); `bodyLean` / `bodyRoll` tilt the whole
  // body about the feet (falls, dodges). Upper limbs are two-segment chains: armL/R + elbowL/R, legL/R + kneeL/R.
  const POSE_KEYS = ['bob', 'bodyLean', 'bodyRoll', 'lean', 'twist', 'roll', 'spin', 'squash',
    'armLx', 'armLy', 'armLz', 'elbowL', 'elbowLy', 'elbowLz', 'wristLx', 'wristLy', 'wristLz',
    'armRx', 'armRy', 'armRz', 'elbowR', 'elbowRy', 'elbowRz', 'wristRx', 'wristRy', 'wristRz',
    'legL', 'legLy', 'legLz', 'kneeL', 'legR', 'legRy', 'legRz', 'kneeR', 'headX', 'headY', 'headZ'];
  const REST_POSE = {
    bob: 0.01, bodyLean: 0, bodyRoll: 0, lean: 0, twist: 0, roll: 0, spin: 0, squash: 0,
    armLx: 0, armLy: 0, armLz: -4, elbowL: 0, elbowLy: 0, elbowLz: 0, wristLx: 0, wristLy: 0, wristLz: 0,
    armRx: 0, armRy: 0, armRz: 4, elbowR: 0, elbowRy: 0, elbowRz: 0, wristRx: 0, wristRy: 0, wristRz: 0,
    legL: 0, legLy: 0, legLz: 0, kneeL: 0, legR: 0, legRy: 0, legRz: 0, kneeR: 0, headX: 0, headY: 0, headZ: 0
  };
  const EMPTY_ACTION = null, EMPTY_OBJECT = {};
  const act = (group, label, blend, fn, extra) => ({ fn, blend, group, label, ...(extra || {}) });
  const LOOP = (group, label, blend, fn, extra) => act(group, label, blend, fn, { loop: true, ...(extra || {}) });
  const ONE = (group, label, blend, dur, fn, extra) => act(group, label, blend, fn, { loop: false, dur, ...(extra || {}) });
  const easeUnit = u => { u = u < 0 ? 0 : u > 1 ? 1 : u; return u * u * (3 - 2 * u); };
  // Smooth 0 → 1 (in) → hold 1 → 0 (out) window used by one-shot actions so they always return to REST_POSE by `dur`.
  const envelope = (t, inT, holdT, outT) => {
    const end = inT + holdT + outT;
    if (t <= 0 || t >= end) return 0;
    if (t < inT) return easeUnit(t / inT);
    if (t < inT + holdT) return 1;
    return 1 - easeUnit((t - inT - holdT) / outT);
  };

  // Delayed version of envelope(): waits `start` seconds before ramping in, then holds and ramps out.
  const pulse = (t, start, inT, holdT, outT) => envelope(t - start, inT, holdT, outT);

  // Natural walk cycle (replaces the old penguin waddle): legs alternate around the hip, arms counter-swing with a
  // smaller amplitude, a soft vertical bounce at step frequency, near-zero roll and a slight forward lean with the
  // head kept level. Phase advances with distance travelled (`WALK_RATE` per world unit) so steps track real speed.
  const WALK_RATE = 11.5; // radians of cycle per world unit; one 2π cycle = two steps
  function walkPose(phase, spirit) {
    const s = Math.sin(phase), amp = spirit ? 17 : 24;
    const fwL = Math.max(0, -s), fwR = Math.max(0, s), bkL = Math.max(0, s), bkR = Math.max(0, -s);
    return {
      bob: 0.006 + 0.016 * (0.5 - 0.5 * Math.cos(phase * 2)),
      lean: 3.2 + 0.5 * Math.sin(phase * 2 + 0.5),
      roll: 0.25 * Math.sin(phase + 1.4), twist: 4 * s,
      armLx: -s * 20 - 4, armRx: s * 20 - 4, armLz: 9, armRz: -9,
      elbowL: spirit ? -18 : -14 - 18 * Math.max(0, s), elbowR: spirit ? -18 : -14 - 18 * Math.max(0, -s), elbowLz: 6, elbowRz: -6,
      legL: spirit ? 0 : s * amp, legR: spirit ? 0 : -s * amp,
      kneeL: spirit ? 0 : 6 + 24 * fwL + 9 * bkL, kneeR: spirit ? 0 : 6 + 24 * fwR + 9 * bkR,
      headX: -1.2, headY: 2.2 * Math.sin(phase), headZ: 0
    };
  }

  // ================================================================ ACTION LIBRARY
  // Everything Mira and Bram can perform. Actions are grouped for the Animation Lab; one-shot actions (`ONE`) carry a
  // duration and return to rest by the end, looping actions (`LOOP`) hold until another action starts.
  // Arm helpers. Character faces +Z; arms rest in an A-pose and `armDrop` lowers them ~34 deg.
  //   arm*Z positive/negative tucks that arm toward the body (left +, right -); opposite sign spreads it out.
  //   arm*X negative raises the upper arm forward/up; positive swings it back.
  //   elbow* negative bends the forearm forward/up; elbow*Z positive folds the LEFT forearm inward across the
  //   body, negative folds the RIGHT forearm inward. All gestures below were tuned against forward kinematics
  //   so sit/kneel/crouch/clasp hands land on the thighs, knees, chest or face instead of floating wide.
  const AL = (x, z, ex, ez, y = 0, ey = 0) => ({ armLx: x, armLy: y, armLz: z, elbowL: ex, elbowLy: ey, elbowLz: ez });
  const AR = (x, z, ex, ez, y = 0, ey = 0) => ({ armRx: x, armRy: y, armRz: z, elbowR: ex, elbowRy: ey, elbowRz: ez });
  const AB = (x, z, ex, ez, y = 0, ey = 0) => ({ ...AL(x, z, ex, ez, y, ey), ...AR(x, -z, ex, -ez, -y, -ey) });
  // Hand-on-hip arm (left); mirror the signs for the right arm.
  const HIP_L = { armLx: 8, armLy: 0, armLz: -4, elbowL: -12, elbowLy: 0, elbowLz: 64 };
  const HIP_R = { armRx: 8, armRy: 0, armRz: 4, elbowR: -12, elbowRy: 0, elbowRz: -64 };

  const DEFAULT_ACTIONS = {
    // ================================================================ AMBIENT
    idle: LOOP('Ambient', 'Idle', 0.42, (t, ph) => {
      const s = Math.sin(t * 0.9 + ph), h = Math.sin(t * 0.55 + ph);
      return {
        bob: 0.008 + 0.006 * Math.sin(t * 1.3 + ph), lean: 0.8 + 0.5 * Math.sin(t * 0.8 + ph), roll: 0.5 * Math.sin(t * 0.5 + ph), twist: 1.5 * h,
        kneeL: 2, kneeR: 2,
        armLx: -4 + 2 * s, armLz: 9, elbowL: -10 - 2 * s, elbowLz: 3,
        armRx: -4 - 2 * s, armRz: -9, elbowR: -10 + 2 * s, elbowRz: -3,
        headX: 1.5 * Math.sin(t * 0.7 + ph), headY: 10 * h, headZ: 0.8 * Math.sin(t * 0.52 + ph)
      };
    }),
    idle_look: LOOP('Ambient', 'Look around', 0.45, (t, ph) => {
      const s = Math.sin(t * 0.6 + ph), c = Math.cos(t * 0.45 + ph);
      return {
        bob: 0.008 + 0.005 * Math.sin(t * 1.1 + ph), lean: 1 + 0.8 * s, twist: 6 * c, roll: 0.8 * Math.sin(t * 0.4 + ph * 1.3),
        kneeL: 3, kneeR: 3, legL: -1.5, legR: 1.5, legLz: -3, legRz: 3,
        armLx: -4 + 1.5 * s, armLz: 9, elbowL: -10, elbowLz: 2,
        armRx: -4 - 1.5 * s, armRz: -9, elbowR: -10, elbowRz: -2,
        headX: 2 * Math.sin(t * 0.6 + ph), headY: 34 * s, headZ: 3 * Math.sin(t * 0.33 + ph)
      };
    }),
    patrol: LOOP('Ambient', 'Stand watch', 0.36, (t, ph) => {
      const s = Math.sin(t * 0.6 + ph), c = Math.sin(t * 1.1 + ph);
      return {
        ...AB(30, 20, -45, 20),
        bob: 0.006 + 0.004 * Math.sin(t * 1.3 + ph), lean: -2 + 0.6 * s, roll: 0.7 * c, twist: 6 * Math.sin(t * 0.3 + ph),
        kneeL: 4, kneeR: 4, legL: -2, legR: 2, legLz: -4, legRz: 4,
        headX: -2, headY: 26 * s, headZ: 1.5 * c
      };
    }),
    sit: LOOP('Ambient', 'Sit', 0.45, (t, ph) => {
      const sw = Math.sin(t * 0.8 + ph), lk = Math.sin(t * 0.45 + ph * 1.7);
      return {
        bob: -0.42 + 0.004 * Math.sin(t * 1.4 + ph), lean: 3 + 0.8 * Math.sin(t * 1.2 + ph), roll: 0.5 * Math.sin(t * 0.5 + ph), twist: 2 * lk,
        legL: -86, legR: -86, kneeL: 84, kneeR: 84, legLz: -8, legRz: 8,
        armLx: -8 + 1.0 * sw, armLy: 0, armLz: 20, elbowL: -72 + 1.5 * sw, elbowLy: 0, elbowLz: 40,
        wristLx: 0, wristLy: 116 + 2 * sw, wristLz: -12,
        armRx: -8 - 1.0 * sw, armRy: 0, armRz: -20, elbowR: -72 - 1.5 * sw, elbowRy: 0, elbowRz: -40,
        wristRx: 0, wristRy: -116 - 2 * sw, wristRz: 12,
        headX: 2 + 2 * Math.sin(t * 0.7 + ph), headY: 16 * lk, headZ: 1.5 * Math.sin(t * 0.5 + ph)
      };
    }),
    hover: LOOP('Ambient', 'Hover', 0.45, (t, ph) => {
      const s = Math.sin(t * 1.5 + ph), s2 = Math.sin(t * 1.9 + ph);
      return {
        bob: 0.20 + 0.07 * s, lean: -2 + 1.5 * Math.sin(t * 1.1 + ph), roll: 3.5 * Math.sin(t * 0.8 + ph), twist: 4 * Math.sin(t * 0.6 + ph),
        armLx: -14 + 6 * s2, armLz: -26, elbowL: -28 + 5 * s2, elbowLz: -10,
        armRx: -14 - 6 * s2, armRz: 26, elbowR: -28 - 5 * s2, elbowRz: 10,
        legL: -22 + 4 * Math.sin(t * 1.3 + ph), kneeL: 40 + 6 * s, legLz: -8,
        legR: -14 - 4 * Math.sin(t * 1.3 + ph), kneeR: 32 - 6 * s, legRz: 8,
        headX: -3, headY: 12 * Math.sin(t * 0.7 + ph), headZ: 2 * Math.sin(t * 0.9 + ph)
      };
    }),
    kneel: LOOP('Ambient', 'Kneel', 0.42, (t, ph) => {
      const s = Math.sin(t * 1.1 + ph), lk = Math.sin(t * 0.5 + ph);
      return {
        bob: -0.48 + 0.005 * Math.sin(t * 1.4 + ph), lean: 4 + 0.6 * s, roll: 0.4 * Math.sin(t * 0.5 + ph), twist: 2 * lk,
        legL: -6, legR: -6, kneeL: 96, kneeR: 96, legLz: -9, legRz: 9,
        armLx: -4 + 1.5 * s, armLz: 16, elbowL: -26 + 2 * s, elbowLz: 14,
        armRx: -4 - 1.5 * s, armRz: -16, elbowR: -26 - 2 * s, elbowRz: -14,
        headX: 4 + 1.5 * Math.sin(t * 0.6 + ph), headY: 12 * lk, headZ: 1.5 * Math.sin(t * 0.4 + ph)
      };
    }),
    crouch: LOOP('Ambient', 'Crouch', 0.38, (t, ph) => {
      const s = Math.sin(t * 1.8 + ph), lk = Math.sin(t * 0.8 + ph);
      return {
        bob: -0.34 + 0.006 * Math.sin(t * 2 + ph), legL: -55, legR: -55, kneeL: 100, kneeR: 100, legLz: -10, legRz: 10,
        lean: 18 + 0.8 * Math.sin(t * 1.4 + ph), roll: 0.8 * Math.sin(t * 0.9 + ph), twist: 3 * lk, headX: -12, headY: 14 * lk,
        armLx: -30 + 1.5 * s, armLz: 18, elbowL: -18 + 2 * s, elbowLz: 8,
        armRx: -30 - 1.5 * s, armRz: -18, elbowR: -18 - 2 * s, elbowRz: -8
      };
    }),
    think: LOOP('Social', 'Think', 0.4, (t, ph) => {
      const s = Math.sin(t * 1.6 + ph), s2 = Math.sin(t * 0.8 + ph * 1.3);
      return {
        bob: 0.006 + 0.004 * Math.sin(t * 1.2 + ph), lean: 2 + 0.6 * s, twist: -3 + 2 * s2, roll: 0.8 * s2,
        kneeL: 3, kneeR: 3, legL: -2, legR: 2, legLz: -3, legRz: 3,
        armLx: -20.7 + 1.2 * s2, armLy: 0, armLz: 20.5, elbowL: -42.3 + 1.5 * s2, elbowLy: 0, elbowLz: 91.3, wristLx: 0, wristLy: 0, wristLz: 0,
        armRx: -71.3 + 1.5 * s, armRy: 0, armRz: -49.8, elbowR: -79.8 - 2 * s, elbowRy: 0, elbowRz: -84.3, wristRx: 0, wristRy: 0, wristRz: 2 * s,
        headX: 6 + 2 * Math.sin(t * 0.9 + ph), headY: 8 * s2, headZ: 5 + 1.5 * s2
      };
    }),
    arms_crossed: LOOP('Ambient', 'Arms crossed', 0.4, (t, ph) => {
      const s = Math.sin(t * 1.1 + ph), lk = Math.sin(t * 0.5 + ph);
      return {
        bob: 0.008 + 0.005 * Math.sin(t * 1.1 + ph), lean: -2 + 0.5 * Math.sin(t * 0.7 + ph), roll: 0.6 * Math.sin(t * 0.45 + ph), twist: 2 * lk,
        kneeL: 3, kneeR: 3, legL: -2, legR: 2, legLz: -4, legRz: 4,
        armLx: -63.8 + 0.8 * s, armLy: 29.2, armLz: 43.1, elbowL: -44.5, elbowLy: 24.6, elbowLz: 46.3, wristLx: -28.5, wristLy: -40.5, wristLz: 37.5,
        armRx: -37.9 - 0.8 * s, armRy: -7.9, armRz: -32.5, elbowR: -13.9, elbowRy: -9.4, elbowRz: -68.8, wristRx: -18.6, wristRy: -25.5, wristRz: 16.3,
        headY: 14 * lk, headX: 0.5, headZ: 1 * Math.sin(t * 0.4 + ph)
      };
    }),
    hands_hips: LOOP('Ambient', 'Hands on hips', 0.4, (t, ph) => {
      const s = Math.sin(t * 1.0 + ph), lk = Math.sin(t * 0.5 + ph * 1.4);
      return {
        bob: 0.008 + 0.005 * Math.sin(t * 1.2 + ph), lean: -3 + 0.5 * Math.sin(t * 0.8 + ph), roll: 0.6 * Math.sin(t * 0.5 + ph), twist: 3 * lk,
        kneeL: 4, kneeR: 4, legL: -2, legR: 2, legLz: -5, legRz: 5,
        armLx: 8 + 1.5 * s, armLz: -4, elbowL: -12, elbowLz: 64 + 1.5 * s,
        armRx: 8 - 1.5 * s, armRz: 4, elbowR: -12, elbowRz: -64 - 1.5 * s,
        headY: 16 * lk, headZ: 1.5 * Math.sin(t * 0.7 + ph), headX: -1
      };
    }),

    // ================================================================ SOCIAL
    talk: LOOP('Social', 'Talk', 0.32, (t, ph) => {
      const a = Math.sin(t * 2.2 + ph), b = Math.sin(t * 1.7 + ph + 1.4), c = Math.sin(t * 1.1 + ph);
      return {
        bob: 0.008 + 0.004 * Math.sin(t * 4.2 + ph), lean: 2 + 1.0 * Math.sin(t * 1.4 + ph), roll: 1.0 * Math.sin(t * 0.9 + ph), twist: 4 * c,
        kneeL: 3, kneeR: 3, legL: -2, legR: 2, legLz: -3, legRz: 3,
        headX: 2 + 2 * Math.sin(t * 2.4 + ph), headY: 8 * Math.sin(t * 1.1 + ph * 1.4), headZ: 2 * Math.sin(t * 1.5 + ph),
        armLx: -15.3 + 2.2 * b, armLy: 0, armLz: 12.9 + 0.8 * c, elbowL: -64.1 + 4 * c, elbowLy: 0, elbowLz: 62.1, wristLx: 4 * a, wristLy: 0, wristLz: 0,
        armRx: -30.2 + 4.5 * a, armRy: 0, armRz: -15.3 + 1.2 * b, elbowR: -69.9 + 5 * b, elbowRy: 0, elbowRz: -60.9 + 2 * a, wristRx: -6 * a, wristRy: 0, wristRz: 0
      };
    }),
    listen: LOOP('Social', 'Listen', 0.36, (t, ph) => {
      const s = Math.sin(t * 1.4 + ph), b = Math.sin(t * 0.55 + ph);
      return {
        ...HIP_L,
        bob: 0.008 + 0.004 * Math.sin(t * 1.2 + ph), lean: 4 + 1.2 * Math.sin(t * 1.2 + ph), roll: 1.5, twist: -4 + 2 * Math.sin(t * 0.7 + ph),
        kneeL: 3, kneeR: 3, legL: -2, legR: 2, legLz: -3, legRz: 3,
        headX: 2 + 1.5 * Math.sin(t * 2.2 + ph), headY: -10 + 5 * b, headZ: 9,
        armRx: -145.2 + 1.5 * s, armRy: 0, armRz: 5.2 + 1.2 * Math.sin(t * 0.8 + ph), elbowR: -105.7, elbowRy: 0, elbowRz: -89.2,
        wristRx: 0, wristRy: 0, wristRz: 4 * s
      };
    }),
    nod: ONE('Social', 'Nod', 0.24, 1.3, t => {
      const e = envelope(t, 0.2, 0.4, 0.7);
      return {
        ...AB(-4, 9, -10, 2),
        bob: 0.008 + 0.004 * Math.sin(t * 4), lean: 1 + 2 * e, kneeL: 2, kneeR: 2,
        headX: 2 + 14 * e * (0.5 - 0.5 * Math.cos(t * 8)), headY: 2
      };
    }),
    shake_head: ONE('Social', 'Shake head', 0.24, 1.35, t => {
      const e = envelope(t, 0.2, 0.3, 0.8);
      return {
        ...AB(-4, 9, -10, 2),
        bob: 0.008, lean: 0.5, kneeL: 2, kneeR: 2,
        headY: 28 * e * Math.sin(t * 9), headZ: 3 * e * Math.sin(t * 9 + 0.6), headX: 1
      };
    }),
    shrug: ONE('Social', 'Shrug', 0.26, 1.35, t => {
      const e = envelope(t, 0.25, 0.45, 0.55);
      return {
        armLx: -12 * e, armLy: 0, armLz: -4 + 6 * e, elbowL: -88 * e, elbowLy: 0, elbowLz: 18 * e,
        armRx: -12 * e, armRy: 0, armRz: 4 - 6 * e, elbowR: -88 * e, elbowRy: 0, elbowRz: -18 * e,
        headZ: 8 * e, headX: -3 * e, headY: 4 * e * Math.sin(t * 3), lean: -2 * e, squash: 0.028 * e,
        bob: 0.01 - 0.004 * e, kneeL: 2 + 4 * e, kneeR: 2 + 4 * e
      };
    }),
    wave: ONE('Social', 'Wave', 0.3, 2.7, t => {
      const e = envelope(t, 0.32, 1.45, 0.93), w = Math.sin(t * 8.5), w2 = Math.sin(t * 3.2);
      return {
        armRx: -6 * e, armRy: 0, armRz: 4 + 74 * e + 2 * e * w2, elbowR: -4 * e, elbowRy: 0, elbowRz: 93 * e + 3 * e * w2,
        wristRx: 0, wristRy: 0, wristRz: 22 * e * w,
        armLx: -4 * e, armLy: 0, armLz: -4 + 13 * e, elbowL: -10 * e, elbowLy: 0, elbowLz: 3 * e,
        bob: 0.008 + 0.006 * e * Math.abs(Math.sin(t * 4.5)), lean: -1 * e, twist: -3 * e, roll: -1.5 * e,
        headZ: -5 * e, headY: -8 * e, headX: -1 * e, kneeL: 2, kneeR: 2
      };
    }),
    beckon: LOOP('Social', 'Beckon', 0.34, (t, ph) => {
      const w = Math.sin(t * 6 + ph), curl = 0.5 + 0.5 * w, b = Math.sin(t * 1.2 + ph);
      return {
        ...HIP_L,
        bob: 0.008 + 0.004 * Math.sin(t * 6 + ph), lean: 4 + 1 * b, twist: 3 * b, roll: 0.8 * b, headX: 2, headY: -5 + 3 * b, headZ: -2,
        kneeL: 3, kneeR: 3, legL: -2, legR: 2, legLz: -3, legRz: 3,
        armRx: -34.5 + 2 * curl, armRy: 0, armRz: -14.6, elbowR: -67.9 + 14 * curl, elbowRy: 0, elbowRz: -62.4 + 6 * curl,
        wristRx: -5 + 38 * curl, wristRy: 0, wristRz: 0
      };
    }),
    point: LOOP('Social', 'Point', 0.36, (t, ph) => {
      const s = Math.sin(t * 2 + ph);
      return {
        ...HIP_L,
        bob: 0.008 + 0.005 * Math.sin(t * 1.3 + ph), lean: 3 + 1 * Math.sin(t * 1.6 + ph), twist: 4, roll: 1, headX: -1, headY: -5,
        kneeL: 4, kneeR: 4, legL: -4, legR: 2, legLz: -6, legRz: 6,
        armRx: -95 + 2 * s, armRz: -20, elbowR: 8 + 2 * s, elbowRz: -20
      };
    }),
    salute: ONE('Social', 'Salute', 0.26, 1.95, t => {
      const e = envelope(t, 0.32, 0.95, 0.55);
      return {
        armRx: -150 * e, armRy: 0, armRz: 4 - 19.5 * e, elbowR: 3.8 * e, elbowRy: 0, elbowRz: -105.1 * e,
        wristRx: 0, wristRy: 0, wristRz: 0,
        armLx: -4 * e, armLy: 0, armLz: -4 + 13 * e, elbowL: -10 * e, elbowLy: 0, elbowLz: 3 * e,
        lean: -1 * e, twist: -3 * e, headX: -3 * e, headZ: -2 * e, bob: 0.008 + 0.004 * e, squash: 0.015 * e, kneeL: 2 + 2 * e, kneeR: 2 + 2 * e
      };
    }),
    bow: ONE('Social', 'Bow', 0.3, 2.1, t => {
      const e = envelope(t, 0.45, 0.8, 0.7);
      return {
        lean: 34 * e, twist: 5 * e, headX: 8 * e, bob: 0.008 - 0.012 * e,
        legL: -6 * e, legR: -6 * e, kneeL: 2 + 10 * e, kneeR: 2 + 10 * e, legLz: -4 * e, legRz: 4 * e,
        armLx: 10 * e, armLy: 0, armLz: 10 * e, elbowL: -16 * e, elbowLz: 8 * e,
        armRx: -20 * e, armRy: 0, armRz: -30 * e, elbowR: -75 * e, elbowRz: -100 * e
      };
    }),
    curtsey: ONE('Social', 'Curtsey', 0.3, 2.25, t => {
      const e = envelope(t, 0.42, 0.95, 0.7);
      return {
        lean: 10 * e, twist: -6 * e, roll: -2 * e, headX: 12 * e, headY: -4 * e, bob: 0.008 - 0.055 * e, squash: -0.02 * e,
        legL: -14 * e, kneeL: 2 + 28 * e, legLz: -3 * e, legR: 14 * e, kneeR: 2 + 24 * e, legRz: 4 * e,
        armLx: -6 * e, armLy: 0, armLz: -12 * e, elbowL: -22 * e, elbowLz: 5 * e,
        armRx: -20 * e, armRy: 0, armRz: -30 * e, elbowR: -75 * e, elbowRz: -100 * e
      };
    }),
    offer: LOOP('Social', 'Offer hand', 0.36, (t, ph) => {
      const s = Math.sin(t * 2.2 + ph), b = Math.sin(t * 1.4 + ph);
      return {
        ...HIP_L,
        bob: 0.008 + 0.004 * Math.sin(t * 1.8 + ph), lean: 6 + 1.2 * Math.sin(t * 1.5 + ph), twist: 3 * s, roll: 0.8 * b, headX: 3, headY: 4 * b,
        kneeL: 4, kneeR: 4, legL: -3, legR: 2, legLz: -4, legRz: 4,
        armRx: -65 + 3 * s, armRz: -16, armRy: 12, elbowR: -10 + 3 * s, elbowRz: -30
      };
    }),
    flirt: LOOP('Social', 'Flirt', 0.42, (t, ph) => {
      const s = Math.sin(t * 1.6 + ph), c = Math.sin(t * 1.1 + ph), b = Math.sin(t * 2.2 + ph);
      return {
        ...HIP_L,
        bob: 0.008 + 0.006 * b, lean: 6 + 2 * s, roll: 4 * c, twist: 7 * Math.sin(t * 0.9 + ph),
        kneeL: 5 + 2 * s, kneeR: 5 - 2 * s, legL: -4, legR: 3, legLz: -5, legRz: 5,
        armRx: -135 + 3 * Math.sin(t * 1.3 + ph), armRz: -10, elbowR: -100 + 4 * s, elbowRz: -85 + 4 * c,
        headX: -3, headY: 6 * c, headZ: 7 * Math.sin(t * 1.1 + ph + 0.5)
      };
    }),
    help: LOOP('Social', 'Help', 0.36, (t, ph) => {
      const s = Math.sin(t * 2 + ph), b = Math.sin(t * 1.6 + ph);
      return {
        bob: 0.006 + 0.005 * b, lean: 12 + 2 * b, twist: 4 * s, headX: 4, headY: 4 * Math.sin(t * 0.8 + ph),
        kneeL: 9, kneeR: 9, legL: -6, legR: -6, legLz: -4, legRz: 4,
        armLx: -50 + 4 * s, armLz: 16, elbowL: 4 * s, elbowLz: 15,
        armRx: -50 - 4 * s, armRz: -16, elbowR: -4 * s, elbowRz: -15
      };
    }),
    threaten: LOOP('Social', 'Threaten', 0.3, (t, ph) => {
      const w = Math.sin(t * 4 + ph), b = Math.sin(t * 6.5 + ph);
      return {
        ...HIP_L,
        bob: 0.008 + 0.006 * Math.abs(w), lean: 10 + 2 * w, twist: -4 + 4 * w, roll: 1.2 * Math.sin(t * 2 + ph), headX: 3, headY: -4,
        kneeL: 10, kneeR: 10, legL: -9, legR: 7, legLz: -9, legRz: 9,
        armRx: -52 + 4 * w, armRz: -22, elbowR: -100 - 12 * b, elbowRz: -55
      };
    }),
    accuse: LOOP('Social', 'Accuse', 0.32, (t, ph) => {
      const jab = 0.5 + 0.5 * Math.sin(t * 4.2 + ph);
      return {
        ...HIP_L,
        bob: 0.008 + 0.005 * jab, lean: 6 + 4 * jab, twist: -4 - 4 * jab, roll: 1.5, headX: -1, headY: -5,
        kneeL: 8, kneeR: 8, legL: -9, legR: 7, legLz: -8, legRz: 8,
        armRx: -92 - 8 * jab, armRz: -20, elbowR: 10 - 8 * jab, elbowRz: -20
      };
    }),
    confess: LOOP('Social', 'Confess', 0.45, (t, ph) => {
      const s = Math.sin(t * 1.8 + ph);
      return {
        bob: -0.48 + 0.005 * Math.sin(t * 1.6 + ph), legL: -6, legR: -6, kneeL: 96, kneeR: 96, legLz: -9, legRz: 9,
        lean: 9 + 1.5 * Math.sin(t * 1.2 + ph), twist: 2 * s, headX: 16 + 2 * Math.sin(t * 1.8 + ph), headY: 3 * Math.sin(t * 0.8 + ph), headZ: 1.5 * s,
        armLx: -30 + 4 * s, armLz: 20, elbowL: -50 - 5 * s, elbowLz: 100,
        armRx: -30 - 4 * s, armRz: -20, elbowR: -50 + 5 * s, elbowRz: -100
      };
    }),
    cheer: LOOP('Social', 'Cheer', 0.32, (t, ph) => {
      const w = Math.sin(t * 5 + ph), hop = Math.abs(Math.sin(t * 4 + ph)), air = hop;
      return {
        bob: 0.015 + 0.05 * air, squash: -0.035 * (1 - air) + 0.03 * air, lean: -4, roll: 2 * Math.sin(t * 2.5 + ph), twist: 4 * Math.sin(t * 2 + ph),
        headX: -8, headY: 6 * Math.sin(t * 2 + ph),
        legL: -10 * air, legR: -10 * air, kneeL: 8 + 22 * air, kneeR: 8 + 22 * air, legLz: -8, legRz: 8,
        armLx: -152 + 8 * w, armLz: 2, elbowL: -58 + 10 * Math.sin(t * 5 + ph + 0.6), elbowLz: 38,
        armRx: -152 - 8 * w, armRz: -2, elbowR: -58 - 10 * Math.sin(t * 5 + ph + 0.6), elbowRz: -38
      };
    }),
    clap: LOOP('Social', 'Clap', 0.3, (t, ph) => {
      const c = 0.5 + 0.5 * Math.sin(t * 14 + ph), b = Math.sin(t * 1.5 + ph);
      return {
        bob: 0.008 + 0.006 * c, lean: 2, twist: 1.5 * b, headX: -2, headY: 3 * b, headZ: 1.5 * b,
        kneeL: 4, kneeR: 4, legL: -2, legR: 2, legLz: -3, legRz: 3,
        armLx: -43 + 12.2 * c, armLy: 0, armLz: 6.1 + 18.1 * c, elbowL: -34.7 - 12.3 * c, elbowLy: 0, elbowLz: 108.4 - 8.7 * c,
        wristLx: 52.2 - 16.2 * c, wristLy: 177.8 - 9.3 * c, wristLz: 1.5 - 1.6 * c,
        armRx: -43 + 12.2 * c, armRy: 0, armRz: -6.1 - 18.1 * c, elbowR: -34.7 - 12.3 * c, elbowRy: 0, elbowRz: -108.4 + 8.7 * c,
        wristRx: 52.2 - 16.2 * c, wristRy: -177.8 + 9.3 * c, wristRz: -1.5 + 1.6 * c
      };
    }),
    laugh: LOOP('Social', 'Laugh', 0.32, (t, ph) => {
      const w = Math.sin(t * 8 + ph), a = Math.abs(w);
      return {
        lean: -5 + 4 * a, roll: 1.5 * Math.sin(t * 4 + ph), twist: 2 * Math.sin(t * 4 + ph),
        bob: 0.006 + 0.022 * a, squash: 0.018 * a, kneeL: 5 + 4 * a, kneeR: 5 + 4 * a, legL: -4, legR: -4, legLz: -3, legRz: 3,
        headX: -9 + 6 * a, headY: 4 * Math.sin(t * 2 + ph), headZ: 3 * Math.sin(t * 4 + ph),
        armLx: -10 + 2 * w, armLz: 20, elbowL: -52 + 3 * a, elbowLz: 55,
        armRx: -10 - 2 * w, armRz: -20, elbowR: -52 - 3 * a, elbowRz: -55
      };
    }),
    cry: LOOP('Social', 'Cry', 0.42, (t, ph) => {
      const sob = Math.sin(t * 7 + ph), sh = Math.abs(sob), s5 = Math.sin(t * 5 + ph), s4 = Math.sin(t * 4 + ph), s8 = Math.sin(t * 8 + ph);
      return {
        bob: 0.004 + 0.011 * sh, lean: 8 + 2 * Math.sin(t * 3.5 + ph) + 1.5 * sh, roll: 1.2 * Math.sin(t * 1.5 + ph), squash: -0.018 * sh,
        kneeL: 8 + 2 * sh, kneeR: 8 + 2 * sh, legL: -8, legR: -8, legLz: -3, legRz: 3,
        armLx: -134.5 + 1.5 * s5, armLy: 0, armLz: 0.7, elbowL: -44.7 - 2 * s8, elbowLy: 0, elbowLz: 94.3,
        wristLx: -3.6 + 2 * s8, wristLy: 0, wristLz: -2 + 2 * s4,
        armRx: -120.8 - 1.5 * s5, armRy: 0, armRz: -12.6, elbowR: -62.1 - 2 * s8, elbowRy: 0, elbowRz: -83.7,
        wristRx: 0, wristRy: 0, wristRz: 0.2 + 2 * Math.sin(t * 8 + ph + 0.4),
        headX: 15 + 3 * sob, headY: 4 * Math.sin(t * 0.8 + ph), headZ: 2 * Math.sin(t * 3.5 + ph)
      };
    }),
    plead: LOOP('Social', 'Plead', 0.38, (t, ph) => {
      const w = Math.sin(t * 2.8 + ph), w2 = Math.sin(t * 1.8 + ph), b2 = Math.sin(t * 2.2 + ph);
      return {
        bob: 0.008 + 0.005 * w, lean: 8 + 2 * w2, twist: 2 * w, roll: 1 * w2,
        headX: 3 + 2 * b2, headY: 4 * Math.sin(t * 0.9 + ph), headZ: 3 * Math.sin(t * 1.3 + ph),
        kneeL: 10, kneeR: 10, legL: -6, legR: -6, legLz: -3, legRz: 3,
        armLx: -30.8 + 1.2 * w, armLy: 0, armLz: 24.2, elbowL: -47 - 2 * w, elbowLy: 0, elbowLz: 99.7 + 1 * w,
        wristLx: 36 + 1.5 * w, wristLy: 168.5 + 2 * w, wristLz: -0.1,
        armRx: -30.8 + 1.2 * w, armRy: 0, armRz: -24.2, elbowR: -47 - 2 * w, elbowRy: 0, elbowRz: -99.7 - 1 * w,
        wristRx: 36 + 1.5 * w, wristRy: -168.5 - 2 * w, wristRz: 0.1
      };
    }),
    toast: LOOP('Social', 'Raise a toast', 0.36, (t, ph) => {
      const s = Math.sin(t * 2 + ph), b = Math.sin(t * 1.6 + ph);
      return {
        ...HIP_L,
        bob: 0.008 + 0.005 * b, lean: -4 + 1 * b, roll: 1 * b, twist: 4 * Math.sin(t * 1.4 + ph),
        headX: -6, headY: 5 * Math.sin(t * 0.8 + ph), headZ: -3,
        kneeL: 3, kneeR: 3, legL: -2, legR: 2, legLz: -3, legRz: 3,
        armRx: -12 + 2 * s, armRy: 0, armRz: 78 + 3 * Math.sin(t * 1.8 + ph), elbowR: -8, elbowRy: 0, elbowRz: 96 + 4 * s,
        wristRx: 0, wristRy: 0, wristRz: 4 * Math.sin(t * 3 + ph)
      };
    }, { props: ['goblet'] }),
    drink: LOOP('Social', 'Drink', 0.36, (t, ph) => {
      const s = Math.sin(t * 1.4 + ph), b = Math.sin(t * 1.0 + ph);
      return {
        ...HIP_L,
        bob: 0.008 + 0.004 * b, lean: -2, twist: 2 * s, headX: -8 + 2 * Math.sin(t * 1.8 + ph), headY: 3 * Math.sin(t * 0.5 + ph), headZ: -2,
        kneeL: 3, kneeR: 3, legL: -2, legR: 2, legLz: -3, legRz: 3,
        armRx: -69.6 + 2 * s, armRy: 22.4, armRz: -28.4, elbowR: -3.8, elbowRy: 20.4, elbowRz: -122.4 + 1.5 * s,
        wristRx: 33.6 + 3 * s, wristRy: -84.9, wristRz: 7.4
      };
    }, { props: ['mug'] }),
    shiver: LOOP('Social', 'Shiver', 0.3, (t, ph) => {
      const j = Math.sin(t * 18 + ph), j2 = Math.sin(t * 16 + ph);
      return {
        bob: 0.002 + 0.004 * Math.abs(j2), roll: 1.2 * j, twist: 2 * j2, headY: 2 * j, headX: 5, lean: 6, squash: -0.02,
        kneeL: 12, kneeR: 12, legL: -6, legR: -6, legLz: 2, legRz: -2,
        armLx: -20 + 1.5 * j, armLz: 12, elbowL: -45 + 2 * j, elbowLz: 100,
        armRx: -20 - 1.5 * j, armRz: -12, elbowR: -45 - 2 * j, elbowRz: -100
      };
    }),
    taunt: LOOP('Social', 'Taunt', 0.3, (t, ph) => {
      const w = Math.sin(t * 5 + ph), curl = 0.5 + 0.5 * w, w2 = Math.sin(t * 5 + ph + 1.6), curl2 = 0.5 + 0.5 * w2, b = Math.sin(t * 2.5 + ph), bounce = Math.abs(Math.sin(t * 5 + ph));
      return {
        bob: 0.006 + 0.012 * bounce, lean: 8 + 3 * b, twist: 4 * Math.sin(t * 2 + ph), roll: 2 * b,
        headX: -2 + 2 * b, headY: 8 * Math.sin(t * 1.2 + ph), headZ: 5 * Math.sin(t * 1.2 + ph + 0.5),
        kneeL: 9, kneeR: 9, legL: -6, legR: -6, legLz: -8, legRz: 8,
        armLx: -34.5, armLy: 0, armLz: 14.6, elbowL: -67.9 + 14 * curl, elbowLy: 0, elbowLz: 62.4 + 6 * curl,
        wristLx: -5 + 38 * curl, wristLy: 0, wristLz: 0,
        armRx: -34.5, armRy: 0, armRz: -14.6, elbowR: -67.9 + 14 * curl2, elbowRy: 0, elbowRz: -62.4 - 6 * curl2,
        wristRx: -5 + 38 * curl2, wristRy: 0, wristRz: 0
      };
    }),
    flex: LOOP('Social', 'Flex', 0.36, (t, ph) => {
      const w = Math.sin(t * 4 + ph), b = Math.abs(w), s = Math.sin(t * 1.8 + ph);
      return {
        bob: 0.008 + 0.006 * b, lean: -5 + 1 * Math.sin(t * 2 + ph), roll: 1.5 * s, twist: 3 * s,
        headX: -2, headY: 5 * Math.sin(t * 1.5 + ph), squash: 0.01 * b,
        kneeL: 6, kneeR: 6, legL: -4, legR: 4, legLz: -8, legRz: 8,
        armLx: -8 + 1.5 * w, armLy: 0, armLz: -76 - 3 * b, elbowL: -10, elbowLy: 0, elbowLz: -100 - 5 * b, wristLx: 0, wristLy: 0, wristLz: 0,
        armRx: -8 - 1.5 * w, armRy: 0, armRz: 76 + 3 * b, elbowR: -10, elbowRy: 0, elbowRz: 100 + 5 * b, wristRx: 0, wristRy: 0, wristRz: 0
      };
    }),
    sneeze: ONE('Social', 'Sneeze', 0.2, 1.5, t => {
      const up = pulse(t, 0.24, 0.24, 0.10, 0.20), down = pulse(t, 0.50, 0.12, 0.08, 0.60);
      const a = Math.min(1, up + down);
      return {
        ...HIP_L,
        headX: -18 * up + 26 * down, headY: 3 * down, headZ: 2 * up,
        lean: -7 * up + 20 * down, twist: 4 * down, roll: 1.5 * down,
        bob: 0.008 + 0.006 * up - 0.032 * down, squash: 0.035 * up - 0.03 * down,
        kneeL: 2 + 6 * up + 12 * down, kneeR: 2 + 6 * up + 12 * down, legL: -3 * up - 9 * down, legR: -3 * up - 9 * down, legLz: -3 * a, legRz: 3 * a,
        armRx: -104.3 * a - 10 * down + 4 * up, armRy: -38.7 * a, armRz: -29.7 * a, elbowR: -107.1 * a + 22 * down - 4 * up, elbowRy: -19.3 * a, elbowRz: -38.7 * a + 10 * down,
        wristRx: -31.1 * a + 8 * down, wristRy: 49.7 * a, wristRz: -55.1 * a
      };
    }, { props: ['rag'] }),
    stretch: ONE('Social', 'Stretch', 0.35, 3.25, t => {
      const seg = (a, b) => easeUnit(Math.min(1, Math.max(0, (t - a) / (b - a))));
      const wUp = seg(0, 0.45) * (1 - seg(0.95, 1.35));
      const wFold = seg(0.95, 1.35) * (1 - seg(1.72, 2.05));
      const wL = seg(2.05, 2.35) * (1 - seg(2.38, 2.55));
      const wR = seg(2.38, 2.65) * (1 - seg(2.65, 2.98));
      const sum = wUp + wFold + wL + wR, base = Math.max(0, 1 - sum);
      const armZ = base * 9 + wUp * 4 + wFold * 4 + wL * 9 + wR * 4;
      const armRX = base * 9 + wUp * 4 + wFold * 4 + wL * 4 + wR * 9;
      return {
        bob: 0.008 * base + 0.008 * (sum - base) + 0.028 * wUp - 0.338 * wFold + 0.004 * (wL + wR),
        squash: 0.045 * wUp - 0.03 * wFold,
        lean: -7 * wUp + 76 * wFold,
        roll: 17 * wL - 17 * wR,
        twist: 0,
        headX: -9 * wUp + 4 * wFold, headZ: -4 * wL + 4 * wR,
        legL: -52 * wFold, legR: -52 * wFold, kneeL: 2 + 98 * wFold, kneeR: 2 + 98 * wFold, legLz: -6 * wFold, legRz: 6 * wFold,
        armLx: -4 * base - 158 * wUp - 78 * wFold - 4 * wL - 158 * wR, armLy: 0, armLz: armZ,
        elbowL: -10 * base - 8 * wUp - 4 * wFold - 10 * wL - 8 * wR, elbowLy: 0, elbowLz: 8 * wFold,
        wristLx: 0, wristLy: 0, wristLz: 0,
        armRx: -4 * base - 158 * wUp - 78 * wFold - 158 * wL - 4 * wR, armRy: 0, armRz: -armRX,
        elbowR: -10 * base - 8 * wUp - 4 * wFold - 8 * wL - 10 * wR, elbowRy: 0, elbowRz: -8 * wFold,
        wristRx: 0, wristRy: 0, wristRz: 0
      };
    }),
    yawn: ONE('Social', 'Yawn', 0.3, 2.4, t => {
      const e = envelope(t, 0.4, 1.0, 0.65), w = Math.sin(t * 1.8);
      return {
        armRx: -104.3 * e, armRy: -38.7 * e, armRz: -29.7 * e, elbowR: -107.1 * e, elbowRy: -19.3 * e, elbowRz: -38.7 * e,
        wristRx: -31.1 * e, wristRy: 49.7 * e, wristRz: -55.1 * e,
        armLx: -12 * e, armLy: 0, armLz: -4 - 91 * e, elbowL: -10 * e, elbowLy: 0, elbowLz: -25 * e, wristLx: 0, wristLy: 0, wristLz: 0,
        headX: -14 * e + 2 * Math.sin(t * 3) * e, headY: 6 * Math.sin(t * 1.1) * e, headZ: 2 * Math.sin(t * 1.5) * e,
        lean: -6 * e, twist: 4 * e, roll: 1.5 * w * e, squash: 0.03 * e + 0.008 * Math.sin(t * 3) * e,
        bob: 0.008 + 0.012 * e + 0.004 * Math.sin(t * 2), kneeL: 2 + 3 * e, kneeR: 2 + 3 * e, legL: -2 * e, legR: 2 * e, legLz: -3 * e, legRz: 3 * e
      };
    }),
    serve: LOOP('Work', 'Serve tray', 0.38, (t, ph) => {
      const a = Math.sin(t * 1.3 + ph), b = Math.sin(t * 1.5 + ph), lk = Math.sin(t * 0.6 + ph);
      return {
        bob: 0.008 + 0.006 * Math.sin(t * 1.5 + ph), lean: 2, roll: 0.8 * b, twist: 3 * lk,
        kneeL: 4, kneeR: 4, legL: -3, legR: 3, legLz: -4, legRz: 4,
        armLx: -28.9 + 1.2 * a, armLy: -35.2, armLz: 1.6, elbowL: -20.6 + 1.5 * b, elbowLy: -14.8, elbowLz: 52, wristLx: 27.8, wristLy: -68.2, wristLz: 36.1,
        armRx: -24.5 - 1.2 * a, armRy: -30.5, armRz: -14.2, elbowR: -88.1 - 1.5 * b, elbowRy: 19.1, elbowRz: 0.7, wristRx: 42.1, wristRy: 63.7, wristRz: -49.3,
        headX: 3, headY: 10 + 16 * lk, headZ: 1.5 * lk
      };
    }, { props: ['tray'] }),
    work: LOOP('Work', 'Wipe tankards', 0.38, (t, ph) => {
      const w = Math.sin(t * 4.2 + ph), c = Math.cos(t * 4.2 + ph), b = Math.sin(t * 1.3 + ph);
      return {
        bob: 0.008 + 0.004 * Math.abs(w), lean: 6 + 1 * b, roll: 0.6 * b, twist: 3 * c,
        kneeL: 4, kneeR: 4, legL: -3, legR: 3, legLz: -3, legRz: 3,
        headX: 14, headY: 5 + 5 * Math.sin(t * 0.7 + ph),
        armLx: -31.1 + 1 * c, armLy: 3.6, armLz: 19.7, elbowL: -65.6 + 1.5 * w, elbowLy: -29.9, elbowLz: 42.3 + 2 * w, wristLx: -79.5, wristLy: 23.6, wristLz: 40.7,
        armRx: -36.4 + 4 * w, armRy: 21.9, armRz: -20.7 + 4 * c, elbowR: -58.1 + 6 * c, elbowRy: -25.9, elbowRz: -81.2 + 6 * w, wristRx: -87.3 + 5 * w, wristRy: -31.1, wristRz: -10.6 + 4 * c
      };
    }, { props: ['mugL', 'rag'] }),
    stir: LOOP('Work', 'Stir cauldron', 0.36, (t, ph) => {
      const a = t * 2.6 + ph, s = Math.sin(a), c = Math.cos(a);
      return {
        bob: -0.07 + 0.008 * Math.abs(s), lean: 20 + 2 * s, twist: 7 * c, roll: 2 * c,
        kneeL: 22, kneeR: 18, legL: -12, legR: 10, legLz: -6, legRz: 8,
        headX: 16, headY: 6 * c, headZ: 2 * s,
        ...HIP_L,
        armRx: -42.7 + 5 * s, armRy: -37, armRz: -6 + 6 * c, elbowR: -62.6 + 6 * c, elbowRy: -21.3, elbowRz: -59.9 + 10 * s,
        wristRx: -73.7 + 6 * s, wristRy: -6.8, wristRz: 34.9 + 8 * c
      };
    }, { props: ['ladle'] }),
    pour: LOOP('Work', 'Pour drinks', 0.36, (t, ph) => {
      const tilt = 0.5 + 0.5 * Math.sin(t * 1.8 + ph), s = Math.sin(t * 1.8 + ph);
      return {
        bob: 0.008 + 0.004 * Math.sin(t * 3.6 + ph), lean: 8 + 2 * tilt, twist: 4 - 3 * tilt, roll: 1.2 * s, headX: 12 + 2 * tilt,
        kneeL: 8, kneeR: 8, legL: -4, legR: -4, legLz: -4, legRz: 4,
        armRx: -78.9 - 2 * tilt, armRy: 38.9, armRz: 33.9 - 2 * tilt, elbowR: -136.2, elbowRy: -27.3, elbowRz: -152.4 + 2 * tilt,
        wristRx: -72 - 9 * tilt, wristRy: 156 + 4 * tilt, wristRz: 84,
        armLx: -33.1 + 1.5 * tilt, armLy: -3.1, armLz: 26, elbowL: -52.2 + 1.5 * s, elbowLy: 3.3, elbowLz: 18.7,
        wristLx: -75.7, wristLy: 0.4, wristLz: 52.5
      };
    }, { props: ['bottle', 'mugL'] }),
    wipe_table: LOOP('Work', 'Wipe table', 0.38, (t, ph) => {
      const a = t * 4.6 + ph, sx = Math.sin(a), cx = Math.cos(a);
      return {
        bob: -0.06 + 0.006 * Math.abs(sx), lean: 28 + 2 * Math.sin(a + 0.8), twist: 5 * cx, roll: 2 * sx, headX: 12 + 2 * sx, headY: 6 * cx,
        kneeL: 22, kneeR: 18, legL: -12, legR: -10, legLz: -8, legRz: 8,
        armRx: -47.3 + 5 * sx, armRy: 8.8, armRz: -10.6 + 5 * cx, elbowR: 4.9 + 4 * cx, elbowRy: 13.1, elbowRz: -52.6 + 6 * sx,
        wristRx: 71.5 + 5 * sx, wristRy: -75.3 + 4 * cx, wristRz: 31.5,
        armLx: -38.6 + 2 * cx, armLy: 5.6, armLz: 1 + 2 * sx, elbowL: -20.2 - 2 * cx, elbowLy: -14.5, elbowLz: 50.4,
        wristLx: 33.9 + 3 * sx, wristLy: 88.6, wristLz: -12.4 + 2 * cx
      };
    }, { props: ['rag', 'ragL'] }),
    sweep: LOOP('Work', 'Sweep floor', 0.36, (t, ph) => {
      const a = t * 2.4 + ph, s = Math.sin(a), c = Math.cos(a);
      return {
        bob: -0.05 + 0.01 * Math.abs(s), lean: 24 + 2 * s, twist: 16 + 24 * s, roll: 3 * s,
        kneeL: 24, kneeR: 20, legL: -12 + 4 * s, legR: -10 - 4 * s, legLz: -8, legRz: 8,
        headX: 12, headY: 10 * s, headZ: 2 * c,
        armRx: -29.1 + 3 * s, armRy: 20.5, armRz: -9.5 - 2 * s, elbowR: -21.4 + 4 * s, elbowRy: 14.4, elbowRz: -100, wristRx: -67.9, wristRy: -7.6, wristRz: 83.6,
        armLx: -7.6 + 3 * s, armLy: -38, armLz: 52.5 - 2 * s, elbowL: 4.8 - 4 * s, elbowLy: 3.9, elbowLz: 7, wristLx: -23.5, wristLy: -68, wristLz: -19.8
      };
    }, { props: ['broom'] }),
    hammer: LOOP('Work', 'Hammer', 0.32, (t, ph) => {
      const p = (t * 1.45 + ph) % 1, up = p < 0.62 ? easeUnit(p / 0.62) : 1 - easeUnit((p - 0.62) / 0.2);
      const strike = 1 - up;
      return {
        bob: -0.014 - 0.008 * strike, lean: 8 + 7 * strike, twist: -6 * strike, roll: -2 * up, headX: 12,
        legL: -8, legR: 6, kneeL: 14, kneeR: 12, legLz: -8, legRz: 8,
        armRx: -50 - 85 * up, armRy: 12 * up, armRz: -12 - 8 * up, elbowR: -30 - 55 * up, elbowRy: 8, elbowRz: -30,
        wristRx: 10 - 20 * up, wristRy: 0, wristRz: 0,
        armLx: -42 + 2 * up, armLy: 0, armLz: 16, elbowL: -55 + 4 * up, elbowLy: 0, elbowLz: 46
      };
    }, { props: ['hammer'] }),
    juggle: LOOP('Work', 'Juggle', 0.34, (t, ph) => {
      const w = Math.sin(t * 8 + ph), w2 = Math.cos(t * 8 + ph);
      return {
        bob: 0.01 + 0.012 * Math.abs(w), lean: -2, roll: 2 * w, twist: 3 * w2, headX: -12 + 4 * Math.sin(t * 16 + ph), headY: 6 * Math.sin(t * 4 + ph),
        kneeL: 5 + 2 * Math.abs(w), kneeR: 5 + 2 * Math.abs(w), legL: -4, legR: 4, legLz: -4, legRz: 4,
        armLx: -78 + 12 * w, armLy: 0, armLz: 10, elbowL: -68 + 16 * w, elbowLy: 0, elbowLz: 35, wristLx: -20 - 20 * w, wristLy: -10, wristLz: 0,
        armRx: -78 - 12 * w, armRy: 0, armRz: -10, elbowR: -68 - 16 * w, elbowRy: 0, elbowRz: -35, wristRx: -20 + 20 * w, wristRy: 10, wristRz: 0
      };
    }, { props: ['juggling'] }),
    play_lute: LOOP('Work', 'Play lute', 0.36, (t, ph) => {
      const w = Math.sin(t * 9 + ph), w2 = Math.sin(t * 4.5 + ph);
      return {
        bob: 0.008 + 0.004 * w2, lean: 4, roll: 1.5 * w2, twist: 4 * w2, headX: 10, headY: 6 * Math.sin(t * 1.4 + ph),
        kneeL: 5, kneeR: 5, legL: -4, legR: 3, legLz: -4, legRz: 4,
        armLx: -30 + 2 * w2, armLy: 20, armLz: 22, elbowL: -64 + 3 * w2, elbowLy: 0, elbowLz: 72, wristLx: 0, wristLy: -20, wristLz: 0,
        armRx: -36 - 3 * w, armRy: 0, armRz: -8, elbowR: -76 - 8 * w, elbowRy: 0, elbowRz: -48, wristRx: -35 - 18 * w, wristRy: 20, wristRz: 0
      };
    }, { props: ['lute'] }),
    walk: LOOP('Movement', 'Walk', 0.26, (t, ph, info, ctx) => walkPose(ctx.walkPhase, ctx.spirit), { gait: true }),
    walk_carry: LOOP('Movement', 'Walk carrying', 0.34, (t, ph, info, ctx) => {
      const p = walkPose(ctx.walkPhase, ctx.spirit), s = Math.sin(ctx.walkPhase), c2 = Math.cos(ctx.walkPhase * 2);
      return {
        ...p, lean: (p.lean || 0) + 2, twist: 2 * s,
        armLx: -20.6 + 1.5 * s, armLy: 25.7, armLz: 8.3, elbowL: -53.4 + 1.5 * c2, elbowLy: -21.7, elbowLz: 28.6, wristLx: -24.1, wristLy: -70.6, wristLz: -37.8,
        armRx: -20.8 - 1.5 * s, armRy: -14.6, armRz: -10.7, elbowR: -38.7 - 1.5 * c2, elbowRy: -0.9, elbowRz: -24.1, wristRx: 13.8, wristRy: 59.8, wristRz: 5.2
      };
    }, { gait: true, props: ['crate'] }),
    run: LOOP('Movement', 'Run', 0.22, (t, ph, info, ctx) => {
      const f = ctx.walkPhase * 1.48, s = Math.sin(f), c = Math.cos(f), c2 = Math.cos(f * 2);
      const liftL = 0.5 + 0.5 * c, liftR = 0.5 - 0.5 * c;
      return {
        bob: 0.028 + 0.028 * c2, lean: 10 + 1.5 * c2, roll: 1.0 * s, twist: 6 * s, headX: -4 + 1.2 * c2, headY: 2 * s,
        legL: -6 - 34 * s, legR: -6 + 34 * s, legLz: -5, legRz: 5, kneeL: 12 + 58 * liftL, kneeR: 12 + 58 * liftR,
        armLx: -24 + 30 * s, armRx: -24 - 30 * s, armLy: 4, armRy: -4, armLz: 10, armRz: -10,
        elbowL: -82 + 10 * s, elbowR: -82 - 10 * s, elbowLy: 0, elbowRy: 0, elbowLz: 28, elbowRz: -28,
        wristLx: 8, wristRx: 8, wristLy: 0, wristRy: 0, wristLz: 0, wristRz: 0
      };
    }, { gait: true }),
    sneak: LOOP('Movement', 'Sneak', 0.3, (t, ph, info, ctx) => {
      const f = ctx.walkPhase * 0.72, s = Math.sin(f), c = Math.cos(f), c2 = Math.cos(f * 2);
      return {
        bob: -0.26 + 0.006 * (1 - c2) * 0.5, lean: 21 + 1.5 * Math.sin(f * 2), twist: 4 * s, roll: 0.8 * s, headX: -9, headY: 14 * Math.sin(f * 0.5), headZ: 1.5 * s,
        legL: -45 - 22 * s, legR: -45 + 22 * s, kneeL: 88 - 18 * s, kneeR: 88 + 18 * s, legLz: -8, legRz: 8,
        armLx: -18 + 10 * s, armLy: 0, armLz: 10, elbowL: -52 - 8 * s, elbowLy: 0, elbowLz: 16, wristLx: 0, wristLy: 0, wristLz: 0,
        armRx: -26 - 10 * s, armRy: 0, armRz: -10, elbowR: -60 + 8 * s, elbowRy: 0, elbowRz: -22, wristRx: 0, wristRy: 0, wristRz: 0
      };
    }, { gait: true }),
    sneak_carry: LOOP('Movement', 'Sneak carrying', 0.32, (t, ph, info, ctx) => {
      const f = ctx.walkPhase * 0.72, s = Math.sin(f), c2 = Math.cos(f * 2);
      return {
        bob: -0.24 + 0.006 * (1 - c2) * 0.5, lean: 17 + 1.5 * Math.sin(f * 2), twist: 3 * s, roll: 0.8 * s, headX: -8, headY: 12 * Math.sin(f * 0.5), headZ: 1.5 * s,
        legL: -42 - 21 * s, legR: -42 + 21 * s, kneeL: 84 - 17 * s, kneeR: 84 + 17 * s, legLz: -8, legRz: 8,
        armLx: -28 + 1.5 * s, armLy: 0, armLz: 20, elbowL: -64 + 1.5 * c2, elbowLy: 0, elbowLz: 46, wristLx: -10, wristLy: 0, wristLz: 0,
        armRx: -28 - 1.5 * s, armRy: 0, armRz: -20, elbowR: -64 - 1.5 * c2, elbowRy: 0, elbowRz: -46, wristRx: -10, wristRy: 0, wristRz: 0
      };
    }, { gait: true, props: ['sack'] }),
    flee: LOOP('Movement', 'Flee in panic', 0.2, (t, ph, info, ctx) => {
      const f = ctx.walkPhase * 1.72, s = Math.sin(f), c = Math.cos(f), c2 = Math.cos(f * 2);
      const liftL = 0.5 + 0.5 * c, liftR = 0.5 - 0.5 * c, w = Math.sin(t * 5 + ph * 1.3), w2 = Math.cos(t * 5 + ph * 1.3);
      return {
        bob: 0.03 + 0.032 * c2, lean: 14 + 2 * c2, roll: 1.5 * s, twist: 6 * s, headX: -7 + 1.5 * c2, headY: 14 * Math.sin(t * 3.4 + ph), headZ: 3 * Math.sin(t * 2.6 + ph),
        legL: -6 - 38 * s, legR: -6 + 38 * s, legLz: -6, legRz: 6, kneeL: 14 + 62 * liftL, kneeR: 14 + 62 * liftR,
        armLx: -128 + 12 * s + 6 * w, armRx: -128 - 12 * s - 6 * w, armLy: 0, armRy: 0, armLz: -14 + 3 * w2, armRz: 14 - 3 * w2,
        elbowL: -48 + 14 * w + 8 * s, elbowR: -48 - 14 * w - 8 * s, elbowLy: 0, elbowRy: 0, elbowLz: 12, elbowRz: -12, wristLx: 0, wristRx: 0
      };
    }, { gait: true }),
    swagger: LOOP('Movement', 'Swagger', 0.32, (t, ph, info, ctx) => {
      const f = ctx.walkPhase * 0.85, s = Math.sin(f);
      return {
        bob: 0.006 + 0.02 * (0.5 - 0.5 * Math.cos(f * 2)), lean: -3 + 1 * Math.sin(f * 2), roll: 5 * s, twist: 4 * s,
        legL: s * 26, legR: -s * 26, kneeL: 7 + 22 * Math.max(0, -s) + 8 * Math.max(0, s), kneeR: 7 + 22 * Math.max(0, s) + 8 * Math.max(0, -s), legLz: -8, legRz: 8,
        armLx: 8 + 3 * s, armLz: -4, elbowL: -12, elbowLz: 64 + 6 * s,
        armRx: 8 - 3 * s, armRz: 4, elbowR: -12, elbowRz: -64 + 6 * s,
        headX: -2, headY: 12 * Math.sin(f * 0.5), headZ: 3 * s
      };
    }, { gait: true }),
    jump: ONE('Movement', 'Jump', 0.22, 1.12, t => {
      const p = Math.min(1, Math.max(0, t / 1.12));
      const pre = p < 0.22 ? Math.sin(Math.PI * p / 0.22) : 0;
      const air = p > 0.22 && p < 0.8 ? Math.sin(Math.PI * (p - 0.22) / 0.58) : 0;
      const land = p >= 0.8 ? Math.sin(Math.PI * (p - 0.8) / 0.2) : 0;
      return {
        bob: 0.006 + 0.48 * air - 0.11 * pre - 0.1 * land, squash: -0.13 * pre - 0.11 * land + 0.07 * air, lean: 4 * air - 6 * pre + 8 * land, headX: -6 * air + 4 * pre,
        legL: -42 * air - 30 * pre - 26 * land, kneeL: 2 + 76 * air + 54 * pre + 48 * land, legLz: -8 * air + 6 * land,
        legR: -42 * air - 30 * pre - 26 * land, kneeR: 2 + 76 * air + 54 * pre + 48 * land, legRz: 8 * air - 6 * land,
        armLx: -150 * air + 25 * pre - 35 * land, armLz: 4 * air + 6 * pre + 10 * land, elbowL: -30 * air - 18 * pre - 25 * land, elbowLz: 20 * air + 20 * land,
        armRx: -150 * air + 25 * pre - 35 * land, armRz: -4 * air - 6 * pre - 10 * land, elbowR: -30 * air - 18 * pre - 25 * land, elbowRz: -20 * air - 20 * land
      };
    }),
    jump_spin: ONE('Movement', 'Jump spin', 0.22, 1.32, t => {
      const p = Math.min(1, Math.max(0, t / 1.32));
      const pre = p < 0.2 ? Math.sin(Math.PI * p / 0.2) : 0;
      const air = p > 0.2 && p < 0.82 ? Math.sin(Math.PI * (p - 0.2) / 0.62) : 0;
      const land = p >= 0.82 ? Math.sin(Math.PI * (p - 0.82) / 0.18) : 0;
      return {
        bob: 0.006 + 0.52 * air - 0.11 * pre - 0.1 * land, squash: -0.13 * pre - 0.11 * land + 0.07 * air, lean: 3 * air - 6 * pre + 8 * land, headX: -5 * air + 4 * pre,
        spin: 360 * easeUnit(Math.min(1, Math.max(0, (p - 0.15) / 0.7))),
        legL: -46 * air - 30 * pre - 26 * land, kneeL: 2 + 84 * air + 54 * pre + 48 * land, legLz: -10 * air + 6 * land,
        legR: -46 * air - 30 * pre - 26 * land, kneeR: 2 + 84 * air + 54 * pre + 48 * land, legRz: 10 * air - 6 * land,
        armLx: -150 * air + 25 * pre - 35 * land, armLz: 4 * air + 6 * pre + 10 * land, elbowL: -30 * air - 18 * pre - 25 * land, elbowLz: 20 * air + 20 * land,
        armRx: -150 * air + 25 * pre - 35 * land, armRz: -4 * air - 6 * pre - 10 * land, elbowR: -30 * air - 18 * pre - 25 * land, elbowRz: -20 * air - 20 * land
      };
    }),
    spin: ONE('Movement', 'Pirouette', 0.22, 1.12, t => {
      const p = Math.min(1, Math.max(0, t / 1.12)), env = Math.sin(Math.PI * p);
      return {
        spin: 360 * easeUnit(Math.min(1, Math.max(0, t / 1.0))), bob: 0.008 + 0.035 * env, squash: 0.03 * env, lean: -2 * env, roll: 2 * env * Math.sin(t * 10), headX: -3 * env, headY: 12 * env,
        kneeL: 2 + 4 * env, legL: -4 * env, legLz: -3 * env, kneeR: 2 + 88 * env, legR: -30 * env, legRz: 14 * env,
        armLx: -14 * env, armLy: 0, armLz: -40 * env, elbowL: -24 * env, elbowLz: 20 * env,
        armRx: -14 * env, armRy: 0, armRz: 40 * env, elbowR: -24 * env, elbowRz: -20 * env
      };
    }),
    twirl: ONE('Movement', 'Grand twirl', 0.26, 2.05, t => {
      const p = Math.min(1, Math.max(0, t / 2.05)), env = Math.sin(Math.PI * p);
      return {
        spin: 720 * easeUnit(Math.min(1, Math.max(0, (t - 0.12) / 1.8))), bob: 0.008 + 0.05 * env, squash: 0.025 * env, lean: -3 * env, headX: -8 * env, headZ: 4 * env * Math.sin(t * 6),
        kneeL: 2 + 6 * env, legL: -4 * env, legLz: -4 * env, kneeR: 2 + 46 * env, legR: -34 * env, legRz: 18 * env,
        armLx: -24 * env, armLy: 0, armLz: -105 * env, elbowL: -16 * env, elbowLz: -6 * env,
        armRx: -24 * env, armRy: 0, armRz: 105 * env, elbowR: -16 * env, elbowRz: 6 * env
      };
    }),
    dodge: ONE('Movement', 'Dodge', 0.18, 0.85, t => {
      const e = envelope(t, 0.14, 0.2, 0.51);
      return {
        lean: 18 * e, roll: 14 * e, twist: 10 * e, spin: 24 * e, bob: 0.006 - 0.17 * e, squash: -0.06 * e, headX: 2 * e, headY: -10 * e,
        legL: -36 * e, legR: -24 * e, kneeL: 2 + 66 * e, kneeR: 2 + 50 * e, legLz: -16 * e, legRz: 18 * e,
        armLx: -55 * e, armLz: 16 * e, elbowL: -90 * e, elbowLz: 55 * e,
        armRx: -50 * e, armRz: -16 * e, elbowR: -86 * e, elbowRz: -55 * e
      };
    }),
    trip: ONE('Movement', 'Trip and recover', 0.22, 1.55, t => {
      const e = envelope(t, 0.25, 0.38, 0.92), w = Math.sin(t * 11);
      return {
        lean: 32 * e, roll: 8 * e * w, twist: 6 * e, spin: 8 * e, bob: 0.006 - 0.155 * e, squash: -0.05 * e, headX: 10 * e,
        legL: -38 * e, kneeL: 2 + 62 * e, legLz: -10 * e, legR: -26 * e, kneeR: 2 + 46 * e, legRz: 8 * e,
        armLx: -95 * e + 10 * e * w, armLz: -12 * e, elbowL: -24 * e, elbowLz: 10 * e,
        armRx: -72 * e - 10 * e * w, armRz: 16 * e, elbowR: -42 * e, elbowRz: -10 * e
      };
    }),
    faint: ONE('Movement', 'Faint and rise', 0.3, 2.8, t => {
      const clamp = v => Math.max(0, Math.min(1, v));
      const fall = easeUnit(clamp((t - 0.12) / 0.6));
      const getup = easeUnit(clamp((t - 1.45) / 0.45));
      const stand = easeUnit(clamp((t - 1.9) / 0.35));
      const pre = Math.sin(Math.PI * clamp(t / 0.32));
      const hop = Math.sin(Math.PI * clamp((t - 1.85) / 0.45));
      const wp = fall * (1 - getup), wc = fall * getup * (1 - stand), ws = fall * getup * stand;
      const ws0 = (1 - fall) + ws;
      return {
        bodyLean: 86 * wp, bodyRoll: 0, bob: 0.008 * ws0 - 0.34 * wc + 0.17 * wp + 0.16 * hop + 0.012 * pre,
        lean: 55 * wc - 8 * pre, headX: -8 * (wc + wp) - 10 * pre, headY: 55 * wp,
        legL: -55 * wc - 14 * wp, legR: -55 * wc - 12 * wp, kneeL: 2 * ws0 + 105 * wc + 8 * wp, kneeR: 2 * ws0 + 105 * wc + 6 * wp, legLz: -10 * (wc + wp), legRz: 10 * (wc + wp),
        armLx: -4 * ws0 - 35 * pre - 55 * wc - 6 * wp, armLy: 0, armLz: 9 * ws0 - 18 * pre + 12 * wc - 28 * wp, elbowL: -10 * ws0 - 20 * wc - 10 * wp, elbowLy: 0, elbowLz: 3 * ws0 + 4 * wc + 5 * wp,
        armRx: -4 * ws0 - 35 * pre - 55 * wc - 4 * wp, armRy: 0, armRz: -9 * ws0 + 18 * pre - 12 * wc + 28 * wp, elbowR: -10 * ws0 - 20 * wc - 10 * wp, elbowRy: 0, elbowRz: -3 * ws0 - 4 * wc - 5 * wp,
        wristLx: 0, wristRx: 0
      };
    }),
    dead: LOOP('Movement', 'Collapsed', 0.3, () => ({
      bodyLean: 86, bodyRoll: 0, bob: 0.17, headX: -8, headY: 55,
      legL: -14, kneeL: 8, legLz: -10, legR: -12, kneeR: 6, legRz: 10,
      armLx: -6, armLy: 0, armLz: -28, elbowL: -10, elbowLy: 0, elbowLz: 5, wristLx: -6, wristLy: 0, wristLz: 0,
      armRx: -4, armRy: 0, armRz: 28, elbowR: -10, elbowRy: 0, elbowRz: -5, wristRx: -4, wristRy: 0, wristRz: 0
    })),
    guard: LOOP('Combat', 'Watchful guard', 0.36, (t, ph) => {
      const s = Math.sin(t * 1.4 + ph), h = Math.sin(t * 0.45 + ph);
      return {
        bob: 0.002 + 0.005 * s, lean: 3 + 0.8 * s, twist: 5 * h, roll: 0.6 * Math.sin(t * 1.1 + ph), headY: 24 * h, headX: -1,
        kneeL: 8, kneeR: 8, legL: -5, legR: 3, legLz: -6, legRz: 6,
        armLx: -34 + 2 * Math.sin(t * 1.5 + ph), armLz: 24, elbowL: -95 + 3 * s, elbowLz: 45,
        armRx: -30 - 2 * Math.sin(t * 1.5 + ph), armRz: -24, elbowR: -100 - 3 * s, elbowRz: -50
      };
    }),
    duel_stance: LOOP('Combat', 'Duel stance', 0.28, (t, ph) => {
      const s = Math.sin(t * 2 + ph), b = Math.sin(t * 0.8 + ph);
      return {
        bob: -0.12 + 0.008 * Math.sin(t * 4 + ph), lean: 6 + 1.5 * Math.sin(t * 2.3 + ph), twist: -4 + 3 * Math.sin(t * 1.4 + ph), roll: 1 * Math.sin(t * 1.9 + ph),
        headX: 1, headY: 4 * b,
        legL: -34, kneeL: 50, legLz: -16, legR: 20, kneeR: 30, legRz: 16,
        armRx: -62 + 2 * s, armRy: 0, armRz: -14, elbowR: -62 + 3 * s, elbowRy: 0, elbowRz: -30, wristRx: 25 + 2 * s, wristRy: 0, wristRz: 0,
        armLx: -48 - 2 * s, armLy: 0, armLz: 18, elbowL: -55 - 3 * s, elbowLy: 0, elbowLz: 45, wristLx: 0, wristLy: 0, wristLz: 0
      };
    }, { props: ['sword'] }),
    punch: ONE('Combat', 'Punch', 0.16, 0.7, t => {
      const p = Math.min(1, Math.max(0, t / 0.7)), st = Math.sin(Math.PI * p);
      const w = envelope(t, 0.18, 0.1, 0.3), ext = envelope(t, 0.24, 0.12, 0.34);
      const s = Math.sin(t * 3);
      return {
        bob: -0.02 * st + 0.01 * ext, lean: 4 + 10 * ext - 4 * w, twist: 8 * w - 14 * ext, spin: 10 * w - 12 * ext, roll: -2 * ext, headX: 1, headY: -4 * ext,
        legL: -22 * st, legLz: -10 * st, kneeL: 2 + 34 * st, legR: 14 * st, legRz: 8 * st, kneeR: 2 + 26 * st,
        armRx: 18 * w - 92 * ext, armRz: -12, armRy: 10 * ext, elbowR: -104 * w - 8 * ext, elbowRz: -15,
        armLx: -45 + 2 * s, armLz: 22, elbowL: -95, elbowLz: 45
      };
    }),
    kick: ONE('Combat', 'Kick', 0.2, 0.95, t => {
      const p = Math.min(1, Math.max(0, t / 0.95)), st = Math.sin(Math.PI * p);
      const ch = pulse(t, 0.1, 0.1, 0.05, 0.2), ext = pulse(t, 0.25, 0.08, 0.09, 0.45);
      return {
        bob: -0.02 * st + 0.015 * ext, lean: -10 * ext + 2 * st, roll: -3 * ext + 2 * st, spin: 8 * ext - 5 * ch, twist: -6 * ext + 4 * ch, headX: 2, headY: 5 * ext,
        legR: -20 * ch - 68 * ext, legRz: 8 * ext, kneeR: 2 + 95 * ch * (1 - ext) + 3 * st, legL: 10 * st, legLz: -6 * st, kneeL: 2 + 18 * st,
        armLx: -38 * st - 8 * ext, armLy: 0, armLz: 18, elbowL: -88 + 4 * st + 6 * ext, elbowLy: 0, elbowLz: 42, wristLx: 0, wristLy: 0, wristLz: 0,
        armRx: 4 * ch + 12 * ext, armRy: 0, armRz: 10 * ch + 12 * ext, elbowR: -76 + 6 * ch, elbowRy: 0, elbowRz: -30, wristRx: 0, wristRy: 0, wristRz: 0
      };
    }),
    slash: ONE('Combat', 'Slash', 0.18, 0.9, t => {
      const p = Math.min(1, Math.max(0, t / 0.9)), st = Math.sin(Math.PI * p);
      const wind = pulse(t, 0.08, 0.12, 0.10, 0.14), cut = pulse(t, 0.40, 0.10, 0.12, 0.30);
      return {
        bob: -0.04 * st - 0.025 * wind + 0.02 * cut, lean: 6 - 6 * wind + 10 * cut, twist: 18 * wind - 24 * cut, spin: -12 * wind + 16 * cut, roll: 3 * wind - 5 * cut, headX: 3, headY: -6 * cut,
        legL: -22 * st - 8 * cut, legLz: -12 * st, kneeL: 2 + 30 * st, legR: 14 * st + 8 * cut, legRz: 12 * st, kneeR: 2 + 24 * st,
        armRx: -12 - 128 * wind - 50 * cut, armRy: 0, armRz: -8 + 33 * wind - 10 * cut, elbowR: -45 + 10 * wind - 10 * cut, elbowRy: 0, elbowRz: -35 + 15 * wind + 10 * cut,
        wristRx: 15 + 5 * wind - 45 * cut, wristRy: 0, wristRz: 0,
        armLx: -45 - 5 * cut, armLy: 0, armLz: 20, elbowL: -85, elbowLy: 0, elbowLz: 42
      };
    }, { props: ['sword'] }),
    stab: ONE('Combat', 'Stab', 0.16, 0.64, t => {
      const p = Math.min(1, Math.max(0, t / 0.64)), st = Math.sin(Math.PI * p);
      const wind = pulse(t, 0.05, 0.08, 0.05, 0.1), ext = pulse(t, 0.18, 0.08, 0.09, 0.29);
      return {
        bob: -0.02 * st + 0.01 * ext, lean: 4 + 8 * ext - 4 * wind, twist: 12 * wind - 16 * ext, spin: 6 * wind - 8 * ext, roll: -2 * ext, headX: 2, headY: 4 * ext,
        legL: -22 * st - 6 * ext, legLz: -10 * st, kneeL: 2 + 30 * st, legR: 12 * st + 8 * ext, legRz: 10 * st, kneeR: 2 + 24 * st,
        armRx: -55 + 14 * wind - 16 * ext, armRy: -23 * ext, armRz: -18 + 4 * wind + 27 * ext, elbowR: -95 - 15 * wind + 57 * ext, elbowRy: -23 * ext, elbowRz: -35 + 6 * wind - 27 * ext,
        wristRx: 10 * wind - 6 * ext, wristRy: -27 * ext, wristRz: 20 * ext,
        armLx: -40, armLy: 0, armLz: 20, elbowL: -86, elbowLy: 0, elbowLz: 42
      };
    }, { props: ['sword'] }),
    block: LOOP('Combat', 'Block', 0.28, (t, ph) => {
      const s = Math.sin(t * 2.5 + ph);
      return {
        bob: -0.10 + 0.006 * Math.sin(t * 3 + ph), lean: 5 + 1 * Math.sin(t * 2 + ph), twist: 2 * Math.sin(t * 1.5 + ph), headX: 4,
        legL: -26, kneeL: 42, legLz: -12, legR: 14, kneeR: 32, legRz: 12,
        armRx: -60.7 + 1.5 * s, armRy: 28.2, armRz: -1.5, elbowR: -66.7, elbowRy: -15.2, elbowRz: -122.8 + 2 * s,
        wristRx: 24.8, wristRy: -80.4, wristRz: 48.3,
        armLx: -69 + 1.5 * s, armLy: -17.2, armLz: 8.3, elbowL: -41.8, elbowLy: -4.4, elbowLz: 115.8, wristLx: 84.9, wristLy: 41.6, wristLz: -69.8
      };
    }, { props: ['sword'] }),
    parry: ONE('Combat', 'Parry', 0.14, 0.6, t => {
      const e = envelope(t, 0.1, 0.14, 0.36);
      return {
        bob: -0.10 * e, lean: 5 + 3 * e, twist: 2 + 14 * e, spin: 8 * e, roll: -3 * e, headX: 3, headY: 4 * e,
        legL: -26 * e, kneeL: 2 + 40 * e, legLz: -12 * e, legR: 14 * e, kneeR: 2 + 30 * e, legRz: 12 * e,
        armRx: -60.7 * e, armRy: 28.2 * e, armRz: -1.5 * e + 38 * e, elbowR: -66.7 * e, elbowRy: -15.2 * e, elbowRz: -122.8 * e + 65 * e,
        wristRx: 24.8 * e, wristRy: -80.4 * e, wristRz: 48.3 * e,
        armLx: -69 * e, armLy: -17.2 * e, armLz: 8.3 * e, elbowL: -41.8 * e, elbowLy: -4.4 * e, elbowLz: 115.8 * e, wristLx: 84.9 * e, wristLy: 41.6 * e, wristLz: -69.8 * e
      };
    }, { props: ['sword'] }),
    hit: ONE('Combat', 'Hit reaction', 0.14, 0.76, t => {
      const e = envelope(t, 0.08, 0.14, 0.54);
      return {
        bodyLean: -8 * e, lean: -10 * e, twist: 8 * e, roll: 4 * e * Math.sin(t * 22), spin: -10 * e, squash: -0.04 * e, bob: 0.006 - 0.05 * e,
        headX: -14 * e, headY: 8 * e,
        legL: -22 * e, legLz: -10 * e, kneeL: 2 + 34 * e, legR: 12 * e, legRz: 10 * e, kneeR: 2 + 26 * e,
        armLx: -65 * e, armLz: 10 * e, elbowL: -62 * e, elbowLz: 30 * e,
        armRx: -58 * e, armRz: -10 * e, elbowR: -68 * e, elbowRz: -30 * e
      };
    }),
    stagger: ONE('Combat', 'Stagger', 0.2, 1.15, t => {
      const e = envelope(t, 0.18, 0.28, 0.69), w = Math.sin(t * 7);
      return {
        bodyLean: -8 * e, lean: -8 * e, twist: 10 * e * Math.sin(t * 3.5), roll: 10 * e * (0.5 + 0.5 * w), spin: -14 * e, headX: -6 * e, headY: 10 * e * w,
        bob: 0.006 - 0.11 * e,
        legL: -32 * e, legLz: -16 * e, kneeL: 2 + 56 * e, legR: 14 * e, legRz: 14 * e, kneeR: 2 + 40 * e,
        armLx: -58 * e + 12 * w * e, armLz: -14 * e, elbowL: -40 * e, elbowLz: 14 * e,
        armRx: -50 * e - 12 * w * e, armRz: 14 * e, elbowR: -45 * e, elbowRz: -14 * e
      };
    }),
    throw: ONE('Combat', 'Throw', 0.2, 1.0, t => {
      const p = Math.min(1, Math.max(0, t / 1.0)), st = Math.sin(Math.PI * p);
      const back = envelope(t, 0.26, 0.1, 0.16), fwd = envelope(t, 0.42, 0.1, 0.42);
      return {
        bob: -0.02 * st + 0.012 * fwd, lean: -10 * back + 14 * fwd, twist: 14 * back - 16 * fwd, spin: 12 * back - 10 * fwd, headX: -6 * back + 4 * fwd, roll: 2 * back,
        legL: -20 * st, legLz: -10 * st, kneeL: 2 + 28 * st, legR: 12 * st, legRz: 10 * st, kneeR: 2 + 22 * st,
        armRx: -25 - 125 * back - 45 * fwd, armRz: -18 + 4 * back + 4 * fwd, armRy: -10 * back - 10 * fwd,
        elbowR: -30 - 70 * back + 22 * fwd, elbowRz: -14,
        armLx: -50 - 20 * fwd, armLz: 18, elbowL: -35 + 15 * fwd, elbowLz: 30
      };
    }),
    channel: LOOP('Combat', 'Channel power', 0.35, (t, ph) => {
      const v = Math.sin(t * 12 + ph), v2 = Math.sin(t * 11 + ph), b = Math.abs(Math.sin(t * 10 + ph));
      return {
        bob: -0.06 + 0.012 * b, lean: 8 + 1 * Math.sin(t * 5 + ph), roll: 1.2 * Math.sin(t * 14 + ph), twist: 1.5 * v, headX: -2, squash: 0.01 * Math.sin(t * 10 + ph),
        legL: -20, legLz: -12, kneeL: 32, legR: 12, legRz: 12, kneeR: 26,
        armLx: -85 + 3 * v, armLz: 14 + 2 * v2, elbowL: -18 + 2 * v2, elbowLz: 25,
        armRx: -85 - 3 * v, armRz: -14 - 2 * v2, elbowR: -18 - 2 * v2, elbowRz: -25
      };
    }),
    cast_spell: LOOP('Combat', 'Cast spell', 0.45, (t, ph) => {
      const s = Math.sin(t * 1.8 + ph), s2 = Math.sin(t * 1.2 + ph), c = Math.sin(t * 0.9 + ph * 1.3);
      return {
        bob: 0.10 + 0.05 * s, lean: -4 + 2 * s2, roll: 4 * Math.sin(t * 1.2 + ph), twist: 8 * c, spin: 16 * Math.sin(t * 0.8 + ph), squash: 0.015 * Math.sin(t * 3.6 + ph),
        headX: -12, headY: 8 * Math.sin(t * 0.9 + ph),
        legL: -28 + 4 * Math.sin(t * 1.4 + ph), legR: -28 - 4 * Math.sin(t * 1.4 + ph), kneeL: 58 + 5 * s, kneeR: 58 - 5 * s, legLz: -14, legRz: 14,
        armLx: -142 + 8 * Math.sin(t * 2.3 + ph), armLz: -22, elbowL: -34 + 10 * Math.sin(t * 2.3 + ph + 0.5), elbowLz: -8,
        armRx: -142 - 8 * Math.sin(t * 2.3 + ph), armRz: 22, elbowR: -34 - 10 * Math.sin(t * 2.3 + ph + 0.5), elbowRz: 8
      };
    }),

    // ================================================================ FUN / STATES
    dance: LOOP('Fun', 'Tavern dance', 0.38, (t, ph) => {
      const b = Math.sin(t * 3.2 + ph), sw = Math.sin(t * 3.2 + ph + 1.6), sw2 = Math.sin(t * 1.6 + ph);
      const kick = 0.5 + 0.5 * b, kick2 = 0.5 - 0.5 * b;
      return {
        bob: 0.01 + 0.03 * Math.abs(b), squash: 0.025 * Math.sin(t * 6.4 + ph), roll: 8 * b, twist: 10 * sw2, spin: 16 * sw2, lean: 2 + 4 * Math.sin(t * 1.6 + ph + 0.5),
        legL: -34 * kick, kneeL: 8 + 58 * kick, legLz: -12, legR: -34 * kick2, kneeR: 8 + 58 * kick2, legRz: 12,
        armLx: -78 + 38 * sw, armLz: 10, armLy: 12 * sw2, elbowL: -78 + 24 * Math.sin(t * 6.4 + ph), elbowLz: 25,
        armRx: -78 - 38 * sw, armRz: -10, armRy: -12 * sw2, elbowR: -78 - 24 * Math.sin(t * 6.4 + ph), elbowRz: -25,
        headY: 16 * b, headZ: 8 * Math.sin(t * 3.2 + ph + 0.8), headX: 2 + 3 * Math.sin(t * 6.4 + ph)
      };
    }),
    dance_slow: LOOP('Fun', 'Slow sway', 0.45, (t, ph) => {
      const b = Math.sin(t * 1.7 + ph), l = 0.5 + 0.5 * b, r = 0.5 - 0.5 * b, s = Math.sin(t * 1.7 + ph + 1.2);
      return {
        bob: 0.008 + 0.01 * (0.5 + 0.5 * b), roll: 7 * b, lean: 2 * Math.sin(t * 1.7 + ph + 1), twist: 6 * b, spin: 12 * b, headZ: 5 * b, headX: -2, headY: 6 * Math.sin(t * 0.85 + ph),
        legL: -10 * l, kneeL: 6 + 18 * l, legLz: -8, legR: -10 * r, kneeR: 6 + 18 * r, legRz: 8,
        armLx: -42 + 8 * s, armLz: 8, armLy: 8 * b, elbowL: -68 + 10 * b, elbowLz: 42,
        armRx: -42 - 8 * s, armRz: -8, armRy: -8 * b, elbowR: -68 + 10 * b, elbowRz: -42
      };
    }),
    mark: LOOP('States', 'Rage mark', 0.25, (t, ph) => {
      const s = Math.sin(t * 6 + ph), b = Math.abs(s);
      return {
        bob: 0.004 + 0.006 * b, lean: 10 + 2 * s, roll: 1.5 * s, twist: 3 * Math.sin(t * 3 + ph), headX: -4, mark: true,
        kneeL: 10, kneeR: 10, legL: -8, legR: 6, legLz: -10, legRz: 10,
        armLx: 14 + 3 * s, armLz: 12, elbowL: -28 - 6 * s, elbowLz: 10,
        armRx: 14 - 3 * s, armRz: -12, elbowR: -28 + 6 * s, elbowRz: -10
      };
    }),
    tense: LOOP('States', 'Tense', 0.26, (t, ph) => {
      const s = Math.sin(t * 5 + ph);
      return {
        bob: -0.015 + 0.004 * s, lean: 4 + 0.8 * s, headY: 0, headX: 1, mark: true,
        kneeL: 12, kneeR: 12, legL: -10, legR: -10, legLz: -6, legRz: 6,
        armLx: -2, armLz: 12, elbowL: -18 - 2 * s, elbowLz: 8,
        armRx: -2, armRz: -12, elbowR: -18 + 2 * s, elbowRz: -8
      };
    }),
    angry: LOOP('States', 'Angry stomp', 0.22, (t, ph) => {
      const s = Math.sin(t * 6.5 + ph), liftL = Math.max(0, s), liftR = Math.max(0, -s), beat = Math.abs(s);
      return {
        bob: 0.004 + 0.02 * beat, lean: 14 + 3 * Math.sin(t * 6 + ph), roll: -2 + 2 * s, mark: true, squash: -0.02 * beat, headX: -4, headY: 0, twist: 3 * s,
        legL: -26 * liftL, kneeL: 6 + 54 * liftL, legLz: -8, legR: -26 * liftR, kneeR: 6 + 54 * liftR, legRz: 8,
        armLx: -22 - 10 * s, armLz: 12, elbowL: -72 - 16 * Math.sin(t * 6.5 + ph + 0.7), elbowLz: 20,
        armRx: -22 + 10 * s, armRz: -12, elbowR: -72 + 16 * Math.sin(t * 6.5 + ph + 0.7), elbowRz: -20
      };
    })
  };

  function normalizeAction(def, fallbackBlend) {
    if (typeof def === 'function') return { fn: def, blend: fallbackBlend, group: 'custom', label: 'Custom', loop: true, dur: 0, gait: false };
    if (def && typeof def.fn === 'function') return {
      fn: def.fn, blend: +def.blend > 0 ? +def.blend : fallbackBlend, group: def.group || 'custom', label: def.label || 'Custom',
      loop: def.loop !== false, dur: +def.dur > 0 ? +def.dur : 0, gait: !!def.gait, props: def.props || null
    };
    return EMPTY_ACTION;
  }

  const REST = {};
  ALL_IDS.forEach((id, i) => { REST[id] = [(i % 6) * 2.6 - 6.5, 0, 60 + Math.floor(i / 6) * 3.0]; });
  const restFor = id => REST[id] || [0, 0, 0];

  // Build the puppet rig for every character from tags and wire the per-frame director.
  function attachCast(W, K, tags, sceneCfg, opts) {
    const parts = {}, freeMarks = [];
    for (const id of ALL_IDS) {
      const L = lookOf(id), h = L.height || 1, w = L.build || 1, rest = restFor(id);
      const Pv = (x, y, z) => [rest[0] + x, rest[1] + y, rest[2] + z];
      const rig = (sceneCfg.rigs && sceneCfg.rigs[id]) || INK_RIGS[id];
      const piv = (n, dx, dy, dz) => Pv(...((rig && rig.pivots && rig.pivots[n]) || [dx, dy, dz]));
      for (const n of ['root', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'legR', 'shinR', 'mark']) {
        const ids = tags[id + '.' + n]; if (!ids || !ids.length) continue;
        const p = { ids };
        if (n === 'head') { p.parent = id + '.root'; p.pivot = piv('head', 0, 1.64 * h, 0); }
        else if (n === 'armL') { p.parent = id + '.root'; p.pivot = piv('armL', -0.255 * w, 1.54 * h, 0); }
        else if (n === 'armR') { p.parent = id + '.root'; p.pivot = piv('armR', 0.255 * w, 1.54 * h, 0); }
        else if (n === 'foreL') { p.parent = tags[id + '.armL'] ? id + '.armL' : id + '.root'; p.pivot = piv('elbowL', -0.3 * w, 1.33 * h, 0.015); }
        else if (n === 'foreR') { p.parent = tags[id + '.armR'] ? id + '.armR' : id + '.root'; p.pivot = piv('elbowR', 0.3 * w, 1.33 * h, 0.015); }
        else if (n === 'handL') { p.parent = tags[id + '.foreL'] ? id + '.foreL' : (tags[id + '.armL'] ? id + '.armL' : id + '.root'); p.pivot = piv('wristL', -0.305 * w, 1.16 * h, 0.062); }
        else if (n === 'handR') { p.parent = tags[id + '.foreR'] ? id + '.foreR' : (tags[id + '.armR'] ? id + '.armR' : id + '.root'); p.pivot = piv('wristR', 0.305 * w, 1.16 * h, 0.062); }
        else if (n === 'legL') { p.parent = id + '.root'; p.pivot = piv('legL', -0.092 * w, 1.0 * h, 0); }
        else if (n === 'legR') { p.parent = id + '.root'; p.pivot = piv('legR', 0.092 * w, 1.0 * h, 0); }
        else if (n === 'shinL') { p.parent = tags[id + '.legL'] ? id + '.legL' : id + '.root'; p.pivot = piv('kneeL', -0.095 * w, 0.53 * h, 0); }
        else if (n === 'shinR') { p.parent = tags[id + '.legR'] ? id + '.legR' : id + '.root'; p.pivot = piv('kneeR', 0.095 * w, 0.53 * h, 0); }
        else if (n === 'mark') { p.parent = tags[id + '.root'] ? id + '.root' : null; p.pivot = p.parent ? piv('mark', 0, 2.2 * h, 0) : ((rig && rig.pivots && rig.pivots.mark) || [0, 2.2 * h, 0]).slice(); if (!p.parent) freeMarks.push(id + '.' + n); }
        else p.pivot = rest.slice();
        parts[id + '.' + n] = p;
      }
    }
    // scene-owned animated parts (fire, chandelier, ...)
    for (const [name, def] of Object.entries(sceneCfg.extraParts || {})) {
      const ids = tags[def.tag]; if (!ids || !ids.length) continue;
      parts['scene.' + name] = { ids, pivot: def.pivot, ...(def.parent ? { parent: def.parent } : {}), ...(def.slices ? { slices: def.slices } : {}), ...(def.axis ? { axis: def.axis } : {}) };
    }
    const inkActors = sceneCfg.inkActors || {};
    const state = { actors: new Map(), order: [], pos: {}, cfg: sceneCfg };
    // Action registry: built-in actions first, scene `actions` override them / add new ones by name.
    const actionDefs = {};
    const registerActions = (src, fallbackBlend) => {
      if (!src) return;
      for (const name of Object.keys(src)) { const d = normalizeAction(src[name], fallbackBlend); if (d) actionDefs[name] = d; }
    };
    registerActions(DEFAULT_ACTIONS, 0.36);
    registerActions(sceneCfg.actions, 0.36);
    actionDefs.idle = actionDefs.idle || normalizeAction(DEFAULT_ACTIONS.idle, 0.42);
    // Per-actor animation state: smoothed world position/heading + action mixer (current clip, local time, blend).
    const anim = new Map();
    // Hand-local frames for splat characters (same anatomical wrist axes as the ink rigs).
    const splatFrames = {};
    for (const id of ALL_IDS) {
      const L = lookOf(id), h = L.height || 1, w = L.build || 1;
      splatFrames[id] = {
        L: handFrame([-0.305 * w, 1.16 * h, 0.062], [-0.31 * w, 1.04 * h, 0.075]),
        R: handFrame([0.305 * w, 1.16 * h, 0.062], [0.31 * w, 1.04 * h, 0.075])
      };
    }
    const finishPose = (st, id, rootY, showMark, t, ph, P, k) => {
      const cur = st.cur, ink = inkActors[id], rig = (sceneCfg.rigs && sceneCfg.rigs[id]) || INK_RIGS[id] || null;
      const yaw = st.yaw + (cur.spin || 0), sq = cur.squash || 0;
      if (ink) inkPose(ink, { x: st.x, z: st.z, y: rootY, yaw, bodyLean: cur.bodyLean, bodyRoll: cur.bodyRoll, lean: cur.lean, twist: cur.twist, roll: cur.roll, squash: sq,
        armLx: cur.armLx, armLy: cur.armLy, armLz: cur.armLz, elbowL: cur.elbowL, elbowLy: cur.elbowLy, elbowLz: cur.elbowLz, wristLx: cur.wristLx, wristLy: cur.wristLy, wristLz: cur.wristLz,
        armRx: cur.armRx, armRy: cur.armRy, armRz: cur.armRz, elbowR: cur.elbowR, elbowRy: cur.elbowRy, elbowRz: cur.elbowRz, wristRx: cur.wristRx, wristRy: cur.wristRy, wristRz: cur.wristRz,
        legL: cur.legL, legLy: cur.legLy, legLz: cur.legLz, kneeL: cur.kneeL, legR: cur.legR, legRy: cur.legRy, legRz: cur.legRz, kneeR: cur.kneeR,
        headX: cur.headX, headY: cur.headY, headZ: cur.headZ, ad: (rig && rig.armDrop) || 0,
        props: st.props || null, lt: st.lt || 0, now: t });
      const rest = restFor(id);
      if (parts[k + 'root']) {
        // Splat characters have no separate torso bone: fold torso bend into the root part.
        const po = { pos: [st.x - rest[0], rootY - rest[1], st.z - rest[2]], rot: [cur.bodyLean + cur.lean, yaw + cur.twist, cur.bodyRoll + cur.roll] };
        if (Math.abs(sq) > 1e-5) po.scale = [1 - sq * 0.5, 1 + sq, 1 - sq * 0.5];
        P[k + 'root'] = po;
      }
      if (parts[k + 'legL']) { P[k + 'legL'] = { rot: [cur.legL, cur.legLy, cur.legLz] }; P[k + 'legR'] = { rot: [cur.legR, cur.legRy, cur.legRz] }; }
      if (parts[k + 'shinL']) { P[k + 'shinL'] = { rot: [cur.kneeL, 0, 0] }; P[k + 'shinR'] = { rot: [cur.kneeR, 0, 0] }; }
      const ad = (rig && rig.armDrop) || 0;
      if (parts[k + 'armL']) { P[k + 'armL'] = { rot: [cur.armLx, cur.armLy, cur.armLz + ad] }; P[k + 'armR'] = { rot: [cur.armRx, cur.armRy, cur.armRz - ad] }; }
      if (parts[k + 'foreL']) { P[k + 'foreL'] = { rot: [cur.elbowL, cur.elbowLy, cur.elbowLz] }; P[k + 'foreR'] = { rot: [cur.elbowR, cur.elbowRy, cur.elbowRz] }; }
      const wf = splatFrames[id];
      if (parts[k + 'handL'] || parts[k + 'handR']) {
        const hl = matToEuler(wristRot(wf.L, cur.wristLx, cur.wristLy, cur.wristLz));
        const hr = matToEuler(wristRot(wf.R, cur.wristRx, cur.wristRy, cur.wristRz));
        if (parts[k + 'handL']) P[k + 'handL'] = { rot: hl };
        if (parts[k + 'handR']) P[k + 'handR'] = { rot: hr };
      }
      if (parts[k + 'head']) P[k + 'head'] = { rot: [cur.headX, cur.headY, cur.headZ] };
      if (parts[k + 'mark']) {
        const bobM = 0.045 * Math.sin(t * 5 + ph);
        const wob = 8 * Math.sin(t * 4.5 + ph), tilt = 3 * Math.sin(t * 6.5 + ph * 1.3);
        const mrot = [tilt, wob, 0];
        if (tags[k + 'root']) P[k + 'mark'] = showMark ? { pos: [0, bobM, 0], rot: mrot } : { show: 0 };
        else P[k + 'mark'] = showMark ? { pos: [st.x, rootY + bobM, st.z], rot: mrot } : { show: 0 };
      }
    };
    W.direct = actors => {
      const list = Array.isArray(actors) ? actors.filter(a => a && ALL_IDS.includes(a.id)) : [];
      const uniq = new Map();
      for (const a of list) if (!uniq.has(a.id)) uniq.set(a.id, a);
      state.actors = uniq;
      state.order = [...uniq.keys()];
      state.pos = {};
      for (const id of Object.keys(inkActors)) if (!state.actors.has(id)) inkHide(inkActors[id]);
      // The stage advances the puppet once a cast is directed; worlds with ink mesh actors always advance so hidden actors stay parked.
      W.castDriven = state.order.length > 0 || Object.keys(inkActors).length > 0;
    };
    W.getHotspots = () => {
      const out = [];
      for (const id of state.order) { const p = state.pos[id]; if (p) out.push({ id, kind: 'char', x: p.x, y: p.y, z: p.z }); }
      for (const o of sceneCfg.objects || []) out.push({ kind: 'object', ...o });
      return out;
    };
    W.playerSpot = sceneCfg.playerSpot || [0.1, 1.6];
    const puppet = K.puppet(W, {
      parts,
      pose(t, dt, p) {
        const P = p.pose, active = state.actors;
        if (state.cfg.extraPose) state.cfg.extraPose(p, t, dt);
        for (const id of ALL_IDS) if (!active.has(id)) {
          for (const n of ['root', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'legR', 'shinR', 'mark']) { const k = id + '.' + n; if (parts[k]) P[k] = { show: 0 }; }
          anim.delete(id);
        }
        const step = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0.016;
        let idx = 0;
        for (const id of state.order) {
          const info = active.get(id); if (!info) continue;
          const L = lookOf(id), h = L.height || 1, k = id + '.', spirit = L.spirit !== undefined;
          const ph = (id.charCodeAt(0) * 0.37 + id.length * 0.61) % 6.28;
          const ch = state.cfg.choreo(state, id, info, t, idx) || { x: 0, z: 0 };
          const mood = info.mood || 'calm';
          let mode = ch.mode || 'idle';
          let walking = ch.walking === true || (ch.walking === undefined && mode === 'walk');
          let tx = +ch.x || 0, tz = +ch.z || 0, ty = +ch.y || 0, targetYaw = +ch.yaw || 0;
          let markWanted = false;
          // Moods override the scripted action and steer the actor around the player; the smoother below
          // walks them to that spot instead of snapping. The mark is a pose flag, not a movement.
          if (mood === 'enraged' || mood === 'hunting' || mood === 'fighting' || mood === 'retaliator') {
            const sp = W.playerSpot, n = state.order.length || 1;
            const spread = Math.max(-1.5, Math.min(1.5, (idx - (n - 1) / 2) * 0.6));
            tx = sp[0] + spread + 0.06 * Math.sin(t * 0.9 + ph); tz = sp[1] + 0.2 + 0.1 * Math.abs(idx % 3); ty = 0; targetYaw = 0;
            mode = 'angry'; walking = false; markWanted = true;
          } else if (mood === 'provoked') { mode = 'tense'; walking = false; markWanted = true; }
          let st = anim.get(id);
          if (!st) {
            st = { x: tx, z: tz, y: ty, yaw: targetYaw, action: null, lt: 0, blend: 0, blendDur: 0.36, walkPhase: 0, from: {}, cur: {}, target: {}, mark: false };
            anim.set(id, st);
          }
          // 1) Position/heading smoothing: scripted motion is already continuous, so the actor tracks it exactly;
          //    when choreography genuinely relocates someone (mood, slot changes) they glide at catch-up speed.
          {
            const dx = tx - st.x, dz = tz - st.z, dy = ty - st.y, dist = Math.hypot(dx, dz, dy);
            if (dist > 1e-6) {
              const maxStep = 3.2 * step;
              if (dist <= maxStep) { st.x = tx; st.z = tz; st.y = ty; }
              else { const f = maxStep / dist; st.x += dx * f; st.z += dz * f; st.y += dy * f; }
            }
            let dyaw = ((targetYaw - st.yaw + 540) % 360) - 180;
            if (Math.abs(dyaw) > 1e-4) {
              const maxTurn = 360 * step, delta = dyaw * (1 - Math.exp(-step * 10));
              st.yaw += Math.abs(delta) > maxTurn ? Math.sign(delta) * maxTurn : delta;
            }
            if (st.yaw > 180 || st.yaw < -180) st.yaw = ((st.yaw + 540) % 360) - 180;
          }
          // 2) Action selection + snapshot crossfade. Every action starts at local time 0 and the mixer eases
          //    from the previous visible pose, so actions connect smoothly without pops (including walk start/stop).
          const desired = walking ? 'walk' : (mode || 'idle');
          if (st.action === null) { st.action = desired; st.lt = 0; }
          else if (desired !== st.action) {
            for (const c of POSE_KEYS) st.from[c] = st.cur[c] === undefined ? REST_POSE[c] : st.cur[c];
            const toDef = actionDefs[desired] || actionDefs.idle;
            st.blendDur = Math.max(0.02, toDef.blend || 0.36);
            st.blend = st.blendDur;
            st.action = desired; st.lt = 0;
          }
          st.lt += step;
          const targetDef = actionDefs[st.action] || actionDefs.idle;
          const walkingNow = st.action === 'walk';
          const gaitNow = walkingNow || !!targetDef.gait;
          const rawSpeed = +ch.speed;
          const walkSpeed = gaitNow ? (Number.isFinite(rawSpeed) && rawSpeed > 0.05 ? rawSpeed : 0.62) : 0;
          if (gaitNow) st.walkPhase += walkSpeed * WALK_RATE * step;
          const ctx = { id, look: L, rig: (sceneCfg.rigs && sceneCfg.rigs[id]) || INK_RIGS[id] || null, spirit, walking: gaitNow, speed: walkSpeed, walkPhase: st.walkPhase, now: t };
          for (const c of POSE_KEYS) st.target[c] = REST_POSE[c];
          const res = targetDef.fn(st.lt, ph, info, ctx) || EMPTY_OBJECT;
          for (const c of POSE_KEYS) { const v = res[c]; if (v !== undefined) st.target[c] = +v; }
          st.target.mark = res.mark === true;
          st.props = res.props !== undefined ? res.props : (targetDef.props || null);
          // 3) Blend target action against the snapshot taken when the action changed.
          let w = 1;
          if (st.blend > 0) {
            st.blend = Math.max(0, st.blend - step);
            const u = Math.min(1, Math.max(0, 1 - st.blend / st.blendDur));
            w = u * u * (3 - 2 * u);
          }
          for (const c of POSE_KEYS) {
            const to = st.target[c], from = st.from[c];
            if (w >= 1 || from === undefined) st.cur[c] = to;
            else if (c === 'spin') {
              // Yaw offsets blend along the shortest arc so finishing a 360°/720° spin never unwinds backwards.
              const d = ((to - from + 540) % 360) - 180;
              st.cur[c] = from + d * w;
            } else st.cur[c] = from + (to - from) * w;
          }
          const cur = st.cur;
          const rootY = st.y + cur.bob;
          const showMark = markWanted || st.target.mark || !!(state.cfg.forceMark && state.cfg.forceMark[id]);
          state.pos[id] = { x: st.x, y: (spirit ? 1.6 : 2.05) * h, z: st.z };
          idx++;
          finishPose(st, id, rootY, showMark, t, ph, P, k);
        }
      }
    });
    W.puppet = puppet;
    W.inkActors = inkActors;
    W.setForceMark = (id, on) => { if (!state.cfg.forceMark) state.cfg.forceMark = {}; state.cfg.forceMark[id] = !!on; };
    // Mesh actors carry their "!" mark as a free bone splat whose rest spot is far outside the room. The CPU frustum cull
    // reads rest positions, so stand it down (a non-empty moving list) when no other animated splat already does.
    if (freeMarks.length && W.moving && !W.moving.length) W.moving = Int32Array.of(parts[freeMarks[0]].ids[0]);
    if (opts && opts.actors) W.direct(opts.actors);
    return puppet;
  }

  const api = { CAST_PAL, CB, C, PAIR, M, CM, E, skinMat, padPalette, LOOKS, CORE_IDS, EXTRA_IDS, ALL_IDS, lookOf, restFor, sculptPerson, sculptInkMark, makeInkActor, inkPose, inkWeight, attachCast, patrol, makeSchedule, walkPose, DEFAULT_ACTIONS, REST_POSE, POSE_KEYS, INK_RIGS, INK_IDS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EGCast = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
