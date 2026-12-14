// 打版图排版：净样/缝份轮廓、省道、布纹线、缝合编号与刀眼、尺寸标注、缝合顺序表
// 输出与渲染无关的“显示列表”（cm，y 向下），供 SVG 与 PDF 共用。
import { offsetPolygon, bbox, polyArea, pointAlong, dist } from '../core/geom.js';
import { dartInterior, edgePath, edgeLength, expandSeams, pieceCutLabel } from '../patterns/piece.js';
import { fmtPattern, getUnit, CM_PER_IN } from '../core/units.js';

export const SEAM_ORDER = ['dart', 'shoulder', 'cb', 'cf', 'crotch', 'side', 'inseam', 'waist', 'collar', 'hood', 'sleeve', 'armhole', 'custom'];
export const SEAM_NAMES = {
  dart: ['收省', 'Sew darts'], shoulder: ['合肩缝', 'Shoulder seams'], cb: ['合后中缝', 'Centre back seam'], cf: ['合前中缝', 'Centre front seam'],
  crotch: ['合前/后裆缝', 'Crotch seams'], side: ['合侧缝', 'Side seams'], inseam: ['合内缝', 'Inseams'], waist: ['合腰线', 'Waist seam'],
  collar: ['上领', 'Attach collar'], hood: ['合帽中缝并上帽', 'Hood seams & attach'], sleeve: ['合袖底缝', 'Sleeve underarm seams'],
  armhole: ['绱袖', 'Set in sleeves'], custom: ['自定义缝合', 'Custom seams'],
};
export const SEAM_COLORS = ['#c4587a', '#7d63b8', '#3f8f83', '#c98a3a', '#4b79b5', '#a04f9c', '#5b8f3a', '#b5534b', '#3a7fa0', '#8a6d3b'];

/** 净样（省道闭合）与裁剪线 */
/** 多边形裁成 x ≥ 0 的一半（对折输出用） */
function clipRight(pts) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const ina = a.x >= -1e-6, inb = b.x >= -1e-6;
    if (ina) out.push(a);
    if (ina !== inb) { const t = a.x / (a.x - b.x); out.push({ x: 0, y: a.y + (b.y - a.y) * t, id: 'fold' + i }); }
  }
  return out;
}
export function cutGeometry(pc, sa, hem, fold = false) {
  const skip = dartInterior(pc);
  let keep = pc.pts.filter((p, i) => !skip.has(i));
  const onFold = fold && pc.symmetric && !pc.pair;
  if (onFold) keep = clipRight(keep).map(p => Math.abs(p.x) < 1e-4 ? { ...p, x: 0 } : p);
  // 下摆/袖口边使用折边量
  const hemIds = new Set();
  for (const t of pc.tags || []) {
    if (t.tag !== 'hem' && t.tag !== 'cuff') continue;
    const path = edgePath(pc, t.from, t.to);
    if (path) path.forEach(i => hemIds.add(pc.pts[i].id));
  }
  const isFoldEdge = (p, q) => onFold && Math.abs(p.x) < 1e-4 && Math.abs(q.x) < 1e-4;
  const offs = keep.map((p, i) => { const q = keep[(i + 1) % keep.length]; if (isFoldEdge(p, q)) return 0; const hp = hemIds.has(p.id) || String(p.id).startsWith('fold'), hq = hemIds.has(q.id) || String(q.id).startsWith('fold'); return hemIds.has(p.id) && hemIds.has(q.id) || (hp && hq && (hemIds.has(p.id) || hemIds.has(q.id))) ? hem : sa; });
  const cut = sa > 0 || hem > 0 ? offsetPolygon(keep, offs) : keep.map(p => ({ x: p.x, y: p.y }));
  const darts = (pc.darts || []).map(d => {
    const f = id => pc.pts.find(p => p.id === id);
    return { a: f(d.a), apex: f(d.apex), b: f(d.b) };
  }).filter(d => d.a && d.apex && d.b && (!onFold || d.apex.x > 0));
  let foldLine = null;
  if (onFold) { const ys = keep.filter(p => Math.abs(p.x) < 1e-4).map(p => p.y); if (ys.length >= 2) foldLine = [Math.min(...ys), Math.max(...ys)]; }
  return { net: keep, cut, darts, onFold, foldLine };
}

