// 立裁取下后的“修顺”：划粉点 → 平滑轮廓（保留转角）→ 省道两边等长 → 前中对折展开
// 以及按布块在人台上的位置自动找缝合线
import { uid } from '../core/geom.js';

const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function signedArea(P) { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }

/** 闭合多边形的 Catmull-Rom 平滑：经过每个点击点，转角处保持尖角 */
function smoothClosed(P, step = 1) {
  const n = P.length;
  const corner = P.map((p, i) => {
    const a = P[(i - 1 + n) % n], b = P[(i + 1) % n];
    const v1 = [p[0] - a[0], p[1] - a[1]], v2 = [b[0] - p[0], b[1] - p[1]];
    const c = (v1[0] * v2[0] + v1[1] * v2[1]) / ((Math.hypot(...v1) * Math.hypot(...v2)) || 1);
    return c < Math.cos(42 * Math.PI / 180);
  });
  const out = [], flags = [];
  for (let i = 0; i < n; i++) {
    const p1 = P[i], p2 = P[(i + 1) % n];
    const p0 = corner[i] ? [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]] : P[(i - 1 + n) % n];
    const p3 = corner[(i + 1) % n] ? [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]] : P[(i + 2) % n];
    const L = d2(p1, p2), m = Math.max(1, Math.ceil(L / step));
    for (let k = 0; k < m; k++) {
      const t = k / m, t2 = t * t, t3 = t2 * t;
      const f = c => 0.5 * ((2 * p1[c]) + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3);
      out.push([f(0), f(1)]); flags.push(k === 0 && corner[i]);
    }
  }
  return { pts: out, corner: flags };
}
/** Douglas–Peucker（闭合），keep 中的点一定保留 */
function simplify(P, keep, eps) {
  const n = P.length; if (n < 5) return P.map((_, i) => i);
  const anchors = [...new Set([0, ...[...keep].filter(i => i >= 0 && i < n)])].sort((a, b) => a - b);
  if (anchors.length < 2) anchors.push(Math.floor(n / 2));
  const res = new Set(anchors);
  const rec = (i, j) => { // i<j，j 可以等于 n（回到 0）
    const A = P[i], B = P[j % n]; let bi = -1, bd = eps;
    for (let k = i + 1; k < j; k++) { const p = P[k], dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1e-9; const d = Math.abs((p[0] - A[0]) * dy - (p[1] - A[1]) * dx) / L; if (d > bd) { bd = d; bi = k; } }
    if (bi >= 0) { res.add(bi); rec(i, bi); rec(bi, j); }
  };
  for (let a = 0; a < anchors.length; a++) rec(anchors[a], a + 1 < anchors.length ? anchors[a + 1] : n);
  return [...res].sort((a, b) => a - b);
}
function clipRight(P) {
  const out = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], ina = a[0] >= 0, inb = b[0] >= 0;
    if (ina) out.push(a);
    if (ina !== inb) { const t = a[0] / (a[0] - b[0]); out.push([0, a[1] + (b[1] - a[1]) * t, 'cf']); }
  }
  return out;
}
function nearestParam(P, q) {
  let best = { d: 1e9, i: 0, t: 0, pt: P[0] };
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1e-9; const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L2)); const pt = [a[0] + dx * t, a[1] + dy * t]; const d = d2(pt, q); if (d < best.d) best = { d, i, t, pt }; }
  return best;
}

/**
 * @param poly  划粉点 [[u,v]...]（坯布平面坐标 = 穿在身上的高度坐标，cm）
 * @param darts [{A,B,P}] 省道两边与省尖
 * @returns { pts:[{x,y}], darts:[[ia, iapex, ib]], w, h }
 */
