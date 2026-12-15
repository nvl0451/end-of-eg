/* Error-driven Gaussian splat merging with explicit ownership and silhouette guards. */
(function (K) {
  const P = K.procedural,
    V = K.V,
    EPS = 1e-10,
    integer = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b,
    finite = (n, a, b) => Number.isFinite(n) && n >= a && n <= b,
    name = s => typeof s === 'string' && s.length <= 256,
    label = s => name(s) || Number.isSafeInteger(s),
    vector = p => Array.isArray(p) && p.length === 3 && p.every(v => finite(v, -1e6, 1e6)),
    covar = (n, r) => {
      const f = r * r,
        k = f * 0.9775,
        [x, y, z] = n;
      return [f - k * x * x, -k * x * y, -k * x * z, f - k * y * y, -k * y * z, f - k * z * z];
    },
    square = ([x, y, z]) => [x * x, x * y, x * z, y * y, y * z, z * z];

  function boxDistanceSquared(position, { min, max }) {
    let distance = 0;
    for (let axis = 0; axis < 3; axis++) {
      const gap = Math.max(0, min[axis] - position[axis], position[axis] - max[axis]);
      distance += gap * gap;
    }
    return distance;
  }

  function covariance(raw) {
    if (!Array.isArray(raw) || raw.length !== 6 || !raw.every(v => finite(v, -1e12, 1e12)))
      throw new Error('Splat covariances need six finite symmetric components');
    const [a, b, c, d, e, f] = raw,
      peak = Math.max(a, d, f),
      determinant = a * (d * f - e * e) - b * (b * f - e * c) + c * (b * e - d * c);
    if (
      a <= 0 ||
      d <= 0 ||
      f <= 0 ||
      a * d < b * b - EPS * peak * peak ||
      d * f < e * e - EPS * peak * peak ||
      a * f < c * c - EPS * peak * peak ||
      determinant < -EPS * peak ** 3
    )
      throw new Error('Splat covariance must be positive semidefinite');
    return raw.slice();
  }
  const area = (c, n) => {
    const [x, y, z] = n,
      [a, b, d, e, f, g] = c;
    const projected =
      x * x * (e * g - f * f) +
      y * y * (a * g - d * d) +
      z * z * (a * e - b * b) +
      2 * (x * y * (d * f - b * g) + x * z * (b * f - d * e) + y * z * (b * d - a * f));
    return Math.max(Math.sqrt(Math.max(0, projected)), Number.EPSILON * Math.max(a, e, g));
  };

  const nativePartition = Symbol('native splat partition');

  // It covers what the bake asks for: every dab with a covariance, no view directions, no guard, no target bindings, and either
  // lockSeams false or one group in the slab. canMergeTyped says so; anything else goes to Ink Studio (levels.mjs mergeSlab).
  //   slab    { n, id Int32 (the dab's own number: a merged dab keeps its first member's), pos Float64 x3, nrm Float64 x3,
  //             cov Float64 x6 (xx xy xz yy yz zz), col Float64 x3, opa Float64, mat Int32 (dabs merge only within one), prot Uint8 }
  //   result  the same columns for the dabs left, in slab order, with status, work, and each dab's members: the ids it was merged
  //           from, in Ink Studio's order, as memIds[memStart[j] .. memStart[j + 1]]
    const LEAF = 12;

  const allocSlab = n => ({
    n,
    id: new Int32Array(n),
    pos: new Float64Array(n * 3),
    nrm: new Float64Array(n * 3),
    cov: new Float64Array(n * 6),
    col: new Float64Array(n * 3),
    opa: new Float64Array(n),
    mat: new Int32Array(n),
    prot: new Uint8Array(n)
  });
  const SLAB_COLUMNS = [
    ['id', 1],
    ['pos', 3],
    ['nrm', 3],
    ['cov', 6],
    ['col', 3],
    ['opa', 1],
    ['mat', 1],
    ['prot', 1]
  ];
  // the dabs of `src` at `list` (indices), as a new slab
  function gatherSlab(src, list, count = list.length) {
    const out = allocSlab(count);
    for (const [k, w] of SLAB_COLUMNS) {
      const a = src[k],
        b = out[k];
      if (w === 1) for (let j = 0; j < count; j++) b[j] = a[list[j]];
      else
        for (let j = 0; j < count; j++) {
          const s = list[j] * w,
            d = j * w;
          for (let c = 0; c < w; c++) b[d + c] = a[s + c];
        }
    }
    return out;
  }
  // every buffer of a slab or a result (for a postMessage transfer list)
  const buffersOf = s => Object.values(s).filter(v => ArrayBuffer.isView(v)).map(v => v.buffer);

  function canMergeTyped(slab, opts = {}) {
    if (opts.guard !== undefined || (opts.viewDirections && opts.viewDirections.length)) return false;
    if (opts.lockSeams === false) return true;
    for (let i = 1; i < slab.n; i++) if (slab.mat[i] !== slab.mat[0]) return false;
    return true;
  }

  // ---- sorting indices by a key column, then a tie column (a total order, so any algorithm gives the one order)
  let sKey = null,
    sStride = 1,
    sOff = 0,
    sTie = null,
    sTie2 = null;
  function less(i, j) {
    const a = sKey[i * sStride + sOff],
      b = sKey[j * sStride + sOff];
    if (a !== b) return a < b;
    if (sTie === null) return i < j;
    const ta = sTie[i],
      tb = sTie[j];
    if (ta !== tb) return ta < tb;
    return sTie2 === null ? i < j : sTie2[i] < sTie2[j];
  }
  function insertion(v, lo, hi) {
    for (let i = lo + 1; i < hi; i++) {
      const x = v[i];
      let j = i - 1;
      while (j >= lo && less(x, v[j])) {
        v[j + 1] = v[j];
        j--;
      }
      v[j + 1] = x;
    }
  }
  // Hoare's partition about the median of three: returns p, lo <= p < hi - 1, with v[lo..p] <= pivot <= v[p+1..hi)
  function partition(v, lo, hi) {
    const mid = (lo + hi) >>> 1,
      last = hi - 1;
    let t;
    if (less(v[mid], v[lo])) (t = v[mid]), (v[mid] = v[lo]), (v[lo] = t);
    if (less(v[last], v[lo])) (t = v[last]), (v[last] = v[lo]), (v[lo] = t);
    if (less(v[last], v[mid])) (t = v[last]), (v[last] = v[mid]), (v[mid] = t);
    const pivot = v[mid];
    let i = lo - 1,
      j = hi;
    for (;;) {
      do i++;
      while (less(v[i], pivot));
      do j--;
      while (less(pivot, v[j]));
      if (i >= j) return j;
      (t = v[i]), (v[i] = v[j]), (v[j] = t);
    }
  }
  function quick(v, lo, hi) {
    while (hi - lo > 16) {
      const p = partition(v, lo, hi);
      // (the smaller side by recursion, the larger in this loop: the stack stays shallow)
      if (p + 1 - lo < hi - p - 1) quick(v, lo, p + 1), (lo = p + 1);
      else quick(v, p + 1, hi), (hi = p + 1);
    }
    insertion(v, lo, hi);
  }
  // v[lo..hi) so that v[nth] is the one a full sort would put there, with nothing after it before it
  function select(v, lo, hi, nth) {
    while (hi - lo > 16) {
      const p = partition(v, lo, hi);
      if (nth <= p) hi = p + 1;
      else lo = p + 1;
    }
    insertion(v, lo, hi);
  }
  // sorts v[lo..hi) (indices) by key[i * stride + off], then tie[i], then tie2[i] (null: by i)
  function sortIndex(v, lo, hi, key, stride = 1, off = 0, tie = null, tie2 = null) {
    (sKey = key), (sStride = stride), (sOff = off), (sTie = tie), (sTie2 = tie2);
    quick(v, lo, hi);
    sKey = sTie = sTie2 = null;
  }

  function mergeTypedColumns(slab, options = {}) {
    const {
      target,
      ratio = 0.5,
      maxDistance = 0.16,
      minNormal = 0.9,
      maxColor = 0.18,
      maxError = 1.4,
      maxRadius = maxDistance * 1.65,
      viewDirections = [],
      silhouette = 0.17,
      lockSeams = true,
      seamDistance = maxDistance,
      maxSeamPairs = 1900000,
      maxPairs = 1900000,
      candidateLimit = 8,
      guard
    } = options;
    const n = slab.n;
    if (
      n > 250000 ||
      (target !== undefined && !integer(target, 0, n)) ||
      !finite(ratio, 0, 1) ||
      !finite(maxDistance, 1e-6, 1e4) ||
      !finite(seamDistance, 1e-6, 1e4) ||
      !finite(maxRadius, 1e-6, 1e5) ||
      !finite(minNormal, 0, 0.999999) ||
      !finite(maxColor, 1e-6, 3) ||
      !finite(maxError, 0, 1e6) ||
      !Array.isArray(viewDirections) ||
      !finite(silhouette, 0, 1) ||
      typeof lockSeams !== 'boolean' ||
      !integer(maxSeamPairs, 1, 10000000) ||
      !integer(maxPairs, 1, 10000000) ||
      !integer(candidateLimit, 1, 64)
    )
      throw new Error('Splat LOD needs bounded samples, error and view controls');
    if (!canMergeTyped(slab, options)) throw new Error('mergeTyped: views, guards and locked seams between groups are for Ink Studio');
    const goal = target ?? Math.floor(n * ratio),
      cap = n + Math.max(0, n - goal),
      P = new Float64Array(cap * 3),
      N = new Float64Array(cap * 3),
      C = new Float64Array(cap * 6),
      K = new Float64Array(cap * 3),
      O = new Float64Array(cap),
      W = new Float64Array(cap),
      G = new Int32Array(cap), // the group, numbered as first met
      MAT = new Int32Array(cap),
      ID = new Int32Array(cap),
      FI = new Int32Array(cap), // "first": the slab position it stands at
      LOCK = new Uint8Array(cap),
      ALIVE = new Uint8Array(cap),
      PA = new Int32Array(cap).fill(-1),
      PB = new Int32Array(cap).fill(-1),
      groupOf = new Map(),
      work = { pairs: 0, seamPairs: 0, seamUnverified: 0, merged: 0, protected: 0, maxError: 0 };
    // the projected area of a covariance on its normal (Ink Studio's area())
    const areaOf = (i, x, y, z) => {
      const q = i * 6,
        a = C[q],
        b = C[q + 1],
        d = C[q + 2],
        e = C[q + 3],
        f = C[q + 4],
        g = C[q + 5];
      const projected =
        x * x * (e * g - f * f) +
        y * y * (a * g - d * d) +
        z * z * (a * e - b * b) +
        2 * (x * y * (d * f - b * g) + x * z * (b * f - d * e) + y * z * (b * d - a * f));
      return Math.max(Math.sqrt(Math.max(0, projected)), Number.EPSILON * Math.max(a, e, g));
    };
    for (let i = 0; i < n; i++) {
      const p = i * 3,
        q = i * 6,
        px = slab.pos[p],
        py = slab.pos[p + 1],
        pz = slab.pos[p + 2],
        nx = slab.nrm[p],
        ny = slab.nrm[p + 1],
        nz = slab.nrm[p + 2],
        r = slab.col[p],
        gg = slab.col[p + 1],
        bb = slab.col[p + 2],
        opacity = slab.opa[i];
      if (
        !finite(px, -1e6, 1e6) ||
        !finite(py, -1e6, 1e6) ||
        !finite(pz, -1e6, 1e6) ||
        !finite(nx, -1e6, 1e6) ||
        !finite(ny, -1e6, 1e6) ||
        !finite(nz, -1e6, 1e6) ||
        Math.hypot(nx, ny, nz) < EPS ||
        !finite(r, 0, 1) ||
        !finite(gg, 0, 1) ||
        !finite(bb, 0, 1) ||
        !finite(opacity, 1e-8, 1)
      )
        throw new Error('Splat LOD records need stable IDs, geometry and normalized color');
      const a = slab.cov[q],
        b = slab.cov[q + 1],
        c = slab.cov[q + 2],
        d = slab.cov[q + 3],
        e = slab.cov[q + 4],
        f = slab.cov[q + 5];
      if (!finite(a, -1e12, 1e12) || !finite(b, -1e12, 1e12) || !finite(c, -1e12, 1e12) || !finite(d, -1e12, 1e12) || !finite(e, -1e12, 1e12) || !finite(f, -1e12, 1e12))
        throw new Error('Splat covariances need six finite symmetric components');
      const peak = Math.max(a, d, f),
        determinant = a * (d * f - e * e) - b * (b * f - e * c) + c * (b * e - d * c);
      if (
        a <= 0 ||
        d <= 0 ||
        f <= 0 ||
        a * d < b * b - EPS * peak * peak ||
        d * f < e * e - EPS * peak * peak ||
        a * f < c * c - EPS * peak * peak ||
        determinant < -EPS * peak ** 3
      )
        throw new Error('Splat covariance must be positive semidefinite');
      P[p] = px;
      P[p + 1] = py;
      P[p + 2] = pz;
      const l = Math.hypot(nx, ny, nz);
      let x = 0,
        y = 1,
        z = 0;
      if (l > 1e-9) (x = nx / l), (y = ny / l), (z = nz / l);
      N[p] = x;
      N[p + 1] = y;
      N[p + 2] = z;
      C[q] = a;
      C[q + 1] = b;
      C[q + 2] = c;
      C[q + 3] = d;
      C[q + 4] = e;
      C[q + 5] = f;
      K[p] = r;
      K[p + 1] = gg;
      K[p + 2] = bb;
      O[i] = opacity;
      W[i] = areaOf(i, x, y, z) * opacity;
      const m = slab.mat[i];
      let g = groupOf.get(m);
      if (g === undefined) groupOf.set(m, (g = groupOf.size));
      G[i] = g;
      MAT[i] = m;
      ID[i] = slab.id[i];
      FI[i] = i;
      LOCK[i] = slab.prot[i] ? 1 : 0;
      ALIVE[i] = 1;
      if (LOCK[i]) work.protected++;
    }
    const nGroups = groupOf.size,
      distanceLimit = maxDistance ** 2,
      gCount = new Int32Array(nGroups),
      gStart = new Int32Array(nGroups),
      gFill = new Int32Array(nGroups),
      gIdx = new Int32Array(n), // (never more alive than the slab had)
      // the tree's nodes
      tCap = Math.max(4, n),
      tMin = new Float64Array(tCap * 3),
      tMax = new Float64Array(tCap * 3),
      tEarliest = new Int32Array(tCap),
      tFirst = new Int32Array(tCap),
      tEnd = new Int32Array(tCap),
      tAxis = new Int8Array(tCap),
      tSplit = new Float64Array(tCap),
      tLeft = new Int32Array(tCap),
      tRight = new Int32Array(tCap),
      // a node's nearest
      bestPeer = new Int32Array(candidateLimit + 1),
      bestDist = new Float64Array(candidateLimit + 1),
      // the round's candidate pairs
      eCap = Math.max(1, n * candidateLimit),
      eA = new Int32Array(eCap),
      eB = new Int32Array(eCap),
      eAf = new Int32Array(eCap),
      eBf = new Int32Array(eCap),
      eS = new Float64Array(eCap),
      eOrd = new Int32Array(eCap);
    // the pairs already met this round: an open table of (lower first + 1, higher first)
    let hBits = 4;
    while (1 << hBits < eCap * 2) hBits++;
    const hMask = (1 << hBits) - 1,
      hLo = new Int32Array(1 << hBits),
      hHi = new Int32Array(1 << hBits);
    let tCount = 0,
      bn = 0,
      qi = 0,
      qx = 0,
      qy = 0,
      qz = 0,
      mergeLimited = false,
      eN = 0,
      count = n,
      active = n;

    function spatialTree(first, end) {
      const t = tCount++,
        t3 = t * 3;
      let x0 = Infinity,
        y0 = Infinity,
        z0 = Infinity,
        x1 = -Infinity,
        y1 = -Infinity,
        z1 = -Infinity,
        earliest = Infinity;
      for (let i = first; i < end; i++) {
        const node = gIdx[i],
          p = node * 3;
        earliest = Math.min(earliest, FI[node]);
        x0 = Math.min(x0, P[p]);
        x1 = Math.max(x1, P[p]);
        y0 = Math.min(y0, P[p + 1]);
        y1 = Math.max(y1, P[p + 1]);
        z0 = Math.min(z0, P[p + 2]);
        z1 = Math.max(z1, P[p + 2]);
      }
      tMin[t3] = x0;
      tMin[t3 + 1] = y0;
      tMin[t3 + 2] = z0;
      tMax[t3] = x1;
      tMax[t3 + 1] = y1;
      tMax[t3 + 2] = z1;
      tEarliest[t] = earliest;
      tFirst[t] = first;
      tEnd[t] = end;
      if (end - first <= LEAF) {
        tAxis[t] = -1;
        return t;
      }
      let axis = 0;
      for (let i = 1; i < 3; i++) if (tMax[t3 + i] - tMin[t3 + i] > tMax[t3 + axis] - tMin[t3 + axis]) axis = i;
      // Ink Studio sorts the whole range by this axis (then by first), halves it, and each half sorts itself again by its own axis.
      // So only a half that is a leaf keeps this order: the split is found by selection, and leaf halves are then sorted.
      const middle = (first + end) >>> 1;
      (sKey = P), (sStride = 3), (sOff = axis), (sTie = FI), (sTie2 = null);
      select(gIdx, first, end, middle);
      if (middle - first <= LEAF) quick(gIdx, first, middle);
      if (end - middle <= LEAF) quick(gIdx, middle, end);
      tAxis[t] = axis;
      tSplit[t] = P[gIdx[middle] * 3 + axis];
      const left = spatialTree(first, middle),
        right = spatialTree(middle, end);
      tLeft[t] = left;
      tRight[t] = right;
      return t;
    }

    function closest(t) {
      const t3 = t * 3;
      let gap = Math.max(0, tMin[t3] - qx, qx - tMax[t3]),
        bound = gap * gap;
      gap = Math.max(0, tMin[t3 + 1] - qy, qy - tMax[t3 + 1]);
      bound += gap * gap;
      gap = Math.max(0, tMin[t3 + 2] - qz, qz - tMax[t3 + 2]);
      bound += gap * gap;
      if (bound > distanceLimit) return;
      if (bn === candidateLimit) {
        const lastD = bestDist[bn - 1];
        if (bound > lastD || (bound === lastD && tEarliest[t] >= FI[bestPeer[bn - 1]])) return;
      }
      const axis = tAxis[t];
      if (axis < 0) {
        for (let j = tFirst[t], end = tEnd[t]; j < end; j++) {
          const peer = gIdx[j];
          if (peer === qi) continue;
          const p = peer * 3,
            dx = P[p] - qx,
            dy = P[p + 1] - qy,
            dz = P[p + 2] - qz,
            distance = dx * dx + dy * dy + dz * dz;
          if (distance > distanceLimit) continue;
          let slot = bn;
          while (slot > 0 && (distance < bestDist[slot - 1] || (distance === bestDist[slot - 1] && FI[peer] < FI[bestPeer[slot - 1]]))) slot--;
          if (slot >= candidateLimit) continue;
          for (let k = bn; k > slot; k--) (bestPeer[k] = bestPeer[k - 1]), (bestDist[k] = bestDist[k - 1]);
          bestPeer[slot] = peer;
          bestDist[slot] = distance;
          if (bn < candidateLimit) bn++;
        }
        return;
      }
      if ((axis === 0 ? qx : axis === 1 ? qy : qz) < tSplit[t]) {
        closest(tLeft[t]);
        closest(tRight[t]);
      } else {
        closest(tRight[t]);
        closest(tLeft[t]);
      }
    }

    function enqueue(a, b) {
      if (FI[a] > FI[b]) {
        const t = a;
        a = b;
        b = t;
      }
      if (work.pairs >= maxPairs) {
        mergeLimited = true;
        return;
      }
      work.pairs++;
      const pa = a * 3,
        pb = b * 3,
        d = Math.hypot(P[pa] - P[pb], P[pa + 1] - P[pb + 1], P[pa + 2] - P[pb + 2]),
        c = Math.hypot(K[pa] - K[pb], K[pa + 1] - K[pb + 1], K[pa + 2] - K[pb + 2]),
        alignment = N[pa] * N[pb] + N[pa + 1] * N[pb + 1] + N[pa + 2] * N[pb + 2];
      if (d > maxDistance || c > maxColor || alignment < minNormal) return;
      const score = (d / maxDistance) ** 2 + 0.45 * (c / maxColor) ** 2 + (0.65 * Math.max(0, 1 - alignment)) / (1 - minNormal);
      if (score <= maxError) {
        eA[eN] = a;
        eB[eN] = b;
        eAf[eN] = FI[a];
        eBf[eN] = FI[b];
        eS[eN] = score;
        eOrd[eN] = eN;
        eN++;
      }
    }

    // merges a and b into node `count`, or returns false (too wide)
    function mergePair(a, b) {
      const pa = a * 3,
        pb = b * 3,
        qa = a * 6,
        qb = b * 6,
        weight = W[a] + W[b],
        u = W[a] / weight,
        v = W[b] / weight,
        x = P[pa] + (P[pb] - P[pa]) * v,
        y = P[pa + 1] + (P[pb + 1] - P[pa + 1]) * v,
        z = P[pa + 2] + (P[pb + 2] - P[pa + 2]) * v,
        tx = N[pa] * u + N[pb] * v,
        ty = N[pa + 1] * u + N[pb + 1] * v,
        tz = N[pa + 2] * u + N[pb + 2] * v,
        l = Math.hypot(tx, ty, tz);
      let nx = 0,
        ny = 1,
        nz = 0;
      if (l > 1e-9) (nx = tx / l), (ny = ty / l), (nz = tz / l);
      const ax = P[pa] - x,
        ay = P[pa + 1] - y,
        az = P[pa + 2] - z,
        bx = P[pb] - x,
        by = P[pb + 1] - y,
        bz = P[pb + 2] - z,
        c0 = u * (C[qa] + ax * ax) + v * (C[qb] + bx * bx),
        c1 = u * (C[qa + 1] + ax * ay) + v * (C[qb + 1] + bx * by),
        c2 = u * (C[qa + 2] + ax * az) + v * (C[qb + 2] + bx * bz),
        c3 = u * (C[qa + 3] + ay * ay) + v * (C[qb + 3] + by * by),
        c4 = u * (C[qa + 4] + ay * az) + v * (C[qb + 4] + by * bz),
        c5 = u * (C[qa + 5] + az * az) + v * (C[qb + 5] + bz * bz),
        size = Math.sqrt(Math.max(c0, c3, c5));
      if (size > maxRadius) return false;
      const i = count,
        p = i * 3,
        q = i * 6;
      P[p] = x;
      P[p + 1] = y;
      P[p + 2] = z;
      N[p] = nx;
      N[p + 1] = ny;
      N[p + 2] = nz;
      C[q] = c0;
      C[q + 1] = c1;
      C[q + 2] = c2;
      C[q + 3] = c3;
      C[q + 4] = c4;
      C[q + 5] = c5;
      W[i] = weight;
      O[i] = Math.min(1, weight / areaOf(i, nx, ny, nz));
      K[p] = K[pa] + (K[pb] - K[pa]) * v;
      K[p + 1] = K[pa + 1] + (K[pb + 1] - K[pa + 1]) * v;
      K[p + 2] = K[pa + 2] + (K[pb + 2] - K[pa + 2]) * v;
      return true;
    }

    const order = [];
    while (!mergeLimited && active > goal) {
      // the groups, in the order their first live, unlocked dab stands in the nodes
      gCount.fill(0);
      order.length = 0;
      for (let i = 0; i < count; i++) {
        if (!ALIVE[i] || LOCK[i]) continue;
        if (gCount[G[i]]++ === 0) order.push(G[i]);
      }
      let at = 0;
      for (const g of order) {
        gStart[g] = gFill[g] = at;
        at += gCount[g];
      }
      for (let i = 0; i < count; i++) if (ALIVE[i] && !LOCK[i]) gIdx[gFill[G[i]]++] = i;
      eN = 0;
      hLo.fill(0);
      search: for (const g of order) {
        const len = gCount[g];
        if (len < 2) continue;
        const first = gStart[g],
          end = first + len;
        tCount = 0;
        const tree = spatialTree(first, end);
        for (let j = first; j < end; j++) {
          qi = gIdx[j];
          qx = P[qi * 3];
          qy = P[qi * 3 + 1];
          qz = P[qi * 3 + 2];
          bn = 0;
          closest(tree);
          const mine = FI[qi];
          for (let c = 0; c < bn; c++) {
            const peer = bestPeer[c],
              theirs = FI[peer],
              lo = mine < theirs ? mine : theirs,
              hi = mine < theirs ? theirs : mine;
            let h = (Math.imul(lo, 73856093) ^ Math.imul(hi, 19349663)) & hMask,
              seen = false;
            while (hLo[h] !== 0) {
              if (hLo[h] === lo + 1 && hHi[h] === hi) {
                seen = true;
                break;
              }
              h = (h + 1) & hMask;
            }
            if (seen) continue;
            hLo[h] = lo + 1;
            hHi[h] = hi;
            enqueue(qi, peer);
            if (mergeLimited) break search;
          }
        }
      }
      if (!eN) break;
      // (the heap's order is total: score, then a's first, then b's; so the pairs sorted are the pairs as it would pop them)
      sortIndex(eOrd, 0, eN, eS, 1, 0, eAf, eBf);
      const before = active;
      for (let k = 0; k < eN && active > goal; k++) {
        const e = eOrd[k],
          a = eA[e],
          b = eB[e];
        if (!ALIVE[a] || !ALIVE[b]) continue;
        if (!mergePair(a, b)) continue;
        ALIVE[a] = ALIVE[b] = 0;
        const i = count++;
        ID[i] = ID[a];
        MAT[i] = MAT[a];
        G[i] = G[a];
        LOCK[i] = 0;
        ALIVE[i] = 1;
        FI[i] = FI[a];
        PA[i] = a;
        PB[i] = b;
        active--;
        work.merged++;
        work.maxError = Math.max(work.maxError, eS[e]);
      }
      if (active === before) break;
    }

    // what is left, by first, each with its members (a's before b's, all the way down)
    const at = new Int32Array(n).fill(-1);
    for (let i = 0; i < count; i++) if (ALIVE[i]) at[FI[i]] = i;
    const out = allocSlab(active),
      memStart = new Int32Array(active + 1),
      memIds = new Int32Array(n),
      stack = [];
    let j = 0,
      m = 0;
    for (let f = 0; f < n; f++) {
      const i = at[f];
      if (i < 0) continue;
      const p = i * 3,
        q = i * 6,
        d = j * 3,
        e = j * 6;
      out.id[j] = ID[i];
      for (let c = 0; c < 3; c++) (out.pos[d + c] = P[p + c]), (out.nrm[d + c] = N[p + c]), (out.col[d + c] = K[p + c]);
      for (let c = 0; c < 6; c++) out.cov[e + c] = C[q + c];
      out.opa[j] = O[i];
      out.mat[j] = MAT[i];
      out.prot[j] = LOCK[i];
      memStart[j] = m;
      stack.push(i);
      while (stack.length) {
        const node = stack.pop();
        if (PA[node] >= 0) stack.push(PB[node], PA[node]);
        else memIds[m++] = ID[node];
      }
      j++;
    }
    memStart[j] = m;
    out.memStart = memStart;
    out.memIds = m === n ? memIds : memIds.slice(0, m);
    out.status = active <= goal ? 'ok' : mergeLimited ? 'budget' : 'constrained';
    out.work = work;
    return out;
  }

  // Records in, columns out: validate each record as the reference path does, then let the typed merge run.
  // Returns null when the slab is not eligible (several groups with locked seams, or a sub-1e-9 normal).
  function mergeInputColumns(input, options) {
    const n = input.length, slab = allocSlab(n), meta = new Array(n), ids = new Set(), groupIds = new Map();
    let firstGroup = -1, sameGroup = true;
    for (let i = 0; i < n; i++) {
      const raw = input[i] ?? {};
      const {
        id = String(i), position, normal, radius, opacity = 1, color, owner = '', material = '', surface = '',
        target, [nativePartition]: partition, protect = false
      } = raw;
      if (
        !name(id) || !id.length || ids.has(id) || !vector(position) || !vector(normal) || V.len(normal) < EPS ||
        !vector(color) || !color.every(v => finite(v, 0, 1)) || !finite(opacity, 1e-8, 1) ||
        ![owner, material].every(label) || !name(surface) || typeof protect !== 'boolean' ||
        (raw?.covariance === undefined && !finite(radius, 1e-6, 1e5))
      )
        throw new Error('Splat LOD records need stable IDs, geometry and normalized color');
      const binding = target === undefined ? undefined : P.data.freeze(K.authoring.data.clone(TargetSelectors.describe(target)));
      ids.add(id);
      const nrm = V.norm(normal), c = raw.covariance === undefined ? covar(nrm, radius) : covariance(raw.covariance);
      const groupKey = JSON.stringify([owner, material, surface, binding && SplatProvenance.targetKey(binding), partition]);
      let gid = groupIds.get(groupKey);
      if (gid === undefined) {
        gid = groupIds.size;
        groupIds.set(groupKey, gid);
        if (firstGroup < 0) firstGroup = gid;
      }
      if (gid !== firstGroup) sameGroup = false;
      const p = i * 3, q = i * 6;
      slab.id[i] = i;
      slab.pos[p] = position[0]; slab.pos[p + 1] = position[1]; slab.pos[p + 2] = position[2];
      // Keep the raw normal: the typed merge normalizes it once, exactly as the reference node builder does.
      slab.nrm[p] = normal[0]; slab.nrm[p + 1] = normal[1]; slab.nrm[p + 2] = normal[2];
      slab.cov[q] = c[0]; slab.cov[q + 1] = c[1]; slab.cov[q + 2] = c[2];
      slab.cov[q + 3] = c[3]; slab.cov[q + 4] = c[4]; slab.cov[q + 5] = c[5];
      slab.col[p] = color[0]; slab.col[p + 1] = color[1]; slab.col[p + 2] = color[2];
      slab.opa[i] = opacity;
      slab.mat[i] = gid;
      slab.prot[i] = protect ? 1 : 0;
      meta[i] = { id, owner, material, surface, binding };
    }
    if (!(options.lockSeams === false || sameGroup)) return null;
    return columnsResult(mergeTypedColumns(slab, options), meta);
  }

  // Typed merge result back to the frozen record shape mergeSplats has always returned.
  function columnsResult(out, meta) {
    const rows = new Array(out.n);
    for (let j = 0; j < out.n; j++) {
      const m = meta[out.id[j]], start = out.memStart[j], end = out.memStart[j + 1], members = new Array(end - start);
      for (let k = start; k < end; k++) members[k - start] = meta[out.memIds[k]].id;
      rows[j] = Object.freeze({
        id: m.id,
        position: Object.freeze([out.pos[j * 3], out.pos[j * 3 + 1], out.pos[j * 3 + 2]]),
        normal: Object.freeze([out.nrm[j * 3], out.nrm[j * 3 + 1], out.nrm[j * 3 + 2]]),
        covariance: Object.freeze([out.cov[j * 6], out.cov[j * 6 + 1], out.cov[j * 6 + 2],
          out.cov[j * 6 + 3], out.cov[j * 6 + 4], out.cov[j * 6 + 5]]),
        opacity: out.opa[j],
        color: Object.freeze([out.col[j * 3], out.col[j * 3 + 1], out.col[j * 3 + 2]]),
        owner: m.owner,
        material: m.material,
        surface: m.surface,
        ...(m.binding && { target: m.binding }),
        protect: !!out.prot[j],
        members: Object.freeze(members)
      });
    }
    const work = { pairs: out.work.pairs, seamPairs: out.work.seamPairs, seamUnverified: out.work.seamUnverified,
      merged: out.work.merged, protected: out.work.protected, maxError: out.work.maxError };
    return freezeProceduralContainer({ status: out.status, splats: freezeProceduralContainer(rows), work: freezeProceduralContainer(work) });
  }

  function mergeSplatColumns(columns, options = {}) {
    if (
      !columns || typeof columns !== 'object' || !integer(columns.n, 0, 250000) ||
      !(columns.id instanceof Int32Array) || columns.id.length < columns.n ||
      !(columns.pos instanceof Float64Array) || columns.pos.length < columns.n * 3 ||
      !(columns.nrm instanceof Float64Array) || columns.nrm.length < columns.n * 3 ||
      !(columns.cov instanceof Float64Array) || columns.cov.length < columns.n * 6 ||
      !(columns.col instanceof Float64Array) || columns.col.length < columns.n * 3 ||
      !(columns.opa instanceof Float64Array) || columns.opa.length < columns.n ||
      !(columns.mat instanceof Int32Array) || columns.mat.length < columns.n ||
      !(columns.prot instanceof Uint8Array) || columns.prot.length < columns.n
    )
      throw new TypeError('Splat LOD columns need typed id, position, normal, covariance, color, opacity, material and protect arrays');
    return mergeTypedColumns(columns, options);
  }

  function mergeSplats(input, options = {}) {
    const {
      target,
      ratio = 0.5,
      maxDistance = 0.16,
      minNormal = 0.9,
      maxColor = 0.18,
      maxError = 1.4,
      maxRadius = maxDistance * 1.65,
      viewDirections = [],
      silhouette = 0.17,
      lockSeams = true,
      seamDistance = maxDistance,
      maxSeamPairs = 1900000,
      maxPairs = 1900000,
      candidateLimit = 8,
      guard
    } = options ?? {};
    if (
      !Array.isArray(input) ||
      input.length > 250000 ||
      (target !== undefined && !integer(target, 0, input.length)) ||
      !finite(ratio, 0, 1) ||
      !finite(maxDistance, 1e-6, 1e4) ||
      !finite(seamDistance, 1e-6, 1e4) ||
      !finite(maxRadius, 1e-6, 1e5) ||
      !finite(minNormal, 0, 0.999999) ||
      !finite(maxColor, 1e-6, 3) ||
      !finite(maxError, 0, 1e6) ||
      !Array.isArray(viewDirections) ||
      viewDirections.length > 24 ||
      !viewDirections.every(v => vector(v) && V.len(v) > EPS) ||
      (guard !== undefined && typeof guard !== 'function') ||
      !finite(silhouette, 0, 1) ||
      typeof lockSeams !== 'boolean' ||
      !integer(maxSeamPairs, 1, 10000000) ||
      !integer(maxPairs, 1, 10000000) ||
      !integer(candidateLimit, 1, 64)
    )
      throw new Error('Splat LOD needs bounded samples, error and view controls');
    if (guard === undefined && viewDirections.length === 0) {
      const fast = mergeInputColumns(input, options ?? {});
      if (fast) return fast;
    }
    const views = viewDirections.map(v => V.norm(v)),
      goal = target ?? Math.floor(input.length * ratio),
      ids = new Set(),
      grid = new Map(),
      work = { pairs: 0, seamPairs: 0, seamUnverified: 0, merged: 0, protected: 0, maxError: 0 },
      nodes = Array.from(input, (raw, i) => {
        const {
          id = String(i),
          position,
          normal,
          radius,
          opacity = 1,
          color,
          owner = '',
          material = '',
          surface = '',
          target,
          [nativePartition]: partition,
          protect = false
        } = raw ?? {};
        if (
          !name(id) ||
          !id.length ||
          ids.has(id) ||
          !vector(position) ||
          !vector(normal) ||
          V.len(normal) < EPS ||
          !vector(color) ||
          !color.every(v => finite(v, 0, 1)) ||
          !finite(opacity, 1e-8, 1) ||
          ![owner, material].every(label) || !name(surface) ||
          typeof protect !== 'boolean' ||
          (raw?.covariance === undefined && !finite(radius, 1e-6, 1e5))
        )
          throw new Error('Splat LOD records need stable IDs, geometry and normalized color');
        const binding = target === undefined ? undefined : P.data.freeze(K.authoring.data.clone(TargetSelectors.describe(target)));
        ids.add(id);
        const n = V.norm(normal),
          c = raw.covariance === undefined ? covar(n, radius) : covariance(raw.covariance),
          projected = area(c, n),
          locked = protect || views.some(view => Math.abs(V.dot(view, n)) <= silhouette);
        return {
          id,
          position: position.slice(),
          normal: n,
          covariance: c,
          opacity,
          color: color.slice(),
          owner,
          material,
          surface, binding,
          weight: projected * opacity,
          group: JSON.stringify([owner, material, surface, binding && SplatProvenance.targetKey(binding), partition]),
          locked,
          alive: true,
          first: i
        };
      });
    // Allow for rounding between this squared bound and the exact distance check.
    const seamLimit = seamDistance ** 2 * (1 + 4 * Number.EPSILON),
      cell = p => p.map(v => Math.floor(v / seamDistance)),
      key = q => q.join('/');
    function put(n) {
      const slot = key(cell(n.position));
      let bucket = grid.get(slot);
      if (!bucket) grid.set(slot, (bucket = { groups: new Map(), min: n.position.slice(), max: n.position.slice() }));
      for (let axis = 0; axis < 3; axis++) {
        bucket.min[axis] = Math.min(bucket.min[axis], n.position[axis]);
        bucket.max[axis] = Math.max(bucket.max[axis], n.position[axis]);
      }
      let group = bucket.groups.get(n.group);
      if (!group) bucket.groups.set(n.group, (group = []));
      group.push(n);
    }
    function* otherGroups(n) {
      const [x, y, z] = cell(n.position);
      for (let c = -1; c <= 1; c++)
        for (let b = -1; b <= 1; b++)
          for (let a = -1; a <= 1; a++) {
            const bucket = grid.get(key([x + a, y + b, z + c]));
            if (!bucket || boxDistanceSquared(n.position, bucket) > seamLimit) continue;
            for (const [label, group] of bucket.groups) if (label !== n.group) yield group;
          }
    }
    let seamChecked = nodes.length;
    if (lockSeams && goal < nodes.length && nodes.some(n => n.group !== nodes[0].group)) {
      for (const n of nodes) put(n);
      scan: for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (n.locked) continue;
        neighbors: for (const group of otherGroups(n))
          for (const m of group) {
            if (work.seamPairs >= maxSeamPairs) {
              seamChecked = i;
              break scan;
            }
            work.seamPairs++;
            if (V.dist(n.position, m.position) <= seamDistance) {
              n.locked = m.locked = true;
              break neighbors;
            }
          }
      }
      grid.clear();
    }
    for (const node of nodes) {
      if (node.locked) work.protected++;
      else if (node.first >= seamChecked) work.seamUnverified++;
    }
    let mergeLimited = false;
    const makeHeap = () =>
      new ProceduralHeap(
        (a, b) =>
          a.score < b.score ||
          (a.score === b.score && (a.a.first < b.a.first || (a.a.first === b.a.first && a.b.first < b.b.first)))
      );
    function enqueue(heap, a, b) {
      if (a.first > b.first) [a, b] = [b, a];
      if (work.pairs >= maxPairs) {
        mergeLimited = true;
        return;
      }
      work.pairs++;
      const d = V.dist(a.position, b.position),
        c = V.dist(a.color, b.color),
        alignment = V.dot(a.normal, b.normal);
      if (d > maxDistance || c > maxColor || alignment < minNormal) return;
      const score =
        (d / maxDistance) ** 2 + 0.45 * (c / maxColor) ** 2 + (0.65 * Math.max(0, 1 - alignment)) / (1 - minNormal);
      if (score <= maxError) heap.push({ a, b, score });
    }

    function mergePair(a, b) {
      const weight = a.weight + b.weight,
        u = a.weight / weight,
        v = b.weight / weight,
        position = V.mad(a.position, V.sub(b.position, a.position), v),
        normal = V.norm(V.add(V.mul(a.normal, u), V.mul(b.normal, v))),
        da = square(V.sub(a.position, position)),
        db = square(V.sub(b.position, position)),
        covariance = a.covariance.map((q, i) => u * (q + da[i]) + v * (b.covariance[i] + db[i])),
        size = Math.sqrt(Math.max(covariance[0], covariance[3], covariance[5]));
      if (size > maxRadius) return null;
      return {
        position,
        normal,
        covariance,
        weight,
        opacity: Math.min(1, weight / area(covariance, normal)),
        color: V.mad(a.color, V.sub(b.color, a.color), v)
      };
    }

    // Partition each material independently. Query a bounded set of spatial neighbours
    // per survivor, then rebuild after a disjoint round of merges.
    const distanceLimit = maxDistance ** 2;
    function spatialTree(group, first = 0, end = group.length) {
      const min = [Infinity, Infinity, Infinity],
        max = [-Infinity, -Infinity, -Infinity];
      let earliest = Infinity;
      for (let i = first; i < end; i++) {
        const { position, first: source } = group[i];
        earliest = Math.min(earliest, source);
        for (let axis = 0; axis < 3; axis++) {
          min[axis] = Math.min(min[axis], position[axis]);
          max[axis] = Math.max(max[axis], position[axis]);
        }
      }
      if (end - first <= 12) return { group, first, end, min, max, earliest };
      let axis = 0;
      for (let i = 1; i < 3; i++) if (max[i] - min[i] > max[axis] - min[axis]) axis = i;
      const sorted = group.slice(first, end).sort((a, b) => a.position[axis] - b.position[axis] || a.first - b.first);
      for (let i = 0; i < sorted.length; i++) group[first + i] = sorted[i];
      const middle = (first + end) >>> 1;
      return {
        axis,
        split: group[middle].position[axis],
        min,
        max,
        earliest,
        left: spatialTree(group, first, middle),
        right: spatialTree(group, middle, end)
      };
    }

    function closest(node, tree, best) {
      const bound = boxDistanceSquared(node.position, tree);
      if (bound > distanceLimit) return;
      if (best.length === candidateLimit) {
        const last = best[best.length - 1];
        if (bound > last.distance || (bound === last.distance && tree.earliest >= last.peer.first)) return;
      }
      if (tree.group) {
        for (let j = tree.first; j < tree.end; j++) {
          const peer = tree.group[j];
          if (peer === node) continue;
          const dx = peer.position[0] - node.position[0],
            dy = peer.position[1] - node.position[1],
            dz = peer.position[2] - node.position[2],
            distance = dx * dx + dy * dy + dz * dz;
          if (distance > distanceLimit) continue;
          let slot = best.length;
          while (
            slot > 0 &&
            (distance < best[slot - 1].distance ||
              (distance === best[slot - 1].distance && peer.first < best[slot - 1].peer.first))
          )
            slot--;
          if (slot >= candidateLimit) continue;
          best.splice(slot, 0, { peer, distance });
          if (best.length > candidateLimit) best.pop();
        }
        return;
      }
      if (node.position[tree.axis] < tree.split) {
        closest(node, tree.left, best);
        closest(node, tree.right, best);
      } else {
        closest(node, tree.right, best);
        closest(node, tree.left, best);
      }
    }

    let active = nodes.length;
    while (!mergeLimited && active > goal) {
      const groups = new Map();
      for (const node of nodes) {
        // Only checked interiors can merge. Leave unverified rows available for a retry.
        if (!node.alive || node.locked || node.first >= seamChecked) continue;
        let group = groups.get(node.group);
        if (!group) groups.set(node.group, (group = []));
        group.push(node);
      }
      const heap = makeHeap(),
        pairs = new Set();
      search: for (const group of groups.values()) {
        if (group.length < 2) continue;
        const tree = spatialTree(group);
        const candidates = [];
        for (const node of group) {
          candidates.length = 0;
          closest(node, tree, candidates);
          for (const { peer } of candidates) {
            const id = Math.min(node.first, peer.first) * input.length + Math.max(node.first, peer.first);
            if (pairs.has(id)) continue;
            pairs.add(id);
            enqueue(heap, node, peer);
            if (mergeLimited) break search;
          }
        }
      }
      if (!heap.size) break;
      const before = active;
      while (active > goal && heap.size) {
        const { a, b, score } = heap.pop();
        if (!a.alive || !b.alive) continue;
        const hit = mergePair(a, b);
        if (!hit) continue;
        a.alive = b.alive = false;
        nodes.push({
          id: a.id,
          position: hit.position,
          normal: hit.normal,
          covariance: hit.covariance,
          opacity: hit.opacity,
          color: hit.color,
          owner: a.owner,
          material: a.material,
          surface: a.surface,
          binding: a.binding,
          group: a.group,
          weight: hit.weight,
          locked: false,
          alive: true,
          first: a.first,
          parts: [a, b]
        });
        active--;
        work.merged++;
        work.maxError = Math.max(work.maxError, score);
      }
      if (active === before) break;
    }
    function records(selection) {
      const rows = selection
        .sort((a, b) => a.first - b.first)
        .map(n => {
          const { id, position, normal, covariance, opacity, color, owner, material, surface, binding, locked: protect } = n,
            members = [],
            pending = [n];
          while (pending.length) {
            const node = pending.pop();
            if (node.parts) pending.push(node.parts[1], node.parts[0]);
            else members.push(node.id);
          }
          return Object.freeze({
            id, position: Object.freeze(position), normal: Object.freeze(normal), covariance: Object.freeze(covariance),
            opacity, color: Object.freeze(color), owner, material, surface, ...(binding && { target: binding }),
            protect, members: Object.freeze(members)
          });
        });
      return freezeProceduralContainer(rows);
    }
    function result(status, splats, work) {
      return freezeProceduralContainer({ status, splats, work: freezeProceduralContainer(work) });
    }
    const splats = records(nodes.filter(n => n.alive));
    if (guard && work.merged) {
      const accepted = guard(splats);
      if (typeof accepted !== 'boolean') throw new TypeError('Splat LOD guard must return a boolean');
      if (!accepted)
        return result('coverage', records(nodes.slice(0, input.length)), { ...work, attemptedMerges: work.merged, merged: 0 });
    }
    const limited = mergeLimited || work.seamUnverified > 0;
    return result(active <= goal ? 'ok' : limited ? 'budget' : 'constrained', splats, work);
  }

  function writeRow(data, i, p, alpha) {
    const [r, g, b] = p.color.map(v => Math.round(v * 255)), [x, y, z] = p.position;
    const [xx, xy, xz, yy, yz, zz] = p.covariance;
    data.set([x, y, z, alpha, xx, xy, xz, r + 256 * g + 65536 * b, yy, yz, zz, 0, 0, 0, 0, 0], i * 16);
  }

  function packSplats(input, { alphaScale = 3 } = {}) {
    const splats = Array.isArray(input) ? input : input?.splats;
    if (!Array.isArray(splats) || splats.length > 250000 || !finite(alphaScale, 1e-6, 10))
      throw new Error('Native splat packing needs a bounded static splat list');
    const data = new Float32Array(splats.length * 16);
    for (const [i, p] of splats.entries()) {
      if (!vector(p?.position) || !vector(p?.color) || !p.color.every(v => finite(v, 0, 1)) || !finite(p.opacity, 0, 1) ||
          (p.normal !== undefined && (!vector(p.normal) || V.len(p.normal) < EPS)) ||
          (p.owner !== undefined && !label(p.owner)) || (p.material !== undefined && !label(p.material)) ||
          (p.surface !== undefined && !name(p.surface)))
        throw new Error('Invalid native splat');
      covariance(p.covariance);
      if (p.target !== undefined) TargetSelectors.describe(p.target);
      writeRow(data, i, p, p.opacity * alphaScale);
    }
    return { count: splats.length, data, renderMetadata: SplatProvenance.fromRecords(splats),
      ...(splats.some(row => row.id !== undefined) && { splatIds: Object.freeze(splats.map(row => row.id ?? null)) }) };
  }

  function reduceWorld(world, options) {
    if (!world || !integer(world.count, 0, 250000) || !(world.data instanceof Float32Array) || world.data.length < world.count * 16 ||
        world.anim || world.rest || world.pixAnchors || world.effectParticles?.length || world.sortRanges?.length)
      throw new TypeError('Native LOD needs a baked world without external per-splat animation or draw ranges');
    const { data, count, renderMetadata: meta, materialAlbedo, materialPixelStyles, opticalSplats, surfaceData, pix, fine, attr } = world;
    const index = TargetSelectors.index(world);
    const samples = Array.from({ length: count }, (_, i) => {
      const q = i * 16, color = Math.round(data[q + 7]), metadata = index.row(i);
      const styleCode = materialPixelStyles?.[i * 4 + 1] || 0, shadeSteps = styleCode >> 3 & 127;
      const normal = Array.from(meta?.normals?.subarray(i * 3, i * 3 + 3) ?? []);
      const validNormal = normal.length === 3 && V.len(normal) > EPS;
      return { id: String(i), position: Array.from(data.subarray(q, q + 3)), normal: validNormal ? normal : [0, 1, 0],
        covariance: [4, 5, 6, 8, 9, 10].map(k => data[q + k]),
        opacity: Math.max(1e-8, Math.min(1, data[q + 3])),
        color: [color & 255, color >> 8 & 255, color >> 16].map(value => value / 255),
        owner: metadata.object ?? '', material: metadata.material ?? '', surface: metadata.surface ?? '',
        [nativePartition]: [meta?.objectIds?.[i] || 0, meta?.materialIds?.[i] || 0, meta?.targetIds?.[i] || 0,
          materialAlbedo?.[i] || 0, materialPixelStyles?.[i * 4] || 0, shadeSteps, shadeSteps ? color : 0].join('/'),
        protect: Boolean(world.splatLodProtected?.[i] || world.splatFootprints?.indices[i] || world.engraving?.indices[i]) || !validNormal || data[q + 3] < 1 || Boolean(data[q + 11] || opticalSplats?.[i * OpticalMaterials.STRIDE + 3] || surfaceData?.[i * 8] ||
          pix?.[i * 8] || fine?.[i * 12 + 11] || (styleCode & MaterialPixelStyle.PAIR) ||
          attr?.subarray(i * 4, i * 4 + 4).some(Boolean)) };
    });
    const reduced = mergeSplats(samples, options);
    const result = SplatProvenance.subset(world, reduced.splats.map(row => Number(row.id)));
    for (let i = 0; i < reduced.splats.length; i++) {
      const row = reduced.splats[i];
      if (row.members.length < 2) continue;
      // Merged dabs still cover the solid footprint of their original samples.
      writeRow(result.data, i, row, Math.max(data[Number(row.id) * 16 + 3], row.opacity * 3));
      result.renderMetadata.normals.set(row.normal, i * 3);
    }
    result.lod = P.data.freeze({ status: reduced.status, sourceCount: count, ...reduced.work });
    return result;
  }

  // Compare coverage arrays captured with the same camera and render settings.
  // Measure missing foreground as well as expanded silhouette.
  function compareCoverage(reference, preview, { threshold = 0.5, maxMissing = 0.001, maxExtra = 0.01 } = {}) {
    if (
      !(reference instanceof Float32Array) ||
      !(preview instanceof Float32Array) ||
      reference.length !== preview.length ||
      !finite(threshold, 1e-6, 1) ||
      !finite(maxMissing, 0, 1) ||
      !finite(maxExtra, 0, 1)
    )
      throw new TypeError('Coverage comparison needs matching Float32 frames and normalized thresholds');
    let foreground = 0,
      missing = 0,
      extra = 0;
    for (let i = 0; i < reference.length; i++) {
      const a = reference[i],
        b = preview[i];
      if (!finite(a, 0, 1) || !finite(b, 0, 1)) throw new TypeError('Invalid coverage sample');
      if (a >= threshold) {
        foreground++;
        if (b < threshold) missing++;
      } else if (b >= threshold) extra++;
    }
    const missingFraction = missing / Math.max(1, foreground),
      extraFraction = extra / Math.max(1, foreground);
    return {
      accepted: missingFraction <= maxMissing && extraFraction <= maxExtra,
      foreground,
      missing,
      extra,
      missingFraction,
      extraFraction
    };
  }

  P.splatProvenance = SplatProvenance;
  P.lod = { mergeSplats, mergeSplatColumns, packSplats, reduceWorld, compareCoverage };
})(KIT);
