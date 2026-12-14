import { money, moneyText, tape, PIN, CHALK_TICK, stamp as inkStamp } from './motif.js';
// 小镇新地点的界面：品牌精品店（创立品牌、发布系列）、旅行车站与城市集市、潮流公告
import { state, saveWardrobe } from '../core/store.js';
import { profile, saveProfile, earn, level, ownedDyes, buy } from '../game/progress.js';
import { STYLES, LOGOS, WINDOWS, PROPS, tier, createBrand, lookAppeal, lookCost, refPrice, demandLevel, simulateLaunch } from '../game/brand.js';
import { CITIES, cityById, cityFabrics, visited, canTravel, buyTicket, stamp, citySVG, stampSVG } from '../game/travel.js';
import { weekTrend, currentEvent, eventState, EVENT_GOAL, trendMatch, eventMatch } from '../game/trends.js';
import { ctxFromSummary } from '../game/context.js';
import { fabricThumb } from '../render/thumbs.js';
import { dlg, closeDlg, closeMap, renderTop, toastX, refreshX } from './hud.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => n.toLocaleString('zh-CN');

// ---------- 品牌标志 ----------
export function logoSVG(b, size = 64) {
  const n = esc(b.name), ini = esc((/[A-Za-z]/.test(b.name) ? (b.name.match(/[A-Za-z]+/g).length > 1 ? b.name.match(/[A-Za-z]+/g).slice(0, 2).map(w => w[0]).join('') : b.name.replace(/[^A-Za-z]/g, '').slice(0, 2)) : b.name.slice(0, 1)).toUpperCase()), c = b.color || '#c4587a';
  const inner = {
    serif: `<circle cx="50" cy="50" r="46" fill="#fffaf3" stroke="${c}" stroke-width="3"/><circle cx="50" cy="50" r="40" fill="none" stroke="#c9a15e" stroke-width="1"/><text x="50" y="62" text-anchor="middle" font-family="Playfair Display, Didot, Georgia, serif" font-size="36" font-weight="700" fill="${c}">${ini}</text>`,
    script: `<rect x="4" y="4" width="92" height="92" rx="22" fill="${c}"/><text x="50" y="64" text-anchor="middle" font-family="Great Vibes, Snell Roundhand, cursive" font-size="46" fill="#fffaf3">${ini}</text>`,
    mono: `<rect x="6" y="6" width="88" height="88" fill="#1d1d1f"/><text x="50" y="60" text-anchor="middle" font-family="Helvetica Neue, Arial, sans-serif" font-size="30" font-weight="700" letter-spacing="3" fill="#fffaf3">${ini}</text><rect x="28" y="70" width="44" height="3" fill="${c}"/>`,
    crest: `<path d="M50 6 L88 20 V50 Q88 80 50 94 Q12 80 12 50 V20 Z" fill="#fffaf3" stroke="#c9a15e" stroke-width="3"/><path d="M50 14 L80 25 V50 Q80 74 50 86 Q20 74 20 50 V25 Z" fill="${c}"/><text x="50" y="62" text-anchor="middle" font-family="Playfair Display, Georgia, serif" font-size="30" fill="#fffaf3">${ini}</text><path d="M30 10 l4 -6 4 6 M62 10 l4 -6 4 6" stroke="#c9a15e" fill="none" stroke-width="2"/>`,
  }[b.logo || 'serif'];
  return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="${n}">${inner}</svg>`;
}

// ---------- 橱窗（SVG） ----------
function propSVG(id, x, y) {
  if (id === 'flowers') return `<g transform="translate(${x},${y})"><path d="M-10 0 L10 0 L6 -22 L-6 -22Z" fill="#c9a15e"/>${[[-8, -30, '#f08cab'], [0, -36, '#fff6f0'], [8, -30, '#c4587a'], [-3, -26, '#f6d36b'], [5, -40, '#f4a6bd']].map(([a, b, c]) => `<circle cx="${a}" cy="${b}" r="6" fill="${c}"/>`).join('')}</g>`;
  if (id === 'gifts') return `<g transform="translate(${x},${y})"><rect x="-16" y="-22" width="20" height="22" fill="#c4334f"/><rect x="-7" y="-22" width="3" height="22" fill="#f3cf6a"/><rect x="6" y="-14" width="16" height="14" fill="#7d63b8"/><rect x="12" y="-14" width="3" height="14" fill="#f3cf6a"/><path d="M-6 -22 q-6 -8 0 -8 q4 0 0 8 q6 -8 8 -6 q2 4 -8 6" fill="#f3cf6a"/></g>`;
  if (id === 'mirror') return `<g transform="translate(${x},${y})"><ellipse cx="0" cy="-34" rx="16" ry="24" fill="#dfe9f2" stroke="#c9a15e" stroke-width="4"/><path d="M-6 -46 l8 -6" stroke="#fff" stroke-width="3"/><path d="M-8 0 L0 -10 L8 0" stroke="#c9a15e" stroke-width="3" fill="none"/></g>`;
  if (id === 'balloons') return `<g transform="translate(${x},${y})">${[[-8, -56, '#f08cab'], [6, -64, '#9a7cc8'], [12, -48, '#f3cf6a']].map(([a, b, c]) => `<path d="M${a} ${b + 12} Q${a + 2} ${b + 30} 0 0" stroke="#86707b" fill="none"/><ellipse cx="${a}" cy="${b}" rx="9" ry="11" fill="${c}"/>`).join('')}</g>`;
  if (id === 'books') return `<g transform="translate(${x},${y})"><rect x="-18" y="-8" width="36" height="8" fill="#a24f6c"/><rect x="-15" y="-16" width="32" height="8" fill="#e8dcf6"/><rect x="-17" y="-24" width="34" height="8" fill="#2c4670"/><text x="0" y="-18" font-size="6" text-anchor="middle" fill="#fff" font-family="Georgia">VOGUISH</text></g>`;
  return '';
}
export function windowSVG(items, win, props, b) {
  const bg = { garden: `<rect width="400" height="220" fill="#e7f0e2"/>${Array.from({ length: 60 }, (_, i) => `<circle cx="${(i * 67) % 400}" cy="${30 + (i * 41) % 160}" r="${5 + i % 4}" fill="${['#f4a6bd', '#fff4f6', '#7fae74', '#9ccb8a'][i % 4]}" opacity=".8"/>`).join('')}`,
    paris: `<rect width="400" height="220" fill="#1e2a4e"/>${Array.from({ length: 40 }, (_, i) => `<circle cx="${(i * 97) % 400}" cy="${(i * 53) % 120}" r="1.2" fill="#fff6dc"/>`).join('')}<path d="M300 220 L318 70 L322 50 L326 70 L344 220Z M308 160 h28 M312 120 h20" fill="none" stroke="#f3cf6a" stroke-width="2.5" opacity=".7"/>`,
    minimal: `<rect width="400" height="220" fill="#f7f5f2"/><rect y="180" width="400" height="40" fill="#ecebe8"/>`,
    festive: (() => { const ev = currentEvent(); const P = ev ? ev.palette : ['#7d1d2c', '#1f5c45', '#d4b27a']; return `<rect width="400" height="220" fill="${P[1]}"/>${Array.from({ length: 40 }, (_, i) => `<circle cx="${(i * 89) % 400}" cy="${(i * 37) % 180}" r="${2 + i % 5}" fill="${P[2]}" opacity=".45"/>`).join('')}<path d="M0 22 ${Array.from({ length: 8 }, (_, i) => `Q${i * 50 + 25} 48 ${i * 50 + 50} 22`).join(' ')}" stroke="${P[0]}" stroke-width="6" fill="none"/>`; })() }[win] || '';
  const n = items.length, slot = 320 / Math.max(1, n);
  const looks = items.map((it, i) => { const cx = 40 + slot * (i + 0.5), w = Math.min(86, slot - 8); return `<g><ellipse cx="${cx}" cy="206" rx="${w * 0.42}" ry="5" fill="#000" opacity=".12"/><image href="${it.img}" x="${cx - w / 2}" y="${200 - w * 1.45}" width="${w}" height="${w * 1.45}" preserveAspectRatio="xMidYMid slice" clip-path="url(#arch${i})"/><clipPath id="arch${i}"><path d="M${cx - w / 2} 200 V${200 - w * 1.45 + w / 2} a${w / 2} ${w / 2} 0 0 1 ${w} 0 V200Z"/></clipPath><path d="M${cx - w / 2} 200 V${200 - w * 1.45 + w / 2} a${w / 2} ${w / 2} 0 0 1 ${w} 0 V200" fill="none" stroke="#c9a15e" stroke-width="2"/></g>`; }).join('');
  const lights = props.includes('lights') ? Array.from({ length: 16 }, (_, i) => `<circle cx="${12 + i * 25}" cy="${12 + Math.sin(i) * 4}" r="3.5" fill="${['#ffe6a8', '#ff9fb8', '#9fd8ff'][i % 3]}"/>`).join('') : '';
  const pr = props.filter(p => p !== 'lights').map((p, i) => propSVG(p, i % 2 ? 380 - Math.floor(i / 2) * 34 : 22 + Math.floor(i / 2) * 34, 210)).join('');
  return `<svg viewBox="-20 -60 440 300" class="win" role="img" aria-label="橱窗预览">
    <rect x="-20" y="-60" width="440" height="300" fill="#2a2630"/><rect x="-14" y="-54" width="428" height="40" fill="#1d1d1f"/>
    <text x="200" y="-27" text-anchor="middle" font-family="Playfair Display, Georgia, serif" font-size="22" letter-spacing="6" fill="#f3cf6a">${esc((b?.name || 'MAISON').toUpperCase())}</text>
    <g>${bg}${looks}${pr}${lights}</g><rect x="0" y="0" width="400" height="220" fill="url(#glass)"/>
    <defs><linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/><stop offset=".55" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
    <rect x="0" y="0" width="400" height="220" fill="none" stroke="#c9a15e" stroke-width="6"/><path d="M-14 -14 h428" stroke="#c9a15e" stroke-width="3"/></svg>`;
}

// ---------- 品牌精品店 ----------
export function openBoutique() {
  if (!profile.brand) return brandSetup();
  const b = profile.brand, T = tier(b.fans);
  const avail = state.wardrobe.filter(w => !w.launched);
  const last = b.launches.slice().reverse();
  const box = dlg(`<div class="bhead">${logoSVG(b, 72)}<div><h2 style="text-align:left">${esc(b.name)}</h2><p class="note" style="text-align:left">${esc(T.zh)} · 粉丝 <b>${fmt(b.fans)}</b> · ${esc(STYLES.find(s => s.id === b.style).zh)}风格 · 已发布 ${b.launches.length} 个系列</p></div></div>
    <div class="cafe"><div class="tipc"><h3>发布新系列</h3><p>从衣橱挑 3–5 件<b>没发布过</b>的作品，布置橱窗、定价，然后看一周销量。符合本周潮流和季节活动的作品卖得更好。</p>
      <p class="note">可用作品：${avail.length} 件${avail.length < 3 ? '（不够 3 件：去接单、参加时装周，或在「工作室」面板保存作品）' : ''}</p>
      <button class="pri" id="bNewL" ${avail.length < 3 ? 'disabled' : ''}>开始策划系列</button></div>
    <div class="tipc"><h3>往季系列</h3>${last.length ? `<ul class="hist">${last.slice(0, 6).map(L => `<li><b>${esc(L.name)}</b><span>${L.looks.length} 款 · 售出 ${L.looks.reduce((s, l) => s + l.units, 0)} 件 · ${money(L.coins)}</span></li>`).join('')}</ul>` : '<p class="note">还没有发布过系列。</p>'}</div></div>
    <div class="actions"><button id="bEdit">修改品牌</button></div>`);
  box.querySelector('#bNewL').onclick = () => launchWizard();
  box.querySelector('#bEdit').onclick = () => brandSetup(b);
}
function brandSetup(cur = null) {
  const dyes = ownedDyes().slice(0, 16);
  const f = { name: cur?.name || '', logo: cur?.logo || 'serif', color: cur?.color || dyes.find(d => d.id === 'crimson')?.hex || '#c4587a', style: cur?.style || 'elegant' };
  const draw = () => {
    const b = dlg(`<h2>${cur ? '修改品牌' : '创立你的品牌'}</h2><p class="note">品牌决定你的系列卖给谁：风格对路的作品更好卖。</p>
      <div class="bsetup"><div>
        <div class="row"><span>品牌名</span><input type="text" id="bName" maxlength="14" placeholder="例如 Maison Lune / 绣月" value="${esc(f.name)}" style="grid-column:span 2"></div>
        <h3>标志</h3><div class="logos">${LOGOS.map(l => `<button data-l="${l}" class="${f.logo === l ? 'on' : ''}">${logoSVG({ ...f, name: f.name || 'Maison', logo: l }, 56)}</button>`).join('')}</div>
        <h3>品牌色</h3><div class="dyes">${dyes.map(d => `<button data-c="${d.hex}" class="${f.color === d.hex ? 'sel' : ''}"><i style="background:${d.hex}"></i>${esc(d.zh)}</button>`).join('')}</div>
        <h3>风格定位</h3><div class="themes">${STYLES.map(s => `<button data-s="${s.id}" class="${f.style === s.id ? 'on' : ''}"><b>${s.zh}</b><small>${esc(s.desc)}</small></button>`).join('')}</div>
      </div><div class="bprev">${logoSVG({ ...f, name: f.name || 'Maison' }, 120)}<b>${esc(f.name || 'Maison')}</b><small>${esc(STYLES.find(s => s.id === f.style).zh)}</small></div></div>
      <div class="actions"><button class="pri" id="bOk">${cur ? '保存' : '创立品牌'}</button></div>`);
    const nm = b.querySelector('#bName'); nm.oninput = () => { f.name = nm.value; b.querySelector('.bprev b').textContent = f.name || 'Maison'; };
    b.querySelectorAll('[data-l]').forEach(x => x.onclick = () => { f.logo = x.dataset.l; draw(); });
    b.querySelectorAll('[data-c]').forEach(x => x.onclick = () => { f.color = x.dataset.c; draw(); });
    b.querySelectorAll('[data-s]').forEach(x => x.onclick = () => { f.style = x.dataset.s; draw(); });
    b.querySelector('#bOk').onclick = () => {
      if (!f.name.trim()) { toastX('先给品牌起个名字'); nm.focus(); return; }
      if (cur) { Object.assign(cur, { name: f.name.trim().slice(0, 14), logo: f.logo, color: f.color, style: f.style }); saveProfile(); }
      else createBrand(f);
      refreshX(); toastX(cur ? '品牌已更新' : `「${f.name}」开业啦！`); openBoutique();
    };
    if (!cur) setTimeout(() => nm.focus(), 50);
  };
  draw();
}
function chip(ok, zh) { return `<span class="tchip ${ok ? 'ok' : ''}">${esc(zh)}</span>`; }
function launchWizard() {
  const avail = state.wardrobe.filter(w => !w.launched).slice().reverse();
  const W = { step: 1, sel: [], window: 'garden', props: ['flowers', 'lights'], prices: {}, name: `${new Date().getFullYear()} ${currentEvent() ? currentEvent().zh.replace(/限定|周|节|季/g, '') + '系列' : '新系列'}` };
  const items = () => W.sel.map(id => state.wardrobe.find(w => w.id === id)).filter(Boolean);
  const draw = () => {
    const steps = ['挑选作品', '布置橱窗', '定价发布'];
    const head = `<h2>策划新系列</h2><ol class="steps">${steps.map((s, i) => `<li class="${W.step === i + 1 ? 'on' : W.step > i + 1 ? 'done' : ''}">${i + 1}. ${s}</li>`).join('')}</ol>`;
    let body = '';
    if (W.step === 1) {
      body = `<p class="note">选 3–5 件（已选 ${W.sel.length}）。标签表示是否符合本周潮流、季节活动。</p><div class="pick">${avail.map(w => {
        const a = lookAppeal(w); const on = W.sel.includes(w.id);
        return `<button class="pk ${on ? 'on' : ''}" data-id="${w.id}"><img src="${w.img}" alt=""><b>${esc(w.name)}</b><span>${w.meta ? chip(a.t > 1, a.t >= 2 ? '潮流 ×2' : a.t > 1 ? '潮流 ×1.3' : '非潮流') + (a.em ? chip(a.e > 1, a.e > 1 ? '活动款' : '非活动款') : '') : chip(false, '旧作品')}</span></button>`;
      }).join('')}</div>`;
    }
    if (W.step === 2) {
      body = `<div class="wgrid"><div>${windowSVG(items(), W.window, W.props, profile.brand)}</div><div>
        <h3>橱窗主题</h3><div class="chips">${WINDOWS.map(w => `<button data-w="${w.id}" class="${W.window === w.id ? 'on' : ''}">${w.zh}</button>`).join('')}</div>
        <h3>道具（最多 3 件）</h3><div class="chips">${PROPS.map(([id, zh]) => `<button data-p="${id}" class="${W.props.includes(id) ? 'on' : ''}">${zh}</button>`).join('')}</div>
        <p class="note">每件道具 +5% 客流；主题与当前季节活动相符再 +15%，与品牌风格相配也有加成。</p></div></div>`;
    }
    if (W.step === 3) {
      body = `<div class="row"><span>系列名</span><input type="text" id="lName" maxlength="16" value="${esc(W.name)}" style="grid-column:span 2"></div>
        <div class="prices">${items().map(it => {
          const P0 = refPrice(it), p = W.prices[it.id] ?? P0, cost = lookCost(it.meta || {});
          return `<div class="pr"><img src="${it.img}" alt=""><div><b>${esc(it.name)}</b><small>成本 ¥${cost} · 建议 ¥${P0}</small>
            <div class="row"><span>售价</span><input type="range" data-pp="${it.id}" min="${Math.round(cost * 1.1 / 10) * 10}" max="${Math.round(P0 * 2 / 10) * 10}" step="10" value="${p}"><output>¥${p}</output></div>
            <small>预计需求：<b class="dem">${demandLevel(it, p)}</b></small></div></div>`;
        }).join('')}</div>`;
    }
    const nav = `<div class="actions">${W.step > 1 ? '<button id="wBack">上一步</button>' : '<button id="wCancel">取消</button>'}${W.step < 3 ? `<button class="pri" id="wNext" ${W.step === 1 && (W.sel.length < 3 || W.sel.length > 5) ? 'disabled' : ''}>下一步</button>` : '<button class="pri" id="wGo">发布系列！</button>'}</div>`;
    const b = dlg(head + body + nav);
    b.querySelectorAll('[data-id]').forEach(x => x.onclick = () => { const id = x.dataset.id; if (W.sel.includes(id)) W.sel = W.sel.filter(s => s !== id); else if (W.sel.length < 5) W.sel.push(id); else toastX('最多 5 件'); draw(); });
    b.querySelectorAll('[data-w]').forEach(x => x.onclick = () => { W.window = x.dataset.w; draw(); });
    b.querySelectorAll('[data-p]').forEach(x => x.onclick = () => { const id = x.dataset.p; if (W.props.includes(id)) W.props = W.props.filter(p => p !== id); else if (W.props.length < 3) W.props.push(id); else toastX('最多 3 件道具'); draw(); });
    b.querySelectorAll('[data-pp]').forEach(x => x.oninput = () => { const id = x.dataset.pp; W.prices[id] = +x.value; x.nextElementSibling.textContent = '¥' + x.value; x.closest('.pr').querySelector('.dem').textContent = demandLevel(state.wardrobe.find(w => w.id === id), +x.value); });
    const ln = b.querySelector('#lName'); if (ln) ln.oninput = () => { W.name = ln.value; };
    const bk = b.querySelector('#wBack'); if (bk) bk.onclick = () => { W.step--; draw(); };
    const cc = b.querySelector('#wCancel'); if (cc) cc.onclick = openBoutique;
    const nx = b.querySelector('#wNext'); if (nx) nx.onclick = () => { W.step++; draw(); };
    const go = b.querySelector('#wGo'); if (go) go.onclick = () => launch(items(), W);
  };
  draw();
}
function launch(items, W) {
  const prices = items.map(it => W.prices[it.id] ?? refPrice(it));
  const R = simulateLaunch({ items, prices, window: W.window, props: W.props, name: W.name });
  items.forEach(it => { it.launched = R.id; }); saveWardrobe();
  const up = earn(R.coins, 40 + items.length * 10, 1);
  // 季节活动进度：每件活动款 +1
  const ev = currentEvent(); let evAdd = 0;
  if (ev) { const st = eventState(ev); for (const l of R.looks) if (l.a.e > 1 && st.n < EVENT_GOAL) { st.n++; evAdd++; } saveProfile(); }
  renderTop(); refreshX();
  const max = Math.max(1, ...R.daily);
  const days = ['首发日', '周二', '周三', '周四', '周五', '周六', '周日'];
  const b = dlg(`<h2>「${esc(R.name)}」发售一周</h2><p class="note">${esc(profile.brand.name)} · 橱窗客流 ×${R.winMult.toFixed(2)}</p>
    <div class="sales"><svg viewBox="0 0 420 170" class="bars" role="img" aria-label="每日营业额">${R.daily.map((v, i) => `<g><rect x="${14 + i * 58}" y="${140 - v / max * 120}" width="40" height="${v / max * 120}" rx="6" fill="url(#bg)" style="animation-delay:${i * 0.12}s"/><text x="${34 + i * 58}" y="158" text-anchor="middle" font-size="11" fill="#86707b">${days[i]}</text><text x="${34 + i * 58}" y="${134 - v / max * 120}" text-anchor="middle" font-size="10" fill="#7a3f58">¥${v >= 10000 ? (v / 10000).toFixed(1) + '万' : fmt(v)}</text></g>`).join('')}
      <defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e481a1"/><stop offset="1" stop-color="#c58be0"/></linearGradient></defs></svg>
      <div class="kpis"><div><small>营业额</small><b>¥${fmt(R.revenue)}</b></div><div><small>利润</small><b>¥${fmt(R.profit)}</b></div><div><small>新增粉丝</small><b>+${fmt(R.fans)}</b></div><div><small>品牌分成</small><b>${money(R.coins, '+')}</b></div></div></div>
    <div class="looks">${R.looks.map(l => `<div class="lk ${l === R.best ? 'best' : ''}"><img src="${l.img}" alt=""><b>${esc(l.name)}</b><small>¥${l.price} · 售出 ${l.units} 件</small>${l === R.best ? '<em>爆款</em>' : ''}</div>`).join('')}</div>
    <h3>评价</h3><ul class="reviews">${R.reviews.map(r => `<li><b>${esc(r.who)}</b>${esc(r.say)}</li>`).join('')}</ul>
    <p class="gain">${money(R.coins, '+')} · 经验 +${40 + items.length * 10}${evAdd ? ` · ${esc(ev.zh)}进度 +${evAdd}` : ''}${up ? ` · <b class="lvup">升级！${esc(up.zh)}</b>` : ''}</p>
    <div class="actions"><button id="bBack">回精品店</button></div>`);
  b.querySelector('#bBack').onclick = openBoutique;
}

// ---------- 旅行车站 ----------
export function openStation() {
  const st = profile.travel.stamps;
  const b = dlg(`<h2>旅行车站</h2><p class="note">买一张通行证，就能随时去那座城市的集市。每座城市有只在当地卖的特产面料和限定染料。</p>
    <div class="cities">${CITIES.map(c => {
      const ok = visited(c.id), can = canTravel(c);
      return `<div class="city ${ok ? 'have' : ''}">${citySVG(c, 320, 180)}<div class="cb"><b>${c.zh} <small>${esc(c.en)}</small></b><p>${esc(c.desc)}</p>
        <div class="cf">${cityFabrics(c.id).map(f => `<img src="${fabricThumb(f.id)}" alt="${esc(f.zh)}" title="${esc(f.zh)}">`).join('')}${c.dyes.map(d => `<i style="background:${d.hex}" title="${esc(d.zh)}"></i>`).join('')}</div>
        ${ok ? `<button class="pri" data-go="${c.id}">出发去${c.zh}</button>` : can ? `<button class="pri" data-buy="${c.id}" ${profile.coins < c.ticket ? 'disabled' : ''}>${money(c.ticket)} 买通行证</button>` : `<button disabled>Lv.${c.lv} 解锁</button>`}</div></div>`;
    }).join('')}</div>
    <h3>旅行邮票册</h3><div class="stamps">${st.length ? st.slice(-14).reverse().map(s => `<span title="${new Date(s.t).toLocaleDateString('zh-CN')}">${stampSVG(cityById(s.city), 56)}</span>`).join('') : '<p class="note">每到一座城市，都会盖一枚邮戳。</p>'}</div>`);
  b.querySelectorAll('[data-buy]').forEach(x => x.onclick = () => { const c = cityById(x.dataset.buy); if (buyTicket(c)) { renderTop(); toastX(`拿到了去${c.zh}的通行证！`); openCity(c.id); } });
  b.querySelectorAll('[data-go]').forEach(x => x.onclick = () => openCity(x.dataset.go));
}
export function openCity(id) {
  const c = cityById(id);
  const first = stamp(c);
  const fabs = cityFabrics(id);
  const ownF = f => profile.sandbox || profile.owned.fabrics.includes(f.id), ownD = d => profile.sandbox || profile.owned.dyes.includes(d.id);
  const b = dlg(`<div class="cityhead">${citySVG(c, 900, 200)}<div class="greet"><b>${esc(c.greet.split('：')[0])}</b><span>${esc(c.greet.split('：')[1] || '')}</span></div></div>
    <h2>${c.zh}集市</h2><p class="note">${money(profile.coins)}${first ? ' · 新邮戳已盖到邮票册' : ''}</p>
    <h3>特产面料</h3><div class="shop">${fabs.map(f => `<div class="item"><img src="${fabricThumb(f.id)}" alt=""><b>${esc(f.zh)}</b><small>${esc(f.note)} · 评判时算作「${esc({ satin: '缎面', jacquard: '提花织锦', crepe: '双绉', lace: '蕾丝', taffeta: '塔夫绸', tweed: '粗花呢', linen: '亚麻', wool: '羊毛呢', leather: '皮革' }[f.family] || f.family)}」</small>${ownF(f) ? '<span class="own">已拥有</span>' : `<button class="pri" data-bf="${f.id}" ${profile.coins < f.price ? 'disabled' : ''}>${money(f.price)}</button>`}</div>`).join('')}</div>
    <h3>限定染料</h3><div class="shop">${c.dyes.map(d => `<div class="item"><svg viewBox="0 0 100 100"><rect width="100" height="100" fill="#f4ece1"/><path d="M28 30 h44 l-6 52 q-16 8 -32 0 z" fill="#c9b8a6"/><ellipse cx="50" cy="30" rx="22" ry="7" fill="${d.hex}"/><path d="M30 42 h40 l-4 38 q-16 7 -32 0 z" fill="${d.hex}" opacity=".9"/></svg><b>${esc(d.zh)}</b><small>${d.hex.toUpperCase()} · ${c.zh}限定</small>${ownD(d) ? '<span class="own">已拥有</span>' : `<button class="pri" data-bd="${d.id}" ${profile.coins < d.price ? 'disabled' : ''}>${money(d.price)}</button>`}</div>`).join('')}</div>
    <div class="actions"><button id="cBack">回车站</button><button id="cHome">回小镇</button></div>`);
  b.classList.add('citydlg');
  b.querySelectorAll('[data-bf]').forEach(x => x.onclick = () => { const f = fabs.find(q => q.id === x.dataset.bf); if (buy('fabrics', f.id, f.price)) { renderTop(); refreshX(); toastX(`买到了 ${f.zh}！在「面料」面板里使用`); openCity(id); } });
  b.querySelectorAll('[data-bd]').forEach(x => x.onclick = () => { const d = c.dyes.find(q => q.id === x.dataset.bd); if (buy('dyes', d.id, d.price)) { renderTop(); refreshX(); toastX(`${d.zh}染料已入库`); openCity(id); } });
  b.querySelector('#cBack').onclick = openStation;
  b.querySelector('#cHome').onclick = closeDlg;
}

// ---------- 潮流公告 ----------
export function openTrends(designCtxNow) {
  const tr = weekTrend(), ev = currentEvent(), st = ev ? eventState(ev) : null;
  const tm = designCtxNow ? trendMatch(designCtxNow, tr) : null, em = designCtxNow && ev ? eventMatch(designCtxNow, ev) : null;
  const card = (k, big, small, ok) => `<div class="tcard ${ok ? 'ok' : ''}"><small>${k}</small>${big}<b>${esc(small)}</b>${ok ? '<em>当前作品已符合</em>' : ''}</div>`;
  const b = dlg(`<h2>潮流公告 · 第 ${tr.key.week} 周</h2><p class="note">每周一换。交付订单时：符合 1 条潮流报酬 ×1.3，符合 2 条以上 ×2；品牌系列同理。</p>
    <div class="tcards">
      ${card('流行色', `<i class="tsw" style="background:${tr.color.hex}"></i>`, tr.color.zh, tm && tm.list[0].ok)}
      ${card('流行面料', `<img src="${fabricThumb(tr.fabric.ids[0])}" alt="">`, tr.fabric.zh, tm && tm.list[1].ok)}
      ${card('流行单品', '<span class="tic">✂</span>', tr.item.zh, tm && tm.list[2].ok)}
      ${card('流行元素', '<span class="tic">✦</span>', tr.detail.zh, tm && tm.list[3].ok)}
    </div>
    ${ev ? `<div class="evcard" style="--e1:${ev.palette[0]};--e2:${ev.palette[1]};--e3:${ev.palette[2]}"><div><small>季节活动 · ${ev.from[0]}月${ev.from[1]}日 – ${ev.to[0]}月${ev.to[1]}日</small><h3>${esc(ev.zh)}</h3><p>${esc(ev.desc)}</p>
      <ul class="chk">${ev.checks.map((k, i) => `<li class="${em && em.list[i].ok ? 'ok' : ''}">${esc(k.zh)}</li>`).join('')}</ul></div>
      <div class="evp"><b>${st.n}/${EVENT_GOAL}</b><small>交付或发售 ${EVENT_GOAL} 件全部符合的作品</small>
      <button class="pri" id="evClaim" ${st.n >= EVENT_GOAL && !st.claimed ? '' : 'disabled'}>${st.claimed ? '已领取' : `${money(ev.reward)} 领取奖励`}</button></div></div>` : '<p class="note">现在没有进行中的季节活动。</p>'}
    <div class="actions"><button id="trGo" class="pri">去工作室按潮流设计</button></div>`);
  const cl = b.querySelector('#evClaim'); if (cl) cl.onclick = () => { st.claimed = true; earn(ev.reward, 60, 2); saveProfile(); renderTop(); toastX(`领取了${ev.zh}奖励 ${ev.reward} 纽扣！`); openTrends(designCtxNow); };
  b.querySelector('#trGo').onclick = () => { closeDlg(); closeMap(); };
}