export function truePattern(poly, darts = [], opt = {}) {
  const notches = opt.notches || [], gathers = opt.gathers || [], pleats = opt.pleats || [];
  let P = poly.map(p => [p[0], p[1]]);
  if (signedArea(P) > 0) P.reverse();          // 统一为顺时针（y 向上）
  let { pts: S, corner } = smoothClosed(P, 1);
  // 前中对折：只留 x ≥ 0 半边，靠近前中的点拉直到前中线上
  if (opt.fold) {
    S = S.map(p => Math.abs(p[0]) < 0.8 ? [0, p[1]] : p);
    S = clipRight(S).map(p => [Math.max(0, p[0]), p[1], p[2]]);
  }
  // 剪口、抽褶端点：插到轮廓最近的位置，带标签
  const insertAt = (q, tag) => {
    const L = q && nearestParam(S, opt.fold ? [Math.max(0, q[0]), q[1]] : q); if (!L || L.d > 4) return;
    S.splice(L.i + 1, 0, [L.pt[0], L.pt[1], tag]); corner && corner.splice(L.i + 1, 0, false);
  };
  notches.forEach((q, k) => insertAt(q, 'n' + k));
  gathers.forEach((g, k) => { insertAt(g.A, 'gA' + k); insertAt(g.B, 'gB' + k); });
  // 省道 / 褶裥：替换掉两条边之间的一小段轮廓（褶裥用窄省表示，和自动制版的压线褶一样）
  let nd = 0;
  for (const d of [...darts, ...pleats.map(p => ({ ...p, pleat: true }))]) {
    const A = opt.fold ? [Math.max(0, d.A[0]), d.A[1]] : d.A, B = opt.fold ? [Math.max(0, d.B[0]), d.B[1]] : d.B, Pp = d.P;
    const na = nearestParam(S, A), nb = nearestParam(S, B);
    if (na.d > 4 || nb.d > 4 || na.i === nb.i) continue;
    let ia = na.i, ib = nb.i, pa = na.pt, pb = nb.pt;
    const n = S.length;
    if ((ib - ia + n) % n > n / 2) { [ia, ib] = [ib, ia]; [pa, pb] = [pb, pa]; }
    const la = d2(pa, Pp) || 1, lb = d2(pb, Pp) || 1, L = (la + lb) / 2;
    const A2 = [Pp[0] + (pa[0] - Pp[0]) / la * L, Pp[1] + (pa[1] - Pp[1]) / la * L], B2 = [Pp[0] + (pb[0] - Pp[0]) / lb * L, Pp[1] + (pb[1] - Pp[1]) / lb * L];
    const next = [];
    for (let k = (ib + 1) % n; ; k = (k + 1) % n) { next.push(S[k]); if (k === ia) break; if (next.length > n) break; }
    next.push([A2[0], A2[1], 'dA' + nd], [Pp[0], Pp[1], 'dP' + nd], [B2[0], B2[1], 'dB' + nd]);
    S = next; corner = null; nd++;
  }
  // 简化：保留转角、前中点、省道点
  const keep = new Set();
  S.forEach((p, i) => { if (p[2]) keep.add(i); });
  if (corner) corner.forEach((c, i) => c && keep.add(i));
  let H = simplify(S, keep, 0.08).map(k => S[k]);
  // 去掉重合的相邻点（保留带标签的那个）
  H = H.filter((p, i) => { const q = H[(i + 1) % H.length]; return !(d2(p, q) < 0.05 && !p[2]); });
  if (opt.fold) {
    // 旋转成：前中顶点 → 右半边 → 前中底点，然后镜像出左半边
    const n = H.length, isCF = p => Math.abs(p[0]) < 1e-6;
    let s0 = -1; for (let i = 0; i < n; i++) if (isCF(H[i]) && isCF(H[(i + 1) % n])) { s0 = i; break; }
    if (s0 >= 0) {
      let half = []; for (let k = 1; k <= n; k++) half.push(H[(s0 + k) % n]);   // 从对折线另一端开始，走一圈回到 s0
      if (half[0][1] < half[half.length - 1][1]) half.reverse();
      const n2 = half.length, full = half.slice();
      for (let k = n2 - 2; k >= 1; k--) full.push([-half[k][0], half[k][1], half[k][2] ? 'm' + half[k][2] : undefined]);
      H = full;
    }
  }
  const D = [];
  const find = t => H.findIndex(p => p[2] === t);
  const N = []; for (let k = 0; k < notches.length; k++) for (const pre of ['', 'm']) { const i = find(pre + 'n' + k); if (i >= 0) N.push(i); }
  const GA = []; for (let k = 0; k < gathers.length; k++) for (const pre of ['', 'm']) { const a = find(pre + 'gA' + k), b = find(pre + 'gB' + k); if (a >= 0 && b >= 0) GA.push(pre ? [b, a, gathers[k].ratio] : [a, b, gathers[k].ratio]); }
  for (let k = 0; k < nd; k++) for (const pre of ['', 'm']) { const a = find(pre + 'dA' + k), p = find(pre + 'dP' + k), b = find(pre + 'dB' + k); if (a >= 0 && p >= 0 && b >= 0) D.push([a, p, b]); }
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of H) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  return { pts: H.map(p => ({ x: p[0], y: p[1] })), darts: D, notches: N, gathers: GA, w: x1 - x0, h: y1 - y0 };
}

