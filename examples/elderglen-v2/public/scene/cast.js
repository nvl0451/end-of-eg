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
    // ---- arms (two segments: upper arm tagged armL/R, forearm+hand tagged foreL/R) ----
    for (const s of [-1, 1]) {
      const n = s < 0 ? 'armL' : 'armR', fn = s < 0 ? 'foreL' : 'foreR';
      const sh = [s * 0.255 * w, shY - 0.03, 0], el = [s * 0.3 * w, shY - 0.24 * h, 0.015], hd = [s * 0.31 * w, hipY + 0.1 * h, 0.07];
      S.tube([sh, el], 0.082, 0.062, cloth, o(n, { res: res * 0.85 }));
      S.tube([el, hd], 0.062, 0.058, cloth, o(fn, { res: res * 0.85 }));
      S.ball([s * 0.31 * w, hipY + 0.04 * h, 0.075], [0.05, 0.06, 0.045], skin, o(fn, { res: res * 0.8 }));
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
    // rage mark: a floating red "!" that only shows when provoked
    const mk = tag('mark'), my = 2.22 * h;
    S.box([0, my + 0.1, 0], [0.045, 0.15, 0.045], E(C.RAGE), { tag: mk, res: 0.06, ghost: true });
    S.ball([0, my - 0.14, 0], [0.06, 0.06, 0.06], E(C.RAGE), { tag: mk, res: 0.055, ghost: true });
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
    const mk = tag('mark'), my = 2.2 * h;
    S.box([0, my + 0.1, 0], [0.045, 0.15, 0.045], { r: [CB + C.RAGE], em: true, ghost: true }, { tag: mk, res: 0.06 });
    S.ball([0, my - 0.14, 0], [0.06, 0.06, 0.06], { r: [CB + C.RAGE], em: true, ghost: true }, { tag: mk, res: 0.055 });
  }

  // Imported ink characters (see tools/prep_cast_mesh.py, simplify_cast.mjs, build_ink_cast.py):
  // native Ink Studio indexed scene meshes (QEM-reduced UV mesh + indexed pigment atlas from the Tripo GLB),
  // skinned here with rigid puppet-part weights driven by the same pose channels as the splat cast.
  const INK_IDS = ['mira', 'bram'];
  const INK_RIGS = {
    mira: { armDrop: 34, pivots: { torso: [0, 1.05, 0], head: [0, 1.62, 0], armL: [-0.275, 1.50, 0.02], elbowL: [-0.527, 1.245, 0.0], armR: [0.275, 1.50, 0.02], elbowR: [0.527, 1.245, 0.0], legL: [-0.105, 1.0, 0], kneeL: [-0.11, 0.55, 0.0], legR: [0.105, 1.0, 0], kneeR: [0.11, 0.55, 0.0], mark: [0, 2.30, 0] } },
    bram: { armDrop: 32, pivots: { torso: [0, 1.05, 0], head: [0, 1.62, 0], armL: [-0.28, 1.50, 0.02], elbowL: [-0.545, 1.245, 0.0], armR: [0.28, 1.50, 0.02], elbowR: [0.545, 1.245, 0.0], legL: [-0.115, 1.0, 0], kneeL: [-0.12, 0.55, 0.0], legR: [0.115, 1.0, 0], kneeR: [0.12, 0.55, 0.0], mark: [0, 2.30, 0] } }
  };
  // Skinning bones: 0 root/pelvis, 1 torso (waist joint), 2 head, 3 armL upper, 4 foreL, 5 armR upper, 6 foreR,
  // 7 legL thigh, 8 shinL, 9 legR thigh, 10 shinR. Torso bends at the waist without leaning the legs.
  const BONE_NAMES = ['torso', 'head', 'armL', 'elbowL', 'armR', 'elbowR', 'legL', 'kneeL', 'legR', 'kneeR'];
  const DEG = Math.PI / 180;
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const smooth = (a, b, t) => { const u = clamp01((t - a) / (b - a)); return u * u * (3 - 2 * u); };

  // Floating rage "!" mark (hidden until provoked) stays a splat part; the character body is the mesh.
  function sculptInkMark(S, B, id, rest, opts = {}) {
    if (opts.mark === false) return null;
    // baked at character space (the puppet's free part pivot is [0, 2.30, 0]): stays inside the room so the CPU frustum cull keeps it
    const rx = 0, ry = 0, rz = 0, my = 2.3, mark = B.P[CB + C.RAGE], mids = [];
    const dash = [[0, my + 0.1, 0, 0.045, 0.15, 0.045], [0, my - 0.14, 0, 0.06, 0.06, 0.06]];
    for (const [dx, dy, dz, hx, hy, hz] of dash) for (let yy = -hy; yy <= hy + 1e-6; yy += 0.05) for (let xx = -hx; xx <= hx + 1e-6; xx += 0.045) { mids.push(B.count()); B.iso(rx + dx + xx, ry + dy + yy, rz + dz, 0.032, mark, 3); }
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
        const upper = s < 0 ? 3 : 5, fore = s < 0 ? 4 : 6;
        const foreW = smooth(0.43, 0.60, t);
        if (foreW <= 0.001) return [upper, armW, 1]; // shoulder blends into torso
        if (foreW >= 0.999) return [fore, 1, fore]; // forearm + hand: full child chain
        // around the elbow: blend upper arm <-> forearm (normalize so weights sum to 1)
        const wf = armW * foreW, wu = armW * (1 - foreW), sum = wf + wu || 1;
        return [fore, wf / sum, upper];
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
        const thigh = x < 0 ? 7 : 9, shin = x < 0 ? 8 : 10;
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
    const actor = { id, mesh, SM, base: D.points, posed: new Float32Array(D.points.length), part, part2, w, nv, pivots, rig, mats: null,
      internals, layer: internals?.layer, drawIndices: di, slotStart, slotList, F: new Float32Array(99), B: new Float32Array(33) };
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
    // 1 torso (waist: lean/twist/roll), 2 head, 3 armL, 4 foreL, 5 armR, 6 foreR, 7 legL, 8 shinL, 9 legR, 10 shinR
    bone(1, 0, eulerDeg(c.lean || 0, c.twist || 0, c.roll || 0), pa[1]);
    bone(2, 1, eulerDeg(c.headX || 0, c.headY || 0, c.headZ || 0), pa[2]);
    const armL = eulerDeg(c.armLx || 0, c.armLy || 0, (c.armLz || 0) + ad);
    bone(3, 1, armL, pa[3]);
    bone(4, 3, eulerDeg(c.elbowL || 0, c.elbowLy || 0, c.elbowLz || 0), pa[4]);
    const armR = eulerDeg(c.armRx || 0, c.armRy || 0, (c.armRz || 0) - ad);
    bone(5, 1, armR, pa[5]);
    bone(6, 5, eulerDeg(c.elbowR || 0, c.elbowRy || 0, c.elbowRz || 0), pa[6]);
    const legL = eulerDeg(c.legL || 0, c.legLy || 0, c.legLz || 0);
    bone(7, 0, legL, pa[7]);
    bone(8, 7, eulerDeg(c.kneeL || 0, 0, 0), pa[8]);
    const legR = eulerDeg(c.legR || 0, c.legRy || 0, c.legRz || 0);
    bone(9, 0, legR, pa[9]);
    bone(10, 9, eulerDeg(c.kneeR || 0, 0, 0), pa[10]);

    const base = actor.base, out = actor.posed, part = actor.part, part2 = actor.part2, w = actor.w, nv = actor.nv;
    const sq = c.squash || 0, sx = 1 - sq * 0.5, sy = 1 + sq, hasScale = Math.abs(sx - 1) > 1e-5 || Math.abs(sy - 1) > 1e-5;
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
    'armLx', 'armLy', 'armLz', 'elbowL', 'elbowLy', 'elbowLz', 'armRx', 'armRy', 'armRz', 'elbowR', 'elbowRy', 'elbowRz',
    'legL', 'legLy', 'legLz', 'kneeL', 'legR', 'legRy', 'legRz', 'kneeR', 'headX', 'headY', 'headZ'];
  const REST_POSE = {
    bob: 0.01, bodyLean: 0, bodyRoll: 0, lean: 0, twist: 0, roll: 0, spin: 0, squash: 0,
    armLx: 0, armLy: 0, armLz: -4, elbowL: 0, elbowLy: 0, elbowLz: 0, armRx: 0, armRy: 0, armRz: 4, elbowR: 0, elbowRy: 0, elbowRz: 0,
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
        bob: -0.42 + 0.004 * Math.sin(t * 1.4 + ph), lean: 3 + 0.8 * Math.sin(t * 0.7 + ph), roll: 0.6 * Math.sin(t * 0.5 + ph), twist: 2 * lk,
        legL: -86, legR: -86, kneeL: 84, kneeR: 84, legLz: -8, legRz: 8,
        armLx: -6 + 1.2 * sw, armLz: 18, elbowL: -70 + 2 * sw, elbowLz: 42,
        armRx: -6 - 1.2 * sw, armRz: -18, elbowR: -70 - 2 * sw, elbowRz: -42,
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
      const s = Math.sin(t * 1.7 + ph), s2 = Math.sin(t * 0.9 + ph * 1.3);
      return {
        bob: 0.006 + 0.004 * Math.sin(t * 1.2 + ph), lean: 2 + 0.6 * s, twist: -4 + 2 * s2, roll: 0.8 * s2,
        kneeL: 3, kneeR: 3, legL: -2, legR: 2, legLz: -3, legRz: 3,
        armRx: -105 + 2 * s, armRz: -20, elbowR: -78 - 3 * s, elbowRz: -92 + 4 * s,
        armLx: -4 + 1.5 * s2, armLz: 32, elbowL: -68 + 2 * s2, elbowLz: 26,
        headX: 6 + 2 * Math.sin(t * 0.9 + ph), headY: 8 * s2, headZ: 5 + 1.5 * s2
      };
    }),
    arms_crossed: LOOP('Ambient', 'Arms crossed', 0.4, (t, ph) => {
      const s = Math.sin(t * 1.1 + ph), lk = Math.sin(t * 0.5 + ph);
      return {
        bob: 0.008 + 0.005 * Math.sin(t * 1.1 + ph), lean: -2 + 0.5 * Math.sin(t * 0.7 + ph), roll: 0.6 * Math.sin(t * 0.45 + ph), twist: 2 * lk,
        kneeL: 3, kneeR: 3, legL: -2, legR: 2, legLz: -4, legRz: 4,
        armLx: -6 + 1.2 * s, armLz: 26, elbowL: -74, elbowLz: 106 + 2 * s,
        armRx: -20 - 1.2 * s, armRz: -24, elbowR: -88, elbowRz: -110 - 2 * s,
        headY: 16 * lk, headX: 0.5, headZ: 1 * Math.sin(t * 0.4 + ph)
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
        bob: 0.008 + 0.004 * Math.sin(t * 4.5 + ph), lean: 2 + 1.2 * Math.sin(t * 1.4 + ph), roll: 1.2 * Math.sin(t * 0.9 + ph), twist: 5 * c,
        kneeL: 3, kneeR: 3, legL: -2, legR: 2, legLz: -3, legRz: 3,
        headX: 2 + 1.8 * Math.sin(t * 2.4 + ph), headY: 11 * Math.sin(t * 1.1 + ph * 1.4), headZ: 2 * Math.sin(t * 1.5 + ph),
        armLx: -36 + 4 * b, armLz: 30, armLy: 6 * b, elbowL: -88 + 12 * b, elbowLz: 58 + 6 * c,
        armRx: -42 + 5 * a, armRz: -28, armRy: -6 * a, elbowR: -84 + 14 * a, elbowRz: -60 - 6 * c
      };
    }),
    listen: LOOP('Social', 'Listen', 0.36, (t, ph) => {
      const s = Math.sin(t * 2.2 + ph), b = Math.sin(t * 0.6 + ph);
      return {
        bob: 0.008 + 0.004 * Math.sin(t * 1.2 + ph), lean: 5 + 1.2 * Math.sin(t * 1.5 + ph), roll: 2 + 1 * b, twist: -3 + 2 * b,
        kneeL: 3, kneeR: 3, legL: -2, legR: 2, legLz: -3, legRz: 3,
        headX: 2 + 1.5 * s, headY: -8 + 4 * b, headZ: 7,
        armRx: -100 + 2 * s, armRz: -26, elbowR: -88 + 2 * s, elbowRz: -70,
        armLx: -4 + 1.5 * b, armLz: 9, elbowL: -10, elbowLz: 2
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
      const e = envelope(t, 0.32, 1.4, 0.98), w = Math.sin(t * 9);
      return {
        armRx: -8 * e, armRz: 4 + (126 + 6 * w) * e, armRy: 8 * e,
        elbowR: (-22 + 10 * w) * e, elbowRz: (-15 + 18 * Math.sin(t * 9 + 0.5)) * e,
        armLx: 2 * Math.sin(t * 1.5), armLz: 9, elbowL: -10, elbowLz: 2,
        headZ: -5 * e, headY: -10 * e, lean: -1 * e, roll: -1.5 * e, twist: -3 * e, bob: 0.008 + 0.008 * e * Math.abs(Math.sin(t * 4.5)), kneeL: 2, kneeR: 2
      };
    }),
    beckon: LOOP('Social', 'Beckon', 0.34, (t, ph) => {
      const w = Math.sin(t * 5 + ph), b = Math.sin(t * 1.2 + ph);
      return {
        ...HIP_L,
        bob: 0.008 + 0.004 * Math.sin(t * 4 + ph), lean: 4 + 1 * b, twist: 3 * b, roll: 0.8 * b, headX: 2, headY: -6 + 3 * b,
        kneeL: 3, kneeR: 3, legL: -2, legR: 2, legLz: -3, legRz: 3,
        armRx: -60 + 3 * Math.sin(t * 2.5 + ph), armRz: -20, armRy: 8 * w, elbowR: -80 - 20 * w, elbowRz: -60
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
        armRx: -100 * e, armRy: 0, armRz: -30 * e, elbowR: -80 * e, elbowRy: 0, elbowRz: -70 * e,
        armLx: -4 * e, armLy: 0, armLz: 9 * e, elbowL: -8 * e, elbowLy: 0, elbowLz: 2 * e,
        lean: -2 * e, twist: -3 * e, headX: -3 * e, headZ: -2 * e, bob: 0.008 + 0.004 * e, squash: 0.015 * e, kneeL: 2 + 2 * e, kneeR: 2 + 2 * e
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
      const c = 0.5 + 0.5 * Math.sin(t * 11 + ph), b = Math.sin(t * 1.5 + ph);
      return {
        bob: 0.008 + 0.006 * c, lean: 2, twist: 2 * b, headX: -2, headY: 5 * b, headZ: 2 * b,
        kneeL: 4, kneeR: 4, legL: -2, legR: 2, legLz: -3, legRz: 3,
        armLx: -32 - 4 * c, armLz: 22, elbowL: -46 - 8 * c, elbowLz: 70 + 30 * c,
        armRx: -32 - 4 * c, armRz: -22, elbowR: -46 - 8 * c, elbowRz: -70 - 30 * c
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
      const sob = Math.sin(t * 6 + ph), sh = Math.abs(sob), s = Math.sin(t * 2 + ph);
      return {
        bob: 0.004 + 0.01 * sh, lean: 8 + 1.5 * Math.sin(t * 3 + ph), roll: 1.2 * Math.sin(t * 1.5 + ph), squash: -0.018,
        kneeL: 8 + 3 * sh, kneeR: 8 + 3 * sh, legL: -8, legR: -8, legLz: -3, legRz: 3,
        armLx: -128 + 2 * s, armLz: 18, elbowL: -70 + 3 * sh, elbowLz: 85,
        armRx: -128 - 2 * s, armRz: -18, elbowR: -70 - 3 * sh, elbowRz: -85,
        headX: 15 + 3 * sh, headY: 4 * Math.sin(t * 0.8 + ph), headZ: 2 * Math.sin(t * 3 + ph)
      };
    }),
    plead: LOOP('Social', 'Plead', 0.38, (t, ph) => {
      const w = Math.sin(t * 3 + ph);
      return {
        bob: 0.008 + 0.006 * Math.sin(t * 2.6 + ph), lean: 8 + 2 * Math.sin(t * 1.8 + ph), twist: 2 * w,
        headX: -6 + 2 * Math.sin(t * 2.2 + ph), headY: 5 * Math.sin(t * 0.9 + ph), headZ: 3 * Math.sin(t * 1.5 + ph),
        kneeL: 12, kneeR: 12, legL: -8, legR: -8, legLz: -4, legRz: 4,
        armLx: -40 + 3 * w, armLz: 18, elbowL: -70 - 4 * w, elbowLz: 98,
        armRx: -40 - 3 * w, armRz: -18, elbowR: -70 + 4 * w, elbowRz: -98
      };
    }),
    toast: LOOP('Social', 'Raise a toast', 0.36, (t, ph) => {
      const s = Math.sin(t * 2 + ph), b = Math.sin(t * 1.6 + ph);
      return {
        bob: 0.008 + 0.005 * Math.sin(t * 1.6 + ph), lean: -4 + 1 * Math.sin(t * 1.2 + ph), roll: 1 * Math.sin(t * 1.2 + ph), twist: 4 * b,
        headX: -8, headY: 6 * b, headZ: -3,
        kneeL: 3, kneeR: 3, legL: -2, legR: 2, legLz: -3, legRz: 3,
        armRx: -150 + 5 * s, armRy: 12 * b, armRz: -25, elbowR: -85 + 5 * s, elbowRz: -5,
        armLx: -4 + 1.5 * b, armLz: 9, elbowL: -10, elbowLz: 2
      };
    }),
    drink: LOOP('Social', 'Drink', 0.36, (t, ph) => {
      const s = Math.sin(t * 1.4 + ph);
      return {
        ...HIP_L,
        bob: 0.008 + 0.004 * Math.sin(t * 1.2 + ph), lean: -2, twist: 2 * s, headX: -10 + 2 * Math.sin(t * 2 + ph), headY: 6 * Math.sin(t * 0.4 + ph), headZ: -2,
        kneeL: 3, kneeR: 3, legL: -2, legR: 2, legLz: -3, legRz: 3,
        armRx: -125 + 2 * s, armRz: -8, elbowR: -50 + 4 * s, elbowRz: -115
      };
    }),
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
      const w = Math.sin(t * 4 + ph), b = Math.abs(w);
      return {
        bob: 0.006 + 0.01 * b, lean: 11 + 2 * w, roll: 2 * Math.sin(t * 2 + ph), twist: 5 * Math.sin(t * 2 + ph), headX: 1, headY: 6 * w,
        kneeL: 9, kneeR: 9, legL: -6, legR: -6, legLz: -8, legRz: 8,
        armLx: -60 + 6 * w, armLz: 20, elbowL: -80 + 16 * w, elbowLz: 55,
        armRx: -60 - 6 * w, armRz: -20, elbowR: -80 - 16 * w, elbowRz: -55
      };
    }),
    flex: LOOP('Social', 'Flex', 0.36, (t, ph) => {
      const w = Math.sin(t * 4 + ph), b = Math.abs(w);
      return {
        bob: 0.008 + 0.006 * b, lean: -5 + 1 * Math.sin(t * 2 + ph), roll: 2 * Math.sin(t * 1.5 + ph), twist: 3 * Math.sin(t * 1.5 + ph),
        headX: -2, headY: 6 * Math.sin(t * 1.5 + ph), squash: 0.012 * b,
        kneeL: 6, kneeR: 6, legL: -4, legR: 4, legLz: -8, legRz: 8,
        armLx: -40 + 2 * w, armLz: -95, elbowL: -110 + 4 * w, elbowLz: 40,
        armRx: -40 - 2 * w, armRz: 95, elbowR: -110 - 4 * w, elbowRz: -40
      };
    }),
    sneeze: ONE('Social', 'Sneeze', 0.2, 1.45, t => {
      const up = envelope(t, 0.3, 0.12, 0.45), down = envelope(t, 0.44, 0.12, 0.69);
      const reach = Math.min(1, up + down);
      return {
        headX: -22 * up + 30 * down, lean: -8 * up + 16 * down, bob: 0.008 - 0.03 * down + 0.008 * up, squash: -0.02 * down + 0.02 * up,
        twist: 3 * down,
        kneeL: 2 + 4 * up + 12 * down, kneeR: 2 + 4 * up + 12 * down, legL: -4 * up - 9 * down, legR: -4 * up - 9 * down, legLz: -3 * reach, legRz: 3 * reach,
        armLx: -100 * up - 35 * down, armLz: 14 * up + 10 * down, elbowL: -78 * up - 45 * down, elbowLz: 78 * up + 45 * down,
        armRx: -100 * up - 35 * down, armRz: -14 * up - 10 * down, elbowR: -78 * up - 45 * down, elbowRz: -78 * up - 45 * down
      };
    }),
    stretch: ONE('Social', 'Stretch', 0.35, 2.45, t => {
      const e = envelope(t, 0.55, 0.75, 0.8), sw = Math.sin(t * 1.4);
      return {
        bob: 0.008 + 0.04 * e, squash: 0.055 * e, lean: -8 * e, roll: 1.5 * e * Math.sin(t * 1.1),
        kneeL: 2 + 3 * e, kneeR: 2 + 3 * e, legL: -3 * e, legR: -3 * e, legLz: -3 * e, legRz: 3 * e,
        armLx: -160 * e + 5 * e * sw, armLy: 0, armLz: 4 * e, elbowL: -12 * e, elbowLz: 8 * e,
        armRx: -160 * e - 5 * e * sw, armRy: 0, armRz: -4 * e, elbowR: -12 * e, elbowRz: -8 * e,
        headX: -10 * e, headY: 6 * e * Math.sin(t * 0.9)
      };
    }),
    yawn: ONE('Social', 'Yawn', 0.3, 2.4, t => {
      const e = envelope(t, 0.4, 1.0, 0.65);
      return {
        armRx: -125 * e, armRy: 0, armRz: -8 * e, elbowR: -60 * e, elbowRz: -108 * e,
        armLx: -158 * e, armLy: 0, armLz: 4 * e, elbowL: -14 * e, elbowLz: 6 * e,
        headX: -13 * e, lean: -4 * e, roll: -2 * e, twist: 4 * e, squash: 0.04 * e, bob: 0.008 + 0.018 * e,
        kneeL: 2 + 3 * e, kneeR: 2 + 3 * e
      };
    }),

    // ================================================================ WORK / TAVERN
    serve: LOOP('Work', 'Serve tray', 0.38, (t, ph) => {
      const a = Math.sin(t * 1.3 + ph), b = Math.sin(t * 1.5 + ph), lk = Math.sin(t * 0.6 + ph);
      return {
        bob: 0.008 + 0.006 * Math.sin(t * 1.5 + ph), lean: 2, roll: 0.8 * b, twist: 3 * lk,
        kneeL: 4, kneeR: 4, legL: -3, legR: 3, legLz: -4, legRz: 4,
        armLx: -30 + 2 * a, armLz: 8, elbowL: -55 + 2 * b, elbowLz: 55,
        armRx: -30 - 2 * a, armRz: -8, elbowR: -55 - 2 * b, elbowRz: -55,
        headX: 3, headY: 10 + 16 * lk, headZ: 1.5 * lk
      };
    }),
    work: LOOP('Work', 'Wipe tankards', 0.38, (t, ph) => {
      const w = Math.sin(t * 3.1 + ph), w2 = Math.sin(t * 1.8 + ph);
      return {
        bob: 0.008 + 0.004 * Math.abs(w), lean: 5 + 1 * Math.sin(t * 1.2 + ph), roll: 0.6 * Math.sin(t * 1.1 + ph), twist: 3 * w2,
        kneeL: 4, kneeR: 4, legL: -3, legR: 3, legLz: -3, legRz: 3,
        armRx: -34 + 4 * w, armRz: -8, armRy: 10 * w, elbowR: -58 + 14 * w, elbowRz: -50 - 10 * w2,
        armLx: -32 + 2 * w2, armLz: 8, elbowL: -58 + 3 * w2, elbowLz: 56,
        headX: 15, headY: 5 + 6 * Math.sin(t * 0.7 + ph)
      };
    }),
    stir: LOOP('Work', 'Stir cauldron', 0.36, (t, ph) => {
      const w = Math.sin(t * 2.2 + ph), w2 = Math.sin(t * 1.9 + ph + 1);
      return {
        bob: 0.008 + 0.004 * Math.abs(w), lean: 8 + 1.2 * Math.sin(t * 2.2 + ph), roll: 1.8 * w, twist: 2 * w2,
        kneeL: 6, kneeR: 6, legL: -5, legR: 1, legLz: -4, legRz: 4,
        armLx: -32 + 4 * w2, armLz: 8, elbowL: -62 + 4 * w2, elbowLz: 52 + 6 * w,
        armRx: -36 - 4 * w, armRz: -8, elbowR: -64 - 9 * w, elbowRz: -50 - 8 * w2, armRy: 14 * w,
        headX: 17, headY: 6 * Math.sin(t * 0.6 + ph)
      };
    }),
    pour: LOOP('Work', 'Pour drinks', 0.36, (t, ph) => {
      const tilt = 0.5 + 0.5 * Math.sin(t * 1.8 + ph), s = Math.sin(t * 1.8 + ph);
      return {
        bob: 0.008 + 0.004 * Math.sin(t * 3.6 + ph), lean: 6 + 1.8 * tilt, twist: -4 * tilt, roll: 1.2 * s, headX: 13,
        kneeL: 5, kneeR: 5, legL: -4, legR: 2, legLz: -4, legRz: 4,
        armRx: -36 + 3 * tilt, armRz: -8, armRy: -30 - 18 * tilt, elbowR: -62 + 5 * tilt, elbowRz: -50,
        armLx: -32 + 2 * s, armLz: 8, elbowL: -60 + 3 * s, elbowLz: 54,
        headY: 4 * Math.sin(t * 0.9 + ph)
      };
    }),
    wipe_table: LOOP('Work', 'Wipe table', 0.38, (t, ph) => {
      const w = Math.sin(t * 4.2 + ph), w2 = Math.sin(t * 4.2 + ph + 1.3);
      return {
        bob: -0.06 + 0.004 * Math.abs(w), lean: 28 + 3 * Math.sin(t * 2.1 + ph), roll: 4 * w, twist: 4 * w2, headX: 12, headY: 5 * w,
        legL: -12, legR: -10, kneeL: 22, kneeR: 18, legLz: -8, legRz: 8,
        armLx: -55 + 5 * w, armLz: 10, elbowL: -18 + 5 * w2, elbowLz: 22,
        armRx: -58 - 5 * w, armRz: -10, elbowR: -22 - 5 * w2, elbowRz: -22
      };
    }),
    sweep: LOOP('Work', 'Sweep floor', 0.36, (t, ph) => {
      const w = Math.sin(t * 2.4 + ph);
      return {
        bob: -0.02 + 0.005 * Math.abs(w), lean: 14 + 2 * w, roll: 5 * w, twist: 12 * w, headX: 8, headY: 6 * w,
        legL: -12 + 5 * w, legR: -12 - 5 * w, kneeL: 22 + 5 * w, kneeR: 22 - 5 * w, legLz: -6, legRz: 6,
        armLx: -42 + 6 * w, armLz: 12, elbowL: -30 + 8 * w, elbowLz: 30,
        armRx: -58 - 6 * w, armRz: -6, armRy: -10 * w, elbowR: -56 - 6 * w, elbowRz: -40
      };
    }),
    hammer: LOOP('Work', 'Hammer', 0.32, (t, ph) => {
      const p = (t * 1.45 + ph) % 1, up = p < 0.62 ? easeUnit(p / 0.62) : 1 - easeUnit((p - 0.62) / 0.2);
      const strike = 1 - up;
      return {
        bob: -0.014 - 0.008 * strike, lean: 8 + 7 * strike, twist: -6 * strike, roll: -2 * up, headX: 12,
        legL: -8, legR: 6, kneeL: 14, kneeR: 12, legLz: -8, legRz: 8,
        armRx: -55 - 95 * up, armRz: -8, armRy: 10 * up, elbowR: -25 - 70 * up, elbowRz: -25,
        armLx: -42 + 2 * up, armLz: 8, elbowL: -55 + 4 * up, elbowLz: 40
      };
    }),
    juggle: LOOP('Work', 'Juggle', 0.34, (t, ph) => {
      const w = Math.sin(t * 8 + ph), w2 = Math.cos(t * 8 + ph);
      return {
        bob: 0.01 + 0.012 * Math.abs(w), lean: -2, roll: 2 * w, twist: 3 * w2, headX: -12 + 4 * Math.sin(t * 16 + ph), headY: 6 * Math.sin(t * 4 + ph),
        kneeL: 5 + 2 * Math.abs(w), kneeR: 5 + 2 * Math.abs(w), legL: -4, legR: 4, legLz: -4, legRz: 4,
        armLx: -78 + 14 * w, armLz: 10, elbowL: -70 + 20 * w, elbowLz: 35,
        armRx: -78 - 14 * w, armRz: -10, elbowR: -70 - 20 * w, elbowRz: -35
      };
    }),
    play_lute: LOOP('Work', 'Play lute', 0.36, (t, ph) => {
      const w = Math.sin(t * 9 + ph), w2 = Math.sin(t * 4.5 + ph);
      return {
        bob: 0.008 + 0.004 * w2, lean: 5, roll: 1.5 * w2, twist: 4 * w2, headX: 12, headY: 6 * Math.sin(t * 1.4 + ph),
        kneeL: 5, kneeR: 5, legL: -4, legR: 3, legLz: -4, legRz: 4,
        armLx: -30 + 3 * Math.sin(t * 4.5 + ph + 1), armLz: 4, elbowL: -50 + 4 * w2, elbowLz: 60,
        armRx: -28 - 3 * w, armRz: -8, armRy: 10 * w2, elbowR: -70 - 10 * w, elbowRz: -62
      };
    }),

    // ================================================================ MOVEMENT
    walk: LOOP('Movement', 'Walk', 0.26, (t, ph, info, ctx) => walkPose(ctx.walkPhase, ctx.spirit), { gait: true }),
    walk_carry: LOOP('Movement', 'Walk carrying', 0.34, (t, ph, info, ctx) => {
      const p = walkPose(ctx.walkPhase, ctx.spirit), s = Math.sin(ctx.walkPhase);
      return {
        ...p, lean: (p.lean || 0) + 3, twist: 2 * s, headX: -2,
        armLx: -32 + 2 * s, armLz: 8, elbowL: -66 + 2 * s, elbowLz: 48,
        armRx: -32 - 2 * s, armRz: -8, elbowR: -66 - 2 * s, elbowRz: -48
      };
    }, { gait: true }),
    run: LOOP('Movement', 'Run', 0.22, (t, ph, info, ctx) => {
      const f = ctx.walkPhase * 1.55, s = Math.sin(f), c2 = Math.sin(f * 2);
      return {
        bob: 0.012 + 0.035 * (0.5 - 0.5 * Math.cos(f * 2)), lean: 12 + 1.5 * c2, roll: 0.7 * Math.sin(f + 1.2), twist: 4 * s,
        legL: s * 40 - 4, legR: -s * 40 - 4, kneeL: 12 + 42 * Math.max(0, -s) + 8 * Math.max(0, s), kneeR: 12 + 42 * Math.max(0, s) + 8 * Math.max(0, -s), legLz: -4, legRz: 4,
        armLx: -s * 36 - 22, armRx: s * 36 - 22, armLz: 8, armRz: -8, armLy: 6, armRy: -6,
        elbowL: -86 + 12 * c2, elbowR: -86 - 12 * c2, elbowLz: 26, elbowRz: -26,
        headX: -4 + 1.5 * c2, headY: 2 * s
      };
    }, { gait: true }),
    sneak: LOOP('Movement', 'Sneak', 0.3, (t, ph, info, ctx) => {
      const f = ctx.walkPhase * 0.72, s = Math.sin(f);
      return {
        bob: -0.28 + 0.012 * (0.5 - 0.5 * Math.cos(f * 2)), lean: 20 + 1 * Math.sin(f * 2), roll: 0.4 * Math.sin(f), twist: 5 * Math.sin(f * 0.5),
        legL: -42 + s * 20, legR: -42 - s * 20, kneeL: 82 + 12 * Math.max(0, -s), kneeR: 82 + 12 * Math.max(0, s), legLz: -10, legRz: 10,
        armLx: -38 + s * 8, armRx: -38 - s * 8, armLz: 12, armRz: -12, elbowL: -68 - 8 * s, elbowR: -68 + 8 * s, elbowLz: 35, elbowRz: -35,
        headX: -8, headY: 18 * Math.sin(f * 0.5), headZ: 2 * Math.sin(f * 0.5)
      };
    }, { gait: true }),
    flee: LOOP('Movement', 'Flee in panic', 0.2, (t, ph, info, ctx) => {
      const f = ctx.walkPhase * 1.72, s = Math.sin(f);
      return {
        bob: 0.02 + 0.04 * (0.5 - 0.5 * Math.cos(f * 2)), lean: 14 + 2 * Math.sin(f * 2), roll: 1.2 * Math.sin(f), twist: 5 * s,
        legL: s * 46, legR: -s * 46, kneeL: 12 + 48 * Math.max(0, -s) + 8 * Math.max(0, s), kneeR: 12 + 48 * Math.max(0, s) + 8 * Math.max(0, -s), legLz: -6, legRz: 6,
        armLx: -148 + 14 * s, armRx: -148 - 14 * s, armLz: -8, armRz: 8, elbowL: -42 + 16 * s, elbowR: -42 - 16 * s, elbowLz: 12, elbowRz: -12,
        headX: -8, headY: 10 * Math.sin(f * 0.5), headZ: 3 * Math.sin(f * 0.5)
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
    faint: ONE('Movement', 'Faint and rise', 0.3, 3.0, t => {
      const fall = easeUnit(Math.min(1, Math.max(0, t / 0.9)));
      const rise = easeUnit(Math.min(1, Math.max(0, (t - 2.05) / 0.85)));
      const down = fall * (1 - rise);
      return {
        bodyLean: 84 * down, bodyRoll: 2 * down, headY: 34 * down, headX: -6 * down, bob: 0.008 + 0.03 * down, squash: -0.03 * down,
        legL: -10 * down, kneeL: 2 + 16 * down, legLz: -8 * down, legR: -8 * down, kneeR: 2 + 14 * down, legRz: 8 * down,
        armLx: 4 * down, armLz: -22 * down, elbowL: -8 * down, elbowLz: 4 * down,
        armRx: 2 * down, armRz: 22 * down, elbowR: -8 * down, elbowRz: -4 * down
      };
    }),
    dead: LOOP('Movement', 'Collapsed', 0.3, () => ({
      bodyLean: 84, bodyRoll: 2, headY: 34, headX: -6, bob: 0.03, squash: -0.03,
      legL: -10, kneeL: 18, legLz: -8, legR: -8, kneeR: 16, legRz: 8,
      armLx: 4, armLz: -22, elbowL: -8, elbowLz: 4, armRx: 2, armRz: 22, elbowR: -8, elbowRz: -4
    })),

    // ================================================================ COMBAT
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
        armLx: -55 + 2 * s, armLz: 16, elbowL: -70 + 3 * s, elbowLz: 45,
        armRx: -35 - 2 * s, armRz: -22, elbowR: -120 - 3 * s, elbowRz: -60
      };
    }),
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
      const ch = envelope(t, 0.18, 0.06, 0.34), ext = envelope(t, 0.28, 0.09, 0.58);
      return {
        bob: -0.02 * st + 0.015 * ext, lean: -12 * ext + 3 * st, roll: -4 * ext + 3 * st, spin: 10 * ext - 6 * ch, headX: 2, headY: 5 * ext,
        legR: -20 * ch - 68 * ext, legRz: 8 * ext, kneeR: 2 + 95 * ch * (1 - ext) + 3 * st, legL: 10 * st, legLz: -6 * st, kneeL: 2 + 18 * st,
        armLx: -45 - 4 * st, armLz: 20, elbowL: -85, elbowLz: 40,
        armRx: 14 * ext, armRz: 24 * st, elbowR: -55 - 10 * st, elbowRz: -12 * st
      };
    }),
    slash: ONE('Combat', 'Slash', 0.18, 0.9, t => {
      const p = Math.min(1, Math.max(0, t / 0.9)), st = Math.sin(Math.PI * p);
      const wind = envelope(t, 0.22, 0.08, 0.14), cut = envelope(t, 0.42, 0.12, 0.36);
      return {
        bob: -0.02 * st, lean: 4 + 9 * cut - 5 * wind, twist: -18 * wind + 24 * cut, spin: -15 * wind + 18 * cut, roll: -3 * cut + 4 * wind, headX: 4, headY: -8 * cut,
        legL: -22 * st, legLz: -12 * st, kneeL: 2 + 30 * st, legR: 14 * st, legRz: 12 * st, kneeR: 2 + 24 * st,
        armRx: -28 - 122 * wind - 10 * cut, armRz: -16 - 14 * wind + 34 * cut, armRy: -14 * wind - 16 * cut,
        elbowR: -24 - 76 * wind + 12 * cut, elbowRz: -8 + 18 * cut,
        armLx: -40 - 6 * cut, armLz: 20, elbowL: -84, elbowLz: 42
      };
    }),
    stab: ONE('Combat', 'Stab', 0.16, 0.64, t => {
      const p = Math.min(1, Math.max(0, t / 0.64)), st = Math.sin(Math.PI * p);
      const wind = envelope(t, 0.1, 0.07, 0.14), ext = envelope(t, 0.17, 0.1, 0.37);
      return {
        bob: -0.015 * st, lean: 4 + 8 * ext - 4 * wind, twist: 8 * wind - 12 * ext, spin: 8 * wind - 9 * ext, headX: 2,
        legL: -22 * st, legLz: -12 * st, kneeL: 2 + 30 * st, legR: 14 * st, legRz: 12 * st, kneeR: 2 + 24 * st,
        armRx: 8 * wind - 88 * ext, armRz: -20, armRy: 10 * ext, elbowR: -102 * wind - 8 * ext, elbowRz: -20,
        armLx: -45, armLz: 20, elbowL: -90, elbowLz: 42
      };
    }),
    block: LOOP('Combat', 'Block', 0.28, (t, ph) => {
      const s = Math.sin(t * 2.5 + ph);
      return {
        bob: -0.10 + 0.006 * Math.sin(t * 3 + ph), lean: 5 + 1 * Math.sin(t * 2 + ph), headX: 4, twist: 2 * Math.sin(t * 1.5 + ph),
        legL: -26, kneeL: 42, legLz: -12, legR: 14, kneeR: 32, legRz: 12,
        armLx: -70 + 2 * s, armLz: 20, elbowL: -105 + 2 * s, elbowLz: 55,
        armRx: -65 - 2 * s, armRz: -20, elbowR: -105 - 2 * s, elbowRz: -55
      };
    }),
    parry: ONE('Combat', 'Parry', 0.14, 0.6, t => {
      const e = envelope(t, 0.1, 0.14, 0.36);
      return {
        lean: 3 * e, twist: 12 * e, roll: -3 * e, spin: 10 * e, bob: -0.02 * e, headY: 4 * e,
        legL: -18 * e, legLz: -10 * e, kneeL: 2 + 26 * e, legR: 8 * e, legRz: 10 * e, kneeR: 2 + 22 * e,
        armRx: -55 * e, armRz: -20 + 40 * e, armRy: 20 * e, elbowR: -60 - 40 * e, elbowRz: -65 + 58 * e,
        armLx: -36 * e, armLz: 22 * e, elbowL: -85 * e, elbowLz: 42 * e
      };
    }),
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
      loop: def.loop !== false, dur: +def.dur > 0 ? +def.dur : 0, gait: !!def.gait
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
      for (const n of ['root', 'head', 'armL', 'foreL', 'armR', 'foreR', 'legL', 'shinL', 'legR', 'shinR', 'mark']) {
        const ids = tags[id + '.' + n]; if (!ids || !ids.length) continue;
        const p = { ids };
        if (n === 'head') { p.parent = id + '.root'; p.pivot = piv('head', 0, 1.64 * h, 0); }
        else if (n === 'armL') { p.parent = id + '.root'; p.pivot = piv('armL', -0.255 * w, 1.54 * h, 0); }
        else if (n === 'armR') { p.parent = id + '.root'; p.pivot = piv('armR', 0.255 * w, 1.54 * h, 0); }
        else if (n === 'foreL') { p.parent = tags[id + '.armL'] ? id + '.armL' : id + '.root'; p.pivot = piv('elbowL', -0.3 * w, 1.33 * h, 0.015); }
        else if (n === 'foreR') { p.parent = tags[id + '.armR'] ? id + '.armR' : id + '.root'; p.pivot = piv('elbowR', 0.3 * w, 1.33 * h, 0.015); }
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
    const finishPose = (st, id, rootY, showMark, t, ph, P, k) => {
      const cur = st.cur, ink = inkActors[id], rig = (sceneCfg.rigs && sceneCfg.rigs[id]) || INK_RIGS[id] || null;
      const yaw = st.yaw + (cur.spin || 0), sq = cur.squash || 0;
      if (ink) inkPose(ink, { x: st.x, z: st.z, y: rootY, yaw, bodyLean: cur.bodyLean, bodyRoll: cur.bodyRoll, lean: cur.lean, twist: cur.twist, roll: cur.roll, squash: sq,
        armLx: cur.armLx, armLy: cur.armLy, armLz: cur.armLz, elbowL: cur.elbowL, elbowLy: cur.elbowLy, elbowLz: cur.elbowLz,
        armRx: cur.armRx, armRy: cur.armRy, armRz: cur.armRz, elbowR: cur.elbowR, elbowRy: cur.elbowRy, elbowRz: cur.elbowRz,
        legL: cur.legL, legLy: cur.legLy, legLz: cur.legLz, kneeL: cur.kneeL, legR: cur.legR, legRy: cur.legRy, legRz: cur.legRz, kneeR: cur.kneeR,
        headX: cur.headX, headY: cur.headY, headZ: cur.headZ, ad: (rig && rig.armDrop) || 0 });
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
      if (parts[k + 'head']) P[k + 'head'] = { rot: [cur.headX, cur.headY, cur.headZ] };
      if (parts[k + 'mark']) {
        const bobM = 0.05 * Math.sin(t * 7 + ph);
        if (tags[k + 'root']) P[k + 'mark'] = showMark ? { pos: [0, bobM, 0], rot: [0, t * 70, 0] } : { show: 0 };
        else P[k + 'mark'] = showMark ? { pos: [st.x, rootY + bobM, st.z], rot: [0, t * 70, 0] } : { show: 0 };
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
          for (const n of ['root', 'head', 'armL', 'foreL', 'armR', 'foreR', 'legL', 'shinL', 'legR', 'shinR', 'mark']) { const k = id + '.' + n; if (parts[k]) P[k] = { show: 0 }; }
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
          const showMark = markWanted || st.target.mark;
          state.pos[id] = { x: st.x, y: (spirit ? 1.6 : 2.05) * h, z: st.z };
          idx++;
          finishPose(st, id, rootY, showMark, t, ph, P, k);
        }
      }
    });
    W.puppet = puppet;
    W.inkActors = inkActors;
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
