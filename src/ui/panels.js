import { money, moneyText, COIN, tape, PIN, stamp, CHALK_TICK } from './motif.js';
// 左侧面板：服型 / 面料 / 配件 / 衣片 / 物理 / 人台 / 挑战
import { state, pieceById, removeWardrobe } from '../core/store.js';
import { toDisplay, fromDisplay, unitLabel, unitStep, fmt } from '../core/units.js';
import { GARMENTS, getGarment, CATS } from '../patterns/blocks.js';
import { SYSTEMS, getSystem } from '../patterns/systems.js';
import { FABRICS, PRINTS, getFabric, FABRIC_GROUPS } from '../render/fabrics.js';
import { TRIMS, EDGE_TRIMS, TRIM_GROUPS } from '../render/trims.js';
import { MEASURE_FIELDS, sizesFor, chartOf, systemOfSize, SIZES } from '../body/sizes.js';
import { canUseFabric, canUseTrim, canUseGarment, GARMENT_LEVEL, profile, level, ownedDyes, canFreeColor, DYES } from '../game/progress.js';
import { fabricThumb, trimThumb, edgeThumb } from '../render/thumbs.js';
import { TRIM_PRICE } from '../render/trims.js';
import { session, openHub, openBoard, openCareer, openWeek, openShop, openDyeHouse, photoFromStudio } from './hud.js';
import { openBoutique, openStation, openTrends } from './townui.js';
import { designCtx } from '../game/context.js';
import { bbox } from '../core/geom.js';
import { SEAM_COLORS, SEAM_NAMES } from '../export/layout.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let tab = 'garment';
let api = null;
let el = null;
let thumbs = {};

export function initPanels(panelEl, tabsEl, _api) {
  el = panelEl; api = _api;
  tabsEl.addEventListener('click', e => {
    const b = e.target.closest('button[data-t]'); if (!b) return;
    tab = b.dataset.t;
    tabsEl.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    render();
  });
}
export function showTab(t) { tab = t; document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('on', x.dataset.t === t)); render(); }
export function setThumbs(t) { thumbs = t; }

export function render() {
  if (!el) return;
  const fn = { garment, fabric, trim, piece, physics, body, game }[tab];
  el.innerHTML = fn();
  bind[tab] && bind[tab]();
}

// ---------- 通用：长度滑杆 ----------
const lenRow = (zh, key, cm, min, max, step = 0.5, attr = 'data-p') => {
  const U = unitLabel();
  const st = state.unit === 'in' ? unitStep() : step;
  return `<div class="row"><span>${esc(zh)}</span><input type="range" ${attr}="${key}" min="${toDisplay(min).toFixed(3)}" max="${toDisplay(max).toFixed(3)}" step="${st}" value="${toDisplay(cm).toFixed(3)}"><output>${toDisplay(cm).toFixed(state.unit === 'in' ? 2 : 1)} ${U}</output></div>`;
};
const numRow = (zh, key, v, min, max, step, fmtv = x => x, attr = 'data-ph') =>
  `<div class="row"><span>${esc(zh)}</span><input type="range" ${attr}="${key}" min="${min}" max="${max}" step="${step}" value="${v}"><output>${fmtv(v)}</output></div>`;