/**
 * 自动缝合线：两块布的轮廓在人台上贴在一起的那一段就是缝合线（肩缝 / 侧缝 / 腰缝）；
 * 成对裁的布块，贴着后中（前中）的那条边缝左右两片。
 * pieces[i]._p3：每个轮廓点在人台上的 3D 位置；_fold：前中对折的整片只用右半边
 */
export function detectSeams(pieces, lm, tol = 3.0, rxAt = null) {
  const seams = [];
  const D3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  // 可用的边：对折整片只用右半边；省道两条边不参与
  const edges = pc => {
    const n = pc.pts.length, dartE = new Set();
    for (const d of pc.darts || []) { const ia = pc.pts.findIndex(p => p.id === d.a), ip = pc.pts.findIndex(p => p.id === d.apex), ib = pc.pts.findIndex(p => p.id === d.b); [ia, ip].forEach(k => k >= 0 && dartE.add(k)); if (ip >= 0) dartE.add(ip); if (ia >= 0) dartE.add(ia); dartE.add((ip - 1 + n) % n); }
    return pc.pts.map((p, i) => { const q = pc.pts[(i + 1) % n], e = pc._e3 && pc._e3[i]; const ok = e && e.length >= 2 && !dartE.has(i) && (!pc._fold || (p.x >= -0.01 && q.x >= -0.01)) && !(pc._fold && Math.abs(p.x) < 0.01 && Math.abs(q.x) < 0.01); return ok ? e : null; });
  };
  const runs = (flags) => { // 环形连续区间
    const n = flags.length, out = []; if (!flags.some(Boolean)) return out;
    if (flags.every(Boolean)) return [[0, n - 1]];
    const s = flags.findIndex(f => !f);
    for (let k = 1; k <= n; k++) { const i = (s + k) % n; if (flags[i] && !flags[(i - 1 + n) % n]) { let j = i; while (flags[(j + 1) % n] && (j + 1) % n !== i) j = (j + 1) % n; out.push([i, j]); } }
    return out;
  };
  const kindOf = (pts3) => {
    const a = pts3[0], b = pts3[pts3.length - 1], dy = Math.abs(b[1] - a[1]), dh = Math.hypot(b[0] - a[0], b[2] - a[2]);
    let ys = 0; for (const p of pts3) ys += p[1]; ys /= pts3.length;
    if (ys > lm.ySP - 7 && dy < dh * 3) return 'shoulder';   // 在肩线高度、不是笔直往下的：肩缝（人台没装手臂时肩头会往下圆过去）
    if (dy > dh) { // 竖直的缝：在侧面是侧缝，在前后身上是公主线之类的分割缝
      if (!rxAt) return 'side';
      let r = 0; for (const p of pts3) r += Math.abs(p[0]) / Math.max(1, rxAt(p[1])); r /= pts3.length;
      return r > 0.72 ? 'side' : 'custom';
    }
    if (ys > lm.ySP - 7) return 'shoulder';
    if (Math.abs(ys - lm.yWaist) < 6) return 'waist';
    return 'custom';
  };
  const zoneOf = pc => pc.zone?.type || 'body';
  for (let a = 0; a < pieces.length; a++) for (let b = a; b < pieces.length; b++) {
    const A = pieces[a], B = pieces[b], self = a === b;
    if (self && zoneOf(A) !== 'arm') continue;           // 只有袖子会自己和自己缝（袖底缝）
    const EA = edges(A), EB0 = edges(B);
    const EB = self ? EB0 : EB0;
    const cloud = EB.flat().filter(Boolean); if (!cloud.length) continue;
    const nA = A.pts.length;
    const cloudFor = i => self ? EB.flatMap((e, j) => e && Math.min((i - j + nA) % nA, (j - i + nA) % nA) > 2 ? e : []) : cloud;
    const nearIn = (p, cl) => { let m = 1e9; for (const q of cl) { const d = D3(p, q); if (d < m) m = d; } return m; };
    const near = p => nearIn(p, cloud);
    // 一条边算“贴在一起”：大部分采样点都挨着另一块布；或者两个端点分别挨着另一块布同一条边的两端、长度也差不多（比如别在肩线上的肩缝）
    const endMatch = e => EB.some(f => { if (!f) return false; const la = e.length - 1, lb = f.length - 1; if (Math.abs(la - lb) > Math.max(2, la * 0.25)) return false; const s0 = f[0], s1 = f[f.length - 1]; return (D3(e[0], s0) < tol + 0.8 && D3(e[e.length - 1], s1) < tol + 0.8) || (D3(e[0], s1) < tol + 0.8 && D3(e[e.length - 1], s0) < tol + 0.8); });
    const hit = EA.map((e, i) => { if (!e) return false; const cl = cloudFor(i); return e.filter(p => nearIn(p, cl) < tol).length / e.length >= 0.6 || (!self && endMatch(e)); });
    for (const [s, e] of runs(hit)) {
      const idx = []; for (let k = s; ; k = (k + 1) % hit.length) { idx.push(k); if (k === e) break; }
      const p3 = idx.flatMap(k => EA[k]); let len = 0; for (let k = 1; k < p3.length; k++) len += D3(p3[k - 1], p3[k]);
      if (len < 5) continue;
      const i0 = idx[0], i1 = (idx[idx.length - 1] + 1) % A.pts.length;
      const vB = EB.map((ed, j) => ed ? [j, ed[0]] : null).concat(EB.map((ed, j) => ed ? [(j + 1) % B.pts.length, ed[ed.length - 1]] : null)).filter(Boolean);
      const nb = p => { let bj = -1, bd = 1e9; for (const [j, q] of vB) { const d = D3(q, p); if (d < bd) { bd = d; bj = j; } } return bj; };
      const j0 = nb(p3[0]), j1 = nb(p3[p3.length - 1]); if (j0 < 0 || j0 === j1) continue;
      if (self) { // 袖底缝：同一块布的两条边，只记一次
        const key = [Math.min(i0, j0), Math.max(i0, j0)].join(':'); if (seams.some(x => x._self === A.id + key)) continue;
        if (idx.includes(j0) || idx.includes((j1 - 1 + nA) % nA)) continue;
        seams.push({ id: uid('s'), kind: 'sleeve', _self: A.id + key, a: { piece: A.id, inst: 'main', from: A.pts[i0].id, to: A.pts[i1].id }, b: { piece: A.id, inst: 'main', from: A.pts[j0].id, to: A.pts[j1].id }, mirror: true });
        continue;
      }
      const z = [zoneOf(A), zoneOf(B)];
      const kind = z.includes('arm') ? 'armhole' : z.includes('neck') ? 'collar' : kindOf(p3);
      seams.push({ id: uid('s'), kind, mirror: !(A.single || B.single), a: { piece: A.id, inst: 'main', from: A.pts[i0].id, to: A.pts[i1].id }, b: { piece: B.id, inst: 'main', from: B.pts[j0].id, to: B.pts[j1].id } });
    }
  }
  seams.forEach(x => delete x._self);
  // 成对裁的布块：贴着中线（x≈0）的边，左右两片互缝
  for (const P of pieces) {
    if (!P.pair) continue;
    const n = P.pts.length, f = P.pts.map((p, i) => Math.abs(p.x) < 0.7 && Math.abs(P.pts[(i + 1) % n].x) < 0.7);
    for (const [s, e] of runs(f)) {
      const i0 = s, i1 = (e + 1) % n;
      if (Math.abs(P.pts[i1].y - P.pts[i0].y) < 6) continue;
      seams.push({ id: uid('s'), kind: P.zone.angle === 180 ? 'cb' : 'cf', a: { piece: P.id, inst: 'main', from: P.pts[i0].id, to: P.pts[i1].id }, b: { piece: P.id, inst: 'mirror', from: P.pts[i0].id, to: P.pts[i1].id }, mirror: false });
    }
  }
  return seams;
}

