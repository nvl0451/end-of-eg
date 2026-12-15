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
    // ---- arms ----
    for (const s of [-1, 1]) {
      const n = s < 0 ? 'armL' : 'armR';
      S.tube([[s * 0.255 * w, shY - 0.03, 0], [s * 0.3 * w, shY - 0.34 * h, 0.02], [s * 0.31 * w, hipY + 0.1 * h, 0.07]], 0.082, 0.058, cloth, o(n, { res: res * 0.85 }));
      S.ball([s * 0.31 * w, hipY + 0.04 * h, 0.075], [0.05, 0.06, 0.045], skin, o(n, { res: res * 0.8 }));
    }
    // ---- legs ----
    for (const s of [-1, 1]) {
      const n = s < 0 ? 'legL' : 'legR';
      S.box([s * 0.092 * w, hipY * 0.74, 0], [0.078 * w, hipY * 0.22, 0.085], legMat, o(n, { res: res * 0.86 }));
      S.box([s * 0.098 * w, hipY * 0.3, 0], [0.064 * w, hipY * 0.22, 0.072], legMat, o(n, { res: res * 0.86 }));
      S.box([s * 0.1 * w, 0.06, 0.04], [0.072 * w, 0.06, 0.135], dark, o(n, { res: res * 0.82 }));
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
    mira: { armDrop: 34, pivots: { head: [0, 1.62, 0], armL: [-0.275, 1.50, 0.02], armR: [0.275, 1.50, 0.02], legL: [-0.105, 1.0, 0], legR: [0.105, 1.0, 0], mark: [0, 2.30, 0] } },
    bram: { armDrop: 32, pivots: { head: [0, 1.62, 0], armL: [-0.28, 1.50, 0.02], armR: [0.28, 1.50, 0.02], legL: [-0.115, 1.0, 0], legR: [0.115, 1.0, 0], mark: [0, 2.30, 0] } }
  };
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

  // Skin weights: [part (0 root, 1 head, 2 armL, 3 armR, 4 legL, 5 legR), weight of that part]
  // Zones blend smoothly so the sleeves, neck and hem bend instead of tearing when a part turns.
  function inkWeight(id, x, y, z) {
    const ax = Math.abs(x), s = x < 0 ? -1 : 1;
    // arm: tapered capsule shoulder -> hand, fading in near the shoulder cap
    let arm = 0;
    {
      const sx = s * 0.275, sy = 1.50, hx = s * 0.78, hy = 0.99, vx = hx - sx, vy = hy - sy, L2 = vx * vx + vy * vy;
      const t = ((x - sx) * vx + (y - sy) * vy) / L2, tc = clamp01(t);
      const px = sx + vx * tc, py = sy + vy * tc, d = Math.hypot(x - px, y - py), rad = 0.158 - 0.05 * tc;
      const radial = clamp01((rad + 0.035 - d) / 0.075);
      const along = smooth(0.205, 0.30, s * x) * smooth(-0.10, 0.02, t);
      arm = radial * along;
    }
    if (arm > 0.001) return [s < 0 ? 2 : 3, arm];
    // head and hair: ramp across the neck / scarf line
    const head = smooth(1.555, 1.635, y);
    if (head > 0.001) return [1, head];
    // legs: swing from the hip below the tunic hem; skirt and apron stay with the torso
    if (y < 0.88) {
      const hem = 1 - smooth(0.70, 0.87, y);
      const radial = clamp01((0.24 - Math.hypot(ax - 0.105, z)) / 0.07);
      const leg = hem * (y < 0.70 ? 1 : radial);
      if (leg > 0.001) return [x < 0 ? 4 : 5, leg];
    }
    return [0, 0];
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
    const nv = D.points.length / 3, part = new Uint8Array(nv), w = new Float32Array(nv);
    for (let i = 0; i < nv; i++) { const r = inkWeight(id, D.points[i * 3], D.points[i * 3 + 1], D.points[i * 3 + 2]); part[i] = r[0]; w[i] = r[1]; }
    const rig = INK_RIGS[id] || INK_RIGS.mira;
    const pivots = [null].concat(['head', 'armL', 'armR', 'legL', 'legR'].map(n => (rig.pivots[n] || [0, 0, 0]).slice()));
    const actor = { id, mesh, SM, base: D.points, posed: new Float32Array(D.points.length), part, w, nv, pivots, rig, mats: null };
    inkHide(actor);
    return actor;
  }
  // park a mesh actor far outside the room until the director casts it
  function inkHide(actor) { inkPose(actor, { x: 0, z: 0, y: -80, yaw: 0, lean: 0, roll: 0, armLx: 0, armLz: 0, armRx: 0, armRz: 0, legL: 0, legR: 0, headX: 0, headY: 0, headZ: 0, ad: actor.rig.armDrop }); }

  function inkPose(actor, c) {
    const R = eulerDeg(c.lean || 0, c.yaw || 0, c.roll || 0), tx = c.x, ty = c.y || 0, tz = c.z, ad = c.ad || 0;
    const Ls = [R, eulerDeg(c.headX || 0, c.headY || 0, c.headZ || 0), eulerDeg(c.armLx || 0, 0, (c.armLz || 0) + ad), eulerDeg(c.armRx || 0, 0, (c.armRz || 0) - ad), eulerDeg(c.legL || 0, 0, 0), eulerDeg(c.legR || 0, 0, 0)];
    const A = [R, null, null, null, null, null], T = [[tx, ty, tz], null, null, null, null, null];
    for (let pi = 1; pi < 6; pi++) {
      const L = Ls[pi], pv = actor.pivots[pi];
      const lx = L[0] * pv[0] + L[1] * pv[1] + L[2] * pv[2], ly = L[3] * pv[0] + L[4] * pv[1] + L[5] * pv[2], lz = L[6] * pv[0] + L[7] * pv[1] + L[8] * pv[2];
      const dx = pv[0] - lx, dy = pv[1] - ly, dz = pv[2] - lz;
      A[pi] = mul3(R, L);
      T[pi] = [R[0] * dx + R[1] * dy + R[2] * dz + tx, R[3] * dx + R[4] * dy + R[5] * dz + ty, R[6] * dx + R[7] * dy + R[8] * dz + tz];
    }
    const base = actor.base, out = actor.posed, part = actor.part, w = actor.w, nv = actor.nv;
    for (let i = 0; i < nv; i++) {
      const j = i * 3, vx = base[j], vy = base[j + 1], vz = base[j + 2];
      const r0 = R[0] * vx + R[1] * vy + R[2] * vz + tx, r1 = R[3] * vx + R[4] * vy + R[5] * vz + ty, r2 = R[6] * vx + R[7] * vy + R[8] * vz + tz;
      const pi = part[i];
      if (pi === 0) { out[j] = r0; out[j + 1] = r1; out[j + 2] = r2; }
      else {
        const a = A[pi], t = T[pi], f = w[i], g = 1 - f;
        out[j] = g * r0 + f * (a[0] * vx + a[1] * vy + a[2] * vz + t[0]);
        out[j + 1] = g * r1 + f * (a[3] * vx + a[4] * vy + a[5] * vz + t[1]);
        out[j + 2] = g * r2 + f * (a[6] * vx + a[7] * vy + a[8] * vz + t[2]);
      }
    }
    actor.SM.pose(actor.mesh, out);
  }

  function patrol(path, t, offset, speed) {
    speed = speed || 0.65;
    const segs = []; let total = 0;
    for (let i = 0; i < path.length; i++) {
      const a = path[i], b = path[(i + 1) % path.length];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]), walk = d / speed, hold = a[2] || 0;
      segs.push({ a, b, walk, hold, start: total }); total += walk + hold;
    }
    const u = (((t + (offset || 0)) % total) + total) % total;
    for (const s of segs) {
      if (u < s.start + s.walk) {
        const f = s.walk > 0 ? (u - s.start) / s.walk : 1;
        return { x: s.a[0] + (s.b[0] - s.a[0]) * f, z: s.a[1] + (s.b[1] - s.a[1]) * f, yaw: Math.atan2(s.b[0] - s.a[0], s.b[1] - s.a[1]) * 180 / Math.PI, walking: true, stop: false };
      }
      if (u < s.start + s.walk + s.hold) return { x: s.a[0], z: s.a[1], yaw: s.a[3] === undefined ? 0 : s.a[3], walking: false, stop: true, mode: s.a[4] };
    }
    return { x: path[0][0], z: path[0][1], yaw: 0, walking: false, stop: true };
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
      for (const n of ['root', 'head', 'armL', 'armR', 'legL', 'legR', 'mark']) {
        const ids = tags[id + '.' + n]; if (!ids || !ids.length) continue;
        const p = { ids };
        if (n === 'head') { p.parent = id + '.root'; p.pivot = piv('head', 0, 1.64 * h, 0); }
        else if (n === 'armL') { p.parent = id + '.root'; p.pivot = piv('armL', -0.255 * w, 1.54 * h, 0); }
        else if (n === 'armR') { p.parent = id + '.root'; p.pivot = piv('armR', 0.255 * w, 1.54 * h, 0); }
        else if (n === 'legL') { p.parent = id + '.root'; p.pivot = piv('legL', -0.092 * w, 1.0 * h, 0); }
        else if (n === 'legR') { p.parent = id + '.root'; p.pivot = piv('legR', 0.092 * w, 1.0 * h, 0); }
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
    W.direct = actors => {
      const list = Array.isArray(actors) ? actors.filter(a => a && ALL_IDS.includes(a.id)) : [];
      state.order = list.map(a => a.id);
      state.actors = new Map(list.map(a => [a.id, a]));
      state.pos = {};
      for (const id of Object.keys(inkActors)) if (!state.actors.has(id)) inkHide(inkActors[id]);
      // The stage advances the puppet once a cast is directed; worlds with ink mesh actors always advance so hidden actors stay parked.
      W.castDriven = list.length > 0 || Object.keys(inkActors).length > 0;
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
        for (const id of ALL_IDS) if (!active.has(id)) for (const n of ['root', 'head', 'armL', 'armR', 'legL', 'legR', 'mark']) { const k = id + '.' + n; if (parts[k]) P[k] = { show: 0 }; }
        let idx = 0;
        for (const id of state.order) {
          const info = active.get(id), L = lookOf(id), h = L.height || 1, k = id + '.', spirit = L.spirit !== undefined;
          const ph = (id.charCodeAt(0) * 0.37 + id.length * 0.61) % 6.28;
          const ch = state.cfg.choreo(state, id, info, t, idx);
          const mood = info.mood || 'calm';
          let mode = ch.mode || 'idle';
          let x = ch.x, z = ch.z, y = ch.y || 0, yaw = ch.yaw || 0;
          if (mood === 'enraged' || mood === 'hunting' || mood === 'fighting' || mood === 'retaliator') {
            const sp = W.playerSpot, n = state.order.length || 1;
            const spread = Math.max(-1.5, Math.min(1.5, (idx - (n - 1) / 2) * 0.6));
            x = sp[0] + spread + 0.06 * Math.sin(t * 0.9 + ph); z = sp[1] + 0.2 + 0.1 * Math.abs(idx % 3); yaw = 0;
            mode = 'angry';
          } else if (mood === 'provoked') mode = 'tense';
          state.pos[id] = { x, y: (spirit ? 1.6 : 2.05) * h, z };
          idx++;
          const walking = ch.walking === true || mode === 'walk' || mode === 'patrol';
          const speed = mode === 'angry' ? 11.5 : mode === 'serve' ? 7 : 7.4;
          const sw = walking ? Math.sin(t * speed + ph * 3) : 0;
          const bob = walking ? Math.abs(Math.sin(t * speed + ph * 3)) * 0.045 : Math.sin(t * 1.4 + ph) * 0.012 + 0.01;
          let rootY = y + bob, lean = walking ? 5 : 0, roll = walking ? Math.sin(t * speed + ph * 3) * 2 : 0;
          let armLx = walking ? -sw * 28 : 3 * Math.sin(t * 1.2 + ph), armLz = -5, armRx = walking ? sw * 28 : -3 * Math.sin(t * 1.2 + ph), armRz = 5;
          let legL = sw * 30, legR = -sw * 30, headX = 0, headY = Math.sin(t * 0.5 + ph * 2) * 16, headZ = 0;
          let showMark = mood === 'enraged' || mood === 'hunting' || mood === 'fighting' || mood === 'retaliator' || mood === 'provoked';
          if (mode === 'work') { if (!walking) { armRx = -55 + 18 * Math.sin(t * 3.2 + ph); armRz = 10; armLx = -24 + 6 * Math.sin(t * 1.8 + ph); armLz = -6; headX = 16; headY = Math.sin(t * 0.7 + ph) * 8 + 6; } }
          else if (mode === 'serve') { if (!walking) { armRx = -66 + 3 * Math.sin(t * 2 + ph); armRz = 14; armLx = -16; armLz = -8; headY = Math.sin(t * 0.9 + ph) * 22; } }
          else if (mode === 'drink') { armRx = -92 + 5 * Math.sin(t * 1.5 + ph); armRz = 14; armLx = -28; armLz = 6; headX = -10; headY = Math.sin(t * 0.4 + ph) * 12; }
          else if (mode === 'angry') { lean = 14 + Math.sin(t * 6 + ph) * 3; armRx = -92 + 16 * Math.sin(t * 6.5 + ph); armLx = -74 - 12 * Math.sin(t * 6.5 + ph); armRz = 14; armLz = -14; headX = -4; headY = 0; legL = sw * 36; legR = -sw * 36; roll = 0; }
          else if (mode === 'tense') { armLx = -36; armRx = -36; armLz = 18; armRz = -18; headY = 0; lean = 3 + 0.8 * Math.sin(t * 5 + ph); showMark = false; }
          else if (mode === 'sit') { rootY = y; legL = -82; legR = -82; armLx = -30 + 4 * Math.sin(t * 1.1 + ph); armRx = -34; armLz = -5; armRz = 5; headY = Math.sin(t * 0.45 + ph * 2) * 24; }
          else if (mode === 'hover') { rootY = y + 0.14 * Math.sin(t * 1.5 + ph); armLx = -30 + 12 * Math.sin(t * 1.9 + ph); armRx = -30 - 12 * Math.sin(t * 1.9 + ph); armLz = -26; armRz = 26; legL = legR = 0; headY = Math.sin(t * 0.7 + ph) * 14; roll = 3 * Math.sin(t * 1.1 + ph); }
          else if (mode === 'guard') { armRx = -14; armRz = 12; armLx = 4; headY = Math.sin(t * 0.45 + ph) * 28; legL = legR = 0; }
          else if (mode === 'patrol') { headY = Math.sin(t * 0.6 + ph) * 14; }
          else if (mode === 'stir') { armRx = -58 + 20 * Math.sin(t * 2.2 + ph); armRz = 10; armLx = -20; headX = 22; headY = 6 * Math.sin(t * 0.6 + ph); }
          const ink = inkActors[id];
          if (ink) inkPose(ink, { x, z, y: rootY, yaw, lean, roll, armLx, armLz, armRx, armRz, legL, legR, headX, headY, headZ, ad: (INK_RIGS[id] && INK_RIGS[id].armDrop) || 0 });
          const rest = restFor(id);
          P[k + 'root'] = { pos: [x - rest[0], rootY - rest[1], z - rest[2]], rot: [lean, yaw, roll] };
          if (parts[k + 'legL']) { P[k + 'legL'] = { rot: [legL, 0, 0] }; P[k + 'legR'] = { rot: [legR, 0, 0] }; }
          const ad = (INK_RIGS[id] && INK_RIGS[id].armDrop) || 0;
          if (parts[k + 'armL']) { P[k + 'armL'] = { rot: [armLx, 0, armLz + ad] }; P[k + 'armR'] = { rot: [armRx, 0, armRz - ad] }; }
          if (parts[k + 'head']) P[k + 'head'] = { rot: [headX, headY, headZ] };
          if (parts[k + 'mark']) {
            if (tags[k + 'root']) P[k + 'mark'] = showMark ? { pos: [0, 0.05 * Math.sin(t * 7 + ph), 0], rot: [0, t * 70, 0] } : { show: 0 };
            else P[k + 'mark'] = showMark ? { pos: [x, rootY + 0.05 * Math.sin(t * 7 + ph), z], rot: [0, t * 70, 0] } : { show: 0 };
          }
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

  const api = { CAST_PAL, CB, C, PAIR, M, CM, E, skinMat, padPalette, LOOKS, CORE_IDS, EXTRA_IDS, ALL_IDS, lookOf, restFor, sculptPerson, sculptInkMark, makeInkActor, inkPose, inkWeight, attachCast, patrol, INK_RIGS, INK_IDS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EGCast = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
