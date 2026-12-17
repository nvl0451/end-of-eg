// The Black Keep — first-person approach to the black castle of concept art 08 (v12, three-dimensional keep).
//
// The keep is real Ink Studio splat geometry in front of the fixed eye on the bridge:
//   * a towering dark green-slate gothic cathedral-mountain: a very tall needle steeple with a crocketed lucarne gable
//     rising before the dull-gold moon, main tower with three lancet tiers, flanking tall towers, shoulder towers, a
//     dense cascade of spired towers stepping down the flanks on jagged crag ridges, and dark fir slopes;
//   * the gate wyrm: a textured mesh projecting from the portal (section 8).
//   * a deep nested pointed portal arch with jamb colonnettes, ribbed gate and three dim embers, flanked by spired
//     gate towers (a tall slender pair at +-30 whose shafts rise just behind the wyrm's flanks);
//   * a long crenellated cobbled bridge descending from the camera to the portal threshold (real 3D ramp, 34 steps);
//   * behind it all, a camera-fixed painted ring (24 SpriteSurface faces, keep-paint.js skyOnly): cold blue-teal night
//     sky with engraved mauve hatch haze, the dull-gold mottled moon and distant hazy fir ridges.
// Awakening is parked for now (sleeping view only). Art grid: native 640x360 WebGL buffer, CSS upscales 2x.
(function (root) {
  function makeCastleScene(kit, G) {
    const { KIT: K, makeBuilder, makeSculpt } = kit;
    const V = K.V, PIX = K.pixel, DEG = Math.PI / 180, M = K.M;
    const KP = root.KeepPaint || (typeof require !== 'undefined' ? require('./keep-paint.js') : null);
    const PALETTE = KP.PAL, C = KP.C;

    function build(seed, opts = {}) {
      const B = makeBuilder(seed || 27, PALETTE), S = K.sculpt(makeSculpt(B));
      const SpriteSurface = kit.SpriteSurface || (typeof globalThis !== 'undefined' ? globalThis.SpriteSurface : undefined);
      const A = { W: 640, H: 360, FOV: 55 * DEG, ASP: 16 / 9, PITCH: 0.16 };
      const EYE = [0, 1.72, 0];
      const LOOK = { yaw: 0.42, minPitch: -0.20, maxPitch: 0.40 };
      const WYRM_MODE = (opts && opts.wyrm) || 'full';   // 'full' | 'none' (castle alone) | 'only' (wyrm head isolated)
      const HK = 7.9; // art pixels per metre at the portal plane
      S.pixel = true; S.pixelSize(HK);
      const RES_SCALE = 1.66; // global splat-budget scale (<=150k)
      // vertical proportion: the keep is stretched 13% taller above the steeple anchor (y=20) so the mountain, towers,
      // gate and head read tall instead of squat; the top of the steeple stays aligned with the painted moon.
      const VS = 1.13, VY0 = 20, iVS = 1 / VS;
      const VY = y => y > VY0 ? VY0 + (y - VY0) * VS : y;
      const invVY = y => y > VY0 ? VY0 + (y - VY0) * iVS : y;

      // wrap sculptors: default splat spacing + no shadow casting for serpent parts
      const wrapS = (fn, idx, defRes, defTag) => (...a) => {
        const o = { ...(a[idx] || {}) };
        o.res = (o.res === undefined ? defRes : o.res) * RES_SCALE * (o.tag === 'cliff' ? 1.13 : 1);
        if (!o.tag && defTag) o.tag = defTag;
        if (o.tag && /^(serpent)/.test(o.tag)) o.target = o.target || { castsShadow: false };
        a[idx] = o; return fn(...a);
      };
      S.box = wrapS(S.box.bind(S), 3, 0.34, 'keep');
      S.ball = wrapS(S.ball.bind(S), 3, 0.3, 'keep');
      S.lathe = wrapS(S.lathe.bind(S), 4, 0.34, 'keep');
      S.tube = wrapS(S.tube.bind(S), 4, 0.25, 'keep');
      S.rock = wrapS(S.rock.bind(S), 3, 1.3, 'cliff');
      S.pine = wrapS(S.pine.bind(S), 1, 0.82, 'pine');

      // ------------------------------------------------------------------ lighting rig (baked, cold moon from upper-left)
      S.sun = V.norm([-0.55, 0.56, 0.62]); S.sunK = 0.8; S.amb = 0.1; S.sky = 0.06; S.aoK = 0.62;
      S.shSteps = 5; S.shLen = 12;
      const L = (p, r, s) => S.lights.push({ p, r, s, sh: false });

      // ------------------------------------------------------------------ camera + screen-space helpers
      const TANV = Math.tan(A.FOV / 2), TANH = TANV * A.ASP, cHP = Math.cos(A.PITCH), sHP = Math.sin(A.PITCH);
      function fpCam(yaw = 0, pitch = A.PITCH) {
        const cp = Math.cos(pitch);
        const F = [Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
        const Ld = 24;
        return { target: [EYE[0] + F[0] * Ld, EYE[1] + F[1] * Ld, EYE[2] + F[2] * Ld], dist: Ld, yaw: -yaw, pitch: -pitch, fov: A.FOV, sway: 0 };
      }
      function P(sx, sy, dz) {
        const a = (sx - A.W / 2) / (A.W / 2) * TANH, b = (A.H / 2 - VY(sy)) / (A.H / 2) * TANV;
        const d = [a, sHP + b * cHP, -cHP + b * sHP], t = dz / (-d[2]);
        return [EYE[0] + d[0] * t, EYE[1] + d[1] * t, EYE[2] + d[2] * t];
      }
      const pxM = dz => dz * TANH / (A.W / 2); // metres per art pixel at forward depth dz

      // ================================================================== 1. SKY RING (painted sky, moon, far haze ridges) + the painted viper head
      const sky = KP.build({ skyAndHead: true }); // single paint pass: sky + moon + far ridges + head mask/colours
      const RING_R = 122, RING_NS = 24, RING_PHI = 1.34, RING_EL = [-0.56, 1.09];
      const RING_DF = (RING_PHI * 2) / RING_NS;
      const RING_YB = EYE[1] + RING_R * Math.tan(RING_EL[0]), RING_YT = EYE[1] + RING_R * Math.tan(RING_EL[1]);
      const SLICE_W = 76, SLICE_H = 860;
      const atlas = !SpriteSurface ? null : SpriteSurface.make(2048);
      if (atlas && WYRM_MODE !== 'only') {
        for (let k = 0; k < RING_NS; k++) {
          const p1 = -RING_PHI + k * RING_DF, p2 = p1 + RING_DF;
          const x1 = RING_R * Math.sin(p1), z1 = -RING_R * Math.cos(p1), x2 = RING_R * Math.sin(p2), z2 = -RING_R * Math.cos(p2);
          const region = atlas.reserve(SLICE_W, SLICE_H, (i, j) => {
            const u = (i + 0.5) / SLICE_W, v = (j + 0.5) / SLICE_H;
            const px = x1 + (x2 - x1) * u, pz = z1 + (z2 - z1) * u, py = RING_YT - v * (RING_YT - RING_YB);
            const dx = px - EYE[0], dy = py - EYE[1], dz = pz - EYE[2];
            const dF = dy * sHP - dz * cHP, dU = dy * cHP + dz * sHP, dR = dx;
            const sx = 320 + (dR / dF) / TANH * 320, sy = 180 - (dU / dF) / TANV * 180;
            return PALETTE[sky.sample(sx, sy)];
          });
          atlas.faceRegion([x1, RING_YB, z1], [x2 - x1, 0, z2 - z1], [0, RING_YT - RING_YB, 0], region, { id: 'keep-sky-' + k });
        }
      }

      // ================================================================== 2. MATERIALS (threat-aura scheme: green-slate shadow stone
      // rising into a luminous violet sheen on lit faces, trims and spires; serpent dark green-teal; violet ghost lights)
      const ST = C.ST, SL = C.SL, SR = C.SR, EMB = C.EMB, RK = C.ROCK, FIR = C.FIR, AU = C.AU;
      const MS = PIX.masonry({ r: [ST[1], ST[2], ST[3], ST[4], ST[5], ST[6], ST[7], ST[8]], joint: 1, stone: [7.8, 3.5], vary: 0.33, seed: 7, px: 0.16 });
      const MS_MD = PIX.masonry({ r: [ST[2], ST[3], ST[4], ST[5], ST[6], ST[7], ST[8], AU[1]], joint: 1, stone: [6.6, 3.2], vary: 0.3, seed: 9, px: 0.16 });
      const MS_TR = PIX.masonry({ r: [ST[3], ST[4], ST[5], ST[6], ST[7], ST[8], AU[1], AU[2]], joint: 1, stone: [5.0, 2.8], vary: 0.28, seed: 19, px: 0.19 });
      const MS_DK = PIX.masonry({ r: [ST[0], ST[1], ST[2], ST[3], SL[2]], joint: 2, stone: [7, 3], vary: 0.34, seed: 11, px: 0.27 });
      const ROOF_S = PIX.tiles({ r: [SL[0], SL[1], SL[2], SL[3], ST[5], ST[6], ST[7], AU[1]], tile: [5, 4], seed: 31, px: 0.2 });
      const ROOF_P = PIX.tiles({ r: [SL[0], SL[1], SL[2], ST[4], ST[5], ST[6], AU[1], AU[2]], tile: [4, 3], seed: 33, px: 0.2 });
      const ROOF_D = PIX.tiles({ r: [SL[0], SL[1], SL[2], SL[2], SL[3], ST[4], ST[5]], tile: [5, 4], seed: 35, px: 0.26 });
      const ROCK_M = PIX.rock({ r: [RK[1], RK[2], ST[3], ST[4], ST[5], ST[6], AU[1]], mark: 6, marks: 0.42, seed: 37, px: 0.45 });
      const ROCK_D = PIX.rock({ r: [RK[0], RK[1], RK[2], ST[2], ST[3], ST[4]], mark: 6, marks: 0.38, seed: 39, px: 0.55 });
      const PAVE_M = PIX.masonry({ r: [ST[3], ST[4], ST[5], ST[6], ST[7], ST[8]], joint: 2, stone: [4.6, 3.0], vary: 0.55, seed: 55, px: 0.09 });
      const BR_M = PIX.masonry({ r: [ST[2], ST[3], ST[4], ST[5], ST[6], ST[7]], joint: 2, stone: [5.4, 2.6], vary: 0.45, seed: 57, px: 0.1 });
      const SERP_SC = PIX.tiles({ r: [SR[0], SR[0], SR[1], SR[1], SR[2], SR[2], SR[3], SR[4]], tile: [3, 3], seed: 43, px: 0.11, notch: 0.72 });
      const PINE_M = PIX.masonry({ r: [FIR[0], FIR[0], FIR[0], FIR[1], FIR[1], FIR[2]], joint: 1, stone: [4, 2.5], vary: 0.4, seed: 53, px: 0.22 });
      const DARK_M = { r: [C.VOID] };
      const GLASS_D = { r: [SL[0], ST[1], SL[3]] };
      // violet ghost-lights for the keep (single-entry ramps): hot -> deep; the serpent's own amber stays only on its painted head
      const HONEY = { r: [C.MOON[4]] };
      const EM_V = { r: [AU[4]] }, EM_V2 = { r: [AU[3]] }, EM_V3 = { r: [AU[2]] }, EM_V4 = { r: [AU[1]] };

      // ================================================================== 3. BUILDERS (screen-authored 3D volumes)
      const sbox = (x0, x1, y0, y1, dz, depthM, mat, opt = {}) => {
        const m = pxM(dz), c = P((x0 + x1) / 2, (y0 + y1) / 2, dz);
        return S.box([c[0], c[1], c[2] - depthM], [Math.max(0.02, (x1 - x0) / 2 * m), Math.max(0.02, (VY(y1) - VY(y0)) / 2 * m), depthM], mat, Object.assign({ res: 0.34, rd: 0.03, tag: 'keep' }, opt));
      };
      const cyl = (cx, yBot, yTop, dz, rPxBot, rPxTop, mat, opt = {}) => {
        const m = pxM(dz), a = P(cx, yBot, dz), b = P(cx, yTop, dz);
        return S.lathe([a[0], a[1], a[2]], b[1] - a[1], t => (rPxBot + (rPxTop - rPxBot) * t) * m, mat, Object.assign({ res: 0.34, tag: 'keep' }, opt));
      };
      const spire = (cx, tipY, baseY, dz, hwPx, p, mat, opt = {}) => {
        const m = pxM(dz), b = P(cx, baseY, dz), t = P(cx, tipY, dz);
        return S.lathe([b[0], b[1], b[2]], t[1] - b[1], tt => Math.max(0.03, hwPx * m * Math.pow(1 - tt, p) + 0.02), mat, Object.assign({ res: 0.32, tag: 'keep' }, opt));
      };
      const sball = (sx, sy, rx, ry, dz, depthM, mat, opt = {}) => { const m = pxM(dz), c = P(sx, sy, dz); return S.ball([c[0], c[1], c[2] - depthM], [rx * m, Math.max(0.02, (VY(sy + ry) - VY(sy - ry)) / 2 * m), depthM], mat, Object.assign({ res: 0.3, rd: 0.12, tag: 'keep' }, opt)); };
      // rotated strip in a plane parallel to the view (from (x0,y0) to (x1,y1), thickness in art px)
      const bar = (x0, y0, x1, y1, thPx, dz, depthM, mat, opt = {}) => {
        const m = pxM(dz), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, ya = VY(y0), yb = VY(y1), len = Math.hypot(x1 - x0, yb - ya) / 2, roll = Math.atan2(-(yb - ya), x1 - x0), c = P(cx, cy, dz);
        return S.box([c[0], c[1], c[2] - depthM], [Math.max(0.015, len * m), Math.max(0.015, thPx / 2 * m), depthM], mat, Object.assign({ ax: B.frame(0, 0, roll), res: 0.16, rd: 0.03, tag: 'keep' }, opt));
      };
      // small proud box: emissive glass by default; pass o.stone for stone trim (ghost:false, res, tag)
      const wbox = (cx, y0, y1, hw, dz, mat, o = {}) => {
        const m = pxM(dz), c = P(cx, (y0 + y1) / 2, dz), st = o.stone;
        return S.box([c[0], c[1], c[2]], [Math.max(0.012, hw * m), Math.max(0.012, (VY(y1) - VY(y0)) / 2 * m), Math.max(0.02, o.th ?? 0.035)], mat,
          st ? { ghost: false, res: st.res, rd: 0.02, tag: st.tag || 'keep' } : { res: 0.085, rd: 0.01, tag: 'win', ghost: true });
      };
      const wbar = (x0, y0, x1, y1, thPx, dz, mat, o = {}) => {
        const m = pxM(dz), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, ya = VY(y0), yb = VY(y1), len = Math.hypot(x1 - x0, yb - ya) / 2, roll = Math.atan2(-(yb - ya), x1 - x0), c = P(cx, cy, dz), st = o.stone;
        return S.box([c[0], c[1], c[2]], [Math.max(0.012, len * m), Math.max(0.012, thPx / 2 * m), Math.max(0.02, o.th ?? 0.035)], mat,
          st ? { ghost: false, res: st.res, rd: 0.02, tag: st.tag || 'keep', ax: B.frame(0, 0, roll) } : { ax: B.frame(0, 0, roll), res: 0.085, rd: 0.01, tag: 'win', ghost: true });
      };
      // pointed lantern window: glowing body (split in two lights when a mullion is asked for) + two angled cap strips;
      // its stone frame is a wider backplate placed just BEHIND the glass so coarse stone splats never cover the light
      const lancet = (cx, yTop, yBot, hw, dz, emat, o = {}) => {
        const cap = hw * 1.42, ys = yTop + cap, gd = dz - 0.14, hr = o.hr ?? 0.14;
        if (o.hood !== false) wbox(cx, yTop - 1.0, yBot + 1.0, hw + 1.05, dz + 0.14, o.hoodMat || MS_TR, { th: 0.09, stone: { res: hr } });
        if (o.mull) {
          wbox(cx - hw * 0.56, ys, yBot, hw * 0.42, gd, emat);
          wbox(cx + hw * 0.56, ys, yBot, hw * 0.42, gd, emat);
        } else wbox(cx, ys, yBot, hw, gd, emat);
        for (const sd of [-1, 1]) wbar(cx, yTop + 0.25, cx + sd * hw * 0.97, ys + 0.1, hw * 1.15, gd, emat);
        if (o.sill) wbox(cx, yBot + 1.0, yBot + 2.0, hw + 1.5, dz + 0.1, MS_TR, { th: 0.07, stone: { res: 0.17 } });
      };
      // window on a round tower shaft: pushed in front of the curved surface (dz - shaft radius - gap)
      const tlancet = (cx, yTop, yBot, hw, dz, shw, emat, o = {}) => lancet(cx, yTop, yBot, hw, dz - shw * pxM(dz) - 0.06, emat, o);
      // crocketed gable chevron with dark inner fill
      const gable = (cx, apexY, baseY, hw, dz, mat, o = {}) => {
        const th = o.th ?? 1.3, dm = o.depthM ?? 0.35, rr = o.res ?? 0.18, tag = o.tag || 'keep';
        for (const sd of [-1, 1]) bar(cx, apexY, cx + sd * hw, baseY, th, dz, dm, mat, { res: rr, tag });
        if (o.fill !== false) sball(cx, (apexY + 2 * baseY) / 3 + 0.4, hw * 0.42, (baseY - apexY) * 0.27, dz + 0.1, dm, o.fillMat || MS_DK, { res: rr * 1.5, tag });
        if (o.knobs !== false) for (let k = 1; k <= 2; k++) {
          const t = k / 3, yy = apexY + (baseY - apexY) * t, xx = hw * t;
          for (const sd of [-1, 1]) sball(cx + sd * xx, yy, 0.62, 0.62, dz - 0.08, 0.25, mat, { res: 0.14, rd: 0.02, tag });
        }
      };
      // spired tower = shaft lathe + corbel collar + concave tiled spire + crocket knobs
      const tower = (cx, tipY, baseY, dz, shw, hw, shaftBot, o = {}) => {
        const wall = o.wall || MS, roof = o.roof || ROOF_P, r = o.res ?? 0.3, tag = o.tag || 'tower', pw = o.pw ?? 1.26;
        cyl(cx, shaftBot, baseY + 1.4, dz, shw * 1.06, shw * 0.97, wall, { res: r, tag });
        cyl(cx, baseY - 0.4, baseY + 2.3, dz, shw + 1.45, shw + 1.05, o.collarMat || MS_TR, { res: r * 0.6, tag });
        spire(cx, tipY, baseY, dz - 0.05, hw, pw, roof, { res: r * 0.9, tag: 'spire' });
        if (o.knobs) {
          const H = baseY - tipY;
          for (const t of [0.28, 0.46, 0.64]) {
            const rr = hw * Math.pow(1 - t, pw) + 0.34, yy = baseY - H * t;
            if (rr < 0.6) continue;
            for (const sd of [-1, 1]) sball(cx + sd * rr, yy, 0.5, 0.5, dz - 0.08, 0.26, roof, { res: 0.16, rd: 0.02, tag: 'spire' });
          }
        }
      };
      // pointed arch of voussoir boxes (left + right arcs), apex at (cx, apexY), springing at ys, half width hw
      function archRing(cx, ys, hw, th, apexY, dz, mat, n, o = {}) {
        const m = pxM(dz), h0 = ys - apexY, c = (h0 * h0 - hw * hw) / (2 * hw), R = hw + c, thMax = Math.acos(Math.max(-1, Math.min(1, c / R)));
        for (const sd of [-1, 1]) {
          const ox = sd < 0 ? cx + c : cx - c;
          for (let k = 0; k < n; k++) {
            const a = ((k + 0.5) / n) * thMax, X = ox + sd * R * Math.cos(a), Y = ys - R * Math.sin(a), cc = P(X, Y, dz);
            const tang = (Math.PI * R / n) * 0.58 * m, roll = sd < 0 ? a : Math.PI - a;
            S.box([cc[0], cc[1], cc[2] - (o.depthM || 0.5)], [tang, Math.max(0.03, (th / 2) * m), o.depthM || 0.5], mat, { ax: B.frame(0, 0, roll), res: o.res ?? 0.15, rd: 0.03, tag: o.tag || 'portal' });
          }
        }
      }

      if (WYRM_MODE !== 'only') {
      // ================================================================== 4. THE MOUNTAIN — crag ridges, cascade towers, dark satellite spires
      // 4a. jagged dark crag ridge forming the far mountain silhouette (per side; cones from deep below the frame)
      const CRAG = [
        [60, 120, 13, 62.8], [88, 152, 18, 62.6], [116, 184, 22, 62.4], [144, 214, 26, 62.1], [172, 244, 30, 61.7],
        [202, 274, 34, 61.2], [234, 302, 38, 60.6], [270, 328, 42, 59.9], [308, 348, 46, 59.1], [350, 360, 50, 58.2]
      ];
      // 4b. sharper crag teeth standing in front of the ridge (sawtooth skyline)
      const TEETH = [
        [54, 108, 190, 7, 61.4], [72, 130, 212, 8, 61.2], [90, 152, 234, 8.5, 61.0], [110, 178, 256, 9, 60.8], [128, 198, 274, 9.5, 60.5],
        [146, 220, 290, 10, 60.2], [164, 238, 304, 10.5, 59.9], [182, 257, 318, 11, 59.6], [202, 274, 332, 11.5, 59.2], [222, 291, 344, 12, 58.8],
        [244, 306, 356, 12.5, 58.4], [268, 321, 366, 13, 57.9], [294, 333, 374, 13.5, 57.4], [322, 343, 382, 14.5, 56.9], [354, 351, 390, 15.5, 56.3]
      ];
      // 4c. prominent cascade towers (lit masonry, a few dim windows), stepping out and down the flanks
      const CASC = [
        // dx, tip, base, hw, dz, shaftBot, window [y0, y1, hw, kind] (2 = bright violet, 1 = violet, 0 = deep violet)
        [60.0, 99, 113, 3.7, 58.4, 170, null],
        [74.5, 119, 136, 5.3, 57.2, 192, [141, 151, 0.95, 2]],
        [88.0, 131, 145, 3.6, 58.0, 188, null],
        [98.0, 144, 160, 4.7, 56.6, 216, null],
        [114.0, 179, 192, 4.2, 55.6, 238, [196, 205, 0.9, 1]],
        [135.0, 158, 185, 4.4, 57.0, 238, null],
        [150.0, 173, 193, 3.8, 56.2, 236, [197, 205, 0.85, 0]],
        [161.0, 188, 207, 4.0, 55.2, 252, null],
        [174.0, 206, 227, 4.2, 54.0, 274, null],
        [188.0, 222, 244, 4.3, 53.0, 292, null],
        [202.0, 238, 260, 4.4, 52.2, 308, null],
        [218.0, 253, 274, 4.5, 51.4, 322, null],
        [234.0, 267, 288, 4.6, 50.6, 336, null],
        [250.0, 282, 302, 4.7, 49.8, 348, null],
        [266.0, 295, 314, 4.8, 49.0, 358, null],
        [284.0, 307, 324, 4.9, 48.4, 368, null],
        [302.0, 318, 334, 5.0, 47.8, 376, null],
        [322.0, 328, 342, 5.0, 47.2, 384, null]
      ];
      // 4d. dark background spires between the cascade towers (density of a gothic mountain-city)
      const SAT = [
        [82, 124, 146, 2.8, 59.2], [106, 155, 178, 3.0, 58.8], [144, 172, 202, 3.0, 58.8], [168, 196, 224, 3.2, 57.6],
        [196, 230, 254, 3.4, 55.8], [226, 260, 282, 3.6, 54.2], [258, 288, 308, 3.8, 52.6], [294, 312, 332, 3.8, 50.6]
      ];
      const FX = dx => dx > 150 ? 150 + (dx - 150) * 0.56 : dx; // outer flanks pulled inward: steeper mountain
      const FT = (dx, tip) => dx > 150 ? tip - (dx - 150) * 0.10 : tip; // outer spires lifted a little for a taller silhouette
      for (const sd of [-1, 1]) {
        const X = d => A.W / 2 + sd * d, j = sd < 0 ? 0 : 0.7; // slight right-side jitter
        for (const [dx, tip, hw, dz] of CRAG) spire(X(FX(dx)), FT(dx, tip) + 8 + (sd > 0 && dx > 140 ? 2 : 0), 398, dz, hw * 0.84 * (dx > 150 ? 0.82 : 1), 1.04, ROCK_D, { res: 0.66, rd: 0.05, tag: 'cliff' });
        for (let k = 0; k < TEETH.length; k++) {
          const [dx, tip, base, hw, dz] = TEETH[k];
          const tt = Math.min(FT(dx, tip), tip) + (sd > 0 ? ((k * 5) % 7 - 3) * 1.4 : 0);
          spire(X(FX(dx)), tt, base, dz, hw * (dx > 150 ? 0.84 : 1), 1.26, k % 2 === 0 ? ROCK_M : ROCK_D, { res: 0.42, rd: 0.06, tag: 'cliff' });
          if (k % 3 === 1) spire(X(FX(dx) + sd * 5), tt + 14, base + 6, dz - 0.3, hw * 0.55, 1.3, ROCK_D, { res: 0.46, rd: 0.06, tag: 'cliff' });
        }
        for (const [dx, tip, base, hw, dz, bot, win] of CASC) {
          const cx = X(FX(dx)) + (sd > 0 && dx > 120 ? j : 0), dark = dx > 160, outer = dx >= 250;
          const tipS = Math.min(FT(dx, tip), tip) + (sd > 0 ? ((Math.round(dx * 1.7) % 9) - 4) * 1.8 : 0);
          const tipJ = outer ? invVY(tipS) : tipS, baseD = outer ? invVY(base) : base, botD = outer ? invVY(bot) : bot;
          tower(cx, tipJ, baseD, dz, hw * 0.76, hw, botD, { pw: 1.34, wall: dark ? MS_DK : dx > 115 ? MS : MS_MD, roof: dark ? ROOF_D : ROOF_P, res: dx < 115 ? 0.27 : dx > 150 ? 0.36 : 0.31 });
          for (const q of [-1, 1]) spire(cx + q * (hw + 0.6), tipJ + (baseD - tipJ) * 0.44 + 2, baseD + 1, dz - 0.3, hw * 0.4, 1.28, dark ? ROOF_D : ROOF_P, { res: 0.24, tag: 'spire' });
          if (dx < 160) gable(cx, baseD - (baseD - tipJ) * 0.16, baseD + 0.6, hw * 0.62, dz - 1.1, MS_MD, { th: 1.1, depthM: 0.35, res: 0.17, knobs: false, fill: false });
          if (win) tlancet(cx, outer ? invVY(win[0]) : win[0], outer ? invVY(win[1]) : win[1], win[2], dz, hw * 0.76, win[3] === 2 ? EM_V3 : GLASS_D, { hood: true, hr: 0.17 });
        }
        for (const [dx, tip, base, hw, dz] of SAT) {
          tower(X(FX(dx)) + (sd > 0 ? j : 0), tip, base, dz, hw * 0.72, hw, base + 52, { pw: 1.32, wall: MS_DK, roof: ROOF_D, res: 0.52 });
        }
      }

      // 4e. terraced rampart walls stepping down the flanks (crenellated curtain walls that roof the tower feet and bind
      //     the cascade into one fortified mountain-city), plus a gabled chapter house (left) and a belfry tower (right)
      for (const sd of [-1, 1]) {
        const X = d => A.W / 2 + sd * d;
        const RAMP = [
          // dx0, dx1, yTop, depthPx, dz, merlon every (px)
          [76, 122, 236, 9, 53.6, 5.4],
          [120, 158, 268, 10, 52.0, 5.8],
          [156, 202, 300, 11, 50.6, 6.2],
          [200, 244, 328, 12, 49.6, 6.6]
        ];
        for (const [d0, d1, yTo, dep, dz, mw] of RAMP) {
          const yT = invVY(yTo);
          const x0 = X(FX(d0)), x1 = X(FX(d1));
          sbox(Math.min(x0, x1), Math.max(x0, x1), yT, yT + dep, dz, 0.9, MS, { res: 0.34, tag: 'rampart' });
          sbox(Math.min(x0, x1) - 1, Math.max(x0, x1) + 1, yT + dep - 1.4, yT + dep + 0.6, dz - 0.3, 0.7, MS_MD, { res: 0.26, tag: 'rampart' });
          for (let x = Math.min(x0, x1) + 1.2; x < Math.max(x0, x1) - 1.6; x += mw) sbox(x, x + mw * 0.52, yT - 3.2, yT + 0.6, dz - 0.25, 0.7, MS_MD, { res: 0.28, tag: 'rampart' });
          // little corner turret at the outer end
          const xo = sd < 0 ? Math.min(x0, x1) : Math.max(x0, x1);
          tower(xo, yT - 10, yT + 2, dz - 0.5, 2.2, 2.6, yT + dep + 6, { pw: 1.25, wall: MS, roof: ROOF_D, res: 0.3 });
          sball(xo, yT + dep - 1, 1.6, 1.6, dz - 0.55, 0.3, MS_TR, { res: 0.2, tag: 'rampart' });
        }
      }
      // left chapter house: little gabled hall with three tall lancets (one dimly lit) tucked under the first ramparts
      {
        const hx = 320 - 93, hdz = 49.9;
        sbox(hx - 11.5, hx + 11.5, 230, 256, hdz, 1.2, MS_MD, { res: 0.3, tag: 'hall' });
        gable(hx, 214.5, 230.5, 12.0, hdz - 0.25, MS_TR, { th: 1.5, depthM: 0.4, res: 0.17, fillMat: MS_DK, tag: 'hall' });
        spire(hx, 209.5, 216.0, hdz - 0.2, 1.5, 1.2, ROOF_P, { res: 0.18, tag: 'hall' });
        lancet(hx, 233.0, 252.0, 1.5, hdz, GLASS_D, { mull: true, hoodMat: MS_MD });
        lancet(hx - 6.6, 235.0, 252.0, 1.3, hdz, GLASS_D, { hoodMat: MS_MD });
        lancet(hx + 6.6, 235.0, 252.0, 1.3, hdz, GLASS_D, { hoodMat: MS_MD });
        // a low buttress on either side
        for (const q of [-1, 1]) cyl(hx + q * 12.6, 230, 256, hdz - 0.1, 1.7, 1.5, MS_MD, { res: 0.24, tag: 'hall' });
      }
      // right belfry tower: slimmer spired tower with a lit belfry lancet, standing proud of the third rampart
      {
        const bx = 320 + 127, bdz = 51.6;
        tower(bx, 199, 228, bdz, 4.6, 5.4, 296, { pw: 1.28, wall: MS, roof: ROOF_S, res: 0.25, knobs: true });
        gable(bx, 219.5, 228.0, 3.4, bdz - 0.9, MS_TR, { th: 1.1, depthM: 0.35, res: 0.16, knobs: false });
        for (const q of [-1, 1]) spire(bx + q * 5.6, 216.0, 229.0, bdz - 0.3, 1.5, 1.18, ROOF_P, { res: 0.19, tag: 'spire' });
        tlancet(bx, 236.4, 251.0, 1.15, bdz, 4.6, GLASS_D, { hoodMat: MS_MD, mull: true });
        tlancet(bx, 256.0, 266.0, 1.15, bdz, 4.6, GLASS_D, { hoodMat: MS_MD });
      }

      // ================================================================== 5. THE CATHEDRAL — rear mass + top cluster (dz 57..62)
      const DZ_M = 61.5, DZ_F = 59.2, DZ_S = 57.0;
      // 5a. dark rear masses so no sky shows between the towers
      sbox(296, 344, 84, 232, 63.2, 4.0, MS_DK, { res: 0.46, rd: 0.02 });
      // 5b. main tower shaft, corner colonnettes, facade pilasters, string courses, battlement merlons
      sbox(305.2, 334.8, 79, 176, DZ_M, 3.0, MS, { res: 0.26, rd: 0.035, tag: 'tower' });
      for (const sd of [-1, 1]) {
        cyl(320 + sd * 14.6, 79, 176, DZ_M - 0.35, 1.9, 1.7, MS_MD, { res: 0.24, tag: 'tower' });
        sbox(320 + sd * 6.3 - 0.65, 320 + sd * 6.3 + 0.65, 99, 152, DZ_M - 0.45, 0.3, MS_MD, { res: 0.2, tag: 'tower' });
      }
      for (const yy of [78.6, 97.0, 124.2, 151.8]) sbox(303.2, 336.8, yy - 0.9, yy + 0.9, DZ_M - 0.55, 0.5, MS_TR, { res: 0.2, tag: 'tower' });
      for (let k = 0; k < 7; k++) sbox(303.4 + k * 4.95, 306.0 + k * 4.95, 76.2, 79.4, DZ_M - 0.7, 0.4, MS_MD, { res: 0.2, tag: 'tower' });
      // 5c. needle steeple (tip y=3.5, base 77.5) with crocketed lucarne gable and pinnacles
      spire(320, 3.5, 77.5, DZ_M + 0.4, 13.8, 1.16, ROOF_S, { res: 0.26, tag: 'spire' });
      for (const t of [0.16, 0.30, 0.44, 0.58]) {
        const rr = 13.8 * Math.pow(1 - t, 1.16) + 0.5, yy = 77.5 - (77.5 - 3.5) * t;
        for (const sd of [-1, 1]) sball(320 + sd * rr, yy, 0.68, 0.68, DZ_M + 0.25, 0.3, ROOF_P, { res: 0.14, rd: 0.02, tag: 'spire' });
      }
      gable(320, 47.0, 77.5, 11.2, DZ_M - 1.5, MS_TR, { th: 1.7, depthM: 0.5, res: 0.17, knobs: false });
      lancet(320, 58.5, 70.5, 1.45, DZ_M - 1.85, GLASS_D, { hoodMat: MS_MD, hr: 0.18 });
      sball(320, 45.4, 1.5, 1.5, DZ_M - 1.6, 0.35, MS_TR, { res: 0.15, tag: 'spire' });
      for (const sd of [-1, 1]) {
        spire(320 + sd * 9.6, 50.0, 77.5, DZ_M - 1.2, 2.0, 1.15, ROOF_P, { res: 0.18, tag: 'spire' });
        spire(320 + sd * 11.4, 42.0, 78.0, DZ_M + 0.1, 2.3, 1.2, ROOF_P, { res: 0.2, tag: 'spire' });
      }
      // 5d. main tower windows: upper lancet, triple lancet row, gallery of pointed arches
      lancet(320, 80.4, 93.6, 1.15, DZ_M, EM_V, { sill: true });
      for (const sd of [-1, 1]) lancet(320 + sd * 9.8, 82.4, 93.0, 1.15, DZ_M, GLASS_D, { hood: false });
      lancet(320, 103.4, 121.8, 1.3, DZ_M, EM_V3, { mull: true, sill: true });
      for (const sd of [-1, 1]) lancet(320 + sd * 9.6, 104.8, 121.0, 1.25, DZ_M, GLASS_D, { mull: true, sill: true });
      lancet(320, 130.0, 152.0, 2.8, DZ_M, GLASS_D, {});
      lancet(320, 137.2, 151.6, 1.7, DZ_M - 0.07, GLASS_D, { hood: false });
      for (const sd of [-1, 1]) lancet(320 + sd * 10.2, 130.4, 150.6, 2.35, DZ_M, GLASS_D, { mull: true });
      // 5e. flanking tall towers (cx +-23.6): tip 31.5, collar 76.5, belfry windows + gablets + pinnacles
      for (const sd of [-1, 1]) {
        const cx = 320 + sd * 23.6;
        tower(cx, 31.5, 76.5, DZ_F, 7.4, 8.4, 190, { pw: 1.28, roof: ROOF_S, wall: MS, res: 0.24, knobs: true });
        gable(cx, 66.6, 76.5, 4.8, DZ_F - 0.9, MS_MD, { th: 1.35, depthM: 0.4, res: 0.17 });
        for (const q of [-1, 1]) spire(cx + q * 7.9, 60.5, 77.0, DZ_F - 0.3, 1.85, 1.15, ROOF_P, { res: 0.2, tag: 'spire' });
        tlancet(cx, 100.6, 111.8, 1.15, DZ_F, 7.4, GLASS_D, { sill: true });
        tlancet(cx, 115.0, 125.4, .85, DZ_F, 7.4, sd > 0 ? EM_V3 : GLASS_D, { sill: true });
        tlancet(cx, 86.6, 95.6, 1.25, DZ_F, 7.4, GLASS_D, { hood: false });
      }
      // 5f. shoulder towers (cx +-46.3): tip 67.5, collar 100.5
      for (const sd of [-1, 1]) {
        const cx = 320 + sd * 46.3;
        tower(cx, 67.5, 100.5, DZ_S, 6.2, 7.2, 200, { pw: 1.26, roof: ROOF_S, wall: MS, res: 0.24, knobs: true });
        gable(cx, 91.8, 100.5, 4.1, DZ_S - 0.9, MS_MD, { th: 1.2, depthM: 0.4, res: 0.17 });
        for (const q of [-1, 1]) spire(cx + q * 6.6, 89.2, 101.0, DZ_S - 0.3, 1.6, 1.15, ROOF_P, { res: 0.2, tag: 'spire' });
        tlancet(cx, 108.0, 119.0, .85, DZ_S, 6.2, sd < 0 ? EM_V3 : GLASS_D, { sill: true });
        tlancet(cx, 125.0, 134.8, 1.0, DZ_S, 6.2, GLASS_D, { sill: true });
      }
      // 5g. dark outer crown spires between the shoulder towers and the cascade
      for (const sd of [-1, 1]) {
        tower(320 + sd * 56.5, 84, 108, 56.2, 4.2, 4.8, 186, { wall: MS_DK, roof: ROOF_D, res: 0.36, pw: 1.26 });
        tower(320 + sd * 66.5, 101, 121, 55.4, 3.4, 4.0, 196, { wall: MS_DK, roof: ROOF_D, res: 0.4, pw: 1.26 });
      }

      // ================================================================== 6. CURTAIN WALL under the coils (dz 49)
      sbox(256, 384, 162, 330, 49.4, 2.2, MS_DK, { res: 0.58, rd: 0.02 });
      sbox(262, 378, 152, 250, 50.4, 1.2, { r: [ST[0], ST[1]] }, { res: 0.6, rd: 0.01, tag: 'keep' });

      // 6b. WEST FRONT between the twin spires (dz 47.6): masonry front, crocketed gable with a dark rose window,
      //     glass-less blind arches and two dim lancets on the dark curtain flanks
      sball(320, 215, 31, 18, 47.9, 0.45, { r: [ST[0], ST[0]] }, { res: 0.34, rd: 0.04, tag: 'west' });
      sbox(290, 350, 148, 240, 47.8, 1.6, MS, { res: 0.3, tag: 'west' });
      for (const sd of [-1, 1]) cyl(320 + sd * 28.3, 150, 240, 47.5, 2.2, 1.9, MS_MD, { res: 0.24, tag: 'west' });
      for (const yy of [189.0, 232.0]) sbox(291.5, 348.5, yy - 0.9, yy + 0.9, 47.5, 0.45, MS_TR, { res: 0.2, tag: 'west' });
      gable(320, 147.0, 189.0, 26.6, 47.25, MS_TR, { th: 2.3, depthM: 0.5, res: 0.14, fillMat: MS_DK, tag: 'west' });
      spire(320, 140.5, 149.5, 47.2, 1.9, 1.2, ROOF_P, { res: 0.18, tag: 'west' });
      // rose window: dark glass disc, hub, 8 spokes, outer ring of voussoirs, four faint ember panes
      const ROSE_Y = 175.5, ROSE_DZ = 47.05;
      sball(320, ROSE_Y, 8.8, 8.8, ROSE_DZ + 0.12, 0.3, { r: [SL[0], ST[1], ST[2], ST[3]] }, { res: 0.2, rd: 0.08, tag: 'rose' });
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2, rx = 320 + Math.cos(a) * 9.9, ry = ROSE_Y + Math.sin(a) * 9.9;
        bar(rx - Math.sin(a) * 1.55, ry + Math.cos(a) * 1.55, rx + Math.sin(a) * 1.55, ry - Math.cos(a) * 1.55, 1.25, ROSE_DZ, 0.3, MS_TR, { res: 0.15, tag: 'rose' });
      }
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        bar(320 + Math.cos(a) * 2.3, ROSE_Y + Math.sin(a) * 2.3, 320 + Math.cos(a) * 8.6, ROSE_Y + Math.sin(a) * 8.6, 0.85, ROSE_DZ, 0.26, MS_MD, { res: 0.16, tag: 'rose' });
      }
      sball(320, ROSE_Y, 2.3, 2.3, ROSE_DZ - 0.02, 0.26, MS_TR, { res: 0.16, rd: 0.08, tag: 'rose' });
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + Math.PI / 8, ex = 320 + Math.cos(a) * 6.1, ey = ROSE_Y + Math.sin(a) * 6.1;
        wbar(ex - Math.sin(a) * 1.0, ey + Math.cos(a) * 1.0, ex + Math.sin(a) * 1.0, ey - Math.cos(a) * 1.0, 1.15, ROSE_DZ - 0.1, EM_V3);
      }
      // lancets in the gable shoulders and below the rose (omitted while the wyrm head rests over the portal: they are
      // glow-glass overlay splats and would paint straight through the head; the head covers this exact spot anyway)
      if (WYRM_MODE === 'none') {
        for (const sd of [-1, 1]) lancet(320 + sd * 13.6, 180.0, 197.0, 1.9, 47.55, GLASS_D, { mull: true });
        lancet(320, 191.0, 226.0, 2.6, 47.55, GLASS_D, { mull: true });
      }
      // blind arches + dim lancets on the dark curtain flanks
      for (const sd of [-1, 1]) {
        lancet(320 + sd * 46.5, 168.0, 228.0, 4.4, 48.9, GLASS_D, { hoodMat: MS_MD, mull: true });
        lancet(320 + sd * 56.0, 184.0, 198.0, 1.3, 48.6, GLASS_D, { hoodMat: MS_MD });
        lancet(320 + sd * 56.0, 204.0, 218.0, 1.3, 48.6, GLASS_D, { hoodMat: MS_MD });
      }

      // ================================================================== 7. PORTAL BLOCK (dz 44.8): gable, six nested pointed orders, ribbed gate, three dim embers
      const DZ_P = 44.8, YS = 272.0;
      sbox(288.5, 351.5, 236, 326, DZ_P + 0.6, 1.6, MS_DK, { res: 0.34, tag: 'portal' });
      sbox(303.5, 336.5, 250, 326, DZ_P + 1.0, 0.5, { r: [ST[0], ST[1], ST[2]] }, { res: 0.28, tag: 'portal' });
      const ORDERS = [
        [29.8, 3.4, 233.5, 0.90, MS_MD, 11],
        [26.2, 3.0, 236.4, 0.70, MS_TR, 10],
        [23.0, 2.7, 239.0, 0.52, MS_MD, 9],
        [20.0, 2.5, 241.6, 0.36, MS, 9],
        [17.3, 2.3, 244.2, 0.22, MS_MD, 8],
        [14.8, 2.1, 246.8, 0.10, MS, 7]
      ];
      for (const [hw, th, apex, ahead, mat, n] of ORDERS) {
        archRing(320, YS, hw, th, apex, DZ_P - ahead, mat, n, { depthM: 0.5, res: 0.16 });
        for (const sd of [-1, 1]) {
          const jx = 320 + sd * (hw + th * 0.5);
          sbox(jx - th * 0.55, jx + th * 0.55, YS - 3.0, 326, DZ_P - ahead, 0.5, mat, { res: 0.19, tag: 'portal' });
          sbox(jx - th * 0.8, jx + th * 0.8, YS - 3.9, YS - 2.1, DZ_P - ahead, 0.55, MS_TR, { res: 0.16, tag: 'portal' });
        }
      }
      for (const sd of [-1, 1]) {
        sbox(320 + sd * 32.6 - 2.5, 320 + sd * 32.6 + 2.5, 240, 326, DZ_P - 0.3, 0.9, MS_MD, { res: 0.26, tag: 'portal' });
        spire(320 + sd * 32.6, 227.0, 240.0, DZ_P - 0.3, 3.2, 1.2, ROOF_P, { res: 0.2, tag: 'spire' });
      }
      // ribbed gate doors: alternating stone ribs + dark flutes
      for (let i = 0; i < 10; i++) {
        const x = 320 - 12.1 + i * 2.69;
        sbox(x - 0.85, x + 0.85, 255.0, 326, DZ_P + 0.55, 0.35, (i & 1) ? { r: [ST[2], ST[3], ST[4]] } : { r: [ST[0], ST[1], ST[2]] }, { res: 0.22, tag: 'gate' });
      }
      sbox(320 - 13.8, 320 + 13.8, 252.0, 255.2, DZ_P + 0.25, 0.4, MS_MD, { res: 0.22, tag: 'portal' });
      lancet(320, 256.8, 268.4, 1.05, 44.6, EM_V2, { hood: false });
      lancet(313.4, 260.2, 268.6, 0.9, 44.6, EM_V3, { hood: false });
      lancet(326.6, 260.2, 268.6, 0.9, 44.6, EM_V3, { hood: false });

      }
      // 8. Gate wyrm. Transverse sections from the portal masonry to the nose.
      if (atlas && WYRM_MODE !== 'none') {
        // depth, half breadth, crown height, lip height, jaw thickness
        const sections = [
          [45,3.6,4.65,1.3,1.8], [43,3.8,4.42,1.1,1.5],
          [41,3.85,4.05,0.9,1.15], [40,3.88,3.8,0.65,1.12],
          [39,3.55,3.35,0.39,1.06], [38,2.78,2.77,0.12,0.98],
          [37.3,2.08,2.19,-0.12,0.89], [36.6,1.69,1.69,-0.39,0.8],
          [35.9,1.35,1.24,-0.57,0.69], [35.45,1.08,.82,-0.65,0.56],
          [35.18,.69,.42,-0.66,0.39]
        ];
        // Shared profile from crown to chin. Recess the sockets beneath the brow.
        const profile=[[0,1],[.31,.96],[.58,.85],[.78,.74],[.93,.67],
          [.96,.57],[.97,.45],[1,.29],[.98,.12],[.93,.025],
          [.86,0],[.9,-.22],[.81,-.65],[.54,-.92],[0,-1]];
        const points=[],uvs=[],triangles=[],cols=28;
        sections.forEach(([z,w,top,lip,jaw],j)=>{
          for(let i=0;i<=cols;i++){
            const t=i-14,k=Math.abs(t),[x,h]=profile[k];
            const orbit=Math.exp(-((j-4.6)**2)/1.4);
            const offset=orbit*([0,0,0,.06,.24,-.17,-.21,0][k]||0);
            points.push(Math.sign(t)*(w*x+offset),lip+h*(h<0?jaw:top-lip)+orbit*([0,.03,.19,.39,.27,-.06,-.12][k]||0),-z);
            uvs.push(i/cols,j/12);
            const n=j*(cols+1)+i;
            if(i&&j) triangles.push(n-cols-2,n-cols-1,n-1,n-1,n-cols-1,n);
          }
        });
        // Planar UVs for the end of the snout, with the lip running across it.
        const center=points.length/3;
        points.push(0,-.17,-34.96);
        uvs.push(.5,11.07/12);
        for(let i=0;i<=cols;i++){
          const n=(sections.length-1)*(cols+1)+i;
          const [x,y,z]=points.slice(3*n,3*n+3);
          points.push(x,y,z);
          uvs.push(.5+x/16,(10.9-y)/12);
          if(i) triangles.push(center,center+i,center+i+1);
        }
        // Mirrored shield centres. Distance to the bisector controls the bevel.
        const shields=[];
        for(let row=0;row<14;row++){
          for(let col=0;col<16;col++){
            const phase=row*17+col*41;
            shields.push([col*1.04+(row%2)*.49+.21*Math.sin(phase),
              row*.84+.19*Math.cos(phase*3), Math.sin(phase*7)]);
          }
        }
        atlas.mesh({points,uvs,triangles},224,120,(i,j)=>{
          const u=Math.abs(i-111.5)/8,v=(j+.5)/10;
          if(v>=10) {
            const h=10.9-v+.13*(u/2)**2;
            if(h<-.39) return PALETTE[h<-.56?(h<-.8?19:21):17];
            const ridge=(h+1.6+.1*Math.cos(u*6))%0.42;
            const seam=Math.abs((u+.25*Math.floor((h+1.6)/.42))%.64);
            const base=h<-.18?20:h>.42?22:21;
            return PALETTE[base+(ridge<.09||seam<.12?-2:ridge>.32?1:0)];
          }
          const eye=(u-5.67+.48*(v-4.75))/.59, ex=(v-4.75)/.89;
          const r=eye*eye+ex*ex;
          if(r<2.6) {
            if(r>.76 || Math.abs(ex)<.16) return PALETTE[17];
            return PALETTE[r<.32?34:r<.58?33:31];
          }
          if(Math.hypot((u-3.5)/.66,(v-8.72+.12*(u-3.5))/.49)<1) return PALETTE[17];
          if(u>9.25 && u<10.4) return PALETTE[17];
          const across=u*(v>7? .79:1), along=v+.17*u;
          let nearest=Infinity, next=Infinity, dy=0, tint=0;
          for(const [x,y,t] of shields){
            const d=(x-across)**2+(y-along)**2;
            if(d<nearest){
              next=nearest; nearest=d; dy=y-along; tint=t;
            }else if(d<next) next=d;
          }
          const gap=Math.sqrt(next)-Math.sqrt(nearest);
          const bevel=gap<.088?-3:dy>.18&&gap<.4?1:dy<-.22?-1:0;
          const ridge=Math.exp(-((u-3.15)**2)-((v-4.2)**2)/3);
          const shade=u>10?(u<12?21:19):u>7?21:u>4.5?19:22;
          const tone=shade+bevel+Math.round(2*ridge+.65*tint)+(i<112?1:0)-(v>9?1:0);
          return PALETTE[Math.max(17,Math.min(25,tone))];
        },{id:'keep-gate-wyrm'});
      }
      if (WYRM_MODE !== 'only') {


      // ================================================================== 9. GATE TOWERS (beside the wyrm; the slender +-30 pair rises highest)
      const GT = [
        // dx, tip, base, hw(spire), dz, shw(shaft), shaftBot, wall, windows [yTop, yBot, hw, mat, mull]
        [67.5, 222, 244, 3.9, 42.5, 3.1, 318, MS, [[252.0, 262.0, 1.1, GLASS_D, false]]],
        [57.5, 214, 234, 5.0, 42.7, 4.0, 320, MS, [[246.6, 259.0, 1.25, GLASS_D, false]]],
        [45.5, 197, 229, 6.6, 42.8, 5.1, 322, MS_MD, [[237.4, 249.0, .85, EM_V3, true], [252.8, 263.6, 1.1, GLASS_D, true]]],
        [31.0, 148, 172, 4.6, 42.0, 3.2, 214, MS_MD, [[175.8, 190.5, 1.1, EM_V, false], [238.0, 247.0, 0.95, GLASS_D, false]]]
      ];
      for (const sd of [-1, 1]) for (const [dx, tip, base, hw, dz, shw, bot, wall, wins] of GT) {
        const cx = 320 + sd * dx;
        tower(cx, tip, base, dz, shw, hw, bot, { pw: 1.25, roof: ROOF_S, wall, res: 0.25, knobs: dx < 50 });
        if (dx < 65) {
          for (const q of [-1, 1]) spire(cx + q * (shw + 1.3), base - 11, base + 2, dz - 0.2, 1.5, 1.18, ROOF_P, { res: 0.19, tag: 'spire' });
          gable(cx, base - 8.5, base, shw * 0.72, dz - 0.8, MS_MD, { th: 1.1, depthM: 0.35, res: 0.16, knobs: false, fill: false });
        }
        for (const [y0, y1, whw, mat, mull] of wins) tlancet(cx, y0, y1, whw, dz, shw, mat, { mull, sill: dx > 40 && dx < 50, hood: true });
      }

      // ================================================================== 10. THE BRIDGE — 3D ramp descending to the threshold, crenellated parapets
      const BR_Z0 = 3.5, BR_Z1 = -44.6, BR_Y1 = -8.7, BR_HW = 2.18;
      const yDeck = z => BR_Y1 * (BR_Z0 - z) / (BR_Z0 - BR_Z1);
      const NB = 34, stepL = (BR_Z0 - BR_Z1) / NB;
      for (let i = 0; i < NB; i++) {
        const zc = BR_Z0 - (i + 0.5) * stepL, y = yDeck(zc), hl = stepL / 2 + 0.05, far = i >= 18;
        S.box([0, y - 0.24, zc], [BR_HW, 0.24, hl], PAVE_M, { res: far ? 0.27 : 0.2, rd: 0.02, tag: 'bridge' });
        for (const sd of [-1, 1]) {
          const px = sd * (BR_HW + 0.2);
          S.box([px, y + 0.34, zc], [0.18, 0.38, hl], BR_M, { res: 0.22, rd: 0.03, tag: 'bridge' });       // parapet wall (top = deck + 0.72)
          S.box([px, y + 0.775, zc], [0.25, 0.055, hl], MS_TR, { res: 0.13, rd: 0.03, tag: 'bridge' });     // coping
          S.box([px, y + 0.93, zc], [0.16, 0.12, hl * 0.62], BR_M, { res: 0.13, rd: 0.04, tag: 'bridge' }); // merlon (top = deck + 1.05)
        }
      }
      S.box([0, BR_Y1 + 0.02, BR_Z1 + 0.9], [BR_HW + 0.35, 0.14, 1.1], PAVE_M, { res: 0.22, rd: 0.04, tag: 'bridge' });

      // ================================================================== 11. NEAR CRAGS + BLACK FIRS (frame the bridge and the foot of the mountain)
      for (const sd of [-1, 1]) {
        const X = sx => sd < 0 ? sx : 640 - sx;
        // dark crags flanking the near bridge (bottom corners)
        spire(X(150), 289, 460, 21.5, 52, 0.98, ROCK_D, { res: 0.18, rd: 0.05, tag: 'cliff' });
        spire(X(118), 279, 458, 20.2, 66, 1.0, ROCK_D, { res: 0.18, rd: 0.05, tag: 'cliff' });
        spire(X(78), 271, 456, 19.2, 84, 1.02, ROCK_D, { res: 0.2, rd: 0.05, tag: 'cliff' });
        spire(X(40), 278, 456, 18.6, 92, 0.98, ROCK_D, { res: 0.22, rd: 0.05, tag: 'cliff' });
        // firs standing on the near crags (ragged dark silhouettes)
        for (const [fx, fy, fh, fz] of [[202, 305, 31, 20.0], [176, 314, 26, 20.6], [150, 300, 29, 19.4], [122, 306, 25, 18.8], [96, 296, 27, 18.2], [62, 302, 24, 17.8]]) {
          const dzp = fz; S.pine({ at: P(X(fx), fy, dzp), h: fh * pxM(dzp), w: fh * 0.25 * pxM(dzp), tiers: 8, teeth: 8, tooth: 0.5, cluster: 2, mat: PINE_M, trunk: MS_DK, seed: fx + sd * 5, res: 0.085, tag: 'pine' });
        }
        // firs along the outer mountain foot
        for (const [fx, fy, fh, fz] of [[40, 305, 26, 50], [60, 303, 22, 49], [20, 312, 24, 48], [82, 305, 20, 48], [108, 309, 18, 47], [136, 313, 16, 46]]) {
          const dzp = fz; S.pine({ at: P(X(fx), fy, dzp), h: fh * pxM(dzp), w: fh * 0.27 * pxM(dzp), tiers: 6, teeth: 6, tooth: 0.6, cluster: 2, mat: PINE_M, trunk: MS_DK, seed: fx * 3 + sd, res: 0.2, tag: 'pine' });
        }
      }

      // Piers follow the slope of the deck. Projecting courses catch moonlight.
      for (const z of [-8,-18,-28,-38]) {
        const y=yDeck(z);
        S.box([0,y-8.8,z],[1.94,8.7,1.12],MS_DK,{res:.49,rd:.06,tag:'bridge'});
        S.box([0,y-.62,z],[2.28,.45,1.6],BR_M,{res:.34,rd:.04,tag:'bridge'});
        S.box([0,y-1.42,z],[2.12,.42,1.36],MS_DK,{res:.38,rd:.04,tag:'bridge'});
        for (const side of [-1,1]) {
          S.box([side*1.98,y-5.8,z],[.2,4.8,.46],MS_DK,{res:.4,rd:.06,tag:'bridge'});
        }
      }
      // two low ember lanterns on posts flanking the gate landing of the bridge
      for (const sd of [-1, 1]) {
        const pz = BR_Z1 + 3.2, py2 = yDeck(pz), px2 = sd * (BR_HW - 0.22);
        S.box([px2, py2 + 0.62, pz], [0.075, 0.62, 0.075], MS_DK, { res: 0.12, rd: 0.04, tag: 'lamp' });
        S.box([px2, py2 + 1.27, pz], [0.11, 0.035, 0.11], MS_TR, { res: 0.1, rd: 0.03, tag: 'lamp' });
        S.ball([px2, py2 + 1.4, pz], [0.105, 0.16, 0.105], HONEY, { res: 0.075, rd: 0.01, tag: 'win', ghost: true });
      }
      // the lone cloaked pilgrim who has walked the bridge to the gate (tiny figure for scale and story; casts no shadow)
      {
        const PZ = -39.6, py = yDeck(PZ), ds = -PZ;
        const CLK = PIX.masonry({ r: [SR[0], SR[0], SR[1], SR[1], C.PLUM, C.PLUM, SR[2]], joint: 1, stone: [4, 2.5], vary: 0.3, seed: 77, px: 0.07 });
        const CLK2 = PIX.masonry({ r: [SR[1], SR[1], C.PLUM, C.PLUM, C.PLUM, SR[2]], joint: 1, stone: [4, 2.5], vary: 0.3, seed: 79, px: 0.07 });
        S.lathe([0, py, PZ], 1.18, t => 0.36 * Math.pow(1 - t, 0.85) * (0.55 + 0.45 * Math.min(1, t * 3.2)) + 0.06, CLK, { res: 0.12, tag: 'pilgrim' });
        S.lathe([0, py + 1.14, PZ + 0.02], 0.56, t => 0.2 * Math.pow(1 - t, 0.7) + 0.045, CLK2, { res: 0.105, tag: 'pilgrim' });   // hood
        S.ball([0, py + 1.62, PZ + 0.05], [0.125, 0.13, 0.12], CLK, { res: 0.1, tag: 'pilgrim' });
        S.tube([[0.3, py + 0.02, PZ - 0.12], [0.27, py + 1.5, PZ - 0.1]], 0.022, 0.022, MS_DK, { res: 0.12, tag: 'pilgrim' });     // staff
        void ds;
      }

      }
      // ================================================================== 12. LIGHTS (baked; a few pools model the 3D volumes)
      // aura back-lights (behind / above the keep): a strong violet crown nimbus rimming the steeple and crown towers,
      // weaker rims on the outer flanks; lower flanks fall into darkness.
      if (WYRM_MODE !== 'only') {
        L([0, 31, -70], 30, 0.5);              // soft aura crown behind the steeple (rim only)
        L([-26, 18, -62], 26, 0.22);           // left flank aura rim
        L([26, 18, -62], 26, 0.22);            // right flank aura rim
        L([-1.9, -6.2, -41], 5, 0.38);         // left lantern pool
        L([1.9, -6.2, -41], 5, 0.38);          // right lantern pool
        L(P(320, 120, 56), 20, 0.42);          // cold moon key on the upper tower shaft
      }
      if (WYRM_MODE !== 'none') {
        L(P(320, 249, 40.2), 10, 0.5);         // soft portal spill on the arch under the chin (head colors are baked)
      }

      // ================================================================ BAKE / FINISH
      S.bake();
      const W = B.finish({
        cam: fpCam(0, A.PITCH),
        detail: HK, radius: 150, dither: 0.22,
        look: { pixel: true },
        ...(atlas ? { spriteSurfaces: atlas.finish() } : {}),
        volumeQuality: { scale: 4, steps: 12 },
        atmosphere: [
          ...(WYRM_MODE === 'only' ? [] : [
            // dusty violet aura lobes nested behind the upper keep (below the moon): a soft glow hugging the crown,
            // kept faint so the keep stays dark slate and the serpent head remains the brightest figure
            K.atmosphere.sphere({ at: [0, 26, -92], radius: 22, density: 0.022, color: '#4e2e73' }),
            K.atmosphere.sphere({ at: [-16, 21, -88], radius: 15, density: 0.02, color: '#3d245e' }),
            K.atmosphere.sphere({ at: [16, 21, -88], radius: 15, density: 0.02, color: '#3d245e' }),
            K.atmosphere.sphere({ at: [0, 36, -94], radius: 13, density: 0.018, color: '#442866' }),
            K.atmosphere.sphere({ at: [-24, 11, -84], radius: 12, density: 0.016, color: '#32204e' }),
            K.atmosphere.sphere({ at: [24, 11, -84], radius: 12, density: 0.016, color: '#32204e' }),
            K.atmosphere.sphere({ at: [-9, 8, -84], radius: 12, density: 0.014, color: '#2c1c46' }),
            K.atmosphere.sphere({ at: [9, 8, -84], radius: 12, density: 0.014, color: '#2c1c46' })
          ]),
          ...(WYRM_MODE === 'none' ? [] : [
            // faint cold violet-blue aura hugging the wyrm face (between the head plane and the portal): just enough
            // for the stone head to glow a little differently and stand out from the facade, never a bright bloom
            K.atmosphere.sphere({ at: P(320, 214.7, 42.8), radius: 4.6, density: 0.024, color: '#463078' }),
            K.atmosphere.sphere({ at: P(320, 222.5, 43.4), radius: 3.2, density: 0.018, color: '#523a86' })
          ])
        ],
        emissiveFinishes: [
          { id: 'wyrm-eyes', select: { object: 'wyrm-eye' }, core: { color: '#e67720', strength: 1.04 },
            glow: { color: '#c45514', radius: 1.7, strength: 0.3, depthBias: 0.03, small: { belowPixels: 96, radius: 1, strength: 0.2 } } }
        ],
        areaLights: [
          { id: 'keep-dormant', at: [0, 14, -30], normal: [0, 0.1, 1], shape: 'disk', size: [1, 1], radius: 2, intensity: 0, color: '#000000', sampleGrid: 1, shadows: false, visible: false, reflection: false }
        ]
      });

      // Only the wyrm moves. Evaluate from bind coordinates so pausing or seeking
      // does not accumulate drift and the rear section stays fixed in the arch.
      const surface = W.spriteSurfaces;
      const head = surface?.surfaceCharts?.find(c => c.id === 'keep-gate-wyrm');
      if (head && opts.idle !== false) {
        const {first,end,region} = head, vertices = surface.vertices;
        const rest = vertices.slice(first*5,end*5);
        const iris = [];
        for(let j=36;j<59;j++) for(let i=58;i<166;i++){
          const ex=((j+.5)/10-4.75)/.89;
          const ey=(Math.abs(i-111.5)/8-5.67+.48*ex*.89)/.59;
          const r=ex*ex+ey*ey;
          if(r<=.76) iris.push([((region.y+j)*surface.width+region.x+i)*4,
            ex*(i<112?-1:1),r<.32?34:r<.58?33:31]);
        }
        let lastLook;
        W.anim = { update(dt,time) {
          const phase = time*Math.PI/4;
          const breath = Math.sin(phase-.22*Math.sin(phase));
          const tilt = Math.sin(phase+.42);
          for(let k=0;k<rest.length;k+=5){
            const x=rest[k], y=rest[k+1], z=rest[k+2], at=first*5+k;
            const weight=Math.max(0,(z+42.5)/7.6);
            const jaw=Math.max(0,Math.min(1,(.65-y)/1.4));
            vertices[at]=x+weight*.072*Math.sin(phase);
            vertices[at+1]=y+weight*(.175*breath-.064*jaw*tilt);
            vertices[at+2]=z+weight*.07*tilt;
          }
          SpriteSurface.markGeometryDirty(surface,{first,count:end-first});
          // Brief glances, followed by a longer hold in the centre.
          const pulse=t=>Math.tanh(12*(time%8-t));
          const look=Math.round(2*(pulse(1.7)-pulse(3.1)-pulse(5.4)+pulse(6.2)));
          if(look===lastLook) return;
          lastLook=look;
          for(const [at,x,tone] of iris){
            const rgb=PALETTE[Math.abs(x-look*.07)<.16?17:tone];
            surface.pixels[at]=rgb>>16;
            surface.pixels[at+1]=(rgb>>8)&255;
            surface.pixels[at+2]=rgb&255;
          }
          SpriteSurface.markDirty(surface,{x:region.x+58,y:region.y+36,width:108,height:23});
        }};
      }
      // Awakening parked: the keep sleeps.
      W.setAwake = () => W; W.toggleAwake = () => W;
      Object.defineProperty(W, 'isAwake', { get: () => false });
      W.getAwake = () => ({ wake: 0, target: 0, clock: 0, fire: 0 });
      W.fpCam = fpCam;
      W.lookLimits = LOOK;
      W.homePitch = A.PITCH;
      W.eye = EYE.slice();
      W.getHotspots = () => [];
      W.playerSpot = [0, 0];
      return W;
    }

    return { id: 'castle_exterior', name: 'The Black Keep', blurb: "The black keep beneath a yellow moon, wrapped in a sleeping serpent.", seed: 27, interior: false, artWidth: 640, artHeight: 360, build };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = makeCastleScene;
  else root.EGMakeCastle = makeCastleScene;
})(typeof globalThis !== 'undefined' ? globalThis : this);
