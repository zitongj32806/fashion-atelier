// 纸样数据模型
// Piece: { id, zh, en, pts:[{id,x,y,name?}], darts:[{a,apex,b}], pair, symmetric,
//          zone:{type,angle}, grain, layer, tags:[{tag,from,to}], layout:{x,y}, dy, fabric }
// Seam:  { id, kind, a:{piece,inst,from,to}, b:{...}, mirror }
// 衣片坐标：cm，y 向上；人体相关衣片直接使用“穿在身上的高度”，因此 3D 摆放可直接映射。
import { uid, cubic, dist, polyLength } from '../core/geom.js';

export const P = (name, x, y) => ({ name, x, y });
export const C = (p0, p1, p2, p3, n = 6) => cubic(p0, p1, p2, p3, n);

/** 由右半边（x≥0，从中线顶部顺时针到中线底部）生成左右对称的整片 */
export function symFull(half) {
  const out = [];
  const last = half.length - 1;
  half.forEach((p, i) => {
    const onCL = i === 0 || i === last;
    out.push({ ...p, name: p.name ? (onCL ? p.name : 'P.' + p.name) : undefined });
  });
  for (let i = last - 1; i >= 1; i--) {
    const p = half[i];
    out.push({ x: -p.x, y: p.y, name: p.name ? 'N.' + p.name : undefined });
  }
  return out;
}

export function makePiece(spec) {
  const pts = spec.pts.map(p => ({ id: uid('p'), x: +p.x, y: +p.y, ...(p.name ? { name: p.name } : {}) }));
  const byName = n => { const p = pts.find(q => q.name === n); if (!p) throw new Error(`${spec.id}: 找不到点 ${n}`); return p.id; };
  const darts = (spec.darts || []).map(apexName => {
    const i = pts.findIndex(q => q.name === apexName);
    const n = pts.length;
    return { a: pts[(i - 1 + n) % n].id, apex: pts[i].id, b: pts[(i + 1) % n].id };
  });
  const tags = (spec.tags || []).map(([tag, f, t]) => ({ tag, from: byName(f), to: byName(t) }));
  return {
    id: spec.id, zh: spec.zh, en: spec.en, pts, darts, tags,
    pair: !!spec.pair, symmetric: !!spec.symmetric,
    zone: spec.zone || { type: 'body', angle: 0 },
    grain: spec.grain || 0, layer: spec.layer || 0,
    layout: { x: 0, y: 0 }, dy: 0, fabric: null,
  };
}

/** 草图阶段的缝合定义：用点名描述，组装时解析为 id */
export const S = (kind, a, b, mirror = true) => ({ kind, a, b, mirror });

export function assemble(pieces, seamDefs) {
  const map = Object.fromEntries(pieces.map(p => [p.id, p]));
  const resolve = ([pid, from, to, inst = 'main']) => {
    const pc = map[pid];
    const f = pc.pts.find(q => q.name === from), t = pc.pts.find(q => q.name === to);
    if (!f || !t) throw new Error(`缝合点缺失 ${pid}:${from}/${to}`);
    return { piece: pid, inst, from: f.id, to: t.id };
  };
  const seams = seamDefs.map(d => ({ id: uid('s'), kind: d.kind, a: resolve(d.a), b: resolve(d.b), mirror: d.mirror }));
  return { pieces, seams };
}

// ---------- 路径工具 ----------
export const idxOf = (piece, id) => piece.pts.findIndex(p => p.id === id);

/** 从 from 到 to 的较短一段轮廓（返回点序号数组，含两端） */
export function edgePath(piece, fromId, toId, raw = false) {
  const n = piece.pts.length;
  const i0 = idxOf(piece, fromId), i1 = idxOf(piece, toId);
  if (i0 < 0 || i1 < 0) return null;
  const fw = [], bw = [];
  for (let i = i0; ; i = (i + 1) % n) { fw.push(i); if (i === i1) break; if (fw.length > n) break; }
  for (let i = i0; ; i = (i - 1 + n) % n) { bw.push(i); if (i === i1) break; if (bw.length > n) break; }
  // 比较两条路径长度时，省道（两条省边）不计入：否则深省会让较短的一边被误判
  const apex = raw ? new Set() : new Set((piece.darts || []).map(d => idxOf(piece, d.apex)));
  const len = arr => { let s = 0; for (let k = 0; k < arr.length - 1; k++) { if (apex.has(arr[k]) || apex.has(arr[k + 1])) continue; s += dist(piece.pts[arr[k]], piece.pts[arr[k + 1]]); } return s; };
  return len(fw) <= len(bw) ? fw : bw;
}

/** 省道内部的点序号集合（这些点不参与普通缝合线） */
export function dartInterior(piece) {
  const set = new Set();
  for (const d of piece.darts) {
    const path = edgePath(piece, d.a, d.b, true);
    if (!path) continue;
    path.slice(1, -1).forEach(i => set.add(i));
  }
  return set;
}

/** 一条缝边的有效长度（省道收拢后） */
export function edgeLength(piece, fromId, toId) {
  const path = edgePath(piece, fromId, toId);
  if (!path) return 0;
  const skip = dartInterior(piece);
  const kept = path.filter((i, k) => k === 0 || k === path.length - 1 || !skip.has(i));
  // 省道两腿之间长度视为 0
  const legs = new Set(); piece.darts.forEach(d => { legs.add(d.a + '|' + d.b); legs.add(d.b + '|' + d.a); });
  let s = 0;
  for (let k = 0; k < kept.length - 1; k++) {
    const a = piece.pts[kept[k]], b = piece.pts[kept[k + 1]];
    if (legs.has(a.id + '|' + b.id)) continue;
    s += dist(a, b);
  }
  return s;
}

/** 镜像伙伴点：对称片中与 (−x, y) 最近的点 */
export function mirrorPartner(piece, id) {
  const p = piece.pts.find(q => q.id === id);
  if (!p) return null;
  if (p.name && /^[PN]\./.test(p.name)) {
    const nm = (p.name[0] === 'P' ? 'N' : 'P') + p.name.slice(1);
    const q = piece.pts.find(r => r.name === nm);
    if (q) return q.id;
  }
  let best = null, bd = 0.6;
  for (const q of piece.pts) {
    const d = Math.hypot(q.x + p.x, q.y - p.y);
    if (d < bd) { bd = d; best = q.id; }
  }
  return best;
}

/** 生成镜像缝合（左右各一份） */
export function expandSeams(pieces, seams) {
  const map = Object.fromEntries(pieces.map(p => [p.id, p]));
  const out = [];
  for (const s of seams) {
    if (!map[s.a.piece] || !map[s.b.piece]) continue;
    out.push(s);
    if (!s.mirror) continue;
    const flip = side => {
      const pc = map[side.piece];
      if (pc.pair) return { ...side, inst: side.inst === 'mirror' ? 'main' : 'mirror' };
      const f = mirrorPartner(pc, side.from), t = mirrorPartner(pc, side.to);
      if (!f || !t) return null;
      return { ...side, from: f, to: t };
    };
    const a = flip(s.a), b = flip(s.b);
    if (a && b) out.push({ ...s, id: s.id + '~m', a, b, mirrored: true });
  }
  return out;
}

export function clonePieces(pieces) { return JSON.parse(JSON.stringify(pieces)); }

export function pieceCutLabel(pc) {
  if (pc.pair) return { zh: '裁 2（左右对称）', en: 'Cut 2 (mirror pair)' };
  return { zh: '裁 1', en: 'Cut 1' };
}

export { polyLength };
