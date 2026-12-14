// 衣片三角化：边界按间距重采样 + 内部六边形点阵 + Delaunay，去掉多边形外三角
import { pointInPoly, dist, closestOnSeg } from '../core/geom.js';

const Delaunator = () => globalThis.Delaunator;

/**
 * @param pts 衣片轮廓 [{x,y,id}]
 * @param h   粒子间距 (cm)
 * @returns { xy: Float32Array, tris: Uint32Array, nV, outlineV:[轮廓点→顶点], segV:[[...每段的顶点序列]] }
 */
export function meshPiece(pts, h) {
  const xy = [];
  const n = pts.length;
  const outlineV = new Array(n);
  const segV = new Array(n);
  // 边界
  for (let i = 0; i < n; i++) { outlineV[i] = xy.length / 2; xy.push(pts[i].x, pts[i].y); }
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const L = dist(a, b);
    const k = Math.max(1, Math.round(L / h));
    const seq = [outlineV[i]];
    for (let s = 1; s < k; s++) {
      const t = s / k;
      seq.push(xy.length / 2);
      xy.push(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
    }
    seq.push(outlineV[(i + 1) % n]);
    segV[i] = seq;
  }
  const nB = xy.length / 2;
  // 边界顺序
  const ring = [];
  for (let i = 0; i < n; i++) ring.push(...segV[i].slice(0, -1));
  // 内部点阵
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
  const dy = h * Math.sqrt(3) / 2;
  let row = 0;
  for (let y = minY + dy * 0.5; y < maxY; y += dy, row++) {
    for (let x = minX + (row % 2 ? h / 2 : 0); x < maxX; x += h) {
      if (!pointInPoly(x, y, pts)) continue;
      let md = Infinity;
      for (let i = 0; i < n && md > 0.5 * h; i++) md = Math.min(md, closestOnSeg(x, y, pts[i], pts[(i + 1) % n]).d);
      if (md > 0.5 * h) xy.push(x, y);
    }
  }
  const coords = Float64Array.from(xy);
  const D = Delaunator();
  const del = new D(coords);
  const T = del.triangles;
  const ringPos = new Int32Array(nB).fill(-1);
  ring.forEach((v, k) => { ringPos[v] = k; });
  const nR = ring.length;
  const isBoundaryEdge = (a, b) => {
    if (a >= nB || b >= nB) return false;
    const pa = ringPos[a], pb = ringPos[b];
    if (pa < 0 || pb < 0) return false;
    return Math.abs(pa - pb) === 1 || Math.abs(pa - pb) === nR - 1;
  };
  const inside = (x, y) => pointInPoly(x, y, pts);
  const tris = [];
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t], b = T[t + 1], c = T[t + 2];
    const cx = (coords[a * 2] + coords[b * 2] + coords[c * 2]) / 3, cy = (coords[a * 2 + 1] + coords[b * 2 + 1] + coords[c * 2 + 1]) / 3;
    if (!inside(cx, cy)) continue;
    let ok = true;
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      if (u < nB && v < nB && !isBoundaryEdge(u, v)) {
        const mx = (coords[u * 2] + coords[v * 2]) / 2, my = (coords[u * 2 + 1] + coords[v * 2 + 1]) / 2;
        if (!inside(mx, my)) { ok = false; break; }
      }
    }
    // 剔除极扁三角形
    if (ok) {
      const ax = coords[a * 2], ay = coords[a * 2 + 1], bx = coords[b * 2], by = coords[b * 2 + 1], qx = coords[c * 2], qy = coords[c * 2 + 1];
      const area = Math.abs((bx - ax) * (qy - ay) - (qx - ax) * (by - ay)) / 2;
      if (area < h * h * 0.02) ok = false;
    }
    if (ok) tris.push(a, b, c);
  }
  return { xy: Float32Array.from(xy), tris: Uint32Array.from(tris), nV: xy.length / 2, nB, outlineV, segV, ring };
}

/** 在网格中定位 2D 点：返回 {tri, u, v, w} 重心坐标（允许外推到最近三角形） */
export function locate(mesh, x, y) {
  const { xy, tris } = mesh;
  let best = null, bestScore = Infinity;
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t], b = tris[t + 1], c = tris[t + 2];
    const ax = xy[a * 2], ay = xy[a * 2 + 1], bx = xy[b * 2], by = xy[b * 2 + 1], cx = xy[c * 2], cy = xy[c * 2 + 1];
    const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(det) < 1e-9) continue;
    const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / det;
    const v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / det;
    const w = 1 - u - v;
    const score = Math.max(0, -u) + Math.max(0, -v) + Math.max(0, -w);
    if (score < bestScore) { bestScore = score; best = { tri: t, a, b, c, u, v, w }; if (score === 0) break; }
  }
  return best;
}
