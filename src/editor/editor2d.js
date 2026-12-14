// 2D 打版编辑器（SVG）：选择/移动衣片、编辑点（柔和拖动 + 对称编辑）、画衣片、加省、建立缝合线、放配件、测量
import { state, pieceById } from '../core/store.js';
import { closestEdge, closestOnSeg, bbox, dist, uid, pointInPoly } from '../core/geom.js';
import { edgePath, mirrorPartner, makePiece } from '../patterns/piece.js';
import { cutGeometry, seamNumbering, SEAM_COLORS } from '../export/layout.js';
import { fmt } from '../core/units.js';
import { getTrim } from '../render/trims.js';

const NS = 'http://www.w3.org/2000/svg';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** 过 A、P、C 的二次贝塞尔（P 在 t=0.5），返回内部采样点（不含 A、P、C） */
function arcPoints(A, P, C) {
  const Q = { x: 2 * P.x - (A.x + C.x) / 2, y: 2 * P.y - (A.y + C.y) / 2 };
  const L = dist(A, P) + dist(P, C);
  const n = Math.max(6, Math.min(24, Math.round(L / 1.6))) & ~1;
  const out = [];
  for (let k = 1; k < n; k++) {
    const t = k / n; if (Math.abs(t - 0.5) < 1e-6) continue;
    const u = 1 - t;
    out.push({ t, x: u * u * A.x + 2 * u * t * Q.x + t * t * C.x, y: u * u * A.y + 2 * u * t * Q.y + t * t * C.y });
  }
  return out;
}

export class Editor2D {
  constructor(el, api) {
    this.el = el; this.api = api;
    this.svg = document.createElementNS(NS, 'svg');
    el.appendChild(this.svg);
    this.view = { s: 3, tx: 40, ty: 500 };
    this.drawPts = [];
    this.seamPick = [];
    this.measure = [];
    this.drag = null;
    this.pointers = new Map();
    this.softR = 4;
    this.bind();
    new ResizeObserver(() => { if (!this.userView) this.fit(); else this.render(); }).observe(el);
  }

  // ---------- 坐标 ----------
  S(pc, p) { const l = pc ? pc.layout : { x: 0, y: 0 }; return [this.view.tx + (p.x + l.x) * this.view.s, this.view.ty - (p.y + l.y) * this.view.s]; }
  W(X, Y) { return { x: (X - this.view.tx) / this.view.s, y: (this.view.ty - Y) / this.view.s }; }
  local(pc, w) { return { x: w.x - pc.layout.x, y: w.y - pc.layout.y }; }
  evXY(e) { const r = this.svg.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }

  fit() {
    this.userView = false;
    const pcs = state.pieces;
    if (!pcs.length) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const pc of pcs) for (const p of pc.pts) { const x = p.x + pc.layout.x, y = p.y + pc.layout.y; minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    const w = this.el.clientWidth || 600, h = this.el.clientHeight || 500;
    const s = Math.min((w - 60) / (maxX - minX || 1), (h - 70) / (maxY - minY || 1));
    this.view.s = Math.max(0.5, Math.min(30, s));
    this.view.tx = (w - (maxX - minX) * this.view.s) / 2 - minX * this.view.s;
    this.view.ty = (h + (maxY - minY) * this.view.s) / 2 + minY * this.view.s - 10;
    this.render();
  }

