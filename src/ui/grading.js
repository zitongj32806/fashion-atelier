// 放码：把当前纸样推成一整套尺码。原来那个码的纸样完全不动，新尺码另存进纸样仓库。
// 推档量 = 同一制版体系、同一组部位参数，在“目标号型”和“当前号型”各自自动制版的点位差。
// 每个点按它在自动制版纸样上对应的位置取推档量，所以你手改过的线条形状会保留下来。
import { state, projectJSON } from '../core/store.js';
import { createBody } from '../body/bodyModel.js';
import { getSize, sizesFor, systemOfSize, completeM } from '../body/sizes.js';
import { draftGarment } from '../patterns/blocks.js';
import { clonePieces, expandSeams, edgeLength } from '../patterns/piece.js';
import { getFabric } from '../render/fabrics.js';
import { getGarment } from '../patterns/blocks.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEYS = ['H', 'B', 'W', 'Hp', 'S', 'N', 'A', 'BL', 'WL', 'CR', 'SL', 'BD', 'BS', 'WH', 'bw', 'ch', 'sh', 'ns', 'dart', 'ad', 'vs'];

/** 号型列表：当前号型所在的那张尺码表（国标 / 文化式 JIS / 美国 / 英国），两头各再推一档 */
export function sizeRange(gender) {
  const sys = systemOfSize(gender, state.sizeId) || state.system;
  const t = sizesFor(gender, sys).map(s => completeM(s, gender));
  const step = Object.fromEntries(KEYS.filter(k => t[0][k] != null && t[1][k] != null).map(k => [k, +(t[1][k] - t[0][k]).toFixed(2)]));
  const nextId = (s, k) => {
    if (/^\d+\/\d+A$/.test(s.id)) return null;               // 国标：按身高/胸围重新命名
    const m = s.id.match(/^(\D*)(\d+)(\D*)$/); if (!m) return s.id + (k > 0 ? '+' : '−');
    const d = (+t[1].id.match(/\d+/)[0]) - (+t[0].id.match(/\d+/)[0]);
    return m[1] + (+m[2] + d * k) + m[3];
  };
  const mk = (base, k) => {
    const o = { ...base }; for (const key of Object.keys(step)) o[key] = +(base[key] + step[key] * k).toFixed(2);
    o.id = nextId(base, k) || `${Math.round(o.H)}/${Math.round(o.B)}A`; o.label = o.id; o.ext = true; return o;
  };
  return [mk(t[0], -1), ...t.map(s => ({ ...s })), mk(t[t.length - 1], 1)];
}
export const sizeLetter = (gender, id) => { const r = sizeRange(gender), i = r.findIndex(s => s.id === id); return i < 0 ? '' : ['XS', 'S', 'M', 'L', 'XL', 'XXL'][i] || ''; };
function sizeM(gender, id) { const s = sizeRange(gender).find(s => s.id === id); return s ? { ...s } : getSize(gender, id); }

const lmCache = new Map();
function lmFor(gender, M) { const k = gender + KEYS.map(x => M[x]).join(','); if (!lmCache.has(k)) lmCache.set(k, createBody(M, gender).lm); return lmCache.get(k); }

/** 点到折线最近位置：返回段号与参数 */
function nearestOnPoly(P, x, y) {
  let best = { d: 1e18, i: 0, t: 0 };
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / L2));
    const d = (a.x + dx * t - x) ** 2 + (a.y + dy * t - y) ** 2;
    if (d < best.d) best = { d, i, t };
  }
  return best;
}

/**
 * 推一个码：返回新的 { pieces, trims, M, sizeId, mode }
 * mode：'grade'（按自动制版的推档量）或 'scale'（自定义/导入衣片，按围度与身高比例缩放）
 */
export function gradeTo(targetId) {
  const gender = state.gender, M0 = state.M, MT = sizeM(gender, targetId);
  const pieces = clonePieces(state.pieces), trims = JSON.parse(JSON.stringify(state.trims || []));
  let f0 = null, fT = null;
  try {
    f0 = draftGarment(state.garmentId, M0, lmFor(gender, M0), state.params, state.system);
    fT = draftGarment(state.garmentId, MT, lmFor(gender, MT), state.params, state.system);
  } catch (e) { f0 = fT = null; }
  const sx = MT.B / M0.B, sy = MT.H / M0.H;
  const deltaFor = new Map();     // pieceId -> (x,y) => [dx,dy]
  let graded = 0;
  for (const pc of pieces) {
    const a = f0 && f0.pieces.find(p => p.id === pc.id), b = fT && fT.pieces.find(p => p.id === pc.id);
    if (a && b && a.pts.length === b.pts.length) {
      const D = a.pts.map((p, i) => ({ x: b.pts[i].x - p.x, y: b.pts[i].y - p.y }));
      const same = pc.pts.length === a.pts.length && pc.pts.every((p, i) => (p.name || '') === (a.pts[i].name || ''));
      const f = (x, y, idx) => {
        if (same && idx !== undefined) return [D[idx].x, D[idx].y];
        const n = nearestOnPoly(a.pts, x, y), j = (n.i + 1) % a.pts.length;
        return [D[n.i].x + (D[j].x - D[n.i].x) * n.t, D[n.i].y + (D[j].y - D[n.i].y) * n.t];
      };
      deltaFor.set(pc.id, f);
      pc.pts.forEach((p, i) => { const [dx, dy] = f(p.x, p.y, i); p.x = +(p.x + dx).toFixed(3); p.y = +(p.y + dy).toFixed(3); });
      graded++;
    } else {
      const fx = pc.zone?.type === 'arm' ? (MT.A || MT.B) / (M0.A || M0.B) : pc.zone?.type === 'leg' ? (MT.Hp || MT.B) / (M0.Hp || M0.B) : sx;
      const f = (x, y) => [x * fx - x, y * sy - y];
      deltaFor.set(pc.id, f);
      for (const p of pc.pts) { p.x *= fx; p.y *= sy; }
    }
    if (pc.closure) pc.closure = pc.closure.map(y => y * sy);
  }
  for (const t of trims) { const f = deltaFor.get(t.piece); if (f) { const [dx, dy] = f(t.inst === 'mirror' ? -t.x : t.x, t.y); t.x += t.inst === 'mirror' ? -dx : dx; t.y += dy; } }
  return { pieces, trims, M: MT, sizeId: targetId, mode: graded ? 'grade' : 'scale' };
}

