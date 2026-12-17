#!/usr/bin/env node
// Generate the phone/tablet cast LOD used by Elderglen v2: public/scene/ink_cast_lod.js.
//
// The imported Mira/Bram meshes (public/scene/ink_cast.js, ~29k/26.5k vertices and ~39k/37.6k triangles) are CPU
// skinned every frame and re-uploaded as non-indexed draw buffers. On phones that dominates the character budget, so
// this tool builds a deformation-safe LOD:
//
//   * Every vertex in a skin-blend zone (two-bone weights between 2% and 98%) and its 1-ring of neighbours is kept
//     EXACTLY as authored (original position, UV, weights, triangles). Those are the shoulders/armpits/sleeves,
//     elbows, wrists, waist, hips, knees and neck - the places where coarse triangles would tear or stretch cloth.
//   * Only rigid interiors (single-bone regions: upper arms, forearms, hands, torso bulk, thighs, shins, boots, hair)
//     are vertex-clustered on a small 3D grid, per bone + per UV chart (so the pigment atlas stays valid), and the
//     triangles that collapse are dropped. Rigid regions move as one bone, so this cannot introduce weight tearing.
//
// Skin weights are stored in the LOD (part/part2/skinW) so cast.js uses the full mesh's weights verbatim instead of
// re-deriving them from coarser positions. Do NOT replace this with plain global vertex clustering: that was shipped
// once and visibly broke Mira's left arm/sleeves in cheer/sit/kneel/crouch because sparse triangles spanned the sharp
// arm-capsule weight gradient.
//
// Usage: node tools/gen-lod.cjs [cellSize=0.03] [keepRings=1] [outFile]
//        node tools/gen-lod.cjs                  (regenerate the shipped LOD)
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SOURCE = path.join(ROOT, 'public', 'scene', 'ink_cast.js');
const CAST = path.join(ROOT, 'public', 'scene', 'cast.js');
const cell = Number(process.argv[2] || 0.03);
const rings = Number(process.argv[3] === undefined ? 1 : process.argv[3]);
const outFile = path.resolve(process.argv[4] || path.join(ROOT, 'public', 'scene', 'ink_cast_lod.js'));
if (!(cell > 0)) { console.error('Cell size must be a positive number'); process.exit(1); }
if (!(rings >= 0 && rings <= 4)) { console.error('keepRings must be 0..4'); process.exit(1); }

require(SOURCE);
const IC = globalThis.EGInkCast;
if (!IC || !IC.DATA) { console.error('ink_cast.js did not expose EGInkCast'); process.exit(1); }
const G = require(CAST);
if (!G || typeof G.inkWeight !== 'function') { console.error('cast.js did not expose inkWeight'); process.exit(1); }

// Union-find over triangles sharing an edge: vertices only merge inside the same UV chart.
function chartRoots(tri) {
  const nt = tri.length / 3, parent = new Int32Array(nt);
  for (let i = 0; i < nt; i++) parent[i] = i;
  const find = i => { let r = i; while (parent[r] !== r) r = parent[r]; while (parent[i] !== r) { const n = parent[i]; parent[i] = r; i = n; } return r; };
  const edges = new Map();
  for (let t = 0; t < nt; t++) {
    const a = tri[t * 3], b = tri[t * 3 + 1], c = tri[t * 3 + 2];
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      const key = u < v ? u * 65536 + v : v * 65536 + u;
      const e = edges.get(key);
      if (e === undefined) edges.set(key, t);
      else if (e !== t) { const ra = find(e), rb = find(t); if (ra !== rb) parent[ra] = rb; }
    }
  }
  const root = new Int32Array(nt);
  for (let t = 0; t < nt; t++) root[t] = find(t);
  return root;
}