/**
 * 立裁时的翻折线、布别布的对位点 → 纸样上的记号（和纸样同一个坐标系）
 * folds: [{A:[u,v], B:[u,v]}]   tacks: [{A, B}]   fold: 前中对折的整片（左半边镜像出来）
 * 返回 { folds: [[[x,y],[x,y]], …], tacks: [{ a:[x,y], b:[x,y], n }] }
 */
export function patternMarks(pts, folds = [], tacks = [], fold = false) {
  const P = pts.map(p => [p.x, p.y]);
  const inside = (x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const nearEdge = (x, y) => { let m = 1e9; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)); m = Math.min(m, Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y)); } return m; };
  const inOrNear = (x, y) => inside(x, y) || nearEdge(x, y) < 0.8;
  const out = { folds: [], tacks: [] };
  // 折线：整条直线和轮廓求交，留下在纸样里面的那几段
  for (const f of folds) {
    const [ax, ay] = f.A, dx = f.B[0] - ax, dy = f.B[1] - ay, L = Math.hypot(dx, dy); if (L < 0.5) continue;
    const ts = [];
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], ex = b[0] - a[0], ey = b[1] - a[1], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue;
      const t = ((a[0] - ax) * ey - (a[1] - ay) * ex) / den, s2 = ((a[0] - ax) * dy - (a[1] - ay) * dx) / den;
      if (s2 >= -1e-6 && s2 <= 1 + 1e-6) ts.push(t);
    }
    ts.sort((a, b) => a - b);
    for (let k = 0; k + 1 < ts.length; k++) {
      const m = (ts[k] + ts[k + 1]) / 2; if (ts[k + 1] - ts[k] < 0.3 / L) continue;
      if (!inside(ax + dx * m, ay + dy * m)) continue;
      const seg = [[ax + dx * ts[k], ay + dy * ts[k]], [ax + dx * ts[k + 1], ay + dy * ts[k + 1]]];
      out.folds.push(seg); if (fold) out.folds.push(seg.map(([x, y]) => [-x, y]));
    }
  }
  let n = 0;
  for (const t of tacks) {
    const a = fold ? [Math.max(0, t.A[0]), t.A[1]] : t.A, b = fold ? [Math.max(0, t.B[0]), t.B[1]] : t.B;
    if (!inOrNear(a[0], a[1]) || !inOrNear(b[0], b[1])) continue;
    n++; out.tacks.push({ a, b, n });
    if (fold && (a[0] > 0.3 || b[0] > 0.3)) out.tacks.push({ a: [-a[0], a[1]], b: [-b[0], b[1]], n });
  }
  return out;
}