/** 生成一个尺码的仓库记录（不改当前工程） */
export function gradedRecord(targetId, img) {
  const r = gradeTo(targetId);
  const doc = JSON.parse(projectJSON());
  Object.assign(doc, { pieces: r.pieces, trims: r.trims, M: r.M, sizeId: r.sizeId });
  const g = getGarment(state.garmentId), letter = sizeLetter(state.gender, targetId);
  return {
    id: 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), date: Date.now(),
    name: `${getFabric(state.fabric.id).zh}${g ? g.zh : '作品'} · ${letter ? letter + ' ' : ''}${targetId} 放码`,
    doc: JSON.stringify(doc), img, edited: true, graded: { from: state.sizeId, mode: r.mode },
    garmentId: state.garmentId, gender: state.gender, sizeId: targetId, system: state.system, fabricId: state.fabric.id,
  };
}

/** 套码图（SVG）：所有尺码的同一裁片叠在一起，基础码加粗 */
export function nestSVG(sizeIds, pieceId) {
  const base = state.pieces.find(p => p.id === pieceId) || state.pieces[0];
  if (!base) return '';
  const minY = pc => Math.min(...pc.pts.map(p => p.y));
  const sets = sizeIds.map(id => ({ id, pc: id === state.sizeId ? base : gradeTo(id).pieces.find(p => p.id === base.id) })).filter(s => s.pc)
    .map(s => { const dy = minY(base) - minY(s.pc); return { ...s, pc: { ...s.pc, pts: s.pc.pts.map(p => ({ x: p.x, y: p.y + dy })) } }; }); // 下摆对齐（放码基准线）
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const s of sets) for (const p of s.pc.pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  const pad = 3, w = x1 - x0 + pad * 2, h = y1 - y0 + pad * 2;
  const cols = ['#6f9cc9', '#3f8f83', '#b2322e', '#c98a3a', '#7d63b8', '#a04f9c'];
  const all = sizeRange(state.gender).map(s => s.id);
  const path = pc => 'M' + pc.pts.map(p => `${(p.x - x0 + pad).toFixed(2)} ${(y1 - p.y + pad).toFixed(2)}`).join('L') + 'Z';
  return `<svg class="nest" viewBox="0 0 ${w.toFixed(1)} ${h.toFixed(1)}" preserveAspectRatio="xMidYMid meet">
    ${sets.map(s => `<path d="${path(s.pc)}" fill="none" stroke="${s.id === state.sizeId ? '#26324a' : cols[all.indexOf(s.id) % cols.length]}" stroke-width="${s.id === state.sizeId ? 2.2 : 1.3}" vector-effect="non-scaling-stroke"/>`).join('')}
  </svg>`;
}

