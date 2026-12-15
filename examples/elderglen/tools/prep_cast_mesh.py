#!/usr/bin/env python3
"""Stage 1 of the GLB -> Ink Studio character pipeline.

Reads the decoded Tripo GLB vertex arrays (/tmp/eg/glb, see decode_glb.mjs), splits the
two characters (Mira z>0, Bram z<0), puts each into character space (height 2.0, feet y=0,
facing +Z, spine centred), and collapses the 2.5M-triangle surface into a compact
UV-chart-preserving cell mesh small enough for Ink Studio's own quadric simplifier
(KIT.procedural.geometry.simplifyQEM: <=260k verts, <=500k triangles).

Usage: python3 prep_cast_mesh.py [glb_dir] [work_dir]
Writes <work_dir>/mira_pre.json and bram_pre.json in Ink's ink-studio/uv-mesh format.
"""
import sys, os, json, time
import numpy as np

SRC = sys.argv[1] if len(sys.argv) > 1 else '/tmp/eg/glb'
WORK = sys.argv[2] if len(sys.argv) > 2 else '/tmp/eg/meshwork'
CELL = float(os.environ.get('CAST_CELL', '0.009'))   # collapse cell (world units, character is 2.0 tall -> 1 art px at 640x360 is 0.0213)
os.makedirs(WORK, exist_ok=True)

pos = np.fromfile(os.path.join(SRC, 'pos.f32'), dtype=np.float32).reshape(-1, 3)
uv = np.fromfile(os.path.join(SRC, 'uv.f32'), dtype=np.float32).reshape(-1, 2)
idx = np.fromfile(os.path.join(SRC, 'idx.u32'), dtype=np.uint32).reshape(-1, 3)

def load(flag):
    m = pos[:, 2] > 0 if flag else pos[:, 2] <= 0
    ok = m[idx].all(1)
    tri = idx[ok].astype(np.int64)
    vids, inv = np.unique(tri, return_inverse=True)
    tri = inv.reshape(-1, 3)
    p = pos[vids].astype(np.float64); u = uv[vids].astype(np.float64)
    X = -p[:, 2]; Y = p[:, 1]; Z = p[:, 0]            # local +X (face) -> world +Z, local Z (width) -> world -X
    y0 = Y.min(); k = 2.0 / (Y.max() - y0); xc = (X.min() + X.max()) / 2
    band = (Y > y0 + 0.5 * (Y.max() - y0)) & (Y < y0 + 0.72 * (Y.max() - y0)); zc = np.median(Z[band])
    P = np.stack([(X - xc) * k, (Y - y0) * k, (Z - zc) * k], 1)
    return P, u, tri

def charts(u, tri):
    """UV charts: connected components of triangles joined across edges whose corner UVs agree."""
    T = len(tri); nv = int(tri.max()) + 1
    ea = tri; eb = np.roll(tri, -1, axis=1)
    A = np.minimum(ea, eb); B = np.maximum(ea, eb)
    E = (A * nv + B).ravel()
    order = np.argsort(E, kind='stable'); Es = E[order]
    tid = order // 3; c = order % 3
    lo_first = ea[tid, c] == A[tid, c]
    uvc = u[tri]; uv0 = uvc[tid, c]; uv1 = uvc[tid, (c + 1) % 3]
    uv_lo = np.where(lo_first[:, None], uv0, uv1); uv_hi = np.where(lo_first[:, None], uv1, uv0)
    same = Es[1:] == Es[:-1]
    starts = np.flatnonzero(np.concatenate(([True], ~same)))
    ends = np.concatenate((starts[1:], [len(Es)]))
    parent = np.arange(T)
    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]; i = parent[i]
        return i
    s_idx = starts[ends - starts == 2]
    j_idx = s_idx + 1
    good = (np.max(np.abs(uv_lo[s_idx] - uv_lo[j_idx]), axis=1) <= 1e-6) & (np.max(np.abs(uv_hi[s_idx] - uv_hi[j_idx]), axis=1) <= 1e-6)
    for s in s_idx[good]:
        i, j = tid[s], tid[s + 1]
        ra, rb = find(i), find(j)
        if ra != rb: parent[ra] = rb
    return np.array([find(i) for i in range(T)])

def cluster(P, u, tri, roots):
    """Collapse the dense surface onto CELL-sized cells per UV chart: one vertex per (cell, chart)."""
    ix = np.floor(P / CELL).astype(np.int64)
    ckey = ((ix[:, 0] + 512) * 1024 + (ix[:, 1] + 512)) * 1024 + (ix[:, 2] + 512)
    cv = ckey[tri]; ch = roots[:, None]                         # cell key + chart per triangle corner
    comb = np.stack([cv.ravel(), np.repeat(roots, 3)], 1)
    uniq, inv = np.unique(comb, axis=0, return_inverse=True)
    t2 = inv.reshape(-1, 3); n = len(uniq)
    # per corner: original vertex & uv
    orig = tri.ravel()
    votes = np.bincount(inv, minlength=n)
    pts = np.stack([np.bincount(inv, weights=P[orig, k], minlength=n) / votes for k in range(3)], 1)
    uvs = np.stack([np.bincount(inv, weights=u[orig, k], minlength=n) / votes for k in range(2)], 1)
    # drop degenerate / duplicate triangles
    ok = (t2[:, 0] != t2[:, 1]) & (t2[:, 1] != t2[:, 2]) & (t2[:, 0] != t2[:, 2])
    t2 = t2[ok]
    key = np.sort(t2, 1); keyv = (key[:, 0].astype(np.int64) * n + key[:, 1]) * n + key[:, 2]
    _, first = np.unique(keyv, return_index=True)
    t2 = t2[np.sort(first)]
    # keep only referenced vertices
    used, inv2 = np.unique(t2, return_inverse=True)
    return pts[used], uvs[used], inv2.reshape(-1, 3)

for name, flag in (('mira', True), ('bram', False)):
    t0 = time.time()
    P, u, tri = load(flag)
    roots = charts(u, tri)
    pts, uvs, tris = cluster(P, u, tri, roots)
    corners = uvs[tris]                                         # (T,3,2)
    doc = {'format': 'ink-studio/uv-mesh', 'version': 1,
           'points': np.round(pts, 6).tolist(), 'triangles': tris.tolist(), 'uvs': np.round(corners, 6).tolist()}
    out = os.path.join(WORK, f'{name}_pre.json')
    json.dump(doc, open(out, 'w'))
    print(f'{name}: {len(tri)} tris -> {len(tris)} tris / {len(pts)} verts (cell {CELL}), charts {len(np.unique(roots))}, {time.time()-t0:.1f}s -> {out}')