  // ---------- 绘制 ----------
  render() {
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => { this._raf = 0; this._render(); });
  }
  _render() {
    const s = this.view.s, out = [];
    const sel = state.sel;
    const { num } = seamNumbering(state.pieces, state.seams);
    const pts2 = (pc, arr) => arr.map(p => this.S(pc, p).map(v => v.toFixed(1)).join(',')).join(' ');
    const editing = ['point', 'seam', 'dart', 'measure'].includes(state.tool);
    // 衣片
    for (const pc of state.pieces) {
      const isSel = sel.piece === pc.id;
      if (state.showSA) {
        try {
          const g = cutGeometry(pc, state.exp.sa, state.exp.hem);
          out.push(`<polygon points="${pts2(pc, g.cut)}" fill="none" stroke="#c9a07a" stroke-width="1" stroke-dasharray="5 4" pointer-events="none"/>`);
        } catch (e) { /* 自交时忽略缝份 */ }
      }
      out.push(`<polygon data-piece="${pc.id}" points="${pts2(pc, pc.pts)}" fill="${isSel ? 'rgba(246,215,225,.75)' : 'rgba(236,216,187,.62)'}" stroke="${isSel ? '#c4587a' : '#6e4a3a'}" stroke-width="${isSel ? 2.2 : 1.5}" stroke-linejoin="round" style="cursor:${state.tool === 'select' ? 'move' : 'crosshair'}"/>`);
      // 省道中线
      for (const d of pc.darts || []) {
        const a = pc.pts.find(p => p.id === d.a), b = pc.pts.find(p => p.id === d.b), c = pc.pts.find(p => p.id === d.apex);
        if (!a || !b || !c) continue;
        const [x1, y1] = this.S(pc, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }), [x2, y2] = this.S(pc, c);
        out.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#6e4a3a" stroke-width="1" stroke-dasharray="3 3" pointer-events="none"/><circle cx="${x2}" cy="${y2}" r="2.5" fill="none" stroke="#6e4a3a" pointer-events="none"/>`);
      }
      // 布纹线与名称
      const b = bbox(pc.pts);
      const ga = (pc.grain || 0) * Math.PI / 180, gl = Math.max(6, b.h * 0.42);
      const c = { x: b.cx, y: b.cy };
      const [ax, ay] = this.S(pc, { x: c.x - Math.sin(ga) * gl / 2, y: c.y - Math.cos(ga) * gl / 2 }), [bx, by] = this.S(pc, { x: c.x + Math.sin(ga) * gl / 2, y: c.y + Math.cos(ga) * gl / 2 });
      out.push(`<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="#8a6d5a" stroke-width="1.2" marker-start="url(#arr)" marker-end="url(#arr)" pointer-events="none"/>`);
      const [lx, ly] = this.S(pc, c);
      const fs = Math.max(10, Math.min(16, s * 3.2));
      out.push(`<text x="${lx + 6}" y="${ly - 4}" font-size="${fs}" fill="#4a3040" font-weight="600" pointer-events="none">${esc(pc.zh)}${pc.pair ? ' ×2' : ''}</text>`);
      if (pc.fabric) out.push(`<text x="${lx + 6}" y="${ly + fs - 2}" font-size="${fs * 0.72}" fill="#8a6d7a" pointer-events="none">独立面料</text>`);
      // 配件标记
      for (const t of state.trims) {
        if (t.piece !== pc.id) continue;
        const mx = t.inst === 'mirror' ? -t.x : t.x;
        const [tx2, ty2] = this.S(pc, { x: mx, y: t.y });
        const on = sel.trim === t;
        const r = Math.max(4, Math.min(14, (getTrim(t.type)?.size || 2) * (t.scale || 1) * s * 0.35));
        out.push(`<g data-trim="${state.trims.indexOf(t)}" style="cursor:pointer"><circle cx="${tx2}" cy="${ty2}" r="${r}" fill="${t.inst === 'mirror' ? 'none' : 'rgba(154,124,200,.25)'}" stroke="${on ? '#c4587a' : '#9a7cc8'}" stroke-width="${on ? 2.5 : 1.5}" ${t.inst === 'mirror' ? 'stroke-dasharray="3 2"' : ''}/><text x="${tx2}" y="${ty2 + 3.5}" font-size="10" text-anchor="middle" fill="#6b4f99" pointer-events="none">${esc((getTrim(t.type)?.zh || '').slice(0, 1))}</text></g>`);
      }
    }
    // 缝合线
    state.seams.forEach((sm, i) => {
      const col = SEAM_COLORS[i % SEAM_COLORS.length];
      const n = num.get(sm.id);
      for (const side of [sm.a, sm.b]) {
        const pc = pieceById(side.piece); if (!pc) continue;
        const path = edgePath(pc, side.from, side.to); if (!path) continue;
        const mir = (side.inst || 'main') === 'mirror';
        if (mir) continue; // 另一侧（镜像实例）的缝边与主片相同，不重复绘制
        const P = path.map(k => mir ? { x: -pc.pts[k].x, y: pc.pts[k].y } : pc.pts[k]);
        out.push(`<polyline points="${pts2(pc, P)}" fill="none" stroke="${col}" stroke-width="${sel.seam === sm.id ? 6 : 4}" stroke-opacity="${mir ? 0.35 : 0.7}" stroke-linecap="round" ${mir ? 'stroke-dasharray="6 5"' : ''} data-seam="${sm.id}" style="cursor:pointer"/>`);
        if (!mir) {
          const m = P[Math.floor(P.length / 2)];
          const [mx, my] = this.S(pc, m);
          out.push(`<circle cx="${mx}" cy="${my}" r="8" fill="#fff" stroke="${col}" stroke-width="1.5" pointer-events="none"/><text x="${mx}" y="${my + 3.5}" font-size="10" font-weight="700" text-anchor="middle" fill="${col}" pointer-events="none">${n}</text>`);
        }
      }
    });
    // 编辑手柄
    const showHandles = pc => (editing && (sel.piece === pc.id || state.tool === 'seam' || state.tool === 'measure')) || (state.tool === 'select' && sel.piece === pc.id);
    for (const pc of state.pieces) {
      if (!showHandles(pc)) continue;
      for (const p of pc.pts) {
        const [x, y] = this.S(pc, p);
        const on = sel.point === p.id, picked = this.seamPick.some(q => q.id === p.id);
        if (p.arc) continue; // 弧线中间点由中心点控制，不单独显示
        const r = p.name ? 5 : p.arcC ? 5.5 : 3.6;
        const fill = picked ? '#9a7cc8' : on ? '#c4587a' : p.arcC ? '#b9a3e3' : p.name ? '#fff' : '#f3e2d2';
        out.push(`<circle data-pt="${p.id}" data-pc="${pc.id}" cx="${x}" cy="${y}" r="${on || picked ? r + 2 : r}" fill="${fill}" stroke="${on ? '#c4587a' : p.arcC ? '#7d63b8' : '#6e4a3a'}" stroke-width="1.3" style="cursor:pointer"><title>${esc(p.name || (p.arcC ? '弧线控制点（双击还原）' : '曲线点'))}  (${fmt(p.x)}, ${fmt(p.y)}) · 双击转弧线</title></circle>`);
      }
    }
    // 整片缩放框（选择工具 + 选中衣片）
    if (state.tool === 'select' && sel.piece) {
      const pc = pieceById(sel.piece);
      if (pc) {
        const b = bbox(pc.pts);
        const [x0, y0] = this.S(pc, { x: b.minX, y: b.maxY }), [x1, y1] = this.S(pc, { x: b.maxX, y: b.minY });
        out.push(`<rect x="${x0 - 6}" y="${y0 - 6}" width="${x1 - x0 + 12}" height="${y1 - y0 + 12}" fill="none" stroke="#9a7cc8" stroke-width="1.2" stroke-dasharray="5 4" pointer-events="none"/>`);
        const hs = { nw: [x0 - 6, y0 - 6], n: [(x0 + x1) / 2, y0 - 6], ne: [x1 + 6, y0 - 6], e: [x1 + 6, (y0 + y1) / 2], se: [x1 + 6, y1 + 6], s: [(x0 + x1) / 2, y1 + 6], sw: [x0 - 6, y1 + 6], w: [x0 - 6, (y0 + y1) / 2] };
        const cur = { nw: 'nwse', se: 'nwse', ne: 'nesw', sw: 'nesw', n: 'ns', s: 'ns', e: 'ew', w: 'ew' };
        for (const [k, [x, y]] of Object.entries(hs)) out.push(`<rect data-sc="${k}" x="${x - 6}" y="${y - 6}" width="12" height="12" rx="3" fill="#fff" stroke="#7d63b8" stroke-width="1.6" style="cursor:${cur[k]}-resize"><title>拖动缩放整片（Shift 等比）</title></rect>`);
        out.push(`<text x="${x1 + 12}" y="${y0 - 10}" font-size="12" fill="#7d63b8" paint-order="stroke" stroke="#fff" stroke-width="3" pointer-events="none">${fmt(b.w)} × ${fmt(b.h)}</text>`);
      }
    }
    // 缝合选择预览
    if (this.seamPick.length >= 2) {
      const [a, b] = this.seamPick; const pc = pieceById(a.pc);
      const path = pc && edgePath(pc, a.id, b.id);
      if (path) out.push(`<polyline points="${pts2(pc, path.map(k => pc.pts[k]))}" fill="none" stroke="#9a7cc8" stroke-width="6" stroke-opacity=".6" pointer-events="none"/>`);
    }
    // 画衣片预览
    if (this.drawPts.length) {
      const P = this.drawPts.map(p => this.S(null, p).join(',')).join(' ');
      out.push(`<polyline points="${P}${this.hover ? ' ' + this.S(null, this.hover).join(',') : ''}" fill="rgba(196,88,122,.08)" stroke="#c4587a" stroke-width="2" stroke-dasharray="6 4"/>`);
      this.drawPts.forEach((p, i) => { const [x, y] = this.S(null, p); out.push(`<circle cx="${x}" cy="${y}" r="${i === 0 ? 7 : 4}" fill="${i === 0 ? '#f6d7e1' : '#c4587a'}" stroke="#c4587a"/>`); });
    }
    // 测量
    if (this.measure.length) {
      const [p1, p2] = [this.measure[0], this.measure[1] || this.hover];
      if (p1 && p2) {
        const [x1, y1] = this.S(null, p1), [x2, y2] = this.S(null, p2);
        out.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#3f8f83" stroke-width="2"/><text x="${(x1 + x2) / 2 + 8}" y="${(y1 + y2) / 2 - 8}" font-size="13" font-weight="700" fill="#3f8f83" paint-order="stroke" stroke="#fff" stroke-width="3">${fmt(dist(p1, p2))}</text>`);
      }
    }
    // 比例尺
    const tick = [1, 2, 5, 10, 20, 50].find(v => v * s > 60) || 50;
    const h = this.el.clientHeight || 400, w = this.el.clientWidth || 400;
    out.push(`<g transform="translate(${w - tick * s - 16},${h - 34})" pointer-events="none"><line x1="0" y1="0" x2="${tick * s}" y2="0" stroke="#6e4a3a" stroke-width="2"/><line x1="0" y1="-4" x2="0" y2="4" stroke="#6e4a3a"/><line x1="${tick * s}" y1="-4" x2="${tick * s}" y2="4" stroke="#6e4a3a"/><text x="${tick * s / 2}" y="-6" text-anchor="middle" font-size="11" fill="#6e4a3a">${fmt(tick, 0)}</text></g>`);
    this.svg.innerHTML = `<defs><marker id="arr" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10" fill="none" stroke="#8a6d5a" stroke-width="1.6"/></marker></defs><rect class="bg" width="100%" height="100%" fill="transparent"/>` + out.join('');
  }

  // ---------- 交互 ----------
  bind() {
    const svg = this.svg;
    svg.addEventListener('wheel', e => {
      this.userView = true;
      e.preventDefault();
      const [X, Y] = this.evXY(e);
      this.zoomAt(X, Y, Math.exp(-e.deltaY * 0.0015));
    }, { passive: false });
    svg.addEventListener('pointerdown', e => this.down(e));
    svg.addEventListener('pointermove', e => this.move(e));
    svg.addEventListener('pointerup', e => this.up(e));
    svg.addEventListener('pointercancel', e => this.up(e));
    svg.addEventListener('contextmenu', e => e.preventDefault());
  }
  zoomAt(X, Y, k) {
    const s0 = this.view.s, s1 = Math.max(0.4, Math.min(40, s0 * k));
    this.view.tx = X - (X - this.view.tx) * s1 / s0;
    this.view.ty = Y - (Y - this.view.ty) * s1 / s0;
    this.view.s = s1; this.render();
  }
  hitPiece(w) {
    for (let i = state.pieces.length - 1; i >= 0; i--) { const pc = state.pieces[i]; const l = this.local(pc, w); if (pointInPoly(l.x, l.y, pc.pts)) return pc; }
    return null;
  }
  nearestPoint(X, Y, tolPx = 10) {
    let best = null, bd = tolPx;
    for (const pc of state.pieces) for (const p of pc.pts) { const [x, y] = this.S(pc, p); const d = Math.hypot(x - X, y - Y); if (d < bd) { bd = d; best = { pc, p }; } }
    return best;
  }
  nearestEdge(w, tolCm) {
    let best = null;
    for (const pc of state.pieces) { const l = this.local(pc, w); const c = closestEdge(l.x, l.y, pc.pts); if (c.d < tolCm && (!best || c.d < best.c.d)) best = { pc, c }; }
    return best;
  }

  down(e) {
    this.svg.setPointerCapture(e.pointerId);
    const [X, Y] = this.evXY(e);
    this.pointers.set(e.pointerId, [X, Y]);
    if (this.pointers.size === 2) { const [a, b] = [...this.pointers.values()]; this.pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; this.drag = null; return; }
    const w = this.W(X, Y);
    const tg = e.target;
    const tool = state.tool;
    const panStart = () => { this.userView = true; this.drag = { kind: 'pan', X, Y, tx: this.view.tx, ty: this.view.ty }; };
    if (e.button === 1 || e.button === 2 || this.space) return panStart();
    // 自己判断双击：点完一次后衣片会重绘，浏览器原生 dblclick 常常丢失
    const now = performance.now(), L = this.lastDown;
    this.lastDown = { t: now, X, Y };
    if (L && now - L.t < 380 && Math.hypot(X - L.X, Y - L.Y) < 9 && (tool === 'point' || tool === 'select')) { this.lastDown = null; this.drag = null; this.dbl(e, X, Y); return; }
    if (tool === 'select' && tg.dataset && tg.dataset.sc) {
      const pc = pieceById(state.sel.piece);
      if (pc) { const b = bbox(pc.pts); this.drag = { kind: 'scale', pc, h: tg.dataset.sc, b, w0: w, orig: pc.pts.map(q => ({ x: q.x, y: q.y })), trims: state.trims.filter(t => t.piece === pc.id).map(t => [t, t.x, t.y]) }; return; }
    }

    if (tool === 'select') {
      const pc = this.hitPiece(w);
      const sm = tg.dataset && tg.dataset.seam;
      if (sm) { state.sel.seam = sm; this.api.select(); this.render(); return; }
      if (pc) { state.sel.piece = pc.id; state.sel.point = null; this.drag = { kind: 'layout', pc, X, Y, lx: pc.layout.x, ly: pc.layout.y }; this.api.select(); this.render(); }
      else { state.sel.piece = null; state.sel.seam = null; this.api.select(); panStart(); this.render(); }
      return;
    }
    if (tool === 'point') {
      const pid = tg.dataset && tg.dataset.pt;
      if (pid) {
        const pc = pieceById(tg.dataset.pc), p = pc.pts.find(q => q.id === pid);
        state.sel.piece = pc.id; state.sel.point = pid;
        this.drag = { kind: 'point', pc, p, start: { x: p.x, y: p.y }, w0: w, orig: pc.pts.map(q => ({ x: q.x, y: q.y })) };
        this.api.select(); this.render(); return;
      }
      const pc = this.hitPiece(w);
      if (pc) { state.sel.piece = pc.id; state.sel.point = null; this.api.select(); this.render(); } else panStart();
      return;
    }
    if (tool === 'draw') {
      const p = { x: Math.round(w.x * 2) / 2, y: Math.round(w.y * 2) / 2 };
      if (this.drawPts.length >= 3) {
        const [fx, fy] = this.S(null, this.drawPts[0]);
        if (Math.hypot(fx - X, fy - Y) < 12) return this.finishDraw();
      }
      this.drawPts.push(p); this.render(); return;
    }
    if (tool === 'dart') {
      const hit = this.nearestEdge(w, 12 / this.view.s);
      if (hit) this.insertDart(hit.pc, hit.c); else panStart();
      return;
    }
    if (tool === 'seam') {
      const pid = tg.dataset && tg.dataset.pt;
      if (!pid) { panStart(); return; }
      const pcId = tg.dataset.pc;
      if (this.seamPick.length === 1 && this.seamPick[0].pc !== pcId) { this.api.toast('第一条缝边的两个端点需在同一衣片上'); return; }
      if (this.seamPick.length === 3 && this.seamPick[2].pc !== pcId) { this.api.toast('第二条缝边的两个端点需在同一衣片上'); return; }
      this.seamPick.push({ pc: pcId, id: pid });
      const tips = ['点击第一条缝边的终点', '点击第二条缝边的起点（另一片或同片）', '点击第二条缝边的终点'];
      if (this.seamPick.length < 4) this.api.hint(tips[this.seamPick.length - 1]);
      else { this.api.createSeam(this.seamPick); this.seamPick = []; this.api.hint('缝合线已建立，可继续点选下一条'); }
      this.render(); return;
    }
    if (tool === 'trim') {
      const ti = tg.closest && tg.closest('[data-trim]');
      if (ti) {
        const t = state.trims[+ti.dataset.trim];
        state.sel.trim = t; this.drag = { kind: 'trim', t, pc: pieceById(t.piece) }; this.api.select(); this.render(); return;
      }
      const pc = this.hitPiece(w);
      if (pc) { const l = this.local(pc, w); this.api.addTrim(pc, l); this.render(); } else panStart();
      return;
    }
    if (tool === 'measure') {
      const np = this.nearestPoint(X, Y);
      const p = np ? { x: np.p.x + np.pc.layout.x, y: np.p.y + np.pc.layout.y } : w;
      if (this.measure.length >= 2) this.measure = [];
      this.measure.push(p);
      if (this.measure.length === 2) this.api.hint(`距离：${fmt(dist(this.measure[0], this.measure[1]))}（再次点击开始新的测量）`);
      this.render(); return;
    }
  }

  move(e) {
    const [X, Y] = this.evXY(e);
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, [X, Y]);
    if (this.pinch && this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      this.view.tx += c[0] - this.pinch.c[0]; this.view.ty += c[1] - this.pinch.c[1];
      this.zoomAt(c[0], c[1], d / this.pinch.d);
      this.pinch = { d, c }; return;
    }
    const w = this.W(X, Y);
    const D = this.drag;
    if (!D) {
      if (state.tool === 'draw' && this.drawPts.length) { this.hover = { x: Math.round(w.x * 2) / 2, y: Math.round(w.y * 2) / 2 }; this.render(); }
      if (state.tool === 'measure' && this.measure.length === 1) { this.hover = w; this.render(); }
      return;
    }
    if (D.kind === 'pan') { this.view.tx = D.tx + X - D.X; this.view.ty = D.ty + Y - D.Y; this.render(); }
    else if (D.kind === 'scale') { this.applyScale(D, w, e.shiftKey); D.moved = true; this.render(); this.api.geometry(D.pc.id); }
    else if (D.kind === 'layout') { D.pc.layout.x = D.lx + (X - D.X) / this.view.s; D.pc.layout.y = D.ly - (Y - D.Y) / this.view.s; D.moved = true; this.render(); }
    else if (D.kind === 'point') {
      let dx = w.x - D.w0.x, dy = w.y - D.w0.y;
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      this.applyPointDrag(D, dx, dy);
      D.moved = true;
      this.render(); this.api.geometry(D.pc.id);
    } else if (D.kind === 'trim') {
      const l = this.local(D.pc, w);
      D.t.x = D.t.inst === 'mirror' ? -l.x : l.x; D.t.y = l.y; D.moved = true; this.render();
    }
  }

  applyPointDrag(D, dx, dy) {
    const pc = D.pc, pts = pc.pts, n = pts.length;
    const i0 = pts.findIndex(q => q.id === D.p.id);
    const moves = new Map([[i0, 1]]);
    const onArc = pts[i0].arcC || pts[i0].arc;
    // 柔和拖动：沿轮廓向两侧衰减，遇到命名的结构点停止（弧线点按弧线整体重排，不用柔和拖动）
    if (this.softR > 0 && !onArc) {
      for (const dir of [1, -1]) {
        let acc = 0, i = i0;
        for (let k = 0; k < n; k++) {
          const j = (i + dir + n) % n;
          acc += dist(D.orig[i], D.orig[j]);
          if (acc >= this.softR || pts[j].name || j === i0 || pts[j].arc || pts[j].arcC) break;
          moves.set(j, 0.5 * (1 + Math.cos(Math.PI * acc / this.softR)));
          i = j;
        }
      }
    }
    const sym = state.symEdit && pc.symmetric;
    for (const [i, wgt] of moves) {
      const o = D.orig[i];
      const onCL = sym && Math.abs(o.x) < 0.05;
      pts[i].x = onCL ? 0 : o.x + dx * wgt; pts[i].y = o.y + dy * wgt;
      if (sym && !onCL) {
        const pid = mirrorPartner({ pts: D.orig.map((q, k) => ({ ...q, id: pts[k].id, name: pts[k].name })) }, pts[i].id);
        if (pid && pid !== pts[i].id) { const j = pts.findIndex(q => q.id === pid); if (!moves.has(j)) { pts[j].x = -pts[i].x; pts[j].y = pts[i].y; } }
      }
    }
    this.refreshArcs(pc);
  }

  /** 拖缩放框：对称衣片横向以中线为基准，其余以对边为基准 */
  applyScale(D, w, uniform) {
    const { pc, h, b } = D, l = this.local(pc, w), l0 = this.local(pc, D.w0);
    let sx = 1, sy = 1, ax = 0, ay = 0;
    if (/[ew]/.test(h)) {
      ax = pc.symmetric ? 0 : (h.includes('e') ? b.minX : b.maxX);
      const d0 = l0.x - ax; sx = Math.abs(d0) > 0.5 ? Math.max(0.3, Math.min(3, (l.x - ax) / d0)) : 1;
    }
    if (/[ns]/.test(h)) {
      ay = h.includes('n') ? b.minY : b.maxY;
      const d0 = l0.y - ay; sy = Math.abs(d0) > 0.5 ? Math.max(0.3, Math.min(3, (l.y - ay) / d0)) : 1;
    }
    if (uniform && h.length === 2) { const k = (sx + sy) / 2; sx = sy = k; }
    pc.pts.forEach((q, i) => { const o = D.orig[i]; q.x = ax + (o.x - ax) * sx; q.y = ay + (o.y - ay) * sy; });
    for (const [t, x, y] of D.trims) { const dx = t.inst === 'mirror' ? -x : x, nx = ax + (dx - ax) * sx; t.x = t.inst === 'mirror' ? -nx : nx; t.y = ay + (y - ay) * sy; }
    this.api.hint(`整片缩放：横向 ${Math.round(sx * 100)}% · 纵向 ${Math.round(sy * 100)}%（${fmt(b.w * sx)} × ${fmt(b.h * sy)}）· 松开后看 3D 窗口的「版型检查」`);
  }

  up(e) {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    const D = this.drag; this.drag = null;
    if (!D || !D.moved) return;
    if (D.kind === 'point') this.api.commit('修改纸样点');
    if (D.kind === 'layout') this.api.commit('移动衣片');
    if (D.kind === 'scale') { this.api.trimsChanged(); this.api.commit('缩放衣片'); }
    if (D.kind === 'trim') { this.api.trimsChanged(); this.api.commit('移动配件'); }
  }

  dbl(e, X0, Y0) {
    if (state.tool !== 'point' && state.tool !== 'select') return;
    const [X, Y] = X0 !== undefined ? [X0, Y0] : this.evXY(e), w = this.W(X, Y);
    // 按坐标找最近的点（弧线上的中间点归到它的控制点）
    let np = this.nearestPoint(X, Y, 12);
    if (np && np.p.arc) { const c = np.pc.pts.find(q => q.arcC === np.p.arc); if (c) np = { pc: np.pc, p: c }; }
    if (np) { this.toggleArc(np.pc, np.p.id); return; }
    if (state.tool !== 'point') return;
    const hit = this.nearestEdge(w, 10 / this.view.s);
    if (!hit) return;
    const { pc, c } = hit;
    pc.pts.splice(c.i + 1, 0, { id: uid('p'), x: c.x, y: c.y });
    if (pc.symmetric && state.symEdit && Math.abs(c.x) > 0.05) {
      const m = closestEdge(-c.x, c.y, pc.pts);
      if (m.d < 0.05) pc.pts.splice(m.i + 1, 0, { id: uid('p'), x: -c.x, y: c.y });
    }
    state.sel.piece = pc.id;
    this.api.geometry(pc.id); this.api.commit('加点'); this.render();
  }

  /** 双击点：把相邻两条边变成穿过该点的平滑弧线；再次双击还原为直角 */
  toggleArc(pc, pid, mirrored = false) {
    if (!pc) return;
    const i = pc.pts.findIndex(q => q.id === pid); if (i < 0) return;
    const p = pc.pts[i];
    if ((pc.darts || []).some(d => d.apex === pid || d.a === pid || d.b === pid)) { this.api.toast('省道上的点不能转弧线'); return; }
    const partner = !mirrored && pc.symmetric && state.symEdit ? mirrorPartner(pc, pid) : null;
    if (p.arcC || p.arc) {
      const gid = p.arcC || p.arc;
      const center = pc.pts.find(q => q.arcC === gid);
      pc.pts = pc.pts.filter(q => q.arc !== gid);
      if (center) {
        const o = center.arcOrig;
        if (o) { const k = pc.pts.indexOf(center); pc.pts.splice(k + 1, 0, ...o.R); pc.pts.splice(k, 0, ...o.L); }
        delete center.arcC; delete center.arcOrig;
      }
      if (!mirrored) { this.api.toast('已还原为直角点'); }
    } else {
      // 弧线跨度：向两侧走到结构点（有名字的点、省道、其他弧线）或约 9 cm 为止，
      // 这样密集的曲线采样点也能变成明显的弧线
      const n = pc.pts.length;
      const dartIds = new Set((pc.darts || []).flatMap(d => [d.a, d.b, d.apex]));
      const anchor = q => q.name || q.arc || q.arcC || dartIds.has(q.id);
      const walk = dir => { let j = i, acc = 0; for (let k = 0; k < n / 3; k++) { const nj = (j + dir + n) % n; acc += dist(pc.pts[j], pc.pts[nj]); j = nj; if (anchor(pc.pts[j]) || acc >= 9) break; } return j; };
      const ia = walk(-1), ic = walk(1);
      const A = pc.pts[ia], C = pc.pts[ic];
      if (A.arc || C.arc || A.arcC || C.arcC) { this.api.toast('相邻点已在弧线上：先还原相邻弧线'); return; }
      if (dist(A, p) < 0.8 || dist(C, p) < 0.8) { this.api.toast('这个点和相邻结构点太近，先拖开一些再转弧线'); return; }
      const gid = uid('arc');
      // 记下被替换的中间点，还原时放回
      const between = (a, b) => { const out = []; for (let j = (a + 1) % n; j !== b; j = (j + 1) % n) out.push(pc.pts[j]); return out; };
      p.arcOrig = { L: between(ia, i).map(q => ({ ...q })), R: between(i, ic).map(q => ({ ...q })) };
      const drop = new Set([...p.arcOrig.L, ...p.arcOrig.R].map(q => q.id));
      pc.pts = pc.pts.filter(q => !drop.has(q.id));
      const i2 = pc.pts.findIndex(q => q.id === pid);
      p.arcC = gid; p.arcA = A.id; p.arcB = C.id;
      const pts = arcPoints(A, p, C);
      const left = pts.filter(q => q.t < 0.5).map(q => ({ id: uid('p'), x: q.x, y: q.y, arc: gid, t: q.t }));
      const right = pts.filter(q => q.t > 0.5).map(q => ({ id: uid('p'), x: q.x, y: q.y, arc: gid, t: q.t }));
      pc.pts.splice(i2 + 1, 0, ...right);
      pc.pts.splice(i2, 0, ...left);
      if (!mirrored) this.api.toast('已转为弧线：拖动这个点可调整弧度，再双击还原');
    }
    if (partner && partner !== pid) this.toggleArc(pc, partner, true);
    if (!mirrored) { state.sel.piece = pc.id; state.sel.point = pid; this.api.geometry(pc.id); this.api.commit('弧线'); this.render(); }
  }

  /** 拖动弧线中心点时，按二次贝塞尔重排整条弧线 */
  refreshArcs(pc) {
    for (const c of pc.pts) {
      if (!c.arcC) continue;
      const A = pc.pts.find(q => q.id === c.arcA), B = pc.pts.find(q => q.id === c.arcB);
      if (!A || !B) continue;
      const Q = { x: 2 * c.x - (A.x + B.x) / 2, y: 2 * c.y - (A.y + B.y) / 2 };
      for (const q of pc.pts) if (q.arc === c.arcC) {
        const t = q.t, u = 1 - t;
        q.x = u * u * A.x + 2 * u * t * Q.x + t * t * B.x; q.y = u * u * A.y + 2 * u * t * Q.y + t * t * B.y;
      }
    }
  }

  insertDart(pc, c, width = 2, depth = 8) {
    const a = pc.pts[c.i], b = pc.pts[(c.i + 1) % pc.pts.length];
    const L = dist(a, b);
    let tx = (b.x - a.x) / L, ty = (b.y - a.y) / L;
    // 内法线
    let nx = -ty, ny = tx;
    const probe = { x: c.x + nx * 0.5, y: c.y + ny * 0.5 };
    if (!pointInPoly(probe.x, probe.y, pc.pts)) { nx = -nx; ny = -ny; }
    const half = Math.min(width / 2, L * 0.45);
    const t0 = Math.max(half, Math.min(L - half, c.t * L));
    const P = { x: a.x + tx * t0, y: a.y + ty * t0 };
    const pa = { id: uid('p'), x: P.x - tx * half, y: P.y - ty * half, name: 'dartL' };
    const ap = { id: uid('p'), x: P.x + nx * depth, y: P.y + ny * depth, name: 'dartApex' };
    const pb = { id: uid('p'), x: P.x + tx * half, y: P.y + ty * half, name: 'dartR' };
    pc.pts.splice(c.i + 1, 0, pa, ap, pb);
    pc.darts = pc.darts || [];
    pc.darts.push({ a: pa.id, apex: ap.id, b: pb.id });
    state.sel.piece = pc.id; state.sel.point = ap.id;
    this.api.geometry(pc.id); this.api.commit('加省'); this.render();
    this.api.toast('已加省道：切到「编辑点」拖动省尖可调省长');
  }

  finishDraw() {
    const pts = this.drawPts; this.drawPts = []; this.hover = null;
    if (pts.length < 3) { this.render(); return; }
    const b = bbox(pts);
    const pc = makePiece({ id: uid('pc'), zh: '新衣片', en: 'New piece', pts: pts.map(p => ({ x: p.x - b.cx, y: p.y })), zone: { type: 'body', angle: 0 } });
    pc.layout = { x: b.cx, y: 0 };
    this.api.addPiece(pc);
    this.render();
  }

  key(e) {
    if (e.key === 'Escape') { this.drawPts = []; this.seamPick = []; this.measure = []; this.hover = null; this.render(); this.api.hint(''); return true; }
    if (e.key === 'Enter' && this.drawPts.length >= 3) { this.finishDraw(); return true; }
    if (e.key === ' ') { this.space = e.type === 'keydown'; return false; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && e.type === 'keydown') {
      if (state.tool === 'draw' && this.drawPts.length) { this.drawPts.pop(); this.render(); return true; }
      if (state.sel.trim && state.tool === 'trim') { this.api.deleteTrim(state.sel.trim); return true; }
      if (state.sel.point && state.tool === 'point') { this.api.deletePoint(state.sel.piece, state.sel.point); return true; }
    }
    return false;
  }
}
