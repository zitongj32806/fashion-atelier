// 2D 几何工具：多边形、偏移（缝份）、简化、贝塞尔
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function polyArea(pts) {
  let s = 0;
  for (let i = 0, n = pts.length; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2; // >0 为逆时针 (y 轴向上)
}

export function polyLength(pts, closed = true) {
  let s = 0;
  const n = pts.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) s += dist(pts[i], pts[(i + 1) % n]);
  return s;
}

export function bbox(pts) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

export function pointInPoly(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x, yi = pts[i].y, xj = pts[j].x, yj = pts[j].y;
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}

export function closestOnSeg(px, py, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const L = dx * dx + dy * dy;
  let t = L > 0 ? ((px - a.x) * dx + (py - a.y) * dy) / L : 0;
  t = clamp(t, 0, 1);
  const x = a.x + dx * t, y = a.y + dy * t;
  return { x, y, t, d: Math.hypot(px - x, py - y) };
}

/** 点到多边形边的最近位置 {i: 边序号, t, d, x, y} */
export function closestEdge(px, py, pts) {
  let best = { d: Infinity };
  for (let i = 0; i < pts.length; i++) {
    const c = closestOnSeg(px, py, pts[i], pts[(i + 1) % pts.length]);
    if (c.d < best.d) best = { ...c, i };
  }
  return best;
}

export function cubic(p0, p1, p2, p3, n) {
  // 返回不含端点的 n-1 个内部点
  const out = [];
  for (let k = 1; k < n; k++) {
    const t = k / n, u = 1 - t;
    out.push({
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
    });
  }
  return out;
}

/** Ramer–Douglas–Peucker 简化（闭合多边形） */
export function simplifyClosed(pts, eps) {
  if (pts.length < 4) return pts.slice();
  // 以最远两点切开再分别简化
  let i0 = 0, i1 = 0, best = 0;
  for (let i = 0; i < pts.length; i++) {
    const d = dist(pts[0], pts[i]);
    if (d > best) { best = d; i1 = i; }
  }
  const a = pts.slice(i0, i1 + 1);
  const b = pts.slice(i1).concat([pts[0]]);
  const sa = rdp(a, eps), sb = rdp(b, eps);
  return sa.slice(0, -1).concat(sb.slice(0, -1));
}
function rdp(pts, eps) {
  if (pts.length < 3) return pts.slice();
  const a = pts[0], b = pts[pts.length - 1];
  let idx = -1, dmax = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = closestOnSeg(pts[i].x, pts[i].y, a, b).d;
    if (d > dmax) { dmax = d; idx = i; }
  }
  if (dmax > eps) {
    const l = rdp(pts.slice(0, idx + 1), eps), r = rdp(pts.slice(idx), eps);
    return l.slice(0, -1).concat(r);
  }
  return [a, b];
}

/**
 * 多边形外扩（缝份）。offsets[i] 为第 i 条边 (pts[i]→pts[i+1]) 的外扩距离。
 * 采用斜接 + 倒角限制，适合服装纸样的曲线折线。
 */
export function offsetPolygon(pts, offsets) {
  const n = pts.length;
  const ccw = polyArea(pts) > 0;
  const sgn = ccw ? 1 : -1; // 外法线方向
  const lines = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    let dx = b.x - a.x, dy = b.y - a.y;
    const L = Math.hypot(dx, dy) || 1e-9;
    dx /= L; dy /= L;
    const nx = dy * sgn, ny = -dx * sgn; // 外法线
    const o = typeof offsets === 'number' ? offsets : offsets[i];
    lines.push({ ax: a.x + nx * o, ay: a.y + ny * o, bx: b.x + nx * o, by: b.y + ny * o, dx, dy, o, nx, ny });
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const L1 = lines[(i - 1 + n) % n], L2 = lines[i];
    const p = pts[i];
    const den = L1.dx * L2.dy - L1.dy * L2.dx;
    if (Math.abs(den) < 1e-6) { out.push({ x: L2.ax, y: L2.ay }); continue; }
    const t = ((L2.ax - L1.ax) * L2.dy - (L2.ay - L1.ay) * L2.dx) / den;
    const x = L1.ax + L1.dx * t, y = L1.ay + L1.dy * t;
    const lim = Math.max(L1.o, L2.o) * 3 + 0.01;
    if (Math.hypot(x - p.x, y - p.y) > lim) {
      // 尖角倒角
      out.push({ x: L1.bx, y: L1.by }, { x: L2.ax, y: L2.ay });
    } else out.push({ x, y });
  }
  return out;
}

/** 沿折线按弧长取点 t∈[0,1] */
export function pointAlong(pts, t) {
  const total = polyLength(pts, false);
  let target = t * total, acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = dist(pts[i], pts[i + 1]);
    if (acc + d >= target) {
      const u = d > 0 ? (target - acc) / d : 0;
      return { x: lerp(pts[i].x, pts[i + 1].x, u), y: lerp(pts[i].y, pts[i + 1].y, u), i, dx: pts[i + 1].x - pts[i].x, dy: pts[i + 1].y - pts[i].y };
    }
    acc += d;
  }
  const a = pts[pts.length - 2] || pts[0], b = pts[pts.length - 1];
  return { x: b.x, y: b.y, i: pts.length - 2, dx: b.x - a.x, dy: b.y - a.y };
}

let _uid = 1;
export const uid = (p = 'p') => `${p}${(_uid++).toString(36)}`;
export function bumpUid(ids) {
  // 读取工程文件后，避免新 id 与旧 id 冲突
  for (const id of ids) {
    const n = parseInt(String(id).replace(/^[a-z]+/i, ''), 36);
    if (Number.isFinite(n) && n >= _uid) _uid = n + 1;
  }
}