/** 缝合编号（同一类缝线编为同一步，左右对称的缝共用编号） */
export function seamNumbering(pieces, seams) {
  const kinds = [];
  const hasDarts = pieces.some(p => p.darts && p.darts.length);
  if (hasDarts) kinds.push('dart');
  const sorted = seams.slice().sort((a, b) => SEAM_ORDER.indexOf(a.kind || 'custom') - SEAM_ORDER.indexOf(b.kind || 'custom'));
  const num = new Map();
  const steps = [];
  if (hasDarts) steps.push({ n: 1, kind: 'dart', seams: [] });
  for (const s of sorted) {
    const k = s.kind || 'custom';
    let st = steps.find(x => x.kind === k);
    if (!st) { st = { n: steps.length + 1, kind: k, seams: [] }; steps.push(st); }
    st.seams.push(s);
    num.set(s.id, st.n);
  }
  return { num, steps };
}

/**
 * 生成整张打版图
 * opts: { mode:'sa'|'net', sa, hem, sheetW, garmentName, sizeId, fabricName }
 */
export function buildSheet(pieces, seams, opts) {
  const unit = getUnit();
  const sa = opts.mode === 'sa' ? opts.sa : 0, hem = opts.mode === 'sa' ? opts.hem : 0;
  const items = [];
  const L = (x1, y1, x2, y2, o = {}) => items.push({ t: 'line', x1, y1, x2, y2, stroke: o.stroke || '#222', w: o.w || 0.03, dash: o.dash || null });
  const T = (x, y, zh, en, o = {}) => items.push({ t: 'text', x, y, zh, en: en ?? zh, s: o.s || 0.6, anchor: o.anchor || 'middle', rot: o.rot || 0, fill: o.fill || '#222', bold: !!o.bold });
  const POLY = (pts, o = {}) => items.push({ t: 'poly', pts: pts.map(p => [p.x, p.y]), closed: o.closed !== false, stroke: o.stroke || '#111', w: o.w || 0.05, dash: o.dash || null, fill: o.fill || null });
  const CIR = (x, y, r, o = {}) => items.push({ t: 'circle', x, y, r, stroke: o.stroke || '#222', w: o.w || 0.03, fill: o.fill || null });

  const { num, steps } = seamNumbering(pieces, seams);
  const all = expandSeams(pieces, seams);
  const geo = pieces.map(pc => ({ pc, ...cutGeometry(pc, sa, hem, opts.fold) }));

  // ---- 排料：天际线 (skyline) 算法，保持布纹方向不旋转 ----
  const PAD = 4.5, maxW = Math.max(opts.sheetW || 150, ...geo.map(g => bbox(g.cut).w + PAD * 2));
  const order = geo.slice().sort((a, b) => bbox(b.cut).h * bbox(b.cut).w - bbox(a.cut).h * bbox(a.cut).w);
  const TITLE_H = 16;
  let sky = [{ x: 0, w: maxW, y: TITLE_H }];
  let W = 0, H = TITLE_H;
  for (const g of order) {
    const b = bbox(g.cut);
    const w = b.w + PAD * 2, h = b.h + PAD * 2;
    let best = null;
    for (let i = 0; i < sky.length; i++) {
      let x = sky[i].x, need = w, y = 0, j = i;
      if (x + w > maxW + 1e-6) break;
      while (need > 1e-6 && j < sky.length) { y = Math.max(y, sky[j].y); need -= sky[j].w; j++; }
      if (need > 1e-6) continue;
      if (!best || y < best.y - 1e-6 || (Math.abs(y - best.y) < 1e-6 && x < best.x)) best = { x, y };
    }
    g.ox = best.x + PAD - b.minX; g.oy = best.y + PAD + b.maxY; // 坐标变换：X = ox + x, Y = oy − y
    // 更新天际线
    const nx = best.x, nr = best.x + w, ny = best.y + h;
    const next = [];
    for (const sg of sky) {
      const r = sg.x + sg.w;
      if (r <= nx || sg.x >= nr) { next.push(sg); continue; }
      if (sg.x < nx) next.push({ x: sg.x, w: nx - sg.x, y: sg.y });
      if (r > nr) next.push({ x: nr, w: r - nr, y: sg.y });
    }
    next.push({ x: nx, w, y: ny });
    next.sort((a, c) => a.x - c.x);
    sky = next.reduce((acc, sg) => { const l = acc[acc.length - 1]; if (l && Math.abs(l.y - sg.y) < 1e-6 && Math.abs(l.x + l.w - sg.x) < 1e-6) l.w += sg.w; else acc.push({ ...sg }); return acc; }, []);
    W = Math.max(W, nr); H = Math.max(H, ny);
  }
  const tx = g => p => ({ x: g.ox + p.x, y: g.oy - p.y });

  for (const g of geo) {
    const pc = g.pc, f = tx(g);
    const b = bbox(g.cut), nb = bbox(g.net);
    // 裁剪线 + 净样线
    if (opts.mode === 'sa') {
      POLY(g.cut.map(f), { w: 0.06 });
      POLY(g.net.map(f), { w: 0.03, dash: [0.4, 0.25], stroke: '#555' });
    } else POLY(g.net.map(f), { w: 0.06 });
    // 省道
    for (const d of g.darts) {
      const A = f(d.a), P = f(d.apex), B = f(d.b);
      L(A.x, A.y, P.x, P.y, { w: 0.035 }); L(B.x, B.y, P.x, P.y, { w: 0.035 });
      CIR(P.x, P.y, 0.22, { w: 0.03 });
      const M = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
      L(M.x, M.y, P.x, P.y, { w: 0.02, dash: [0.2, 0.2], stroke: '#888' });
    }
    // 布纹线
    const c = f({ x: g.onFold ? nb.maxX * 0.45 : nb.cx, y: nb.cy });
    const gl = Math.max(8, Math.min(nb.h, nb.w * 1.5) * 0.5);
    const ga = (pc.grain || 0) * Math.PI / 180;
    const gx = Math.sin(ga) * gl / 2, gy = Math.cos(ga) * gl / 2;
    const g1 = { x: c.x - gx, y: c.y + gy }, g2 = { x: c.x + gx, y: c.y - gy };
    L(g1.x, g1.y, g2.x, g2.y, { w: 0.04 });
    for (const [p, q] of [[g1, g2], [g2, g1]]) {
      const dx = (q.x - p.x) / gl, dy = (q.y - p.y) / gl;
      L(p.x, p.y, p.x + dx * 1.2 - dy * 0.5, p.y + dy * 1.2 + dx * 0.5, { w: 0.04 });
      L(p.x, p.y, p.x + dx * 1.2 + dy * 0.5, p.y + dy * 1.2 - dx * 0.5, { w: 0.04 });
    }
    T(g2.x + 0.6, g2.y + 1.5, '布纹', 'GRAIN', { s: 0.45, anchor: 'start', rot: 0 });
    // 对折线
    if (g.foldLine) {
      const [y0, y1] = g.foldLine;
      const A = f({ x: 0, y: y1 }), B = f({ x: 0, y: y0 });
      L(A.x - 0.15, A.y, B.x - 0.15, B.y, { w: 0.04, dash: [0.8, 0.25, 0.15, 0.25] });
      const yA = A.y + (B.y - A.y) * 0.25, yB = A.y + (B.y - A.y) * 0.75;
      L(A.x + 1.6, yA, A.x + 1.6, yB, { w: 0.035 });
      for (const yy of [yA, yB]) { L(A.x + 1.6, yy, A.x + 0.2, yy, { w: 0.035 }); L(A.x + 0.2, yy, A.x + 0.7, yy - 0.35, { w: 0.035 }); L(A.x + 0.2, yy, A.x + 0.7, yy + 0.35, { w: 0.035 }); }
      T(A.x + 2.3, (yA + yB) / 2, '对折线', 'PLACE ON FOLD', { s: 0.5, rot: -90, bold: true });
    }
    // 文字
    const cut = g.onFold ? { zh: '对折裁 1', en: 'Cut 1 on fold' } : pieceCutLabel(pc);
    const ty = c.y - (pc.grain ? 0 : Math.min(3, nb.h * 0.15));
    T(c.x + (pc.grain ? 0 : 1.2), ty - 2.0, pc.zh, pc.en || pc.zh, { s: Math.min(1.3, Math.max(0.6, nb.w / 14)), bold: true, anchor: pc.grain ? 'middle' : 'start' });
    T(c.x + (pc.grain ? 0 : 1.2), ty - 0.9, `${cut.zh} · ${opts.sizeId}`, `${cut.en} · ${opts.sizeId}`, { s: 0.5, anchor: pc.grain ? 'middle' : 'start' });
    T(c.x + (pc.grain ? 0 : 1.2), ty, opts.mode === 'sa' ? `含缝份 ${fmtPattern(sa)}` : '净版（不含缝份）', opts.mode === 'sa' ? `Incl. SA ${fmtPattern(sa)}` : 'NET (no seam allowance)', { s: 0.45, anchor: pc.grain ? 'middle' : 'start', fill: '#555' });

    // 缝合编号 + 刀眼 + 缝边长度
    const net = pc.pts;
    for (const s of all) {
      for (const side of [s.a, s.b]) {
        if (side.piece !== pc.id || (side.inst || 'main') !== 'main') continue;
        const path = edgePath(pc, side.from, side.to);
        if (!path) continue;
        const skip = dartInterior(pc);
        const pts = path.filter((i, k) => k === 0 || k === path.length - 1 || !skip.has(i)).map(i => net[i]);
        if (pts.length < 2) continue;
        const m = pointAlong(pts, 0.5);
        if (g.onFold && m.x < -0.01) continue;
        let dx = m.dx, dy = m.dy; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
        // 内法线：朝向衣片中心
        let nx = -dy, ny = dx;
        if ((nb.cx - m.x) * nx + (nb.cy - m.y) * ny < 0) { nx = -nx; ny = -ny; }
        const n = num.get(s.id.replace('~m', '')) || num.get(s.id) || '?';
        const P = f({ x: m.x + nx * 1.6, y: m.y + ny * 1.6 });
        CIR(P.x, P.y, 0.62, { stroke: '#c4587a', w: 0.04, fill: '#ffffff' });
        T(P.x, P.y + 0.25, String(n), String(n), { s: 0.7, fill: '#c4587a', bold: true });
        // 刀眼：从净线向外到裁剪线
        const A = f(m), Bp = f({ x: m.x - nx * Math.max(sa, 0.5), y: m.y - ny * Math.max(sa, 0.5) });
        L(A.x, A.y, Bp.x, Bp.y, { w: 0.05, stroke: '#c4587a' });
        // 缝边长度
        const len = edgeLength(pc, side.from, side.to);
        const Q = f({ x: m.x + nx * 3.0, y: m.y + ny * 3.0 });
        let ang = Math.atan2(-(dy), dx) * 180 / Math.PI; if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
        T(Q.x, Q.y, fmtPattern(len, unit), fmtPattern(len, unit), { s: 0.42, rot: ang, fill: '#7d63b8' });
      }
    }
    // 外框尺寸
    const TL = f({ x: b.minX, y: b.maxY }), BR = f({ x: b.maxX, y: b.minY });
    const yD = BR.y + 1.6;
    L(TL.x, yD, BR.x, yD, { w: 0.02, stroke: '#888' });
    L(TL.x, yD - 0.4, TL.x, yD + 0.4, { w: 0.02, stroke: '#888' }); L(BR.x, yD - 0.4, BR.x, yD + 0.4, { w: 0.02, stroke: '#888' });
    T((TL.x + BR.x) / 2, yD + 1.0, `宽 ${fmtPattern(b.w, unit)}`, `W ${fmtPattern(b.w, unit)}`, { s: 0.48, fill: '#666' });
    const xD = TL.x - 1.6;
    L(xD, TL.y, xD, BR.y, { w: 0.02, stroke: '#888' });
    L(xD - 0.4, TL.y, xD + 0.4, TL.y, { w: 0.02, stroke: '#888' }); L(xD - 0.4, BR.y, xD + 0.4, BR.y, { w: 0.02, stroke: '#888' });
    T(xD - 0.6, (TL.y + BR.y) / 2, `长 ${fmtPattern(b.h, unit)}`, `L ${fmtPattern(b.h, unit)}`, { s: 0.48, rot: -90, fill: '#666' });
  }

  // ---- 标题、比例校验方块、缝合顺序表 ----
  W = Math.max(W, 120);
  T(0.5, 2.2, `裁梦工坊 Couture Atelier · ${opts.garmentName}`, `Couture Atelier · ${opts.garmentEn || opts.garmentName}`, { s: 1.3, anchor: 'start', bold: true });
  T(0.5, 4.0, `号型 ${opts.sizeId} · 单位 ${unit} · ${opts.mode === 'sa' ? '含缝份 ' + fmtPattern(sa) + '，折边 ' + fmtPattern(hem) : '净版'} · 面料 ${opts.fabricName} · ${new Date().toLocaleDateString()}`,
    `Size ${opts.sizeId} · Units ${unit} · ${opts.mode === 'sa' ? 'Seam allowance ' + fmtPattern(sa) + ', hem ' + fmtPattern(hem) : 'Net pattern'} · Fabric ${opts.fabricEn || opts.fabricName}`, { s: 0.6, anchor: 'start', fill: '#444' });
  // 比例方块 10cm + 4in
  const sx = W - 25;
  POLY([{ x: sx, y: 1 }, { x: sx + 10, y: 1 }, { x: sx + 10, y: 11 }, { x: sx, y: 11 }], { w: 0.04 });
  T(sx + 5, 6.3, '10 × 10 cm', '10 × 10 cm', { s: 0.55 });
  const s4 = 4 * CM_PER_IN;
  POLY([{ x: sx + 11.5, y: 1 }, { x: sx + 11.5 + s4, y: 1 }, { x: sx + 11.5 + s4, y: 1 + s4 }, { x: sx + 11.5, y: 1 + s4 }], { w: 0.04, dash: [0.3, 0.2] });
  T(sx + 11.5 + s4 / 2, 6.3, '4 × 4 in', '4 × 4 in', { s: 0.55 });
  T(sx - 1, 13.5, '打印后请先测量此方块确认 100% 比例', 'Measure these squares to verify 100% scale', { s: 0.45, anchor: 'end', fill: '#666' });
  // 缝合顺序
  const ly = H + 2;
  T(0.5, ly + 1, '缝合顺序', 'Sewing order', { s: 0.9, anchor: 'start', bold: true });
  const pname = id => pieces.find(p => p.id === id);
  steps.forEach((st, i) => {
    const nm = SEAM_NAMES[st.kind] || SEAM_NAMES.custom;
    const detail = st.seams.slice(0, 3).map(s => `${pname(s.a.piece)?.zh || ''}↔${pname(s.b.piece)?.zh || ''}`).join('，');
    const detailEn = st.seams.slice(0, 3).map(s => `${pname(s.a.piece)?.en || ''}–${pname(s.b.piece)?.en || ''}`).join(', ');
    const yy = ly + 2.4 + i * 1.15;
    CIR(1.2, yy - 0.25, 0.48, { stroke: '#c4587a', w: 0.035 });
    T(1.2, yy, String(st.n), String(st.n), { s: 0.55, fill: '#c4587a', bold: true });
    T(2.3, yy, `${nm[0]}${detail ? '：' + detail : ''}`, `${nm[1]}${detailEn ? ': ' + detailEn : ''}`, { s: 0.55, anchor: 'start' });
  });
  T(0.5, ly + 3.2 + steps.length * 1.15, '图例：实线 = 裁剪线；虚线 = 净缝线；双箭头 = 布纹方向；粉色圆圈数字 = 缝合顺序（同号两边对缝）；粉色短线 = 对位刀眼；小圆 = 省尖钻眼。',
    'Legend: solid = cut line; dashed = stitch line; double arrow = grainline; pink numbers = sewing order (match same numbers); pink ticks = notches; small circle = dart point.', { s: 0.45, anchor: 'start', fill: '#555' });
  H = ly + 5 + steps.length * 1.15;
  return { items, W: W + 1, H };
}