// ---------- 服型 ----------
let openGroups = new Set(['围度放松量', '裙子', '裤子', '长度与下摆']);
let gcat = null;
function paramRow(p) {
  const v = state.params[p.key] ?? (typeof p.def === 'function' ? 0 : p.def);
  if (p.kind === 'len') return lenRow(p.zh, p.key, v, p.min, p.max, p.step);
  if (p.kind === 'deg') return numRow(p.zh, p.key, v, p.min, p.max, p.step, x => `${(+x).toFixed(0)}°`, 'data-pn');
  if (p.kind === 'pct') return numRow(p.zh, p.key, v, p.min, p.max, p.step, x => `${Math.round(x * 100)}%`, 'data-pn');
  if (p.kind === 'sel') return `<div class="row"><span>${esc(p.zh)}</span><select data-ps="${p.key}" style="grid-column:span 2">${p.opts.map(([k, zh]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${esc(zh)}</option>`).join('')}</select></div>`;
  if (p.kind === 'bool') return `<label class="chk row1"><input type="checkbox" data-pb="${p.key}" ${v ? 'checked' : ''}> ${esc(p.zh)}</label>`;
  return '';
}
function garment() {
  const g = getGarment(state.garmentId);
  if (!gcat) gcat = g.cat;
  const sys = getSystem(state.system);
  const card = x => { const ok = canUseGarment(x.id); return `<button class="card ${x.id === state.garmentId ? 'on' : ''} ${ok ? '' : 'locked'}" data-g="${x.id}">${thumbs[x.id] || '<svg></svg>'}<div><b>${esc(x.zh)}</b><small>${esc(x.desc)}</small>${ok ? '' : `<span class="lk">Lv.${GARMENT_LEVEL[x.id] || 1} 解锁</span>`}</div></button>`; };
  const groups = [];
  for (const p of g.params) { const k = p.g || '其他'; let gr = groups.find(x => x[0] === k); if (!gr) groups.push(gr = [k, []]); gr[1].push(p); }
  const formulas = (state.formulas || []).map(([zh, f, v]) => `<tr><td>${esc(zh)}</td><td>${esc(f)}</td><td>${v ? (/[°%]/.test(zh) ? v : fmt(v)) : ''}</td></tr>`).join('');
  return `<h3>制版体系</h3>
    <div class="seg sys" id="sysSeg">${SYSTEMS.map(x => `<button data-sys="${x.id}" class="${x.id === state.system ? 'on' : ''}" title="${esc(x.note)}">${esc(x.short)}</button>`).join('')}</div>
    <p class="note">${esc(sys.note)}</p>
    <h3>服型</h3>
    <div class="chips" id="catChips">${CATS.map(([k, zh]) => `<button data-cat="${k}" class="${gcat === k ? 'on' : ''}">${esc(zh)}</button>`).join('')}</div>
    <div class="cards">${GARMENTS.filter(x => x.cat === gcat).map(card).join('')}</div>
    <h3>部位修改 · ${esc(g.zh)}</h3><p class="note">每个部位都能调；改参数会按当前体系重新制版（手动拖过的点会被覆盖，可撤销）。想自由改形状：在 2D 窗口选中衣片，用「编辑点」或拖缩放框。</p>
    ${groups.map(([k, ps]) => `<details class="pgrp" data-grp="${esc(k)}" ${openGroups.has(k) || groups.length <= 2 ? 'open' : ''}><summary>${esc(k)}<small>${ps.length} 项</small></summary>${ps.map(paramRow).join('')}</details>`).join('')}
    <div class="row2"><button id="pReset">恢复默认参数</button></div>
    ${formulas ? `<details class="pgrp fx"><summary>制版公式 · ${esc(sys.short)}<small>核对用</small></summary><table class="fxt"><thead><tr><th>部位</th><th>公式</th><th>${unitLabel()}</th></tr></thead><tbody>${formulas}</tbody></table><p class="note">公式按常见教材整理；如果和你用的教材不一致，告诉我具体哪一条，我来改。</p></details>` : ''}`;
}
const bind = {};
bind.garment = () => {
  el.querySelectorAll('[data-g]').forEach(b => b.onclick = () => api.setGarment(b.dataset.g));
  el.querySelectorAll('[data-sys]').forEach(b => b.onclick = () => api.setSystem(b.dataset.sys));
  el.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { gcat = b.dataset.cat; render(); });
  el.querySelectorAll('details.pgrp').forEach(d => d.ontoggle = () => { if (d.dataset.grp) { if (d.open) openGroups.add(d.dataset.grp); else openGroups.delete(d.dataset.grp); } });
  el.querySelectorAll('[data-p]').forEach(r => {
    r.oninput = () => { r.nextElementSibling.textContent = `${(+r.value).toFixed(state.unit === 'in' ? 2 : 1)} ${unitLabel()}`; api.setParam(r.dataset.p, fromDisplay(+r.value), false); };
    r.onchange = () => api.setParam(r.dataset.p, fromDisplay(+r.value), true);
  });
  el.querySelectorAll('[data-pn]').forEach(r => {
    const p = getGarment(state.garmentId).params.find(q => q.key === r.dataset.pn);
    const f = p.kind === 'pct' ? x => `${Math.round(x * 100)}%` : x => `${(+x).toFixed(0)}°`;
    r.oninput = () => { r.nextElementSibling.textContent = f(+r.value); api.setParam(r.dataset.pn, +r.value, false); };
    r.onchange = () => api.setParam(r.dataset.pn, +r.value, true);
  });
  el.querySelectorAll('[data-ps]').forEach(r => r.onchange = () => { api.setParam(r.dataset.ps, r.value, true); render(); });
  el.querySelectorAll('[data-pb]').forEach(r => r.onchange = () => api.setParam(r.dataset.pb, r.checked, true));
  el.querySelector('#pReset').onclick = () => api.resetParams();
};

// ---------- 面料 ----------
let fgrp = 'all';
function fabric() {
  const f = state.fabric, fab = getFabric(f.id);
  const pc = pieceById(state.sel.piece);
  const CITY = { suzhou: '苏州', paris: '巴黎', kyoto: '京都', italy: '意大利' };
  const swb = x => { const ok = canUseFabric(x.id); return `<button data-f="${x.id}" class="swi ${x.id === f.id ? 'on' : ''} ${ok ? '' : 'locked'}" title="${esc(x.note)}"><img src="${fabricThumb(x.id)}" alt="">${esc(x.zh)}${ok ? '' : `<span class="lockb">${x.city ? CITY[x.city] : COIN + x.price}</span>`}</button>`; };
  const base = FABRICS.filter(x => !x.city && (fgrp === 'all' || (x.group || 'special') === fgrp));
  const sw = fgrp === 'all' ? FABRIC_GROUPS.map(([g, gz]) => { const L = base.filter(x => (x.group || 'special') === g); return L.length ? `<p class="fgh">${gz}</p>` + L.map(swb).join('') : ''; }).join('') : base.map(swb).join('');
  const swc = FABRICS.filter(x => x.city).map(swb).join('');
  const cur = fabricThumb(f.id, { color: f.color || fab.color, print: f.print === 'upload' ? 'solid' : f.print, accent: f.accent });
  return `<h3>面料</h3>
    <div class="bigsw"><img src="${cur}" alt="当前面料预览"><div><b>${esc(fab.zh)}</b> <small style="color:var(--mute)">${esc(fab.en)}</small><p class="note" style="margin:4px 0">${esc(fab.note)}</p><div class="kv"><span>克重</span><b>${fab.gsm} g/m²</b><span>厚度</span><b>${fab.thick} mm</b><span>弯曲刚度</span><b>${fab.phys.bend}</b><span>光泽</span><b>${fab.metal > 0.5 ? '金属闪光' : fab.sheen > 0.7 ? '高' : fab.sheen > 0.3 ? '中' : '哑光'}</b></div></div></div>
    <div class="chips fgc">${[['all', '全部'], ...FABRIC_GROUPS].map(([g, gz]) => `<button data-fg="${g}" class="${fgrp === g ? 'on' : ''}">${gz}</button>`).join('')}</div>
    <div class="sw">${sw}</div>
    <p class="note">带价格的面料可以在「市场」用纽扣购买（沙盒模式全部解锁）。</p>
    <h3>旅行特产</h3><div class="sw">${swc}</div>
    <p class="note">只能在小镇车站出发、到当地集市购买。</p>
    <h3>染色</h3>
    <p class="note">用染料库里的颜色染布。更多染料在「时尚商城」购买，或去「染坊」自己调。</p>
    <div class="dyes" id="dyeMain"><button data-dye="" class="${!f.color ? 'sel' : ''}"><i style="background:${fab.color}"></i>本色</button>${ownedDyes().map(d => `<button data-dye="${d.hex}" class="${f.color === d.hex ? 'sel' : ''}"><i style="background:${d.hex}"></i>${esc(d.zh)}</button>`).join('')}${DYES.filter(d => d.price && !ownedDyes().includes(d)).slice(0, 4).map(d => `<button data-dyebuy="${d.id}" class="locked"><i style="background:${d.hex}"></i>${esc(d.zh)}<span class="lockb">${money(d.price)}</span></button>`).join('')}</div>
    ${canFreeColor() ? `<div class="row"><span>自由调色</span><input type="color" id="fCol" value="${f.color || fab.color}"><output></output></div>` : '<div class="row2"><button id="fPal">解锁自由调色盘</button><button id="fDye">去染坊调色</button></div>'}
    <h3>印花</h3>
    <div class="chips">${PRINTS.map(p => `<button data-pr="${p.id}" class="${f.print === p.id ? 'on' : ''}">${p.zh}</button>`).join('')}</div>
    <div class="row"><span>印花色</span><select id="fAcc" style="grid-column:span 2">${[{ zh: '白', hex: '#ffffff' }, ...ownedDyes()].map(d => `<option value="${d.hex}" ${f.accent === d.hex ? 'selected' : ''}>${esc(d.zh)}</option>`).join('')}</select></div>
    <div class="row2"><label class="li" style="cursor:pointer"><input type="file" id="fImg" accept="image/*" hidden>上传印花图片…</label></div>
    <h3>单片面料</h3>
    ${pc ? `<p class="note">当前选中：<b>${esc(pc.zh)}</b>${pc.fabric ? '（使用独立面料）' : ''}</p>
      <div class="row2"><button id="fPiece">把当前面料用于这一片</button>${pc.fabric ? '<button id="fPieceClr">恢复整件面料</button>' : ''}</div>` : '<p class="note">在 2D 窗口选中一片衣片，可单独设置面料（拼色、撞料）。</p>'}`;
}
bind.fabric = () => {
  el.querySelectorAll('[data-fg]').forEach(b => b.onclick = () => { fgrp = b.dataset.fg; render(); });
  el.querySelectorAll('[data-f]').forEach(b => b.onclick = () => api.setFabric({ id: b.dataset.f, color: null }));
  const fc = el.querySelector('#fCol');
  if (fc) { fc.oninput = e => api.setFabric({ color: e.target.value }, true); fc.onchange = e => api.setFabric({ color: e.target.value }); }
  el.querySelectorAll('[data-dye]').forEach(b => b.onclick = () => api.setFabric({ color: b.dataset.dye || null }));
  el.querySelectorAll('[data-dyebuy]').forEach(b => b.onclick = () => openShop('dye', b.dataset.dyebuy));
  const pal = el.querySelector('#fPal'); if (pal) pal.onclick = () => openShop('dye', 'palette');
  const dh = el.querySelector('#fDye'); if (dh) dh.onclick = () => openDyeHouse();
  el.querySelectorAll('[data-pr]').forEach(b => b.onclick = () => { if (b.dataset.pr === 'upload') el.querySelector('#fImg').click(); else api.setFabric({ print: b.dataset.pr }); });
  el.querySelector('#fAcc').onchange = e => api.setFabric({ accent: e.target.value });
  el.querySelector('#fImg').onchange = e => { const f = e.target.files[0]; if (!f) return; const im = new Image(); im.onload = () => api.setFabric({ print: 'upload', image: im }); im.src = URL.createObjectURL(f); };
  const fp = el.querySelector('#fPiece'); if (fp) fp.onclick = () => api.setPieceFabric(state.sel.piece, { id: state.fabric.id, color: state.fabric.color || getFabric(state.fabric.id).color, print: state.fabric.print, accent: state.fabric.accent });
  const fcl = el.querySelector('#fPieceClr'); if (fcl) fcl.onclick = () => api.setPieceFabric(state.sel.piece, null);
};

// ---------- 配件 ----------
function trim() {
  const t = state.sel.trim;
  const list = state.trims.map((x, i) => { const pc = pieceById(x.piece); const d = TRIMS.find(q => q.id === x.type); return `<div class="li ${x === t ? 'on' : ''}" data-ti="${i}"><span class="dot" style="background:${x.color || d?.color || '#ccc'}"></span><span class="grow">${esc(d?.zh || x.type)} · ${esc(pc?.zh || '')}${x.inst === 'mirror' ? '（另一侧）' : ''}</span><button data-tdel="${i}" aria-label="删除">✕</button></div>`; }).join('');
  return `<h3>点状配件</h3><p class="note">选择配件后，2D 窗口自动切换到「配件」工具，点击衣片即可放置，可拖动调整位置。</p>
    ${TRIM_GROUPS.map(([g, gz]) => { const L = TRIMS.filter(x => x.group === g); return `<p class="tgh">${gz}</p><div class="tgrid">${L.map(x => { const ok = canUseTrim(x.id); return `<button data-tt="${x.id}" class="${state.trimType === x.id ? 'on' : ''} ${ok ? '' : 'locked'}"><img src="${trimThumb(x.id)}" alt="">${esc(x.zh)}${ok ? '' : `<span class="lockb">${money(TRIM_PRICE[x.id])}</span>`}</button>`; }).join('')}</div>`; }).join('')}
    <label class="chk"><input type="checkbox" id="tSym" ${state.trimSym !== false ? 'checked' : ''}> 左右对称放置</label>
    <div class="list">${list || '<p class="note">还没有配件</p>'}</div>
    ${t ? `<h3>选中的配件</h3>${numRow('大小', 'scale', t.scale || 1, 0.4, 3, 0.05, v => (+v).toFixed(2) + '×', 'data-ts')}
      <div class="row"><span>颜色</span><input type="color" id="tCol" value="${t.color || TRIMS.find(q => q.id === t.type)?.color || '#cccccc'}"><output></output></div>` : ''}
    <h3>沿边装饰</h3><p class="note">自动沿衣片的下摆、袖口、领口或腰线生成。</p>
    ${EDGE_TRIMS.map(d => { const ok = canUseTrim(d.id); return `<div class="li"><img src="${edgeThumb(d.id)}" alt="" style="width:34px;height:34px;border-radius:8px;object-fit:cover"><label class="grow"><input type="checkbox" data-et="${d.id}" ${state.edgeTrims[d.id] ? 'checked' : ''} ${ok ? '' : 'disabled'}> ${esc(d.zh)} <small style="color:var(--mute)">· ${{ hem: '下摆', cuff: '袖口', neckline: '领口', waist: '腰线' }[d.tag] || ''}</small></label>${ok ? `<input type="color" data-etc="${d.id}" value="${state.edgeTrims[d.id + 'Color'] || d.color}" style="width:44px;padding:0;min-height:28px">` : `<button data-etbuy="${d.id}">${money(TRIM_PRICE[d.id])}</button>`}</div>`; }).join('')}`;
}
bind.trim = () => {
  el.querySelectorAll('[data-tt]').forEach(b => b.onclick = () => { if (!canUseTrim(b.dataset.tt)) { openShop('trim', b.dataset.tt); return; } state.trimType = b.dataset.tt; api.setTool('trim'); render(); });
  el.querySelectorAll('[data-etbuy]').forEach(b => b.onclick = () => openShop('trim', b.dataset.etbuy));
  el.querySelector('#tSym').onchange = e => { state.trimSym = e.target.checked; };
  el.querySelectorAll('[data-ti]').forEach(r => r.onclick = e => { if (e.target.dataset.tdel !== undefined) return; state.sel.trim = state.trims[+r.dataset.ti]; render(); api.redraw2d(); });
  el.querySelectorAll('[data-tdel]').forEach(b => b.onclick = () => api.deleteTrim(state.trims[+b.dataset.tdel]));
  el.querySelectorAll('[data-ts]').forEach(r => { r.oninput = () => { state.sel.trim.scale = +r.value; r.nextElementSibling.textContent = (+r.value).toFixed(2) + '×'; }; r.onchange = () => api.trimsChanged(true); });
  const c = el.querySelector('#tCol'); if (c) c.onchange = () => { state.sel.trim.color = c.value; api.trimsChanged(true); };
  el.querySelectorAll('[data-et]').forEach(cb => cb.onchange = () => { state.edgeTrims[cb.dataset.et] = cb.checked; api.edgeTrimsChanged(); });
  el.querySelectorAll('[data-etc]').forEach(cb => cb.onchange = () => { state.edgeTrims[cb.dataset.etc + 'Color'] = cb.value; api.edgeTrimsChanged(); });
};

// ---------- 衣片 ----------
function piece() {
  const pc = pieceById(state.sel.piece);
  const list = state.pieces.map(p => `<div class="li ${p.id === state.sel.piece ? 'on' : ''}" data-pc="${p.id}"><span class="grow">${esc(p.zh)}${p.pair ? ' ×2' : ''}</span><small>${p.pts.length} 点 · ${(p.darts || []).length} 省</small></div>`).join('');
  const seams = state.seams.map((s, i) => { const a = pieceById(s.a.piece), b = pieceById(s.b.piece); return `<div class="li ${state.sel.seam === s.id ? 'on' : ''}"><span class="dot" style="background:${SEAM_COLORS[i % SEAM_COLORS.length]}"></span><span class="grow">${esc((SEAM_NAMES[s.kind] || SEAM_NAMES.custom)[0])}：${esc(a?.zh)}${s.a.inst === 'mirror' ? '(另侧)' : ''} ↔ ${esc(b?.zh)}${s.b.inst === 'mirror' ? '(另侧)' : ''}</span><label class="chk" title="同时生成左右对称的缝合"><input type="checkbox" data-smir="${s.id}" ${s.mirror ? 'checked' : ''}>对称</label><button data-sdel="${s.id}" aria-label="删除缝合">✕</button></div>`; }).join('');
  const zoneOpts = [['body:0', '身体 · 前'], ['body:180', '身体 · 后'], ['body:90', '身体 · 左侧'], ['body:270', '身体 · 右侧'], ['arm:0', '手臂（袖）'], ['leg:0', '腿 · 前（裤）'], ['leg:180', '腿 · 后（裤）'], ['head:0', '头部（帽）'], ['neck:0', '颈部（领）']];
  const zv = pc ? `${pc.zone.type}:${pc.zone.angle || 0}` : '';
  return `<h3>衣片</h3><div class="list">${list}</div>
    ${pc ? `<h3>${esc(pc.zh)} · 属性</h3>
    <div class="row"><span>名称</span><input type="text" id="pcName" value="${esc(pc.zh)}" style="grid-column:span 2"></div>
    <div class="row"><span>英文名</span><input type="text" id="pcEn" value="${esc(pc.en || '')}" style="grid-column:span 2"></div>
    <div class="row"><span>3D 位置</span><select id="pcZone" style="grid-column:span 2">${zoneOpts.map(([v, t]) => `<option value="${v}" ${v === zv ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    ${lenRow('高度偏移', 'dy', pc.dy || 0, -60, 60, 0.5, 'data-pp')}
    ${numRow('布纹角度', 'grain', pc.grain || 0, -90, 90, 1, v => v + '°', 'data-pp')}
    ${numRow('叠放层级', 'layer', pc.layer || 0, 0, 3, 1, v => v, 'data-pp')}
    <div class="row2"><label class="chk"><input type="checkbox" id="pcPair" ${pc.pair ? 'checked' : ''}> 左右对称成对裁 (×2)</label><label class="chk"><input type="checkbox" id="pcSym" ${pc.symmetric ? 'checked' : ''}> 自身左右对称</label></div>
    <div class="kv"><span>尺寸</span><b>${fmt(bbox(pc.pts).w)} × ${fmt(bbox(pc.pts).h)}</b><span>省道</span><b>${(pc.darts || []).length} 个</b></div>
    <h3>整片放宽 / 拉长</h3><p class="note">也可以在「选择」工具下拖衣片四周的紫色方块。${pc.symmetric ? '对称片横向以中线为基准两侧同时放。' : ''}纵向以上端为基准往下加长。</p>
    <div class="row"><span>宽度</span><input type="number" id="pcW" step="${state.unit === 'in' ? 0.125 : 0.5}" value="${toDisplay(bbox(pc.pts).w).toFixed(state.unit === 'in' ? 2 : 1)}"><output>${unitLabel()}</output></div>
    <div class="row"><span>长度</span><input type="number" id="pcH" step="${state.unit === 'in' ? 0.125 : 0.5}" value="${toDisplay(bbox(pc.pts).h).toFixed(state.unit === 'in' ? 2 : 1)}"><output>${unitLabel()}</output></div>
    <div class="row2"><button data-scl="w-1">横向 −1</button><button data-scl="w1">横向 +1</button><button data-scl="h-1">纵向 −1</button><button data-scl="h1">纵向 +1</button></div>
    <div class="row2"><button id="pcDup">复制衣片</button><button id="pcMirror">水平翻转</button><button id="pcDel">删除衣片</button></div>` : '<p class="note">在 2D 窗口点选一片衣片查看属性。</p>'}
    <h3>柔和拖动</h3><p class="note">拖动曲线上的点时，相邻曲线点按距离衰减一起移动，适合修弧线。</p>
    ${lenRow('影响半径', 'softR', api.getSoftR(), 0, 15, 0.5, 'data-soft')}
    <h3>缝合线</h3><p class="note">用 2D 工具栏的「缝合线」依次点击：第一条边的起点、终点，第二条边的起点、终点。</p>
    <div class="list">${seams || '<p class="note">暂无缝合线</p>'}</div>`;
}
bind.piece = () => {
  el.querySelectorAll('[data-pc]').forEach(r => r.onclick = () => { state.sel.piece = r.dataset.pc; api.redraw2d(); render(); });
  const pc = pieceById(state.sel.piece);
  el.querySelectorAll('[data-smir]').forEach(cb => cb.onchange = () => { const s = state.seams.find(x => x.id === cb.dataset.smir); s.mirror = cb.checked; api.structureChanged('缝合对称'); });
  el.querySelectorAll('[data-sdel]').forEach(b => b.onclick = () => { state.seams = state.seams.filter(x => x.id !== b.dataset.sdel); api.structureChanged('删除缝合线'); render(); });
  el.querySelectorAll('[data-soft]').forEach(r => r.oninput = () => { api.setSoftR(fromDisplay(+r.value)); r.nextElementSibling.textContent = `${(+r.value).toFixed(1)} ${unitLabel()}`; });
  if (!pc) return;
  el.querySelector('#pcName').onchange = e => { pc.zh = e.target.value || pc.zh; api.structureChanged('重命名', false); render(); };
  const bb = bbox(pc.pts);
  el.querySelector('#pcW').onchange = e => { const v = fromDisplay(+e.target.value); if (v > 1) api.scalePiece(pc.id, v / bb.w, 1); };
  el.querySelector('#pcH').onchange = e => { const v = fromDisplay(+e.target.value); if (v > 1) api.scalePiece(pc.id, 1, v / bb.h); };
  el.querySelectorAll('[data-scl]').forEach(b => b.onclick = () => { const k = b.dataset.scl, d = (k.includes('-') ? -1 : 1) * (state.unit === 'in' ? 0.635 : 1); if (k[0] === 'w') api.scalePiece(pc.id, (bb.w + d) / bb.w, 1); else api.scalePiece(pc.id, 1, (bb.h + d) / bb.h); });
  el.querySelector('#pcEn').onchange = e => { pc.en = e.target.value; api.structureChanged('重命名', false); };
  el.querySelector('#pcZone').onchange = e => { const [t, a] = e.target.value.split(':'); pc.zone = { type: t, angle: +a }; api.structureChanged('3D 位置', true, true); };
  el.querySelectorAll('[data-pp]').forEach(r => {
    const k = r.dataset.pp;
    r.oninput = () => { const v = k === 'dy' ? fromDisplay(+r.value) : +r.value; pc[k] = v; r.nextElementSibling.textContent = k === 'dy' ? `${(+r.value).toFixed(1)} ${unitLabel()}` : k === 'grain' ? v + '°' : v; if (k === 'grain') api.redraw2d(); };
    r.onchange = () => api.structureChanged('衣片属性', true, k === 'dy');
  });
  el.querySelector('#pcPair').onchange = e => { pc.pair = e.target.checked; api.structureChanged('成对裁剪', true, true); };
  el.querySelector('#pcSym').onchange = e => { pc.symmetric = e.target.checked; api.structureChanged('对称', false); };
  el.querySelector('#pcDup').onclick = () => api.duplicatePiece(pc);
  el.querySelector('#pcMirror').onclick = () => { pc.pts.forEach(p => p.x = -p.x); pc.pts.reverse(); api.structureChanged('翻转', true, true); };
  el.querySelector('#pcDel').onclick = () => api.deletePiece(pc.id);
};

// ---------- 物理 ----------
function physics() {
  const P = state.physics;
  const st = api.simStats();
  return `<h3>布料模拟</h3><p class="note">基于位置的动力学 (PBD)：先“缝合”收拢衣片，再开启重力自然垂坠；静止后自动休眠以节省性能。</p>
    <div class="kv"><span>粒子数</span><b>${st.n}</b><span>缝合点对</span><b>${st.sew}</b><span>状态</span><b>${st.status}</b><span>单帧耗时</span><b>${st.ms} ms</b></div>
    <div class="row2"><button id="phResew" class="pri">重新缝合</button><button id="phPause">${st.paused ? '继续模拟' : '暂停模拟'}</button><button id="phWake">轻推一下</button></div>
    <h3>面料体积与重量</h3>
    <p class="note">切换面料时自动读入它的克重和厚度，也可以在这里改。克重越大垂得越直、越不飘；厚度越大离人台越远、布边越厚、叠穿越鼓。</p>
    ${numRow('克重', 'gsm', P.gsm ?? 150, 15, 700, 5, v => Math.round(v) + ' g/m²')}
    ${numRow('厚度', 'thick', P.thick ?? 0.4, 0.05, 3, 0.05, v => (+v).toFixed(2) + ' mm')}
    <h3>关键物理参数</h3>
    ${numRow('重力倍率', 'gravity', P.gravity, 0, 2, 0.05, v => (+v).toFixed(2) + ' ×')}
    ${numRow('弯曲刚度', 'bend', P.bend, 0, 0.4, 0.002, v => (+v).toFixed(3))}
    ${numRow('拉伸刚度', 'stretch', P.stretch, 0.3, 1, 0.01, v => (+v).toFixed(2))}
    ${numRow('抗压（起皱）', 'compress', P.compress, 0.02, 1, 0.01, v => (+v).toFixed(2))}
    ${numRow('阻尼', 'damping', P.damping, 0, 0.15, 0.005, v => (+v).toFixed(3))}
    ${numRow('摩擦', 'friction', P.friction, 0, 1, 0.01, v => (+v).toFixed(2))}
    ${numRow('缝合速度', 'sewSpeed', P.sewSpeed, 0.2, 3, 0.1, v => (+v).toFixed(1) + '×')}
    <h3>性能</h3>
    ${lenRow('粒子间距', 'spacing', P.spacing, 1.5, 5, 0.1, 'data-phs')}
    ${numRow('子步数', 'substeps', P.substeps, 4, 24, 1, v => v)}
    ${numRow('迭代次数', 'iterations', P.iterations, 1, 8, 1, v => v)}
    <p class="note">间距越小褶皱越细、越慢；手机上建议 3 cm 以上。</p>`;
}
bind.physics = () => {
  el.querySelectorAll('[data-ph]').forEach(r => r.oninput = () => {
    const k = r.dataset.ph; state.physics[k] = +r.value;
    r.nextElementSibling.textContent = r.nextElementSibling.textContent.replace(/^[\d.]+/, (+r.value).toFixed(k === 'bend' || k === 'damping' ? 3 : ['substeps', 'iterations', 'gsm'].includes(k) ? 0 : 2));
    api.physicsChanged();
  });
  el.querySelectorAll('[data-phs]').forEach(r => { r.oninput = () => { r.nextElementSibling.textContent = `${(+r.value).toFixed(1)} ${unitLabel()}`; }; r.onchange = () => { state.physics.spacing = fromDisplay(+r.value); api.rebuild(true); }; });
  el.querySelector('#phResew').onclick = () => api.rebuild(false);
  el.querySelector('#phPause').onclick = () => { api.togglePause(); render(); };
  el.querySelector('#phWake').onclick = () => api.wake();
};

// ---------- 人台 ----------
function body() {
  const U = unitLabel();
  const fields = MEASURE_FIELDS.map(f => `<div class="row"><span>${f.zh}</span><input type="number" data-m="${f.key}" step="${state.unit === 'in' ? 0.25 : 0.5}" value="${toDisplay(state.M[f.key]).toFixed(state.unit === 'in' ? 2 : 1)}"><output>${U}</output></div>`).join('');
  return `<h3>人台</h3>
    <div class="seg" style="margin-bottom:10px"><button data-gd="female" class="${state.gender === 'female' ? 'on' : ''}">女性人台</button><button data-gd="male" class="${state.gender === 'male' ? 'on' : ''}">男性人台</button></div>
    <h3>号型</h3><p class="note">「${esc(getSystem(state.system).short)}」用它自己的尺码表：${esc(state.gender === 'male' ? chartOf('gb').zh : chartOf(state.system).zh)}${state.gender === 'male' && state.system !== 'gb' ? '（男装统一用国标）' : ''}。也可以直接输入你们课上用的尺寸。</p>
    <div class="chips">${sizesFor(state.gender, state.system).map(s => `<button data-sz="${s.id}" class="${s.id === state.sizeId ? 'on' : ''}">${esc(s.label || s.id)}</button>`).join('')}<button data-sz="custom" class="${state.sizeId === 'custom' ? 'on' : ''}">自定义</button></div>
    ${!sizesFor(state.gender, state.system).some(s => s.id === state.sizeId) && state.sizeId !== 'custom' ? `<p class="note">当前号型 <b>${esc(state.sizeId)}</b> 来自「${esc(chartOf(systemOfSize(state.gender, state.sizeId) || 'gb').zh)}」（例如订单指定的号型），照样可以用这套方法制版。</p>` : ''}
    ${fields}
    <div class="row2"><button id="bdApply" class="pri">应用尺寸</button></div>
    <h3>显示</h3><label class="chk"><input type="checkbox" id="bdHead" ${state.showHead ? 'checked' : ''}> 显示雕塑头部（连帽款会自动显示）</label>
    <p class="note">人台是美式 Wolf 立裁人台：米白亚麻包布、黑色斜纹标记带（前中 / 后中、侧缝、前后公主线、肩线、领根线、胸 / 腰 / 臀围线），金属颈盖和臂板、铸铁底座。做裤子时自动换成带腿的裤装人台，做袖子时自动装上布手臂。拖动 3D 窗口旋转，滚轮缩放，右键平移。</p>`;
}
bind.body = () => {
  el.querySelectorAll('[data-gd]').forEach(b => b.onclick = () => api.setGender(b.dataset.gd));
  el.querySelectorAll('[data-sz]').forEach(b => b.onclick = () => { if (b.dataset.sz === 'custom') { state.sizeId = 'custom'; render(); } else api.setSize(b.dataset.sz); });
  el.querySelector('#bdApply').onclick = () => {
    const M = { ...state.M };
    el.querySelectorAll('[data-m]').forEach(i => { const v = fromDisplay(+i.value); if (v > 0) M[i.dataset.m] = +v.toFixed(1); });
    M.id = 'custom'; api.setMeasurements(M);
  };
  el.querySelector('#bdHead').onchange = e => api.setShowHead(e.target.checked);
};

// ---------- 游戏 ----------
function game() {
  const L = level();
  const mode = { free: '自由创作', studio: '工作室接单', career: '设计师生涯', week: '时装周' }[session.mode] || '自由创作';
  const wardrobe = state.wardrobe.slice().reverse().map(w => `<figure class="wfig" data-wid="${w.id}"><img src="${w.img}" alt="${esc(w.name)}"><figcaption>${esc(w.name)} <span class="stars" style="font-size:11px">${'★'.repeat(w.stars || 0)}</span>${w.launched ? ' <small class="wl">已发布</small>' : ''}</figcaption><button class="wdel" data-wdel="${w.id}" title="从衣橱删除" aria-label="删除 ${esc(w.name)}">✕</button></figure>`).join('');
  return `<h3>我的工作室</h3>
    <div class="kv"><span>称号</span><b>${esc(L.zh)} · Lv.${L.n}</b><span>纽扣</span><b>${profile.coins}</b><span>经验</span><b>${profile.xp}${L.next ? ' / ' + L.next.xp : ''}</b><span>已交付</span><b>${profile.delivered} 单</b><span>时装周</span><b>${profile.week.played} 场 · 冠军 ${profile.week.wins} 次</b><span>当前玩法</span><b>${mode}</b></div>
    <div class="list" style="margin-top:10px">
      <button class="li" data-go="map"><span class="grow"><b>回到小镇地图</b><br><small style="color:var(--mute)">工作室、商城、秀场、染坊、展览馆、咖啡馆</small></span></button>
      <button class="li" data-go="vault"><span class="grow"><b>纸样仓库</b><br><small style="color:var(--mute)">保存 / 打开做过的纸样，同类订单可直接选用交付</small></span></button>
      <button class="li" data-go="board"><span class="grow"><b>接订单</b><br><small style="color:var(--mute)">顾客带着需求和号型上门</small></span></button>
      <button class="li" data-go="career"><span class="grow"><b>设计师生涯</b><br><small style="color:var(--mute)">9 个教学关卡</small></span></button>
      <button class="li" data-go="week"><span class="grow"><b>时装周挑战</b><br><small style="color:var(--mute)">限时主题 · 评委打分 · 走秀</small></span></button>
      <button class="li" data-go="shop"><span class="grow"><b>面料市场</b><br><small style="color:var(--mute)">用纽扣买面料和配件</small></span></button>
      <button class="li" data-go="photo"><span class="grow"><b>摄影棚</b><br><small style="color:var(--mute)">给当前作品拍杂志封面、海报和卡牌</small></span></button>
      <button class="li" data-go="brand"><span class="grow"><b>我的品牌</b><br><small style="color:var(--mute)">${profile.brand ? esc(profile.brand.name) + ' · 粉丝 ' + profile.brand.fans : '创立品牌，发布 3–5 件的系列'}</small></span></button>
      <button class="li" data-go="travel"><span class="grow"><b>旅行采购</b><br><small style="color:var(--mute)">苏州、巴黎、京都、意大利的特产面料</small></span></button>
      <button class="li" data-go="trend"><span class="grow"><b>本周潮流 · 季节活动</b><br><small style="color:var(--mute)">符合潮流的订单报酬 ×1.3 / ×2</small></span></button>
    </div>
    <h3>我的衣橱</h3>
    <div class="row2"><button id="gSnap">保存当前作品</button>${state.wardrobe.length ? `<button id="gClear">清空衣橱…</button>` : ''}</div>
    ${state.wardrobe.length ? `<p class="note">点作品右上角的 ✕ 删除（再点一次确认）。衣橱最多保存 24 件。</p>` : ''}
    <div class="thumbs">${wardrobe || '<p class="note">还没有作品</p>'}</div>`;
}
bind.game = () => {
  el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => ({ map: api.openMap, board: openBoard, career: openCareer, week: openWeek, shop: () => openShop(), photo: photoFromStudio, brand: openBoutique, travel: openStation, trend: () => openTrends(designCtx()), vault: () => api.openVault() })[b.dataset.go]());
  el.querySelector('#gSnap').onclick = () => api.saveToWardrobe(null);
  bindWardrobeDelete(el, render);
  const gc = el.querySelector('#gClear');
  if (gc) gc.onclick = () => { if (gc.dataset.sure) { removeWardrobe(state.wardrobe.map(w => w.id)); render(); return; } gc.dataset.sure = '1'; gc.textContent = `确定删除全部 ${state.wardrobe.length} 件？`; gc.classList.add('warn'); setTimeout(() => { if (gc.isConnected) { delete gc.dataset.sure; gc.textContent = '清空衣橱…'; gc.classList.remove('warn'); } }, 3500); };
};

/** 衣橱删除：第一次点 ✕ 变成“删除？”，再点一次才删 */
export function bindWardrobeDelete(root, after) {
  root.querySelectorAll('[data-wdel]').forEach(b => b.onclick = e => {
    e.stopPropagation();
    if (b.dataset.sure) { removeWardrobe(b.dataset.wdel); after(); return; }
    b.dataset.sure = '1'; b.textContent = '删除？'; b.classList.add('sure');
    setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = '✕'; b.classList.remove('sure'); } }, 3000);
  });
}
