// keep-paint.js — the Black Keep backdrop painter (v9, rebuilt from scratch on the reference's own proportions).
//
// Concept art 08 (1254x1254) is mapped UNIFORMLY onto the 640x360 art frame: x = 320 + (xref - 627) * S,
// y = yref * S with S = 360/1254. That keeps the reference's towering, near-vertical mountain silhouette
// (the keep + coils + portal block occupy the centre ~56% of the frame, full height, on steep cliff flanks)
// instead of a stretched flat pyramid. The outer thirds of the 16:9 frame are extended with dark valley
// slopes, fir forest and the mauve-grain night haze.
//
// Colours are 64 palette swatches shared with castle.js: bluer slate-teal stone, dull-gold moon, dark
// teal-green serpent (never red / never orange), dull ember windows, mauve haze.
(function (root) {
  'use strict';
  const S = 360 / 1254, XC = 627;
  const RX = xr => 320 + (xr - XC) * S;   // reference px -> art px (uniform)
  const RY = yr => yr * S;
  const DEG = Math.PI / 180;
  const TANV = Math.tan(27.5 * DEG), TANH = TANV * 16 / 9, HP = 0.16, cHP = Math.cos(HP), sHP = Math.sin(HP);

  // ---------------------------------------------------------------- palette (64 swatches)
  const PAL = [
    /*  0 */ 0x010305, 0x04080b, 0x081114, 0x0d1a1e, 0x132428,             // sky: near-black cold blue-teal night
    /*  5 */ 0x120f18, 0x1d1726, 0x2b2138, 0x3d2f4f, 0x54406a,             // dusty violet-mauve haze
    /* 10 */ 0x352818, 0x523a22, 0x73532d, 0x906c38, 0xa98245, 0xbd9652, 0xd0ab62, // dull-gold moon
    /* 17 */ 0x010204, 0x03060a, 0x050a10, 0x081018, 0x0c1722, 0x121f2e, 0x192b3d, 0x22384f, 0x2f4a66, // stone (cold blue-slate)
    /* 26 */ 0x010307, 0x03070d, 0x060c15, 0x0a1220,                     // slate roofs
    /* 30 */ 0x2a0e08, 0x481a0b, 0x6e280e, 0xa03f12, 0xc95a16, 0xea7f22, // ember (serpent only)
    /* 36 */ 0x4a4560, 0x4f566e, 0x56627c, 0x5f6f8a, 0x6a7d97, 0x788ca5, 0x8a9fb5, 0xa4b7c9, // pale serpent-stone (violet-grey shadow -> moonlit pale)
    /* 44 */ 0x010203, 0xc4bda6, 0x1e1117,                                // void, bone, plum
    /* 47 */ 0x1a1028, 0x28183e, 0x392256, 0x4e2e73, 0x663c95, 0x8250b8, 0xa36cd8, 0xc998f0, // aura violet (muted -> bright accents)
    /* 55 */ 0x010306, 0x03070b, 0x060c12,                                // crag rock
    /* 58 */ 0x010403, 0x020806, 0x04100b,                                // black fir
    /* 61 */ 0x2c150c, 0x120908, 0x142e29                                 // dark glass, window hole, patina
  ];
  const C = {
    SKY: [0, 1, 2, 3, 4], MAU: [5, 6, 7, 8, 9], MOON: [10, 11, 12, 13, 14, 15, 16],
    ST: [17, 18, 19, 20, 21, 22, 23, 24, 25], SL: [26, 27, 28, 29], EMB: [30, 31, 32, 33, 34, 35],
    SR: [36, 37, 38, 39, 40, 41, 42, 43], VOID: 44, BONE: 45, PLUM: 46,
    EM: [47, 48, 49, 50, 51, 52, 53, 54], AU: [47, 48, 49, 50, 51, 52, 53, 54], ROCK: [55, 56, 57], FIR: [58, 59, 60],
    GLASS: 61, HOLE: 62, VERD: 63
  };
  const ROOF = [26, 27, 27, 28, 28, 29, 21, 23, 24];   // slate -> teal lit edge

  // ---------------------------------------------------------------- helpers
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const hs = (i, j, k) => { const v = Math.sin(i * 127.1 + j * 311.7 + (k || 0) * 74.7) * 43758.5453; return v - Math.floor(v); };
  const pick = (ramp, level) => ramp[clamp(Math.round(level), 0, ramp.length - 1)];
  function vnoise(x, y, seed) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hs(xi, yi, seed), b = hs(xi + 1, yi, seed), c = hs(xi, yi + 1, seed), d = hs(xi + 1, yi + 1, seed);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, seed, oct) { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f, seed + i * 17); n += a; a *= 0.5; f *= 2.03; } return s / n; }
  const catmull = (p0, p1, p2, p3, t) => { const t2 = t * t, t3 = t2 * t; return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3); };

  // ================================================================ canvas + primitives
  function makeCanvas() {
    const X0 = -760, Y0 = -280, X1 = 1400, Y1 = 470, W = X1 - X0, H = Y1 - Y0;
    const buf = new Uint8Array(W * H); // 0 = sky/empty, else palette index + 1
    const put = (x, y, idx) => { x = Math.round(x); y = Math.round(y); if (x < X0 || x >= X1 || y < Y0 || y >= Y1 || idx < 0) return; buf[(y - Y0) * W + (x - X0)] = idx + 1; };
    const get = (x, y) => (x < X0 || x >= X1 || y < Y0 || y >= Y1) ? -1 : buf[(y - Y0) * W + (x - X0)] - 1;
    const col = (c, x, y) => typeof c === 'function' ? c(x, y) : c;
    function rect(x0, y0, x1, y1, c) {
      x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const v = col(c, x, y); if (v >= 0) put(x, y, v); }
    }
    function poly(pts, c) {
      let minY = 1e9, maxY = -1e9; for (const p of pts) { if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1]; }
      for (let y = Math.ceil(minY); y <= Math.floor(maxY); y++) {
        const xs = [];
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i], b = pts[(i + 1) % pts.length];
          if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
        }
        xs.sort((p, q) => p - q);
        for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.ceil(xs[k]); x <= Math.floor(xs[k + 1]); x++) { const v = col(c, x, y); if (v >= 0) put(x, y, v); }
      }
    }
    function ell(cx, cy, rx, ry, c) {
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const u = (x - cx) / rx, v = (y - cy) / ry; if (u * u + v * v <= 1) { const k = col(c, x, y, u, v); if (k >= 0) put(x, y, k); }
      }
    }
    function seg(x0, y0, x1, y1, r, c) {
      const minx = Math.floor(Math.min(x0, x1) - r - 1), maxx = Math.ceil(Math.max(x0, x1) + r + 1), miny = Math.floor(Math.min(y0, y1) - r - 1), maxy = Math.ceil(Math.max(y0, y1) + r + 1);
      const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1;
      for (let y = miny; y <= maxy; y++) for (let x = minx; x <= maxx; x++) {
        const t = clamp(((x - x0) * dx + (y - y0) * dy) / L2, 0, 1), px = x0 + dx * t, py = y0 + dy * t, d = Math.hypot(x - px, y - py);
        if (d <= r) { const k = typeof c === 'function' ? c(x, y, d / r) : c; if (k >= 0) put(x, y, k); }
      }
    }
    function stroke(pts, r, c) { for (let i = 0; i + 1 < pts.length; i++) seg(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], r, c); }
    return { buf, X0, Y0, X1, Y1, W, H, put, get, rect, poly, ell, seg, stroke };
  }

  // ================================================================ textures
  // quiet masonry: block tone variation + carved grain flecks; bias in stone-ramp steps
  function stoneAt(x, y, bias, seed, o) {
    const rh = (o && o.rh) || 5, bw = (o && o.bw) || 9, yoff = (o && o.yoff) || 0, yy = y + yoff;
    const row = Math.floor(yy / rh), off = (row & 1) * Math.floor(bw / 2) + Math.floor(hs(row, 11, seed) * 3);
    const c = Math.floor((x + off + 1000) / bw), fy = yy - row * rh, fx = (x + off + 1000) - c * bw;
    const h = hs(c, row, seed);
    let b = bias + (h < 0.30 ? -0.6 : h > 0.70 ? 0.6 : 0);
    if (fy === 0 && hs(c, row, seed + 5) < 0.55) b += 0.5;
    if (fy === rh - 1 && hs(c, row, seed + 6) < 0.6) b -= 0.6;
    if (fx === 0 && (o && o.joints)) b -= 0.8;
    const g = hs(x, y, seed + 7);
    b += (g > 0.84 ? 1.25 : g < 0.12 ? -0.85 : 0);
    if (hs(x, y >> 1, seed + 2) > 0.90) b += 0.75;
    b += (hs(x, y, seed + 3) - 0.5) * 0.8;
    return pick(C.ST, b);
  }
  function rockAt(x, y, bias, seed) {
    const n = fbm(x * 0.16, y * 0.2, seed, 2), n2 = vnoise(x * 0.55 + 3.3, y * 0.6 + 1.1, seed + 5);
    let b = bias + (n - 0.5) * 5.6 + (hs(x, y, seed + 2) - 0.5) * 1.5;
    if (n2 > 0.78) b += 1.2; else if (n2 < 0.2) b -= 1.0;
    return pick(C.ROCK, b * 0.85);
  }
  // steep cliff face: dark vertical strata + cracks, barely lighter than black
  function cliffAt(x, y, seed) {
    const strata = fbm(x * 0.20 + 3, y * 0.035 + 1, seed, 3), n = fbm(x * 0.09 + 11, y * 0.06 + 3, seed + 31, 3), g = hs(x, y, seed + 3);
    const crack = Math.abs(vnoise(x * 0.42 + 7, y * 0.07, seed + 9) - 0.5) < 0.045;
    let b = 1.55 + (strata - 0.5) * 1.7 + (n - 0.5) * 1.5 + (g > 0.9 ? 0.9 : g < 0.1 ? -0.55 : 0);
    if (crack) b -= 0.9;
    return pick(C.ST, b);
  }
  // concave needle spire with shingle rows, lit left rim, crockets
  function drawSpire(cv, cx, tipY, baseY, hw, o) {
    o = o || {};
    const pw = o.pw || 1.24, bias = o.bias === undefined ? 4.0 : o.bias, seed = o.seed || 3, H = baseY - tipY;
    for (let y = Math.round(tipY); y <= Math.round(baseY); y++) {
      const t = clamp((y - tipY) / H, 0, 1), w = hw * Math.pow(t, pw);
      const x0 = Math.round(cx - w), x1 = Math.round(cx + w);
      for (let x = x0; x <= x1; x++) {
        const rel = w > 0.5 ? (x - cx) / w : 0;
        const row = Math.floor(y / 2), off = (row & 1) * 2, ci = Math.floor((x + off + 1000) / 4);
        let b = bias + (hs(ci, row, seed) < 0.26 ? -0.9 : hs(ci, row, seed + 1) > 0.78 ? 0.9 : 0);
        b += (y & 1) ? 0.95 : -0.45;
        b += rel < -0.40 ? 2.0 : rel < 0.20 ? 0.15 : -1.55;
        if (x <= x0) b += 2.6; if (x >= x1) b -= 1.5;
        if (t < 0.09) b -= 1.2;
        b += (hs(x, y, seed + 9) - 0.5) * 0.9;
        cv.put(x, y, pick(ROOF, b));
      }
    }
    if (o.crockets !== false) {
      const n = o.nCrock === undefined ? 7 : o.nCrock;
      for (let k = 1; k <= n; k++) {
        const t = 0.08 + 0.86 * k / (n + 1), y = Math.round(tipY + t * H), w = hw * Math.pow(t, pw);
        for (const sd of [-1, 1]) {
          const px = Math.round(cx + sd * (w + 0.7));
          cv.put(px, y, sd < 0 ? C.ST[6] : C.ST[3]);
          cv.put(px + sd, y + 1, sd < 0 ? C.ST[5] : C.ST[2]);
          cv.put(px + sd, y + 2, sd < 0 ? C.ST[4] : C.ST[1]);
        }
      }
    }
    cv.put(cx, Math.round(tipY) - 1, C.ST[6]);
  }
  function drawShaft(cv, cx, topY, botY, hw, o) {
    o = o || {};
    const bias = o.bias === undefined ? 4.0 : o.bias, seed = o.seed || 5, x0 = Math.round(cx - hw), x1 = Math.round(cx + hw), fade = o.fade === undefined ? 0.9 : o.fade;
    cv.rect(x0, topY, x1, botY, (x, y) => {
      const rel = (x - cx) / hw;
      const b = bias - 0.35 + (rel < -0.42 ? 2.1 : rel > 0.38 ? -1.8 : -0.1) + (y < topY + 10 ? 0.5 : 0) - fade * sstep(topY + 12, topY + 70, y);
      return stoneAt(x, y, b, seed, o);
    });
    if (o.butt !== false) {
      const bwid = o.bw || 1;
      cv.rect(x0 - bwid, topY, x0, botY, (x, y) => stoneAt(x, y, bias + 3.1 - fade * sstep(topY + 12, topY + 70, y), seed + 3, o));
      cv.rect(x1, topY, x1 + bwid, botY, (x, y) => stoneAt(x, y, bias - 2.6 - 0.6 * sstep(topY + 12, topY + 70, y), seed + 4, o));
    }
    if (o.collar !== false) {
      const cw = hw + (o.cw || 1.8), cy = o.collarY === undefined ? topY : o.collarY;
      cv.rect(cx - cw, cy, cx + cw, cy + 1, (x, y) => stoneAt(x, y, (y === cy ? 6.3 : 3.3) - (x > cx + cw * 0.35 ? 1.2 : 0) + (x < cx - cw * 0.4 ? 0.7 : 0), seed + 8, { rh: 2, bw: 4 }));
      for (let x = Math.round(cx - cw + 1); x <= Math.round(cx + cw - 1); x += 3) cv.put(x, cy + 2, C.ST[1]);
    }
  }

  // ================================================================ the painter
  function build(opts) {
    const cv = makeCanvas();
    const manifest = { windows: [], gate: [] };
    const headMask = new Uint8Array(cv.W * cv.H);
    let headActive = false;
    const put = (x, y, idx) => { cv.put(x, y, idx); if (headActive) { const X = Math.round(x), Y = Math.round(y); if (X >= cv.X0 && X < cv.X1 && Y >= cv.Y0 && Y < cv.Y1) headMask[(Y - cv.Y0) * cv.W + (X - cv.X0)] = 1; } };
    const S_ = C.ST, SR = C.SR, RK = C.ROCK, FIR = C.FIR, EMB = C.EMB;

    // ---------------------------------------------------------------- lancets (big ones stay dark holes + manifest for ember glow splats; small ones painted ember/dark glass)
    function lancet(cx, yT, yB, hw, kind, o) {
      o = o || {};
      const x0 = Math.round(cx - hw), x1 = Math.round(cx + hw), c = Math.round(cx);
      cv.rect(x0 - 1, yT - 1, x1 + 1, yB + 1, (x, y) => stoneAt(x, y, 6.2 - (x > cx ? 1.4 : 0), 41, { rh: 2, bw: 4 }));
      cv.rect(c - 1, yT - 3, c + 1, yT - 2, S_[6]); cv.put(c, yT - 4, S_[6]); cv.put(c, yT - 5, S_[5]);
      cv.rect(c - 2, yT - 2, c + 2, yT - 2, S_[5]);
      const glass = (x, y) => {
        if (kind === 'dark') return ((x + y) % 3 === 0) ? C.ST[2] : C.GLASS;
        const pal = kind === 'hot' ? [EMB[4], EMB[3], EMB[4], EMB[3]] : kind === 'med' ? [EMB[3], EMB[2], EMB[3], EMB[2]] : [EMB[2], EMB[1], EMB[2], EMB[1]];
        const rel = Math.abs(x - cx) / Math.max(0.6, hw), v = (y - yT) / Math.max(1, yB - yT);
        let i = Math.floor(hs(x, y * 0.7, 47) * 4);
        if (rel < 0.45 && v > 0.3 && v < 0.85) i = Math.min(3, i + 1);
        if (rel > 0.8 || v < 0.12 || v > 0.94) i = Math.max(0, i - 1);
        return pal[i];
      };
      if (kind !== 'dark' && o.big) {
        cv.rect(x0, yT, x1, yB, C.HOLE);
        cv.rect(c - 1, yT - 2, c + 1, yT - 1, C.HOLE);
        cv.rect(c - 2, yT - 1, c + 2, yT - 1, C.HOLE);
        manifest.windows.push({ x: cx, y0: yT, y1: yB, hw, kind, split: !!o.split });
      } else {
        cv.rect(x0, yT, x1, yB, glass);
        cv.rect(c - 1, yT - 2, c + 1, yT - 1, glass);
        cv.rect(c - 2, yT - 1, c + 2, yT - 1, glass);
      }
    }

    // ---------------------------------------------------------------- outer valley: dark slopes + fir forest filling the 16:9 sides beyond the reference square
    function fir(cx, baseY, h, seed) {
      const wMax = h * 0.27;
      for (let i = 0; i < h; i++) {
        const t = i / (h - 1), y = Math.round(baseY - h + 1 + i);
        const tier = (t * Math.max(3, Math.round(h / 4.2))) % 1;
        const w = Math.max(0.4, wMax * Math.pow(t, 0.9) * (0.62 + 0.38 * (1 - tier)));
        for (let x = Math.round(cx - w); x <= Math.round(cx + w); x++) {
          const rel = (x - cx) / Math.max(0.6, w);
          let c = FIR[1];
          if (rel < -0.2) c = FIR[2];
          if (tier > 0.8) c = FIR[0];
          if (hs(x, y, seed) > 0.86) c = FIR[2];
          put(x, y, c);
        }
      }
      cv.rect(Math.round(cx), Math.round(baseY) - 1, Math.round(cx), Math.round(baseY) + 1, C.SL[1]);
    }
    function paintValley() {
      // low dark forested ridges continuing outward from the mountain foot to the frame edges
      const L = [[-760, 344], [-260, 336], [-80, 330], [0, 324], [40, 332], [78, 318], [104, 326], [128, 314], [146, 322], [162, 342], [180, 470], [-760, 470]];
      cv.poly(L, (x, y) => cliffAt(x, y, 111));
      cv.poly(L.map(([x, y]) => [640 - x, y]).reverse(), (x, y) => cliffAt(x, y, 113));
      // dark far ridge silhouettes behind the valley (atmospheric, slightly lighter haze-tinted)
      const rl = [[-760, 330], [-300, 322], [-160, 300], [-90, 306], [-40, 296], [10, 306], [50, 300], [86, 310], [120, 300], [150, 314]];
      for (const pts of [rl, rl.map(([x, y]) => [640 - x, y]).reverse()]) {
        cv.poly(pts.concat([[pts[pts.length - 1][0], 346], [pts[0][0], 346]]), (x, y) => pick(C.SKY, 3.4 + (hs(x, y, 115) - 0.5) * 1.6 + (y < 312 ? 0.4 : 0)));
      }
      // tops of distant firs poking over the valley ridges
      for (const [x, b, h] of [[-90, 332, 26], [-64, 330, 22], [-40, 330, 24], [-16, 328, 20], [8, 326, 22], [32, 332, 20], [56, 326, 22], [82, 326, 20], [104, 328, 22], [126, 330, 20], [148, 340, 22],
        [690, 332, 26], [664, 330, 22], [640, 330, 24], [616, 328, 20], [592, 326, 22], [568, 332, 20], [544, 326, 22], [518, 326, 20], [496, 328, 22], [474, 330, 20], [452, 340, 22]]) fir(x, b, h, 600 + Math.round(x));
    }

    // ---------------------------------------------------------------- STEEP CLIFF FLANKS (the gothic mountain's outer walls; ridge carries the cascade spires)
    function paintCliff() {
      // ridge line of the left cliff (art px), from the frame-side valley up to the shoulder tower; spires sit on the high points
      const ridgeL = [[118, 334], [132, 326], [140, 336], [150, 320], [158, 306], [166, 299], [172, 286], [179, 270], [185.5, 268], [190, 256], [196, 242], [202, 230], [208, 225], [212, 212], [218, 201], [224.8, 212], [228, 200], [233.5, 184], [238.5, 168], [243.5, 152], [250.5, 143], [254.5, 136], [259, 133], [264, 146], [271, 152], [277, 162], [284, 170], [292, 166], [300, 172], [300, 470], [118, 470]];
      const ridgeR = ridgeL.map(([x, y]) => [640 - x, y]);
      cv.poly(ridgeR, (x, y) => cliffAt(x, y, 123));
      cv.poly(ridgeL, (x, y) => cliffAt(x, y, 121));
      // broken rim highlights along the crests (lit from upper-left)
      for (const [ridge, seed] of [[ridgeL, 125], [ridgeR, 127]]) {
        for (let i = 0; i < ridge.length - 1; i++) {
          const A = ridge[i], B = ridge[i + 1]; if (A[1] > 332 || B[1] > 332 || A[0] < 130 && seed === 125 || B[0] > 510 && seed === 127) continue;
          const n = Math.max(1, Math.round(Math.hypot(B[0] - A[0], B[1] - A[1])));
          for (let k = 0; k <= n; k++) {
            const x = Math.round(A[0] + (B[0] - A[0]) * k / n), y = Math.round(A[1] + (B[1] - A[1]) * k / n);
            if (hs(x, i, seed) > 0.45) cv.put(x, y, hs(x, y, seed + 1) > 0.62 ? S_[4] : S_[3]);
          }
        }
      }
      // jagged rock teeth rising from the ridge between the spires
      const teeth = [[158, 294], [172, 278], [190, 250], [212, 218], [222, 204], [240, 162], [257, 130], [268, 142], [283, 162], [299, 158],
        [482, 294], [468, 278], [450, 250], [428, 218], [418, 204], [400, 162], [383, 130], [372, 142], [357, 162], [341, 158]];
      for (const [tx, ty] of teeth) {
        const h = 5 + Math.round(hs(tx, ty, 131) * 7);
        for (let k = 0; k < h; k++) {
          const w = Math.max(0, Math.round((h - k) / h * 2.4));
          for (let dx = -w; dx <= w; dx++) put(tx + dx, ty - k, dx < 0 ? S_[3] : S_[1]);
        }
      }
      // dark ghost towers embedded low in the cliff (barely lighter than the rock; one dim lit lancet per side)
      const T = [[198, 246, 24, 3.8, 2.8, 42, 361, true], [176, 282, 24, 3.6, 2.8, 38, 363, false],
        [442, 246, 24, 3.8, 2.8, 42, 372, true], [464, 282, 24, 3.6, 2.8, 38, 373, false]];
      for (const [cx, ty, coneH, hw, shw, shaftH, seed, lit] of T) {
        const baseY = ty + coneH;
        drawShaft(cv, cx, baseY + 2, baseY + 2 + shaftH, shw, { bias: 2.8, seed, bw: 1, fade: 0.9 });
        drawShaft(cv, cx, baseY, baseY + 2.4, shw + 1.2, { bias: 3.8, seed: seed + 5, butt: false });
        drawSpire(cv, cx, ty, baseY, hw, { bias: 3.0, seed: seed + 9, nCrock: 4, pw: 1.26 });
        if (lit) lancet(cx, baseY + 8, baseY + 20, 1.4, 'dim');
      }
      // dark bottom-corner crags + a few black firs outside the bridge
      for (const pts of [[[-760, 350], [-20, 344], [40, 336], [92, 326], [122, 334], [146, 346], [172, 360], [172, 470], [-760, 470]],
        [[1400, 350], [660, 344], [600, 336], [548, 326], [518, 334], [494, 346], [468, 360], [468, 470], [1400, 470]]]) {
        cv.poly(pts, (x, y) => rockAt(x, y, 0.5 + (hs(Math.floor(x / 3), Math.floor(y / 3), 133) - 0.5) * 0.8, 135));
      }
      for (const [x, b, h] of [[30, 348, 22], [56, 346, 20], [82, 350, 24], [16, 352, 24], [-14, 354, 22], [104, 356, 22],
        [610, 348, 22], [584, 346, 20], [558, 350, 24], [624, 352, 24], [654, 354, 22], [536, 356, 22]]) fir(x, b, h, 137 + Math.round(x));
    }

    // ---------------------------------------------------------------- CASCADE SPIRES on the cliff ridges (drawn after the cliffs)
    function paintCascade() {
      // [cx, tipY, baseY, hw, shw, sTop, sBot, seed, win, satellites]
      const casc = [
        [250, 116, 141, 6.4, 4.6, 143, 188, 111, { y0: 144, y1: 155, hw: 1.7, kind: 'med', big: true }, [[-5.5, 124, -3.2]]],
        [233.3, 154, 181, 5.8, 4.2, 183, 222, 112, { y0: 193, y1: 205, hw: 1.5, kind: 'dim' }, [[5.0, 163, 3.0]]],
        [224.7, 183, 210, 5.4, 3.9, 212, 246, 113, null, []],
        [207.5, 195, 221, 5.6, 4.1, 223, 260, 114, { y0: 238, y1: 250, hw: 1.5, kind: 'dim' }, [[-6.0, 205, -3.4]]],
        [184.5, 239, 264, 5.2, 3.8, 266, 296, 115, null, [[5.0, 248, 3.0]]],
        [165.8, 273, 296, 5.0, 3.6, 298, 322, 116, null, []],
        [152, 300, 322, 4.6, 3.4, 324, 342, 117, null, []],
        [390.6, 115, 140.5, 6.4, 4.6, 142, 188, 131, { y0: 143, y1: 154, hw: 1.7, kind: 'med', big: true }, [[5.5, 124, 3.2]]],
        [407.8, 157, 181, 5.8, 4.2, 183, 222, 132, { y0: 193, y1: 205, hw: 1.5, kind: 'dim' }, [[-5.0, 164, 3.0]]],
        [433.7, 194, 222, 5.4, 3.9, 224, 254, 133, null, []],
        [447.2, 218, 246, 5.4, 4.0, 248, 280, 134, { y0: 252, y1: 264, hw: 1.5, kind: 'dim' }, [[-5.5, 227, -3.2]]],
        [458.6, 244, 272, 5.2, 3.8, 274, 302, 135, null, [[4.5, 253, 3.0]]],
        [470.2, 273, 298, 5.0, 3.6, 300, 326, 136, null, []],
        [484, 300, 324, 4.6, 3.4, 326, 344, 137, null, []]
      ];
      // darker, lower filler needles between them
      const fill = [[242, 138, 160, 4.2], [216, 170, 196, 3.8], [196, 196, 220, 3.6], [176, 224, 246, 3.6], [158, 264, 286, 3.4], [146, 290, 312, 3.2],
        [398, 138, 160, 4.2], [424, 170, 196, 3.8], [446, 204, 226, 3.6], [468, 240, 262, 3.6], [482, 266, 288, 3.4], [494, 294, 316, 3.2]];
      for (const [fx, ty, by, hw] of fill) {
        drawShaft(cv, fx, by, by + 30, hw * 0.8, { bias: 2.5, seed: 201 + Math.round(fx), collar: false, butt: false, fade: 1.4 });
        drawSpire(cv, fx, ty, by, hw, { bias: 3.1, seed: 221 + Math.round(fx), crockets: false, pw: 1.26 });
      }
      for (const [cx, tipY, baseY, hw, shw, sTop, sBot, seed, win, sat] of casc) {
        const dim = clamp((tipY - 110) / 180, 0, 1);
        drawShaft(cv, cx, sTop, sBot, shw, { bias: 3.8 - dim * 1.5, seed, bw: 1, fade: 1.9 });
        for (const sd of [-1, 1]) { const px = Math.round(cx + sd * (shw + 0.5)); cv.rect(px, sTop - 4, px, sTop, S_[3]); cv.put(px, sTop - 5, S_[5]); }
        drawShaft(cv, cx, baseY, baseY + 2.5, shw + 1.6, { bias: 5.3 - dim * 1.4, seed: seed + 60, butt: false });
        for (const [dx, ty] of sat || []) drawShaft(cv, cx + dx, ty + 24, baseY, shw * 0.55, { bias: 3.6 - dim, seed: seed + 70 + Math.round(dx), collar: false, butt: false, fade: 1.0 });
        for (const [dx, ty] of sat || []) drawSpire(cv, cx + dx, ty, ty + 25, hw * 0.52, { bias: 3.8 - dim, seed: seed + 80 + Math.round(dx), crockets: false, pw: 1.26 });
        drawSpire(cv, cx, tipY, baseY, hw, { bias: 4.6 - dim * 1.35, seed: seed + 50, nCrock: 6, pw: 1.28 });
        if (win) lancet(cx, win.y0, win.y1, win.hw, win.kind, { big: !!win.big });
      }
    }

    // ---------------------------------------------------------------- CATHEDRAL (the great top cluster)
    function paintCathedral() {
      // shoulders behind the towers (dark bodies with gable caps)
      for (const sd of [-1, 1]) {
        cv.rect(320 + sd * 15, 82, 320 + sd * 44, 168, (x, y) => stoneAt(x, y, 2.8 - sstep(90, 165, y) * 0.8 + (sd < 0 ? 0.5 : -0.3), 151, { rh: 6, bw: 11 }));
        cv.poly([[320 + sd * 46, 100], [320 + sd * 35, 78], [320 + sd * 15, 86], [320 + sd * 15, 104]], (x, y) => {
          const row = Math.floor(y / 2), ci = Math.floor((x + (row & 1) * 2 + 1000) / 4);
          return pick(ROOF, 3.6 + (sd < 0 ? 1.2 : -0.6) + (hs(ci, row, 155) < 0.25 ? -0.8 : 0.25) + ((y & 1) ? 0.9 : -0.45));
        });
      }
      // shoulder towers (outer pair, cx = 320 +- 45)
      for (const sd of [-1, 1]) {
        const cx = 320 + sd * 45, seed = sd < 0 ? 161 : 166;
        cv.poly([[cx - 7.4, 172], [cx - 4.8, 150], [cx + 4.8, 150], [cx + 7.4, 172]], (x, y) => stoneAt(x, y, 3.8 + (x < cx - 2.2 ? 0.9 : x > cx + 2.2 ? -1.0 : 0), seed + 2, { rh: 4, bw: 6 }));
        drawShaft(cv, cx, 105, 172, 5.4, { bias: 4.3, seed, bw: 1, collar: false, fade: 0.7 });
        drawSpire(cv, cx, 64, 103, 6.4, { bias: 4.1, seed: seed + 20, nCrock: 8, pw: 1.24 });
        drawShaft(cv, cx, 103, 106, 7.4, { bias: 5.8, seed: seed + 30, butt: false });
        cv.poly([[cx - 3.4, 103], [cx, 94], [cx + 3.4, 103]], (x, y) => stoneAt(x, y, 5.4, seed + 4, { rh: 2, bw: 3 }));
        cv.seg(cx - 3.4, 103, cx, 94, 0.6, S_[6]); cv.seg(cx + 3.4, 103, cx, 94, 0.6, S_[3]);
        lancet(cx, 110, 124, 1.9, 'med');
        lancet(cx, 131, 140, 1.6, 'dim');
        for (const q of [-1, 1]) { const px = Math.round(cx + q * 4.8); cv.rect(px, 95, px, 102, S_[3]); cv.put(px, 94, S_[5]); cv.put(px, 93, S_[6]); }
      }
      // flanking tall towers (inner pair, cx = 320 +- 24.5)
      for (const sd of [-1, 1]) {
        const cx = 320 + sd * 24.5, seed = sd < 0 ? 171 : 176;
        drawShaft(cv, cx, 79, 168, 6.4, { bias: 4.5, seed, bw: 1, collar: false, fade: 0.7 });
        drawSpire(cv, cx, 34, 76, 7.0, { bias: 4.2, seed: seed + 20, nCrock: 9, pw: 1.26 });
        drawShaft(cv, cx, 76, 79.5, 8.2, { bias: 5.9, seed: seed + 30, butt: false });
        cv.poly([[cx - 3.8, 76], [cx, 64], [cx + 3.8, 76]], (x, y) => stoneAt(x, y, 5.5, seed + 4, { rh: 2, bw: 3 }));
        cv.seg(cx - 3.8, 76, cx, 64, 0.6, S_[7]); cv.seg(cx + 3.8, 76, cx, 64, 0.6, S_[3]);
        cv.rect(cx - 1, 68, cx + 1, 73, C.HOLE); manifest.windows.push({ x: cx, y0: 68, y1: 73, hw: 1.2, kind: 'dim' });
        for (const q of [-1, 1]) { const px = Math.round(cx + q * 5.8); cv.rect(px, 68, px, 78, S_[3]); cv.put(px, 67, S_[5]); cv.put(px, 66, S_[6]); cv.put(px, 65, S_[6]); }
        lancet(cx, 86, 100, 1.9, 'med', { big: true });
        for (const q of [-1, 1]) { cv.rect(cx + q * 3.4 - 1, 108, cx + q * 3.4 + 1, 121, C.GLASS); cv.put(cx + q * 3.4, 107, S_[5]); }
      }
      // main tower body
      const MT = 14.6;
      cv.rect(320 - MT, 46, 320 + MT, 152, (x, y) => {
        const rel = (x - 320) / MT;
        let b = 4.4 + (rel < -0.5 ? 1.5 : rel > 0.42 ? -1.5 : 0) - 0.9 * sstep(100, 152, y);
        if (y > 104) b -= 0.4; if (y > 127) b -= 0.4;
        return stoneAt(x, y, b, 181, { rh: 5, bw: 8 });
      });
      // corner buttresses
      for (const sd of [-1, 1]) {
        const bx = 320 + sd * (MT + 0.8);
        cv.rect(bx - 1.8, 48, bx + 1.8, 152, (x, y) => stoneAt(x, y, (sd < 0 ? 6.4 : 3.6) - 0.8 * sstep(95, 150, y) + (x < bx - 1 && sd < 0 ? 0.6 : x > bx + 1 && sd > 0 ? -0.6 : 0), 183 + sd, { rh: 4, bw: 4 }));
        for (const yy of [96, 125, 148]) cv.rect(bx - 2.6, yy, bx + 2.6, yy + 1, (x, y) => stoneAt(x, y, sd < 0 ? 6.6 : 4.2, 185, { rh: 2, bw: 4 }));
      }
      // string courses
      for (const [yy, hw] of [[96, 17.4], [125, 17.4], [148, 17.4], [47, 16.6]]) {
        cv.rect(320 - hw, yy, 320 + hw, yy + 1, (x, y) => stoneAt(x, y, (y === yy ? 6.8 : 4.0) - (x > 320 ? 1.3 : 0) + (x < 305 ? 0.6 : 0), 187, { rh: 2, bw: 5 }));
      }
      // pilasters between the lights
      for (const dx of [-5.0, 5.0]) cv.rect(320 + dx - 1, 99, 320 + dx + 1, 123, (x, y) => stoneAt(x, y, 5.5, 191, { rh: 3, bw: 3 }));
      for (const dx of [-10.2, 10.2]) cv.rect(320 + dx - 1, 128, 320 + dx + 1, 146, (x, y) => stoneAt(x, y, 4.9, 193, { rh: 3, bw: 3 }));
      // tier A: great upper lancet
      lancet(320, 76, 93, 3.4, 'hot', { split: true, big: true });
      // tier B: three lancets
      lancet(320, 102, 123, 3.2, 'hot', { split: true, big: true });
      lancet(320 - 10.4, 104, 121, 2.5, 'med', { split: true, big: true });
      lancet(320 + 10.4, 104, 121, 2.5, 'med', { split: true, big: true });
      // tier C: gallery of three pointed arches (centre lit, sides dark recesses)
      for (const dx of [-10.4, 0, 10.4]) {
        const cx = 320 + dx;
        cv.rect(cx - 3.4, 131, cx + 3.4, 145, C.GLASS);
        cv.rect(cx - 2.6, 128, cx + 2.6, 130, C.GLASS); cv.rect(cx - 1.2, 127, cx + 1.2, 127, C.GLASS);
        cv.rect(cx - 4.2, 131, cx - 4.2, 145, S_[5]); cv.rect(cx + 4.2, 131, cx + 4.2, 145, S_[2]);
        cv.rect(cx - 3.4, 130, cx + 3.4, 130, S_[7]); cv.put(cx - 1.6, 128, S_[6]); cv.put(cx + 1.6, 128, S_[6]); cv.put(cx - 2.4, 129, S_[5]); cv.put(cx + 2.4, 129, S_[5]); cv.put(cx, 127, S_[6]); cv.put(cx, 126, S_[5]);
        if (dx === 0) { cv.rect(cx - 1.7, 132, cx + 1.7, 145, C.HOLE); cv.rect(cx, 132, cx, 145, C.ST[1]); manifest.windows.push({ x: cx, y0: 132, y1: 145, hw: 1.8, kind: 'med', split: true, big: true }); }
        else for (let yy = 133; yy < 145; yy += 2) cv.put(cx, yy, S_[2]);
      }
      cv.rect(320 - 14.6, 146, 320 + 14.6, 148, (x, y) => stoneAt(x, y, 2.8, 195, { rh: 2, bw: 5 }));

      // main steeple (tall concave needle) + lucarne gable
      drawSpire(cv, 320, 0, 46, 11.6, { bias: 4.3, seed: 197, nCrock: 15, pw: 1.32 });
      drawShaft(cv, 320, 46, 48.5, 12.8, { bias: 6.0, seed: 198, butt: false });
      cv.poly([[314.0, 64], [320, 46], [326.0, 64], [326.0, 70], [314.0, 70]], (x, y) => stoneAt(x, y, 5.4 + (x < 320 ? 0.8 : -0.5), 199, { rh: 2, bw: 3 }));
      lancet(320, 52, 61, 1.7, 'hot', { big: true });
      cv.seg(313.9, 64, 319.7, 48, 0.7, S_[7]); cv.seg(326.1, 64, 320.3, 48, 0.7, S_[3]);
      cv.put(320, 46, S_[8]); cv.put(320, 45, S_[7]);
      // corner pinnacles + inner turrets flanking the steeple
      for (const [px, tip, base, hw] of [[320 - 16.4, 44, 51, 2.0], [320 + 16.4, 44, 51, 2.0], [320 - 11.2, 41, 50, 1.6], [320 + 11.2, 41, 50, 1.6]]) {
        cv.rect(px - Math.round(hw), base, px + Math.round(hw), base + 2, (x, y) => stoneAt(x, y, y === base ? 6.2 : 3.8, 203, { rh: 2, bw: 3 }));
        for (let y = Math.round(tip); y <= base; y++) {
          const t = (y - tip) / (base - tip), w = hw * Math.pow(t, 1.12);
          for (let x = Math.round(px - w); x <= Math.round(px + w); x++) put(x, y, pick(ROOF, (x < px - w * 0.25 ? 5.6 : 3.4) + (y & 1 ? 0.9 : -0.4) + (hs(x, y, 205) - 0.5) * 0.8));
        }
        cv.put(px, Math.round(tip) - 1, S_[6]);
      }
    }

    // ---------------------------------------------------------------- dark curtain wall + masonry behind the coils and portal
    function paintCurtain() {
      cv.rect(252, 150, 388, 322, (x, y) => {
        const rel = Math.abs(x - 320) / 68;
        return stoneAt(x, y, 1.9 + (rel > 0.72 ? 0.6 : 0) - 0.7 * sstep(170, 315, y) + (hs(x, y, 12) - 0.5) * 0.5, 211, { rh: 6, bw: 11 });
      });
      for (const rowY of [[168, 182], [190, 204]]) for (let x = 258; x <= 382; x += 9) {
        if (Math.abs(x - 320) < 32) continue;
        cv.rect(x - 1.5, rowY[0] + 3, x + 1.5, rowY[1], C.SL[1]);
        cv.rect(x - 1, rowY[0] + 1, x + 1, rowY[0] + 2, C.SL[1]);
        cv.rect(x - 2.5, rowY[0] + 3, x - 2.5, rowY[1], S_[3]); cv.rect(x + 2.5, rowY[0] + 3, x + 2.5, rowY[1], S_[1]);
        cv.put(x, rowY[0], S_[4]); cv.put(x - 1, rowY[0] + 1, S_[4]); cv.put(x + 1, rowY[0] + 1, S_[4]);
      }
    }

    // ---------------------------------------------------------------- SERPENT COILS (dark teal-green scaled stone body hugging the keep)
    const COIL_CTRL = [
      [356, 132, 5.0], [349, 137, 6.6], [338, 143, 8.2], [325, 150, 9.4], [311, 156, 9.9], [297, 162, 10.0], [283, 168, 9.9], [268, 175, 9.8], [254, 184, 10.0], [244, 195, 10.6],
      [237, 206, 11.2], [233, 218, 11.6], [234, 230, 11.7], [241, 241, 11.6], [254, 249, 11.4], [271, 253, 11.2], [292, 254, 11.0], [320, 254, 11.0], [348, 254, 11.0],
      [368, 252, 11.1], [382, 246, 11.3], [391, 236, 11.5], [395, 222, 11.6], [393, 208, 11.4], [387, 193, 10.7], [379, 178, 10.0], [369, 164, 9.2], [359, 150, 8.0], [356, 138, 6.4]
    ];
    function paintCoils() {
      const pts = [], n = COIL_CTRL.length;
      for (let i = 0; i < n - 1; i++) {
        const p0 = COIL_CTRL[Math.max(0, i - 1)], p1 = COIL_CTRL[i], p2 = COIL_CTRL[i + 1], p3 = COIL_CTRL[Math.min(n - 1, i + 2)];
        const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), steps = Math.max(2, Math.ceil(segLen / 0.6));
        for (let k = 0; k < steps; k++) { const t = k / steps; pts.push([catmull(p0[0], p1[0], p2[0], p3[0], t), catmull(p0[1], p1[1], p2[1], p3[1], t), catmull(p0[2], p1[2], p2[2], p3[2], t)]); }
      }
      const W = cv.W, H = cv.H, X0 = cv.X0, Y0 = cv.Y0;
      const fS = new Float32Array(W * H), fV = new Float32Array(W * H), fR = new Float32Array(W * H), fD = new Float32Array(W * H), cX = new Float32Array(W * H), cY = new Float32Array(W * H);
      fD.fill(1e9);
      let s = 0;
      for (let i = 0; i < pts.length; i++) {
        const [cx, cy, r] = pts[i];
        if (i > 0) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        const tx = b[0] - a[0], ty = b[1] - a[1], tl = Math.hypot(tx, ty) || 1, nx = -ty / tl, ny = tx / tl, R = r + 1.0;
        for (let y = Math.floor(cy - R); y <= Math.ceil(cy + R); y++) for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
          if (x < X0 || x >= X0 + W || y < Y0 || y >= Y0 + H) continue;
          const dx = x - cx, dy = y - cy, d = dx * dx + dy * dy, id = (y - Y0) * W + (x - X0);
          if (d <= R * R && d < fD[id]) { fD[id] = d; fS[id] = s; fV[id] = (dx * nx + dy * ny) / r; fR[id] = r; cX[id] = cx; cY[id] = cy; }
        }
      }
      const seed = 37;
      for (let y = 124; y < 270; y++) for (let x = 214; x < 426; x++) {
        const id = (y - Y0) * W + (x - X0);
        if (fD[id] > 1e8) continue;
        const v = clamp(fV[id], -1, 1.08), r = fR[id], ss = fS[id];
        const l = ((x - cX[id]) * -0.48 + (y - cY[id]) * -0.877) / r;   // +1 toward the upper-left light
        const base = 3.1 + 2.5 * l - 0.22 * l * l;
        // big crescent scales (rows across the coil, staggered cells along it)
        const rowsN = Math.max(3, Math.round(2 * r / 3.9));
        const vv = (v + 1) * 0.5 * rowsN, ri = Math.floor(vv), fv = vv - ri;
        const cw = 4.2, uu = ss / cw + (ri & 1) * 0.5, ci = Math.floor(uu), fu = uu - ci;
        const h = hs(ci, ri, seed);
        const vis = 0.45 + 0.55 * Math.max(0, l);
        let lvl = base + (h - 0.5) * 1.4;
        if (fv < 0.28) lvl += 2.0 * vis;                       // lit upper lip of each crescent scale
        else if (fv > 0.72) lvl -= 2.5 * (0.55 + 0.45 * vis);  // shadow tucked under the row below
        if (fu < 0.20 || fu > 0.85) lvl -= 1.9;                // side seams
        if (fv > 0.30 && fv < 0.60 && fu > 0.28 && fu < 0.74) lvl += 0.8 * vis;
        if (l > 0.80) lvl += 1.45;                             // moonlit rim along the upper-left edge
        if (l < -0.84) lvl -= 1.5;
        lvl += (hs(x, y, seed + 4) - 0.5) * 0.85;
        put(x, y, pick(SR, lvl));
      }
    }

    // ---------------------------------------------------------------- PORTAL (deep nested pointed arch, ember-lit gate)
    function archBand(cx, ys, halfW, thick, apexY, level, seed, lit) {
      const h0 = ys - apexY, c = (h0 * h0 - halfW * halfW) / (2 * halfW), R = halfW + c;
      const thMax = Math.acos(clamp(c / R, -1, 1)), nb = 9;
      for (let y = Math.round(apexY - thick - 3); y <= Math.round(ys); y++) for (let x = Math.round(cx - halfW - thick - 2); x <= Math.round(cx + halfW + thick + 2); x++) {
        const sd = x < cx ? -1 : 1, ox = sd < 0 ? cx + c : cx - c, dx = x - ox, dy = y - ys;
        if (dy > 0.5) continue;
        const d = Math.hypot(dx, dy), off = d - R;
        if (off < -0.3 || off > thick) continue;
        const ang = Math.atan2(-dy, sd < 0 ? -dx : dx);
        if (ang < -0.02 || ang > thMax + 0.02) continue;
        if (y < apexY - 0.4 - thick * 0.6 - 3) continue;
        const bi = Math.floor(ang / (thMax / nb)), fj = (ang / (thMax / nb)) - bi;
        let b = level + (hs(bi, sd, seed) - 0.5) * 1.3;
        if (fj < 0.075) b -= 2.0;
        if (off > thick - 1.1) b += (lit ? 2.0 : 0.9);
        if (off < 1.0) b -= 1.6;
        b += sd < 0 ? 0.8 : -0.8;
        b += (hs(x, y, seed + 3) - 0.5) * 0.8;
        put(x, y, pick(S_, b));
      }
    }
    function jambCol(x0, x1, y0, y1, level, seed) {
      for (let y = Math.round(y0); y <= Math.round(y1); y++) for (let x = Math.round(x0); x <= Math.round(x1); x++) {
        const row = Math.floor(y / 4), fy = y - row * 4, h = hs(row, Math.round(x0), seed), t = (x - x0 + 0.5) / (x1 - x0 + 1);
        const b = level + (h - 0.5) * 1.0 + (fy === 0 ? 0.8 : fy === 3 ? -1.3 : 0) + (t < 0.3 ? 1.2 : t > 0.7 ? -1.3 : 0.1) + (hs(x, y, seed + 3) - 0.5) * 0.8;
        put(x, y, pick(S_, b));
      }
    }
    function paintPortal() {
      const cx = 320, ys = 272.5;
      cv.rect(cx - 29, 224, cx + 29, 318, (x, y) => stoneAt(x, y, 3.1 - 0.9 * sstep(250, 318, y) + ((x - cx) < 0 ? 0.4 : -0.4), 221, { rh: 6, bw: 8 }));
      const recess = (hw, apex, yBase, c) => {
        for (let y = Math.round(apex); y <= yBase; y++) for (let x = Math.round(cx - hw); x <= Math.round(cx + hw); x++) {
          const sd = x < cx ? -1 : 1, h0 = ys - apex, c0 = (h0 * h0 - hw * hw) / (2 * hw), R = hw + c0, ox = sd < 0 ? cx + c0 : cx - c0;
          if (y >= ys || Math.hypot(x - ox, y - ys) <= R) { const k = typeof c === 'function' ? c(x, y) : c; if (k >= 0) put(x, y, k); }
        }
      };
      recess(23.5, 236, 318, (x, y) => stoneAt(x, y, 1.1, 223, { rh: 6, bw: 8 }));
      const orders = [
        { hw: 27.6, th: 4.8, apex: 233.0, lvl: 5.1, lit: true },
        { hw: 23.8, th: 4.2, apex: 236.6, lvl: 4.0, lit: true },
        { hw: 20.1, th: 3.6, apex: 240.2, lvl: 3.0, lit: false },
        { hw: 17.0, th: 3.1, apex: 243.8, lvl: 2.0, lit: false }
      ];
      for (let k = orders.length - 1; k >= 0; k--) {
        const o = orders[k];
        jambCol(cx - o.hw - o.th, cx - o.hw, ys - 12, 314, o.lvl + 0.3, 230 + k);
        jambCol(cx + o.hw, cx + o.hw + o.th, ys - 12, 314, o.lvl - 0.7, 230 + k);
        archBand(cx, ys, o.hw, o.th, o.apex, o.lvl, 230 + k, o.lit);
      }
      for (const sd of [-1, 1]) for (const t of [0.30, 0.55, 0.80]) {
        const h0 = ys - 233, hw = 27.6, c = (h0 * h0 - hw * hw) / (2 * hw), R = hw + c, th = Math.acos(c / R), a = t * th, ox = sd < 0 ? cx + c : cx - c;
        const px = ox + (sd < 0 ? -1 : 1) * (R + 5.0) * Math.cos(a), py = ys - (R + 5.0) * Math.sin(a);
        cv.put(px, py, S_[6]); cv.put(px, py - 1, S_[4]); cv.put(px + (sd < 0 ? 1 : -1), py, S_[4]);
      }
      cv.rect(cx - 1, 222, cx + 1, 229, (x, y) => stoneAt(x, y, 6.0, 239, { rh: 2, bw: 3 })); cv.put(cx, 220, S_[6]); cv.put(cx, 221, S_[6]); cv.put(cx - 1, 224, S_[7]); cv.put(cx + 1, 224, S_[3]);
      // gate: deep ribbed doors with a faint ember bleed around three small lancet lights
      const open = { hw: 13.6, apex: 253.0 };
      recess(open.hw, open.apex, 316, (x, y) => {
        const dx = x - cx, rib = ((dx + 400) % 3 + 3) % 3, a = Math.abs(dx) / open.hw;
        const glow = Math.exp(-((x - cx) * (x - cx) / 62 + (y - 263) * (y - 263) / 230)) * (1 - 0.5 * a);
        if (glow > 0.4 + 0.22 * hs(x, y, 241)) return pick(EMB, Math.min(1, 0.12 + glow * 0.85 + (rib === 0 ? 0.15 : rib === 2 ? -0.3 : 0)));
        let b = 2.0 - a * 0.9 + (rib === 0 ? 0.6 : rib === 1 ? -0.2 : -0.85) + (hs(x, y, 241) - 0.5) * 0.5;
        b -= 1.0 * sstep(262, 316, y);
        return pick(S_, b);
      });
      archBand(cx, 285, 13.6, 1.8, 253.0, 3.0, 243, true);
      const gate = [[cx, 255, 265, 1.6, 'hot'], [cx - 6.4, 258, 266, 1.2, 'med'], [cx + 6.4, 258, 266, 1.2, 'med']];
      for (const [gx, y0, y1, hw, kind] of gate) {
        cv.rect(Math.round(gx - hw), y0, Math.round(gx + hw), y1, C.HOLE);
        cv.rect(Math.round(gx) - 1, y0 - 2, Math.round(gx) + 1, y0 - 1, C.HOLE);
        cv.rect(Math.round(gx) - 2, y0 - 1, Math.round(gx) + 2, y0 - 1, C.HOLE);
        cv.rect(Math.round(gx), y0 - 3, Math.round(gx), y0 - 3, C.HOLE);
        manifest.gate.push({ x: gx, y0, y1, hw, kind });
      }
      cv.rect(cx - 24, 314, cx + 24, 316, (x, y) => stoneAt(x, y, 3.9 + (x < cx ? 0.6 : -0.5), 245, { rh: 2, bw: 5 }));
    }

    // ---------------------------------------------------------------- THE COBBLESTONE VIPER HEAD (resting above the portal; painted, sleeping)
    // PARKED ALTERNATIVE (liked by user, kept for reference): paintHeadProfile() - left-looking profile rearing viper.
    // Not called by build().
    function paintHeadProfile() {
      // THE REARING VIPER (v20, rebuilt from scratch as a PROFILE, not a mask): a colossal obsidian serpent rearing out
      // of the dark gate in three-quarter profile, facing left into the moonlight with its jaws agape. A thick S-curved
      // neck (pale ventral belly scutes in front, dark dorsal plates behind) rises from the portal; the wedge head has
      // a heavy brow shield over one burning ember slit-eye, a long snout with a slit nostril, a wide open maw glowing
      // with banked ember inside, two long curved upper fangs, a short lower fang and a dark crimson forked tongue
      // lolling out. Cold pale moon rim along the top-left of head and neck, dusty violet aura rim along the back,
      // ember light spilling from the maw onto the jaws and throat. 640x360 art pixels, rect 262..382 x 174..268.
      const HSR = [C.AU[0], C.MAU[3], C.SR[0], C.SR[1], C.SR[2], C.SR[3], C.SR[4], C.SR[5], C.SR[6], C.SR[7]];
      const EMB = C.EMB, AU = C.AU, MAU = C.MAU, BONE = C.BONE;
      const X0 = 262, X1 = 382, Y0 = 174, Y1 = 268, W = X1 - X0 + 1, NH = Y1 - Y0 + 1;
      const ix = (x, y) => (y - Y0) * W + (x - X0);
      const ell = (x, y, ex, ey, rx, ry) => ((x - ex) / rx) ** 2 + ((y - ey) / ry) ** 2 <= 1;
      const seg = (x, y, ax, ay, bx, by) => { const vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy, t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / L2)); return { d: Math.hypot(x - ax - vx * t, y - ay - vy * t), t }; };
      const cap = (x, y, ax, ay, bx, by, r0, r1) => { const q = seg(x, y, ax, ay, bx, by), r = r0 + (r1 - r0) * q.t; return q.d <= r ? { d: q.d, r, t: q.t } : null; };
      const tri = (x, y, ax, ay, bx, by, cx, cy) => { const s = (px, py, qx, qy, rx, ry) => (px - rx) * (qy - ry) - (qx - rx) * (py - ry); const d1 = s(x, y, ax, ay, bx, by), d2 = s(x, y, bx, by, cx, cy), d3 = s(x, y, cx, cy, ax, ay); return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)); };
      // neck centreline: bottom (at the portal) -> top (behind the head)
      const NECK = [[345, 272, 14.6], [350, 253, 13.8], [346, 235, 12.8], [337, 218, 11.8], [329.5, 206, 10.6]];
      const neckHit = (x, y) => {
        let best = null;
        for (let s = 0; s < NECK.length - 1; s++) {
          const a = NECK[s], b = NECK[s + 1], vx = b[0] - a[0], vy = b[1] - a[1], L2 = vx * vx + vy * vy, t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (y - a[1]) * vy) / L2));
          const cx = a[0] + vx * t, cy = a[1] + vy * t, d = Math.hypot(x - cx, y - cy), r = a[2] + (b[2] - a[2]) * t;
          if (d <= r && (!best || d / r < best.k)) best = { k: d / r, r, t: s + t, dx: x - cx, dy: y - cy };
        }
        return best;
      };
      const parts = (x, y) => {
        const nk = neckHit(x, y);
        let up = false, low = false;
        // skull + upper jaw (facing left)
        if (ell(x, y, 320.5, 202.8, 15.8, 11.0)) up = true;                          // cranium
        if (ell(x, y, 329.5, 208.6, 10.0, 10.0)) up = true;                          // quadrate / jaw hinge
        if (cap(x, y, 316.0, 203.6, 290.5, 210.4, 7.6, 4.4)) up = true;               // snout / upper jaw
        if (ell(x, y, 288.4, 210.6, 4.9, 4.1)) up = true;                            // nose tip
        if (cap(x, y, 316.5, 197.9, 302.0, 197.4, 3.6, 2.9)) up = true;               // brow shield
        if (tri(x, y, 305.2, 196.4, 312.8, 196.8, 309.6, 192.6)) up = true;           // brow crest peak
        // lower jaw, dropped open
        if (cap(x, y, 324.0, 224.8, 295.5, 232.8, 4.9, 3.3)) low = true;              // lower jaw bar
        if (ell(x, y, 294.6, 233.2, 4.6, 3.6)) low = true;                            // chin
        if (ell(x, y, 322.5, 222.8, 6.4, 5.4)) low = true;                            // jaw hinge mass
        // open maw between the jaws
        let cav = false;
        if (!up && !low && !nk && ell(x, y, 309.5, 223.4, 21.5, 10.4) && x > 282.0) cav = true;
        return { up, low, cav, nk };
      };
      const upM = new Uint8Array(W * NH), lowM = new Uint8Array(W * NH), neckM = new Uint8Array(W * NH), cavM = new Uint8Array(W * NH);
      const nkInfo = new Array(W * NH);
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
        const p = parts(x, y), i = ix(x, y);
        if (p.up) upM[i] = 1; if (p.low) lowM[i] = 1; if (p.cav) cavM[i] = 1;
        if (p.nk && !p.up && !p.low && !p.cav) { neckM[i] = 1; nkInfo[i] = p.nk; }
      }
      const solidM = i => upM[i] || lowM[i] || neckM[i];
      const insideAny = (x, y) => { if (x < X0 || x > X1 || y < Y0 || y > Y1) return false; const i = ix(x, y); return !!(upM[i] || lowM[i] || neckM[i] || cavM[i]); };
      const rimAt = (x, y) => !insideAny(x - 1, y) || !insideAny(x + 1, y) || !insideAny(x, y - 1) || !insideAny(x, y + 1);
      const rim2At = (x, y) => !insideAny(x - 2, y) || !insideAny(x + 2, y) || !insideAny(x, y - 2) || !insideAny(x, y + 2);
      const Lx = -0.55, Ly = 0.50, Lz = 0.67;
      const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

      // ---------- height field for the head (skull, upper jaw, lower jaw)
      const Hb = new Float32Array(W * NH), Hd = new Float32Array(W * NH), grv = new Float32Array(W * NH), plt = new Float32Array(W * NH);
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
        const i = ix(x, y); if (!(upM[i] || lowM[i])) continue;
        let h = 7.5 * Math.max(0, 1 - ((x - 320.5) / 17.5) ** 2 - ((y - 203.5) / 11.8) ** 2);     // cranium dome
        h += 5.0 * Math.max(0, 1 - ((x - 329.5) / 11.5) ** 2 - ((y - 209.0) / 11.5) ** 2);        // quadrate swell
        const sn = seg(x, y, 316.0, 203.6, 290.5, 210.4);
        h += 6.2 * Math.exp(-((sn.d / 5.6) ** 2)) * (1 - 0.3 * sn.t);                              // snout / upper jaw ridge
        h += 3.6 * Math.exp(-(((x - 288.4) / 4.6) ** 2 + ((y - 210.6) / 4.0) ** 2));              // nose boss
        const br = seg(x, y, 316.5, 197.9, 302.0, 197.4);
        h += 5.6 * Math.exp(-((br.d / 3.2) ** 2));                                                 // brow shield
        h += 3.2 * Math.exp(-(((x - 309.6) / 3.0) ** 2 + ((y - 194.6) / 3.2) ** 2));              // crest peak
        const lj = seg(x, y, 324.0, 224.8, 295.5, 232.8);
        h += 3.6 * Math.exp(-((lj.d / 3.6) ** 2));                                                 // lower jaw ridge
        h -= 4.4 * Math.exp(-(((x - 307.6) / 3.6) ** 2 + ((y - 204.8) / 2.8) ** 2));              // eye socket hollow
        Hb[i] = h;
        const cw = x < 301 ? 3.9 : 4.8, chh = x < 301 ? 3.0 : 3.6;
        const vy = (y - Y0) / chh + 0.11 * hs(3, 1, 71), row = Math.floor(vy), fv = vy - row;
        const ux = (x + (row & 1) * cw * 0.5) / cw, ci = Math.floor(ux), fu = ux - ci;
        const du = Math.min(fu, 1 - fu) * cw, dv = Math.min(fv, 1 - fv) * chh;
        grv[i] = Math.max(0, 1 - Math.min(du, dv) / 1.0);
        plt[i] = hs(ci, row, 73);
        Hd[i] = (1 - grv[i]) * 0.9;
      }
      const Ht = (x, y) => (x < X0 || x > X1 || y < Y0 || y > Y1) ? 0 : ((upM[ix(x, y)] || lowM[ix(x, y)]) ? Hb[ix(x, y)] + 0.5 * Hd[ix(x, y)] : 0);

      // ---------- paint: maw, then head, then neck
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
        const i = ix(x, y);
        if (cavM[i]) {
          const r = Math.hypot((x - 317.5) / 11.0, (y - 223.2) / 5.0);
          let c = C.VOID;
          if (r < 0.42) c = EMB[3]; else if (r < 0.8) c = EMB[2]; else if (r < 1.2) c = EMB[1]; else if (r < 1.75) c = EMB[0];
          put(x, y, c); continue;
        }
        if (!solidM(i)) continue;
        // warm ember light spilling from the open maw onto the jaws and throat
        const gd = Math.hypot((x - 308.0) / 18.0, (y - 224.0) / 9.5);
        let lvl, cval;
        if (neckM[i]) {
          // ---- neck: cylindrical normal from the nearest centreline point
          const q = nkInfo[i], rr = Math.min(0.999, q.k), ux = q.dx / ((Math.hypot(q.dx, q.dy)) || 1), uy = q.dy / ((Math.hypot(q.dx, q.dy)) || 1);
          const nx = ux * rr, ny = uy * rr, nz = Math.sqrt(1 - rr * rr);
          const lam = Math.max(0, nx * Lx + ny * Ly + nz * Lz);
          lvl = 0.35 + 6.6 * lam - 0.25 * (y - 210) * 0.12;
          const rel = q.dx / q.r;                                  // <0 = ventral (front) side, >0 = dorsal (back)
          if (rel < 0.12) {
            // ventral belly scutes: transverse plates with a dark seam and a lit lip
            const bv = (y + q.t * 2.6) / 3.5, band = Math.floor(bv), f = bv - band;
            if (f < 0.3) lvl -= 1.45; else if (f < 0.56) lvl += 0.65;
            lvl += 0.35;
          } else {
            // dorsal cobble plates
            const cw = 5.2, chh = 4.2, vy = (y - Y0) / chh, row = Math.floor(vy), fv = vy - row;
            const ux2 = (x + (row & 1) * cw * 0.5) / cw, ci = Math.floor(ux2), fu = ux2 - ci;
            const du = Math.min(fu, 1 - fu) * cw, dv = Math.min(fv, 1 - fv) * chh;
            lvl -= Math.max(0, 1 - Math.min(du, dv) / 1.05) * 1.5;
            lvl += (hs(ci, row, 75) - 0.5) * 0.7 - 0.55;
          }
          lvl += (hs(x, y, 77) - 0.5) * 0.45;
          if (rimAt(x, y)) {
            if (x <= 338 && y < 246) lvl += 1.15;                // moon rim on the front/left of the neck
            lvl -= 0.35;
          } else if (rim2At(x, y)) lvl -= 0.2;
          cval = pick(HSR, lvl);
          if (rimAt(x, y) && x > 336 && y < 250 && hs(x, y, 79) < 0.55) cval = pick([MAU[2], MAU[3], AU[1], AU[2]], 0.5 + hs(x, y, 81) * 2.2);
        } else {
          // ---- head: height-field shading under the cold moon
          const gx = (Ht(x + 1, y) - Ht(x - 1, y)) * 0.5, gy = (Ht(x, y + 1) - Ht(x, y - 1)) * 0.5;
          const nl = Math.hypot(gx, gy, 1), nx = -gx / nl, ny = -gy / nl, nz = 1 / nl;
          const lam = Math.max(0, nx * Lx + ny * Ly + nz * Lz);
          lvl = 1.0 + 6.1 * lam - 2.0 * clamp(0.5 * (x - 314) / 28 + 0.5 * (y - 205) / 26, -1, 1);
          lvl -= grv[i] * 1.75;
          lvl += (plt[i] - 0.5) * 0.5;
          // snout ridge highlight + side crease
          if (x < 318) { const w = 2.8 + 2.4 * clamp((x - 290) / 26, 0, 1); }
          if (y > 208 && x < 306) lvl += 0.5 * Math.exp(-(((y - (212.5 - (x - 290) * 0.22)) / 2.6) ** 2));
          if (rimAt(x, y)) { if (y < 212 && x < 330) lvl += 1.55; lvl -= 0.45; } else if (rim2At(x, y)) lvl -= 0.2;
          if (lowM[i] && !upM[i] && y > 233) lvl -= 0.35;
          lvl += (hs(x, y, 97) - 0.5) * 0.45;
          cval = pick(HSR, lvl);
          if (rimAt(x, y) && x > 328 && hs(x, y, 147) < 0.5) cval = pick([MAU[2], MAU[3], AU[1], AU[2]], 0.5 + hs(x, y, 149) * 2.1);
        }
        // ember spill from the maw (dither) on jaw edges, fang roots and throat
        if (gd < 1.12) {
          const pr = (1.12 - gd) * 1.05;
          if (hs(x, y, 141) < pr) cval = pick([EMB[0], EMB[1], EMB[2], EMB[3], EMB[4]], 0.4 + (1.12 - gd) * 2.3 + (hs(x, y, 145) - 0.5) * 0.9);
        }
        put(x, y, cval);
      }

      // ---------- dark crimson forked tongue lolling out of the gape toward the lower-left
      {
        const T = [[313.0, 224.6, 1.35], [305.0, 226.8, 1.2], [297.5, 231.0, 1.05], [290.5, 234.6, 0.9], [286.0, 235.6, 0.75]];
        for (let s = 0; s < T.length - 1; s++) {
          const a = T[s], b = T[s + 1];
          for (let y = Math.floor(Math.min(a[1], b[1]) - 2); y <= Math.ceil(Math.max(a[1], b[1]) + 2); y++)
            for (let x = Math.floor(Math.min(a[0], b[0]) - 2); x <= Math.ceil(Math.max(a[0], b[0]) + 2); x++) {
              const q = seg(x, y, a[0], a[1], b[0], b[1]), r = a[2] + (b[2] - a[2]) * q.t;
              if (q.d > r) continue;
              put(x, y, y < 227 && s === 0 ? EMB[3] : (q.d < r * 0.45 && y < 230 ? EMB[2] : EMB[1]));
            }
        }
        // forked tips
        for (const tip of [[279.5, 232.6], [281.4, 239.0]]) {
          for (let t = 0; t <= 1.001; t += 0.04) {
            const x = 286.0 + (tip[0] - 286.0) * t, y = 235.6 + (tip[1] - 235.6) * t + (tip[1] > 236 ? 0.8 * Math.sin(t * 3.1) : -0.6 * Math.sin(t * 3.1)), r = 0.78 * (1 - t) + 0.32;
            for (let yy = Math.floor(y - 1.5); yy <= Math.ceil(y + 1.5); yy++) for (let xx = Math.floor(x - 1.5); xx <= Math.ceil(x + 1.5); xx++) if (Math.hypot(xx - x, yy - y) <= r) put(xx, yy, yy < y ? EMB[2] : EMB[1]);
          }
        }
      }

      // ---------- fangs: two long curved upper fangs + a short lower fang (pale stone shade with a bone-bright edge)
      const fang = (tx, yb, yt, w0, curve) => {
        const n = 40; let px = tx, py = yb;
        for (let s = 0; s <= n; s++) {
          const t = s / n, y = yb + (yt - yb) * t, cx = tx + curve * Math.sin(t * 2.4) * 2.2 + curve * 0.9 * t, w = w0 * Math.pow(1 - t, 0.82) + 0.2;
          for (let x = Math.floor(cx - w); x <= Math.ceil(cx + w); x++) {
            const dxr = x - cx; if (Math.abs(dxr) > w) continue;
            const yy = Math.round(y), ii = (yy < Y0 || yy > Y1 || x < X0 || x > X1) ? -1 : ix(x, yy);
            if (ii >= 0 && (upM[ii] || neckM[ii])) continue;
            put(x, yy, dxr < -w * 0.08 ? BONE : dxr < w * 0.5 ? HSR[8] : HSR[5]);
          }
        }
        void px; void py;
      };
      fang(300.2, 216.4, 233.6, 2.0, -1.0);     // big front upper fang curving down-back
      fang(308.0, 218.8, 228.2, 1.3, -0.5);     // second upper fang
      fang(302.6, 228.6, 221.6, 1.25, 0.5);     // lower fang pointing up

      // ---------- the burning ember slit-eye under the brow shield (single, in profile)
      {
        const ex = 307.4, ey = 204.8, ang = -0.16;
        const ALM = (x, y, hl, hh) => {
          const c = Math.cos(ang), sn = Math.sin(ang), dx = x - ex, dy = y - ey, u = (dx * c + dy * sn) / hl, v = (-dx * sn + dy * c) / hh;
          return Math.abs(u) < 1 ? { u, v, w: Math.pow(1 - u * u, 0.55) } : null;
        };
        for (let y = 199; y <= 212; y++) for (let x = 299; x <= 317; x++) {
          const a2 = ALM(x, y, 7.4, 3.4);
          if (a2 && Math.abs(a2.v) < a2.w * 1.24) put(x, y, C.ST[0]);                 // dark socket under the brow
        }
        for (let y = 199; y <= 212; y++) for (let x = 299; x <= 316; x++) {
          const a2 = ALM(x, y, 5.3, 2.0); if (!a2 || Math.abs(a2.v) > a2.w) continue;
          const av = Math.abs(a2.v) / a2.w, au = Math.abs(a2.u);
          if (au < 0.075 + 0.045 * (1 - av)) { put(x, y, C.VOID); continue; }          // vertical slit pupil
          let c = EMB[4];
          if (av < 0.5 && Math.abs(a2.u) < 0.55) c = EMB[5];
          else if (av > 0.76 || au > 0.84) c = EMB[2];
          else if (av > 0.5 || au > 0.62) c = EMB[3];
          if (Math.abs(a2.u + 0.34) < 0.12 && Math.abs(a2.v + 0.36) < 0.22) c = BONE;  // 1-px glint
          put(x, y, c);
        }
      }

      // ---------- sparse corona beyond the silhouette (violet around the back/neck, ember below the jaw)
      const COR = [MAU[1], MAU[2], MAU[3], AU[1], AU[2], AU[3]];
      for (let y = 176; y <= 266; y++) for (let x = 264; x <= 380; x++) {
        if (insideAny(x, y)) continue;
        let dm = 0; for (let r = 1; r <= 5; r++) {
          let hit = false;
          for (let j = -r; j <= r && !hit; j++) for (let q = -r; q <= r; q++) { if (Math.abs(j) + Math.abs(q) !== r) continue; if (insideAny(x + q, y + j)) { hit = true; break; } }
          if (hit) { dm = r; break; }
        }
        if (!dm) continue;
        const warm = y > 224 && x < 326 && hs(x, y, 171) < 0.6;
        const p = warm ? [0.5, 0.3, 0.14, 0.05, 0.0][dm - 1] : [0.55, 0.36, 0.2, 0.1, 0.04][dm - 1];
        if (hs(x, y, 151) >= p) continue;
        const fall = 1 - (dm - 1) / 5;
        put(x, y, warm ? pick([EMB[0], EMB[1], EMB[2]], 0.2 + fall * 1.5 + (hs(x, y, 153) - 0.5)) : pick(COR, 0.3 + fall * 2.3 + (hs(x, y, 153) - 0.5) * 1.2));
      }
    }

    // PARKED ALTERNATIVE (v39, SAVED at user request - "great/funny/cool, very stylised"): the 8-degree tilted Gate Viper
    // with the wide V-maw, sabre fangs and forked tongue. Preserved from commit 3181cea for reference; not called by build().
    function paintHeadV39() {
      const HSR = [C.ST[0], C.ST[1], C.ST[2], C.ST[3], C.AU[0], C.ST[4], C.AU[1], C.ST[5], C.ST[6], C.ST[7], C.ST[8], C.SR[1], C.SR[3], C.SR[5], C.SR[7]];
      // 0 black .. 9-10 steel blue .. 11-14 pale moonlit
      const EMB = C.EMB, AU = C.AU, MAU = C.MAU, BONE = C.BONE, ST = C.ST, SR = C.SR;
      const X0 = 268, X1 = 372, Y0 = 176, Y1 = 270, W = X1 - X0 + 1, NH = Y1 - Y0 + 1, W2 = W * NH;
      const ix = (x, y) => (y - Y0) * W + (x - X0);
      const cx = 320, cph = Math.cos(0.14), sph = Math.sin(0.14);
      const RX = (qx, qy) => cx + (qx - cx) * cph - (qy - 226) * sph;       // design -> screen
      const RY = (qx, qy) => 226 + (qx - cx) * sph + (qy - 226) * cph;
      const QX = (x, y) => cx + (x - cx) * cph + (y - 226) * sph;          // screen -> design
      const QY = (x, y) => 226 - (x - cx) * sph + (y - 226) * cph;
      const seg = (x, y, ax, ay, bx, by) => { const vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy || 1, t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / L2)); return { d: Math.hypot(x - ax - vx * t, y - ay - vy * t), t }; };
      const inEll = (x, y, ex, ey, rx, ry) => ((x - ex) / rx) ** 2 + ((y - ey) / ry) ** 2 <= 1;
      const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

      // ---------------- anatomy curves in design space (xr = |qx - 320|)
      const JX = 34.3;                                                  // gape corner
      const yLipU = xr => 236.0 - 0.70 * xr + 0.0044 * xr * xr;         // upper lip (bottom edge of the upper jaw)
      const yLipL = xr => 250.2 - 0.12 * xr - 0.0245 * xr * xr;         // lower lip (top edge of the mandible)
      const jawT = xr => 6.2 + 0.13 * xr;                               // mandible thickness
      const YT = [[0, 182.5], [5, 183.2], [10, 185.2], [16, 188.8], [22, 193.4], [28, 198.6], [33, 203.6], [37, 206.8], [40.5, 209.8]];
      const yTop = xr => { let k = 0; while (k < YT.length - 2 && xr > YT[k + 1][0]) k++; const a = YT[k], b = YT[k + 1], q = clamp((xr - a[0]) / (b[0] - a[0]), 0, 1); return a[1] + (b[1] - a[1]) * q; };
      const BROWp = [[311.5, 199.9, 1.8], [304.5, 195.8, 3.2], [296.0, 194.2, 3.9], [288.8, 195.7, 3.2], [284.0, 198.6, 1.7]];
      const browD = (x, y) => {
        const sx = x <= cx ? x : 640 - x;
        let best = 1e9, bt = 0;
        for (let i = 0; i < BROWp.length - 1; i++) {
          const a = BROWp[i], b = BROWp[i + 1], q = seg(sx, y, a[0], a[1], b[0], b[1]), r = a[2] + (b[2] - a[2]) * q.t, m = q.d - r;
          if (m < best) { best = m; bt = (i + q.t) / (BROWp.length - 1); }
        }
        return { m: best, t: bt };
      };
      const neckC = y => 1.5 * Math.sin(Math.max(0, y - 226) / 32 * 2.0);
      const neckHW = y => { if (y < 208 || y > 257) return 0; if (y <= 246) return y < 217 ? 23.5 * (y - 208) / 9 : 23.5; return Math.max(0, 23.5 - 16.5 * Math.pow((y - 246) / 11, 1.35)); };
      const inUpper = (x, y) => {
        const xr = Math.abs(x - cx);
        if (xr > 40.5 || y < yTop(xr)) return false;
        return xr <= JX ? y <= yLipU(xr) : inEll(x, y, cx, 210.5, 40.5, 14);
      };
      const inKnob = (x, y) => inEll(x, y, cx - 30.8, 224.3, 5.4, 7.2) || inEll(x, y, cx + 30.8, 224.3, 5.4, 7.2);
      const inJaw = (x, y) => { const xr = Math.abs(x - cx); if (xr > 34.6) return false; const a = yLipL(xr); return y >= a && y <= a + jawT(xr); };

      const upM = new Uint8Array(W2), jawM = new Uint8Array(W2), cavM = new Uint8Array(W2), nkM = new Uint8Array(W2), Ha = new Float32Array(W2);
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
        const i = ix(x, y), qx = QX(x, y), qy = QY(x, y), xr = Math.abs(qx - cx);
        const up = inUpper(qx, qy) || browD(qx, qy).m <= 0;
        const jaw = inJaw(qx, qy) || inKnob(qx, qy);
        if (up) upM[i] = 1; else if (jaw) jawM[i] = 1;
        else if (xr <= JX && !inKnob(qx, qy) && qy > yLipU(xr) && qy < yLipL(xr)) cavM[i] = 1;
        else if (Math.abs(qx - cx - neckC(qy)) <= neckHW(qy)) nkM[i] = 1;
      }
      const at = (x, y) => (x < X0 || x > X1 || y < Y0 || y > Y1) ? -1 : ix(x, y);
      const sol = (x, y) => { const i = at(x, y); return i >= 0 && !!(upM[i] || jawM[i] || nkM[i]); };
      const isPainted = (x, y) => { const i = at(x, y); if (i < 0) return false; return headMask[(y - cv.Y0) * cv.W + (x - cv.X0)] === 1; };

      // ---------------- height field of the upper head (dorsal dome, cheek swellings, broad snout prow, brows, nostrils)
      const nSlit = (x, y) => { const xr = Math.abs(x - cx); return seg(xr, y, 5.6, 222.6, 9.4, 225.4); };
      const HP = (x, y) => {
        const xr = Math.abs(x - cx);
        let h = 15.0 * Math.sqrt(Math.max(0, 1 - (xr / 42.5) ** 2 - ((y - 207) / 30) ** 2));
        h += 7.0 * Math.exp(-(((xr - 29.5) / 8.5) ** 2 + ((y - 214) / 8.5) ** 2));
        const py = clamp((y - 194) / 37, 0, 1), wp = 7.8 + 6.2 * py;
        if (y < 238) h += (2.0 + 11.5 * Math.pow(py, 1.2)) * Math.exp(-((xr / wp) ** 2));
        h += 4.0 * Math.exp(-(((xr / 10) ** 2) + (((y - 231) / 4.6) ** 2)));
        const sxm = x <= cx ? x : 640 - x;
        let bd0 = 1e9;
        for (let i = 0; i < BROWp.length - 1; i++) { const a = BROWp[i], b = BROWp[i + 1], q = seg(sxm, y, a[0], a[1], b[0], b[1]), r = a[2] + (b[2] - a[2]) * q.t, m = Math.max(0, q.d - r * 0.5); if (m < bd0) bd0 = m; }
        h += 7.5 * Math.exp(-((bd0 / 3.3) ** 2));
        const e1 = Math.hypot((xr - 20.6) / 10.2, (y - 205.8) / 4.9);
        h -= 4.8 * Math.exp(-(e1 * e1));
        const nd = nSlit(x, y).d;
        h += 1.4 * Math.exp(-((nd / 2.0) ** 2)) - 2.2 * Math.exp(-((nd / 0.8) ** 2));
        const lyu = yLipU(Math.min(xr, JX));
        if (xr <= JX + 1) h += 3.0 * Math.exp(-(((y - (lyu - 1.7)) / 1.7) ** 2));   // rounded upper lip roll
        return Math.max(0, h);
      };
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) { const i = ix(x, y); if (upM[i]) Ha[i] = HP(QX(x, y), QY(x, y)); }
      const Hn = (x, y) => { const i = at(x, y); return i >= 0 ? Ha[i] : 0; };

      // light directions: cold moon key from upper-left, specular half-vector
      const Lx = -0.52, Ly = -0.55, Lz = 0.654, Hx = -0.287, Hy = -0.303, Hz = 0.912;

      // organic plate mosaic (staggered jittered cells; edge = distance to the cell border, c1 = cell centre, id = tone)
      const vor = (x, y, cw, ch, jit, seed) => {
        const gy = Math.floor(y / ch), gx = Math.floor(x / cw);
        let d1 = 1e9, d2 = 1e9, id = 0, c1x = 0, c1y = 0;
        for (let j = -1; j <= 1; j++) for (let q = -1; q <= 1; q++) {
          const cxi = gx + q, cyi = gy + j, ox = (cyi & 1) ? 0.5 * cw : 0;
          const px = (cxi + 0.5 + (hs(cxi, cyi, seed) - 0.5) * jit) * cw + ox;
          const py = (cyi + 0.5 + (hs(cxi, cyi, seed + 3) - 0.5) * jit) * ch;
          const d = Math.hypot(x - px, y - py);
          if (d < d1) { d2 = d1; d1 = d; id = hs(cxi, cyi, seed + 5); c1x = px; c1y = py; }
          else if (d < d2) d2 = d;
        }
        return { edge: d2 - d1, d1, id, c1x, c1y };
      };

      // ================================================================ 1. body pass: neck, jaw, maw, upper head
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
        const i = ix(x, y), qx = QX(x, y), qy = QY(x, y), xr = Math.abs(qx - cx), sd = qx <= cx ? -1 : 1;

        // ---------------- neck / throat rising out of the portal
        if (nkM[i]) {
          const nc = qx - cx - neckC(qy), hw = neckHW(qy) || 1, ux = nc / hw;
          const nx = ux * 0.95, ny = 0.10, nz = Math.sqrt(Math.max(0.05, 1 - nx * nx - ny * ny));
          const lam = Math.max(0, nx * Lx + ny * Ly + nz * Lz);
          let lv = 0.8 + 5.0 * lam - 0.12 * Math.max(0, qy - 238) + 0.8 * clamp((cx - qx) / 24, -1, 1);
          const bv = (qy + 2.2 * Math.cos(Math.min(1.5, Math.abs(nc) / 9))) / 3.4, band = Math.floor(bv), f = bv - band;
          const seam = f < 0.30;
          lv += seam ? -2.0 : (f < 0.56 ? 0.7 : 0.0);
          lv += (hs(Math.floor(Math.abs(nc) / 4.5), band, 311) - 0.5) * 0.6;
          const ed = Math.abs(nc) > hw - 1.6;
          let c;
          if (ed && x > cx) c = hs(x, y, 313) < 0.52 ? pick([MAU[8], AU[2], AU[3], AU[4]], 0.4 + Math.max(0, lam) * 1.8 + hs(x, y, 315) * 1.4) : pick(HSR, lv + 1.0);
          else { lv += (ed && qx < cx ? 1.6 : 0) + (hs(x, y, 317) - 0.5) * 0.45; c = pick(HSR, lv); }
          // dim ember bounce on the throat scutes under the open maw
          const gw = Math.max(0, 1 - Math.max(0, qy - 239) / 17) * (0.4 + 0.6 * Math.exp(-(((qx - cx) / 12) ** 2))) * (seam ? 0.5 : 1.0);
          if (gw > 0.16 && hs(x, y, 319) < Math.min(0.82, gw * 0.8)) c = pick([EMB[0], EMB[1], EMB[2], EMB[3]], 0.25 + gw * 2.9 + (hs(x, y, 321) - 0.5) * 0.9);
          if (qy > 250) c = pick([C.VOID, ST[0], AU[0], ST[1], AU[1]], hs(x, y, 323) * 1.6 + Math.max(0, qy - 250) * 0.14);
          put(x, y, c); continue;
        }

        // ---------------- mandible + jaw-hinge knobs
        if (jawM[i]) {
          const lam = clamp(0.55 - 0.40 * (qx - cx) / 40 - 0.25 * (qy - 222) / 18, 0, 1.1);
          if (!inJaw(qx, qy)) {
            // jaw-hinge knob: rounded plate mass, cold on the left, warm toward the gape
            const kx = (qx - (cx + sd * 30.8)) / 5.4, ky = (qy - 224.3) / 7.2, rr = Math.hypot(kx, ky);
            let lv = 1.4 + 7.6 * lam * (1 - 0.38 * rr * rr) + 0.5 * (1 - rr);
            const cell = vor(qx, qy, 4.9, 4.3, 0.6, 327);
            lv -= Math.max(0, 1 - cell.edge / 1.05) * 1.8 + rr * 0.7;
            lv += (cell.id - 0.5) * 0.6 + clamp(-((qx - cell.c1x) + (qy - cell.c1y)) * 0.4, -1, 1) * 0.7 + (hs(x, y, 329) - 0.5) * 0.35;
            let c = pick(HSR, lv);
            const dIn = Math.abs(xr - 25.0);
            const gw = Math.max(0, 1 - dIn / 3.0) * 0.8;
            if (gw > 0.14 && hs(x, y, 331) < gw) c = pick([EMB[0], EMB[1], EMB[2], EMB[3]], 0.2 + gw * 2.8 + (hs(x, y, 333) - 0.5) * 0.8);
            if (!sol(x, Math.round(y - 1)) && qx < cx && hs(x, y, 335) < 0.42) c = pick([SR[2], SR[3], SR[4], SR[5]], 0.9 + hs(x, y, 349) * 2.0);
            if (!sol(Math.round(x + 1), y) && qx > cx && hs(x, y, 351) < 0.5) c = pick([MAU[8], AU[2], AU[3], AU[4]], 0.5 + hs(x, y, 353) * 2.0);
            put(x, y, c); continue;
          }
          const xrc = Math.min(xr, 34.3), a = yLipL(xrc), t = jawT(xrc), v = (qy - a) / t;
          const bq = (qx + sd * 0.25 * (qy - a)) / 3.1, bar = Math.floor(bq), fb = bq - bar;
          const seam = fb > 0.66 || fb < 0.12;
          let c;
          if (v < 0.16) {
            // wet inner lip / gum catching the ember light from the gape
            const gl = 1 - 0.6 * Math.pow(xr / 34, 1.4);
            c = pick([EMB[0], EMB[1], EMB[2], EMB[3], EMB[4], EMB[5]], gl * 3.0 - (v / 0.16) * 0.9 + (hs(x, y, 337) - 0.5) * 0.8 - (seam && hs(x, y, 338) < 0.6 ? 0.8 : 0));
          } else {
            const uu = (qy - a) / t;
            let lv = 1.8 + 7.2 * (0.66 - 0.42 * (qx - cx) / 40) * (0.46 + 0.54 * Math.sin(clamp(uu, 0, 1) * 3.1416));
            lv += (qx < cx ? 0.8 : 0.1) + (hs(bar, 3, 335) - 0.5) * 0.9;
            if (seam) lv -= 1.25;
            if (uu > 0.88) lv -= 0.9;
            lv += 1.5 * Math.exp(-(((xr / 5.0) ** 2))) * Math.exp(-(((uu - 0.58) / 0.34) ** 2));   // chin boss
            lv += (hs(x, y, 341) - 0.5) * 0.4;
            c = pick(HSR, lv);
            const gw = Math.max(0, 1 - (v - 0.16) / 0.14) * (0.8 - 0.5 * (xr / 34));
            if (gw > 0.12 && hs(x, y, 343) < Math.min(0.8, gw * 0.85)) c = pick([EMB[0], EMB[1], EMB[2], EMB[3]], 0.2 + gw * 2.8 - 0.6 * (v - 0.16) / 0.14 + (hs(x, y, 345) - 0.5) * 0.8);
            if (!sol(x + sd, y) || !sol(x, y + 1)) {
              if (sd < 0 && hs(x, y, 347) < 0.62) c = pick([SR[2], SR[3], SR[4], SR[5]], 1.0 + hs(x, y, 349) * 2.2);
              else if (sd > 0 && hs(x, y, 351) < 0.5) c = pick([MAU[8], AU[2], AU[3], AU[4]], 0.5 + hs(x, y, 353) * 2.0);
            }
          }
          put(x, y, c); continue;
        }

        // ---------------- the furnace-lit maw
        if (cavM[i]) {
          const dp = qy - yLipU(xr);
          const rt = Math.hypot((qx - cx) / 9.2, (qy - 245.2) / 6.4);
          let e = 6.9 - rt * 5.2;
          e += 0.8 * Math.exp(-dp / 2.0);                                  // wet palate edge catching the glow
          const ridge = 0.5 + 0.5 * Math.sin(dp * 2.6 + 0.4 + 0.06 * xr);
          e += 1.0 * (ridge - 0.5) * Math.exp(-dp / 5.0);                  // palate folds
          e += (hs(x, y, 355) - 0.5) * 0.75;
          let c;
          if (e > 6.3 && hs(x, y, 357) < 0.6) c = BONE;                    // white-hot heart
          else c = pick([C.VOID, EMB[0], EMB[1], EMB[2], EMB[3], EMB[4], EMB[5]], e);
          put(x, y, c); continue;
        }

        // ---------------- upper head: brows + sculpted face
        if (upM[i]) {
          const gx = (Hn(Math.round(x + 1), y) - Hn(Math.round(x - 1), y)) * 0.5, gy = (Hn(x, Math.round(y + 1)) - Hn(x, Math.round(y - 1))) * 0.5;
          const nl = Math.hypot(gx, gy, 1), nx = -gx / nl, ny = -gy / nl, nz = 1 / nl;
          const lam = Math.max(0, nx * Lx + ny * Ly + nz * Lz);
          const spec = Math.pow(Math.max(0, nx * Hx + ny * Hy + nz * Hz), 9);
          const side = clamp((cx - qx) / 33, -1, 1);
          const bd = browD(qx, qy), isBrow = bd.m <= 0;
          let lv = 0.6 + 6.8 * lam + 4.6 * spec + 0.9 * side + 1.0 * clamp((qx - 322) / 26, 0, 1);   // faint violet aura fill on the far cheek
          let c;
          if (isBrow) {
            // supraocular brow shield: heavy angular plate, cold-lit crest + glossy sheen, black undercut
            const k = clamp(-bd.m / 3.6, 0, 1);
            lv += 0.2 * k - 0.7;
            const q = bd.t * 11, fq = q - Math.floor(q);
            if (fq < 0.22) lv -= 1.0;
            lv += (hs(Math.floor(q), sd + 4, 371) - 0.5) * 0.6;
            const ridgeTop = browD(qx, qy - 1).m > 0, ridgeBot = browD(qx, qy + 1).m > 0, outEdge = !sol(Math.round(x + sd), y);
            if (ridgeTop && qx < 332) lv += 1.2;
            if (ridgeBot) lv -= 2.8;
            lv += (hs(x, y, 373) - 0.5) * 0.3;
            c = pick(HSR, lv);
            if (ridgeTop && qx < 331 && lam > 0.56) c = pick([SR[3], SR[4], SR[5], SR[6], SR[7]], 0.8 + (lam - 0.56) * 7 + hs(x, y, 375) * 1.6);
            if (qx > 332 && (ridgeTop || outEdge) && hs(x, y, 377) < 0.6) c = pick([MAU[8], AU[2], AU[3], AU[4], AU[5]], 0.5 + (1.05 - lam) * 2.2 + hs(x, y, 379) * 1.6);
            // tight ember kiss from the eye below on the inner underside of the shield
            const s = Math.hypot((qx - (cx + sd * 20.6)) / 10.0, (qy - 205.8) / 5.6);
            const sp = Math.max(0, 1 - Math.max(0, s - 0.98) / 0.5);
            if (sp > 0.12 && bd.m > -1.5 && hs(x, y, 381) < Math.min(0.5, sp * 0.5)) c = pick([EMB[0], EMB[1], EMB[2]], 0.2 + sp * 2.2 + (hs(x, y, 383) - 0.5) * 0.7);
            put(x, y, c); continue;
          }
          // scale mosaic: small granular scales on the snout prow, big rounded plates on crown, cheeks and jaw sides
          const gran = qy > 201 && xr < 17 + 0.22 * Math.max(0, qy - 211);
          const cwS = gran ? 3.4 : 7.0, chS = gran ? 2.7 : 5.6;
          const cell = vor(qx, qy, cwS, chS, 0.6, gran ? 331 : 337);
          const groove = Math.max(0, 1 - cell.edge / (gran ? 1.0 : 1.35));
          lv -= groove * (gran ? 1.4 : 2.0);
          const facet = clamp(-((qx - cell.c1x) * 0.62 + (qy - cell.c1y) * 0.62) / (cwS * 0.5), -1.3, 1.3);
          lv += facet * (gran ? 0.62 : 0.95) + (cell.id - 0.5) * 0.45;
          // soft keel down the centre of the snout
          if (qy > 197 && qy < 232) lv += 0.55 * Math.exp(-(((xr / 5.2) ** 2))) * clamp((qy - 197) / 6, 0, 1) * clamp((232 - qy) / 6, 0, 1);
          // scowl shadow under the brow shields
          lv -= 1.15 * Math.exp(-(((xr - 21.5) / 9.5) ** 2)) * Math.exp(-(((qy - 200.2) / 2.5) ** 2));
          // labial bars along the upper lip roll
          const ylu = yLipU(Math.min(xr, JX));
          if (qy > ylu - 3.8 && xr <= JX + 1) {
            const bq = (qx + (qy - 230) * 0.28 * sd) / 3.0, fb = bq - Math.floor(bq);
            if (fb > 0.68 || fb < 0.12) lv -= 1.15; else lv += (hs(Math.floor(bq), Math.floor(qy / 3), 377) - 0.5) * 0.8;
          }
          lv += (hs(x, y, 97) - 0.5) * 0.32;
          // silhouette rims: cold moon on the top/left crown, violet aura on the right
          const topEd = !sol(x, y - 1), leftEd = !sol(x - 1, y), rightEd = !sol(x + 1, y);
          if (topEd && lam > 0.4) lv += 2.0; else if (leftEd && lam > 0.45) lv += 1.2;
          c = pick(HSR, lv);
          // wet obsidian glints: a broken specular streak on the left flank of the snout ridge and on the lip roll crest
          if (spec > 0.4 && lam > 0.72) {
            const sline = seg(qx, qy, cx - 4.5, 207, cx - 7.5, 223).d, dl = Math.abs(qy - (ylu - 1.5));
            if (dl < 1.0 && qx < cx - 3 && qx > cx - 20 && hs(Math.floor(qx / 3), 1, 421) < 0.55) c = BONE;
            else if (sline < 0.8 && qy > 207 && qy < 223 && hs(Math.floor(qy / 2), 2, 423) < 0.5) c = SR[5];
          }
          const nd = nSlit(qx, qy).d;
          if (nd < 0.8) c = pick([C.VOID, ST[0], AU[1]], hs(x, y, 385) * 1.1);
          else if (topEd && lam > 0.62 && qx < 336) c = pick([SR[4], SR[5], SR[6], SR[7]], 1.1 + hs(x, y, 361) * 2.1);
          if ((rightEd || (topEd && qx > 334)) && lam < 0.58 && hs(x, y, 363) < 0.6) c = pick([MAU[8], AU[2], AU[3], AU[4], AU[5]], 0.4 + (0.58 - lam) * 3.0 + hs(x, y, 365) * 1.5);
          // thin dark-ember edge along the inner lip (firelight licking the underside of the lip roll)
          const dL = ylu - qy + Math.max(0, xr - JX) * 1.1;
          if (dL >= 0 && dL < 2.0) {
            const wp = (1 - dL / 2.0) * (0.42 + 0.4 * Math.exp(-((xr / 8.5) ** 2)));
            if (hs(x, y, 345) < Math.min(0.88, wp)) c = pick([EMB[0], EMB[1], EMB[2], EMB[3]], 0.2 + (2.0 - dL) * 0.55 + (xr < 7 ? 0.6 : 0.0) + (hs(x, y, 347) - 0.5) * 0.7);
          }
          // faint ember breath on the scales just below the eye (kept sparse so the black socket stays crisp)
          for (const ex0 of [cx - 20.6, cx + 20.6]) {
            const s = Math.hypot((qx - ex0) / 10.0, (qy - 205.8) / 5.6);
            if (s > 1.02 && s < 1.5 && hs(x, y, 341) < 0.34 - (s - 1.02) * 0.5) c = pick([EMB[0], EMB[1], EMB[2]], 0.3 + (1.5 - s) * 2.6 + (hs(x, y, 343) - 0.5) * 0.7);
          }
          put(x, y, c); continue;
        }
      }

      // ================================================================ 2. eyes: black orbital sockets + burning slit irises
      const EL = 9.2, EH = 3.3, SL = 0.43, ct = Math.cos(SL), sn = Math.sin(SL);
      for (const sd of [-1, 1]) {
        const exD = cx + sd * 20.6, eyD = 205.8, exR = RX(exD, eyD), eyR = RY(exD, eyD);
        const loc = (qx, qy) => { const dx = qx - exD, dy = qy - eyD; const uu = (sd * dx * ct - dy * sn) / EL, vv = (sd * dx * sn + dy * ct) / EH; const wu = Math.pow(Math.max(0, 1 - uu * uu), 0.66), wl = 0.85 * Math.pow(Math.max(0, 1 - uu * uu), 0.72); return { uu, vv, wu, wl }; };
        const socket = (qx, qy) => { const l = loc(qx, qy); const e = Math.pow(Math.max(0, 1 - (l.uu / 1.27) ** 2), 0.6); return Math.abs(l.uu) < 1.27 && l.vv > -1.5 * e && l.vv < 1.4 * e; };
        const eyeIn = (qx, qy) => { const l = loc(qx, qy); return Math.abs(l.uu) < 1 && l.vv > -l.wu && l.vv < l.wl; };
        for (let y = Math.floor(eyR) - 9; y <= Math.floor(eyR) + 9; y++) for (let x = Math.floor(exR) - 14; x <= Math.floor(exR) + 14; x++) {
          const ii = at(x, y); if (ii < 0 || !upM[ii]) continue;
          const qx = QX(x, y), qy = QY(x, y);
          if (!socket(qx, qy) || eyeIn(qx, qy)) continue;
          let c = pick([C.VOID, ST[0], AU[0]], hs(x, y, 401) * 1.6);
          if (!socket(qx, qy + 1) && hs(x, y, 403) < 0.62) c = pick([EMB[0], EMB[1], EMB[2]], 0.3 + hs(x, y, 405) * 1.5);   // wet lower orbital rim
          put(x, y, c);
        }
        for (let y = Math.floor(eyR) - 9; y <= Math.floor(eyR) + 9; y++) for (let x = Math.floor(exR) - 14; x <= Math.floor(exR) + 14; x++) {
          const ii = at(x, y); if (ii < 0 || !upM[ii]) continue;
          const qx = QX(x, y), qy = QY(x, y);
          if (!eyeIn(qx, qy)) continue;
          const l = loc(qx, qy), w = l.vv < 0 ? l.wu : l.wl, av = l.vv < 0 ? -l.vv / (l.wu || 1) : l.vv / (l.wl || 1), au = Math.abs(l.uu);
          // vertical slit pupil (world-vertical), slightly toward the snout
          const pdx = Math.abs(qx - (exD - sd * 0.5)), slw = 1.0 * (1 - 0.5 * av * av);
          if (pdx <= slw && Math.abs(l.vv) < w * 0.97) { put(x, y, C.VOID); continue; }
          let c = EMB[4];
          if (av > 0.68 || au > 0.82) c = EMB[2];
          else if (av > 0.45 || au > 0.58) c = EMB[3];
          if (av < 0.48 && au < 0.6 && pdx < slw + 1.8) c = EMB[5];
          if (av < 0.32 && au < 0.42 && pdx < slw + 0.8) c = BONE;
          if (l.vv < 0 && av > 0.84) c = EMB[1];                             // upper lid shadow
          if (Math.abs(qx - (exD - 2.6)) < 0.6 && Math.abs(qy - (eyD - 0.6)) < 0.85) c = BONE; // glint
          put(x, y, c);
        }
      }

      // ================================================================ 3. dark-crimson forked tongue
      {
        const T = [[320.3, 243.8, 1.55, 0], [320.6, 248.2, 1.75, 1], [322.0, 252.6, 1.7, 1], [324.8, 256.8, 1.55, 2], [328.4, 260.0, 1.35, 2], [330.8, 261.6, 1.15, 2]];
        for (let y = 240; y <= 270; y++) for (let x = 314; x <= 342; x++) {
          const qx = QX(x, y), qy = QY(x, y);
          let best = null, bd = 99;
          for (let s = 0; s < T.length - 1; s++) {
            const a = T[s], b = T[s + 1], q = seg(qx, qy, a[0], a[1], b[0], b[1]), r = a[2] + (b[2] - a[2]) * q.t;
            if (q.d <= r && q.d - r < bd) { bd = q.d - r; best = { a, b, q, r, s }; }
          }
          // fork tips
          let fork = 0, fd = 0;
          for (const tip of [[336.0, 263.4], [327.2, 265.2]]) {
            const bx = 330.8, by = 261.6;
            const tt = clamp(((qx - bx) * (tip[0] - bx) + (qy - by) * (tip[1] - by)) / (((tip[0] - bx) ** 2 + (tip[1] - by) ** 2) || 1), 0, 1);
            const px = bx + (tip[0] - bx) * tt, py = by + (tip[1] - by) * tt + (tip[0] > bx ? -0.5 : 0.5) * Math.sin(tt * 3.1), rr = 1.0 * (1 - tt) + 0.34, dd = Math.hypot(qx - px, qy - py);
            if (dd <= rr && dd - rr < fd) { fd = dd - rr; fork = (qx < px ? 1 : 2) + (qy > py ? 10 : 0) + (dd < rr * 0.4 ? 100 : 0); }
          }
          if (best) {
            const dxr = qx - (best.a[0] + (best.b[0] - best.a[0]) * best.q.t);
            let c = dxr < -best.r * 0.28 ? EMB[3] : dxr < best.r * 0.3 ? EMB[2] : EMB[1];
            if (qy < 248 && dxr < best.r * 0.4) c = EMB[4];
            put(x, y, c);
          } else if (fork) {
            put(x, y, (fork >= 100 || (fork % 10) === 0) ? EMB[3] : ((fork % 10) === 9 ? EMB[1] : EMB[2]));
          }
        }
      }

      // ================================================================ 4. fangs and teeth (pale bone, ember-lit roots)
      const drawFang = (p0, p1, p2, w0, pw, rootLen, dim) => {
        const fangCol = (q, t, dRoot) => {
          const hot = dRoot < rootLen;
          if (q < -0.55) return hot ? EMB[4] : BONE;
          if (q < -0.08) return hot ? EMB[3] : SR[7];
          if (q < 0.42) return hot ? EMB[3] : (dim ? SR[4] : SR[5]);
          if (q < 0.78) return hot ? EMB[2] : SR[3];
          return hot ? EMB[2] : SR[2];
        };
        const N = 100;
        for (let s = 0; s <= N; s++) {
          const t = s / N, it = 1 - t, bxp = it * it * p0[0] + 2 * it * t * p1[0] + t * t * p2[0], byp = it * it * p0[1] + 2 * it * t * p1[1] + t * t * p2[1];
          const w = w0 * Math.pow(1 - t, pw) + 0.18, rcx = RX(bxp, byp), rcy = RY(bxp, byp);
          for (let yy = Math.floor(rcy - w - 1.5); yy <= Math.ceil(rcy + w + 1.5); yy++) for (let xx = Math.floor(rcx - w - 1.5); xx <= Math.ceil(rcx + w + 1.5); xx++) {
            if (xx < X0 || xx > X1 || yy < Y0 || yy > Y1) continue;
            const dxr = xx - rcx, d = Math.hypot(dxr, yy - rcy);
            if (d > w) continue;
            const ii = ix(xx, yy), qx = QX(xx, yy), qy = QY(xx, yy);
            if (upM[ii] && !(qy > yLipU(Math.min(Math.abs(qx - cx), JX)) + 0.5)) continue;   // do not climb up the snout
            put(xx, yy, fangCol(dxr / (w || 1), t, qy - p0[1]));
          }
        }
      };
      // receding small teeth first, then the two great sabre fangs
      drawFang([292.4, 220.4], [292.2, 223.4], [293.6, 226.8], 0.95, 0.72, 1.8, true);
      drawFang([347.6, 220.4], [347.8, 223.4], [346.4, 226.8], 0.95, 0.72, 1.8, true);
      drawFang([297.2, 222.6], [296.6, 226.4], [298.4, 230.8], 1.15, 0.72, 2.0, true);
      drawFang([342.8, 222.6], [343.4, 226.4], [341.6, 230.8], 1.15, 0.72, 2.0, true);
      drawFang([302.4, 225.2], [301.4, 230.6], [304.0, 236.6], 1.5, 0.74, 2.6, true);
      drawFang([337.6, 225.2], [338.6, 230.6], [336.0, 236.6], 1.5, 0.74, 2.6, true);
      drawFang([310.4, 230.0], [304.2, 244.2], [314.2, 253.8], 2.5, 0.76, 3.3, false);
      drawFang([329.6, 230.0], [335.8, 244.2], [325.8, 253.8], 2.5, 0.76, 3.3, false);

      // ================================================================ 5. sparse corona beyond the silhouette
      const core = new Uint8Array(W2);
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) if (isPainted(x, y)) core[ix(x, y)] = 1;
      const inCore = (x, y) => { const i = at(x, y); return i >= 0 && core[i] === 1; };
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
        if (inCore(x, y)) continue;
        let dm = 0;
        for (let r = 1; r <= 4 && !dm; r++) {
          let hit = false;
          for (let j = -r; j <= r && !hit; j++) for (let q = -r; q <= r; q++) { if (Math.abs(j) + Math.abs(q) !== r) continue; if (inCore(x + q, y + j)) { hit = true; break; } }
          if (hit) dm = r;
        }
        if (!dm) continue;
        const warm = y > 240 + Math.max(0, Math.abs(x - cx) - 12) * 0.35;
        if (warm) {
          const p = [0.3, 0.12, 0.03, 0.0][dm - 1]; if (hs(x, y, 391) >= p) continue;
          put(x, y, pick([EMB[0], EMB[1], EMB[2], EMB[3]], 0.25 + (5 - dm) * 0.55 + (hs(x, y, 393) - 0.5) * 0.9));
        } else {
          const p = (x > 322 ? [0.36, 0.18, 0.06, 0.0] : [0.10, 0.035, 0.0, 0.0])[dm - 1]; if (hs(x, y, 395) >= p) continue;
          const ramp = x > 322 ? [MAU[8], AU[2], AU[3], AU[4], AU[5]] : [ST[7], SR[1], SR[2], SR[3], AU[3]];
          put(x, y, pick(ramp, 0.2 + (5 - dm) * 0.62 + (hs(x, y, 397) - 0.5) * 1.1));
        }
      }
    }

    // PARKED ALTERNATIVE (v101 painted cutout - superseded): the Gate Wyrm head as a flat painted sprite.  Removed from
    // the scene because a painted card floats over the keep like a sticker; the head is now real 3D splat geometry
    // built in castle.js (section 8b, "THE GATE WYRM HEAD").  Kept only as reference for the pixel design.
    // (v101): THE GATE WYRM OF THE BLACK KEEP - the concept-art 08 sleeping serpent's head alone, hanging over the portal.
    //   - broad shield-shaped viper skull (111 x 74 px) matching the concept's true outline: a wide, gently arched
    //     cobbled crown (NO heart notch), full width already in the upper third, widest at the brow line (~y 207),
    //     then cheeks sweeping steeply in to a narrow, blunt, rounded muzzle (inverted-triangle lower face);
    //   - scales that FLOW with the anatomy, etched like the concept: spiral rings of rounded cobbles around each
    //     brow lobe (wrapping the crown corners, temples and cheeks), a braided column of dark keeled leaf-plates
    //     down the crown valley and snout ridge, and a cluster of big rounded muzzle cobbles split by a philtrum;
    //   - steep slanted viper eyes (52-degree teardrop lenses, upper-outer tips, vertical slit pupils, pale upper
    //     glint) set deep inside slanted black hollows under the brow bulges, ember light spilling onto the hollow rims;
    //   - paired nostril slits, a narrow dark mouth slit with a small ember core, two ivory sabre fangs + outer
    //     fangs over a short plated chin;
    //   - deep-etched values: dark slate cobble faces, near-black crevices, pale moonlit crescents on the upper-left
    //     of the scales, the right side sunk into shadow with a thin violet aura rim.
    // 640x360 art px; paints inside x 265..375, y 183..271.
    function paintHeadV101() {
      const HSR = [C.ST[0], C.ST[1], C.ST[2], C.ST[3], C.ST[4], C.ST[5], C.ST[6], C.ST[7], C.ST[8], C.SR[1], C.SR[2], C.SR[3], C.SR[4], C.SR[5], C.SR[6], C.SR[7]];
      const EMB = C.EMB, AU = C.AU, MAU = C.MAU, BONE = C.BONE, ST = C.ST, SR = C.SR;
      const X0 = 264, X1 = 376, Y0 = 182, Y1 = 271, cx = 320;
      const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
      const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
      const seg = (x, y, ax, ay, bx, by) => { const vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy || 1, t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / L2)); return { d: Math.hypot(x - ax - vx * t, y - ay - vy * t), t }; };
      const tab = (T, v) => { if (v <= T[0][0]) return T[0][1]; const n = T.length; if (v >= T[n - 1][0]) return T[n - 1][1]; let k = 0; while (k < n - 2 && v > T[k + 1][0]) k++; const a = T[k], b = T[k + 1]; return a[1] + (b[1] - a[1]) * (v - a[0]) / (b[0] - a[0]); };

      // ---------------- head silhouette: broad arched crown, widest at the brow line (y ~207), steep taper to a
      // narrow blunt muzzle (concept 08: no top notch; the lower face is an inverted rounded triangle)
      const YT = [[0, 185.2], [8, 184.8], [16, 184.4], [24, 184.1], [32, 184.1], [38, 184.8], [43, 186.2], [47, 188.6], [50.2, 192.0], [52.6, 196.4], [54.2, 201.0], [55.0, 205.0], [55.4, 207.5]];
      const YB = [[0, 258.6], [3, 258.5], [6.5, 257.6], [10, 255.9], [13.5, 253.6], [17.5, 250.5], [21.5, 246.8], [25.5, 242.8], [29.8, 238.2], [34.5, 233.2], [39.8, 227.4], [45, 221.2], [49.8, 215.4], [53.0, 210.8], [55.4, 207.5]];
      const inHead = (x, y) => { const xr = Math.abs(x - cx); if (xr > 55.45) return false; return y >= tab(YT, xr) - 0.25 && y <= tab(YB, xr) + 0.25; };

      // narrow mouth slit (upper lip line yUL / lower lip line yLL by xr, corners at xr 13.6)
      const GX = 13.6;
      const HUL = [[0, 248.4], [2.5, 248.2], [5, 247.6], [7.5, 246.6], [10, 245.4], [12, 244.2], [13.6, 243.2]];
      const HLL = [[0, 253.0], [2.5, 252.8], [5, 252.0], [7.5, 250.7], [10, 249.0], [12, 247.0], [13.6, 243.6]];
      const yUL = xr => tab(HUL, Math.min(xr, GX));
      const yLL = xr => tab(HLL, Math.min(xr, GX));

      const EXR = 27.5, EYR = 217.6;                                // eye centre (mirrored)
      const LX = 30.6, LY = 199.0, LRX = 20.5, LRY = 15.8;          // brow-lobe centre + radii (mirrored xr)

      // ---------------- sculpted height field (mirrored xr space)
      const HP = (xr, y) => {
        let h = 13.0 * Math.sqrt(Math.max(0, 1 - (xr / 58) ** 2 - ((y - 222) / 48) ** 2));
        const dx = (xr - LX) / LRX, dy = (y - LY) / LRY, le = Math.hypot(dx, dy);
        if (le < 1) h += 11.0 * Math.pow(1 - le * le, 1.6);                                    // big brow bulge (smooth falloff)
        const ang = Math.atan2(dy, dx), af = sstep(0.10, 0.45, ang) * (1 - sstep(Math.PI - 0.6, Math.PI - 0.2, ang));
        if (af > 0) h += 1.9 * af * Math.exp(-(((le - 0.84) / 0.17) ** 2));                   // overhanging brow rim
        const ky = sstep(188, 196, y) * (1 - 0.35 * sstep(240, 250, y));
        h += ky * (2.9 * Math.exp(-((xr / 9.0) ** 2)) + 1.2 * Math.exp(-((xr / 2.2) ** 2)));   // median bridge + keel
        h += 2.4 * Math.exp(-(((xr / 10.5) ** 2) + (((y - 237) / 11) ** 2)));                  // muzzle barrel
        h += 2.2 * Math.exp(-(((xr - 36) / 8.5) ** 2 + ((y - 224) / 9) ** 2));                 // cheek mass
        h += 2.3 * Math.exp(-(((xr - 20.5) / 7.8) ** 2 + ((y - (209.9 - (xr - 20.5) * 0.25)) / 2.6) ** 2));  // heavy brow bar over the eye
        h -= 4.9 * Math.exp(-(((xr - EXR) / 6.6) ** 2 + ((y - EYR) / 3.8) ** 2));              // eye hollow
        h -= 1.4 * Math.exp(-((xr / 1.2) ** 2)) * sstep(226, 230, y) * (1 - sstep(245, 248, y)); // philtrum groove
        const nd = seg(xr, y, 3.2, 238.4, 6.2, 236.4).d;
        h += 0.8 * Math.exp(-((nd / 1.7) ** 2)) - 2.1 * Math.exp(-((nd / 0.85) ** 2));          // nostril mound + pit
        h -= 0.8 * Math.exp(-((xr / 4.8) ** 2)) * (1 - sstep(190, 199, y));                    // crown valley dip
        return Math.max(0, h);
      };
      const Lx = -0.60, Ly = -0.46, Lz = 0.654, Hx = -0.330, Hy = -0.253, Hz = 0.909;

      // ---------------- explicit cobble plates [cxr, cy, half-width, half-height, kind(0 = central keel column, 1 = muzzle cobbles)]
      const PL = [
        [24.4, 209.6, 6.2, 2.5, 2, 0.24], [14.8, 211.9, 4.5, 2.2, 2, 0.30],
        [5.8, 192.4, 5.5, 3.9, 0], [0.0, 199.6, 6.5, 4.3, 0], [5.9, 207.0, 6.0, 4.3, 0], [0.0, 214.4, 6.8, 4.4, 0], [6.0, 221.8, 6.0, 4.3, 0], [0.0, 228.2, 6.2, 3.8, 0],
        [4.0, 231.0, 4.0, 2.9, 1], [10.6, 230.8, 3.4, 2.8, 1],
        [4.0, 236.4, 4.1, 2.9, 1], [10.9, 236.2, 3.5, 2.8, 1],
        [3.8, 241.6, 4.0, 2.8, 1], [10.4, 241.4, 3.4, 2.7, 1],
        [3.5, 246.4, 3.6, 2.4, 1], [9.3, 246.2, 3.0, 2.3, 1]
      ];

      // ring-flow cobble fields: spiral rings around a centre; cells are irregular rounded cobbles in concentric rows
      const ringCell = (xr, y, ccx, ccy, dr, cw, seed, spiral) => {
        const dx = xr - ccx, dy = y - ccy, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx), rw = Math.floor(r / dr);
        let best = 1e9, second = 1e9, bx = 0, by = 0, bid = 0, bri = 0;
        for (let j = -1; j <= 1; j++) {
          const ri = rw + j; if (ri < 0) continue;
          const rc = (ri + 0.5) * dr, nA = Math.max(5, Math.round((2 * Math.PI * rc) / cw)), off = 0.5 * (ri & 1) + 0.13 + ri * spiral;
          const ac = (a / (2 * Math.PI) + 0.5) * nA - off, ci0 = Math.floor(ac);
          for (let k = -1; k <= 1; k++) {
            const ci = ci0 + k, cidI = ((ci % nA) + nA) % nA;
            const rr = rc + (hs(cidI, ri, seed) - 0.5) * 0.26 * dr;
            const aa = ((ci + 0.5 + off) / nA - 0.5) * 2 * Math.PI + (hs(cidI, ri, seed + 3) - 0.5) * 0.40 * (2 * Math.PI / nA);
            const px = ccx + rr * Math.cos(aa), py = ccy + rr * Math.sin(aa), d = Math.hypot(xr - px, y - py);
            if (d < best) { second = best; best = d; bid = hs(cidI, ri, seed + 6); bx = px; by = py; bri = ri; }
            else if (d < second) second = d;
          }
        }
        return { edge: second - best, id: bid, bx, by, row: bri };
      };
      const CRACKS = [
        [[299.0, 188.0], [296.8, 193.6], [299.2, 199.2], [296.6, 205.2]],
        [[341.6, 189.0], [343.8, 194.6], [341.8, 200.2]],
        [[309.6, 222.0], [311.2, 226.2], [309.4, 230.2]],
        [[330.4, 222.4], [332.2, 226.6], [330.6, 230.8]],
        [[322.6, 222.0], [323.6, 226.0], [322.2, 229.6]]
      ];
      const crackD = (x, y) => { let d = 9; for (const C0 of CRACKS) for (let i = 0; i < C0.length - 1; i++) d = Math.min(d, seg(x, y, C0[i][0], C0[i][1], C0[i + 1][0], C0[i + 1][1]).d); return d; };

      // ---------------- 1. pixels
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
        if (!inHead(x, y)) continue;
        const xr = Math.abs(x - cx), isL = x < cx;
        const topEdH = !inHead(x, y - 1), leftEdH = !inHead(x - 1, y), rightEdH = !inHead(x + 1, y), botEdH = !inHead(x, y + 1);
        if ((leftEdH || rightEdH) && y > 198 && y < 234 && hs(x, y, 881) < 0.05) continue;   // weathered chips on the cheeks

        // ============ plated lower jaw / chin
        if (xr <= GX && y >= yLL(xr) - 0.12) {
          const jd = y - yLL(xr), heatC = Math.exp(-((xr / 4.8) ** 2));
          if (jd < 0.95) {                                         // hot under-lip catching the furnace glow
            const e = 0.35 + 2.15 * heatC + (isL ? 0.35 : 0) + (hs(x, y, 1001) - 0.5) * 0.5;
            put(x, y, pick([EMB[0], EMB[1], EMB[2], EMB[3], SR[1]], e)); continue;
          }
          const yBotJ = tab(YB, xr), jt0 = yLL(xr) + 0.95, tw = Math.max(0.9, yBotJ - jt0), u = clamp((y - jt0) / tw, 0, 1);
          const lm = clamp(0.60 - 0.36 * (x - cx) / 20 - 0.16 * (u - 0.5), 0, 1.05);
          let lv = 1.1 + 5.9 * lm;
          if (jd < 2.7) {                                          // lower labial plates
            const sq = (xr + (y - yLL(xr)) * 0.12) / 2.7 + (isL ? 0 : 0.5), fq = sq - Math.floor(sq);
            lv += 0.25 + (hs(Math.floor(sq), 9, 1011) - 0.5) * 0.5;
            if (fq < 0.2 || fq > 0.86) lv -= 1.4;
            if (jd < 1.9) lv += 0.35; else if (jd > 2.3) lv -= 0.55;
          } else {                                                 // chin scutes
            const bq = (y - 0.012 * xr * xr) / 2.6, fb = bq - Math.floor(bq);
            lv += 0.2 + (hs(Math.floor(bq), 7, 1013) - 0.5) * 0.5;
            if (fb < 0.24) lv -= 1.2; else if (fb < 0.6) lv += 0.45;
            lv += 0.85 * Math.exp(-((xr / 2.6) ** 2)) * Math.exp(-(((u - 0.6) / 0.3) ** 2));
            if (u > 0.82) lv -= 1.0;
          }
          if (xr < 1.1) lv -= 0.8;
          if (hs(x, y, 1015) > 0.975) lv -= 1.2;
          let c = pick(HSR, lv);
          const eh = Math.exp(-((xr / 5.0) ** 2)) * clamp(1 - (jd - 0.95) / 2.0, 0, 1);
          if (eh > 0.08 && hs(x, y, 1017) < 0.14 + 0.6 * eh) c = pick([EMB[0], EMB[1], EMB[2], EMB[3]], 0.2 + eh * 2.1 + (hs(x, y, 1019) - 0.5) * 0.45);
          else if (jd < 3.0 && isL && hs(x, y, 1021) < 0.32 * lm) c = pick([SR[1], SR[2], SR[3]], 0.3 + hs(x, y, 1023) * 1.5);
          if (botEdH) { if (isL && hs(x, y, 1027) < 0.42) c = pick([ST[2], ST[3], ST[4]], 0.5 + hs(x, y, 1028) * 1.2); else if (!isL && hs(x, y, 1029) < 0.46) c = pick([MAU[8], AU[2], AU[3]], 0.3 + hs(x, y, 1030)); }
          else if (rightEdH && hs(x, y, 1031) < 0.42) c = pick([MAU[8], AU[2], AU[3]], 0.3 + hs(x, y, 1032));
          put(x, y, c); continue;
        }

        // ============ narrow dark mouth slit with a small ember core deep inside
        if (xr <= GX && y > yUL(xr) + 0.08 && y < yLL(xr) - 0.06) {
          const dT = y - yUL(xr), dB = yLL(xr) - y;
          const heat = Math.exp(-(((xr / 3.9) ** 2) + (((y - (yLL(xr) - 1.6)) / 1.5) ** 2)));
          let e = 0.12 + 2.55 * heat + (hs(x, y, 555) - 0.5) * 0.35;
          if (dT < 0.9) e -= 0.95;
          if (dB < 0.7) e += 0.3;
          let c = pick([C.VOID, EMB[0], EMB[1], EMB[2], EMB[3]], e);
          for (const tx of [2.0, 4.0, 10.6, 12.0]) if (Math.abs(xr - tx) < 0.5 && dT < 0.8) c = isL ? SR[4] : SR[3];
          put(x, y, c); continue;
        }

        // ============ upper head: sculpted form normal + cold moon key
        const gx = (HP(xr + 1, y) - HP(xr - 1, y)) * 0.5, gy = (HP(xr, y + 1) - HP(xr, y - 1)) * 0.5;
        const nl = Math.hypot(gx, gy, 1), nx = (isL ? 1 : -1) * gx / nl, ny = -gy / nl, nz = 1 / nl;
        const lam = Math.max(0, nx * Lx + ny * Ly + nz * Lz);
        const spec = Math.pow(Math.max(0, nx * Hx + ny * Hy + nz * Hz), 18);
        const side = clamp((cx - x) / 44, -1, 1);

        // explicit cobble plates (central keel column + muzzle cobble cluster)
        let pnd = 9, pidx = -1, pkind = 0, pcx = 0, pcy = 0, phw = 1, phh = 1;
        for (let i = 0; i < PL.length; i++) {
          const P = PL[i], hw = P[2], hh = P[3], kind = P[4];
          const bnd = kind === 2 ? Math.max(hw, hh) + 0.4 : 0;
          if (Math.abs(y - P[1]) > hh + bnd || Math.abs(xr - P[0]) > hw + bnd) continue;
          let u, v;
          if (kind === 2) { const ca = Math.cos(P[5]), sa = Math.sin(P[5]), dxr = xr - P[0], dyr = y - P[1]; u = Math.abs(dxr * ca - dyr * sa) / hw; v = Math.abs(dxr * sa + dyr * ca) / hh; }
          else { u = Math.abs(xr - P[0]) / hw; v = Math.abs(y - P[1]) / hh; }
          const nd = Math.pow(Math.pow(u, 2.3) + Math.pow(v, 2.3), 1 / 2.3);
          if (nd < pnd) { pnd = nd; pidx = i; pkind = kind; pcx = P[0]; pcy = P[1]; phw = hw; phh = hh; }
        }
        const usePlate = pnd <= 1.10;
        let edge = 0, cid = 0, cbx = 0, cby = 0, cring = 9, rb = 0;
        if (!usePlate) {
          const le = Math.hypot((xr - LX) / LRX, (y - LY) / LRY);
          if (le <= 0.97 || y <= LY + 5.5) {
            const ac = ringCell(xr, y, LX, LY, 7.6, 7.6, 711, 0.23); edge = ac.edge; cid = ac.id; cbx = ac.bx; cby = ac.by; cring = ac.row;
            rb = cring === 0 ? 1.0 : cring === 1 ? 0.72 : cring === 2 ? 0.4 : 0;
          } else {
            const fc = ringCell(xr, y, 0, 268, 7.4, 7.4, 751, 0.11); edge = fc.edge; cid = fc.id; cbx = fc.bx; cby = fc.by;
          }
        }

        // form lighting: dark deep-etched base, sculpted by lam/spec
        let lv = 0.75 + 5.9 * lam + 0.45 * side + 0.7 * spec + 0.65 * clamp((x - cx) / 44, 0, 1);
        let rimLit = 0, facing = 0, rimW = 0;
        if (usePlate) {
          const dpx = xr - pcx, dpy = y - pcy, dpl = Math.hypot(dpx, dpy) + 0.001;
          facing = (dpx * 0.52 - dpy * 0.55) / dpl;
          if (pnd > 0.90) lv -= 3.0 + 0.5 * hs(x, y, 721) + 1.6 * (pnd - 0.90);              // deep crevice around every plate
          else {
            const rim = 1 - clamp((pnd - 0.64) / 0.26, 0, 1);                                  // 1 at plate edge -> 0 inside
            rimW = rim; rimLit = facing;
            lv += (hs(pidx, 7, 723) - 0.5) * 0.7;                                              // per-plate tone
            lv += 0.8 * (1 - (pnd / 0.90) ** 2);                                               // domed face
            lv += rim * (facing > 0 ? (0.8 + 1.6 * facing) : (0.05 + 1.35 * facing));          // crescent bevel
            if (pkind === 0) {                                                                 // central keel column: dark leaf plates with a crisp crest
              const ux = Math.abs(xr - pcx) / (phw * 0.32), kf = Math.exp(-(ux * ux));
              const ks = (isL ? (xr > pcx) : (xr < pcx)) ? 1 : -1;
              lv += -0.25 + 0.8 * kf + 0.7 * ks * kf;
            } else if (pkind === 1) {                                                          // muzzle cobbles: rounded, slightly proud
              const uy = (y - pcy) / phh;
              lv += 0.9 + 0.6 * (1 - uy * uy) + (uy < -0.25 ? 0.45 : uy > 0.45 ? -0.6 : 0);
            } else {                                                                           // brow bars: heavy, rolled top, shadowed underside
              const ca = Math.cos(PL[pidx][5]), sa = Math.sin(PL[pidx][5]), dxr = xr - pcx, dyr = y - pcy;
              const vy = (dxr * sa + dyr * ca) / phh;
              lv += 0.75 + 0.75 * (1 - vy * vy) + (vy < -0.2 ? 0.6 : vy > 0.35 ? -0.75 : 0);
            }
          }
        } else {
          const dax = xr - cbx, day = y - cby, dal = Math.hypot(dax, day) + 0.001;
          facing = (dax * 0.52 - day * 0.55) / dal;
          if (edge < 0.55) lv -= 2.9 + 0.55 * hs(x, y, 725) + 1.2 * (0.55 - edge) / 0.55;     // near-black crevice between cobbles
          else {
            const rim = 1 - clamp((edge - 0.55) / 2.1, 0, 1);
            rimW = rim; rimLit = facing;
            lv += (cid - 0.5) * 0.65;                                                          // per-cobble tone
            lv += 0.8 * clamp((edge - 0.55) / 4.2, 0, 1);                                      // dome rise
            lv += rim * (facing > 0 ? (0.8 + 1.6 * facing) : (0.05 + 1.35 * facing));          // crescent bevel
            { const dpx = xr - cbx, dpy = y - cby; if ((dpx + 1.1) * (dpx + 1.1) + (dpy + 1.1) * (dpy + 1.1) < 1.9) lv += 0.7; }   // inner glint toward the light
            if (edge > 1.3) { const rq = edge * 1.15 + cid * 3.7; if (rq - Math.floor(rq) < 0.2) lv -= 0.45; }   // etched concentric ring inside each scale
            if (rb > 0) lv += rb * (0.7 * clamp((edge - 0.55) / 3.0, 0, 1) + 0.5 * rim * Math.max(0, facing));   // inner rosette lifts into the light
          }
        }

        // deep black slanted eye hollow tucked under the brow bulge (aligned with the steep eye axis)
        const exd = xr - EXR, eyd = y - EYR, eu = (exd * 0.616 - eyd * 0.788) / 6.2, ev = (exd * 0.788 + eyd * 0.616) / 2.9;
        const sock = Math.hypot(eu, ev);
        if (sock < 1) lv -= 4.3 * (1 - sock * sock);
        // philtrum split on the muzzle
        if (xr < 1.35 && y > 225 && y < 249) lv -= 1.4 * (1 - xr / 1.35);
        // nostril slits
        const nd = seg(xr, y, 3.2, 238.4, 6.2, 236.4).d;
        let nostril = false;
        if (nd < 1.0) nostril = true; else if (nd < 2.2 && y > 236.2) lv += 1.2 * (1 - (nd - 1.0) / 1.2);
        // hairline cracks, etched pits, bottom edge shade
        const cd = crackD(x, y);
        if (cd < 0.55) lv -= 2.7; else if (cd < 1.05 && isL) lv += 0.35;
        if (hs(x, y, 865) > 0.972) lv -= 1.35;
        if (hs(x, y, 866) > 0.955 && hs(x, y, 866) <= 0.972) lv += 0.35;
        const chip = hs(x, y, 885) > 0.9935; if (chip) lv += 1.4;
        if (botEdH && xr > GX) lv -= 0.6;
        if (topEdH && lam > 0.28) lv += 1.35; else if (leftEdH && lam > 0.28) lv += 0.95;

        let c = nostril ? pick([C.VOID, ST[0], AU[0]], hs(x, y, 867) * 1.3) : pick(HSR, lv);
        if (!nostril) {
          const fro = clamp((lam - 0.28) * 1.9, 0, 1);                                        // pale etched crescents, dimmer in shadow
          if (chip && sock > 0.9) c = pick([SR[2], SR[3], SR[4]], 0.3 + fro * 1.8 + hs(x, y, 886) * 0.8);
          if (rimW > 0.35 && rimLit > 0.08 && x < cx + 22 && sock > 0.92 && !(usePlate && (pkind === 0 || (pkind === 2 && !isL)))) {
            const lit = clamp(rimLit * 1.9, 0, 1);
            if (hs(x, y, 869) < 0.5 + 0.42 * fro + 0.2 * lit + 0.3 * rb) c = pick([SR[1], SR[2], SR[3], SR[4]], 0.15 + fro * 2.2 + lit * 1.0 + (hs(x, y, 871) - 0.5) * 1.0);
          }
          // moon rim on the lit silhouette (upper-left crown & left temple)
          if ((topEdH && lam > 0.30) || (leftEdH && lam > 0.26)) { const pr = x < cx + 6 ? 0.5 + 0.36 * fro : 0.34; if (hs(x, y, 873) < pr) c = pick([SR[2], SR[3], SR[4], SR[5]], (x < cx + 6 ? 0.45 + fro * 2.6 : 0.2) + hs(x, y, 875) * 1.3); }
          // violet aura rim along the right-hand silhouette
          if (rightEdH && hs(x, y, 877) < 0.56) c = pick([MAU[8], AU[2], AU[3], AU[4]], 0.4 + (1 - fro) * 0.9 + hs(x, y, 879) * 1.25);
        }
        put(x, y, c);
      }

      // ================================================================ 2. eyes: steep slanted teardrop viper lenses inside black hollows
      //      major axis runs from the upper-outer tip down to the lower-inner tip (52 deg), vertical slit pupil, pale upper glint
      for (const sd of [-1, 1]) {
        const CA = 0.616, SA = 0.788, EL = 5.3, EW = 1.95;
        const ey = EYR, xpr = EXR + 0.15;
        const loc = (x, y) => {
          const dxr = Math.abs(x - cx) - EXR, dy = y - ey;
          const u = (dxr * CA - dy * SA) / EL, v = (dxr * SA + dy * CA) / EW;
          const q = Math.sqrt(Math.max(0, 1 - u * u));
          return { u, v, q, vTop: -0.62 * Math.pow(q, 0.62), vBot: 0.92 * Math.pow(q, 0.68) };
        };
        const inLens = (x, y) => { const l = loc(x, y); return Math.abs(l.u) < 1 && l.v > l.vTop && l.v < l.vBot; };
        const inSock = (x, y) => { const l = loc(x, y); return Math.abs(l.u) < 1.2 && l.v > l.vTop - 1.3 && l.v < l.vBot + 1.15; };
        const exs = Math.round(cx + sd * EXR);
        for (let y = ey - 10; y <= ey + 10; y++) for (let x = exs - 11; x <= exs + 11; x++) {
          if (!inHead(x, y) || inLens(x, y) || !inSock(x, y)) continue;
          let c = pick([C.VOID, ST[0], ST[0], AU[0]], hs(x, y, 601) * 1.6);
          if (!inSock(x, y + 1) && hs(x, y, 603) < 0.42) c = pick([EMB[0], EMB[1], EMB[2]], 0.2 + hs(x, y, 605) * 1.2);
          if (!inSock(x, y - 1) && hs(x, y, 607) < 0.34) c = pick([EMB[0], EMB[1], EMB[2], EMB[3]], 0.15 + hs(x, y, 609) * 1.25);
          put(x, y, c);
        }
        for (let y = ey - 10; y <= ey + 10; y++) for (let x = exs - 11; x <= exs + 11; x++) {
          const xr = Math.abs(x - cx);
          if (!inHead(x, y) || !inLens(x, y)) continue;
          const l = loc(x, y), dTop = l.v - l.vTop, dBot = l.vBot - l.v, uu = Math.abs(l.u);
          const pupil = Math.abs(xr - xpr) <= 0.5;
          if (pupil && dTop > 0.34 && dBot > 0.26) { put(x, y, C.VOID); continue; }
          let heat = 2.6 + 0.35 * (dBot - dTop) + 0.55 * l.u + 0.3 * (1 - uu);
          if (dTop < 0.24) heat = 1.15; else if (dBot < 0.16) heat += 0.45;
          if (pupil) heat = 1.9 - 0.3 * dTop;
          let c = pick([EMB[0], EMB[1], EMB[2], EMB[3], EMB[4], EMB[5]], heat);
          if (Math.abs(xr - (EXR + 0.55)) < 0.55 && Math.abs(y - (ey - 2.0)) < 1.15) c = y < ey - 2.05 ? BONE : SR[7];   // pale glint on the upper-outer iris
          put(x, y, c);
        }
      }

      // ================================================================ 3. fangs: two pairs of ivory sabres, ember-lit roots
      const drawFang = (p0, p1, p2, w0, pw, kind) => {
        const col = (q, t, hot) => {
          if (kind === 'main') {
            if (q < -0.42) return hot > 0.45 ? EMB[4] : (t < 0.9 ? BONE : SR[6]);
            if (q < 0.05) return hot > 0.4 ? EMB[3] : (t < 0.86 ? SR[6] : SR[5]);
            if (q < 0.5) return hot > 0.4 ? EMB[2] : SR[5];
            if (q < 0.85) return hot > 0.35 ? EMB[2] : SR[3];
            return SR[2];
          }
          if (q < -0.46) return hot > 0.5 ? EMB[3] : SR[5];
          if (q < 0.05) return hot > 0.45 ? EMB[2] : SR[4];
          if (q < 0.6) return SR[3];
          return SR[2];
        };
        const N = 120, rootY = p0[1];
        for (let s = 0; s <= N; s++) {
          const t = s / N, it = 1 - t, bx = it * it * p0[0] + 2 * it * t * p1[0] + t * t * p2[0], by = it * it * p0[1] + 2 * it * t * p1[1] + t * t * p2[1];
          const w = w0 * Math.pow(1 - t, pw) + 0.16;
          for (let yy = Math.floor(by - w - 1); yy <= Math.ceil(by + w + 1); yy++) for (let xx = Math.floor(bx - w - 1); xx <= Math.ceil(bx + w + 1); xx++) {
            if (xx < X0 || xx > X1 || yy < Y0 || yy > 271) continue;
            const dx = (xx - bx) / w, d = Math.hypot(xx - bx, yy - by);
            if (d > w) continue;
            const hot = clamp(1 - (yy - rootY) / 2.2, 0, 1);
            put(xx, yy, col(dx, t, hot));
          }
        }
      };
      for (const sd of [-1, 1]) {
        drawFang([cx + sd * 10.0, yUL(10.0) + 0.4], [cx + sd * 10.6, 249.2], [cx + sd * 9.4, 254.4], 0.98, 0.72, 'small');   // outer fang
        drawFang([cx + sd * 5.8, yUL(5.8) + 0.5], [cx + sd * 6.7, 253.0], [cx + sd * 5.1, 260.2], 1.6, 0.72, 'main');       // great sabre fang
      }
    }

    // ---------------------------------------------------------------- PORTAL-FLANKING TOWERS (extra, A, B, C) drawn over the head's flanks
    function paintGateTowers() {
      for (const sd of [-1, 1]) {
        const X = d => 320 + sd * d;
        // extra dark turret
        drawShaft(cv, X(66), 248, 318, 3.0, { bias: 3.3, seed: 251 + sd, collar: false, butt: true, fade: 0.6 });
        drawSpire(cv, X(66), 224, 248, 4.2, { bias: 3.5, seed: 253 + sd, nCrock: 5, pw: 1.24 });
        lancet(X(66), 252, 262, 1.2, 'dim');
        // tower A
        const ax = X(58), sa = 255 + (sd > 0 ? 1 : 0);
        drawShaft(cv, ax, 240, 322, 4.2, { bias: 4.2, seed: sa, bw: 1, collar: false, fade: 0.7 });
        drawSpire(cv, ax, 219, 238, 5.4, { bias: 4.1, seed: sa + 2, nCrock: 6, pw: 1.24 });
        drawShaft(cv, ax, 238, 241, 6.2, { bias: 5.8, seed: sa + 3, butt: false });
        for (const q of [-1, 1]) { const px = Math.round(ax + q * 4.4); cv.rect(px, 231, px, 238, S_[3]); cv.put(px, 230, S_[5]); cv.put(px, 229, S_[6]); }
        lancet(ax, 245, 258, 1.6, 'hot', { big: true });
        lancet(ax, 264, 273, 1.6, 'med');
        // tower B (tall)
        const bx = X(45), sb = 260 + (sd > 0 ? 1 : 0);
        drawShaft(cv, bx, 232, 324, 5.4, { bias: 4.3, seed: sb, bw: 1, collar: false, fade: 0.7 });
        drawSpire(cv, bx, 196, 229, 6.6, { bias: 4.2, seed: sb + 2, nCrock: 8, pw: 1.24 });
        drawShaft(cv, bx, 229, 232.5, 7.6, { bias: 5.9, seed: sb + 3, butt: false });
        cv.poly([[bx - 3.6, 229], [bx, 217], [bx + 3.6, 229]], (x, y) => stoneAt(x, y, 5.4, sb + 5, { rh: 2, bw: 3 }));
        cv.seg(bx - 3.6, 229, bx, 217, 0.6, S_[6]); cv.seg(bx + 3.6, 229, bx, 217, 0.6, S_[3]);
        for (const q of [-1, 1]) { const px = Math.round(bx + q * 5.2); cv.rect(px, 221, px, 229, S_[3]); cv.put(px, 220, S_[5]); cv.put(px, 219, S_[6]); }
        lancet(bx, 240, 252, 1.9, 'hot', { split: true, big: true });
        lancet(bx, 254, 264, 1.9, 'med', { split: true, big: true });
        // tower C (portal flanking pinnacle)
        const cp = X(30), sc = 270 + (sd > 0 ? 1 : 0);
        drawShaft(cv, cp, 259, 324, 3.8, { bias: 4.5, seed: sc, bw: 1, collar: false, fade: 0.7 });
        drawSpire(cv, cp, 197, 230, 4.8, { bias: 4.2, seed: sc + 2, nCrock: 6, pw: 1.24 });
        drawShaft(cv, cp, 230, 233, 5.6, { bias: 5.9, seed: sc + 3, butt: false });
        lancet(cp, 268, 281, 1.5, 'med', { big: true });
        cv.put(cp, 196, S_[6]);
      }
    }

    // ---------------------------------------------------------------- BRIDGE (perspective cobbles + crenellated parapets converging on the portal)
    const BR = {
      inA: [297, 316.5], inB: [232, 340], inC: [123, 381],
      outA: [293.5, 315.8], outB: [214, 340], outC: [99, 375]
    };
    function edge(pts, y) {
      if (y <= pts[0][1]) return pts[0][0];
      if (y >= pts[pts.length - 1][1]) { const a = pts[pts.length - 2], b = pts[pts.length - 1]; return b[0] + (y - b[1]) * (b[0] - a[0]) / (b[1] - a[1]); }
      for (let i = 0; i + 1 < pts.length; i++) if (y <= pts[i + 1][1]) { const a = pts[i], b = pts[i + 1]; return a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]); }
      return pts[pts.length - 1][0];
    }
    function paintBridge() {
      const inE = [BR.inA, BR.inB, BR.inC], outE = [BR.outA, BR.outB, BR.outC];
      // paving
      cv.poly([[297, 315.5], [343, 315.5], [780, 470], [-140, 470]], (x, y) => {
        const d = 1 / Math.max(6, y - 298), v = d * 190, row = Math.floor(v), fv = v - row;
        const u = (x - 320) * d * 330 + row * 13.7, ci = Math.floor(u / 14), fu = u / 14 - ci, h = hs(ci, row, 71);
        let b = 4.4 + (h - 0.5) * 1.4 - 0.55 * fv - 1.0 * Math.max(0, Math.abs(fu - 0.5) - 0.34) * 4;
        const du = fu - 0.42, dv = fv - 0.38, dome = 1 - Math.min(1, Math.sqrt(du * du + dv * dv * 1.3) * 2.2);
        b += dome * 1.5;
        if (fv < 0.14 || fu < 0.08 || fu > 0.94) b -= 1.3;
        const mid = 320 + (y - 315.5) * 0.04, rel = Math.abs(x - mid) / (27 + (y - 315.5) * 1.15);
        b -= 0.7 * sstep(0.62, 1.0, rel);
        if (hs(Math.floor(x / 2), Math.floor(y / 2), 73) > 0.93) b += 1.0;
        b += (hs(x, y, 75) - 0.5) * 0.9 - 0.35 * sstep(345, 470, y);
        return pick(S_, b);
      });
      // parapets (left, then mirrored right)
      for (const side of [0, 1]) {
        const mx = side === 0 ? (x => x) : (x => 640 - x);
        for (let y = 315; y <= 470; y++) {
          const xi = edge(inE, y), xo = edge(outE, y), topW = xi - xo, faceH = 2.4 + (y - 315.5) * 0.50;
          const u = 1 / (y - 298.0), ph = u / 0.0062, frac = ph - Math.floor(ph), gap = frac < 0.30;
          for (let x = Math.floor(xo); x <= Math.ceil(xi); x++) {
            const t = (x - xo) / Math.max(1, topW), h = hs(Math.floor(ph), Math.floor(t * 4), 81);
            let b = 6.4 + (h - 0.5) * 1.3 - 0.9 * Math.abs(t - 0.35) + (t > 0.82 ? 1.1 : 0) - (t < 0.12 ? 1.5 : 0);
            if (gap) b -= 3.4 + 1.4 * (t < 0.55 ? 1 : 0);
            if (Math.floor(t * 4) !== Math.floor((t - 0.02) * 4)) b -= 0.9;
            b += (hs(x, y, 83) - 0.5) * 0.8;
            put(mx(x), y, pick(S_, b));
          }
          for (let x = Math.ceil(xi) + 1; x <= Math.floor(xi + faceH); x++) {
            const l = (x - xi) / faceH, blockRow = Math.floor(l * (2 + (y - 315) * 0.09)), fy = l * (2 + (y - 315) * 0.09) - blockRow;
            const bx = Math.floor(u * 400 + blockRow * 0.5);
            let b = 3.7 - l * 1.3 + (hs(bx, blockRow, 85) - 0.5) * 1.0 + (fy < 0.18 ? 0.9 : fy > 0.8 ? -1.1 : 0);
            if (gap && l < 0.46) b -= 1.9;
            b += (hs(x, y, 87) - 0.5) * 0.8;
            if (x === Math.ceil(xi) + 1) b += 0.5;
            put(mx(x), y, pick(S_, b));
          }
        }
      }
    }

    // ---------------------------------------------------------------- SKY (mauve-grain haze hugging the mountain silhouette) + DULL-GOLD MOON
    function finishSkyAndMoon() {
      const W = cv.W, H = cv.H, buf = cv.buf, X0 = cv.X0, Y0 = cv.Y0, N = W * H;
      const dist = new Float32Array(N);
      for (let i = 0; i < N; i++) dist[i] = buf[i] ? 0 : 1e9;
      const d1 = 1, d2 = 1.41421356;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x; if (dist[i] === 0) continue; let v = dist[i];
        if (x > 0) v = Math.min(v, dist[i - 1] + d1);
        if (y > 0) { v = Math.min(v, dist[i - W] + d1); if (x > 0) v = Math.min(v, dist[i - W - 1] + d2); if (x < W - 1) v = Math.min(v, dist[i - W + 1] + d2); }
        dist[i] = v;
      }
      for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
        const i = y * W + x; if (dist[i] === 0) continue; let v = dist[i];
        if (x < W - 1) v = Math.min(v, dist[i + 1] + d1);
        if (y < H - 1) { v = Math.min(v, dist[i + W] + d1); if (x < W - 1) v = Math.min(v, dist[i + W + 1] + d2); if (x > 0) v = Math.min(v, dist[i + W - 1] + d2); }
        dist[i] = v;
      }
      // night sky with a threat-aura: near-black cold blue night whose only light is a dusty violet nimbus
      // hugging the keep silhouette and flaring into faint radial rays behind the crown; engraved hatch dashes
      // in a muted violet ramp, vignette darkening everything away from the keep.
      const AUR = [C.MAU[5], C.MAU[6], C.MAU[7], C.MAU[8], C.MAU[9], C.AU[1], C.AU[2], C.AU[3], C.AU[4], C.AU[5]];
      const HC = 0.62, HS = 0.785;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x; if (buf[i]) continue;
        const sx = x + X0, sy = y + Y0;
        const a2 = (sx - 320) / 320 * TANH, b2 = (180 - sy) / 180 * TANV;
        const dy = sHP + b2 * cHP, dzf = cHP - b2 * sHP, L = Math.hypot(a2, dzf);
        const el = Math.atan2(dy, L), az = Math.atan2(a2, dzf), d = dist[i];
        const baseLvl = 1.75 - 0.85 * sstep(0.14, 0.95, el) - 0.35 * sstep(0.42, 1.0, Math.abs(az)) + 0.10 * sstep(0.30, -0.05, el);
        const bank = fbm(sx * 0.011 + 3.1, sy * 0.016 + 1.7, 21, 3), bank2 = fbm(sx * 0.034 + 1.1, sy * 0.045 + 5.7, 23, 2);
        const hwKeep = 28 + 0.58 * Math.max(0, sy - 6);
        const dk = Math.abs(sx - 320) - hwKeep;
        const bandY = sstep(0, 18, sy) * (1 - sstep(236, 392, sy) * 0.66);
        const auraK = Math.exp(-Math.max(0, dk) / 62) * bandY;
        const crown = Math.exp(-(((sx - 320) / 88) ** 2 + ((sy - 118) / 72) ** 2));
        const auraR = Math.exp(-d / 42);
        const aura = clamp(Math.max(auraK * (0.72 + 0.30 * bank), 0.92 * auraR, 0.9 * crown), 0, 1);
        const cb = fbm(sx * 0.006 + 1.3, sy * 0.009 + 4.1, 27, 3);
        const th = Math.atan2(sy - 118, sx - 320);
        const ray = Math.pow(0.5 + 0.5 * Math.sin(th * 15 + cb * 6.0 + 0.6), 3.0);
        const sweep = 0.5 + 0.5 * Math.sin((sx * 0.56 - sy * 0.83) * 0.0165 + cb * 5.4 + 0.9);
        const far = clamp(1 - aura, 0, 1);
        let dens = 0.10 * (0.55 + 0.45 * bank2) * (1 - 0.75 * far);
        dens += 0.34 * sstep(0.32, 0.62, bank) * (1 - sstep(0.50, 0.90, el)) * sstep(-0.18, 0.12, el) * (0.3 + 0.7 * aura);
        dens += aura * (0.74 * (0.6 + 0.4 * sweep) + 0.46 * ray * (0.5 + 0.5 * (1 - sstep(0, 230, sy))));
        dens = clamp(dens, 0, 0.92);
        const h = sx * HS - sy * HC, u = sx * HC + sy * HS;
        const row = Math.floor(h / 3.1), fh = h / 3.1 - row;
        const du = u / 4.3 + row * 0.37, dash = Math.floor(du), fu = du - dash;
        const dmoon = Math.hypot((sx - 320) / 44, (sy - 50) / 43), glow = Math.exp(-Math.max(0, dmoon - 0.92) * 2.0);
        let bl = baseLvl + (hs(sx >> 1, sy >> 1, 6) - 0.5) * 0.9 + (bank2 - 0.5) * 1.1 + (bank - 0.5) * 0.8 + (sweep - 0.5) * 0.5;
        // Fade the grain continuously through the halo to avoid a hard outer ring.
        bl += glow * (baseLvl + 1.16 + (bank2 - 0.5) * 0.6 - bl);
        bl -= 0.5 * far * (1 - glow);
        let c = pick(C.SKY, bl);
        if (aura > 0.14 && hs(sx, sy, 37) < 0.52 * aura) c = pick(AUR, 0.35 + aura * 1.65 + ray * 0.6 * aura + (bank2 - 0.5) * 0.6 + (sweep - 0.5) * 0.5);
        const onRow = fh > 0.30 && fh < 0.70 && hs(row, 3, 19) < 0.76;
        const onDash = fu > 0.05 && fu < 0.86 && hs(dash, row, 11) < dens;
        if (onRow && onDash) c = pick(AUR, 0.35 + aura * 2.2 + ray * aura * 1.1 + (sweep - 0.5) * 1.2 + (hs(dash, row, 13) - 0.5) * 1.7 + (bank - 0.5) * 1.0 + glow * 0.8);
        if (el > 0.34 && d > 34 && hs(sx, sy, 31) > 0.9992) c = hs(sx, sy, 33) > 0.45 ? C.MAU[4] : C.SKY[4];
        buf[i] = c + 1;
      }
      // the dull-gold moon: round mottled disc behind the needle spire (centre 320, 50, r ~44)
      const MX = 320, MY = 50, MRX = 44, MRY = 43;
      for (let y = Math.round(MY - MRY - 4); y <= Math.round(MY + MRY + 4); y++) for (let x = Math.round(MX - MRX - 4); x <= Math.round(MX + MRX + 4); x++) {
        const i = (y - Y0) * W + (x - X0); if (i < 0 || i >= N || dist[i] === 0) continue;
        const ux = (x - MX) / MRX, uy = (y - MY) / MRY, rn = Math.hypot(ux, uy);
        if (rn > 1.15) continue;
        if (rn <= 1.0) {
          const n1 = fbm(ux * 2.6 + 4.2, uy * 2.6 + 1.3, 51, 3), n2 = fbm(ux * 7.5 + 1.1, uy * 7.5 + 7.7, 53, 2), n3 = fbm(ux * 15 + 2.2, uy * 15 + 4.4, 54, 2);
          let lvl = 2.85 + 1.25 * (n1 - 0.5) * 2.0 + 0.5 * (n2 - 0.5) - 0.5 * rn * rn + 0.28 * (-uy);
          if (n1 < 0.44) lvl -= 0.8; if (n1 > 0.58) lvl += 0.45;
          lvl += (n3 - 0.5) * 1.0 + (hs(x, y, 55) - 0.5) * 1.15;
          const dl = (ux * -0.55 + uy * -0.72);
          lvl += 0.55 * sstep(0.25, 0.95, rn * (0.55 + 0.45 * dl)) + 0.35 * dl;   // moonlit upper-left limb, shaded lower-right
          if (rn > 0.955) lvl -= 1.25;
          buf[i] = pick(C.MOON, lvl) + 1;
        } else {
          const f = (1.15 - rn) / 0.15;
          if (hs(x, y, 59) < 0.55 * f * f + 0.10) buf[i] = pick(C.MOON, hs(x, y, 61) < 0.5 ? 1.4 : 2.3) + 1;
        }
      }
    }

    // ---------------------------------------------------------------- SKY-ONLY MODE (v10 3D keep: only sky, moon and distant hazy ridges behind the splat castle)
    function paintSkyOnly() {
      // valley slopes: dark hazy mountain ridges that climb away from the keep, bristling with firs; the nearest ridge is
      // darkest, the farthest palest (atmospheric depth), so the sides of the approach never read as empty sky.
      const ridge = (baseY, amp, f1, f2, seed, lvl, fleck, rise) => {
        const prof = x => {
          const e = Math.abs(x - 320), bump = Math.max(0, e - 170) * rise;
          return baseY - bump - amp * (0.5 + 0.34 * Math.sin(x * f1 + seed) + 0.16 * Math.sin(x * f2 + seed * 2.3)) - 7 * Math.pow(Math.abs(Math.sin(x * f2 * 3.1 + seed)), 1.6);
        };
        for (let x = -760; x < 1400; x++) {
          const top = Math.round(prof(x));
          // jagged skyline of tiny firs: triangular spikes in 4.6-px cells, taller clumps here and there
          const cx = x / 4.6, cell = Math.floor(cx), f = cx - cell - 0.5, clump = hs(Math.floor(cell / 7), 5, fleck + 2);
          const spike = Math.abs(f) < 0.5 ? (2.5 + 6.5 * hs(cell, 1, fleck) + 6 * clump * (hs(cell, 3, fleck) > 0.5 ? 1 : 0)) * (1 - Math.abs(f) * 2) : 0;
          const t0 = top - Math.round(spike);
          for (let y = t0; y < 470; y++) {
            const fy = y - t0, grain = hs(x, y, fleck) - 0.5, v = hs(x >> 1, y >> 1, fleck + 6) - 0.5;
            let lv = lvl + grain * 1.1 + v * 1.0 + (fy < 2 ? 0.75 : 0) - sstep(0, 80, fy) * 0.4;
            if (fy > 2 && hs(x, y, fleck + 3) > 0.8) lv -= 0.85;                // fir shadow flecks
            if (hs(x, y, fleck + 9) > 0.93) lv += 0.75;                          // moonlit tips
            put(x, y, pick(C.SKY, lv));
          }
        }
      };
      ridge(334, 20, 0.008, 0.021, 1.7, 2.55, 141, 0.10);
      ridge(350, 18, 0.012, 0.031, 4.1, 1.95, 143, 0.15);
      ridge(366, 15, 0.017, 0.043, 7.9, 1.35, 145, 0.22);
      // a fringe of tiny near firs along the lowest slope
      for (let x = -740; x < 1380; x += 15) { const h = 10 + Math.floor(hs(x, 3, 147) * 13); fir(x + Math.floor(hs(x, 5, 149) * 10), 376 + Math.floor(hs(x, 7, 150) * 10), h, 151 + x); }
    }

    // ================================================================ paint order (back -> front)
    if (opts && opts.skyOnly) {
      paintSkyOnly();
      finishSkyAndMoon();
    } else if (opts && opts.skyAndHead) {
      paintSkyOnly();
      finishSkyAndMoon();
    } else {
      paintValley();
      paintCliff();
      paintCascade();
      paintCathedral();
      paintCurtain();
      paintCoils();
      paintPortal();
      paintGateTowers();
      paintBridge();
      finishSkyAndMoon();
    }

    function sample(sx, sy) {
      const x = Math.floor(sx), y = Math.floor(sy);
      if (x < cv.X0 || x >= cv.X1 || y < cv.Y0 || y >= cv.Y1) return C.SKY[1];
      const v = cv.buf[(y - cv.Y0) * cv.W + (x - cv.X0)] - 1;
      return v < 0 ? C.SKY[1] : v;
    }
    function rgb(idx) { return PAL[clamp(idx, 0, 63)]; }
    return { buf: cv.buf, X0: cv.X0, Y0: cv.Y0, W: cv.W, H: cv.H, sample, rgb, manifest, PAL, C, headMask };
  }

  const KeepPaint = { PAL, C, RX, RY, build, ARTW: 640, ARTH: 360 };
  if (typeof module !== 'undefined' && module.exports) module.exports = KeepPaint;
  else root.KeepPaint = KeepPaint;
})(typeof globalThis !== 'undefined' ? globalThis : this);
