// Prototype: 3D Ink Studio characters as puppets (dev only).
const CAST_PAL = [0xe8b58f, 0xc98d62, 0x8d5a3c, 0xd9c7d6, 0xa56a4a, 0x1a1512, 0x4a2f1c, 0xa8452a, 0xcfd3da, 0x8d8f98, 0x8f2230, 0xc23a3a, 0x1f6a4f, 0x4f9a5c, 0x1f2f4f, 0x4f2f6f, 0x5a3a22, 0xcfc4a8, 0x8fa0ad, 0x4a5866, 0xd9a441, 0xff9a3c, 0x14100e, 0x3b6ea5, 0x3f8a55, 0x5fe0d0, 0xa274ff, 0xff3b3b, 0xf4f1e6, 0xa87a2e, 0x1f5a66, 0xb84a2e,
  0x12382c, 0x4f151d, 0x2a1840, 0x111c30, 0x35200f, 0x5c4217, 0x113640, 0x9b907a, 0x2c5633, 0x6b2025, 0x5c2415, 0x6f7784, 0x2a1a10, 0x7a5a1e, 0x5c3a26, 0x1f3f4f];
const CB = 16;
const C = { S0: 0, S1: 1, S2: 2, S3: 3, SSH: 4, HBLK: 5, HBRN: 6, HAUB: 7, HSILV: 8, HGREY: 9, CRIM: 10, RED: 11, EMER: 12, GREEN: 13, NAVY: 14, PURP: 15, LEATH: 16, LINEN: 17, STEEL: 18, STEELD: 19, GOLD: 20, EMBER: 21, DARK: 22, EBLUE: 23, EGREEN: 24, CYAN: 25, VIOLET: 26, RAGE: 27, WHITE: 28, OCHRE: 29, TEAL: 30, HRED: 31,
  DEMER: 32, DCRIM: 33, DPURP: 34, DNAVY: 35, DLEATH: 36, DOCHRE: 37, DTEAL: 38, DLINEN: 39, DGREEN: 40, DRED: 41, DAUB: 42, DSILV: 43, DBROWN: 44, DGOLD: 45, DLEATH2: 46, DTEAL2: 47 };
const SHADE = { [C.CRIM]: C.DCRIM, [C.RED]: C.DRED, [C.EMER]: C.DEMER, [C.GREEN]: C.DGREEN, [C.NAVY]: C.DNAVY, [C.PURP]: C.DPURP, [C.LEATH]: C.DLEATH, [C.LINEN]: C.DLINEN, [C.OCHRE]: C.DOCHRE, [C.TEAL]: C.DTEAL, [C.HAUB]: C.DAUB, [C.HSILV]: C.DSILV, [C.HGREY]: C.DSILV, [C.HRED]: C.DRED, [C.STEEL]: C.STEELD, [C.HBRN]: C.DBROWN, [C.WHITE]: C.DLINEN, [C.CYAN]: C.DTEAL, [C.VIOLET]: C.DPURP, [C.GOLD]: C.DGOLD, [C.EMBER]: C.DOCHRE };
const M = (a, b) => ({ r: [CB + a, CB + (b === undefined ? a : b)] });
const CM = (main) => M(SHADE[main] === undefined ? main : SHADE[main], main);
const E = a => ({ r: [CB + a], em: true });

