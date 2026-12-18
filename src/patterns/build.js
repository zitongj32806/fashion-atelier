// 统一的纸样几何构造：体系只提供数值，这里负责画线
// 坐标约定：cm，x 从前/后中线向侧缝量（右半边 x ≥ 0），y 为穿着高度（与人台地标一致）
import { P, C } from './piece.js';
import { torsoFrame, sleeveCap, skirtFrame, pantsFrame, measures } from './systems.js';

const deg = Math.PI / 180;
const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const rot = (p, c, a) => { const s = Math.sin(a), co = Math.cos(a), dx = p.x - c.x, dy = p.y - c.y; return { ...p, x: c.x + dx * co - dy * s, y: c.y + dx * s + dy * co }; };
const lerpP = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const unit = v => { const l = Math.hypot(v.x, v.y) || 1; return { x: v.x / l, y: v.y / l }; };
const ang = v => Math.atan2(v.y, v.x);
const idx = (pts, name) => pts.findIndex(p => p.name === name);
export const pathLen = pts => { let s = 0; for (let i = 0; i < pts.length - 1; i++) s += d2(pts[i], pts[i + 1]); return s; };
const clone = pts => pts.map(p => ({ ...p }));

/** 两个命名点之间的轮廓长度（闭合的省道不计） */
export function namedLen(pts, a, b) {
  let i = idx(pts, a), j = idx(pts, b); if (i < 0 || j < 0) return 0;
  if (i > j) [i, j] = [j, i];
  let s = 0;
  for (let k = i; k < j; k++) {
    const p = pts[k], q = pts[k + 1];
    if (/D1$|^SD1$/.test(p.name || '') && /Da$/.test(q.name || '')) { // 跳过省道：D1 → Da → D2 视为闭合
      const k2 = k + 2; if (k2 <= j) { k = k2 - 1; continue; }
    }
    s += d2(p, q);
  }
  return s;
}

/** 移动一个命名点，并把它和前后两个命名点之间的曲线点按比例一起带过去（曲线不起折角） */
export function nudge(pts, name, dx, dy) {
  const i = idx(pts, name); if (i < 0) return;
  const stop = q => q.name && q.name !== 'SHip';   // 臀围点只是标记，调整量顺着整条侧缝渐变
  let a = i - 1; while (a > 0 && !stop(pts[a])) a--;
  let b = i + 1; while (b < pts.length - 1 && !stop(pts[b])) b++;
  for (let k = Math.max(0, a + 1); k < Math.min(pts.length, b); k++) {
    if (k === i) continue;
    const t0 = k < i ? (k - a) / (i - a) : (b - k) / (b - i), t = t0 * t0 * (3 - 2 * t0);   // smoothstep：两头切线不变，不起折角
    pts[k] = { ...pts[k], x: pts[k].x + dx * t, y: pts[k].y + dy * t };
  }
  pts[i] = { ...pts[i], x: pts[i].x + dx, y: pts[i].y + dy };
}
/**
 * 让两条要缝在一起的边一样长：A、B 两片各从 from 量到 to，较长的一片把端点 end 沿 dir（单位向量）缩回差值。
 * 用于侧缝（下摆点上提）、裤子侧缝（侧腰点下落）、公主线（下摆点上提）。返回调整前的差值。
 */
export function equalizeEdge(A, B, from, to, end, dir, keep = 0) {
  const d0 = namedLen(A, from, to) - namedLen(B, from, to);
  for (let it = 0; it < 6; it++) {
    const d = namedLen(A, from, to) - namedLen(B, from, to) - keep;
    if (Math.abs(d) < 0.03) break;
    const P = d > 0 ? A : B, k = Math.abs(d);
    nudge(P, end, dir.x * k, dir.y * k);
  }
  return d0;
}

/**
 * 单调三次插值（Fritsch–Carlson）：把 x 看成 y 的函数，过给定的几个点画一条顺线，
 * 两点之间不会多鼓出去或凹进来（只在给定点处转向）。points 按 y 从上到下；names 给中间点命名。
 * 返回第一个点之后、最后一个点之前的所有点（中间给定点带名字）。
 */
