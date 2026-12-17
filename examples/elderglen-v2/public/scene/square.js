// Village Square — the hub of Elderglen under a huge ochre moon.
// Built with the Ink Studio pixel kit (S.pixel + S.pixelSize + K.pixel patterns), painted SpriteSurface backdrop & signs,
// baked lights (moon key + warm lantern/window pools + green cauldron glow).
(function (root) {
  function makeSquareScene(kit, G) {
    const { KIT: K, makeBuilder, makeSculpt } = kit;
    const { padPalette, ALL_IDS, lookOf, patrol } = G;
    const V = K.V, PIX = K.pixel, DEG = Math.PI / 180;

    // 34 environment swatches (0..33) + 30 cast swatches (34..63) = 64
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
      const B = makeBuilder(seed || 15, PAL), S = K.sculpt(makeSculpt(B));
      const SpriteSurface = kit.SpriteSurface || (typeof globalThis !== 'undefined' ? globalThis.SpriteSurface : undefined);
      const HK = 26;
      S.pixel = true; S.pixelSize(HK);
      // v2 prototype (S1): coarse splat budget. The legacy scene at its original density produced ~700k splats and a
      // ~24 s build; scaling every sculpt res by SPACING (like tavern.js does for mobile/detail) brings it to a few
      // seconds and keeps 60 fps. Override with scene.build(seed, { spacing: 1 }) for the legacy density.
      const SPACING = opts.spacing != null ? +opts.spacing : 3.6;
      let spacingOn = SPACING !== 1;   // disabled while the cast is sculpted so actors keep their authored density
      if (spacingOn) for (const [fn, oi] of [['box', 3], ['ball', 3], ['lathe', 4], ['tube', 4], ['torus', 4]]) {
        const orig = S[fn].bind(S);
        S[fn] = (...a) => { const o = a[oi] ? { ...a[oi] } : {}; o.res = (o.res !== undefined ? o.res : (S.res || 0.09)) * (spacingOn ? SPACING : 1); a[oi] = o; return orig(...a); };
      }
      // high-level sculpt builders take an options object: S.pine({at,h,w,tiers,mat,trunk,seed,res}), S.canopy({...res}), S.barrel, S.crate, S.facet
      if (spacingOn) for (const fn of ['pine', 'canopy', 'barrel', 'crate', 'facet']) {
        if (typeof S[fn] !== 'function') continue;
        const orig = S[fn].bind(S);
        S[fn] = (...a) => { if (a[0] && typeof a[0] === 'object') { const o = { ...a[0] }; o.res = (o.res !== undefined ? o.res : 0.09) * (spacingOn ? SPACING : 1); a[0] = o; } return orig(...a); };
      }
      S.sun = V.norm([0.25, 0.8, 0.5]); S.sunK = 0.07; S.amb = 0.095; S.sky = 0.065; S.aoK = 0.26;

      const hs = (i, j, k) => { const v = Math.sin(i * 127.1 + j * 311.7 + (k || 0) * 74.7) * 43758.5453; return v - Math.floor(v); };
      const near = (x, y, z, list) => { let best = 9; for (const l of list) { const d = Math.hypot(x - l[0], y - l[1], z - l[2]) / l[3]; if (d < best) best = d; } return best; };

      // ---------------------------------------------------------------- ramps
      const STONE_W = [0, 1, 2, 9, 10, 11, 12, 13, 14];
      const STONE_C = [0, 1, 2, 3, 3, 4, 5, 6];
      const WOOD_W = [0, 1, 8, 9, 10, 11, 12, 13, 14];
      const ROOF = [0, 1, 2, 2, 3, 4, 4, 5];
      const THATCH = [0, 1, 8, 9, 10, 11, 12, 13];
      const COBBLE = [0, 1, 8, 9, 10, 11, 12, 13, 14];
      const GRASS = [0, 1, 29, 30, 31];
      const PINE_R = [0, 1, 29, 30, 30, 31];
      const LEAF_R = [0, 1, 29, 30, 31, 32];
      const PLASTER = [0, 1, 2, 9, 10, 11, 12, 13, 14, 33];
      const IRON = [0, 1, 2, 2, 3, 4, 8, 9];
      const PEWTER = [0, 1, 8, 9, 10, 3, 4, 5];
      const BRASS = [8, 9, 10, 11, 15, 16, 17];
      const GOLD = [10, 11, 15, 16, 17, 28];
      const RED = [0, 1, 8, 18, 19, 20, 21, 26];
      const GREEN = [0, 1, 29, 30, 31, 32, 33];
      const AMBER = [8, 9, 22, 23, 24, 25, 26, 27];
      const BONE = [1, 2, 9, 10, 11, 12, 13, 14, 33, 28];
      const SERP = [0, 1, 29, 30, 31, 31, 32, 33];

      // ---------------------------------------------------------------- lights
      const L = (p, r, s, sh) => S.lights.push({ p, r, s, sh: !!sh });
      L([0, 10, -17], 26, 0.16);                 // moon key (broad cool fill)
      L([-5.55, 2.15, 0.15], 6.4, 1.5);          // tavern door lantern & windows
      L([-7.4, 3.5, -1.0], 4.0, 0.75);           // tavern upper windows
      L([5.15, 2.15, 0.15], 5.4, 1.3);           // stables lantern
      L([0.4, 2.45, 0.85], 4.8, 1.15);           // well lantern
      L([-3.1, 2.35, 2.55], 4.8, 1.2);            // market stall A lantern
      L([3.55, 2.35, 1.35], 4.8, 1.2);            // market stall B lantern
      L([-0.95, 1.7, -5.2], 4.4, 1.1);            // herbalist cauldron (green rf zone)
      L([-3.7, 1.25, -4.95], 3.0, 0.8);          // herbalist porch lantern
      L([2.9, 5.6, -11.4], 5.5, 0.7);            // castle gate spill
      L([-9.5, 2.45, 3.35], 5.4, 1.3);           // left lamp post
      L([9.2, 2.45, 2.65], 5.4, 1.3);            // right lamp post
      L([-1.7, 2.55, -4.55], 5.2, 1.2);          // north lamp post
      L([7.6, 2.55, -4.35], 5.2, 1.2);           // north-east lamp post by the forest road
      L([-5.6, 2.35, 3.75], 5.0, 1.15);          // west lamp post

      // ---------------------------------------------------------------- zones
      const GZONE = [[-0.95, 1.3, -5.2, 3.4]];    // emerald glow from the herbalist cauldron
      const isGreen = (x, y, z) => near(x, y, z, GZONE) < 1;

      // ---------------------------------------------------------------- materials
      const rfG = (warm, cool) => (x, y, z) => isGreen(x, y, z) ? GREEN : (cool && near(x, y, z, [[2.5, 3.5, -13.5, 6.5]]) < 1 ? cool : warm);
      const wallStone = Object.assign(PIX.masonry({ r: STONE_W, joint: 2, stone: [12, 6], vary: 0.3, seed: 7 }), { rf: rfG(STONE_W) });
      const cobble = PIX.masonry({ r: COBBLE, joint: 1, stone: [6, 4], vary: 0.5, seed: 41 });
      const cragStone = PIX.masonry({ r: STONE_C, joint: 2, stone: [22, 7], vary: 0.45, seed: 57 });
      const roofTiles = PIX.tiles({ r: ROOF, tile: [6, 5], seed: 13 });
      const thatchMat = PIX.thatch({ r: THATCH, course: 6, bundle: 2, droop: 2, seed: 31 });
      const woodH = PIX.planks({ r: WOOD_W, width: 8, along: 'x', seed: 11 });
      const woodV = PIX.planks({ r: WOOD_W, width: 8, along: 'y', seed: 17 });
      const plaster = { r: PLASTER, mod: (x, y, z) => 0.1 * (Math.sin(x * 7.3 + y * 3.1) + Math.sin(z * 9.1)) };
      const turf = PIX.lawn({ r: GRASS, tufts: 0.24, cell: 6, patch: 2.2, flowers: [[33, 0.004], [31, 0.004]], seed: 51 });
      const oak = { r: WOOD_W }, oakDark = { r: [0, 1, 8, 9, 10, 11, 12] };
      const iron = { r: IRON }, brass = { r: BRASS }, gold = { r: GOLD }, pewter = { r: PEWTER };
      const red = { r: RED }, bone = { r: BONE }, glassG = { r: GREEN }, glassA = { r: AMBER };
      const EM_DEEP = { r: [23], em: true }, EM_ORANGE = { r: [24], em: true }, EM_AMBER = { r: [26], em: true }, EM_GOLD = { r: [27], em: true }, EM_CORE = { r: [28], em: true }, EM_SPIRIT = { r: [32], em: true };

      // local -> world helper for yawed buildings (front faces local +Z)
      const P = (cx, cz, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return (dx, dy, dz) => [cx + dx * c + dz * s, dy, cz - dx * s + dz * c]; };
      const AX = yaw => B.frame(yaw, 0, 0);
      const faceAx = (yaw, W) => [W * Math.cos(yaw), 0, -W * Math.sin(yaw)];

      // ================================================================
      //  PAINTED ART: sky backdrop, warm windows, doors, signs
      // ================================================================
      const atlas = SpriteSurface ? SpriteSurface.make(1024) : null;
      const col = i => ENV[i];
      const FONT = { G: ['111', '100', '101', '101', '111'], I: ['111', '010', '010', '010', '111'], L: ['100', '100', '100', '100', '111'], D: ['110', '101', '101', '101', '110'], E: ['111', '100', '110', '100', '111'], R: ['110', '101', '110', '101', '101'], A: ['010', '101', '111', '101', '101'], M: ['101', '111', '111', '101', '101'], T: ['111', '010', '010', '010', '010'], H: ['101', '101', '111', '101', '101'], F: ['111', '100', '110', '100', '100'], O: ['010', '101', '101', '101', '010'], S: ['111', '100', '111', '001', '111'] };

      // ---- 640x360 night sky that projects exactly onto the 640x360 art frame behind the world (plane at z=-26)
      const SKYW = 640, SKYH = 360;
      const sky = atlas ? atlas.reserve(SKYW, SKYH, (x, y) => {
        const bay = ((x + (y >> 1)) & 1) ? 0.24 : -0.24;
        const horizon = 170;
        const v = Math.max(0, Math.min(1, y / horizon));
        const f = hs(Math.floor(x / 2), Math.floor(y / 2), 3) * 0.35 + bay * 0.6;
        // smooth banded night sky: ink -> indigo -> navy -> slate at the horizon
        const g = v * 3.6 + f;
        let c = g < 1 ? (bay > 0 ? 1 : 0) : g < 2 ? (bay > 0 ? 2 : 1) : g < 2.8 ? (bay > 0 ? 3 : 2) : g < 3.5 ? (bay > 0 ? 4 : 3) : (bay > 0 ? 5 : 4);
        // wispy cloud streaks (only lighter/darker by one step, no black blobs)
        const cl = Math.sin(x * 0.012 + y * 0.028) * 0.6 + Math.sin(x * 0.026 - y * 0.042 + 1.3) * 0.4 + Math.sin(y * 0.075 + x * 0.004) * 0.35;
        if (y < 150) {
          if (cl > 0.55) c = g < 2.2 ? 2 : (f > 0.05 ? 4 : 3);
          else if (cl > 0.32) c = g < 2.2 ? 1 : (bay > 0 ? 3 : 2);
          else if (cl < -0.98 && y < 118) c = g < 2.2 ? 1 : 2;
        }
        // stars
        if (y < 140) {
          const sx = Math.floor(hs(Math.floor(x / 3), Math.floor(y / 3), 11) * 997);
          if ((x % 3) === (sx % 3) && (y % 3) === ((sx >> 3) % 3) && hs(Math.floor(x / 3), Math.floor(y / 3), 17) > 0.925) c = sx % 5 === 0 ? 7 : (sx % 3 === 0 ? 6 : 5);
          if (x === 118 && y === 44) c = 7; if (x === 512 && y === 88) c = 7; if (x === 214 && y === 96) c = 7; if (x === 70 && y === 120) c = 6; if (x === 300 && y === 28) c = 7;
        }
        // the huge ochre moon (centre 396, 82, r 54) with dithered shading, maria and a tight halo
        const mx = x - 396, my = y - 82, mr = Math.hypot(mx, my);
        if (mr < 68 && mr >= 52) {
          const dens = (1 - (mr - 52) / 16);
          if (hs(x, Math.floor(y / 2), 23) < dens * 0.34) c = mr < 59 ? 15 : 3;
        }
        if (mr < 54) {
          const lit = (-mx * 0.5 - my * 0.86) / 56;
          const maria = Math.sin(x * 0.12 + 1.2) * Math.sin(y * 0.14) + Math.sin((x - y) * 0.07) * 0.6 + Math.sin((x + y) * 0.045) * 0.4;
          const th = (lit + 0.6) * 4.0 + f * 0.8 - (maria > 0.55 ? 0.8 : 0);
          c = th > 3.15 ? 28 : th > 2.4 ? 27 : th > 1.7 ? 26 : th > 1.02 ? 25 : th > 0.52 ? 16 : 11;
          if (maria > 0.8 && th > 1.15) c = th > 2.1 ? 25 : 24;
          if (mr > 51.5) c = (-mx - my) > 6 ? 17 : 15;
        }
        // thin cloud wisps across the lower moon
        if (mr < 72 && y > 106 && y < 132 && cl > 0.3) { const t = (cl - 0.3) * 3 + f * 0.4; c = t > 0.9 ? 4 : 3; if (t > 1.35) c = 5; }
        // distant hills and pine ridges near the horizon
        if (y > 118) {
          const ridge = 138 + Math.sin(x * 0.02 + 0.6) * 8 + Math.sin(x * 0.055) * 4 + Math.sin(x * 0.13 + 2) * 2;
          const ridge2 = 152 + Math.sin(x * 0.015 + 2.2) * 7 + Math.sin(x * 0.04 + 1) * 3;
          if (y > ridge && y <= ridge2) c = (bay > 0 ? 2 : 1);
          if (y > ridge2 - 6) {
            const tx = Math.floor(x / 5), tp = (x % 5) / 5, ph = 6 + hs(tx, 3, 31) * 11;
            const pineTop = 156 + hs(tx, 7, 31) * 8 - Math.abs(tp - 0.5) * 2 * ph;
            if (y > pineTop) c = hs(tx, Math.floor(y / 2), 37) > 0.8 ? 29 : 1;
          }
          if (y > 172) c = 1;
        }
        if (y > 180) c = 0;
        return col(c);
      }) : null;
      // plane at z=-26: 63.5 x 35.7 world, centred on the view ray (computed for cam target/dist/yaw/pitch/fov)
      if (sky) atlas.faceRegion([-33.12, -19.07, -26], [63.5, 0, 0], [0, 35.7, 0], sky, { id: 'sky' });

      // ---- warm lit window (20x26), reusable region + inline painter for larger faces
      const paintLitWindow = (ctx, x0, y0, w, h) => {
        const cx = x0 + w / 2, cy = y0 + h / 2;
        for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
          const px = x0 + xx, py = y0 + yy;
          // oak frame (2px) with sill
          if (xx < 2 || xx > w - 3 || yy < 2 || yy > h - 3) { ctx(px, py, (xx === 0 || yy === 0) ? 8 : (yy > h - 4 ? 13 : (hs(px, py, 203) > 0.5 ? 10 : 11))); continue; }
          // pane: warm glow strongest low-centre, clean 3-step bands with light dither
          const gx = (xx - w / 2) / (w / 2), gy = (yy - h / 2) / (h / 2);
          const d = Math.hypot(gx, gy * 0.85) + (yy > h * 0.62 ? -0.28 : 0);
          const bay = ((px + py) & 1) ? 0.16 : -0.16;
          const t = d + bay + (hs(px, py, 205) - 0.5) * 0.28;
          let c = t < 0.3 ? 28 : t < 0.58 ? 27 : t < 0.84 ? 26 : t < 1.05 ? 25 : 24;
          // sparse darker leading, a clean mullion cross
          if (xx === Math.floor(w / 2) || xx === Math.floor(w / 2) - 1) c = 9;
          if (yy === Math.floor(h / 2) || yy === Math.floor(h / 2) - 1) c = 9;
          if ((xx + yy) % 8 === 0 || ((xx - yy) % 8 + 8) % 8 === 0) if (hs(px, py, 207) > 0.55) c = 23;
          ctx(px, py, c);
        }
      };
      const litWin = atlas ? atlas.reserve(20, 26, (x, y) => {
        if (x < 1 || x > 18 || y < 1 || y > 24) return col(0);
        if (x < 2 || x > 17 || y < 2 || y > 23) return col(hs(x, y, 3) > 0.5 ? 11 : 10);
        const cx = 9.5, cy = 12.5, gx = (x - cx) / 8, gy = (y - cy) / 10;
        const d = Math.hypot(gx, gy * 0.85) + (y > 15 ? -0.28 : 0);
        const bay = ((x + y) & 1) ? 0.16 : -0.16;
        const t = d + bay + (hs(x, y, 205) - 0.5) * 0.26;
        let c = t < 0.3 ? 28 : t < 0.58 ? 27 : t < 0.84 ? 26 : t < 1.05 ? 25 : 24;
        if (x === 9 || x === 10) c = 9;
        if (y === 12 || y === 13) c = 9;
        if ((x + y) % 8 === 0 || ((x - y) % 8 + 8) % 8 === 0) if (hs(x, y, 207) > 0.5) c = 23;
        if (y === 24) return col(13);
        if (y === 23) return col(10);
        return col(c);
      }) : null;

      // ================================================================
      //  GROUND, PLAZA, CAUSEWAY
      // ================================================================
      S.box([0, -0.25, -2.0], [22, 0.25, 12.5], turf, { res: 0.14, rd: 0.02, tag: 'ground' });
      // cobbled plaza disc
      S.lathe([0.2, 0, 0.4], 0.09, t => 7.15 * (1 - t * 0.015), Object.assign({}, cobble, { rf: (x, y, z) => isGreen(x, y, z) ? GREEN : COBBLE }), { res: 0.072, tag: 'plaza' });
      // stone kerb ring (low blocks around the plaza)
      for (let i = 0; i < 44; i++) {
        const a = i / 44 * Math.PI * 2, px = 0.2 + Math.cos(a) * 7.32, pz = 0.4 + Math.sin(a) * 7.32 * 0.86;
        S.box([px, 0.1, pz], [0.24, 0.1, 0.14], Object.assign({}, cobble, { rf: (x, y, z) => isGreen(x, y, z) ? GREEN : COBBLE }), { res: 0.07, ax: B.frame(-a, 0, 0), tag: 'plaza' });
      }
      // cobbled causeway to the castle crag
      for (let r = 0; r < 11; r++) {
        const zz = -6.9 - r * 0.62, hw = 1.5 - r * 0.03;
        S.box([2.2 - r * 0.07, 0.07 + r * 0.015, zz], [hw, 0.09, 0.3], Object.assign({}, cobble, { rf: (x, y, z) => COBBLE }), { res: 0.075, rd: 0.02, tag: 'causeway' });
      }

      // ================================================================
      //  THE WELL (plaza centre)
      // ================================================================
      const WX = 0.4, WZ = 0.7;
      const wellStone = Object.assign({}, cobble, { rf: (x, y, z) => COBBLE });
      S.lathe([WX, 0, WZ], 0.92, t => 0.98 + 0.03 * Math.sin(t * 3.1), wellStone, { res: 0.05, rd: 0.03, tag: 'well' });
      S.lathe([WX, 0, WZ], 0.985, t => t < 0.55 ? 1.06 : 0.86, wellStone, { res: 0.05, rd: 0.03, tag: 'well' });
      S.lathe([WX, 0.86, WZ], 0.06, t => 0.86 - t * 0.06, { r: [0, 1, 2, 3, 4] }, { res: 0.05, tag: 'well' });
      S.lathe([WX, 0.55, WZ], 0.05, 0.7, { r: [0, 1, 2, 3, 4, 5] }, { res: 0.05, ghost: true, tag: 'well-water' });
      // oak posts, windlass, bucket, little tiled roof
      for (const s of [-1, 1]) { S.box([WX + s * 1.02, 1.55, WZ], [0.085, 0.72, 0.085], oakDark, { res: 0.04, tag: 'well' }); }
      S.box([WX, 2.22, WZ], [1.16, 0.075, 0.075], oak, { res: 0.04, tag: 'well' });
      S.tube([[WX - 0.92, 1.82, WZ], [WX + 0.92, 1.82, WZ]], 0.06, 0.06, oak, { res: 0.036, tag: 'well' });
      S.box([WX + 1.08, 1.82, WZ + 0.16], [0.03, 0.14, 0.03], oakDark, { res: 0.032 }); S.box([WX + 1.08, 1.9, WZ + 0.28], [0.03, 0.03, 0.14], oakDark, { res: 0.032 });
      S.tube([[WX + 0.12, 1.8, WZ + 0.05], [WX + 0.12, 1.26, WZ + 0.05]], 0.022, 0.022, bone, { res: 0.024, ghost: true });
      S.lathe([WX + 0.12, 1.04, WZ + 0.05], 0.22, t => 0.14 - t * 0.025, woodV, { res: 0.03, tag: 'well' });
      S.torus([WX + 0.12, 1.26, WZ + 0.05], 0.145, 0.018, iron, { res: 0.024 });
      for (const s of [-1, 1]) S.box([WX + s * 0.56, 2.63, WZ], [0.72, 0.06, 0.76], roofTiles, { res: 0.05, ax: B.frame(0, 0, -s * 0.66), tag: 'well-roof' });
      S.box([WX, 2.98, WZ], [0.085, 0.07, 0.8], oakDark, { res: 0.04, tag: 'well-roof' });
      S.box([WX, 2.28, WZ], [1.0, 0.045, 0.05], oakDark, { res: 0.036 });
      // little lantern hanging from the well beam
      S.tube([[WX - 0.55, 2.22, WZ], [WX - 0.55, 2.04, WZ]], 0.016, 0.016, iron, { res: 0.02, ghost: true });
      S.box([WX - 0.55, 1.95, WZ], [0.085, 0.1, 0.085], EM_GOLD, { res: 0.024, ghost: true, objectId: 'lantern-flame' });
      S.box([WX - 0.55, 1.95, WZ], [0.045, 0.07, 0.045], EM_CORE, { res: 0.024, ghost: true, objectId: 'lantern-flame' });
      S.box([WX - 0.55, 2.08, WZ], [0.11, 0.03, 0.11], iron, { res: 0.03 }); S.box([WX - 0.55, 1.83, WZ], [0.11, 0.025, 0.11], iron, { res: 0.03 });
      // stone steps & moss at the foot
      S.box([WX - 0.9, 0.11, WZ + 1.02], [0.42, 0.11, 0.3], wellStone, { res: 0.05, rd: 0.03, tag: 'well' });
      for (let i = 0; i < 6; i++) S.ball([WX + Math.cos(i * 1.1) * 1.05, 0.14, WZ + Math.sin(i * 1.1) * 1.05], [0.16, 0.09, 0.14], { r: [29, 30, 31] }, { res: 0.04 });

      // ================================================================
      //  THE GILDED RAM (tavern, front-left)
      // ================================================================
      const TX = -6.35, TZ = -1.9, TYAW = 0.46, Tp = P(TX, TZ, TYAW), Tax = AX(TYAW);
      {
        // stone ground floor
        S.box(Tp(0, 1.3, 0), [2.35, 1.3, 1.9], wallStone, { res: 0.06, rd: 0.03, ax: Tax, tag: 'tavern' });
        for (const sx of [-1, 1]) for (let b = 0; b < 5; b++) S.box(Tp(sx * 2.3, 0.32 + b * 0.48, 1.92), [0.15, 0.2, 0.06], Object.assign({}, cobble, { rf: () => STONE_W }), { res: 0.045, ax: Tax, tag: 'tavern' });
        S.box(Tp(0, 0.16, 0.06), [2.46, 0.16, 2.0], wallStone, { res: 0.06, rd: 0.03, ax: Tax, tag: 'tavern' });
        // jettied upper storey box (its front face is a painted plaster-and-timber panel)
        S.box(Tp(0, 3.66, 0.08), [2.5, 1.05, 1.98], plaster, { res: 0.06, rd: 0.03, ax: Tax, tag: 'tavern' });
        S.box(Tp(0, 2.62, 2.14), [2.6, 0.1, 0.14], woodH, { res: 0.045, ax: Tax, tag: 'tavern-beam' });
        // steep slate roof: two slopes meeting at the ridge
        for (const sd of [-1, 1]) S.box(Tp(sd * 1.275, 5.7, -0.08), [1.76, 0.085, 2.24], roofTiles, { res: 0.06, ax: B.frame(TYAW, 0, -sd * 0.755), tag: 'tavern-roof' });
        S.box(Tp(0, 6.9, -0.08), [0.16, 0.1, 2.26], oakDark, { res: 0.045, ax: Tax, tag: 'tavern-roof' });
        // chimney stack
        S.box(Tp(1.5, 6.25, -1.0), [0.32, 0.7, 0.32], wallStone, { res: 0.055, ax: Tax, tag: 'tavern' });
        S.box(Tp(1.5, 6.99, -1.0), [0.4, 0.085, 0.4], Object.assign({}, cobble, { rf: () => STONE_W }), { res: 0.045, ax: Tax, tag: 'tavern' });
        // ---- painted upper front: plaster panels, oak frame, three lit windows with shutters (130x55 px = 5.0 x 2.115 world)
        const upReg = atlas ? atlas.reserve(130, 55, (x, y) => {
          const bay = ((x + (y >> 1)) & 1) ? 0.2 : -0.2;
          const l = 0.58 + 0.2 * Math.sin(x * 0.07 + 0.6) + 0.08 * Math.sin(y * 0.21) + bay * 0.7 + (hs(x, y, 211) - 0.5) * 0.1 - (y > 44 ? 0.1 : 0);
          let c = l < 0.34 ? 11 : l < 0.54 ? 12 : l < 0.74 ? 13 : l < 0.9 ? 14 : 33;
          // diagonal braces in the outer bays
          if ((Math.abs((x - 5) - (50 - y)) < 2.2 && x < 30) || (Math.abs((125 - x) - (50 - y)) < 2.2 && x > 100)) c = hs(x, y, 212) > 0.45 ? 9 : 8;
          // timber frame: sill, top plate, corner posts, two main posts
          if (y < 4 || y > 50) c = hs(x, Math.floor(y / 2), 213) > 0.5 ? 10 : 9;
          if (x < 4 || x > 125) c = hs(y, Math.floor(x / 2), 214) > 0.5 ? 9 : 8;
          if ((x >= 45 && x <= 49) || (x >= 81 && x <= 85)) c = hs(y, x, 215) > 0.5 ? 9 : 8;
          // dark line under the top plate
          if (y === 4 || y === 50) c = 8;
          return col(c);
        }) : null;
        const upOrigin = Tp(-2.5, 2.6, 2.2), upRight = faceAx(TYAW, 5.0);
        if (upReg) atlas.faceRegion(upOrigin, upRight, [0, 55 / HK, 0], upReg, { id: 'tavern-upper' });
        // windows + shutters are painted onto an overlay? No — reserve a separate transparent overlay? Simpler: windows are individual lit faces in front of the upper panel.
        if (litWin) {
          const tc = Math.cos(TYAW), ts = Math.sin(TYAW);
          for (const [lx, id] of [[-1.62, 'tvw3'], [0.0, 'tvw4'], [1.62, 'tvw5']]) {
            const ww = 22 / HK, hh = 29 / HK, o = Tp(lx - ww / 2, 3.08, 2.27);
            atlas.faceRegion(o, [ww * tc, 0, -ww * ts], [0, hh, 0], litWin, { id });
            for (const sd of [-1, 1]) S.box(Tp(lx + sd * (ww / 2 + 0.12), 3.08 + hh / 2, 2.26), [0.11, hh / 2 + 0.03, 0.035], red, { res: 0.034, ax: Tax, tag: 'tavern-shutter' });
            S.box(Tp(lx, 3.06, 2.27), [ww / 2 + 0.17, 0.05, 0.07], oak, { res: 0.034, ax: Tax });
          }
        }
        // ---- painted gable: plaster triangle with bargeboards, king post and a round attic window (130x56 px = 5.0 x 2.154 world)
        const gbReg = atlas ? atlas.reserve(130, 56, (x, y) => {
          const yy = (55.5 - y) / 26;                     // world units above y=4.70
          const hw = 2.5 * (1 - yy / 2.2);
          const dx = Math.abs(x - 64.5) / HK;
          if (dx > hw) return undefined;
          const edge = (hw - dx) * HK;
          // bargeboards along the slopes
          if (edge < 2.6) return col(y < 2 ? 10 : (edge < 1.1 ? 8 : 9));
          const bay = ((x + (y >> 1)) & 1) ? 0.2 : -0.2;
          const l = 0.56 + 0.18 * Math.sin(x * 0.075 + 0.6) + 0.08 * Math.sin(y * 0.23) + bay * 0.7 + (hs(x, y, 221) - 0.5) * 0.1;
          let c = l < 0.34 ? 11 : l < 0.54 ? 12 : l < 0.74 ? 13 : l < 0.9 ? 14 : 33;
          // king post + collar beam + curved braces
          if (Math.abs(x - 64.5) < 2.6 && y > 6) c = hs(y, 3, 222) > 0.5 ? 9 : 8;
          if (Math.abs(y - 30) < 2.4 && edge > 6) c = hs(x, 5, 223) > 0.5 ? 9 : 8;
          // round attic window
          const rr = Math.hypot(x - 64.5, y - 34);
          if (rr < 9.5) {
            if (rr > 7.4) c = rr > 8.4 ? 8 : 10;
            else c = rr < 4 ? (bay > 0 ? 28 : 27) : (bay > 0 ? 27 : 26);
            if (rr < 7.4 && (Math.abs(x - 64.5) < 1 || Math.abs(y - 34) < 1)) c = 9;
          }
          return col(c);
        }) : null;
        if (gbReg) atlas.faceRegion(Tp(-2.5, 4.70, 2.2), upRight, [0, 56 / HK, 0], gbReg, { id: 'tavern-gable' });

        // ---- ground floor painted faces: door, windows
        const faceFront = (lx, y0, w, h, lz) => { const o = Tp(lx - w / 2, y0, lz); const rw = faceAx(TYAW, w); return { origin: o, right: rw, up: [0, h, 0] }; };
        const doorReg = atlas ? atlas.reserve(38, 64, (x, y) => {
          const cx = 18.5, hw = 14, spring = 18;
          const halfAt = yy => yy < spring ? Math.max(0, hw * Math.sqrt(Math.max(0, 1 - ((spring - yy) / (spring + 2)) ** 2))) : hw;
          const inArch = y >= 3 && y <= 61 && Math.abs(x - cx) <= halfAt(y);
          if (!inArch) return col(Math.min(x, 37 - x, y) < 2 ? 1 : (hs(x, y, 61) > 0.55 ? 5 : 4));
          if (Math.abs(x - cx) > halfAt(y) - 3 || y < 7) return col(Math.abs(Math.abs(x - cx) - (halfAt(y) - 3.4)) < 1.3 ? 6 : 4);
          const g = Math.floor((x - cx + 13) / 6.5); let c = hs(g, 5, 62) > 0.5 ? (hs(x, Math.floor(y / 4), 63) > 0.6 ? 10 : 9) : (hs(x, Math.floor(y / 5), 64) > 0.55 ? 12 : 11);
          if ((x - cx + 13) % 6.5 === 0) c = 8;
          for (const yy of [24, 44, 56]) if (Math.abs(y - yy) < 2 && Math.abs(x - cx) < 13) c = hs(x, y, 65) > 0.4 ? 3 : 2;
          const rr = Math.hypot(x - (cx + 7), y - 40); if (Math.abs(rr - 3.2) < 1.1) c = 16;
          if (y >= 60) c = hs(x, y, 66) > 0.35 ? 27 : 26;
          return col(c);
        }) : null;
        if (doorReg) { const f = faceFront(-0.45, 0.12, 38 / HK, 64 / HK, 2.06); atlas.faceRegion(f.origin, f.right, f.up, doorReg, { id: 'tavern-door' }); }
        if (litWin) {
          for (const [lx, ww, hh, id] of [[-1.78, 0.92, 1.32, 'tvw1'], [1.45, 1.0, 1.32, 'tvw2']]) {
            const f = faceFront(lx, 1.02, ww, hh, 2.06); atlas.faceRegion(f.origin, f.right, f.up, litWin, { id });
            S.box(Tp(lx, 1.02 + hh + 0.07, 2.05), [ww / 2 + 0.14, 0.06, 0.07], oakDark, { res: 0.034, ax: Tax });
            S.box(Tp(lx, 0.98, 2.08), [ww / 2 + 0.18, 0.06, 0.1], oak, { res: 0.034, ax: Tax });
            for (const sd of [-1, 1]) S.box(Tp(lx + sd * (ww / 2 + 0.17), 1.02 + hh / 2, 2.06), [0.14, hh / 2 + 0.02, 0.035], red, { res: 0.034, ax: Tax, ghost: true });
          }
        }
        // little roof over the door
        for (const sd of [-1, 1]) S.box(Tp(-0.45 + sd * 0.48, 2.66, 2.26), [0.54, 0.055, 0.3], roofTiles, { res: 0.045, ax: B.frame(TYAW, 0, -sd * 0.62) });
        // hanging lantern by the door
        S.box(Tp(0.55, 2.4, 2.2), [0.03, 0.03, 0.2], iron, { res: 0.03, ax: Tax });
        S.box(Tp(0.55, 2.28, 2.34), [0.016, 0.1, 0.016], iron, { res: 0.028, ghost: true });
        S.box(Tp(0.55, 2.1, 2.34), [0.1, 0.11, 0.1], EM_GOLD, { res: 0.03, ghost: true, objectId: 'lantern-flame' });
        S.box(Tp(0.55, 2.1, 2.34), [0.05, 0.08, 0.05], EM_CORE, { res: 0.03, ghost: true, objectId: 'lantern-flame' });
        S.box(Tp(0.55, 2.24, 2.34), [0.125, 0.03, 0.125], iron, { res: 0.034, ax: Tax }); S.box(Tp(0.55, 1.96, 2.34), [0.125, 0.025, 0.125], iron, { res: 0.034, ax: Tax });
        // hanging inn sign on an iron bracket at the right corner, facing the square
        const sgnC = Tp(2.95, 2.5, 2.2), syaw = 0.2;
        S.box(Tp(2.6, 3.34, 2.2), [0.52, 0.035, 0.035], iron, { res: 0.034, ax: Tax, tag: 'sign' });
        S.tube([Tp(3.0, 3.31, 2.22), Tp(3.0, 3.24, 2.22)], 0.02, 0.02, iron, { res: 0.026, ghost: true, tag: 'sign' });
        S.tube([Tp(2.95, 3.3, 2.22), [sgnC[0], 3.28, sgnC[2]]], 0.018, 0.018, iron, { res: 0.024, ghost: true, tag: 'sign' });
        // draw the emblem directly on the sign region: crimson shield, gold border, ram skull with curled horns
        const signPaint = (x, y) => {
          if (x < 1 || x > 38 || y < 1 || y > 38) return col(0);
          if (x < 3 || x > 36 || y < 3 || y > 36 || x === 4 || x === 35 || y === 4 || y === 35) return col(hs(x, y, 71) > 0.5 ? (x === 3 || y === 3 ? 12 : 10) : 11);
          const dx = x - 20, cy = 17;
          const hw = y < 5 || y > 34 ? -1 : (y <= cy + 1 ? 15 : 15 * (1 - Math.pow((y - (cy + 1)) / 17, 1.7)));
          if (hw < 0 || Math.abs(dx) > hw) return col(hs(x, y, 72) > 0.5 ? 9 : 8);
          if (Math.abs(dx) > hw - 2) return col(y < 14 ? (hs(x, y, 73) > 0.4 ? 17 : 16) : (hs(x, y, 74) > 0.5 ? 16 : 15));
          // horns
          for (const sd of [-1, 1]) { const hx = dx - sd * 8.5, hy = y - 13, hr = Math.hypot(hx, hy); if (hr > 2.4 && hr < 7 && Math.atan2(hy, hx * sd) > -2.4 && Math.atan2(hy, hx * sd) < 1.9) return col(Math.sin(hr * 1.9 + hy) > 0 ? (hr > 4.8 ? 17 : 16) : 15); }
          // skull + muzzle
          const fore = (dx * dx) / 26 + ((y - 12) * (y - 12)) / 28 < 1;
          const mw = y >= 14 && y < 28 ? 5.6 - (y - 14) * 0.22 : 0;
          if (fore || (mw > 0 && Math.abs(dx) < mw)) {
            const lit = 0.5 - dx * 0.05 + (16 - y) * 0.03 + (hs(x, y, 75) - 0.5) * 0.2;
            let c = lit > 0.72 ? 28 : lit > 0.54 ? 17 : lit > 0.38 ? 16 : 15;
            for (const sd of [-1, 1]) { const ex = dx - sd * 3.6, ey = y - 13; if (ex * ex / 3.4 + ey * ey / 2.4 < 1) c = 8; }
            if (Math.abs(dx) < 1 && y > 15 && y < 24) c = 11;
            if (y >= 24 && y <= 27 && Math.abs(dx) < 3) c = (x + y) % 2 ? 33 : 8;
            return col(c);
          }
          return col(hs(x, y, 76) > 0.45 ? 19 : 18);
        };
        const signFinal = atlas ? atlas.reserve(40, 40, signPaint) : null;
        if (signFinal) atlas.faceRegion([sgnC[0] - Math.cos(syaw) * 0.77, 2.5 - 0.77, sgnC[2] + Math.sin(syaw) * 0.77], [1.54 * Math.cos(syaw), 0, -1.54 * Math.sin(syaw)], [0, 1.54, 0], signFinal, { id: 'inn-sign' });
        S.box(Tp(2.95, 3.3, 2.2), [0.78, 0.03, 0.03], oakDark, { res: 0.034, ax: B.frame(TYAW + syaw, 0, 0), tag: 'sign' });
        // barrels & crates outside the tavern, a bench under the window
        const barrel = (at, h, r, sd) => { S.barrel({ at, h, r, mat: Object.assign(PIX.planks({ r: WOOD_W, width: 3, along: 'y', seed: sd }), { rf: rfG(WOOD_W) }), hoop: iron, lid: oakDark }); };
        barrel(Tp(1.25, 0, 2.55), 1.05, 0.44, 81); barrel(Tp(1.98, 0, 2.35), 0.92, 0.4, 82);
        S.crate({ at: Tp(-2.0, 0, 2.5), size: [0.3, 0.28, 0.28], mat: Object.assign(PIX.planks({ r: WOOD_W, width: 4, along: 'x', seed: 83 }), { rf: rfG(WOOD_W) }), edge: oakDark });
        S.box(Tp(-1.05, 0.44, 2.42), [0.8, 0.05, 0.17], woodH, { res: 0.04, ax: Tax, tag: 'bench' });
        for (const sx of [-1, 1]) S.box(Tp(-1.05 + sx * 0.66, 0.21, 2.42), [0.06, 0.21, 0.15], oakDark, { res: 0.04, ax: Tax });
      }

      // ================================================================
      //  THE STABLES (front-right)
      // ================================================================
      const SX2 = 5.95, SZ2 = -1.75, SYAW = -0.46, Sp = P(SX2, SZ2, SYAW), Sax = AX(SYAW);
      {
        const plankMat = Object.assign(PIX.planks({ r: WOOD_W, width: 7, along: 'x', seed: 91 }), { rf: rfG(WOOD_W) });
        // stone plinth + timber hall
        S.box(Sp(0, 0.34, 0), [2.2, 0.34, 1.75], wallStone, { res: 0.06, rd: 0.03, ax: Sax, tag: 'stables' });
        S.box(Sp(0, 1.75, 0), [2.08, 1.1, 1.64], plankMat, { res: 0.06, rd: 0.025, ax: Sax, tag: 'stables' });
        // corner and bay posts
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) S.box(Sp(sx * 2.02, 1.75, sz * 1.58), [0.1, 1.12, 0.1], oakDark, { res: 0.042, ax: Sax, tag: 'stables-frame' });
        for (const sx of [-1.85, -0.55, 0.55, 1.85]) S.box(Sp(sx, 1.75, 1.68), [0.085, 1.1, 0.085], oakDark, { res: 0.04, ax: Sax, tag: 'stables-frame' });
        S.box(Sp(0, 2.82, 1.68), [2.2, 0.1, 0.1], oakDark, { res: 0.042, ax: Sax, tag: 'stables-frame' });
        // gambrel roof, ridge along local X
        for (const sd of [-1, 1]) {
          S.box(Sp(0, 3.68, sd * 0.95), [2.3, 0.085, 1.05], thatchMat, { res: 0.06, ax: B.frame(SYAW, sd * 0.86, 0), tag: 'stables-roof' });
          S.box(Sp(0, 4.56, sd * 1.56), [2.3, 0.085, 0.72], thatchMat, { res: 0.06, ax: B.frame(SYAW, sd * 0.52, 0), tag: 'stables-roof' });
        }
        S.box(Sp(0, 5.02, 0), [2.32, 0.09, 0.12], oakDark, { res: 0.045, ax: Sax, tag: 'stables-roof' });
        // front gable boards + hayloft door + pulley
        [[2.08, 3.02], [1.5, 3.36], [0.95, 3.85], [0.42, 4.32]].forEach(([hw, cy]) => S.box(Sp(0, cy, 1.64), [hw, 0.17, 0.08], plankMat, { res: 0.048, ax: Sax, tag: 'stables' }));
        S.box(Sp(0, 3.62, 1.72), [0.52, 0.42, 0.06], { r: [0, 1, 2] }, { res: 0.042, ax: Sax, tag: 'hayloft' });
        for (const sx of [-1, 1]) S.box(Sp(sx * 0.56, 3.62, 1.75), [0.06, 0.48, 0.07], oakDark, { res: 0.036, ax: Sax });
        { const hay = Object.assign(PIX.planks({ r: [10, 11, 12, 13, 14, 15], width: 4, along: 'x', seed: 97 }), { rf: rfG(WOOD_W) }); S.box(Sp(-0.12, 3.34, 1.82), [0.32, 0.16, 0.14], hay, { res: 0.04, ax: Sax }); S.box(Sp(0.24, 3.32, 1.82), [0.25, 0.14, 0.14], hay, { res: 0.04, ax: Sax }); S.box(Sp(0.04, 3.56, 1.8), [0.24, 0.12, 0.13], hay, { res: 0.04, ax: B.frame(SYAW, 0, 0.12) }); }
        S.box(Sp(0, 4.24, 1.74), [0.05, 0.05, 0.34], oakDark, { res: 0.036, ax: Sax });
        S.tube([Sp(0, 4.24, 2.0), Sp(0, 3.7, 2.0)], 0.016, 0.016, bone, { res: 0.024, ghost: true });
        // big double doors (planks along y) with iron straps, slightly warm light leaking underneath
        S.box(Sp(0, 1.22, 1.7), [0.98, 1.02, 0.07], woodV, { res: 0.045, ax: Sax, tag: 'stables-door' });
        S.box(Sp(0, 1.22, 1.77), [0.035, 1.02, 0.035], oakDark, { res: 0.04, ax: Sax, ghost: true });
        for (const yy of [0.52, 1.22, 1.9]) for (const sx of [-1, 1]) S.box(Sp(sx * 0.5, yy, 1.78), [0.44, 0.045, 0.035], iron, { res: 0.036, ax: Sax, ghost: true });
        S.box(Sp(0, 0.21, 1.86), [0.86, 0.035, 0.02], { r: [25], em: true }, { res: 0.04, ghost: true });
        // small windows either side of the doors (reuse lit window region)
        if (litWin) for (const [sx, id] of [[-1.55, 'stw1'], [1.55, 'stw2']]) {
          const o = Sp(sx - 0.31, 1.72, 1.726), rw = faceAx(SYAW, 0.62);
          atlas.faceRegion(o, rw, [0, 0.8, 0], litWin, { id });
          S.box(Sp(sx, 2.52, 1.7), [0.42, 0.055, 0.05], oakDark, { res: 0.036, ax: Sax }); S.box(Sp(sx, 1.68, 1.72), [0.45, 0.055, 0.08], oak, { res: 0.036, ax: Sax });
        }
        // lantern by the door
        S.box(Sp(1.05, 2.42, 2.02), [0.03, 0.03, 0.22], iron, { res: 0.03, ax: Sax });
        S.box(Sp(1.05, 2.28, 2.16), [0.016, 0.1, 0.016], iron, { res: 0.028, ghost: true });
        S.box(Sp(1.05, 2.1, 2.16), [0.1, 0.11, 0.1], EM_GOLD, { res: 0.03, ghost: true, objectId: 'lantern-flame' });
        S.box(Sp(1.05, 2.1, 2.16), [0.05, 0.08, 0.05], EM_CORE, { res: 0.03, ghost: true, objectId: 'lantern-flame' });
        S.box(Sp(1.05, 2.24, 2.16), [0.125, 0.03, 0.125], iron, { res: 0.034, ax: Sax }); S.box(Sp(1.05, 1.96, 2.16), [0.125, 0.025, 0.125], iron, { res: 0.034, ax: Sax });
        // paddock fence on the right, hay bales & trough
        for (let k = 0; k < 6; k++) S.box(Sp(2.6 + k * 0.55, 0.55, 1.9 - k * 0.42), [0.065, 0.55, 0.065], { r: [8, 9, 10] }, { res: 0.04, ax: Sax, tag: 'fence' });
        for (const yy of [0.42, 0.82]) S.box(Sp(4.0, yy, 0.85), [1.55, 0.055, 0.045], oakDark, { res: 0.038, ax: B.frame(SYAW + 0.65, 0, 0), tag: 'fence' });
        S.crate({ at: Sp(2.35, 0, 2.35), size: [0.33, 0.26, 0.26], mat: Object.assign(PIX.planks({ r: [10, 11, 12, 13, 14], width: 4, along: 'x', seed: 93 }), { rf: rfG(WOOD_W) }), edge: oakDark });
        S.crate({ at: Sp(2.75, 0, 2.15), size: [0.28, 0.22, 0.24], mat: Object.assign(PIX.planks({ r: [10, 11, 12, 13, 14], width: 4, along: 'z', seed: 94 }), { rf: rfG(WOOD_W) }), edge: oakDark });
        S.box(Sp(3.35, 0.17, 1.25), [0.5, 0.15, 0.22], oakDark, { res: 0.045, ax: Sax, tag: 'trough' });
      }

      // ================================================================
      //  HERBALIST'S CROOKED SHACK (mid-left, between the tavern and the castle road)
      // ================================================================
      {
        const hx = -2.9, hz = -6.9;
        const mossThatch = [0, 1, 8, 9, 10, 11, 29, 30, 31];
        const leafM = { r: [0, 1, 29, 30, 31, 32, 33], rf: (x, y, z) => isGreen(x, y, z) ? [0, 1, 29, 30, 31, 32, 33] : [1, 29, 30, 31, 32, 33] };
        // round stone footing + wattle walls, slightly swaying
        S.lathe([hx, 0, hz], 1.15, t => 1.5 - t * 0.14, Object.assign({}, cobble, { rf: (x, y, z) => isGreen(x, y, z) ? GREEN : STONE_W }), { res: 0.06, rd: 0.03, tag: 'shack' });
        S.lathe([hx, 1.15, hz], 1.3, t => (1.4 - t * 0.16) * (1 + 0.03 * Math.sin(t * 9)), Object.assign(PIX.planks({ r: WOOD_W, width: 5, along: 'y', seed: 101 }), { rf: rfG(WOOD_W) }), { res: 0.06, tag: 'shack' });
        // leaning mossy thatch roof tower
        S.lathe([hx, 2.2, hz], 4.1, t => 1.92 * (1 - t * 0.82) + 0.07 * Math.sin(t * 11), Object.assign(PIX.thatch({ r: mossThatch, course: 7, bundle: 3, droop: 2, seed: 103 }), { rf: (x, y, z) => isGreen(x, y, z) ? GREEN : mossThatch }), { res: 0.075, ax: B.frame(0, 0.16, 0.06), tag: 'shack-roof' });
        // leafy clumps growing on the roof
        for (const [mx, my, mz, mr, ms] of [[-1.0, 2.8, 0.62, 0.5, 11], [0.86, 3.15, 0.42, 0.45, 12], [-0.25, 4.05, 0.42, 0.44, 13], [0.55, 4.85, 0.22, 0.36, 14], [-1.25, 2.3, -0.2, 0.4, 15], [0.2, 2.55, 1.18, 0.4, 16], [1.12, 2.42, -0.3, 0.36, 17]]) S.ball([hx + mx, my, hz + mz], [mr, mr * 0.55, mr * 0.85], leafM, { res: 0.055, ax: B.frame(ms * 0.6, ms * 0.3, 0), tag: 'shack-roof' });
        // crooked stovepipe and drifting smoke puffs
        S.tube(B.spline([[hx + 0.8, 3.45, hz - 0.12], [hx + 1.0, 4.55, hz - 0.14], [hx + 0.86, 5.35, hz - 0.18], [hx + 1.08, 5.72, hz - 0.2]], 4), 0.24, 0.19, Object.assign({}, cobble, { rf: () => STONE_C }), { res: 0.06, tag: 'shack' });
        S.lathe([hx + 1.08, 5.68, hz - 0.2], 0.12, [0.28, 0.2], Object.assign({}, cobble, { rf: () => STONE_C }), { res: 0.055 });
        for (let i = 0; i < 5; i++) S.ball([hx + 1.22 + i * 0.26, 6.12 + i * 0.33, hz - 0.22 - i * 0.1], [0.22 + i * 0.09, 0.2 + i * 0.07, 0.2 + i * 0.08], { r: [2, 3, 4], a: 0.5 - i * 0.085, ghost: true }, { res: 0.08 });
        // round plank door, glowing emerald window, crooked porch roof and hanging herbs
        S.box([hx - 0.2, 0.66, hz + 1.37], [0.38, 0.6, 0.07], woodV, { res: 0.05, ax: B.frame(0, 0.08, 0) });
        S.ball([hx - 0.2, 1.38, hz + 1.34], [0.36, 0.3, 0.07], woodH, { res: 0.05 });
        S.torus([hx - 0.2, 1.28, hz + 1.33], 0.39, 0.065, oakDark, { res: 0.048 });
        S.ball([hx - 0.2, 0.98, hz + 1.46], 0.085, brass, { res: 0.036 });
        S.ball([hx + 0.82, 1.86, hz + 1.16], 0.34, EM_SPIRIT, { res: 0.045, ghost: true, objectId: 'spirit-bottle' });
        S.torus([hx + 0.82, 1.86, hz + 1.2], 0.36, 0.06, oakDark, { res: 0.045 });
        S.box([hx + 0.82, 1.86, hz + 1.3], [0.036, 0.35, 0.03], oakDark, { res: 0.036, ghost: true }); S.box([hx + 0.82, 1.86, hz + 1.3], [0.34, 0.036, 0.03], oakDark, { res: 0.036, ghost: true });
        S.torus([hx + 0.82, 1.86, hz + 1.28], 0.22, 0.03, oakDark, { res: 0.036 });
        // porch roof (crooked slab of mossy thatch)
        S.box([hx - 0.1, 2.02, hz + 1.78], [0.74, 0.06, 0.46], Object.assign(PIX.thatch({ r: mossThatch, course: 5, bundle: 2, droop: 2, seed: 105 }), { rf: rfG(mossThatch) }), { res: 0.055, ax: B.frame(0, 0.24, -0.05) });
        for (const sd of [-1, 1]) S.tube([[hx - 0.1 + sd * 0.62, 0, hz + 2.1], [hx - 0.1 + sd * 0.64, 0.92, hz + 2.05], [hx - 0.1 + sd * 0.54, 1.94, hz + 2.0]], 0.07, 0.055, oakDark, { res: 0.045 });
        for (const [hxp, len, cc] of [[-0.48, 0.34, { r: [29, 30, 31, 32] }], [-0.22, 0.26, red], [0.26, 0.32, { r: [30, 31, 32, 33] }], [0.48, 0.24, glassA]]) { S.box([hx + hxp, 1.88 - len / 2, hz + 1.9], [0.02, len / 2, 0.02], oakDark, { res: 0.03, ghost: true }); S.ball([hx + hxp, 1.84 - len, hz + 1.9], [0.085, 0.12, 0.075], cc, { res: 0.036 }); }
        // warm lantern under the porch so the door reads against the green glow
        S.box([hx - 0.74, 1.32, hz + 1.94], [0.016, 0.09, 0.016], iron, { res: 0.028, ghost: true });
        S.box([hx - 0.74, 1.16, hz + 1.94], [0.085, 0.095, 0.085], EM_GOLD, { res: 0.03, ghost: true, objectId: 'lantern-flame' });
        S.box([hx - 0.74, 1.16, hz + 1.94], [0.042, 0.065, 0.042], EM_CORE, { res: 0.03, ghost: true, objectId: 'lantern-flame' });
        S.box([hx - 0.74, 1.28, hz + 1.94], [0.11, 0.026, 0.11], iron, { res: 0.032 });
        // stone ring & bubbling green cauldron beside the door
        const cx2 = hx + 1.95, cz2 = hz + 1.75;
        for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; S.ball([cx2 + Math.cos(a) * 0.42, 0.1, cz2 + Math.sin(a) * 0.42], [0.13, 0.1, 0.13], Object.assign({}, cobble, { rf: () => GREEN }), { res: 0.042 }); }
        S.lathe([cx2, 0.08, cz2], 0.42, t => 0.28 + 0.15 * Math.sin(Math.PI * (0.15 + t * 0.85)), iron, { res: 0.045 });
        S.torus([cx2, 0.5, cz2], 0.38, 0.055, iron, { res: 0.04 });
        S.ball([cx2, 0.47, cz2], [0.33, 0.1, 0.33], EM_SPIRIT, { res: 0.04, ghost: true, objectId: 'spirit-bottle' });
        for (let i = 0; i < 5; i++) S.ball([cx2 + (i - 2) * 0.1, 0.68 + i * 0.15, cz2], [0.13 + i * 0.05, 0.11 + i * 0.04, 0.13 + i * 0.05], { r: [31, 32, 33], em: true }, { res: 0.06, ghost: true });
        // firewood pile, glowing mushrooms and a herb row
        for (let i = 0; i < 6; i++) S.tube([[hx - 1.7, 0.08 + (i % 3) * 0.12, hz + 0.34 + Math.floor(i / 3) * 0.14], [hx - 1.25, 0.08 + (i % 3) * 0.12, hz + 0.34 + Math.floor(i / 3) * 0.14]], 0.06, 0.06, Object.assign(PIX.planks({ r: [8, 9, 10, 11], width: 4, along: 'x', seed: 106 }), { rf: rfG(WOOD_W) }), { res: 0.036, ghost: true });
        for (const [mx, mz, ms] of [[0.62, 2.45, 1], [0.98, 2.28, 0.75], [-0.55, 2.6, 0.9], [-1.55, 1.8, 0.85], [2.45, 1.05, 0.8], [1.5, 2.7, 0.85]]) { const fx = hx + mx, fz = hz + mz; S.tube([[fx, 0, fz], [fx + 0.03, 0.2 * ms, fz]], 0.045 * ms, 0.035 * ms, { r: [3, 4, 33] }, { res: 0.03 }); S.lathe([fx + 0.03, 0.2 * ms, fz], 0.1 * ms, [0.19 * ms, 0.02], EM_SPIRIT, { res: 0.032, ghost: true, objectId: 'spirit-bottle' }); }
      }

      // ================================================================
      //  LORD'S CASTLE ON ITS CRAG (back centre-right) + THE SERPENT
      // ================================================================
      {
        const cx = 2.6, cz = -14.4;
        // crag: stacked rock lathes + big boulders (cool stone)
        S.lathe([cx, 0, cz], 2.7, t => (5.6 - 2.0 * t) * (1 + 0.06 * Math.sin(t * 7)), cragStone, { res: 0.15, tag: 'crag' });
        S.lathe([cx, 2.1, cz], 2.1, t => (3.9 - 1.1 * t) * (1 + 0.07 * Math.sin(t * 9 + 1)), cragStone, { res: 0.14, tag: 'crag' });
        for (const [fx, fz, fs, fseed] of [[-2.1, 2.3, 1.25, 131], [1.9, 2.5, 1.1, 132], [0.3, 3.0, 0.95, 133], [-3.5, 0.9, 1.3, 134], [3.4, 0.7, 1.2, 135]]) S.facet({ at: [cx + fx, 0.55, cz + fz], size: [fs, 0.9, fs * 0.8], mat: PIX.rock({ r: STONE_C, mark: 5, marks: 0.3, seed: fseed }), top: { r: [1, 29, 30, 31] }, faces: 8, edge: 0.8, seed: fseed, res: 0.1 });
        for (const [rx, ry, rz, rr] of [[-3.9, 0.3, 1.2, 0.9], [3.9, 0.35, 0.9, 1.0], [-2.6, 0.25, 2.7, 0.7], [2.4, 0.22, 2.8, 0.8], [0.4, 0.15, 3.2, 0.55], [-4.6, 0.2, -0.4, 0.8], [4.6, 0.25, -0.7, 0.8]]) S.ball([cx + rx, ry + rr * 0.35, cz + rz], [rr, rr * 0.72, rr * 0.86], cragStone, { res: 0.11 });
        const gy = 4.55; // castle platform height
        // curtain wall + gatehouse
        S.box([cx, gy + 0.55, cz + 1.15], [2.6, 0.55, 0.2], cragStone, { res: 0.1, rd: 0.03, tag: 'castle' });
        for (let i = 0; i < 11; i++) S.box([cx - 2.4 + i * 0.48, gy + 1.22, cz + 1.15], [0.14, 0.13, 0.2], cragStone, { res: 0.08, tag: 'castle' });
        S.box([cx, gy + 0.9, cz + 1.38], [0.62, 0.9, 0.26], cragStone, { res: 0.09, rd: 0.03, tag: 'castle' });
        S.box([cx, gy + 0.62, cz + 1.66], [0.34, 0.62, 0.06], { r: [0], em: true, v: 0.05 }, { res: 0.08, ghost: true, tag: 'gate' });
        S.box([cx, gy + 0.42, cz + 1.68], [0.2, 0.4, 0.03], { r: [24], em: true }, { res: 0.07, ghost: true, tag: 'gate-glow' });
        // keep
        S.box([cx, gy + 1.75, cz - 0.35], [1.25, 1.75, 1.05], cragStone, { res: 0.1, rd: 0.03, tag: 'keep' });
        S.box([cx, gy + 3.62, cz - 0.35], [1.34, 0.12, 1.14], Object.assign({}, cragStone, { rf: () => STONE_W }), { res: 0.09, tag: 'keep' });
        for (let i = 0; i < 5; i++) for (const sd of [-1, 1]) S.box([cx - 1.0 + i * 0.5, gy + 3.86, cz - 0.35 + sd * 1.08], [0.16, 0.15, 0.14], cragStone, { res: 0.08, tag: 'keep' });
        // central spire with pinnacles & flag
        S.box([cx, gy + 4.2, cz - 0.35], [0.62, 0.48, 0.58], cragStone, { res: 0.09, tag: 'keep' });
        S.lathe([cx, gy + 4.62, cz - 0.35], 2.35, t => 0.78 * Math.pow(1 - t, 0.86), roofTiles, { res: 0.1, tag: 'spire' });
        S.box([cx, gy + 7.08, cz - 0.35], [0.025, 0.4, 0.025], gold, { res: 0.05 });
        S.box([cx + 0.18, gy + 7.28, cz - 0.35], [0.2, 0.1, 0.03], red, { res: 0.045, ghost: true });
        // corner towers with conical roofs and pennants
        for (const [tx, tz, th, r] of [[cx - 1.95, cz + 0.75, 3.5, 0.46], [cx + 1.95, cz + 0.75, 3.95, 0.48], [cx - 1.7, cz - 1.3, 4.6, 0.44], [cx + 1.7, cz - 1.3, 5.0, 0.46], [cx - 0.7, cz + 1.05, 2.6, 0.3], [cx + 0.7, cz + 1.05, 2.7, 0.3]]) {
          S.lathe([tx, gy - 0.4, tz], th + 0.4, t => r * (1 - 0.06 * t), cragStone, { res: 0.085, tag: 'tower' });
          S.lathe([tx, gy + th, tz], 0.26, t => (r + 0.14) * (1 - 0.02 * t), Object.assign({}, cragStone, { rf: () => STONE_W }), { res: 0.075, tag: 'tower' });
          for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; S.box([tx + Math.cos(a) * (r + 0.05), gy + th + 0.38, tz + Math.sin(a) * (r + 0.05)], [0.09, 0.1, 0.09], cragStone, { res: 0.06, ax: B.frame(-a, 0, 0) }); }
          S.lathe([tx, gy + th + 0.24, tz], 1.35, t => (r + 0.18) * Math.pow(1 - t, 0.86), roofTiles, { res: 0.09, tag: 'tower-roof' });
          S.box([tx, gy + th + 1.86, tz], [0.022, 0.26, 0.022], gold, { res: 0.045 });
          S.box([tx + 0.13, gy + th + 2.0, tz], [0.14, 0.085, 0.025], red, { res: 0.04, ghost: true });
          // tall lit windows on the front of each tower (emissive amber)
          for (const fy of [0.42, 0.76]) S.box([tx, gy + th * fy, tz + r * 0.97], [0.075, 0.17, 0.04], fy > 0.5 ? EM_AMBER : EM_ORANGE, { res: 0.05, ghost: true, objectId: 'castle-window' });
        }
        // keep windows (lit) and crimson banners on the keep front
        for (const [wx, wy, wh] of [[-0.55, 2.0, 0.34], [0.0, 2.0, 0.34], [0.55, 2.0, 0.34], [-0.55, 2.85, 0.34], [0.0, 2.85, 0.34], [0.55, 2.85, 0.34], [0.0, 3.36, 0.28], [cx === 0 ? 0 : -0.9, 1.1, 0.36], [0.9, 1.1, 0.36]]) S.box([cx + wx, gy + wy, cz - 0.35 + 1.07], [0.085, wh, 0.04], wy > 2.2 ? EM_AMBER : EM_ORANGE, { res: 0.05, ghost: true, objectId: 'castle-window' });
        for (const bx of [-1.02, 1.02]) { S.box([cx + bx, gy + 2.6, cz + 0.72], [0.24, 0.62, 0.035], red, { res: 0.05, ghost: true }); S.ball([cx + bx, gy + 2.72, cz + 0.78], [0.09, 0.1, 0.03], gold, { res: 0.045, ghost: true }); for (const sd of [-1, 1]) S.torus([cx + bx + sd * 0.12, gy + 2.76, cz + 0.78], 0.07, 0.025, gold, { res: 0.045, ghost: true }); }
        // ---- the great serpent coiled around the crag and keep, head raised beside the moon
        const serpMat = PIX.rock({ r: [0, 1, 29, 30, 31, 32, 32, 33], mark: 5, marks: 0.36, seed: 111 });
        const serpPath = [
          [cx - 4.0, 1.0, cz + 2.2], [cx - 2.7, 1.7, cz + 2.9], [cx - 0.6, 2.3, cz + 3.1], [cx + 1.6, 2.8, cz + 2.9], [cx + 3.4, 3.4, cz + 2.0],
          [cx + 3.6, 4.2, cz + 0.8], [cx + 2.2, 4.95, cz + 1.25], [cx + 0.0, 5.45, cz + 1.4], [cx - 2.0, 5.95, cz + 1.15], [cx - 2.65, 6.55, cz + 1.55],
          [cx - 1.2, 7.1, cz + 1.75], [cx + 0.8, 7.45, cz + 1.55], [cx + 2.4, 7.9, cz + 1.75], [cx + 3.25, 8.5, cz + 2.1], [cx + 3.55, 9.1, cz + 2.4]
        ];
        S.tube(serpPath, 0.42, 0.25, serpMat, { res: 0.07, tag: 'serpent' });
        // head: wedge skull + open lower jaw + brow + swept horns + glowing emerald eyes, facing the moon (to the right)
        const hxp = cx + 3.82, hyp = 9.34, hzp = cz + 2.5;
        S.ball([hxp, hyp, hzp], [0.48, 0.3, 0.27], serpMat, { res: 0.055, ax: B.frame(0, 0, 0.22), tag: 'serpent-head' });
        S.box([hxp + 0.36, hyp - 0.13, hzp], [0.3, 0.1, 0.17], { r: [0, 1, 29, 30, 31] }, { res: 0.05, ax: B.frame(0, 0, 0.3), tag: 'serpent-head' });
        for (const sd of [-1, 0, 1]) for (const s2 of [-1, 0, 1]) S.ball([hxp + 0.5, hyp - 0.06 + sd * 0.065, hzp + s2 * 0.12], [0.05, 0.05, 0.032], { r: [33], em: true }, { res: 0.028, ghost: true });
        S.box([hxp + 0.06, hyp + 0.22, hzp], [0.22, 0.065, 0.18], { r: [0, 1, 29, 30, 31, 32] }, { res: 0.05, ax: B.frame(0, 0, -0.16), tag: 'serpent-head' });
        for (const sd of [-1, 1]) {
          S.ball([hxp + 0.06, hyp + 0.09, hzp + sd * 0.24], [0.065, 0.055, 0.036], EM_SPIRIT, { res: 0.03, ghost: true, objectId: 'serpent-eyes' });
          S.tube([[hxp - 0.22, hyp + 0.3, hzp + sd * 0.05], [hxp - 0.48, hyp + 0.52, hzp + sd * 0.14], [hxp - 0.5, hyp + 0.72, hzp + sd * 0.26]], 0.055, 0.022, { r: [0, 1, 29, 30, 31, 32] }, { res: 0.045, tag: 'serpent-head' });
        }
        // dorsal spines along the neck
        for (let i = 0; i < 4; i++) { const f = i / 3; S.ball([cx + 2.55 + f * 0.95, 8.12 + f * 0.86, cz + 1.82 + f * 0.5], [0.13, 0.2, 0.1], { r: [30, 31, 32] }, { res: 0.045, ax: B.frame(0, 0, 0.5), tag: 'serpent' }); }
        // small pines on the crag's shoulders
        for (const [px, py, ph, seed2] of [[cx - 3.4, 1.7, 1.9, 121], [cx + 3.5, 1.9, 2.2, 122], [cx + 2.6, 2.7, 1.7, 123]]) S.pine({ at: [px, py, cz + 0.6], h: ph, w: ph * 0.34, tiers: 3, mat: { r: [0, 1, 29, 30, 30, 31] }, trunk: oakDark, seed: seed2, res: 0.07 });
      }

      // ================================================================
      //  MARKET STALLS, LAMP POSTS, SIGNPOST, TREES
      // ================================================================
      const stall = (x, z, yaw, roofA, roofB, goods, seed2) => {
        const p = P(x, z, yaw), ax = AX(yaw);
        for (const sx of [-1.05, 1.05]) for (const sz of [-0.48, 0.48]) S.box(p(sx, 0.76, sz), [0.065, 0.76, 0.065], oakDark, { res: 0.045, ax, tag: 'stall' });
        S.box(p(0, 0.88, 0.42), [1.14, 0.07, 0.42], woodH, { res: 0.048, rd: 0.025, ax, tag: 'stall' });
        S.box(p(0, 0.44, 0.36), [1.04, 0.36, 0.05], Object.assign(PIX.planks({ r: WOOD_W, width: 6, along: 'y', seed: seed2 }), { rf: rfG(WOOD_W) }), { res: 0.048, ax, tag: 'stall' });
        // counter drape (crimson / green) along front
        S.box(p(0, 0.6, 0.44), [1.04, 0.24, 0.03], roofA === 'red' ? red : { r: [0, 1, 29, 30, 31] }, { res: 0.045, ax, tag: 'stall' });
        // striped awning (alternating boards)
        for (let i = 0; i < 10; i++) S.box(p(-1.0 + i * 0.222, 1.68, 0.02), [0.112, 0.06, 0.74], i % 2 ? (roofA === 'red' ? red : { r: [0, 1, 29, 30, 31] }) : { r: [0, 1, 9, 10, 11, 12, 13, 14, 33] }, { res: 0.045, ax: B.frame(yaw, 0.34, 0), tag: 'stall-roof' });
        for (const sx of [-1.05, 1.05]) S.box(p(sx, 1.62, 0), [0.065, 0.78, 0.065], oakDark, { res: 0.042, ax, tag: 'stall' });
        // hanging lantern at the front
        S.box(p(1.05, 1.52, 0.55), [0.03, 0.03, 0.28], iron, { res: 0.03, ax });
        S.box(p(1.05, 1.38, 0.8), [0.016, 0.1, 0.016], iron, { res: 0.026, ghost: true });
        S.box(p(1.05, 1.2, 0.8), [0.095, 0.105, 0.095], EM_GOLD, { res: 0.028, ghost: true, objectId: 'lantern-flame' });
        S.box(p(1.05, 1.2, 0.8), [0.048, 0.075, 0.048], EM_CORE, { res: 0.028, ghost: true, objectId: 'lantern-flame' });
        S.box(p(1.05, 1.33, 0.8), [0.12, 0.028, 0.12], iron, { res: 0.032, ax }); S.box(p(1.05, 1.07, 0.8), [0.12, 0.024, 0.12], iron, { res: 0.032, ax });
        // goods: baskets of fruit & bread
        goods.forEach(([gx, gz, gr, mat], i) => {
          S.lathe(p(gx, 0.95, 0.42 + gz), 0.1, t => gr * (0.8 + 0.2 * t), { r: [10, 11, 12, 13] }, { res: 0.036, ax });
          for (let k = 0; k < 4; k++) S.ball(p(gx + Math.cos(k * 1.7 + i) * gr * 0.5, 1.08 + (k % 2) * 0.04, 0.42 + gz + Math.sin(k * 1.7 + i) * gr * 0.45), [gr * 0.48, gr * 0.44, gr * 0.46], mat, { res: 0.034 });
        });
      };
      stall(-2.7, 1.95, 0.4, 'red', 0, [[-0.62, 0.04, 0.17, { r: [17, 20, 21, 26] }], [-0.22, 0.08, 0.16, { r: [10, 11, 12, 13, 14] }], [0.22, 0.04, 0.17, { r: [29, 30, 31, 32] }], [0.62, 0.06, 0.17, { r: [12, 13, 14, 15] }]], 131);
      stall(3.42, 0.75, -0.32, 'green', 0, [[-0.6, 0.05, 0.17, { r: [12, 13, 14, 15] }], [-0.2, 0.05, 0.17, { r: [16, 25, 26, 27] }], [0.22, 0.05, 0.16, { r: [17, 20, 21, 26] }], [0.62, 0.06, 0.17, { r: [29, 30, 31, 32] }]], 132);
      S.crate({ at: [-4.7, 0, 1.9], size: [0.3, 0.28, 0.28], mat: Object.assign(PIX.planks({ r: WOOD_W, width: 4, along: 'x', seed: 133 }), { rf: rfG(WOOD_W) }), edge: oakDark });
      S.barrel({ at: [-6.4, 0, 3.3], h: 1.15, r: 0.48, mat: Object.assign(PIX.planks({ r: WOOD_W, width: 3, along: 'y', seed: 136 }), { rf: rfG(WOOD_W) }), hoop: iron, lid: oakDark });
      S.barrel({ at: [-5.55, 0, 3.75], h: 0.95, r: 0.4, mat: Object.assign(PIX.planks({ r: WOOD_W, width: 3, along: 'y', seed: 137 }), { rf: rfG(WOOD_W) }), hoop: iron, lid: oakDark });
      S.crate({ at: [-7.25, 0, 3.6], size: [0.32, 0.3, 0.3], mat: Object.assign(PIX.planks({ r: WOOD_W, width: 4, along: 'z', seed: 138 }), { rf: rfG(WOOD_W) }), edge: oakDark });
      S.barrel({ at: [4.55, 0, 1.2], h: 1.0, r: 0.42, mat: Object.assign(PIX.planks({ r: WOOD_W, width: 3, along: 'y', seed: 134 }), { rf: rfG(WOOD_W) }), hoop: iron, lid: oakDark });

      // lamp posts
      const lampPost = (x, z, h) => {
        S.box([x, h / 2, z], [0.07, h / 2, 0.07], oakDark, { res: 0.05 });
        S.lathe([x, 0, z], 0.34, t => 0.16 - t * 0.05, Object.assign({}, cobble, { rf: (px, py, pz) => isGreen(px, py, pz) ? GREEN : STONE_W }), { res: 0.05 });
        S.box([x + 0.02, h + 0.05, z], [0.26, 0.045, 0.045], iron, { res: 0.038 });
        S.box([x + 0.24, h - 0.02, z], [0.015, 0.08, 0.015], iron, { res: 0.028, ghost: true });
        S.box([x + 0.24, h - 0.16, z], [0.105, 0.115, 0.105], EM_GOLD, { res: 0.034, ghost: true, objectId: 'lantern-flame' });
        S.box([x + 0.24, h - 0.16, z], [0.055, 0.08, 0.055], EM_CORE, { res: 0.034, ghost: true, objectId: 'lantern-flame' });
        S.lathe([x + 0.24, h - 0.02, z], 0.1, [0.14, 0.03], iron, { res: 0.036 });
        S.box([x + 0.24, h - 0.285, z], [0.13, 0.028, 0.13], iron, { res: 0.036 });
      };
      lampPost(-9.5, 3.3, 2.55); lampPost(9.2, 2.6, 2.55); lampPost(-1.7, -4.6, 2.7); lampPost(7.6, -4.4, 2.7); lampPost(-5.6, 3.7, 2.4);

      // signpost by the forest road (painted board)
      {
        const sx = 7.12, sz = 0.86;
        S.box([sx, 0.86, sz], [0.075, 0.86, 0.075], oakDark, { res: 0.05, ax: B.frame(0.06, 0.02, 0.03) });
        const sp = atlas ? atlas.reserve(50, 24, (x, y) => {
          if (y < 1 || y > 22 || x < 1 || x > 48) return col(0);
          if (y < 3 || y > 20 || x < 3 || x > 46) return col(y === 1 || y === 22 ? 11 : 10);
          if (x < 4 || x > 45 || y < 4 || y > 19) return col(12);
          let c = 33;
          const tx = 6, ty = y - 9; let ix = x - tx;
          const str = 'FOREST'; let k = 0;
          for (const ch of str) { const g = FONT[ch]; if (g && ix >= k && ix < k + 3 && ty >= 0 && ty < 5 && g[ty][ix - k] === '1') c = 8; k += 4; }
          // arrow to the right
          if ((y === 11 || y === 12) && x >= 34 && x <= 43) c = 8;
          if (x >= 40 && x <= 43 && Math.abs(y - 11.5) <= 43 - x) c = 8;
          return col(c);
        }) : null;
        if (sp) { const a = 0.22; atlas.faceRegion([sx - Math.cos(a) * 0.96, 1.32, sz - Math.sin(a) * 0.96], [1.92 * Math.cos(a), 0, 1.92 * Math.sin(a)], [0, 0.92, 0], sp, { id: 'forest-sign' }); }
      }

      // trees & pines framing the square
      const pine = (x, z, h, seed2, w) => S.pine({ at: [x, -0.05, z], h, w: w || h * 0.36, tiers: 3, mat: { r: PINE_R }, trunk: oakDark, seed: seed2, res: 0.09 });
      [[9.6, -5.4, 4.6, 151], [11.0, -6.6, 5.4, 152], [12.2, -5.0, 4.4, 153], [9.2, -7.9, 5.0, 154], [13.4, -7.0, 4.8, 155], [14.5, -5.4, 4.2, 157], [-11.2, -7.6, 5.0, 158], [-12.6, -6.0, 4.6, 159], [-5.9, -9.9, 4.8, 160], [-13.4, -8.4, 4.4, 161], [6.6, -9.8, 4.8, 162], [5.3, -11.0, 5.2, 163], [-9.6, -9.6, 5.2, 164]].forEach(([x, z, h, sd]) => pine(x, z, h, sd));
      // a couple of leafy trees at the edges
      for (const [x, z, h, sd] of [[-11.6, 1.6, 4.6, 171], [11.8, 0.9, 4.2, 172], [0.8, -9.4, 4.4, 173]]) {
        S.tube([[x, -0.05, z], [x + 0.08, h * 0.42, z + 0.04], [x - 0.04, h * 0.68, z]], 0.22, 0.12, oakDark, { res: 0.08 });
        S.canopy({ at: [x, h * 0.86, z], size: [h * 0.4, h * 0.3, h * 0.36], lobes: 5, mat: { r: [0, 1, 29, 30, 31, 32] }, cluster: 6, bump: 1.6, seed: sd, res: 0.09 });
      }
      // foreground framing: fence + cart silhouette bottom-right, rocks bottom-left
      for (let k = 0; k < 5; k++) S.box([8.2 + k * 0.65, 0.5, 3.6 - k * 0.1], [0.08, 0.5, 0.08], oakDark, { res: 0.05, tag: 'fence' });
      S.box([9.5, 0.48, 3.35], [1.45, 0.055, 0.045], oakDark, { res: 0.05, ax: B.frame(-0.15, 0, 0), tag: 'fence' });
      S.box([9.5, 0.8, 3.35], [1.45, 0.055, 0.045], oakDark, { res: 0.05, ax: B.frame(-0.15, 0, 0), tag: 'fence' });
      for (const [rx, rz, rr] of [[-8.6, 3.4, 0.38], [-9.1, 3.9, 0.26], [-1.8, 3.9, 0.22], [10.4, 2.6, 0.3]]) S.ball([rx, rr * 0.5, rz], [rr, rr * 0.7, rr * 0.85], Object.assign({}, cobble, { rf: rfG(STONE_W, STONE_C) }), { res: 0.06 });

      // ================================================================
      //  BAKE, FINISH
      // ================================================================
      // CAST SOLIDS (only when actors are requested): Mira & Bram as imported ink scene meshes, the rest as splat puppets
      const withCast = !!(opts.actors && opts.actors.length) && G && ALL_IDS;
      const wanted = new Set(Array.isArray(opts.actors) ? opts.actors.map(a => a && a.id) : []);
      let inkTags = null, inkActors = null;
      if (withCast) {
        spacingOn = false;
        inkTags = {}; inkActors = {};
        for (const id of ['mira', 'bram']) {
          if (!wanted.has(id)) continue;
          const r = G.restFor(id);
          const tk = G.sculptInkMark ? G.sculptInkMark(S, B, id, r, {}) : null;
          if (tk) Object.assign(inkTags, tk);
          const actor = G.makeInkActor ? G.makeInkActor(K, id) : null;
          if (actor) inkActors[id] = actor; else G.sculptPerson(S, B, id, lookOf(id), r[0], r[1], r[2]);
        }
        for (const id of ALL_IDS) { if (id === 'mira' || id === 'bram' || !wanted.has(id)) continue; const r = G.restFor(id); G.sculptPerson(S, B, id, lookOf(id), r[0], r[1], r[2]); }
        spacingOn = true;
      }
      // v2: wrap S.emit BEFORE baking so every tagged part (and the ink actors' part tags) is recorded
      const tags = K.deform.tags(S);
      if (inkTags) Object.assign(tags, inkTags);
      S.bake();
      const W = B.finish({
        cam: { target: [-0.2, 2.7, -2.6], dist: 14.8, yaw: 0.05, pitch: 0.165, sway: 0, fov: 50 * DEG },
        detail: HK, radius: 18, dither: 0.32,
        look: { pixel: true },
        ...(atlas ? { spriteSurfaces: atlas.finish() } : {}),
        ...(inkActors ? { meshes: Object.values(inkActors).map(a => a.mesh) } : {}),
        atmosphere: [
          K.atmosphere.fog({ top: 15, bottom: 0, density: 0.006, color: '#0a1424', near: 14, far: 42 }),
          K.atmosphere.sphere({ at: [0.4, 1.4, 0.7], radius: 2.6, density: 0.015, color: '#6a4c2a' })
        ],
        volumeQuality: { scale: 4, steps: 12 },
        emissiveFinishes: [
          { id: 'lamps', select: { object: 'lantern-flame' }, core: { color: '#ffe0a0', strength: 1.18 },
            spill: { color: '#ffa050', offset: [0, 0.0, 0], shape: 'disk', size: [0.34, 0.34], radius: 4.2, intensity: 6.4, sampleGrid: 2, shadows: false },
            glow: { color: '#ffaa55', radius: 4, strength: 0.58, depthBias: 0.03, small: { belowPixels: 96, radius: 1, strength: 0.38 } } },
          { id: 'windows', select: { object: 'castle-window' }, core: { color: '#ffd78a', strength: 1.12 }, glow: { color: '#ffbe62', radius: 3, strength: 0.5, depthBias: 0.035 } },
          { id: 'spirit', select: { object: 'spirit-bottle' }, core: { color: '#c8fff0', strength: 1.12 }, glow: { color: '#5fe6c8', radius: 4, strength: 0.58, depthBias: 0.03 } },
          { id: 'serpent', select: { object: 'serpent-eyes' }, core: { color: '#b8ffe0', strength: 1.15 }, glow: { color: '#4fe0b0', radius: 3, strength: 0.5, depthBias: 0.04 } }
        ]
      });

      const objects = [
        { id: 'goto_tavern', label: 'The Gilded Ram', sub: 'Tavern — enter', prompt: 'Go to the tavern', x: TX, y: 3.6, z: TZ },
        { id: 'goto_stables', label: 'The Stables', sub: 'Enter the barn', prompt: 'Go to the stables', x: SX2, y: 2.4, z: SZ2 },
        { id: 'goto_herbalist', label: "Herbalist's Shack", sub: 'Enter the crooked door', prompt: "Go to the herbalist's shack", x: -2.9, y: 4.0, z: -6.6 },
        { id: 'goto_castle', label: "Lord's Castle", sub: 'Climb to the great hall', prompt: "Go to Lord's Castle", x: 2.6, y: 6.2, z: -13.6 },
        { id: 'goto_forest', label: 'The Forest Path', sub: 'Enter the trees', prompt: 'Go to the forest', x: 9.6, y: 3.4, z: -5.4 },
        { id: 'well', label: 'The village well', sub: 'Where gossip is drawn', prompt: 'Examine the village well and listen to the gossip', x: 0.4, y: 1.9, z: 0.7 },
        { id: 'stalls', label: 'Market stalls', sub: 'Bread, apples and small talk', prompt: 'Browse the market stalls and listen for rumours', x: 3.4, y: 1.7, z: 1.0 }
      ];
      if (withCast) {
        const V2 = [[-1.2, 1.4, 20], [1.7, 1.2, -15], [0.9, 2.4, 0], [-2.3, 2.3, 35], [2.6, 2.2, -35], [-0.6, -0.4, 8], [1.1, -0.6, -8], [-3.6, 3.0, 30], [4.2, 3.2, -30]];
        const spot = {};
        const choreo = (state, id, info, t) => {
          let slot = spot[id];
          if (slot === undefined) { let n = 0; for (const k of state.order) { if (k === id) break; n++; } slot = spot[id] = n % V2.length; }
          const v = V2[slot]; return { x: v[0], z: v[1], yaw: v[2], mode: 'idle' };
        };
        G.attachCast(W, K, tags, { playerSpot: [0.2, 3.6], choreo, objects, rigs: G.INK_RIGS, inkActors }, opts);
      } else {
        W.getHotspots = () => objects.map(o => ({ kind: 'object', ...o }));
        W.playerSpot = [0.2, 3.6];
      }
      return W;
    }
    return { id: 'village_square', name: 'Village Square', blurb: 'The hub of Elderglen — every road starts here.', seed: 15, interior: false, build };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = makeSquareScene;
  else root.EGMakeSquare = makeSquareScene;
})(typeof globalThis !== 'undefined' ? globalThis : this);