const b64 = buf => Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength).toString('base64');
const quant = (v, lo, hi) => Math.max(0, Math.min(65535, Math.round((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * 65535)));
const out = { pal: IC.DATA.pal, w: IC.DATA.texW, h: IC.DATA.texH, tex: IC.DATA.tex };

for (const name of ['mira', 'bram']) {
  const D = IC.get(name), nv = D.points.length / 3, nt = D.indices.length / 3;
  // 1. Source skin weights (same function cast.js uses for the full mesh) and blend-zone flags.
  const part = new Uint8Array(nv), part2 = new Uint8Array(nv), wt = new Float32Array(nv), flex = new Uint8Array(nv);
  for (let i = 0; i < nv; i++) {
    const r = G.inkWeight(name, D.points[i * 3], D.points[i * 3 + 1], D.points[i * 3 + 2]);
    part[i] = r[0]; wt[i] = r[1]; part2[i] = r[2] || 0;
    if (part[i] !== part2[i] && wt[i] > 0.02 && wt[i] < 0.98) flex[i] = 1;
  }
  // 2. Weld coincident vertices (UV seams) so neighbour rings cross seams, then mark kept zones = flex + rings.
  const weld = new Int32Array(nv), weldId = new Map(), groups = [];
  for (let i = 0; i < nv; i++) {
    const key = Math.round(D.points[i * 3] * 1e4) + ',' + Math.round(D.points[i * 3 + 1] * 1e4) + ',' + Math.round(D.points[i * 3 + 2] * 1e4);
    let g = weldId.get(key);
    if (g === undefined) { g = groups.length; weldId.set(key, g); groups.push([]); }
    weld[i] = g; groups[g].push(i);
  }
  const nbr = Array.from({ length: groups.length }, () => new Set());
  for (let t = 0; t < nt; t++) {
    const a = weld[D.indices[t * 3]], b = weld[D.indices[t * 3 + 1]], c = weld[D.indices[t * 3 + 2]];
    nbr[a].add(b); nbr[a].add(c); nbr[b].add(a); nbr[b].add(c); nbr[c].add(a); nbr[c].add(b);
  }
  const keepGroup = new Uint8Array(groups.length);
  for (let g = 0; g < groups.length; g++) if (groups[g].some(i => flex[i])) keepGroup[g] = 1;
  for (let r = 0; r < rings; r++) {
    const cur = keepGroup.slice();
    for (let g = 0; g < groups.length; g++) if (cur[g]) for (const nb of nbr[g]) keepGroup[nb] = 1;
  }
  // 3. UV chart per vertex (via its first triangle).
  const roots = chartRoots(D.indices), vroot = new Int32Array(nv).fill(-1);
  for (let t = 0; t < nt; t++) for (let c = 0; c < 3; c++) { const i = D.indices[t * 3 + c]; if (vroot[i] < 0) vroot[i] = roots[t]; }
  // 4. New vertex table: kept vertices keep their exact position/UV/weights; rigid vertices map to bone+chart+cell clusters.
  const newOf = new Int32Array(nv).fill(-1), pts = [];
  const addVertex = () => (pts.push({ x: 0, y: 0, z: 0, u: 0, v: 0, n: 0, p1: 0, p2: 0, f: 1, keep: false }), pts.length - 1);
  const cluster = new Map();
  for (let i = 0; i < nv; i++) {
    if (keepGroup[weld[i]]) {
      const k = addVertex(); newOf[i] = k; const p = pts[k];
      p.x = D.points[i * 3]; p.y = D.points[i * 3 + 1]; p.z = D.points[i * 3 + 2]; p.u = D.uvs[i * 2]; p.v = D.uvs[i * 2 + 1];
      p.n = 1; p.keep = true; p.p1 = part[i]; p.p2 = part2[i]; p.f = wt[i];
      continue;
    }
    const bone = part[i] === part2[i] || wt[i] >= 0.98 ? part[i] : part2[i];
    const key = bone + ':' + vroot[i] + ':' + Math.round(D.points[i * 3] / cell) + ',' + Math.round(D.points[i * 3 + 1] / cell) + ',' + Math.round(D.points[i * 3 + 2] / cell);
    let k = cluster.get(key);
    if (k === undefined) { k = addVertex(); cluster.set(key, k); pts[k].p1 = bone; pts[k].p2 = bone; }
    newOf[i] = k; const p = pts[k];
    p.x += D.points[i * 3]; p.y += D.points[i * 3 + 1]; p.z += D.points[i * 3 + 2]; p.u += D.uvs[i * 2]; p.v += D.uvs[i * 2 + 1]; p.n++;
  }
  const nv2 = pts.length;
  for (const p of pts) { p.x /= p.n; p.y /= p.n; p.z /= p.n; p.u /= p.n; p.v /= p.n; }
  // 5. Rebuild triangles through the new vertices (mixed kept/clustered triangles stay watertight).
  const idx = [], seen = new Set(); let degenerate = 0, duplicate = 0;
  for (let t = 0; t < nt; t++) {
    const a = newOf[D.indices[t * 3]], b = newOf[D.indices[t * 3 + 1]], c = newOf[D.indices[t * 3 + 2]];
    if (a === b || b === c || a === c) { degenerate++; continue; }
    const q = [a, b, c].sort((x, y) => x - y), key = q[0] * 1e8 + q[1] * 1e4 + q[2];
    if (seen.has(key)) { duplicate++; continue; } seen.add(key); idx.push(a, b, c);
  }
  const pos = new Uint16Array(nv2 * 3), uv = new Uint16Array(nv2 * 2), P1 = new Uint8Array(nv2), P2 = new Uint8Array(nv2), W = new Uint16Array(nv2);
  for (let k = 0; k < nv2; k++) {
    const p = pts[k];
    pos[k * 3] = quant(p.x, -1.25, 1.25); pos[k * 3 + 1] = quant(p.y, 0, 2.05); pos[k * 3 + 2] = quant(p.z, -1.25, 1.25);
    uv[k * 2] = Math.round(Math.max(0, Math.min(1, p.u)) * 65535); uv[k * 2 + 1] = Math.round(Math.max(0, Math.min(1, p.v)) * 65535);
    P1[k] = p.p1; P2[k] = p.p2; W[k] = p.keep ? Math.round(Math.max(0, Math.min(1, p.f)) * 65535) : 65535;
  }
  out[name] = { nv: nv2, nt: idx.length / 3, part: b64(P1), part2: b64(P2), wt: b64(W), pos: b64(pos), uv: b64(uv), idx: b64(new Uint16Array(idx)) };
  const kept = pts.filter(p => p.keep).length;
  console.log(`${name}: ${nv} -> ${nv2} verts, ${nt} -> ${idx.length / 3} tris (kept ${kept} blend-zone verts, ${nv2 - kept} rigid clusters; dropped ${degenerate} collapsed, ${duplicate} duplicate)`);
}

const js = `// Elderglen v2 phone/tablet cast LOD — GENERATED by tools/gen-lod.cjs (do not edit by hand).
// Deformation-safe LOD of the imported Mira/Bram ink meshes in ink_cast.js: every skin-blend zone (shoulders, arms,
// waist, hips, knees, neck) keeps the exact source vertices/triangles/weights; only single-bone interiors are
// clustered (cell ${cell}, ${rings}-ring kept border, per bone + UV chart). Same palette, pigment atlas and rigging,
// with ~half the vertices/triangles and stored skin weights so it deforms like the full mesh. Desktop keeps ink_cast.js.
(function (root) {
  const DATA = {
    pal: ${JSON.stringify(out.pal)}, texW: ${out.w}, texH: ${out.h},
    tex: "${out.tex}",
${['mira', 'bram'].map(n => `    ${n}: { nv: ${out[n].nv}, nt: ${out[n].nt}, idxType: 16, part: "${out[n].part}", part2: "${out[n].part2}", wt: "${out[n].wt}", pos: "${out[n].pos}", uv: "${out[n].uv}", idx: "${out[n].idx}" }`).join(',\n')}
  };
  function unb64(s) { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  const cache = {};
  function decode(id) {
    const D = DATA[id]; if (!D) return null;
    const pq = new Uint16Array(unb64(D.pos).buffer), uq = new Uint16Array(unb64(D.uv).buffer);
    const points = new Float32Array(D.nv * 3), uvs = new Float32Array(D.nv * 2);
    for (let i = 0; i < D.nv; i++) {
      points[i * 3] = pq[i * 3] / 65535 * 2.5 - 1.25; points[i * 3 + 1] = pq[i * 3 + 1] / 65535 * 2.05; points[i * 3 + 2] = pq[i * 3 + 2] / 65535 * 2.5 - 1.25;
      uvs[i * 2] = uq[i * 2] / 65535; uvs[i * 2 + 1] = uq[i * 2 + 1] / 65535;
    }
    const raw = unb64(D.idx);
    const indices = D.idxType === 16 ? new Uint16Array(raw.buffer) : new Uint32Array(raw.buffer);
    const tex = cache.tex || (cache.tex = new Uint8Array(unb64(DATA.tex)));
    const part = unb64(D.part), part2 = unb64(D.part2), wt = new Uint16Array(unb64(D.wt).buffer), skinW = new Float32Array(D.nv);
    for (let i = 0; i < D.nv; i++) skinW[i] = wt[i] / 65535;
    return { points, uvs, indices, tex, pal: DATA.pal, w: DATA.texW, h: DATA.texH, part, part2, skinW };
  }
  root.EGInkCast = { DATA, get(id) { return cache[id] || (cache[id] = decode(id)); } };
})(typeof window !== 'undefined' ? window : globalThis);
`;
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, js);
console.log(`wrote ${path.relative(ROOT, outFile)} (${js.length} bytes)`);