/** 成衣尺寸（由净样计算，单位 cm）：衣长、胸围、腰围、臀围、下摆围、袖长 */
export function garmentMeasures(pieces, lm, seams = state.seams) {
  const torso = pieces.filter(p => !p.zone || p.zone.type === 'body');
  const arms = pieces.filter(p => p.zone && p.zone.type === 'arm');
  const legs = pieces.filter(p => p.zone && p.zone.type === 'leg');
  const widthAt = (pc, y) => {
    const xs = []; const P = pc.pts;
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if ((a.y > y) !== (b.y > y)) xs.push(a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y)); }
    xs.sort((a, b) => a - b); let w = 0; for (let i = 0; i + 1 < xs.length; i += 2) w += xs[i + 1] - xs[i]; return w;
  };
  const girth = (list, y) => { let s = 0, hit = false; for (const pc of list) { const w = widthAt(pc, y); if (w > 0) { hit = true; s += w * (pc.pair ? 2 : 1); } } return hit ? s : null; };
  const span = list => { let a = 1e9, b = -1e9; for (const pc of list) for (const p of pc.pts) { a = Math.min(a, p.y); b = Math.max(b, p.y); } return b > a ? [a, b] : null; };
  const out = [];
  const T = span(torso.length ? torso : legs);
  if (T) out.push({ k: 'len', zh: legs.length && !torso.length ? '裤长' : '衣长 / 裙长', v: T[1] - T[0] });
  if (lm) {
    const b = girth(torso, lm.yBust); if (b) out.push({ k: 'bust', zh: '胸围', v: b });
    // 腰围：有腰线缝就量缝线（省道收掉后的长度），否则量腰节下 1.5 cm 的横截线
    let w = 0; try {
      const map = Object.fromEntries(pieces.map(p => [p.id, p])), top = id => Math.max(...map[id].pts.map(q => q.y));
      for (const sm of expandSeams(pieces, (seams || []).filter(x => x.kind === 'waist'))) { const side = top(sm.a.piece) < top(sm.b.piece) ? sm.a : sm.b; w += edgeLength(map[side.piece], side.from, side.to) * (map[side.piece].pair && !sm.mirror ? 2 : 1); }
    } catch (e) { w = 0; }
    if (!w) w = girth(torso.length ? torso : legs, lm.yWaist - 1.5);
    if (w) out.push({ k: 'waist', zh: '腰围', v: w });
    const h = girth(torso.length ? torso : legs, lm.yHip); if (h) out.push({ k: 'hip', zh: '臀围', v: h });
  }
  if (T && torso.length) { const hm = girth(torso, T[0] + 1); if (hm) out.push({ k: 'hem', zh: '下摆围', v: hm }); }
  const A = span(arms); if (A) out.push({ k: 'sleeve', zh: '袖长', v: A[1] - A[0] });
  if (legs.length && lm) { const L = span(legs); const th = girth(legs, lm.yCrotch - 3); if (th) out.push({ k: 'thigh', zh: '横裆（单腿）', v: th / 2 }); if (L) { const hm = girth(legs, L[0] + 1); if (hm) out.push({ k: 'legopen', zh: '脚口（单腿）', v: hm / 2 }); } }
  return out;
}
export const lmOf = (gender, id) => lmFor(gender, sizeM(gender, id));

// ---------- 界面 ----------
export function openGrading(X) {
  const range = sizeRange(state.gender);
  const custom = state.sizeId === 'custom' || !range.some(s => s.id === state.sizeId);
  let pick = new Set(range.filter(s => !s.ext).map(s => s.id).filter(id => id !== state.sizeId));
  let pieceId = (state.pieces.slice().sort((a, b) => b.pts.length - a.pts.length)[0] || {}).id;
  const render = () => {
    const ids = range.map(s => s.id).filter(id => pick.has(id) || id === state.sizeId);
    const rows = range.map((s, i) => `<label class="gsz ${s.id === state.sizeId ? 'cur' : ''}"><input type="checkbox" data-sz="${s.id}" ${s.id === state.sizeId ? 'checked disabled' : pick.has(s.id) ? 'checked' : ''}><b>${['XS', 'S', 'M', 'L', 'XL', 'XXL'][i]}</b><span>${s.id}</span><small>胸 ${s.B} · 腰 ${s.W} · 臀 ${s.Hp}${s.ext ? ' · 推一档' : ''}</small>${s.id === state.sizeId ? '<em>当前码（不动）</em>' : ''}</label>`).join('');
    const b = X.dlg(`<h2>放码 <small class="en">Grading</small></h2>
      <p class="note">把当前纸样推成一整套尺码。<b>当前码的纸样一个点都不动</b>，勾选的尺码会另存进纸样仓库，之后可以打开、缝合、导出打版图。${custom ? '<br>当前是自定义尺寸：会按国标档位的推档量推码。' : ''}</p>
      <div class="gwrap"><div class="glist">${rows}</div>
      <div class="gnest"><div class="gnh"><b>套码图</b><select id="gPiece">${state.pieces.map(p => `<option value="${p.id}" ${p.id === pieceId ? 'selected' : ''}>${esc(p.zh)}</option>`).join('')}</select></div>${nestSVG(ids, pieceId)}<p class="note">深蓝粗线是当前码，彩色细线是推出来的码（以下摆为基准线对齐）。</p></div></div>
      <div class="actions"><button id="gGo" class="pri" ${pick.size ? '' : 'disabled'}>生成 ${pick.size} 个尺码，存进纸样仓库</button></div>`, true);
    b.querySelectorAll('[data-sz]').forEach(x => x.onchange = () => { x.checked ? pick.add(x.dataset.sz) : pick.delete(x.dataset.sz); render(); });
    b.querySelector('#gPiece').onchange = e => { pieceId = e.target.value; render(); };
    b.querySelector('#gGo').onclick = async () => {
      const img = X.snapshot();
      const ids = range.map(s => s.id).filter(id => pick.has(id));
      let n = 0;
      for (const id of ids) { try { await X.putVault(gradedRecord(id, img)); n++; } catch (e) { console.error(e); } }
      X.toast(n ? `已生成 ${n} 个尺码，存进了纸样仓库` : '生成失败：浏览器存储空间不足');
      if (n) X.openVault();
    };
  };
  render();
}
