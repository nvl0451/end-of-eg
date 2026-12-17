// hut-paint.js - the herbalist's hut backdrop painter (concept art 03, "Elyra's mossy house in the black forest").
//
// Paints the camera-fixed backdrop that herbalist.js maps onto a ring of painted SpriteSurface faces behind the 3D
// splat scene: cold blue-green night sky with dusty mauve haze curtains and engraved hatch, a big mottled ochre moon
// in the upper left, the giant black forest trunks with moss-lit bark and a lace of bare branches, hanging moss
// drapes, dark canopy, a far reed bank with a few fireflies, and dark water below the horizon.
//
// Art coordinates are home-view 640x360 art pixels (uniform frame, same convention as the scene camera), extended
// past the frame edges so the ring still paints correctly when the player turns the head (yaw +-0.30 rad).
(function (root) {
  'use strict';

  // ---------------------------------------------------------------- palette (64 swatches, shared with herbalist.js)
  const PAL = [
    /*  0 */ 0x0d0a16, 0x171126, 0x241a38, 0x33254e, 0x473468,             // 0-4   sky mauve / violet haze
    /*  5 */ 0x020506, 0x050c0c, 0x091614, 0x0e201c,                       // 5-8   night teal-black
    /*  9 */ 0x3a2a14, 0x5a421f, 0x7a5c29, 0x9a7834, 0xb89440, 0xd2ae50, 0xe8c668, // 9-15  moon gold (dull -> pale)
    /* 16 */ 0x050706, 0x0a0f0c, 0x121a14, 0x1b281c, 0x263826,             // 16-20 bark / deep wood
    /* 21 */ 0x08160e, 0x0e2114, 0x14301a, 0x1c4121, 0x265428, 0x326a2e, 0x428236, 0x569a3c, 0x70b244, 0x90c852, 0xb8dc66, // 21-31 moss
    /* 32 */ 0x0c2a20, 0x114534, 0x176148, 0x1f8259, 0x2aa56c, 0x44c884, 0x74e6a2, 0xb0f7c8, // 32-39 emerald glow
    /* 40 */ 0x010404, 0x020908, 0x04110f, 0x071a16, 0x0b261f, 0x103427,   // 40-45 water
    /* 46 */ 0x2a1e12, 0x4a3520, 0x6f5232, 0x977646, 0xc2a066, 0xe6cc8c,   // 46-51 bone
    /* 52 */ 0x2a120b, 0x441d11, 0x642d17, 0x863e1f,                       // 52-55 rust cloak
    /* 56 */ 0x2c3644, 0x4e5f74, 0x8296ab,                                 // 56-58 steel
    /* 59 */ 0x3d6b2b, 0x5c8f33, 0x6b4a26, 0xd8ffe0, 0x010303              // 59-60 weed, 61 rope, 62 hot, 63 void
  ];
  const C = {
    SKY: [5, 6, 7, 8], MAU: [0, 1, 2, 3, 4], MOON: [9, 10, 11, 12, 13, 14, 15],
    BARK: [16, 17, 18, 19, 20], MOSS: [21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31],
    EM: [32, 33, 34, 35, 36, 37, 38, 39], WATER: [40, 41, 42, 43, 44, 45],
    BONE: [46, 47, 48, 49, 50, 51], RUST: [52, 53, 54, 55], STEEL: [56, 57, 58],
    WEED: [59, 60], ROPE: 61, HOT: 62, VOID: 63
  };
  const MOON_X = 185, MOON_Y = 58, MOON_RX = 34, MOON_RY = 33;

  // ---------------------------------------------------------------- helpers
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const hs = (i, j, k) => { const v = Math.sin(i * 127.1 + j * 311.7 + (k || 0) * 74.7) * 43758.5453; return v - Math.floor(v); };
  const pick = (ramp, level) => ramp[clamp(Math.round(level), 0, ramp.length - 1)];
  function vnoise(x, y, seed) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hs(xi, yi, seed), b = hs(xi + 1, yi, seed), c = hs(xi, yi + 1, seed), d = hs(xi + 1, yi + 1, seed);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, seed, oct) { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f, seed + i * 17); n += a; a *= 0.5; f *= 2.03; } return s / n; }

  // ================================================================ canvas
  function makeCanvas() {
    const X0 = -180, Y0 = -64, X1 = 820, Y1 = 424, W = X1 - X0, H = Y1 - Y0;
    const buf = new Uint8Array(W * H); // 0 = unpainted, else palette index + 1
    const put = (x, y, idx) => { x = Math.round(x); y = Math.round(y); if (x < X0 || x >= X1 || y < Y0 || y >= Y1 || idx < 0) return; buf[(y - Y0) * W + (x - X0)] = idx + 1; };
    const get = (x, y) => (x < X0 || x >= X1 || y < Y0 || y >= Y1) ? -1 : buf[(y - Y0) * W + (x - X0)] - 1;
    function disc(cx, cy, r, c) { const r2 = r * r; for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) { const dx = x - cx, dy = y - cy; if (dx * dx + dy * dy <= r2) put(x, y, typeof c === 'function' ? c(x, y) : c); } }
    return { buf, X0, Y0, X1, Y1, W, H, put, get, disc };
  }

  function build(opts) {
    const cv = makeCanvas();
    const { X0, Y0, X1, Y1, W, H, put, get } = cv;

    // ================================================================ 1. SKY: teal night + dusty mauve haze curtains + engraved hatch + stars
    function paintSky() {
      const AUR = [C.MAU[1], C.MAU[2], C.MAU[3], C.MAU[4], C.MAU[4], C.MAU[3]];
      const HC = 0.60, HS = 0.80; // engraving hatch direction (diagonal, like the moonlit etch)
      for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) {
        // base night gradient: darkest at the top corners, a touch lighter toward the misty horizon
        const elev = sstep(250, 0, y);                           // 0 at horizon, 1 at the top
        let lvl = 2.7 - 1.05 * elev + 0.55 * sstep(215, 252, y);
        const corner = Math.min(1, Math.abs(x - 320) / 330);
        lvl -= 0.45 * corner * elev;
        // hanging haze curtains: dusty mauve cloud banks between the giant trunks (brightest upper-middle)
        const bank = fbm(x * 0.0105 + 1.3, y * 0.013 + 4.1, 21, 4);       // big soft cloud masses
        const bank2 = fbm(x * 0.030 + 5.3, y * 0.026 + 2.2, 23, 3);       // finer clumps
        const colm = 0.55 + 0.45 * Math.sin(x * 0.028 + fbm(x * 0.008, 3.1, 27, 2) * 5.0); // vertical veil columns
        const zone = sstep(2, 26, y) * (1 - sstep(150, 238, y));
        let haze = zone * clamp(colm * (0.35 + 0.95 * sstep(0.36, 0.70, bank)) * (0.55 + 0.65 * bank2), 0, 1);
        haze *= 1 - 0.35 * sstep(0.62, 1.0, Math.abs(x - 300) / 340);
        const grain = (hs(x, y, 6) - 0.5) * 0.9 + (bank2 - 0.5) * 1.0 + (bank - 0.5) * 0.8;
        let c = pick(C.SKY, lvl + grain * 0.8);
        if (haze > 0.08 && hs(x, y, 37) < 0.20 + 0.38 * haze) c = pick(AUR, 0.1 + haze * 2.2 + (bank2 - 0.5) * 1.4 + (hs(x, y, 17) - 0.5) * 0.8);
        // engraved hatch dashes across the haze (diagonal rows of short strokes)
        const h = x * HS - y * HC, u = x * HC + y * HS;
        const row = Math.floor(h / 3.1), fh = h / 3.1 - row;
        const du = u / 4.4 + row * 0.37, dash = Math.floor(du), fu = du - dash;
        const dens = clamp(0.10 + haze * 0.72, 0, 0.86);
        if (fh > 0.28 && fh < 0.72 && hs(row, 3, 19) < 0.78 && fu > 0.06 && fu < 0.86 && hs(dash, row, 11) < dens) {
          c = pick(AUR, 0.3 + haze * 2.7 + (hs(dash, row, 13) - 0.5) * 1.5 + (bank - 0.5) * 1.0);
        }
        // sparse cold stars high in the gaps
        if (y < 170 && hs(x, y, 31) > 0.9972) c = hs(x, y, 33) > 0.5 ? C.SKY[3] : C.MAU[3];
        put(x, y, c);
      }
    }

    // ================================================================ 2. THE DULL-GOLD MOON (disc + mottled craters + dithered halo)
    function paintMoon() {
      const R = 1.34;
      for (let y = Math.floor(MOON_Y - MOON_RY * R - 4); y <= Math.ceil(MOON_Y + MOON_RY * R + 4); y++)
        for (let x = Math.floor(MOON_X - MOON_RX * R - 4); x <= Math.ceil(MOON_X + MOON_RX * R + 4); x++) {
          const ux = (x - MOON_X) / MOON_RX, uy = (y - MOON_Y) / MOON_RY, rn = Math.hypot(ux, uy);
          if (rn > R) continue;
          if (rn <= 1.0) {
            const n1 = fbm(ux * 2.4 + 4.2, uy * 2.4 + 1.3, 51, 3), n2 = fbm(ux * 6.5 + 1.1, uy * 6.5 + 7.7, 53, 2), n3 = fbm(ux * 13 + 2.2, uy * 13 + 4.4, 54, 2);
            let lvl = 2.55 + 1.2 * (n1 - 0.5) * 2.0 + 0.55 * (n2 - 0.5) - 0.55 * rn * rn;
            if (n1 < 0.45) lvl -= 0.85; if (n1 > 0.57) lvl += 0.45;
            lvl += (n3 - 0.5) * 1.0 + (hs(x, y, 55) - 0.5) * 1.1;
            const dl = ux * -0.56 + uy * -0.70;                              // moonlit upper-left limb, shaded lower-right
            lvl += 0.62 * sstep(0.25, 0.95, rn * (0.55 + 0.45 * dl)) + 0.4 * dl;
            // a few crater rings
            for (const [cx2, cy2, cr] of [[-0.38, -0.22, 0.20], [0.22, 0.05, 0.26], [-0.10, 0.38, 0.18], [0.42, -0.42, 0.14], [-0.52, 0.26, 0.13]]) {
              const d = Math.hypot(ux - cx2, uy - cy2) / cr;
              if (d < 1.0) lvl += d > 0.72 ? -0.65 : 0.25; else if (d < 1.3) lvl += d < 1.05 ? 0.45 : 0;
            }
            if (rn > 0.945) lvl -= 1.35;
            put(x, y, pick(C.MOON, lvl));
          } else {
            // dithered halo: scattered dull-gold flecks thinning out from the limb
            const f = (R - rn) / (R - 1.0);
            if (hs(x, y, 59) < 0.52 * f * f + 0.07) put(x, y, pick(C.MOON, hs(x, y, 61) < 0.55 ? 1.3 : 2.2 + f));
          }
        }
    }

    // ================================================================ 3. FAR FOREST (low-contrast ghost trunks behind the giants)
    function paintFarForest() {
      const FAR = [[-120, 13, 0.05, 1.9], [-72, 9, -0.03, 1.7], [-22, 15, 0.04, 2.1], [34, 10, 0.02, 1.8], [88, 14, -0.04, 1.7], [118, 8, 0.03, 1.9],
        [178, 7, 0.04, 1.9], [262, 9, -0.03, 1.8], [302, 8, 0.03, 1.6], [372, 9, -0.04, 1.7], [438, 12, 0.05, 1.9], [474, 8, -0.03, 1.6],
        [556, 11, 0.04, 2.0], [612, 8, -0.02, 1.8], [680, 13, 0.03, 2.0], [744, 10, -0.05, 1.8], [790, 12, 0.02, 1.9]];
      for (const [cx, w, lean, lvl] of FAR) {
        const sd = Math.round(cx * 13 + 7);
        for (let y = -64; y < 250; y++) {
          const t = clamp((250 - y) / 300, 0, 1);
          const cy = cx + lean * (250 - y) + Math.sin(y * 0.021 + sd) * 2.2;
          const ww = w * (1.25 - 0.45 * t) * (1 + 0.55 * sstep(226, 250, y));
          for (let x = Math.floor(cy - ww); x <= Math.ceil(cy + ww); x++) {
            const u = (x - cy) / ww;
            const streak = fbm(x * 0.5 + sd, y * 0.035, sd + 5, 3);
            let lv = lvl - 0.6 + (u < -0.35 ? 0.45 : 0) - 0.6 * Math.abs(u) + (streak - 0.5) * 1.2 + (hs(x, y, sd) - 0.5) * 0.5;
            if (streak > 0.66) lv -= 0.8;
            if (hs(x >> 1, y >> 1, sd + 3) > 0.84) lv += 0.45;   // hazy speckle so far trunks sit inside the mist
            put(x, y, pick(C.SKY, lv));
          }
        }
        // a couple of thin bare limbs per far trunk
        for (let k = 0; k < 2; k++) {
          const y0 = 40 + hs(sd, k, 3) * 120, dir = hs(sd, k, 5) > 0.5 ? 1 : -1, len = 34 + hs(sd, k, 7) * 50;
          for (let i = 0; i < len; i++) {
            const px = cx + dir * (w * 0.75 + i), py = y0 - i * (0.42 + 0.25 * hs(sd, k, 9)) + Math.sin(i * 0.11 + sd) * 3.0;
            const rr = 1.5 * (1 - i / len) + 0.5;
            for (let yy = Math.floor(py - rr); yy <= Math.ceil(py + rr); yy++) for (let xx = Math.floor(px - rr); xx <= Math.ceil(px + rr); xx++)
              if ((xx - px) * (xx - px) + (yy - py) * (yy - py) <= rr * rr && get(xx, yy) >= 0) put(xx, yy, pick(C.SKY, lvl - 0.6 + (hs(xx, yy, sd + 9) - 0.5) * 0.5));
          }
        }
      }
    }

    // ================================================================ 4. THE GIANT TRUNKS, BRANCHES, MOSS DRAPES, CANOPY
    function paintGiantTrees() {
      const drape = (bx, by, len, seed, bright) => {
        const sway = (hs(seed, 1, 5) - 0.5) * 3.0;
        for (let i = 0; i < len; i++) {
          const x = bx + Math.sin(i * 0.25 + seed) * 0.9 + sway * (i / len);
          const lv = (bright ? 3.6 : 2.2) + 2.4 * (hs(seed, i, 9) - 0.2) - 1.2 * (i / len) + (i === 0 ? 0.9 : 0);
          if (hs(seed, i, 11) < 0.86) put(x, by + i, pick(C.MOSS, lv));
          if (hs(seed, i, 13) < 0.34) put(x + 1, by + i, pick(C.MOSS, lv - 1.3));
        }
      };
      const branch = (pts, r0, r1, seed, o = {}) => {
        // resample the polyline densely, draw discs
        const segs = [];
        let total = 0;
        for (let i = 0; i + 1 < pts.length; i++) { const d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); segs.push(d); total += d; }
        let acc = 0;
        for (let i = 0; i + 1 < pts.length; i++) {
          const [ax, ay] = pts[i], [bx, by] = pts[i + 1], d = segs[i];
          for (let s = 0; s < d; s += 0.7) {
            const t = s / d, tt = (acc + s) / total, px = lerp(ax, bx, t), py = lerp(ay, by, t);
            const r = lerp(r0, r1, tt) * (1 + 0.14 * Math.sin(tt * 21 + seed));
            for (let yy = Math.floor(py - r); yy <= Math.ceil(py + r); yy++) for (let xx = Math.floor(px - r); xx <= Math.ceil(px + r); xx++) {
              const dx = xx - px, dy = yy - py; if (dx * dx + dy * dy > r * r) continue;
              const up = -dy / (r + 0.01);                          // -1 top of the limb .. +1 underside
              const streak = fbm(xx * 0.45 + seed * 7, yy * 0.45, seed + 11, 2);
              let lv = 1.35 + (up < -0.25 ? 1.1 : 0) - (up > 0.4 ? 0.5 : 0) + (streak - 0.5) * 1.3 + (hs(xx, yy, seed + 3) - 0.5) * 0.6;
              if (o.moss && up < -0.1 && streak > 0.48) lv += 1.1;  // moss riding the upper side
              put(xx, yy, pick(C.BARK, lv));
            }
          }
          acc += d;
        }
        // hanging moss beneath the limb
        if (o.drape !== false) {
          for (let i = 1; i + 1 < pts.length; i++) {
            const [ax, ay] = pts[i], [bx, by] = pts[i + 1], d = Math.hypot(bx - ax, by - ay), n = Math.floor(d / 9);
            for (let k = 0; k < n; k++) {
              const t = hs(seed, i * 17 + k, 21), len = 4 + Math.floor(hs(seed, i * 17 + k, 23) * 15);
              drape(lerp(ax, bx, t), lerp(ay, by, t) + lerp(r0, r1, 0.5), len, seed * 31 + i * 7 + k, hs(seed, k, 25) > 0.45);
            }
          }
        }
      };
      // ---- giant trunks: [cx, wBot, wTop, yBase, yTop, lean, seed, brightness]
      const TR = [
        [-42, 27, 18, 256, -64, 6, 17, 0.85], [64, 12, 8, 254, -64, -3, 19, 0.9], [152, 17, 10, 254, -64, -7, 5, 1.0], [337, 12, 8, 250, -64, -4, 7, 1.0],
        [512, 21, 13, 254, -64, 11, 9, 1.0], [579, 13, 8, 252, -64, 6, 11, 0.95], [648, 15, 9, 252, -64, 4, 13, 0.9], [724, 13, 8, 254, -64, 2, 15, 0.85],
        [786, 15, 9, 256, -64, -2, 21, 0.8], [283, 24, 15, 258, -64, -3, 3, 1.05], [408, 9, 6, 250, -64, 3, 23, 0.95]
      ];
      for (const [cx, wBot, wTop, yBase, yTop, lean, sd, br] of TR) {
        for (let y = yTop; y <= yBase; y++) {
          const t = clamp((yBase - y) / (yBase - yTop), 0, 1);
          const ccy = cx + lean * (yBase - y) / (yBase - yTop) + Math.sin(y * 0.013 + sd) * 2.6 + Math.sin(y * 0.037 + sd * 2) * 1.1;
          const flare = 1 + 0.95 * sstep(yBase - 22, yBase + 2, y);       // root flare near the water
          const ww = lerp(wBot, wTop, t) * flare * (0.92 + 0.10 * Math.sin(y * 0.05 + sd * 3));
          for (let x = Math.floor(ccy - ww); x <= Math.ceil(ccy + ww); x++) {
            const u = (x - ccy) / ww;                                      // -1 left edge .. +1 right edge
            const streak = fbm(x * 0.42 + sd * 3.1, y * 0.030, sd + 5, 3);
            const streak2 = fbm(x * 0.9 + sd, y * 0.06, sd + 9, 2);
            let lv = 1.25 * br - 0.55 * Math.abs(u) + (streak - 0.5) * 1.7 + (streak2 - 0.5) * 0.9 + (hs(x, y, sd) - 0.5) * 0.7;
            if (u < -0.42) lv += 0.75 * br * (-u - 0.42) * 2.2;              // moon-side rim of the trunk
            if (streak > 0.66) lv -= 0.9; if (streak > 0.74) lv -= 0.5;     // deep bark grooves
            if (u < -0.5 && streak2 > 0.52) { put(x, y, pick(C.MOSS, 1.1 + (streak2 - 0.5) * 2.6 + (hs(x, y, sd + 2) - 0.5) * 0.8)); continue; } // moss on the lit side
            put(x, y, pick(C.BARK, lv));
          }
        }
        // root buttresses spreading along the bank at the foot of the big trunks
        for (let k = 0; k < 3; k++) {
          const dir = k % 2 === 0 ? -1 : 1, rl = 12 + hs(sd, k, 5) * 18, ry = yBase - 4 - k * 3;
          for (let i = 0; i < rl; i++) {
            const px = cx + dir * (wBot * 0.7 + i), py = ry + i * i * 0.055 * (1 + k * 0.25), rr = Math.max(1.2, 5.6 * (1 - i / rl));
            for (let yy = Math.floor(py - rr); yy <= Math.ceil(py + rr); yy++) for (let xx = Math.floor(px - rr); xx <= Math.ceil(px + rr); xx++) {
              const dx = xx - px, dy = yy - py; if (dx * dx + dy * dy > rr * rr) continue;
              const lv = 1.1 + (-dy / rr) * 0.9 + (hs(xx, yy, sd + 4) - 0.5) * 0.8 - (dy > 0 ? 0.4 : 0);
              put(xx, yy, pick(C.BARK, lv));
            }
          }
        }
      }
      // ---- big bare limbs lacing the sky above and around the hut
      branch([[274, 92], [246, 78], [214, 70], [182, 56], [150, 52], [122, 42], [98, 44]], 4.6, 1.5, 31, { moss: true });
      branch([[214, 70], [206, 52], [196, 40], [190, 28]], 2.2, 0.8, 33, { moss: true });
      branch([[182, 56], [176, 76], [166, 86]], 1.8, 0.7, 35, { drape: true, moss: true });
      branch([[150, 52], [140, 70], [132, 82]], 1.6, 0.6, 37, { drape: true, moss: true });
      branch([[246, 78], [238, 100], [228, 116], [224, 132]], 2.0, 0.7, 39, { drape: true, moss: true });
      branch([[276, 46], [252, 24], [218, 12], [184, 8], [162, 14]], 4.0, 1.1, 41, { moss: true });
      branch([[252, 24], [244, 8], [238, -6]], 1.8, 0.7, 43, { drape: true });
      branch([[218, 12], [206, 28], [196, 38]], 1.7, 0.6, 45, { drape: true, moss: true });
      branch([[184, 8], [170, 26], [158, 34]], 1.5, 0.6, 47, { drape: true });
      branch([[152, 96], [122, 84], [96, 90], [70, 78], [52, 84]], 3.3, 1.0, 51, { moss: true });
      branch([[122, 84], [112, 64], [104, 54]], 1.6, 0.6, 53, { drape: true });
      branch([[96, 90], [88, 108], [80, 118]], 1.5, 0.6, 55, { drape: true, moss: true });
      branch([[152, 148], [124, 140], [102, 150], [86, 142]], 2.7, 0.9, 57, { drape: true });
      branch([[337, 38], [312, 24], [290, 16], [276, 24]], 3.4, 1.0, 61, { moss: true });
      branch([[312, 24], [304, 8], [300, -8]], 1.6, 0.6, 63, { drape: true });
      branch([[337, 78], [352, 56], [364, 32], [372, 12]], 3.0, 0.9, 65, { drape: true, moss: true });
      branch([[352, 56], [368, 58], [382, 50]], 1.6, 0.6, 67, { drape: true });
      branch([[408, 96], [430, 82], [446, 64], [452, 44]], 2.6, 0.9, 69, { drape: true, moss: true });
      branch([[446, 64], [462, 68], [476, 62]], 1.6, 0.6, 71, { drape: true });
      branch([[512, 40], [490, 26], [468, 16], [452, 4], [444, -10]], 4.2, 1.2, 73, { moss: true });
      branch([[490, 26], [482, 44], [472, 52]], 1.8, 0.6, 75, { drape: true });
      branch([[468, 16], [456, 30], [448, 34]], 1.6, 0.6, 77, { drape: true, moss: true });
      branch([[520, 98], [548, 86], [574, 70], [594, 62]], 3.1, 1.0, 81, { moss: true });
      branch([[548, 86], [558, 104], [566, 114]], 1.6, 0.6, 83, { drape: true });
      branch([[514, 142], [486, 130], [468, 114], [462, 104]], 2.8, 0.9, 85, { drape: true, moss: true });
      branch([[580, 72], [562, 54], [550, 36]], 2.8, 0.9, 91, { drape: true });
      branch([[584, 30], [608, 18], [630, 10], [650, 16]], 3.0, 1.0, 93, { moss: true });
      branch([[608, 18], [616, 2], [620, -12]], 1.6, 0.6, 95, { drape: true });
      branch([[648, 62], [676, 46], [700, 26], [712, 10]], 3.0, 1.0, 101, { moss: true });
      branch([[676, 46], [690, 60], [700, 70]], 1.5, 0.6, 103, { drape: true, moss: true });
      branch([[648, 142], [676, 130], [694, 112], [704, 98]], 2.6, 0.9, 105, { drape: true });
      branch([[-34, 62], [6, 42], [44, 30], [78, 34]], 5.0, 1.5, 111, { moss: true });
      branch([[6, 42], [14, 22], [20, 8]], 2.0, 0.7, 113, { drape: true });
      branch([[44, 30], [56, 48], [64, 58]], 1.7, 0.6, 115, { drape: true, moss: true });
      branch([[-30, 132], [8, 122], [34, 102], [52, 92]], 3.6, 1.2, 117, { drape: true, moss: true });
      branch([[64, 98], [36, 86], [12, 88]], 2.6, 0.9, 119, { drape: true, moss: true });
      branch([[724, 70], [752, 54], [772, 40]], 2.8, 0.9, 121, { drape: true });
      branch([[786, 118], [760, 108], [742, 92]], 2.8, 0.9, 123, { drape: true, moss: true });
      branch([[786, 44], [804, 34], [818, 22]], 3.0, 1.0, 125, { drape: true });

      // ---- long hanging moss / vine drapes from the top edge and the major limbs
      for (let k = 0; k < 70; k++) {
        const bx = -170 + hs(k, 1, 201) * 980, top = hs(k, 2, 203) > 0.55 ? -60 + hs(k, 3, 205) * 14 : 14 + hs(k, 3, 205) * 95;
        const len = 12 + Math.floor(hs(k, 4, 207) * 52);
        const bright = hs(k, 5, 209) > 0.5;
        // gentle curve of hanging moss (drawn as chained drooping strands)
        for (let i = 0; i < len; i++) {
          const yy = top + i, sway = Math.sin(i * 0.12 + k) * 2.2 * (i / len), xx = bx + sway;
          const lv = (bright ? 3.2 : 1.9) + 2.2 * (hs(k, i, 211) - 0.25) - 1.2 * (i / len) + (i === 0 ? 0.8 : 0);
          if (hs(k, i, 213) < 0.78) put(xx, yy, pick(C.MOSS, lv));
          if (hs(k, i, 215) < 0.30) put(xx + 1, yy, pick(C.MOSS, lv - 1.4));
        }
      }
      // ---- dark canopy clumps along the top edge (leave gaps of sky between them)
      const CL = [[-150, 10, 80, 60], [-40, -6, 70, 52], [60, 4, 56, 44], [196, -22, 54, 36], [388, -30, 66, 34], [470, -20, 46, 38], [560, -8, 70, 50], [668, -4, 74, 52], [780, 8, 78, 58]];
      for (const [cx, cy, rx, ry] of CL) {
        for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
          const dx = (x - cx) / rx, dy = (y - cy) / ry, q = dx * dx + dy * dy;
          const wob = fbm(x * 0.05 + cx * 0.1, y * 0.06, 301, 3) - 0.5;
          if (q + wob * 0.9 < 0.78) {
            const n = fbm(x * 0.16, y * 0.19, 303, 2), fleck = hs(x, y, 305);
            let lv = 1.15 + (n - 0.5) * 1.6 + (fleck - 0.5) * 0.9 - 0.5 * sstep(0.4, 1.1, dy);
            if (fleck > 0.90 && n > 0.5) lv += 1.0 - 0.7 * sstep(0.3, 1.0, q);  // faint moon-touched leaf tips
            put(x, y, lv > 1.9 ? pick(C.MOSS, lv - 1.0) : pick(C.SKY, lv));
          }
        }
      }
    }

    // ================================================================ 5. FAR REED BANK + FIREFLIES + DARK WATER UNDER THE HORIZON
    function paintFarShore() {
      for (let x = X0; x < X1; x++) {
        const top = 231 + 3.2 * Math.sin(x * 0.045 + 1.2) + 4.5 * (fbm(x * 0.03, 1.7, 401, 3) - 0.5) * 1.6;
        for (let y = Math.floor(top); y < Y1; y++) {
          const fy = y - top;
          let c;
          if (fy < 12) {
            const n = fbm(x * 0.22, y * 0.3, 403, 2), fl = hs(x, y, 405);
            const lv = 1.0 + (n - 0.5) * 1.5 + (fl - 0.5) * 0.8 + sstep(6, 0, fy) * 0.35;
            c = fl > 0.93 && n > 0.52 && fy < 6 ? pick(C.MOSS, 3.2 + fl * 2.0) : pick(C.BARK, lv);
          } else {
            // dark still water beyond the sprite plane's edge
            const n = fbm(x * 0.05, y * 0.16, 407, 2), fl = hs(x, y, 409);
            c = fl > 0.965 ? pick(C.MOSS, 3.0 + fl) : pick(C.WATER, 1.9 + (n - 0.5) * 1.3 - sstep(12, 40, fy) * 0.6);
          }
          put(x, y, c);
        }
        // reed blades poking above the far bank line
        const r = hs(x, 3, 411);
        if (r > 0.62) {
          const h = 3 + Math.floor(hs(x, 5, 413) * 8), bend = (hs(x, 7, 415) - 0.5) * 4;
          for (let i = 0; i < h; i++) put(x + bend * (i / h) * (i / h), top - i, pick(i > h * 0.6 ? C.MOSS : C.BARK, (i > h * 0.6 ? 2.6 : 1.7) + (hs(x, i, 417) - 0.5) * 1.2 + r * 1.3));
        }
      }
      // fireflies drifting over the far reeds and between the far trunks
      for (let k = 0; k < 34; k++) {
        const fx = -150 + hs(k, 1, 421) * 940, fy = 176 + hs(k, 2, 423) * 68;
        const big = hs(k, 3, 425) > 0.62;
        put(fx, fy, big ? C.MOON[6] : C.MOSS[9]);
        if (big) { put(fx - 1, fy, C.MOSS[8]); put(fx + 1, fy, C.MOSS[8]); put(fx, fy - 1, C.MOSS[8]); put(fx, fy + 1, C.MOSS[7]); }
      }
    }

    // ================================================================ paint order (back -> front)
    paintSky();
    paintFarForest();
    paintMoon();
    paintGiantTrees();
    paintFarShore();

    function sample(sx, sy) {
      const x = Math.floor(sx), y = Math.floor(sy);
      if (x < X0 || x >= X1 || y < Y0 || y >= Y1) return C.SKY[1];
      const v = cv.buf[(y - Y0) * W + (x - X0)] - 1;
      return v < 0 ? C.SKY[1] : v;
    }
    function rgb(idx) { return PAL[clamp(idx, 0, 63)]; }
    return { buf: cv.buf, X0, Y0, W, H, sample, rgb, PAL, C };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { PAL, C, build };
  else root.HutPaint = { PAL, C, build };
})(typeof globalThis !== 'undefined' ? globalThis : this);