export function monotoneLine(points, names = []) {
  const n = points.length, h = [], dl = [];
  for (let i = 0; i < n - 1; i++) { h.push(points[i + 1].y - points[i].y); dl.push((points[i + 1].x - points[i].x) / h[i]); }
  const m = new Array(n).fill(0);
  m[0] = dl[0]; m[n - 1] = dl[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = dl[i - 1] * dl[i] <= 0 ? 0 : (dl[i - 1] + dl[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (dl[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / dl[i], b = m[i + 1] / dl[i], r = a * a + b * b;
    if (r > 9) { const t = 3 / Math.sqrt(r); m[i] = t * a * dl[i]; m[i + 1] = t * b * dl[i]; }
  }
  const out = [];
  for (let i = 0; i < n - 1; i++) {
    const k = Math.max(8, Math.ceil(Math.abs(h[i]) / 1.5));
    for (let j = 1; j <= k; j++) {
      if (j === k && i === n - 2) break;
      const t = j / k, t2 = t * t, t3 = t2 * t, y = points[i].y + h[i] * t;
      const x = (2 * t3 - 3 * t2 + 1) * points[i].x + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * points[i + 1].x + (t3 - t2) * h[i] * m[i + 1];
      out.push(j === k ? { x, y, name: names[i] } : { x, y });
    }
  }
  return out.map(q => q.name ? q : (delete q.name, q));
}

/**
 * 侧缝：从侧腰点直接画到下摆，一条线，没有任何凸起或折角（右半边，x 向外）。
 *  - 侧腰点到下摆点的直线在臀围线处已经够臀围宽：就用这条直线（A 字从腰围直接放出）；
 *  - 不够（直裙、铅笔裙、长款）：一条外弧线顺过臀围点，臀围点处切线平行于「侧腰点→下摆点」，全程不反弯。
 * 返回接在侧腰点后面、下摆点前面的点（含命名的 SHip，在臀围线上）
 */
export function sideFromWaist(SW, hip, SH, n = 24) {
  const out = [], yH = hip.y;
  const lineX = y => SW.x + (SH.x - SW.x) * (y - SW.y) / (SH.y - SW.y);
  if (lineX(yH) >= hip.x - 0.05) {
    for (let k = 1; k < n; k++) { const t = k / n, y = SW.y + (SH.y - SW.y) * t; if (Math.abs(y - yH) > 0.6) out.push({ x: lineX(y), y }); }   // 臀围点附近不重复取点
    const i = out.findIndex(q => q.y <= yH); out.splice(i < 0 ? out.length : i, 0, { x: lineX(yH), y: yH, name: 'SHip' });
    return out;
  }
  // 臀围点切线：下摆往里收时竖直（臀围点就是最宽处，下面不再鼓）；往外放时平行于「侧腰→下摆」
  const ch = { x: SH.x - SW.x, y: SH.y - SW.y }, cl = Math.hypot(ch.x, ch.y), u = SH.x <= hip.x ? { x: 0, y: -1 } : { x: ch.x / cl, y: ch.y / cl };
  const L1 = Math.hypot(hip.x - SW.x, hip.y - SW.y), L2 = Math.hypot(SH.x - hip.x, SH.y - hip.y);
  const d1 = { x: (hip.x - SW.x) / L1, y: (hip.y - SW.y) / L1 }, d2 = { x: (SH.x - hip.x) / L2, y: (SH.y - hip.y) / L2 };
  const bez = (a, b, c, d, m) => { const r = []; for (let k = 1; k < m; k++) { const t = k / m, v = 1 - t; r.push({ x: v * v * v * a.x + 3 * v * v * t * b.x + 3 * v * t * t * c.x + t * t * t * d.x, y: v * v * v * a.y + 3 * v * v * t * b.y + 3 * v * t * t * c.y + t * t * t * d.y }); } return r; };
  const m1 = Math.max(16, Math.round(n * L1 / (L1 + L2))), m2 = Math.max(16, n - m1);   // 取点够密，折线看不出棱角
  out.push(...bez(SW, { x: SW.x + d1.x * L1 / 3, y: SW.y + d1.y * L1 / 3 }, { x: hip.x - u.x * L1 / 3, y: hip.y - u.y * L1 / 3 }, hip, m1));
  out.push({ ...hip, name: 'SHip' });
  out.push(...bez(hip, { x: hip.x + u.x * L2 / 3, y: hip.y + u.y * L2 / 3 }, { x: SH.x - d2.x * L2 / 3, y: SH.y - d2.y * L2 / 3 }, SH, m2));
  return out;
}

/** 二次贝塞尔取点（不含两端） */
const quadPts = (a, c, b, m) => { const r = []; for (let k = 1; k < m; k++) { const t = k / m, v = 1 - t; r.push({ x: v * v * a.x + 2 * v * t * c.x + t * t * b.x, y: v * v * a.y + 2 * v * t * c.y + t * t * b.y }); } return r; };
/** 三次贝塞尔取点（不含两端） */
const cubPts = (a, b, c, d, m) => { const r = []; for (let k = 1; k < m; k++) { const t = k / m, v = 1 - t; r.push({ x: v * v * v * a.x + 3 * v * v * t * b.x + 3 * v * t * t * c.x + t * t * t * d.x, y: v * v * v * a.y + 3 * v * v * t * b.y + 3 * v * t * t * c.y + t * t * t * d.y }); } return r; };
/** 密集折线上把第 i 个拐点倒圆：前后各 r 长的范围换成以拐点为控制点的二次曲线（切线连续） */
function roundCorner(poly, i, r) {
  if (r < 0.2 || i <= 0 || i >= poly.length - 1) return poly;
  const walk = (dir) => { let j = i, acc = 0; while (j + dir > 0 && j + dir < poly.length - 1 && acc + d2(poly[j], poly[j + dir]) < r) { acc += d2(poly[j], poly[j + dir]); j += dir; } const rest = r - acc, q = poly[j + dir] || poly[j], L = d2(poly[j], q) || 1; return { j, p: lerpP(poly[j], q, Math.min(1, rest / L)) }; };
  const A = walk(-1), B = walk(1), c = poly[i];
  return [...poly.slice(0, A.j), A.p, ...quadPts(A.p, c, B.p, 10), B.p, ...poly.slice(B.j + 1)];   // A.p 在 poly[A.j-1]、poly[A.j] 之间，B.p 在 poly[B.j]、poly[B.j+1] 之间
}
/**
 * 裤子侧缝 / 下裆缝（照书上画法，右半边 x 向外为正）：
 *  侧缝：腰→臀一段弧线，到臀围点；臀围点→横裆线几乎竖直（后片略收）；横裆→中裆顺直、中间略内凹；中裆→脚口直线；
 *        拐点全部画顺。臀围以下任何一处都不超出「臀围点→横裆点→中裆点」的折线，不会鼓包。
 *  下裆缝：裆点→中裆点内凹弧线（前片约 0.5，后片约 1），中裆→脚口直线，中裆处画顺。
 * guide：从上到下的导线点 [{x,y,name?,sag?}]，sag 是这一段弧线向里（朝挺缝线）凹进的量；inward 为向里的 x 方向（±1）
 * 返回去掉第一个点和最后一个点的密集点列（导线点保留名字）
 */
function pantsSeam(guide, inward, rounds) {
  let poly = [{ ...guide[0] }];
  const corner = [];
  for (let s = 0; s < guide.length - 1; s++) {
    const a = guide[s], b = guide[s + 1], L = d2(a, b), m = Math.max(6, Math.ceil(L / 0.8));
    if (a.ctl) { poly.push(...cubPts(a, a.ctl[0], a.ctl[1], b, m)); }
    else if (b.sag) {
      // 二次曲线控制点：中点沿法线向里 2×sag（弧线最深处正好凹进 sag）
      const n = unit({ x: -(b.y - a.y), y: b.x - a.x }), sgn = Math.sign(n.x * inward) || 1, mid = lerpP(a, b, 0.5);
      poly.push(...quadPts(a, { x: mid.x + n.x * sgn * 2 * b.sag, y: mid.y + n.y * sgn * 2 * b.sag }, b, m));
    } else for (let k = 1; k < m; k++) poly.push(lerpP(a, b, k / m));
    corner.push(poly.length); poly.push({ ...b });
  }
  // 倒圆（从下往上做，前面的下标不受影响）
  for (let s = guide.length - 2; s >= 1; s--) {
    const r = rounds[s] || 0; if (!r) continue;
    const i = corner[s - 1], name = poly[i].name, y0 = poly[i].y;
    poly = roundCorner(poly, i, r);
    if (name) {   // 名字挂到圆顺后同一高度附近的点上
      let best = 1, bd = 1e9; poly.forEach((q, k) => { if (k > 0 && k < poly.length - 1 && Math.abs(q.y - y0) < bd) { bd = Math.abs(q.y - y0); best = k; } });
      poly.forEach(q => { if (q.name === name && !q.keep) delete q.name; });
      poly[best] = { ...poly[best], name };
    }
  }
  return poly.slice(1, -1).map(q => { const o = { x: q.x, y: q.y }; if (q.name) o.name = q.name; return o; });
}

/**
 * 侧缝从臀弧线接到下摆点（右半边，x 向外）：
 *  - 下摆往外放（A 字）：从下摆点向臀弧线作切线，切点以下是直线——纸样书上的画法，侧缝一条顺线，臀围线不会鼓角；
 *  - 下摆往里收（铅笔裙、合体长款）：臀围点处用一段弧把折角倒圆。
 * curve：从侧腰点到臀围点的密集曲线点（含两端）；返回要接在侧腰点后面的点（含 SHip 名，不含 SH）
 */
export function sideToHem(curve, SH, hipName = 'SHip') {
  const hip = curve[curve.length - 1];
  if (SH.x > hip.x + 0.3) {
    let best = curve.length - 1, bv = -1e9;
    for (let i = 1; i < curve.length; i++) { const q = curve[i], dy = q.y - SH.y; if (dy < 1) continue; const v = (q.x - SH.x) / dy; if (v > bv) { bv = v; best = i; } }
    return [...curve.slice(1, best), { ...curve[best], name: hipName }];
  }
  // 倒圆：臀围点上方 3 cm 到下方 8 cm 用二次曲线过渡（以臀围点为控制点）
  let i1 = curve.length - 1, acc = 0;
  while (i1 > 1 && acc < 3) { acc += Math.hypot(curve[i1].x - curve[i1 - 1].x, curve[i1].y - curve[i1 - 1].y); i1--; }
  const L = Math.hypot(SH.x - hip.x, SH.y - hip.y) || 1, k = Math.min(8, L * 0.35) / L;
  const P2 = { x: hip.x + (SH.x - hip.x) * k, y: hip.y + (SH.y - hip.y) * k }, P1 = curve[i1], out = curve.slice(1, i1 + 1);
  for (let j = 1; j <= 6; j++) { const t = j / 7, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t; const q = { x: a * P1.x + b * hip.x + c * P2.x, y: a * P1.y + b * hip.y + c * P2.y }; if (j === 3) q.name = hipName; out.push(q); }
  out.push(P2);
  return out;
}

/** 在折线上距起点 dist 处取点，返回 { p, seg } */
function along(pts, i0, i1, dist) {
  let acc = 0;
  const step = i1 >= i0 ? 1 : -1;
  for (let k = i0; k !== i1; k += step) {
    const a = pts[k], b = pts[k + step], L = d2(a, b);
    if (acc + L >= dist) return { p: lerpP(a, b, (dist - acc) / L), seg: step > 0 ? k : k - 1 };
    acc += L;
  }
  return { p: { ...pts[i1] }, seg: step > 0 ? i1 - 1 : i1 };
}

// ======================================================================
// 胸省转移（旋转法：以 BP 为圆心，把旧省与新位置之间那一段轮廓转过去）
// ======================================================================
export const DART_LOCS = [['natural', '体系默认'], ['shoulder', '肩省'], ['armhole', '袖窿省'], ['side', '腋下省'], ['neck', '领口省'], ['waist', '并入腰省']];

function targetPoint(pts, loc, BP, yBL) {
  const iSNP = idx(pts, 'SNP'), iSP = idx(pts, 'SP'), iUA = idx(pts, 'UA'), iCFN = 0;
  if (loc === 'shoulder' && iSNP >= 0 && iSP > iSNP) { const L = namedLen(pts, 'SNP', 'SP'); return along(pts, iSNP, iSP, L * 0.5); }
  if (loc === 'neck' && iSNP > 0) { const L = pathLen(pts.slice(iCFN, iSNP + 1)); return along(pts, iCFN, iSNP, L * 0.55); }
  if (loc === 'side' && iUA >= 0) { const iEnd = Math.max(idx(pts, 'SW'), idx(pts, 'SH')); return along(pts, iUA, iEnd > iUA ? iEnd : pts.length - 1, 5.5); }
  if (loc === 'armhole' && iSP >= 0 && iUA > iSP) {
    const yT = yBL + (pts[iSP].y - yBL) * 0.32;
    for (let k = iUA; k > iSP; k--) if (pts[k - 1].y >= yT && pts[k].y <= yT) { const t = (pts[k - 1].y - yT) / ((pts[k - 1].y - pts[k].y) || 1); return { p: lerpP(pts[k - 1], pts[k], t), seg: k - 1 }; }
  }
  return null;
}

export function transferDart(ptsIn, BP, loc, toBP = 2.5) {
  let pts = clone(ptsIn);
  const ia = idx(pts, 'BDa'); if (ia < 0) return pts;
  if (loc === 'waist') {
    const iw = idx(pts, 'WDo');
    const l1 = ia - 1, l2 = ia + 1;
    if (iw > l2) {
      const a = ang({ x: pts[l1].x - BP.x, y: pts[l1].y - BP.y }) - ang({ x: pts[l2].x - BP.x, y: pts[l2].y - BP.y });
      for (let k = l2 + 1; k <= iw; k++) pts[k] = rot(pts[k], BP, a);
      const wi = pts[idx(pts, 'WDi')], wo = pts[iw], m = lerpP(wo, wi, 0.5);
      const u = unit({ x: m.x - BP.x, y: m.y - BP.y });
      pts[idx(pts, 'WDa')] = { ...pts[idx(pts, 'WDa')], x: BP.x + u.x * toBP, y: BP.y + u.y * toBP };
      delete pts[l1].name;
      pts.splice(ia, 2); // 去掉旧省尖与重合的下省边
      return pts;
    }
    loc = 'side';
  }
  // 当前省在哪个位置（避免原地转移）
  const T = targetPoint(pts, loc, BP, BP.y);
  if (!T) return pts;
  if (T.seg === ia - 1 || T.seg === ia) return pts;
  const Tp = { x: T.p.x, y: T.p.y };
  pts.splice(T.seg + 1, 0, Tp);
  const t = T.seg + 1;
  const ia2 = idx(pts, 'BDa'), l1 = ia2 - 1, l2 = ia2 + 1;
  let out;
  if (t < l1) {
    const a = ang({ x: pts[l2].x - BP.x, y: pts[l2].y - BP.y }) - ang({ x: pts[l1].x - BP.x, y: pts[l1].y - BP.y });
    const T0 = { x: Tp.x, y: Tp.y, name: 'BD1' }, T1 = { ...rot(Tp, BP, a), name: 'BD2' };
    const mid = lerpP(T0, T1, 0.5), u = unit({ x: mid.x - BP.x, y: mid.y - BP.y });
    const apex = { x: BP.x + u.x * toBP, y: BP.y + u.y * toBP, name: 'BDa' };
    const rotated = pts.slice(t + 1, l1).map(p => rot(p, BP, a));
    const keep2 = { ...pts[l2] }; delete keep2.name;
    out = [...pts.slice(0, t), T0, apex, T1, ...rotated, keep2, ...pts.slice(l2 + 1)];
  } else if (t > l2) {
    const a = ang({ x: pts[l1].x - BP.x, y: pts[l1].y - BP.y }) - ang({ x: pts[l2].x - BP.x, y: pts[l2].y - BP.y });
    const T0 = { x: Tp.x, y: Tp.y, name: 'BD2' }, T1 = { ...rot(Tp, BP, a), name: 'BD1' };
    const mid = lerpP(T0, T1, 0.5), u = unit({ x: mid.x - BP.x, y: mid.y - BP.y });
    const apex = { x: BP.x + u.x * toBP, y: BP.y + u.y * toBP, name: 'BDa' };
    const rotated = pts.slice(l2 + 1, t).map(p => rot(p, BP, a));
    const keep1 = { ...pts[l1] }; delete keep1.name;
    out = [...pts.slice(0, l1), keep1, ...rotated, T1, apex, T0, ...pts.slice(t + 1)];
  } else return ptsIn;
  return out;
}

// ======================================================================
// 衣身（前/后右半边）
// ======================================================================
/**
 * o 常用参数（全部可选）：
 *  bustEase waistEase hipEase · neckWidth neckDepth backNeckDepth · shoulderAdd fSlopeAdj bSlopeAdj shoulderPad
 *  armholeDrop bkwAdj chwAdj · bustDart dartLoc dartK dartToBP waistDart waistDartK backShoulderDart
 *  hemY flare curvedHem ext vneckY sideShape backCB slit dropShoulder
 */
export function buildTorso(sys, M0, lm, o, gender = 'female') {
  const fem = gender !== 'male';
  const F = torsoFrame(sys, M0, lm, gender), M = F.M;
  const yW = lm.yWaist, hemY = o.hemY ?? yW, toWaist = hemY >= yW - 0.5;
  const halfB = (M.B + (o.bustEase ?? 10)) / 2;
  const { bW, fW } = F.split(halfB);
  const yCBN = F.yCBN;
  const yBL = yCBN - F.armD - (o.armholeDrop || 0);
  const pad = o.shoulderPad || 0, sAdd = (o.shoulderAdd || 0) + (o.dropShoulder ? 4 : 0);
  const useBustDart = fem && o.bustDart !== false && (F.theta || F.dartW || F.sideDartW);
  const dartK = useBustDart ? (o.dartK ?? 1) : 0;

  // ---- 前片：领口、肩线 ----
  const fA = (F.fSlope + (o.fSlopeAdj || 0)) * deg, fu = { x: Math.cos(fA), y: -Math.sin(fA) };
  const fTop = yCBN + F.bnr + (F.fTopAbove - F.bnr) * (fem ? dartK : 0);
  const fnw = F.fnw + (o.neckWidth || 0);
  const fSPx = F.fSPx ?? (F.fnw + F.fShoulder * Math.cos(fA));
  const fNetLen = (fSPx - F.fnw) / Math.cos(fA);
  const fSNP = { x: fnw, y: fTop };
  const fLen = (fSPx + sAdd - fnw) / Math.cos(fA);
  const fSP = { x: fSNP.x + fu.x * fLen, y: fSNP.y + fu.y * fLen + pad }; // 肩省类在下面按目标肩点重算
  let cfnY = fTop - (F.fnd + (o.neckDepth || 0));
  // ---- BP ----
  let bpy = F.bp.fromSNP ? fSNP.y - F.bp.fromSNP : F.bp.fromY ?? (yBL + (F.bp.dy || 0));
  bpy = Math.min(yBL + 2, Math.max(yBL - 5, bpy));
  const BP = { x: F.bp.x, y: bpy };
  let theta = F.theta;
  if (!theta && F.dartW) { const m = lerpP(fSNP, fSP, 0.5); theta = 2 * Math.asin(Math.min(0.9, F.dartW / 2 / d2(m, BP))) / deg; }
  theta = (theta || 0) * dartK;
  const fNetLen2 = fNetLen;
  // ---- 后片：领口、肩线 ----
  const bA = (F.bSlope + (o.bSlopeAdj || 0)) * deg, bu = { x: Math.cos(bA), y: -Math.sin(bA) };
  const bnw = F.bnw + (o.neckWidth || 0) + (o.neckWidth ? 0.3 : 0);
  const bSNP = { x: bnw, y: yCBN + F.bnr };
  const withSD = !!F.bsDart && o.backShoulderDart !== false && toWaist;
  const sdW = withSD ? F.bsDart.w : 0;
  let bSPx;
  if (F.bSPx) bSPx = F.bSPx + sAdd;
  else if (F.bShoulder) bSPx = F.bnw + F.bShoulder * Math.cos(bA) + sAdd;
  else bSPx = F.bnw + (fNetLen2 + (F.bsDart ? F.bsDart.w : F.backEase ?? 0.6)) * Math.cos(bA) + sAdd;
  if (F.bsDart && !withSD) bSPx -= (F.bsDart.w - 0.6) * Math.cos(bA); // 肩省转为吃势
  const bLen = (bSPx - bnw) / Math.cos(bA);
  const bSP = { x: bSNP.x + bu.x * bLen, y: bSNP.y + bu.y * bLen + pad };
  const cbnY = yCBN - (o.backNeckDepth || 0);


  // ---- 腰部收量 ----
  const waistHalf = (M.W + (o.waistEase ?? 4)) / 2;
  const T = Math.max(0, halfB - waistHalf);
  const wdK = o.waistDart === false || !toWaist ? 0 : (o.waistDartK ?? 1);
  const darts = { f: [], b: [] };
  let sideF = 0, sideB = 0, cbIn = 0;
  if (toWaist) {
    let dartTot = 0;
    const finalLoc = o.dartLoc && o.dartLoc !== 'natural' ? o.dartLoc : (F.natural || 'armhole');
    for (const w of F.waist) {
      if (w.side === 'f' && w.name === 'W2' && (finalLoc === 'side' || finalLoc === 'waist') && useBustDart) { dartTot += T * w.share; continue; }
      let share = w.share;
      if (w.side === 'b' && !o.backCB && F.cbShare && w === F.waist.find(q => q.side === 'b')) share += F.cbShare;
      const width = T * share * wdK; dartTot += T * share - width;
      if (width > 0.3) darts[w.side].push({ x: w.at(fW, bW, BP), w: width, apexY: w.apex(yBL, BP), name: w.name });
    }
    const side = T * F.sideShare + dartTot * 0.9;
    sideF = Math.min(4.5, side / 2) * (o.sideShape ?? 1); sideB = Math.min(4.5, side / 2) * (o.sideShape ?? 1);
    if (o.backCB) cbIn = Math.min(2.5, T * F.cbShare + 0.6);
  } else {
    const shape = o.sideShape ?? 1;
    sideF = Math.min(3.5, Math.max(0, fW - (M.W + (o.waistEase ?? 8)) / 4 - 0.5)) * shape;
    sideB = Math.min(3.5, Math.max(0, bW - (M.W + (o.waistEase ?? 8)) / 4 + 0.5)) * shape;
    if (o.backCB) cbIn = 1.6;
  }

  // ---- 前片轮廓（先按“袖窿省”画，再转移） ----
  const yAHf = yBL + (fSP.y - yBL) * 0.36;
  const chw = F.chw + (o.chwAdj || 0), bkw = F.bkw + (o.bkwAdj || 0);
  const Mf = { x: Math.min(chw, fW - 0.8), y: yAHf };
  const fUA = { x: fW, y: yBL };
  const seg1 = [fSP, ...C(fSP, { x: fSP.x - 0.25, y: fSP.y - (fSP.y - Mf.y) * 0.45 }, { x: Mf.x, y: Mf.y + (fSP.y - Mf.y) * 0.35 }, Mf, 6), Mf];
  const seg2 = [Mf, ...C(Mf, { x: Mf.x, y: Mf.y - (Mf.y - yBL) * 0.6 }, { x: Mf.x + (fW - Mf.x) * 0.35, y: yBL }, fUA, 8), fUA];
  const front = [];
  if (o.vneckY != null) {
    cfnY = Math.min(cfnY, o.vneckY);
    front.push(P('CFN', 0, cfnY), ...C({ x: 0, y: cfnY }, { x: fnw * 0.3, y: cfnY + (fTop - cfnY) * 0.35 }, { x: fnw * 0.85, y: fTop - 3 }, fSNP, 6));
  } else front.push(P('CFN', 0, cfnY), ...C({ x: 0, y: cfnY }, { x: fnw * 0.62, y: cfnY }, { x: fnw, y: cfnY + (fTop - cfnY) * 0.42 }, fSNP, 6));
  front.push(P('SNP', fSNP.x, fSNP.y), P('SP', fSP.x, fSP.y));
  if (theta > 0.5) {
    const gY = yBL + (fSP.y - yBL) * 0.3;
    let gi = 1; for (let k = 1; k < seg2.length - 1; k++) if (Math.abs(seg2[k].y - gY) < Math.abs(seg2[gi].y - gY)) gi = k;
    const G = seg2[gi], Gn = seg2[gi + 1];
    const U = rot(G, BP, theta * deg);
    const tan = unit({ x: Gn.x - G.x, y: Gn.y - G.y }), tr = rot({ x: tan.x, y: tan.y }, { x: 0, y: 0 }, theta * deg);
    const Ld = d2(fSP, U);
    front.push(...C(fSP, { x: fSP.x - 0.3, y: fSP.y - Ld * 0.4 }, { x: U.x - tr.x * Ld * 0.35, y: U.y - tr.y * Ld * 0.35 }, U, 6));
    const mid = lerpP(U, G, 0.5), uu = unit({ x: mid.x - BP.x, y: mid.y - BP.y }), toBP = o.dartToBP ?? 2.5;
    front.push(P('BD1', U.x, U.y), P('BDa', BP.x + uu.x * toBP, BP.y + uu.y * toBP), P('BD2', G.x, G.y));
    front.push(...seg2.slice(gi + 1, -1));
  } else front.push(...seg1.slice(1, -1), Mf, ...seg2.slice(1, -1));
  front.push(P('UA', fUA.x, fUA.y));
  pushLower(front, 'f', fW, sideF, darts.f, 0);
  let fr = front;
  if (theta > 0.5) {
    const nat = F.natural || 'armhole';
    if (nat !== 'armhole') fr = transferDart(fr, BP, nat, o.dartToBP ?? 2.5);
    const want = o.dartLoc && o.dartLoc !== 'natural' ? o.dartLoc : null;
    if (want && want !== nat) fr = transferDart(fr, BP, want, o.dartToBP ?? 2.5);
  }
  if (o.ext > 0) fr.push(P('FEB', -o.ext, fr[fr.length - 1].y), P('FET', -o.ext, fr[0].y));

  // ---- 后片轮廓 ----
  const back = [P('CBN', 0, cbnY), ...C({ x: 0, y: cbnY }, { x: bnw * 0.5, y: cbnY }, { x: bnw, y: cbnY + (bSNP.y - cbnY) * 0.4 }, bSNP, 5), P('SNP', bSNP.x, bSNP.y)];
  if (withSD) {
    const t = Math.min(bLen * 0.42, 5.5);
    const a = { x: bSNP.x + bu.x * t, y: bSNP.y + bu.y * t }, b = { x: bSNP.x + bu.x * (t + sdW), y: bSNP.y + bu.y * (t + sdW) };
    const m = lerpP(a, b, 0.5), n = { x: bu.y, y: -bu.x };
    back.push(P('SD1', a.x, a.y), P('SDa', m.x + n.x * F.bsDart.len, m.y + n.y * F.bsDart.len), P('SD2', b.x, b.y));
  }
  back.push(P('SP', bSP.x, bSP.y));
  const yAHb = yBL + (bSP.y - yBL) * 0.42;
  const Mb = { x: Math.min(bkw, bW - 0.6), y: yAHb }, bUA = { x: bW, y: yBL };
  back.push(...C(bSP, { x: bSP.x - 0.2, y: bSP.y - (bSP.y - Mb.y) * 0.45 }, { x: Mb.x, y: Mb.y + (bSP.y - Mb.y) * 0.4 }, Mb, 6), Mb);
  back.push(...C(Mb, { x: Mb.x, y: Mb.y - (Mb.y - yBL) * 0.55 }, { x: Mb.x + (bW - Mb.x) * 0.4, y: yBL }, bUA, 7));
  back.push(P('UA', bUA.x, bUA.y));
  pushLower(back, 'b', bW, sideB, darts.b, cbIn);

  function pushLower(arr, side, wBL, sup, dlist, cb) {
    const swx = wBL - sup;
    const fh = (M.Hp + (o.hipEase ?? 4)) / 4 + (side === 'f' ? 0.3 : -0.3);
    const cl = side === 'f' ? 'CF' : 'CB';
    if (toWaist) {
      arr.push(...C({ x: wBL, y: yBL }, { x: wBL, y: (yBL + yW) / 2 }, { x: swx + 0.3, y: yW + 3 }, { x: swx, y: yW }, 3));
      arr.push(P('SW', swx, yW));
      for (const d of dlist.slice().sort((a, b) => b.x - a.x)) {
        const x = Math.min(swx - d.w / 2 - 0.5, d.x);
        arr.push(P(d.name + 'o', x + d.w / 2, yW), P(d.name + 'a', x, d.apexY), P(d.name + 'i', x - d.w / 2, yW));
      }
      arr.push(P(cl + 'B', cb, yW));
    } else {
      const hipX = Math.max(swx, fh), yH = lm.yHip;
      arr.push(...C({ x: wBL, y: yBL }, { x: wBL, y: (yBL + yW) / 2 }, { x: swx, y: yW + 6 }, { x: swx, y: yW }, 3));
      arr.push(P('SW', swx, yW));
      const flare = o.flare || 0;
      if (hemY < yH - 6) {
        const shx = hipX + flare, shy = hemY + (o.curvedHem ? Math.min(4, (yH - hemY) * 0.5) : 0);
        const side = sideFromWaist({ x: swx, y: yW }, { x: hipX, y: yH }, { x: shx, y: shy }, 30);   // 从侧腰直接到下摆，不鼓
        if (o.slit > 0) { const ys = hemY + o.slit; if (ys < yH - 2) { let i = side.findIndex(q => q.y < ys); if (i < 0) i = side.length; const a = i > 0 ? side[i - 1] : { x: hipX, y: yH }, b = side[i] || { x: shx, y: shy }, f = (a.y - ys) / ((a.y - b.y) || 1); side.splice(i, 0, P('SLT', a.x + (b.x - a.x) * f, ys)); } }
        arr.push(...side);
        arr.push(P('SH', shx, shy));
        if (o.curvedHem) arr.push(...C({ x: shx, y: shy }, { x: shx * 0.7, y: hemY + 3 }, { x: shx * 0.4, y: hemY }, { x: 0, y: hemY }, 4));
        else if (flare > 4) arr.push(...C({ x: shx, y: shy }, { x: shx * 0.66, y: hemY + Math.min(3, flare * 0.1) }, { x: shx * 0.33, y: hemY }, { x: 0, y: hemY }, 4));
      } else {
        const t = Math.min(1, (yW - hemY) / Math.max(1, yW - yH));
        const shx = swx + (hipX - swx) * t + flare, shy = hemY + (o.curvedHem ? Math.min(3, (yW - hemY) * 0.2) : 0);
        arr.push(P('SH', shx, shy));
        if (o.curvedHem && shy > hemY + 0.5) arr.push(...C({ x: shx, y: shy }, { x: shx * 0.7, y: hemY + (shy - hemY) * 0.7 }, { x: shx * 0.4, y: hemY }, { x: 0, y: hemY }, 4));
      }
      arr.push(P(cl + 'B', cb * 0.7, hemY));
      if (cb) arr.push(P('CBW', cb, yW));
    }
  }

  // 侧缝前后等长（衣长过腰的款：下摆侧缝点上提差值）
  if (!toWaist) { const end = fr.some(q => q.name === 'SLT') ? 'SLT' : 'SH'; if (fr.some(q => q.name === end) && back.some(q => q.name === end)) equalizeEdge(fr, back, 'UA', end, end, { x: 0, y: 1 }); }
  const dartNames = { front: ['BDa', 'WDa', 'W2a'].filter(n => fr.some(p => p.name === n)), back: ['SDa', 'WDa', 'W2a'].filter(n => back.some(p => p.name === n)) };
  const frontArm = namedLen(fr, 'SP', 'UA'), backArm = namedLen(back, 'SP', 'UA');
  const wq = (M.W + (o.waistEase ?? 8)) / 4;
  return {
    supp: { f: Math.max(0, fW - sideF - wq - 0.5), b: Math.max(0, bW - sideB - wq + 0.5) }, fW, bW,
    front: fr, back, F, BP, yBL, darts: dartNames, frontArm, backArm,
    frontNeck: namedLen(fr, 'CFN', 'SNP'), backNeck: namedLen(back, 'CBN', 'SNP'),
    fShoulderH: fr[idx(fr, 'SP')].y - yBL, bShoulderH: bSP.y - yBL, fSNP, bSNP, fu, bu,
  };
}

// ======================================================================
// 公主线：前（后）衣身从袖窿经 BP 到下摆分成中片和侧片
// ======================================================================
export function princessSplit(t, lm, o, side = 'f') {
  const pts = side === 'f' ? t.front : t.back;
  const yW = lm.yWaist, hemY = o.hemY, yH = lm.yHip;
  const iSP = idx(pts, 'SP'), iUA = idx(pts, 'UA'), iSH = idx(pts, 'SH');
  const flare = o.princessFlare ?? 0;
  let iA, iB, piv;
  if (side === 'f' && idx(pts, 'BD1') > iSP && idx(pts, 'BD2') < iUA) { iA = idx(pts, 'BD1'); iB = idx(pts, 'BD2'); piv = t.BP; }
  else {
    const yT = t.yBL + (pts[iSP].y - t.yBL) * 0.4; let k = iSP + 1; while (k < iUA - 1 && pts[k].y > yT) k++;
    iA = iB = k; piv = { x: Math.min(pts[k].x - 3, t.bW * 0.48), y: t.yBL - 1 };
  }
  const wd = Math.max(1.6, (side === 'f' ? t.supp.f : t.supp.b) + (o.princessIn ?? 0));
  const xw = piv.x;
  const A = pts[iA], B = pts[iB];
  const cCtrl = [A, { x: (A.x + xw) / 2 - 0.3, y: (A.y + piv.y) / 2 }, { x: xw - 0.5, y: piv.y - 1.5 }, { x: xw - wd / 2, y: yW }, { x: xw - 0.15, y: yH }, { x: xw + flare, y: hemY }];
  const sCtrl = [B, { x: (B.x + xw) / 2 + 0.3, y: (B.y + piv.y) / 2 }, { x: xw + 0.5, y: piv.y - 1.5 }, { x: xw + wd / 2, y: yW }, { x: xw + 0.15, y: yH }, { x: xw - flare, y: hemY }];
  const cEdge = spline(cCtrl, 4), sEdge = spline(sCtrl, 4);
  const cl = side === 'f' ? 'CF' : 'CB';
  const strip = p => { const q = { ...p }; if (q.name && !/^(CFN|CBN|SNP|SP|UA|SW|SHip|SH|SLT)$/.test(q.name)) delete q.name; return q; };
  const center = [...pts.slice(0, iA).map(strip), P('PU', A.x, A.y), ...cEdge.slice(1, -1), P('PH', xw + flare, hemY), P(cl + 'B', 0, hemY)];
  const pw = center.findIndex(q => Math.abs(q.y - yW) < 0.01 && Math.abs(q.x - (xw - wd / 2)) < 0.01); if (pw >= 0) center[pw].name = 'PW';
  const sidePc = [P('PU', B.x, B.y), ...pts.slice(iB + 1, iSH + 1).map(strip), P('PH', xw - flare, hemY), ...sEdge.slice(1, -1).reverse()];
  const ps = sidePc.findIndex(q => Math.abs(q.y - yW) < 0.01 && Math.abs(q.x - (xw + wd / 2)) < 0.01); if (ps >= 0) sidePc[ps].name = 'PW';
  return { center: dedupe(center), side: dedupe(sidePc) };
}
/** Catmull-Rom：经过所有控制点的平滑曲线（含两端） */
function spline(cp, n = 4) {
  const out = [cp[0]];
  for (let i = 0; i < cp.length - 1; i++) {
    const p0 = cp[Math.max(0, i - 1)], p1 = cp[i], p2 = cp[i + 1], p3 = cp[Math.min(cp.length - 1, i + 2)];
    for (let k = 1; k <= n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push(k === n ? { x: p2.x, y: p2.y } : { x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  return out;
}
const dedupe = a => { const out = []; for (const p of a) { const q = out[out.length - 1]; if (q && d2(p, q) < 0.15) { if (p.name && !q.name) out[out.length - 1] = p; continue; } out.push(p); } return out; };

// ======================================================================
// 袖子
// ======================================================================
/** o: sleeveType ('long'|'short'|'puff'|'elbow'|'cap'), length, cuff, capAdj, capEase, bicepAdj, puff */
export function buildSleeve(sys, t, M, o) {
  const AH = t.frontArm + t.backArm;
  const sc = sleeveCap(sys, { AH, fShoulderH: t.fShoulderH, bShoulderH: t.bShoulderH, A: M.A });
  const type = o.sleeveType || 'long';
  let capH = Math.max(5, sc.capH + (o.capAdj || 0) + (type === 'puff' ? (o.puff ?? 6) * 0.45 : 0) - (type === 'cap' ? 2 : 0));
  const ease = o.capEase ?? 1.5;
  const Lf = t.frontArm + sc.fAdd + ease * 0.45, Lb = t.backArm + sc.bAdd + ease * 0.55;
  const ext = (o.bicepAdj || 0) / 2 + (type === 'puff' ? (o.puff ?? 6) * 0.35 : 0);
  if (capH > Math.min(Lf, Lb) - 3) capH = Math.min(Lf, Lb) - 3;
  const hwF0 = Math.sqrt(Math.max(9, Lf * Lf - capH * capH)), hwB0 = Math.sqrt(Math.max(9, Lb * Lb - capH * capH));
  const L = Math.max(capH + 2, o.length ?? 58);
  const make = k => {
    const hwF = hwF0 * k + ext, hwB = hwB0 * k + ext;
    const cuffH = Math.min((o.cuff ?? 26) / 2, (hwF + hwB) / 2 + (type === 'short' || type === 'cap' ? 4 : 0));
    const pts = [P('BU', -hwB, -capH)];
    pts.push(...C({ x: -hwB, y: -capH }, { x: -hwB * 0.7, y: -capH * 0.62 }, { x: -hwB * 0.38, y: 0 }, { x: 0, y: 0 }, 8));
    pts.push(P('CT', 0, 0));
    pts.push(...C({ x: 0, y: 0 }, { x: hwF * 0.36, y: 0 }, { x: hwF * 0.78, y: -capH * 0.68 }, { x: hwF, y: -capH }, 8));
    pts.push(P('FU', hwF, -capH));
    const off = (hwF - hwB) / 2; // 前后袖底缝等长
    if (type === 'elbow') pts.push(P('FE', (hwF + cuffH) / 2 + 0.4, -capH - (L - capH) * 0.5));
    pts.push(P('FW', cuffH + off, -L), P('BW', -cuffH + off, -L));
    if (type === 'elbow') pts.push(P('BE', -(hwB + cuffH) / 2 - 0.6, -capH - (L - capH) * 0.48));
    return { pts, hwF, hwB, capLen: pathLen(pts.slice(0, idx(pts, 'FU') + 1)) };
  };
  // 校准：袖山弧线 = 袖窿 + 吃势（泡泡袖 / 袖肥加大时不校准，保留设计量）
  let r = make(1);
  if (type !== 'puff' && !(o.bicepAdj > 0)) {
    let lo = 0.5, hi = 1.3;
    for (let it = 0; it < 22; it++) { const k = (lo + hi) / 2, m = make(k); if (m.capLen - AH > ease) hi = k; else lo = k; r = m; }
  }
  const { pts, hwF, hwB } = r;
  return { pts, capH, width: hwF + hwB, formula: sc.f, ease: pathLen(pts.slice(0, idx(pts, 'FU') + 1)) - AH };
}

// ======================================================================
// 领子
// ======================================================================
/** 立领（半边，后中 x=0） */
export function bandCollar(fn, bn, h, rise = 1) {
  return [P('CBT', 0, h), P('ST', bn, h), ...C({ x: bn, y: h }, { x: bn + fn * 0.5, y: h + rise * 0.2 }, { x: bn + fn - 1, y: h - 0.2 + rise * 0.6 }, { x: bn + fn - 0.4, y: h - 0.4 + rise }, 3), P('FT', bn + fn - 0.4, h - 0.4 + rise), P('FB', bn + fn, 0.2 + rise), ...C({ x: bn + fn, y: 0.2 + rise }, { x: bn + fn * 0.6, y: rise * 0.4 }, { x: bn + fn * 0.25, y: 0 }, { x: bn, y: 0 }, 3), P('S', bn, 0), P('CB', 0, 0)];
}
/** 一片式翻领（领座 + 翻领，沿 y = stand 翻折） */
export function shirtCollar(fn, bn, stand, fall, point = 2) {
  const L = bn + fn;
  const h = stand + fall;
  return [P('CBT', 0, h), ...C({ x: 0, y: h }, { x: L * 0.5, y: h + 0.3 }, { x: L * 0.85, y: h + 0.6 }, { x: L + point, y: h - 0.5 }, 4), P('FT', L + point, h - 0.5), P('FB', L, 0.9), ...C({ x: L, y: 0.9 }, { x: L * 0.7, y: 0.2 }, { x: L * 0.4, y: 0 }, { x: bn, y: 0 }, 3), P('S', bn, 0), P('CB', 0, 0)];
}
/** 驳领：在前片上加驳头（翻驳线外侧镜像），返回新的前片与翻驳线 */
export function addLapel(front, t, o) {
  const ext = o.ext ?? 2, breakY = o.breakY, lw = o.lapelW ?? 8;
  const iSNP = idx(front, 'SNP'), SNP = front[iSNP];
  const R = { x: SNP.x - t.fu.x * 2, y: SNP.y - t.fu.y * 2 }; // 翻驳线上端（领座 2 cm）
  const BRK = { x: -ext, y: breakY };
  const dir = unit({ x: R.x - BRK.x, y: R.y - BRK.y }), nrm = { x: dir.y, y: -dir.x }; // 指向身体一侧
  const reflect = p => { const v = { x: p.x - BRK.x, y: p.y - BRK.y }, s = v.x * nrm.x + v.y * nrm.y; return { x: p.x - 2 * s * nrm.x, y: p.y - 2 * s * nrm.y }; };
  // 穿着状态的驳头：沿翻驳线向上，宽 lw
  const yG = Math.min(SNP.y - 4.5, front[0].y + 3);
  const sG = (yG - BRK.y) / dir.y; const Q = { x: BRK.x + dir.x * sG, y: yG }; // 串口线与翻驳线交点
  const LPw = { x: Q.x + nrm.x * lw - dir.x * 1.5, y: Q.y + nrm.y * lw - dir.y * 1.5 };
  const NTw = { x: LPw.x - nrm.x * 1.2 + dir.x * 3.2, y: LPw.y - nrm.y * 1.2 + dir.y * 3.2 };
  const LP = reflect(LPw), NT = reflect(NTw);
  const lap = [P('BRK', BRK.x, BRK.y), ...C(BRK, lerpP(BRK, LP, 0.35), { x: LP.x - 1, y: LP.y - 6 }, LP, 5), P('LP', LP.x, LP.y), P('NT', NT.x, NT.y), P('GP', Q.x, Q.y)];
  // 新前片：SNP → … → 下摆 → FEB → 驳头 → 串口 → 领口回到 SNP
  const body = front.slice(iSNP).filter(p => p.name !== 'FET' && p.name !== 'FEB');
  const last = body[body.length - 1];
  const out = [...body.map(p => ({ ...p })), P('FEB', -ext, last.y), ...lap, ...C(Q, { x: Q.x + (SNP.x - Q.x) * 0.3, y: Q.y + 2.5 }, { x: SNP.x - 0.8, y: SNP.y - 1 }, SNP, 3)];
  const gi = out.findIndex(q => q.name === 'GP');
  return { pts: out, fold: { a: BRK, b: R }, gorgeLen: pathLen(out.slice(gi)) + d2(out[out.length - 1], out[0]) };
}
/** 驳领领子（半边，后中 x=0，沿领座翻折） */
export function notchCollar(bn, gorge, stand = 3, fall = 4.5) {
  const L = bn + gorge;
  return [P('CBT', 0, stand + fall), ...C({ x: 0, y: stand + fall }, { x: L * 0.5, y: stand + fall + 0.6 }, { x: L * 0.8, y: stand + fall }, { x: L + 3.2, y: stand + fall - 2.5 }, 4), P('FT', L + 3.2, stand + fall - 2.5), P('FB', L, 1.2), ...C({ x: L, y: 1.2 }, { x: L * 0.7, y: 0.3 }, { x: L * 0.4, y: 0 }, { x: bn, y: 0 }, 3), P('S', bn, 0), P('CB', 0, 0)];
}

// ======================================================================
// 半身裙
// ======================================================================
/** 基础前/后裙片右半边；o: length waistEase hipEase dartK flare skirtType('a'|'pencil') pleats pleatDepth pleatLen */
export function buildSkirt(sys, M0, lm, o, back = false) {
  const S = skirtFrame(sys, M0, lm), M = S.M;
  const yW = lm.yWaist, yH = yW - M.WL;
  const yTop = back ? yW - S.cbDrop * (o.lowRise ? 0 : 1) : yW;
  const wq = (M.W + (o.waistEase ?? 2)) / 4, hq = (M.Hp + (o.hipEase ?? 4)) / 4 + (back ? S.bShift : S.fShift) * 0.5;
  const yHem = yW - (o.length ?? 58);
  const nD = back ? S.bDarts : S.fDarts;
  const tot = Math.max(0, hq - wq - 1.6) * (o.skirtDartK ?? 1);
  const dw = nD ? tot / nD : 0, dl = back ? 12 : 9;
  const pleats = o.pleats || 0;
  const pd = pleats ? (o.pleatDepth ?? 6) : 0;
  const half = [P(back ? 'CBW' : 'CFW', 0, yTop)];
  const dxs = nD === 1 ? [wq * 0.5] : [wq * 0.36, wq * 0.66];
  let xshift = 0;
  const marks = [];
  if (pleats) { // 压线褶：用一组窄省表示（褶量从腰到褶长渐收，下面放开）
    // 腰臀差由各个褶在腰口多收一点吃掉（侧缝只留 1.5 的臀弧），不然侧缝上部会鼓出一大块
    const extra = Math.max(0, hq - wq - 1.5) / pleats;
    for (let k = 0; k < pleats; k++) { const x = (k + 0.5) * (wq / pleats) + k * (pd + extra); marks.push({ x: x + (pd + extra) / 2, w: pd + extra, l: o.pleatLen ?? 10, nm: 'PL' + k, hipW: pd }); }
  } else for (let k = 0; k < nD; k++) if (dw > 0.25) marks.push({ x: dxs[k] + (k ? dw : 0) + dw / 2, w: dw, l: k ? dl - 2 : dl, nm: k ? 'W2' : 'WD' });
  for (const m of marks) half.push(P(m.nm + 'i', m.x - m.w / 2, yTop - 0.1), P(m.nm + 'a', m.x, yTop - m.l), P(m.nm + 'o', m.x + m.w / 2, yTop - 0.1));
  const used = marks.reduce((s, m) => s + m.w, 0);
  const swx = wq + used;
  const swy = yW + S.sideRise;
  half.push(P('SW', swx, swy));
  const usedHip = marks.reduce((t, m) => t + (m.hipW ?? m.w), 0);   // 臀围处褶还在（褶宽 pd），省道已经收完
  const hx = pleats ? hq + usedHip : Math.max(hq, swx * 0.98);
  const yHipUse = Math.max(yH, yHem + 3);
  const flare = (o.flare ?? 0);
  const shx = Math.max(3, hx + flare * (yHipUse - yHem) / Math.max(1, yHipUse - (yW - 60)));
  const shy = yHem + Math.max(0, Math.min(5, flare * 0.15));
  // 侧缝从侧腰点直接画到下摆：一条线，没有凸起（够臀围就是直线，不够就一条外弧顺过臀围点）
  half.push(...sideFromWaist({ x: swx, y: swy }, { x: hx, y: yHipUse }, { x: shx, y: shy }));
  half.push(P('SH', shx, shy));
  half.push(...C({ x: shx, y: shy }, { x: shx * 0.68, y: yHem + 0.3 }, { x: shx * 0.33, y: yHem }, { x: 0, y: yHem }, 5));
  half.push(P(back ? 'CBH' : 'CFH', 0, yHem));
  return { half, formulas: S.formulas, pleatNames: marks.map(m => m.nm + 'a') };
}
/** 铅笔裙后片（后中破缝 + 开衩，整片右半边作为成对裁片） */
export function pencilBack(half, o) {
  const iH = half.length - 1, hem = half[iH].y, vl = o.vent ?? 16, vw = 4;
  const pts = half.map(p => ({ ...p }));
  pts[0].x = 0.6; // 后中略收
  pts.splice(iH, 1, P('CBH', vw * -1, hem), P('VB', -vw, hem + vl - 1.5), P('VT', 0, hem + vl));
  return pts;
}
/** 多片裙（n 片，含鱼尾、太阳裙）：每片左右对称，中线在 x=0。o: gores length flareFrom flare circle */
export function buildGores(M0, lm, o) {
  const M = measures(M0, lm), n = o.gores || 8;
  const yW = lm.yWaist, yH = yW - M.WL, L = o.length ?? 70, yHem = yW - L;
  const ww = (M.W + (o.waistEase ?? 2)) / n / 2, hw = (M.Hp + (o.hipEase ?? 4)) / n / 2;
  if (o.circle) { // 太阳裙：每片是一个扇形
    const r = (M.W + (o.waistEase ?? 2)) / (2 * Math.PI) * (o.circle === 0.5 ? 2 : 1), a = Math.PI / n * (o.circle === 0.5 ? 0.5 : 1);
    const yA = yW + r, pts = [];
    const arc = (rr, from, to, k) => { const out = []; for (let i = 0; i <= k; i++) { const t = from + (to - from) * i / k; out.push({ x: rr * Math.sin(t), y: yA - rr * Math.cos(t) }); } return out; };
    const top = arc(r, -a, a, 4), bot = arc(r + L, a, -a, 10);
    pts.push(P('TL', top[0].x, top[0].y), ...top.slice(1, -1), P('TR', top[4].x, top[4].y), P('BR', bot[0].x, bot[0].y), ...bot.slice(1, -1), P('BL', bot[10].x, bot[10].y));
    return { pts, n };
  }
  const yF = o.flareFrom != null ? yW - o.flareFrom : yH;
  const kn = o.mermaid ? hw * 0.86 : hw;
  const he = kn + (o.flare ?? 6);
  const pts = [P('TL', -ww, yW)];
  pts.push(...C({ x: -ww, y: yW }, { x: -hw, y: yW - 5 }, { x: -hw, y: yH + 4 }, { x: -hw, y: yH }, 14), P('HL', -hw, yH));
  // 鱼尾：臀围 → 膝（收进）→ 放摆，用 S 形顺线连起来，膝处不起折角
  if (yF < yH - 2) pts.push(...C({ x: -hw, y: yH }, { x: -hw, y: yH - (yH - yF) * 0.45 }, { x: -kn, y: yF + (yH - yF) * 0.35 }, { x: -kn, y: yF }, 12), P('KL', -kn, yF));
  pts.push(...C({ x: -kn, y: Math.min(yF, yH) }, { x: -kn, y: Math.min(yF, yH) - 8 }, { x: -he * 0.85, y: yHem + 10 }, { x: -he, y: yHem + 1.2 }, 12));
  pts.push(P('BL', -he, yHem + 1.2), ...C({ x: -he, y: yHem + 1.2 }, { x: -he * 0.4, y: yHem }, { x: he * 0.4, y: yHem }, { x: he, y: yHem + 1.2 }, 5), P('BR', he, yHem + 1.2));
  pts.push(...C({ x: he, y: yHem + 1.2 }, { x: he * 0.85, y: yHem + 10 }, { x: kn, y: Math.min(yF, yH) - 8 }, { x: kn, y: Math.min(yF, yH) }, 12));
  if (yF < yH - 2) pts.push(P('KR', kn, yF), ...C({ x: kn, y: yF }, { x: kn, y: yF + (yH - yF) * 0.35 }, { x: hw, y: yH - (yH - yF) * 0.45 }, { x: hw, y: yH }, 12));
  pts.push(P('HR', hw, yH), ...C({ x: hw, y: yH }, { x: hw, y: yH + 4 }, { x: hw, y: yW - 5 }, { x: ww, y: yW }, 14), P('TR', ww, yW));
  return { pts: dedupe(pts).reverse(), n };
}

// ======================================================================
// 裤子（左腿；挺缝线 x=0，侧缝在 +x）
// ======================================================================
/** o: length rise hipEase waistEase knee hem fCrotchAdj bCrotchAdj backRaise lowRise */
export function buildPants(sys, M0, lm, o, back = false) {
  const PF = pantsFrame(sys, M0, lm), M = PF.M;
  const drop = o.lowRise || 0;
  const yW = lm.yWaist, yWt = yW - drop, yH = lm.yHip, yC = yW - M.CR - (o.rise || 0), yK = lm.yKnee, yHem = yW - (o.length ?? 95);
  const hip = (M.Hp + (o.hipEase ?? 6)) / 4 + (back ? 1 : -1);
  const ce = back ? PF.bExt + (o.bCrotchAdj || 0) : PF.fExt + (o.fCrotchAdj || 0);
  const span = hip + ce, xc = -span / 2 + ce;
  const waist = (M.W + (o.waistEase ?? 2) + drop * 1.6) / 4 + (back ? 1 : -1);
  // 膝围、脚口围是整条裤腿的围度：前片 = 围度/2 − 2，后片 = 围度/2 + 2，以挺缝线为中心各占一半
  const knee = (o.knee ?? 42) / 4 + (back ? 1 : -1), hem = (o.hem ?? 40) / 4 + (back ? 1 : -1);
  const short = yHem > yK - 2;
  const pts = [];
  if (!back) {
    // 前腰：前中撇进 0.8，侧缝劈进约 1.5–2 cm（书上的量），其余臀腰差进前省；省量大于 3 cm 分成两个省（牛仔裤只有一个）
    const cfw = { x: xc + 0.8, y: yWt };
    const E = Math.max(0, xc + hip - cfw.x - waist);
    let n = 0, each = 0;
    if (o.frontDart !== 0) {
      const side0 = Math.min(2, Math.max(Math.min(E, 1), E * 0.32)), D = E - side0;
      n = D > 3.2 && !o.yoke ? 2 : D > 0.3 ? 1 : 0;
      each = n ? Math.min(o.yoke ? 2.5 : 3, D / n) : 0;
    }
    const swx = cfw.x + waist + each * n;
    pts.push(P('CFW', cfw.x, cfw.y));
    if (n) pts.push(P('WDi', -each / 2, yWt), P('WDa', 0, yWt - (n === 2 ? 9 : 8)), P('WDo', each / 2, yWt));
    if (n === 2) { const c = each / 2 + (swx - each / 2) * 0.5; pts.push(P('WDi2', c - each / 2, yWt + 0.1), P('WDa2', c, yWt - 7), P('WDo2', c + each / 2, yWt + 0.2)); }
    pts.push(P('SW', swx, yWt + 0.5));
  } else {
    // 后腰：侧缝劈进约 1–2 cm，其余臀腰差进后省（一个省最多 3 cm，再多分成两个）；有育克的不做省
    const br = PF.backRaise + (o.backRaiseAdj || 0);
    const cbw = { x: xc + span * PF.cbSlant * 0.25 + 1.5, y: yWt + br };
    const E = Math.max(0, xc + hip - cbw.x - waist);
    let n = 0, each = 0;
    if (!o.yoke) {
      const side0 = Math.min(2, Math.max(Math.min(E, 1), E * 0.3)), D = Math.max(Math.min(2, E - 0.5), E - side0);
      n = D > 3.2 ? 2 : 1; each = Math.min(3, D / n);
    }
    const swx = cbw.x + waist + each * n, swy = yWt + 0.5;
    const wy = x => cbw.y + (swy - cbw.y) * (x - cbw.x) / (swx - cbw.x);   // 后腰斜线上的高度
    pts.push(P('CBW', cbw.x, cbw.y));
    if (n === 1) { const dx = cbw.x + waist * 0.5; pts.push(P('WDi', dx - each / 2, wy(dx - each / 2) + 0.12), P('WDa', dx, yWt - 11), P('WDo', dx + each / 2, wy(dx + each / 2))); }
    if (n === 2) {
      const d1 = cbw.x + waist * 0.38, d2 = cbw.x + waist * 0.72 + each;
      pts.push(P('WDi', d1 - each / 2, wy(d1 - each / 2) + 0.12), P('WDa', d1, yWt - 11), P('WDo', d1 + each / 2, wy(d1 + each / 2)));
      pts.push(P('WDi2', d2 - each / 2, wy(d2 - each / 2) + 0.1), P('WDa2', d2, yWt - 9.5), P('WDo2', d2 + each / 2, wy(d2 + each / 2)));
    }
    pts.push(P('SW', swx, swy));
  }
  // 侧缝（书上画法）：腰→臀弧线；臀→横裆竖直（后片收 0.3）；横裆→中裆顺直略凹；中裆→脚口直线；拐点画顺
  const sw = pts[pts.length - 1], H = { x: xc + hip, y: yH, name: 'SHip' };
  const waistToHip = (next) => {   // 腰→臀的弧线：在臀围点处与下一段同方向（不起角、不鼓）
    const L = sw.y - yH, t = unit({ x: next.x - H.x, y: next.y - H.y });
    sw.ctl = [{ x: sw.x + (H.x - sw.x) * 0.5, y: sw.y - L * 0.3 }, { x: H.x - t.x * L * 0.42, y: H.y - t.y * L * 0.42 }];
  };
  if (short) {
    const hemP = { x: xc + hip + 1.2, y: yHem };
    waistToHip(hemP);
    pts.push(...pantsSeam([sw, H, hemP], -1, []));
    delete sw.ctl;
    pts.push(P('SHem', hemP.x, yHem), P('IHem', xc - ce + 2.5, yHem + 2));
  } else {
    const B = { x: xc + hip - (back ? 0.3 : 0), y: Math.min(yC, yH - 4) };
    const wide = hem >= knee - 0.05;
    // 阔腿 / 喇叭：横裆点直线放到脚口，膝围点落在这条线上（不凹不鼓）
    // 阔腿 / 喇叭：侧缝从臀围点一条直线放到脚口（脚口比臀宽就微微外斜），膝围点落在这条线上
    const Hm = { x: wide ? Math.max(hem, H.x) : hem, y: yHem };
    const K = { x: wide ? H.x + (Hm.x - H.x) * (yH - yK) / (yH - yHem) : knee, y: yK, name: 'SK', sag: wide ? 0 : 0.3 };
    waistToHip(wide ? Hm : B);
    const seg = Math.max(2, B.y - yK);
    pts.push(...pantsSeam(wide ? [sw, H, K, Hm] : [sw, H, B, K, Hm], -1, wide ? [] : [0, 0, Math.min(5, seg * 0.3), Math.min(6, (yK - yHem) * 0.25)]));
    delete sw.ctl;
    pts.push(P('SHem', Hm.x, yHem), P('IHem', -hem, yHem));
    // 下裆缝：裆点→中裆点内凹（前 0.5 / 后 1.0），中裆→脚口直线，中裆处画顺；阔腿直接一条直线到脚口
    const cp = { x: xc - ce, y: yC - (back ? 1.2 : 0) };
    const ikx = wide ? Math.min(-knee, cp.x + (-hem - cp.x) * (cp.y - yK) / (cp.y - yHem)) : -knee;
    const IK = { x: ikx, y: yK, name: 'IK', sag: wide ? 0.2 : back ? 1.0 : 0.5 };
    const IHm = { x: -hem, y: yHem };
    const ins = pantsSeam([cp, IK, IHm], +1, [0, Math.min(6, (yK - yHem) * 0.25, (cp.y - yK) * 0.3)]);
    pts.push(...ins.reverse());
  }
  const cpy = yC - (back ? 1.2 : 0);
  pts.push(P('CP', xc - ce, cpy));
  if (!back) {
    pts.push(...C({ x: xc - ce, y: cpy }, { x: xc - ce * 0.4, y: cpy + 0.3 }, { x: xc, y: cpy + (yH - cpy) * 0.4 }, { x: xc, y: yH - 1 }, 10));
    pts.push(P('CFH', xc, yH - 1));
  } else {
    pts.push(...C({ x: xc - ce, y: cpy }, { x: xc - ce * 0.35, y: cpy + 0.4 }, { x: xc + 0.6, y: cpy + (yH - cpy) * 0.35 }, { x: xc + 1.2, y: yH - 2 }, 10));
    pts.push(P('CBH', xc + 1.2, yH - 2));
  }
  return { pts, formulas: PF.formulas };
}

/** 用一条直线把多边形切成两块（用于育克、拼接）；切点命名 a/b */
export function splitPoly(pts, A, B, na = 'K1', nb = 'K2') {
  const side = p => (B.x - A.x) * (p.y - A.y) - (B.y - A.y) * (p.x - A.x);
  const n = pts.length, cuts = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n], sp = side(p), sq = side(q);
    if ((sp > 0) !== (sq > 0) && Math.abs(sp - sq) > 1e-9) { const t = sp / (sp - sq); cuts.push({ i, pt: lerpP(p, q, t) }); }
  }
  if (cuts.length !== 2) return null;
  const [c1, c2] = cuts;
  const polyA = [P(na, c1.pt.x, c1.pt.y), ...pts.slice(c1.i + 1, c2.i + 1).map(p => ({ ...p })), P(nb, c2.pt.x, c2.pt.y)];
  const polyB = [P(nb, c2.pt.x, c2.pt.y), ...pts.slice(c2.i + 1).map(p => ({ ...p })), ...pts.slice(0, c1.i + 1).map(p => ({ ...p })), P(na, c1.pt.x, c1.pt.y)];
  return [dedupe(polyA), dedupe(polyB)];
}
