// Elyra's house on the black mere. Native 640 x 360, fixed eye with free look.
(function (root) {
  function makeHerbalistScene(kit, G) {
    const { KIT: K, makeBuilder, makeSculpt } = kit;
    const V = K.V, PIX = K.pixel, DEG = Math.PI / 180;
    const KP = root.HutPaint || (typeof require !== 'undefined' ? require('./hut-paint.js') : null);
    const PALETTE = KP.PAL, C = KP.C;

    function build(seed, opts = {}) {
      const B = makeBuilder(seed || 33, PALETTE), S = K.sculpt(makeSculpt(B));
      const SpriteSurface = kit.SpriteSurface || (typeof globalThis !== 'undefined' ? globalThis.SpriteSurface : undefined);
      const A = { W: 640, H: 360, FOV: 55 * DEG, ASP: 16 / 9, PITCH: 0.14 };
      const EYE = [0, 1.72, 0];
      const LOOK = { yaw: 0.30, minPitch: -0.22, maxPitch: 0.30 };
      const HK = 7.9; // art pixels per metre near the eye
      S.pixel = true; S.pixelSize(HK);

      // small deterministic RNG for moss / fibres
      let rs = 20261217;
      const rnd = () => { rs = (rs * 1664525 + 1013904223) >>> 0; return rs / 4294967296; };
      const rr = (a, b) => a + (b - a) * rnd();
      const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
      const lerp = (a, b, t) => a + (b - a) * t;
      function hs(i, j, k) { const v = Math.sin(i * 127.1 + j * 311.7 + (k || 0) * 74.7) * 43758.5453; return v - Math.floor(v); }

      // wrap sculptors: default spacing + default tag
      const wrapS = (fn, idx, defRes, defTag) => (...a) => {
        const o = { ...(a[idx] || {}) };
        if (o.res === undefined) o.res = defRes;
        if (!o.tag && defTag) o.tag = defTag;
        a[idx] = o; return fn(...a);
      };
      S.box = wrapS(S.box.bind(S), 3, 0.34, 'prop');
      S.ball = wrapS(S.ball.bind(S), 3, 0.3, 'prop');
      S.lathe = wrapS(S.lathe.bind(S), 4, 0.34, 'prop');
      S.tube = wrapS(S.tube.bind(S), 4, 0.2, 'prop');

      // ------------------------------------------------------------------ lighting rig: moon key from the far left, cold and strong
      S.sun = V.norm([-0.86, 0.38, 0.34]); S.sunK = 0.95; S.amb = 0.055; S.sky = 0.03; S.aoK = 0.62;
      S.shSteps = 5; S.shLen = 12;
      const L = (p, r, s, sh) => S.lights.push({ p, r, s, sh: !!sh });

      // ------------------------------------------------------------------ camera + screen-space helpers
      const TANV = Math.tan(A.FOV / 2), TANH = TANV * A.ASP, cHP = Math.cos(A.PITCH), sHP = Math.sin(A.PITCH);
      function fpCam(yaw = 0, pitch = A.PITCH) {
        const cp = Math.cos(pitch);
        const F = [Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
        const Ld = 24;
        return { target: [EYE[0] + F[0] * Ld, EYE[1] + F[1] * Ld, EYE[2] + F[2] * Ld], dist: Ld, yaw: -yaw, pitch: -pitch, fov: A.FOV, sway: 0 };
      }
      function P(sx, sy, dz) {
        const a = (sx - A.W / 2) / (A.W / 2) * TANH, b = (A.H / 2 - sy) / (A.H / 2) * TANV;
        const d = [a, sHP + b * cHP, -cHP + b * sHP], t = dz / (-d[2]);
        return [EYE[0] + d[0] * t, EYE[1] + d[1] * t, EYE[2] + d[2] * t];
      }
      const pxM = dz => dz * TANH / (A.W / 2);                 // metres per art pixel at forward depth dz
      const xAt = (sx, dz) => (sx - 320) / 320 * TANH * dz;
      const syWater = dz => { const q = -EYE[1] / dz, b = (q * cHP - sHP) / (cHP + q * sHP); return 180 - b / TANV * 180; };

      // ================================================================== 1. PAINTED SKY RING (backdrop painter -> 24 SpriteSurface faces)
      // Only distant trees and moon belong to the sky.
      const trees=KP.build({});
      const dusk=(x,y)=>PALETTE[trees.sample(x,y)];
      const RING_R = 124, RING_NS = 30, RING_PHI = 1.88, RING_EL = [-0.50, 1.02];
      const RING_DF = (RING_PHI * 2) / RING_NS;
      const RING_YB = EYE[1] + RING_R * Math.tan(RING_EL[0]), RING_YT = EYE[1] + RING_R * Math.tan(RING_EL[1]);
      const SLICE_W = 68, SLICE_H = 800;
      const atlas = SpriteSurface ? SpriteSurface.make(2048) : null;
      if (atlas) {
        for (let k = 0; k < RING_NS; k++) {
          const p1 = -RING_PHI + k * RING_DF, p2 = p1 + RING_DF;
          const x1 = RING_R * Math.sin(p1), z1 = -RING_R * Math.cos(p1), x2 = RING_R * Math.sin(p2), z2 = -RING_R * Math.cos(p2);
          const region = atlas.reserve(SLICE_W, SLICE_H, (i, j) => {
            const u = (i + 0.5) / SLICE_W, v = (j + 0.5) / SLICE_H;
            const px = x1 + (x2 - x1) * u, pz = z1 + (z2 - z1) * u, py = RING_YT - v * (RING_YT - RING_YB);
            const dx = px - EYE[0], dy = py - EYE[1], dz = pz - EYE[2];
            const dF = dy * sHP - dz * cHP, dU = dy * cHP + dz * sHP;
            if (dF < 0.5) return PALETTE[C.SKY[1]];
            const sx = 320 + (dx / dF) / TANH * 320, sy = 180 - (dU / dF) / TANV * 180;
            return dusk(sx,sy);
          });
          atlas.faceRegion([x1, RING_YB, z1], [x2 - x1, 0, z2 - z1], [0, RING_YT - RING_YB, 0], region, { id: 'hut-sky-' + k });
        }
      }


      const BARK=C.BARK, MR=C.MOSS, EM=C.EM;
      const wood=PIX.planks({r:[5,16,17,18,19],width:4,along:'y',seed:33});
      const MOSS_DK={r:[5,16,17,18,19]}, MOSS_P={r:[16,17,18,19,20]}, MOSS_HI=MOSS_P;
      const BR_M=PIX.masonry({r:[5,6,16,17,18,19,20],joint:1,stone:[6,3],seed:11,px:.09});
      const PAVE_M=BR_M,DARK_M={r:[5]};
      const sball = (sx, sy, rx, ry, dz, depthM, mat, opt = {}) => {
        const m = pxM(dz), c = P(sx, sy, dz);
        return S.ball([c[0], c[1], c[2] - depthM], [Math.max(0.008, rx * m), Math.max(0.008, ry * m), Math.max(0.012, depthM)], mat, Object.assign({ res: 0.3, rd: 0.1 }, opt));
      };
      const sbox = (x0, x1, y0, y1, dz, depthM, mat, opt = {}) => {
        const m = pxM(dz), c = P((x0 + x1) / 2, (y0 + y1) / 2, dz);
        return S.box([c[0], c[1], c[2] - depthM], [Math.max(0.01, (x1 - x0) / 2 * m), Math.max(0.01, (y1 - y0) / 2 * m), Math.max(0.01, depthM)], mat, Object.assign({ res: 0.34, rd: 0.03 }, opt));
      };
      // tube through screen-space points [[sx,sy],...]; radii in art px at depth dz (number or fn(x,y))
      const tubeS = (pts, r0px, r1px, dz, mat, opt = {}) => {
        const dzf = typeof dz === 'function' ? dz : () => dz;
        const wpts = pts.map(([x, y]) => P(x, y, dzf(x, y)));
        const zm = (dzf(pts[0][0], pts[0][1]) + dzf(pts[pts.length - 1][0], pts[pts.length - 1][1])) / 2, m = pxM(zm);
        return S.tube(wpts, Math.max(0.003, r0px * m), Math.max(0.003, r1px * m), mat, Object.assign({ res: 0.1, rd: 0.02 }, opt));
      };

      // Local axes in metres: x across the lintel, z out towards the shore.
      const local=(x,y,z)=>[10.37+.981*x-.193*z,y,-53+.193*x+.981*z];
      const moss={r:[5,16,17,21,22,23,24,25,26,27,28]};
      const thatch={r:[16,17,21,22,23,24,25,26,27,28,29]};
      const stem=(path,r,end,mat=wood,res=.22)=>S.tube(path,r,end,mat,{res,rd:.03,tag:'root'});
      S.ball(local(0,-.8,0),[23,1.35,17],BR_M,{res:.54,rd:.12,tag:'island'});
      // A recessed door in a closed, round timber hall.
      const wall=(a,y,r=9.7)=>local(Math.sin(a)*r,y,Math.cos(a)*r);
      const half=.278;
      if(atlas){
        const points=[],uvs=[],triangles=[];
        for(let i=0;i<=96;i++){
          const a=half+(Math.PI*2-2*half)*i/96;
          for(const y of [0,10.5]){
            points.push(...wall(a,y,9.7-2.7*y/10.5));uvs.push(i/96,1-y/10.5);
          }
          const n=i*2;
          if(i)triangles.push(n-2,n,n-1,n-1,n,n+1);
        }
        atlas.mesh({points,uvs,triangles},512,120,(i,j)=>{
          const u=i%8,k=Math.floor(i/8),near=Math.min(i,511-i);
          const beam=j%38<3;
          const light=Math.exp(-near/12)*3+hs(k,0,1)+hs(i,j,7);
          return PALETTE[u===0||beam?5:[16,17,18,19,21,22,23][Math.floor(light+(u===1?1:0))]];
        },{id:'timber-hall'});
        const door=local(-2.78,0,7.85);
        atlas.face(door,[5.56*.981,0,5.56*.193],[0,9.5,0],54,94,(i,j)=>{
          const d=Math.hypot((i-26.5)/26,Math.max(0,43-j)/34);
          if(d>1)return PALETTE[16];
          const n=6.7-4.9*d-Math.abs(j-51)*.052+hs(i,j,17)*1.15;
          return PALETTE[EM[clamp(Math.floor(n),0,7)]];
        },{id:'hearth'});
      }
      for(const side of [-1,1]){
        // Solid jambs and a recessed lintel seal the gap behind the root arch.
        for(let k=0;k<6;k++){
          const z=7.6+k*.37;
          stem([local(side*2.88,.08,z),local(side*2.88,5.1,z),local(side*2.38,6.65,z),local(side*1.35,7.85,z),local(0,8.35,z)],.34,.27,wood,.18);
        }
        for(let i=0;i<4;i++){
          const point=(x,y)=>local(side*(x+.13*i),y,8.05+.47*i);
          stem([point(2.68,.1),point(2.68,4.7),point(2.28,6.6),point(1.34,7.8),point(0,8.35)],.32,.19,i===3?moss:wood,.14);
        }
      }
      // Full irregular roof rings. Raise the skirt above the opening, with
      // staggered courses of overlapping turf and a leaning crown.
      function roof(t,a,out=0,drop=0){
        const entrance=Math.exp(-((Math.sin(a/2)*4.65)**2));
        const tier=Math.sin(38*t+1.35*Math.sin(3*a+4*t)+.39*Math.cos(a*11));
        const flute=.41*Math.sin(9*a+3*t)+.22*Math.cos(21*a-t)+.18*Math.sin(a*37);
        const radial=.09+10.8*t+8.8*t**3+t*(flute+.47*tier)+out;
        const y=37.3*(1-t)+t*(.86+.44*Math.sin(6*a)+9.0*entrance)-drop;
        return local(5.2*(1-t)**2+radial*Math.sin(a),y,(radial*.84-2.3*entrance*t*t)*Math.cos(a));
      }
      if(atlas){
        const points=[],uvs=[],triangles=[];
        const around=60, levels=40;
        for(let j=0;j<=levels;j++)for(let i=0;i<=around;i++){
          points.push(...roof(j/levels,(i/around-.5)*Math.PI*2));
          uvs.push(i/around,j/levels);
          const n=j*(around+1)+i;
          if(i&&j)triangles.push(n-around-2,n-around-1,n,n-around-2,n,n-1);
        }
        const greens=[5,16,17,21,22,23,24,25,26,27,28,29,30];
        atlas.mesh({points,uvs,triangles},768,320,(i,j)=>{
          const a=(i/768-.5)*Math.PI*2,t=j/320;
          const phase=38*t+1.35*Math.sin(3*a+4*t)+.39*Math.cos(a*11);
          const u=i+Math.floor(2*Math.sin(j*.037+a*14));
          const grain=hs(i,j,11), fibre=hs(u,Math.floor(j/23),13);
          const key=Math.max(0,-Math.sin(a+.1));
          const contour=Math.cos(phase)*.95+.42*Math.cos(9*a+3*t);
          const wet=grain>.86&&fibre>.46?2.45:0;
          const level=1.9+key*4.5+fibre*1.65+grain*1.5+contour+wet+Math.sin(a*33+t*3)*.65;
          return PALETTE[greens[clamp(Math.floor(level),0,12)]];
        },{id:'turf-roof'});
      }
      for(let band=1;band<=6;band++){
        for(let i=0;i<90;i++){
          const a=(i/90-.5)*Math.PI*1.45+rr(-.018,.018);
          const t=(band*6.28-1.35*Math.sin(3*a+band*.65)-.39*Math.cos(a*11)+1.4)/38;
          if(t>.997||Math.abs(a)<.26&&t>.83)continue;
          const v=roof(t,a,.11),len=rr(.3,2.1)*(.5+t);
          const w=roof(t,a,.24,len*.4),tip=roof(t,a,.28,len);
          stem([v,w,tip],rr(.045,.15),.015,i%4?moss:thatch,.16);
        }
      }
      // Pendulous moss strips follow the contour in world space.
      if(atlas)for(let band=2;band<=6;band++){
        const points=[],uvs=[],triangles=[];
        for(let i=0;i<=64;i++){
          const a=-2.6+5.2*i/64;
          const t=Math.min(1,(band*6.28-1.35*Math.sin(3*a+band*.65)-.39*Math.cos(a*11)+1.4)/38);
          const base=roof(t,a,.22);
          for(const j of [0,1]){
            points.push(base[0]+j*.28*Math.sin(a),base[1]+.28-j*3.7,base[2]+j*.28*Math.cos(a));
            uvs.push(i/64,j);
          }
          const n=i*2;
          if(i)triangles.push(n-2,n,n-1,n-1,n,n+1);
        }
        atlas.mesh({points,uvs,triangles},640,32,(i,j)=>{
          const a=(i/640-.5)*5.2, f=hs(i,band,4);
          if(band===6&&Math.abs(a)<.29||j>2+24*f**3+4*Math.sin(a*8)||hs(i,band,1)<.25)return null;
          const key=Math.max(0,-Math.sin(a+.1));
          const value=Math.floor(2+key*4+hs(i,band,6)*3-j*.17+hs(i,j,7));
          return PALETTE[[5,16,17,21,22,23,24,25,26,27,28][clamp(value,0,10)]];
        },{id:'moss-'+band});
      }
      // Radial buttresses anchor both sides of the house in the water.
      for(const side of [-1,1])for(let i=0;i<9;i++){
        const a=side*(.29+i*.22);
        stem([wall(a,8.5),wall(a+.04,5,10.4),wall(a,1.45,13),wall(a+.1,.22,19)],.38,.08,wood,.28);
      }
      // The lantern tree: the hollow in a fork of the trunk catches the moon.
      const bark=PIX.planks({r:[5,16,17,18,46,47,48,49],width:2,along:'y',seed:72,px:.09});
      const bough=(path,r,end,mat=bark)=>stem(path.map(q=>local(...q)),r,end,mat,Math.max(.087,r*.51));
      const jewel=(x,y,z,rx,ry,c)=>S.ball(local(x,y,z),[rx,ry,rx],{r:[c]},{res:Math.max(.06,rx*.62),tag:'bud'});
      const ringY=14.75, ringZ=12.4, radius=2.74;
      if(atlas){
        // Tapered bark reveal between the outer ring and the roof.
        const points=[],uvs=[],triangles=[];
        for(let i=0;i<=40;i++){
          const a=i*Math.PI/20;
          for(let k=0;k<2;k++){
            const r=k?2.84:3.72;
            points.push(...local(r*Math.sin(a),ringY+r*Math.cos(a),k?ringZ:5.7));
            uvs.push(i/40,k);
          }
          const n=i*2;
          if(i)triangles.push(n-2,n,n-1,n-1,n,n+1);
        }
        atlas.mesh({points,uvs,triangles},176,64,(i,j)=>{
          const rim=2*Math.cos(i/176*2*Math.PI+.6)+j/54;
          return PALETTE[[5,16,17,18,19,46,47,48][clamp(Math.floor(2+rim+hs(i,0,9)+hs(i,j,7)),0,7)]];
        },{id:'heartwood'});
        const p=local(-radius,ringY-radius,ringZ);
        atlas.face(p,[radius*1.962,0,radius*.386],[0,2*radius,0],49,49,(i,j)=>{
          const x=i-24,y=j-24,d=Math.hypot(x,y);
          if(d>24)return null;
          if(d>22)return PALETTE[47];
          const gleam=hs(i,j,31)+.6*Math.sin(x*.45+y*.14);
          const light=clamp(Math.floor(5.5-d*.17+y*.048+gleam),0,6);
          return PALETTE[C.MOON[light]];
        },{id:'moonseed'});
      }
      for(const side of [-1,1]){
        const arch=[];
        for(let i=0;i<=18;i++){
          const a=Math.PI*i/18;
          arch.push([side*2.83*Math.sin(a),ringY-2.86*Math.cos(a),ringZ+.14]);
        }
        bough(arch,.42,.23);
        bough([[side*9,.25,15],[side*5,2,13],[side*3.48,5,12],[side*3,8.35,12.4],[side*1.5,10,12.6],[0,11.9,12.7]],.64,.36);
        bough([[side*4,4,12.4],[side*5.2,6.6,11.8],[side*5.8,9,10],[side*8,11,8.25]],.31,.1,moss);
        bough([[0,17.4,12.5],[side*2,18.7,10.5],[side*3.5,21,8],[side*7.7,23.2,5],[side*10,27.7,4],[side*13.4,29.3,3]],.56,.075);
        bough([[side*6.3,22.7,6],[side*10,23.4,5],[side*13,25.8,4],[side*16,26.8,3]],.28,.045);
        bough([[side*8.9,26.1,4],[side*8.65,29.2,4.2],[side*9.2,31.7,4]],.21,.04);
        for(let k=0;k<5;k++){
          const x=side*(9.4+1.24*k),y=23.1+.75*k, length=.94+hs(k,side,91)*2.6;
          bough([[x,y,4.9],[x+.09,y-length,4.9]],.044,.024,wood);
          jewel(x+.09,y-length,4.9,.13,.245,k%2?12:49);
        }
      }
      // A forked sapling in silhouette, in front of the translucent heartwood.
      bough([[0,11.7,12.9],[-.38,13.65,12.9],[.16,15.2,12.9],[-.14,16.3,12.9],[.5,17.46,12.9]],.32,.066,wood);
      for(const side of [-1,1]){
        bough([[-.22,13.38,12.9],[side*1.14,14.55,12.9],[side*1.75,14.8,12.9],[side*2.5,15.54,12.9]],.155,.044,wood);
        bough([[0,15,12.9],[side*.92,15.68,12.9],[side*1.37,17.14,12.9]],.13,.04,wood);
      }
      L(local(-1,15,15),6.8,.82);
      L(local(9.7,26,6.1),6.1,.89);
      // A narrow line of pale lichen along the top of the right fork.
      bough([[6.4,22.94,6.1],[10,23.61,5.1],[13,25.9,4.1],[16,26.86,3.1]],.074,.027,{r:[20]},.09);
      // A lone hooded figure, its hand holding a drooping sprig.
      // Elyra. Art-space joints, world-space rings. The hem stays planted.
      const dzFigure=43.5;
      const neck=P(388,217,dzFigure), elbow=P(384.4,225.5,dzFigure);
      const hand=P(378.2,226.8,dzFigure);
      if(atlas){
        function sweep(id,path,ramp,across=false){
          const points=[],uvs=[],triangles=[],N=12;
          path.forEach(([x,y,r,d],j)=>{
            const [cx,cy,cz]=P(x,y,d);
            for(let i=0;i<=N;i++){
              const a=2*Math.PI*(i/N-.5), w=r*pxM(d);
              points.push(cx+(across?0:w*Math.sin(a)),cy+(across?w*Math.sin(a):0),cz+w*Math.cos(a));
              uvs.push(i/N,j/(path.length-1));
              const n=j*(N+1)+i;
              if(i&&j)triangles.push(n-N-2,n-N-1,n,n-N-2,n,n-1);
            }
          });
          atlas.mesh({points,uvs,triangles},32,24,(x,y)=>{
            const rim=x>=20&&x<25,fold=Math.cos(x*1.6+y*.08);
            return PALETTE[ramp[rim?2:fold>.4?1:0]];
          },{id:'elyra-'+id});
        }
        const cloak=[5,6,8],velvet=[5,16,7],handTone=[17,19,23];
        sweep('robe',[[387.6,215,.3,43.5],[388,217,3.8,43.5],[389,220,4.4,43.5],
          [390,227,4,43.5],[390.6,236,4.8,43.5],[390.7,245.5,6,43.5]],cloak);
        sweep('hood',[[385.8,207,.12,43.5],[386.3,208,2.1,43.5],[385.8,210,3.7,43.5],
          [385,212.4,4.1,43.5],[385.3,214.2,3.4,43.5],[387.6,217.8,3.2,43.5],[388,218,.1,43.5]],velvet);
        sweep('chin',[[383,212,1.8,43.42],[383.6,215.5,1.7,43.42],[384.5,216.4,.15,43.42]],handTone);
        sweep('sleeve',[[387.3,218.2,2.3,43.2],[386.6,221,2.5,43.2],[384.6,225.8,2.35,43.2],[384.4,227,.2,43.2]],velvet);
        sweep('forearm',[[386,225.5,.4,43.18],[384.4,225.5,2.25,43.18],[381,226.4,1.8,43.18],[379.6,226.6,2.1,43.18]],cloak,true);
        sweep('hand',[[380,226.6,1,43.13],[378,226.8,1.25,43.13],[376.9,226.6,.24,43.13]],handTone,true);
        for(let i=0;i<5;i++){
          const dx=(i-2)*1.44, tip=232.6+2*Math.cos(i*2.7);
          sweep('leaf'+i,[[378.2+dx*.42,224,.19,43.16],[378.2,227,.31,43.16],
            [378+dx*.65,230,.52,43.15],[378+dx,tip,.78,43.15],[378+dx-.4,tip+2,.06,43.15]],
            i%2?[17,21,24]:[5,19,22]);
        }
        sweep('bud',[[375.5,231,.12,43.04],[375.5,231.7,.68,43.04],[375.5,232.4,.09,43.04]],[10,12,13]);
      }

      if(atlas && !opts.noWater){
        // Draw the apparition at double resolution. Black sockets and clear
        // negative space between ribs survive minification to the art grid.
        const bone=new Uint8Array(480*240);
        function oval(x,y,w,h,tone){
          for(let j=Math.floor(2*(y-h));j<=2*(y+h);j++)for(let i=Math.floor(2*(x-w));i<=2*(x+w);i++){
            if(((i/2-x)/w)**2+((j/2-y)/h)**2<=1)bone[j*480+i]=tone;
          }
        }
        function line(path,r,c){
          for(let k=1;k<path.length;k++){
            const [x,y]=path[k-1],[u,v]=path[k],n=Math.ceil(4*Math.hypot(x-u,y-v));
            for(let j=0;j<=n;j++)oval(lerp(x,u,j/n),lerp(y,v,j/n),r,r,c);
          }
        }
        for(const side of [-1,1]){
          const draw=(pts,r,c)=>line(pts.map(([x,y])=>[120+x*side,y+(side<0?Math.max(0,x-45)*.13:0)]),r,c);
          // The hands reach back towards the shore. One elbow lies deeper.
          draw([[2,20],[12,17],[24,18],[36,23],[42,22]],1.45,2);
          draw([[42,22],[49,23],[53,30],[63,48],[68,57]],1.75,2);
          draw([[68,57],[71,53],[77,39],[81,29]],1.2,2);
          draw([[66,56],[72,37],[79,28]],.85,1);
          draw([[79,29],[81,24],[80,21]],2,2);
          for(let k=0;k<4;k++)draw([[80,22],[76+k*2,18],[70+k*3,11+Math.abs(k-1)*1.8]],.76,2);
          draw([[78,26],[73,22],[71,19]],.84,2);
          for(const [x,y] of [[43,22],[68,57]])draw([[x-1,y],[x+1,y]],2,2);
          for(let k=0;k<7;k++){
            const y=24+k*5.2, w=25+7*Math.sin(k*.59)-k*.85;
            draw([[2,y],[w*.32,y+.7],[w*.68,y+3],[w*.9,y+6],[w,y+10],[w-.8,y+14]],1,3);
          }
        }
        line([[120,8],[120,73]],1.25,2);
        for(let k=0;k<15;k++)oval(120,12+k*4,2.7,.94,3);
        // Occiput at the near end. Jaw and teeth point towards the sternum.
        oval(120,91,16.5,15,2);
        oval(120,94,14.7,11,1);
        oval(120,78,11.8,9,2);
        for(const side of [-1,1]){
          oval(120+side*7.6,87,5.6,5.1,5);
          line([[120+side*3,91],[120+side*9,93],[120+side*15,90]],1.1,3);
          line([[120+side*15,84],[120+side*10,78],[120+side*9,72]],1.25,3);
          line([[120+side*4,82],[120+side*8,80]],.85,3);
        }
        oval(120,81,2.4,3.8,5);
        line([[111,75],[120,74],[129,75]],1.2,5);
        for(let k=-3;k<=3;k++)line([[120+k*2.6,73],[120+k*2.6,77-Math.abs(k)*.4]],.71,3);
        const points=[],uvs=[],triangles=[];
        for(let k=0;k<=144;k++){
          const y=238+3*k,z=(1.72-.04)/(1.72-P(320,y,1)[1]);
          for(let j=0;j<=8;j++){
            points.push(...P(-320+160*j,y,z));uvs.push(j/8,k/144);
            const n=k*9+j;
            if(k&&j)triangles.push(n-10,n-9,n,n-10,n,n-1);
          }
        }
        atlas.mesh({points,uvs,triangles},1280,432,(i,j)=>{
          const x=i-320,dx=x-389, noise=hs(i,j,42),wave=hs(Math.floor(i/8),j,72);
          const ripple=1.1*Math.sin(j*.52+x*.028)+.75*Math.sin(j*.24)+.45*(wave-.5);
          const col=Math.exp(-Math.abs(dx+ripple*3)/12-j/39);
          const reflected=Math.abs(Math.sin((x+ripple*2)*.054)+.36*Math.sin(x*.13));
          let ink=40+Math.floor(.45+noise*.65+wave*.57+reflected*.87);
          if(Math.abs(dx)<112&&j>=10&&j<128){
            const bx=Math.round(240+2*(dx+ripple*.32)),by=Math.round((j-10)*2+.75*Math.sin(x*.13+j*.23));
            const b=bone[by*480+bx];
            if(b)ink=[40,45,33,34,32,40][b];
            if(b&&b<5&&wave>.83)ink=b===1?43:32;
            if(b&&noise>.96)ink=44;
          }
          // The surface reflection crosses the bones, including the dark robe.
          if(col>.08&&wave>.46&&j<80&&(j<25||wave>.77))ink=EM[clamp(Math.round(5*col),0,5)];
          if(j<29&&Math.abs(dx+ripple)<4+(42-j)*.055)ink=41;
          if(wave>.96&&noise>.18)ink=reflected>.85?44:42;
          if(Math.abs(dx)>93&&wave>.68&&noise>.56&&hs(i>>5,j>>2,9)>.73)ink=noise>.89?10:19;
          // Stray light from the boughs and the brass window, broken by waves.
          const glint=Math.abs(dx+ripple*4);
          const echo=Math.min(Math.abs(glint-85-j*.12),Math.abs(glint-111-j*.11));
          if(echo<6&&j<57&&wave>.78&&noise>.39&&ink<=44)ink=9+(wave>.93?2:0);
          if(glint>23&&glint<33&&j>78&&wave>.78&&noise>.58&&ink<=43)ink=10;
          if(Math.abs(x-183+ripple*6)<23&&j>46&&wave>.84&&ink<=43)ink=noise>.79?11:9;
          const lamp=Math.abs(x-223+ripple*4);
          if(j>43&&j<109&&lamp<12&&wave>.72&&noise>.22)ink=lamp<4?34:32;
          return PALETTE[ink];
        },{id:'mere'});
      }
      const BR_DX = 0.6, BR_DZ = -0.8, BR_PX = 0.8, BR_PZ = 0.6;
      const BR_YAW = Math.atan2(0.8, 0.6);
      const BR_O = [-8.68, 0.95, -7.5];                           // deck-top point at the near-left end of the causeway
      const BR_AT = (u, v, y) => [BR_O[0] + BR_DX * u + BR_PX * v, y, BR_O[2] + BR_DZ * u + BR_PZ * v];
      const brFrame = (roll = 0) => B.frame(BR_YAW, 0, roll);
      const brBox = (u, y, v, hu, hy, hv, mat, opt = {}) => S.box(BR_AT(u, v, y), [hu, hy, hv], mat, Object.assign({ ax: brFrame(opt.roll || 0), res: 0.2, rd: 0.03, tag: 'bridge' }, opt));
      const EDGE_M = { r: [17,18,19,20,20,22] };
      const BU0 = -2.5, BU1 = 9.42, BVW = 1.7, BYT = 0.95, BYB = 0.65;   // deck u-range, half width, top / bottom height
      // deck slab + near edge coping + low far-side kerb
      brBox((BU0 + BU1) / 2, BYB - 0.15, 0, (BU1 - BU0) / 2, 0.15, BVW, PAVE_M, { res: 0.15 });
      brBox((BU0 + BU1) / 2, BYT + 0.012, BVW + 0.06, (BU1 - BU0) / 2, 0.035, 0.085, EDGE_M, { res: 0.14 });
      brBox((BU0 + BU1) / 2, BYT + 0.14, -(BVW + 0.05), (BU1 - BU0) / 2, 0.13, 0.1, BR_M, { res: 0.18 });
      // viewer-side pier face with the arched opening (centre u = 5.9, half-width 0.6, springing y = 0.02)
      const AU = 5.9, AHW = 0.6, ASPRING = 0.02, AV = BVW - 0.15, AY0 = -0.55, AY1 = BYB + 0.03;
      brBox((BU0 + (AU - AHW - 0.12)) / 2, (AY0 + AY1) / 2, AV, ((AU - AHW - 0.12) - BU0) / 2, (AY1 - AY0) / 2, 0.15, BR_M, { res: 0.17 });
      brBox(((AU + AHW + 0.12) + BU1) / 2, (AY0 + AY1) / 2, AV, (BU1 - (AU + AHW + 0.12)) / 2, (AY1 - AY0) / 2, 0.15, BR_M, { res: 0.17 });
      brBox(BU1 + 0.08, (AY0 + AY1) / 2, 0, 0.1, (AY1 - AY0) / 2, BVW, BR_M, { res: 0.18 });            // pier end face
      // voussoir ring (ten lighter wedges per side) + keystone
      for (const sd of [-1, 1]) for (let k = 0; k < 10; k++) {
        const a = ((k + 0.5) / 10) * (Math.PI / 2), rr2 = AHW + 0.085, u = AU + sd * rr2 * Math.cos(a), y = ASPRING + rr2 * Math.sin(a);
        const du = -sd * rr2 * Math.sin(a), dy = rr2 * Math.cos(a);
        brBox(u, y, AV + 0.05, 0.135, 0.088, 0.17, EDGE_M, { roll: Math.atan2(dy, du), res: 0.1 });
      }
      brBox(AU, ASPRING + AHW + 0.13, AV + 0.05, 0.11, 0.095, 0.17, EDGE_M, { roll: 0, res: 0.1 });
      // pitch-black recess seen through the arch + dark water shadow under the deck
      brBox(AU, 0.02, 0.75, 0.95, 0.66, 0.05, DARK_M, { res: 0.35 });
      brBox((BU0 + BU1) / 2, BYB - 0.4, 0.2, (BU1 - BU0) / 2, 0.02, BVW - 0.3, DARK_M, { res: 0.6 });
      // moss spilling over the deck edge and trailing down the pier face
      for (const u of [-2.0, -1.4, -0.7, 0.1, 0.9, 1.6, 2.3, 2.9, 3.5, 4.1, 4.7, 5.2, 6.8, 7.3, 7.9, 8.4, 8.9]) {
        const len = rr(0.18, 0.62), du = rr(-0.07, 0.07), q = rnd();
        S.tube([BR_AT(u, BVW + 0.1, BYT - 0.01), BR_AT(u + du, BVW + 0.13, BYT - 0.01 - len * 0.45), BR_AT(u + du * 1.7, BVW + 0.11, BYT - 0.01 - len)], 0.06, 0.032, q < 0.35 ? MOSS_HI : q < 0.65 ? MOSS_P : MOSS_DK, { res: 0.085, rd: 0.01, tag: 'moss', target: { castsShadow: false } });
      }

      // A few patches of honey fungus on the shore, with caps lit from above.
      const amber={r:[9,10,11,12,13,14]}, stalk={r:[17,18,46,47,48]};
      for(const [x,z] of [[-13,11],[-10,12],[9,12],[13,10]]){
        for(let i=0;i<6;i++){
          const a=x+rr(-1.25,1.25), b=z+rr(-.6,.6), h=rr(.42,1.48);
          stem([local(a,.18,b),local(a+.13,h,b)],.052,.034,stalk,.07);
          S.ball(local(a+.13,h,b),[.26,.105,.23],amber,{res:.08,tag:'cap'});
        }
      }
      for(let k=0;k<76;k++){
        const a=rr(-1.42,1.42);
        if(Math.abs(a)<.16)continue;
        const x=18*Math.sin(a), z=12.4*Math.cos(a);
        stem([local(x,.12,z),local(x+rr(-.42,.42),rr(.25,1.04),z+.12)],.085,.012,thatch,.098);
      }
      L(local(-11,2,12),4,.72);
      L(local(10,2,12),4,.55);
      L(BR_AT(5,2,3.8),6,.55);
      // A brass seed lantern left at the end of the stone crossing.
      const iron={r:[5,16,17,46,47,48,49]}, lichen={r:[16,17,19,21,22,23]};
      const post=(u,v,h)=>BR_AT(6.6+u,.74+v,h+.95);
      for(const [h,w,r] of [[.09,.29,.09],[.28,.19,.16],[.48,.24,.055]]){
        S.box(post(0,0,h),[w,r,w],BR_M,{res:.065,rd:.02,tag:'plinth'});
      }
      stem([post(0,0,.49),post(-.08,0,1.14),post(-.03,0,1.78),post(.14,0,2.1),post(.54,0,2.25),post(.84,0,2.12),post(.89,0,1.93)],.075,.034,iron,.043);
      stem([post(-.04,0,1.14),post(.19,0,1.68),post(.42,0,1.86),post(.58,0,1.79),post(.5,0,1.68)],.043,.021,iron,.038);
      stem([post(.82,0,2.12),post(.82,0,1.82)],.024,.018,iron,.035);
      const lantern=post(.82,0,1.54);
      S.ball(lantern,[.15,.22,.15],{r:[36]},{res:.04,tag:'lantern'});
      S.ball([lantern[0],lantern[1],lantern[2]+.105],[.085,.15,.07],{r:[38]},{res:.03,tag:'lantern'});
      for(let k=0;k<6;k++){
        const a=k*Math.PI/3, at=(r,h)=>[lantern[0]+Math.cos(a)*r,lantern[1]+h,lantern[2]+Math.sin(a)*r];
        stem([at(.02,.31),at(.16,.15),at(.18,-.045),at(.09,-.21),at(.01,-.33)],.026,.018,iron,.035);
      }
      L([lantern[0],lantern[1]+.09,lantern[2]+.24],2.35,.93);
      for(let k=0;k<36;k++){
        const u=hs(k,17,91)*8;
        S.ball(BR_AT(u,1.71,.97),[.14,.043,.095],lichen,{res:.068,tag:'moss'});
      }
      // The lantern throws a narrow, broken turquoise reflection below the bridge.
      // Worn copings catch the light; ivy only hangs from the damp joints.
      for(let k=0;k<11;k++){
        const u=.18+k*.83;
        brBox(u,1.005,1.68,.394,.052,.13,BR_M,{res:.082});
        if(k===6||k===7)continue;
        for(let j=0;j<3;j++){
          const a=u+.32+hs(k,j,86)*.085, drop=.11+.42*hs(j,k,81);
          const tip=BR_AT(a,1.85,1-drop);
          stem([BR_AT(a,1.81,1.06),tip],.025,.011,lichen,.04);
          S.ball(tip,[.04,.058,.022],lichen,{res:.036,tag:'ivy'});
        }
      }
      L(BR_AT(5,2.4,2.4),3.7,.7);
      // Indigo bellflowers, spaced in small groups along the waterline.
      for(const [cx,cz] of [[-16,9],[-9,14],[-6,14],[7,14],[11,12],[15,10]]){
        for(let i=0;i<5;i++){
          const x=cx+hs(i,cx,2)*2-1,y=.55+hs(i,cx,5)*1.5,z=cz+hs(i,cx,1);
          bough([[x,.06,z],[x+.12,y-.2,z],[x-.08,y,z]],.049,.03,moss);
          jewel(x-.11,y,z,.11,.21,i%2?57:4);
          jewel(x-.14,y+.12,z+.04,.07,.07,58);
        }
      }
      // A watch owl perched on the arch. The head and chest have distinct
      // meshes, so the neck can swivel without twisting the wings or the feet.
      const perch=post(.47,0,2.25);
      const owl=(x,y,z)=>[perch[0]+x,perch[1]+y,perch[2]+z];
      if(atlas){
        function plumage(id,sections,paint){
          const points=[],uvs=[],triangles=[],N=28;
          sections.forEach(([y,w,d],k)=>{
            for(let i=0;i<=N;i++){
              const a=(i/N-.5)*Math.PI*2;
              const ear=id==='owl-head'&&k===1?.12*Math.exp(-((Math.abs(a)-1.12)**2)/.08):0;
              points.push(...owl(w*Math.sin(a),y+ear,d*Math.cos(a)));
              uvs.push(i/N,k/(sections.length-1));
              const n=k*(N+1)+i;
              if(i&&k)triangles.push(n-N-2,n-N-1,n,n-N-2,n,n-1);
            }
          });
          atlas.mesh({points,uvs,triangles},80,24,(i,j)=>PALETTE[paint(i-39.5,j)],{id});
        }
        plumage('owl-breast',[[.62,.02,.02],[.54,.195,.16],[.39,.225,.21],[.2,.19,.15],[.08,.12,.1],[.06,.02,.02]],(x,y)=>{
          if(Math.abs(x)>8)return x<0&&Math.abs(x)<15?47:17;
          if(y>20)return 17;
          const feather=(y+Math.floor(Math.abs(x)%4))%5;
          return feather===0?47:feather===1?49:48;
        });
        plumage('owl-head',[[.86,.001,.001],[.82,.21,.15],[.71,.265,.21],[.59,.23,.19],[.48,.16,.13],[.45,.02,.02]],(x,y)=>{
          const u=Math.abs(x),d=Math.hypot(u-5.3,y-11);
          if(d<2.6)return u>4.5&&u<6?5:15;
          if(u<1.6&&y>11&&y<16)return 13;
          if(d<4)return 5;
          if(d<6.3)return y<9?50:48;
          return x<0&&y<8?49:y<7?47:17;
        });
        for(const side of [-1,1]){
          stem([owl(side*.09,.14,.05),owl(side*.09,.025,.07),owl(side*.09,-.02,.08)],.035,.013,{r:[49]},.03);
          stem([owl(side*.18,.49,0),owl(side*.215,.27,-.05),owl(side*.14,.06,-.19)],.075,.012,bark,.05);
        }
        // Thin wave fronts on the water, distinct from the moving refraction.
        for(const [k,x,z] of [[0,-1.7,7.8],[1,5.3,9.3],[2,-2.46,6.1]]){
          const points=[],uvs=[],triangles=[];
          for(let i=0;i<=48;i++){
            const angle=i*Math.PI/24;
            for(let j=0;j<2;j++){
              const radius=1-j*.105;
              points.push(x+radius*Math.cos(angle),.063,-z+radius*Math.sin(angle));
              uvs.push(i/48,j);
            }
            const n=i*2;
            if(i)triangles.push(n-2,n,n-1,n-1,n,n+1);
          }
          atlas.mesh({points,uvs,triangles},96,2,(i,j)=>hs(i>>2,k,3)<.24?null:PALETTE[j?45:34],{id:'wake-'+k});
        }
      }
      // Batched motes use a single region; no additional lights or passes.
      if(atlas){
        const points=[],uvs=[],triangles=[];
        for(let i=0;i<32;i++){
          const x=(i%2?-1:1)*(4+hs(i,8,2)**2*20), y=.58+hs(i,4,9)**2*9;
          const z=13+hs(i,7,2)*10,r=.14+hs(i,3,7)*.15;
          for(const [u,v] of [[0,0],[1,0],[0,1],[1,1]]){
            points.push(...local(x+(u-.5)*2*r,y+(1-v)*2*r,z));uvs.push(u,v);
          }
          const k=i*4;
          triangles.push(k,k+1,k+2,k+2,k+1,k+3);
        }
        atlas.mesh({points,uvs,triangles},5,5,(i,j)=>{
          const r=Math.hypot(i-2,j-2);
          return r>1.8?null:PALETTE[r<1?15:r<1.4?27:23];
        },{id:'marsh-lights'});
      }
      // Massive dark trunks at the edge of the clearing.
      for(const [x,z,r,lean] of [[-13,38,44,55],[83,62,20,19],[261,63,26,21],[588,61,18,-15],[669,40,43,-21]]){
        const limb=(path,a,b)=>tubeS(path,a,b,z,wood,{res:.88,tag:'tree'});
        limb([[x,246],[x+lean*.2,171],[x+lean*.65,70],[x+lean,-105]],r,r*.61);
        for(const d of [-1,1]){
          limb([[x,174],[x+d*r,222],[x+d*2*r,239],[x+d*3*r,245]],r*.77,1);
          const y=x===261&&d<0?49:65+hs(x,d,41)*78;
          limb([[x+lean*.52,y],[x+d*34,y-35],[x+d*72,y-52],[x+d*95,y-95]],r*.22,.35);
        }
      }
      // Finer branches frame the moon at a second depth.
      for(const [x,y,dir] of [[93,162,1],[269,74,-1],[586,130,-1],[80,208,1]]){
        const branch=(path,r)=>tubeS(path.map(([u,v])=>[x+dir*u,y+v]),r,.28,54,wood,{res:.16,tag:'bough'});
        branch([[0,0],[22,-26],[36,-29],[52,-35],[65,-48],[78,-53],[94,-74]],3.2);
        branch([[37,-30],[50,-54],[49,-69],[57,-82]],1.15);
        branch([[63,-46],[88,-46],[108,-57]],1.06);
        for(let i=0;i<8;i++){
          const dx=23+i*4,dy=-26-i*1.4;
          branch([[dx,dy],[dx-1,dy+8+hs(x,i,9)*26]],.59);
        }
      }
      L(local(0,3.8,12),5,.45);
      // ================================================================ BAKE / FINISH
      S.bake();
      const W = B.finish({
        cam: fpCam(0, A.PITCH),
        detail: HK, radius: 110, dither: 0.22,
        look: { pixel: true },
        ...(atlas ? { spriteSurfaces: atlas.finish() } : {}),
        volumeQuality: { scale: 4, steps: 12 },
        atmosphere: [
          K.atmosphere.sphere({ at: lantern, radius: .55, density: .22, color: '#409a82' }),
          K.atmosphere.sphere({ at: local(0,14.75,13.5), radius: 3.75, density: .021, color: '#c57834' }),
          K.atmosphere.sphere({ at: P(387, 222, 41), radius: 4.4, density: 0.018, color: '#1f8259' }),
          K.atmosphere.sphere({ at: P(150, 40, 70), radius: 17, density: 0.02, color: '#33254e' }),
          K.atmosphere.sphere({ at: P(520, 60, 70), radius: 15, density: 0.018, color: '#2c2046' })
        ],
        emissiveFinishes: [
          { id: 'door-glow', select: { object: 'door-glow' }, core: { color: '#b0f7c8', strength: 0.75 },
            glow: { color: '#2aa56c', radius: 2.8, strength: 0.38, depthBias: 0.03 } }
        ],
        // the engine only draws scenes that carry at least one area-light record; the hut has no dynamic area light, so
        // this dormant zero-intensity entry keeps the render path alive (same trick as the Black Keep's 'keep-dormant')
        areaLights: [
          { id: 'hut-dormant', at: [0, 1.72, -24], normal: [0, 0.1, 1], shape: 'disk', size: [1, 1], radius: 2, intensity: 0, color: '#000000', sampleGrid: 1, shadows: false, visible: false, reflection: false }
        ]
      });

      // Move only lake UVs. Keep both ends of each atlas row inside its tile.
      const surface=W.spriteSurfaces;
      const lake=surface?.surfaceCharts?.find(c=>c.id==='mere');
      const elyra=surface?.surfaceCharts?.filter(c=>c.id?.startsWith('elyra-'))||[];
      if(lake && opts.idle!==false){
        const {first,end,region}=lake,vertices=surface.vertices;
        const body=elyra.map(c=>({name:c.id.slice(6),at:c.first*5,rest:vertices.slice(c.first*5,c.end*5)}));
        const ease=(t,a,b)=>{const u=clamp((t-a)/(b-a),0,1);return u*u*(3-2*u);};
        function gather(t){
          // Raise the herbs, pause, then turn the hood before the hand lowers.
          const lift=ease(t,1.1,3.45)-ease(t,5.25,7.23);
          const twist=ease(t,3.82,4.18)-ease(t,5.93,6.85);
          const pinch=ease(t,2.7,3.05)-ease(t,3.2,3.64);
          const angle=-1.24*lift-.085*pinch, ca=Math.cos(angle),sa=Math.sin(angle);
          const nod=.29*lift-.24*twist, cn=Math.cos(nod),sn=Math.sin(nod);
          const sway=-.071*lift+.021*Math.sin(t*Math.PI/2);
          const hx=hand[0]-elbow[0],hy=hand[1]-elbow[1];
          const dx=hx*(ca-1)-hy*sa,dy=hx*sa+hy*(ca-1);
          for(const {name,at,rest} of body){
            for(let i=0;i<rest.length;i+=5){
              let x=rest[i],y=rest[i+1],z=rest[i+2];
              if(name==='hood'||name==='chin'){
                const u=x-neck[0],v=y-neck[1],w=z-neck[2];
                const turn=.61*twist;
                x=neck[0]+(u*cn-v*sn)*Math.cos(turn)+w*Math.sin(turn);
                y=neck[1]+u*sn+v*cn;
                z=neck[2]+w*Math.cos(turn)-(u*cn-v*sn)*Math.sin(turn);
              }else if(name==='forearm'||name==='hand'){
                const u=x-elbow[0],v=y-elbow[1];
                x=elbow[0]+u*ca-v*sa;y=elbow[1]+u*sa+v*ca;
              }else if(name.startsWith('leaf')||name==='bud'){
                const weight=clamp((hand[1]-y)/.85,0,1);
                x+=dx+weight*(.087*Math.sin(t*5)*lift-.12*pinch);
                y+=dy+weight*.04*pinch;
              }
              const follow=name==='robe'?clamp((y-.08)/3,0,1):1;
              vertices[at+i]=x+sway*follow;
              vertices[at+i+1]=y+.044*follow*Math.sin(Math.PI*t/2);
              vertices[at+i+2]=z;
            }
          }
        }
        const rows=new Map();
        for(let k=first;k<end;k++){
          const i=5*k+3, u=vertices[i], y=vertices[i+1]-region.y;
          if(y>6&&y<160&&u>region.x+1&&u<region.x+region.width-1)
            {
              if(!rows.has(y))rows.set(y,{gain:Math.min(1,(y-6)/18,(160-y)/40),indices:[]});
              rows.get(y).indices.push({i,u});
            }
        }
        const swarm=surface.surfaceCharts.find(c=>c.id==='marsh-lights');
        const start=swarm.first*5, rest=vertices.slice(start,swarm.end*5);
        const moving=surface.surfaceCharts.filter(c=>c.id==='owl-head'||c.id.startsWith('wake-')).map(c=>({
          id:c.id,base:c.first*5,rest:vertices.slice(c.first*5,c.end*5)
        }));
        let last=-1;
        W.anim={update(dt,time){
          const frame=Math.floor(time*24);
          if(frame===last)return;
          last=frame;
          gather(((frame%192)+192)%192/24);
          const t=frame*Math.PI/96;
          for(const [y,{gain,indices}] of rows){
            const du=gain*((.62+.62*Math.exp(-y/36))*Math.sin(y*.21-2*t)+.25*Math.sin(y*.37+3*t));
            for(const {i,u} of indices)vertices[i]=u+du;
          }
          for(let k=0;k<rest.length;k+=30){
            const phase=k*.057, dx=.36*Math.sin(phase+t), dy=.22*Math.cos(phase+2*t);
            const size=.62+.42*Math.sin(phase+3*t);
            for(let j=k;j<k+30;j+=5){
              vertices[start+j]=rest[k]+dx+(rest[j]-rest[k])*size;
              vertices[start+j+1]=rest[k+1]+dy+(rest[j+1]-rest[k+1])*size;
              vertices[start+j+2]=rest[k+2]+(rest[j+2]-rest[k+2])*size;
            }
          }
          for(const piece of moving){
            const {base,rest:r,id}=piece;
            if(id==='owl-head'){
              const angle=.15+.68*Math.tanh(4*Math.sin(t-.8));
              const co=Math.cos(angle),si=Math.sin(angle);
              for(let i=0;i<r.length;i+=5){
                const x=r[i]-perch[0],z=r[i+2]-perch[2];
                vertices[base+i]=perch[0]+x*co+z*si;
                vertices[base+i+1]=r[i+1]-.035*Math.sin(t*2)**8;
                vertices[base+i+2]=perch[2]-x*si+z*co;
              }
            }else{
              const k=Number(id.slice(-1)),age=((frame/96+k*.33)%1+1)%1;
              const dist=.045+.91*Math.sqrt(age);
              const cx=r[0]-1,cz=r[2];
              for(let i=0;i<r.length;i+=5){
                const x=r[i]-cx,z=r[i+2]-cz;
                const len=Math.hypot(x,z);
                const scale=dist*(1-(1-len)*(1-age)**1.35)/len;
                vertices[base+i]=cx+x*scale;
                vertices[base+i+2]=cz+z*scale;
              }
            }
          }
          SpriteSurface.markGeometryDirty(surface,{first:elyra[0].first,count:swarm.end-elyra[0].first});
        }};
      }
      W.fpCam = fpCam;
      W.lookLimits = LOOK;
      W.homePitch = A.PITCH;
      W.eye = EYE.slice();
      W.getHotspots = () => [];
      W.playerSpot = [0, 0];
      return W;
    }

    return { id: 'herbalist_exterior', name: "Elyra's Hut", blurb: "The herbalist's mossy house on the black mere - and something vast drowned under the water.", seed: 33, interior: false, artWidth: 640, artHeight: 360, build };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = makeHerbalistScene;
  else root.EGMakeHerbalist = makeHerbalistScene;
})(typeof globalThis !== 'undefined' ? globalThis : this);
