// 布碰布：坯布自己折叠、叠层时不互相穿过去（点—三角形碰撞 + 空间哈希）
// 另外可以加几层「静止的布」（之前披好、留在人台上当下层的布块），新披的布会盖在它们外面。
// 只在立裁工作台里用；工作室的缝合模拟不受影响。

const CELL = 2.4;
const key = (ix, iy, iz) => ((ix + 600) * 1200 + (iy + 600)) * 1200 + (iz + 600);

/**
 * @param o.xy      坯布平面坐标（每个顶点 2 个数）——平面上挨得近的点不互相碰（它们本来就连在一起）
 * @param o.tris    三角形顶点索引
 * @param o.nV      顶点数
 * @param o.h       布的厚度（两层之间至少隔开多少 cm）
 * @param o.uvSkip  平面距离小于这个值的点和三角形不检测
 */
export function makeClothCollision(o) {
  const { xy, tris, nV } = o, h = o.h ?? 0.32, uvSkip2 = (o.uvSkip ?? 3.6) ** 2;
  const nT = tris.length / 3;
  let partners = new Map();           // 缝在一起的点（省、褶、布别布）互相不推开
  let statics = [];                   // [{ pos: Float32Array, tris: Uint32Array, ok: Uint8Array|null }]
  let staticHash = null;
  const triBox = (P, a, b, c, out) => {
    for (let d = 0; d < 3; d++) {
      const va = P[a * 3 + d], vb = P[b * 3 + d], vc = P[c * 3 + d];
      out[d] = Math.floor((Math.min(va, vb, vc) - h) / CELL); out[d + 3] = Math.floor((Math.max(va, vb, vc) + h) / CELL);
    }
  };
  const bx = new Int32Array(6);
  function buildHash(P, T, ok, tag) {
    const H = new Map();
    for (let t = 0; t < T.length / 3; t++) {
      if (ok && !ok[t]) continue;
      triBox(P, T[t * 3], T[t * 3 + 1], T[t * 3 + 2], bx);
      if ((bx[3] - bx[0]) * (bx[4] - bx[1]) * (bx[5] - bx[2]) > 27) continue; // 被拉得很长的异常三角形跳过
      for (let i = bx[0]; i <= bx[3]; i++) for (let j = bx[1]; j <= bx[4]; j++) for (let k = bx[2]; k <= bx[5]; k++) {
        const kk = key(i, j, k); let a = H.get(kk); if (!a) H.set(kk, a = []); a.push(tag ? tag + t : t);
      }
    }
    return H;
  }
  // 三角形上离 p 最近的点：只处理投影落在三角形里面的情况（点—面）
  const res = { d: 0, nx: 0, ny: 0, nz: 0, b0: 0, b1: 0, b2: 0 };
  function pointTri(px, py, pz, P, a, b, c) {
    const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
    const e1x = P[b * 3] - ax, e1y = P[b * 3 + 1] - ay, e1z = P[b * 3 + 2] - az;
    const e2x = P[c * 3] - ax, e2y = P[c * 3 + 1] - ay, e2z = P[c * 3 + 2] - az;
    let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    const nl = Math.sqrt(nx * nx + ny * ny + nz * nz); if (nl < 1e-8) return false;
    nx /= nl; ny /= nl; nz /= nl;
    const wx = px - ax, wy = py - ay, wz = pz - az, d = wx * nx + wy * ny + wz * nz;
    if (d >= h || d <= -h) return false;
    // 投影点的重心坐标
    const qx = wx - d * nx, qy = wy - d * ny, qz = wz - d * nz;
    const d00 = e1x * e1x + e1y * e1y + e1z * e1z, d01 = e1x * e2x + e1y * e2y + e1z * e2z, d11 = e2x * e2x + e2y * e2y + e2z * e2z;
    const d20 = qx * e1x + qy * e1y + qz * e1z, d21 = qx * e2x + qy * e2y + qz * e2z, den = d00 * d11 - d01 * d01; if (Math.abs(den) < 1e-10) return false;
    const v = (d11 * d20 - d01 * d21) / den, w = (d00 * d21 - d01 * d20) / den, u = 1 - v - w;
    if (u < -0.04 || v < -0.04 || w < -0.04) return false;
    res.d = d; res.nx = nx; res.ny = ny; res.nz = nz; res.b0 = u; res.b1 = v; res.b2 = w; return true;
  }
    const isPartner = (v, a) => { const s = partners.get(v); return s ? s.has(a) : false; };

  // 动态布的三角形哈希：固定大小的表 + 计数排序（不用 Map，每步不分配内存）
  const TB = 8192, head = new Int32Array(TB + 1);
  let cellTri = new Int32Array(nT * 8), cellKey = new Int32Array(nT * 8), slot = new Int32Array(nT * 8), cnt = 0;
  const hb = (ix, iy, iz) => (((ix * 73856093) ^ (iy * 19349663) ^ (iz * 83492791)) >>> 0) & (TB - 1);
  function buildDyn(P) {
    cnt = 0;
    for (let t = 0; t < nT; t++) {
      triBox(P, tris[t * 3], tris[t * 3 + 1], tris[t * 3 + 2], bx);
      if ((bx[3] - bx[0] + 1) * (bx[4] - bx[1] + 1) * (bx[5] - bx[2] + 1) > 8) continue;
      for (let i = bx[0]; i <= bx[3]; i++) for (let j = bx[1]; j <= bx[4]; j++) for (let k = bx[2]; k <= bx[5]; k++) {
        if (cnt >= cellTri.length) { const g = n => { const a = new Int32Array(n.length * 2); a.set(n); return a; }; cellTri = g(cellTri); cellKey = g(cellKey); slot = new Int32Array(cellTri.length); }
        cellTri[cnt] = t; cellKey[cnt] = hb(i, j, k); cnt++;
      }
    }
    head.fill(0);
    for (let e = 0; e < cnt; e++) head[cellKey[e] + 1]++;
    for (let b = 0; b < TB; b++) head[b + 1] += head[b];
    const fillp = head.slice(0, TB);
    for (let e = 0; e < cnt; e++) slot[fillp[cellKey[e]]++] = cellTri[e];
  }
  const bary = [0, 0, 0];

  /** 每个子步调用一次：p 当前位置，q 上一步位置，w 逆质量 */
  function step(p, q, w) {
    buildDyn(p);
    let hits = 0;
    for (let v = 0; v < nV; v++) {
      if (w[v] === 0) continue;
      const j = v * 3, px = p[j], py = p[j + 1], pz = p[j + 2];
      const ix = Math.floor(px / CELL), iy = Math.floor(py / CELL), iz = Math.floor(pz / CELL), hk = hb(ix, iy, iz);
      const vu = xy[v * 2], vv = xy[v * 2 + 1];
      for (let e = head[hk], e1 = head[hk + 1]; e < e1; e++) {
        const t = slot[e], a = tris[t * 3], b = tris[t * 3 + 1], c = tris[t * 3 + 2];
        if (a === v || b === v || c === v) continue;
        let du = xy[a * 2] - vu, dv = xy[a * 2 + 1] - vv; if (du * du + dv * dv < uvSkip2) continue;
        du = xy[b * 2] - vu; dv = xy[b * 2 + 1] - vv; if (du * du + dv * dv < uvSkip2) continue;
        du = xy[c * 2] - vu; dv = xy[c * 2 + 1] - vv; if (du * du + dv * dv < uvSkip2) continue;
        if (partners.size && (isPartner(v, a) || isPartner(v, b) || isPartner(v, c))) continue;
        if (!pointTri(p[j], p[j + 1], p[j + 2], p, a, b, c)) continue;
        // 上一步在哪一面，就推回哪一面
        const sp = (q[j] - p[a * 3]) * res.nx + (q[j + 1] - p[a * 3 + 1]) * res.ny + (q[j + 2] - p[a * 3 + 2]) * res.nz;
        const s = sp > 0 ? 1 : sp < 0 ? -1 : (res.d >= 0 ? 1 : -1);
        if (res.d * s >= h) continue;
        const corr = s * h - res.d;
        const wt = w[a] * res.b0 * res.b0 + w[b] * res.b1 * res.b1 + w[c] * res.b2 * res.b2, ws = w[v] + wt; if (ws <= 0) continue;
        const kv = corr * w[v] / ws, kt = corr / ws;
        p[j] += res.nx * kv; p[j + 1] += res.ny * kv; p[j + 2] += res.nz * kv;
        bary[0] = res.b0; bary[1] = res.b1; bary[2] = res.b2;
        for (let m = 0; m < 3; m++) { const u = m === 0 ? a : m === 1 ? b : c; if (!w[u]) continue; const f = -kt * w[u] * bary[m]; p[u * 3] += res.nx * f; p[u * 3 + 1] += res.ny * f; p[u * 3 + 2] += res.nz * f; }
        // 摩擦：两层之间切向速度减一点
        q[j] += (p[j] - q[j]) * 0.25; q[j + 1] += (p[j + 1] - q[j + 1]) * 0.25; q[j + 2] += (p[j + 2] - q[j + 2]) * 0.25;
        hits++;
      }
      // 下层（静止的布块）：一律推到外面
      if (staticHash) {
        const SL = staticHash.get(key(ix, iy, iz));
        if (SL) for (let m = 0; m < SL.length; m++) {
          const tt = SL[m], si = Math.floor(tt / 1e6), t = tt - si * 1e6, st = statics[si - 1]; if (!st) continue;
          const T = st.tris, a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2];
          if (!pointTri(p[j], p[j + 1], p[j + 2], st.pos, a, b, c)) continue;
          const out = res.nx * st.out[t * 3] + res.ny * st.out[t * 3 + 1] + res.nz * st.out[t * 3 + 2] >= 0 ? 1 : -1;
          if (res.d * out >= h) continue;
          const corr = out * h - res.d;
          p[j] += res.nx * corr; p[j + 1] += res.ny * corr; p[j + 2] += res.nz * corr;
          q[j] += (p[j] - q[j]) * 0.35; q[j + 1] += (p[j + 1] - q[j + 1]) * 0.35; q[j + 2] += (p[j + 2] - q[j + 2]) * 0.35;
          hits++;
        }
      }
    }
    return hits;
  }
  return {
    step,
    /** pairs: 平铺的 [a,b,a,b…]（缝合约束），这些点不互相推开；同时把它们一圈邻居也算进去 */
    setPartners(pairs, neighbors) {
      partners = new Map();
      const add = (a, b) => { let s = partners.get(a); if (!s) partners.set(a, s = new Set()); s.add(b); };
      for (let k = 0; k < pairs.length; k += 2) {
        const a = pairs[k], b = pairs[k + 1];
        const A = [a, ...(neighbors[a] || [])], B = [b, ...(neighbors[b] || [])];
        for (const x of A) for (const y of B) { add(x, y); add(y, x); }
      }
    },
    /** 静止的下层布：pos 世界坐标，tris 索引，ok 每个三角形是否保留（剪掉的部分不算），out(x,y,z) 外侧方向 */
    setStatics(list, outDir) {
      statics = list.map(s => {
        const nT2 = s.tris.length / 3, out = new Float32Array(nT2 * 3);
        for (let t = 0; t < nT2; t++) {
          let cx = 0, cy = 0, cz = 0; for (let k = 0; k < 3; k++) { const u = s.tris[t * 3 + k]; cx += s.pos[u * 3] / 3; cy += s.pos[u * 3 + 1] / 3; cz += s.pos[u * 3 + 2] / 3; }
          const g = outDir(cx, cy, cz); out[t * 3] = g[0]; out[t * 3 + 1] = g[1]; out[t * 3 + 2] = g[2];
        }
        return { ...s, out };
      });
      if (!statics.length) { staticHash = null; return; }
      staticHash = new Map();
      statics.forEach((s, i) => { const Hs = buildHash(s.pos, s.tris, s.ok, (i + 1) * 1e6); for (const [k, arr] of Hs) { const a = staticHash.get(k); if (a) a.push(...arr); else staticHash.set(k, arr); } });
    },
    get nStatic() { return statics.length; },
  };
}