function sculptPerson(S, B, id, L) {
  const tag = n => id + '.' + n, res = L.res || 0.085;
  const h = L.height || 1, w = L.build || 1;
  const skin = M(C.SSH, L.skin), cloth = CM(L.cloth), cloth2 = CM(L.cloth2 === undefined ? L.cloth : L.cloth2);
  const dark = M(C.DLEATH, L.boots === undefined ? C.LEATH : L.boots), hair = CM(L.hair || C.HBRN), legMat = CM(L.legs === undefined ? C.LEATH : L.legs);
  const hipY = 0.92 * h, shY = 1.46 * h, headY = 1.7 * h, root = tag('root');
  const o = (n, extra) => ({ tag: tag(n), res, ...(extra || {}) });
  // torso (root)
  S.lathe([0, hipY - 0.03, 0], (shY - hipY) + 0.12, t => (0.175 + 0.075 * Math.sin(Math.PI * (0.14 + t * 0.78))) * w, cloth, o('root'));
  for (const s of [-1, 1]) S.ball([s * 0.235 * w, shY - 0.02, 0], [0.115 * w, 0.1, 0.12], cloth, o('root'));
  S.ball([0, shY + 0.07, 0], [0.09 * w, 0.085, 0.09], skin, o('root')); // neck
  if (L.belt) S.torus([0, hipY + 0.09, 0], 0.19 * w, 0.036, CM(L.belt), { tag: root, res: res * 0.9 });
  if (L.apron) S.box([0, hipY - 0.02, 0.165 * w], [0.145 * w, (shY - hipY) * 0.5, 0.055], CM(L.apron), o('root'));
  if (L.skirt) { const len = L.skirt, rb = 0.27 * w, rt = 0.195 * w; S.lathe([0, hipY + 0.04 - len, 0], len + 0.02, t => rb + (rt - rb) * t, L.skirtCloth === undefined ? cloth2 : CM(L.skirtCloth), o('root')); }
  if (L.cape) S.ball([0, shY - 0.27, -0.17], [0.31 * w, 0.37, 0.115], CM(L.cape), o('root'));
  if (L.collar) S.torus([0, shY + 0.02, 0], 0.145, 0.05, CM(L.collar), { tag: root, res: res * 0.9 });
  if (L.chain) { S.box([0, shY - 0.16, 0.21 * w], [0.11, 0.026, 0.03], CM(C.GOLD), o('root')); S.ball([0, shY - 0.25, 0.225 * w], [0.045, 0.05, 0.03], CM(C.GOLD), o('root')); }
  // arms
  for (const s of [-1, 1]) {
    const n = s < 0 ? 'armL' : 'armR';
    S.tube([[s * 0.275 * w, shY - 0.02, 0], [s * 0.335 * w, (shY + hipY) / 2 + 0.06, 0.03], [s * 0.34 * w, hipY + 0.06, 0.07]], 0.1, 0.078, cloth, o(n, { res: res * 0.82 }));
    S.ball([s * 0.34 * w, hipY + 0.02, 0.075], [0.064, 0.068, 0.068], skin, o(n, { res: res * 0.8 }));
  }
  // legs: boxy trousers + boots
  if (!L.noLegs) for (const s of [-1, 1]) {
    const n = s < 0 ? 'legL' : 'legR';
    S.box([s * 0.1 * w, (hipY + 0.12) / 2 + 0.02, 0], [0.086 * w, (hipY - 0.1) / 2, 0.095], legMat, o(n, { res: res * 0.82 }));
    S.box([s * 0.108 * w, 0.06, 0.045], [0.1 * w, 0.06, 0.15], dark, o(n, { res: res * 0.8 }));
  }
  // head
  const hy = headY, hd = tag('head'), hr = 0.2;
  S.ball([0, hy, 0.02], [hr, hr * 1.08, hr], skin, o('head', { res: res * 0.8 }));
  S.ball([0, hy - 0.03, 0.2], [0.038, 0.048, 0.045], skin, o('head', { res: res * 0.75 })); // nose
  for (const s of [-1, 1]) {
    S.ball([s * 0.078, hy + 0.04, 0.185], [0.04, 0.03, 0.02], M(C.DARK, C.WHITE), o('head', { res: res * 0.7 })); // eye white
    S.ball([s * 0.078, hy + 0.04, 0.198], [0.019, 0.023, 0.015], M(C.DARK, L.eyes === undefined ? C.DARK : L.eyes), o('head', { res: res * 0.68 })); // pupil
    if (L.brow !== false) S.box([s * 0.08, hy + 0.1 + (L.stern ? -0.012 : 0), 0.192], [0.046, 0.013 + (L.stern ? 0.014 : 0), 0.02], hair, { tag: hd, res: res * 0.68, ax: B.frame(0, 0, s * (L.stern ? -0.28 : 0.1)) });
  }
  S.box([0, hy - 0.1, 0.192], [L.lips ? 0.05 : 0.045, 0.013 + (L.lips ? 0.008 : 0), 0.02], L.lips ? CM(C.RED) : M(C.DARK, C.DARK), { tag: hd, res: res * 0.68 });
  const hs = L.hairStyle || 'short';
  if (hs !== 'bald') {
    S.ball([0, hy + 0.1, -0.025], [hr + 0.03, hr * 0.82, hr + 0.025], hair, o('head'));
    S.ball([0, hy - 0.01, -0.085], [hr + 0.005, hr * 0.92, hr * 0.7], hair, o('head'));
  }
  if (hs === 'long' || hs === 'flow') {
    for (const s of [-1, 1]) S.ball([s * 0.155, hy - 0.28, -0.1], [0.12, 0.32, 0.14], hair, o('head', { res: res * 0.95 }));
    S.ball([0, hy - 0.38, -0.15], [0.21, 0.34, 0.12], hair, o('head', { res: res * 0.95 }));
  }
  if (hs === 'bun') S.ball([0, hy + 0.27, -0.08], [0.105, 0.105, 0.105], hair, o('head'));
  if (hs === 'updo') { S.ball([0, hy + 0.24, -0.07], [0.145, 0.125, 0.135], hair, o('head')); S.ball([0, hy + 0.13, 0.07], [0.165, 0.09, 0.105], hair, o('head')); }
  if (hs === 'messy') { S.ball([0.08, hy + 0.23, 0], [0.1, 0.085, 0.1], hair, o('head')); S.ball([-0.1, hy + 0.21, 0.03], [0.095, 0.075, 0.095], hair, o('head')); }
  if (hs === 'bald') { for (const s of [-1, 1]) S.ball([s * 0.19, hy - 0.03, -0.03], [0.065, 0.115, 0.125], hair, o('head')); }
  if (hs === 'hood') { S.ball([0, hy + 0.04, -0.06], [hr + 0.075, hr * 1.22, hr + 0.055], CM(L.cloth2 === undefined ? L.cloth : L.cloth2), o('head')); S.ball([0, hy + 0.15, 0.11], [hr * 0.95, 0.1, 0.1], CM(L.cloth2 === undefined ? L.cloth : L.cloth2), o('head')); }
  if (L.stubble) S.ball([0, hy - 0.115, 0.055], [hr * 0.82, 0.085, hr * 0.74], CM(C.HBRN), o('head'));
  if (L.moustache) S.box([0, hy - 0.07, 0.195], [0.095, 0.032, 0.03], hair, o('head'));
  if (L.beard) S.ball([0, hy - 0.17, 0.095], [0.13, 0.14, 0.11], hair, o('head'));
  if (L.ears) for (const s of [-1, 1]) S.box([s * (hr + 0.045), hy + 0.03, 0], [0.06, 0.024, 0.032], skin, { tag: hd, res: res * 0.72, ax: B.frame(0, 0, s * 0.5) });
  if (hs === 'helmet') { S.ball([0, hy + 0.07, -0.01], [hr + 0.045, hr * 0.9, hr + 0.05], CM(C.STEEL), o('head')); S.box([0, hy + 0.02, 0.21], [0.032, 0.14, 0.032], CM(C.STEEL), o('head')); }
  if (hs === 'straw') { S.lathe([0, hy + 0.1, 0], 0.08, [0.3, 0.17], CM(C.OCHRE), { tag: hd, res: res * 0.95 }); S.lathe([0, hy + 0.17, 0], 0.16, t => 0.17 * (1 - t * 0.8), CM(C.OCHRE), { tag: hd, res: res * 0.95 }); }
  if (L.hat === 'hood') { }
}
function castLook(id) {
  const looks = {
    mira: { skin: 0, hair: C.HAUB, hairStyle: 'long', cloth: C.LINEN, cloth2: C.EMER, skirt: 0.5, skirtCloth: C.EMER, apron: C.LINEN, belt: C.LEATH, lips: true, eyes: C.EGREEN, build: 0.9, height: 0.96, legs: C.LINEN },
    bram: { skin: 1, hair: C.HGREY, hairStyle: 'bald', cloth: C.OCHRE, cloth2: C.LEATH, apron: C.LINEN, belt: C.LEATH, moustache: true, build: 1.15, height: 0.98, stubble: true },
    elyra: { skin: 3, hair: C.HSILV, hairStyle: 'flow', cloth: C.PURP, cloth2: C.EMER, skirt: 0.95, cape: C.EMER, ears: true, eyes: C.EBLUE, build: 0.85, height: 1.02 },
    lord_harmon: { skin: 0, hair: C.HBLK, hairStyle: 'short', cloth: C.NAVY, cloth2: C.CRIM, legs: C.NAVY, cape: C.CRIM, collar: C.CRIM, chain: true, stern: true, belt: C.GOLD, height: 1.05, build: 1.08 },
    lady_harmon: { skin: 0, hair: C.HBLK, hairStyle: 'updo', cloth: C.PURP, cloth2: C.NAVY, skirt: 1.0, lips: true, eyes: C.EBLUE, build: 0.82, height: 0.98, belt: C.GOLD },
    igan: { skin: 1, hair: C.HBRN, hairStyle: 'messy', cloth: C.LEATH, cloth2: C.OCHRE, legs: C.HBRN, belt: C.DARK, stubble: true, height: 1.0, build: 0.95 },
  };
  return looks[id] || looks.mira;
}
module.exports = ({ makeBuilder, makeSculpt, KIT: K }) => ({
  id: 'cast-proto', name: 'Cast proto', seed: 5,
  build(seed = 5, opts = {}) {
    const PAL = [0x0a0d12, 0x1a130f, 0x2c1f16, 0x45301f, 0x654628, 0x8a643a, 0x3c342c, 0x62584a, 0x8c8272, 0xb5ac9a, 0xffd98a, 0xfff3c4, 0xffb347, 0x1c2c24, 0x2d4733, 0x456a43, ...CAST_PAL];
    const B = makeBuilder(seed, PAL), S = K.sculpt(makeSculpt(B));
    S.pixel = true; S.sun = [0.4, 0.8, 0.45]; S.sunK = 0.5; S.amb = 0.25; S.sky = 0.15;
    S.ground({ r: [6, 7, 8] }, { rad: 4, res: 0.2 });
    S.box([0, -0.1, -1.2], [3, 1.3, 0.2], { r: [1, 2, 3] }, { res: 0.15 });
    S.bake();
    const tags = K.deform.tags(S);
    const ids = opts.chars || ['mira', 'bram', 'lord_harmon'];
    for (const id of ids) sculptPerson(S, B, id, castLook(id));
    S.bake();
    const W = B.finish({ cam: { target: [0, 1.15, 0], dist: 6.2, yaw: 0.22, pitch: 0.16, sway: 0 }, detail: 24, radius: 8, dither: 0, look: { pixel: true } });
    const parts = {}, order = [];
    for (const id of ids) {
      const names = ['root', 'head', 'armL', 'armR', 'legL', 'legR'].filter(n => tags[`${id}.${n}`]);
      for (const n of names) {
        const full = `${id}.${n}`;
        const part = { ids: tags[full] };
        const L = castLook(id), hh = L.height || 1, ww = L.build || 1;
        if (n === 'head') { part.parent = `${id}.root`; part.pivot = [0, 1.53 * hh, 0]; }
        else if (n === 'armL') { part.parent = `${id}.root`; part.pivot = [-0.275 * ww, 1.44 * hh, 0]; }
        else if (n === 'armR') { part.parent = `${id}.root`; part.pivot = [0.275 * ww, 1.44 * hh, 0]; }
        else if (n === 'legL') { part.parent = `${id}.root`; part.pivot = [-0.1 * ww, 0.92 * hh, 0]; }
        else if (n === 'legR') { part.parent = `${id}.root`; part.pivot = [0.1 * ww, 0.92 * hh, 0]; }
        else part.pivot = [0, 0, 0];
        parts[full] = part;
      }
    }
    const actors = opts.actors || [{ id: 'mira', x: -0.9, z: 0.2, yaw: -25, walk: 1 }, { id: 'bram', x: 0.9, z: -0.3, yaw: 20, walk: 0 }, { id: 'lord_harmon', x: 0, z: 0.8, yaw: 0, walk: 0 }];
    const pup = K.puppet(W, {
      parts,
      pose(t, dt, p) {
        const active = new Set(actors.map(a => a.id));
        for (const id of ids) if (!active.has(id)) for (const n of ['root', 'head', 'armL', 'armR', 'legL', 'legR']) { const k = `${id}.${n}`; if (parts[k]) p.pose[k] = { show: 0 }; }
        for (const a of actors) {
          const ph = a.phase || 0, walking = a.walk ? 1 : 0;
          p.pose[`${a.id}.root`] = { pos: [a.x, walking ? Math.abs(Math.sin(t * 7 + ph)) * 0.04 : 0.012 * Math.sin(t * 1.7 + ph), a.z], rot: [walking ? 4 : 0, a.yaw, walking ? Math.sin(t * 7 + ph) * 2 : 0] };
          p.pose[`${a.id}.legL`] = { rot: [walking ? Math.sin(t * 7 + ph) * 32 : 0, 0, 0] };
          p.pose[`${a.id}.legR`] = { rot: [walking ? -Math.sin(t * 7 + ph) * 32 : 0, 0, 0] };
          p.pose[`${a.id}.armL`] = { rot: [walking ? -Math.sin(t * 7 + ph) * 28 : 4 * Math.sin(t * 1.3 + ph), 0, -6] };
          p.pose[`${a.id}.armR`] = { rot: [walking ? Math.sin(t * 7 + ph) * 28 : -4 * Math.sin(t * 1.3 + ph), 0, 6] };
          p.pose[`${a.id}.head`] = { rot: [Math.sin(t * 0.9 + ph) * 3, Math.sin(t * 0.6 + ph * 2) * 14, 0] };
        }
      }
    });
    W.actors = actors;
    return W;
  }
});
