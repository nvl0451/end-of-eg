#!/usr/bin/env python3
"""Stage 3 of the GLB -> Ink Studio character pipeline: pack the reduced, UV-mapped characters and
their indexed-pigment texture into examples/elderglen/assets/ink_cast.js.

Inputs (produced by prep_cast_mesh.py + simplify_cast.mjs):
  <work>/mira_reduced.json, <work>/bram_reduced.json   (points, triangles, corner UVs from KIT QEM)
  <glb>/Color_*.jpg                                   (the Tripo baseColor atlas)
Output:
  assets/ink_cast.js  ->  window.EGInkCast.get(id) = { points, uvs, indices, tex, pal, w, h }
  * points   Float32Array nv*3   character space (2.0 tall, feet y=0, facing +Z, spine on x=0)
  * uvs      Float32Array nv*2   original atlas UVs (top-left origin, as in the texture)
  * indices  Uint16Array  nt*3
  * tex      Uint8Array w*h      palette indices into pal (CAST_PAL, scene palette 34..63)
  * pal      [0xRRGGBB ...]
"""
import sys, os, glob, json, base64, time
import numpy as np
from PIL import Image

WORK = sys.argv[1] if len(sys.argv) > 1 else '/tmp/eg/meshwork'
GLB = sys.argv[2] if len(sys.argv) > 2 else '/tmp/eg/glb'
OUT = sys.argv[3] if len(sys.argv) > 3 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'ink_cast.js')
TEXRES = int(os.environ.get('TEXRES', '512'))
CAST = [0xe6b092,0xc98a66,0x94614a,0xf3d1ba,0x75503b,0x16110f,0x38281d,0xa44c28,0xcdc9c1,0x82735e,
        0x65222a,0x973c34,0x294d41,0x4f7a62,0x1c2a3a,0x44265e,0x66503c,0xcdb995,0x9aa3a8,0x44505a,
        0xc9973f,0xe08a3a,0x0d0a09,0x3b6ea5,0x4f9a66,0x6fe0d0,0xa274ff,0xff3b3b,0xeee5d2,0x8c6f52]
PAL = np.array([[(c >> 16) & 255, (c >> 8) & 255, c & 255] for c in CAST], dtype=np.float32)
WGT = np.array([2.0, 3.4, 1.6], dtype=np.float32)

def quantize(col):
    d = (((col[:, None, :] - PAL[None, :, :]) ** 2) * WGT).sum(2)
    q = d.argmin(1)
    sat = col.max(1) - col.min(1)
    lock = np.isin(q, [8, 17, 28]) & (sat > 26)
    if lock.any():
        d2 = d[lock].copy(); d2[:, [8, 17, 28]] = 1e9
        q[lock] = d2.argmin(1)
    return q

# ---------- indexed-pigment atlas: Tripo baseColor -> TEXRES^2 -> 30-swatch CAST_PAL ----------
t0 = time.time()
tex_img = np.array(Image.open(glob.glob(os.path.join(GLB, 'Color_*.jpg'))[0]).convert('RGB'))
small = np.array(Image.fromarray(tex_img).resize((TEXRES, TEXRES), Image.BOX)).astype(np.float32)
tid = quantize(small.reshape(-1, 3)).astype(np.uint8).reshape(TEXRES, TEXRES)
print(f'pigment atlas {TEXRES}x{TEXRES}: {len(np.unique(tid))} swatches used, {time.time()-t0:.1f}s')

def b64(a):
    return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode('ascii')

out = {}
for name in ('mira', 'bram'):
    R = json.load(open(os.path.join(WORK, f'{name}_reduced.json')))
    P = np.array(R['points'], dtype=np.float64); T = np.array(R['triangles'], dtype=np.int64); U = np.array(R['uvs'], dtype=np.float64)
    nv, nt = len(P), len(T)
    # one UV per vertex (the QEM mesh is chart-split, so all corners of a vertex agree)
    UV = np.zeros((nv, 2)); seen = np.zeros(nv, bool)
    for c in range(3):
        v = T[:, c]; m = ~seen[v]; UV[v[m]] = U[m, c]; seen[v[m]] = True
    # corner uv orientation: Tripo/glTF UV origin is top-left like the image, Ink SceneMeshes uses UV (0,0) = upper-left texel center
    q = np.round((np.clip(P, [-1.25, 0, -1.25], [1.25, 2.05, 1.25]) - [-1.25, 0, -1.25]) / [2.5, 2.05, 2.5] * 65535).astype('<u2')
    quv = np.round(np.clip(UV, 0, 1) * 65535).astype('<u2')
    idx = T.astype(np.uint16 if nv < 65536 else np.uint32)
    out[name] = {'nv': nv, 'nt': nt, 'pos': b64(q), 'uv': b64(quv), 'idx': b64(idx), 'idxType': 16 if nv < 65536 else 32}
    print(f'{name}: {nv} verts, {nt} tris, idx {out[name]["idxType"]}-bit, pos+q {len(out[name]["pos"])=} '.replace('len(out[name]["pos"])=', ''))

js = '// Ink characters generated from the Tripo GLB by tools/{prep_cast_mesh.py, simplify_cast.mjs, build_ink_cast.py}.\n'
js += '// Native Ink Studio pipeline: Ink QEM-reduced UV mesh + indexed-pigment atlas (CAST_PAL) rendered with SceneMeshes.\n'
js += '(function (root) {\n  const DATA = {\n    pal: %s, texW: %d, texH: %d,\n    tex: "%s",\n' % (json.dumps(CAST), TEXRES, TEXRES, b64(tid.ravel()))
for name in ('mira', 'bram'):
    o = out[name]
    js += '    %s: { nv: %d, nt: %d, idxType: %d, pos: "%s", uv: "%s", idx: "%s" }%s\n' % (name, o['nv'], o['nt'], o['idxType'], o['pos'], o['uv'], o['idx'], ',' if name == 'mira' else '')
js += '''  };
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
    return { points, uvs, indices, tex, pal: DATA.pal, w: DATA.texW, h: DATA.texH };
  }
  root.EGInkCast = { DATA, get(id) { return cache[id] || (cache[id] = decode(id)); } };
})(typeof window !== 'undefined' ? window : globalThis);
'''
open(OUT, 'w').write(js)
print('wrote', OUT, len(js), 'bytes')
