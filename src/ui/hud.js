import { openPractice, practiceStats } from './practice.js';
import { pickGames, getGame, addSkill, skillBonus, skillsHTML, fineUnlocked, FINE_MIN, skillLv, SKILLS } from './craft.js';
import { money, moneyText, COIN, tape, PIN, stamp, CHALK_TICK } from './motif.js';
import { cutTransition } from './transition.js';
import * as sfx from './sfx.js';
import { FABRIC_GROUPS } from '../render/fabrics.js';
import { linkify } from './glossary.js';
// 游戏层界面：顶栏纽扣/等级、任务卡、玩法大厅、订单看板、商店、结算、时装周走秀
import { state } from '../core/store.js';
import { bindWardrobeDelete } from './panels.js';
import { profile, saveProfile, level, earn, buy, canUseFabric, canUseTrim, canUseGarment, GARMENT_LEVEL, GARMENT_PRICE, shopFabrics, DYES, PALETTE_PRICE, MIX_PRICE, ownedDyes, canFreeColor, ACHIEVEMENTS, canClaimDaily, claimDaily } from '../game/progress.js';
import { Town3D, LOCATIONS } from '../town/town3d.js';
import { openBoutique, openStation, openTrends } from './townui.js';
import { openPhoto, closePhoto, loadPhotos } from './photo.js';
import { weekTrend, trendMatch, currentEvent, eventMatch, eventState, eventProgress, EVENT_GOAL } from '../game/trends.js';
import { designCtx } from '../game/context.js';
import { makeOrder, orderType, gradeOrder, avatarSVG } from '../game/customers.js';
import { CAREER, careerStatus } from '../game/career.js';
import { THEMES, judge, judgeSVG, JUDGES } from '../game/fashionweek.js';
import { fabricThumb, trimThumb, edgeThumb } from '../render/thumbs.js';
import { TRIMS, EDGE_TRIMS, TRIM_PRICE, TRIM_GROUPS } from '../render/trims.js';
import { getGarment, GARMENTS } from '../patterns/blocks.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export { COIN } from './motif.js';
const STAR = n => `<span class="stars">${'★'.repeat(n)}<span class="off">${'★'.repeat(3 - n)}</span></span>`;
export const session = { mode: 'free', order: null, careerId: null, week: null };
let X = null; // 主程序提供的接口
export const toastX = m => X && X.toast(m);
export const refreshX = () => X && X.refresh();

export function initHUD(ctx) {
  X = ctx;
  try { Object.assign(session, JSON.parse(localStorage.getItem('atelier.session') || '{}')); } catch (e) { /* 忽略 */ }
  if (session.week && session.week.endAt < Date.now()) session.week = null, session.mode = session.mode === 'week' ? 'free' : session.mode;
  document.getElementById('bPlay').onclick = openMap;
  document.getElementById('bShop').onclick = () => openShop();
  document.getElementById('mapEnter').onclick = closeMap;
  document.getElementById('mapClose').onclick = closeMap;
  document.getElementById('mapTod').onclick = () => { const order = ['auto', 'day', 'dusk', 'night']; profile.tod = order[(order.indexOf(profile.tod || 'auto') + 1) % 4]; saveProfile(); applyTod(); X.toast({ auto: '光线：跟随现实时间', day: '光线：白天', dusk: '光线：黄昏', night: '光线：夜晚' }[profile.tod]); };
  document.getElementById('mapHome').onclick = () => town && town.home();
  document.getElementById('mapSbx').onchange = e => { profile.sandbox = e.target.checked; saveProfile(); X.refresh(); };
  renderTop(); renderQuest(); initQuestCard();
  setInterval(() => { renderQuest(); }, 700);
  setTimeout(openMap, 300);
}
const saveSession = () => { try { localStorage.setItem('atelier.session', JSON.stringify(session)); } catch (e) { /* 忽略 */ } };

export function renderTop() {
  const L = level();
  document.getElementById('hudCoins').innerHTML = `${money(profile.coins)}`;
  document.getElementById('hudLevel').innerHTML = tape(L);
  document.getElementById('hudLevel').title = L.next ? `软尺量到 ${Math.round(L.pct * 150)} cm 就升级（经验 ${profile.xp} / ${L.next.xp}）` : '已满级';
}

// ---------- 对话框 ----------
export function dlg(html, wide = true) {
  const d = document.getElementById('dlgGame'); const b = d.querySelector('.dlgBox');
  b.className = 'dlgBox game' + (wide ? ' wide' : '');
  b.innerHTML = '<button class="x" aria-label="关闭" title="关闭（Esc）">✕</button>' + html;
  if (d.hidden) sfx.paper();
  d.hidden = false;
  b.querySelector('.x').onclick = closeDlg;
  d.onclick = e => { if (e.target === d) closeDlg(); };
  return b;
}
export function closeDlg() { document.getElementById('dlgGame').hidden = true; }
export function endRunway() { const d = document.getElementById('runway'); if (!d || d.hidden) return false; d.hidden = true; X && X.runway(false); return true; }

// ---------- 玩法大厅 ----------
const ART = {
  studio: '<svg viewBox="0 0 160 90"><rect width="160" height="90" fill="#f6d7e1"/><rect x="0" y="62" width="160" height="28" fill="#c99b74"/><rect x="18" y="20" width="44" height="36" rx="4" fill="#fffaf3" stroke="#a24f6c"/><path d="M24 30h30M24 38h24M24 46h28" stroke="#c4587a" stroke-width="2"/><circle cx="110" cy="34" r="12" fill="#eec1a2"/><path d="M92 70 Q96 48 110 48 Q124 48 128 70 Z" fill="#7d63b8"/><path d="M98 30 Q100 16 110 16 Q122 16 122 30 Q116 22 104 24 Z" fill="#2b1d18"/></svg>',
  career: '<svg viewBox="0 0 160 90"><rect width="160" height="90" fill="#e8dcf6"/><path d="M10 78 L50 60 L90 66 L130 40 L150 30" fill="none" stroke="#7d63b8" stroke-width="3" stroke-dasharray="6 4"/><circle cx="50" cy="60" r="7" fill="#c4587a"/><circle cx="90" cy="66" r="7" fill="#c4587a"/><circle cx="130" cy="40" r="7" fill="#fff" stroke="#7d63b8" stroke-width="2"/><path d="M144 16 l4 8 9 1 -7 6 2 9 -8 -5 -8 5 2 -9 -7 -6 9 -1 z" fill="#e6b85c"/></svg>',
  week: '<svg viewBox="0 0 160 90"><rect width="160" height="90" fill="#231a2b"/><path d="M50 0 L80 90 L110 0" fill="#fff" opacity=".12"/><rect x="40" y="70" width="80" height="6" fill="#c9a46a"/><path d="M80 22 q-8 0 -9 10 l-6 38 h30 l-6 -38 q-1 -10 -9 -10z" fill="#f08cab"/><circle cx="80" cy="18" r="5" fill="#efe6da"/><circle cx="22" cy="20" r="2" fill="#fff"/><circle cx="140" cy="30" r="2" fill="#fff"/><circle cx="120" cy="12" r="1.5" fill="#fff"/></svg>',
  free: '<svg viewBox="0 0 160 90"><rect width="160" height="90" fill="#f7e6cc"/><path d="M30 70 L60 20 L90 70 Z" fill="none" stroke="#6e4a3a" stroke-width="2"/><path d="M38 60 Q60 50 82 60" fill="none" stroke="#c4587a" stroke-width="2" stroke-dasharray="4 3"/><path d="M110 20 l30 40" stroke="#b8894f" stroke-width="4" stroke-linecap="round"/><circle cx="108" cy="17" r="5" fill="none" stroke="#b8894f" stroke-width="3"/><circle cx="114" cy="27" r="5" fill="none" stroke="#b8894f" stroke-width="3"/></svg>',
};
// ---------- 3D 小镇 ----------
let town = null;
const todNow = () => { const p = profile.tod || 'auto'; if (p !== 'auto') return p; const h = new Date().getHours(); return h >= 6 && h < 17 ? 'day' : h >= 17 && h < 19 ? 'dusk' : 'night'; };
function applyTod() { if (!town) return; town.setTimeOfDay(todNow()); document.getElementById('mapTod').textContent = { day: '☀', dusk: '◐', night: '☾' }[todNow()]; document.getElementById('mapTod').title = '切换光线（当前：' + ({ auto: '自动', day: '白天', dusk: '黄昏', night: '夜晚' }[profile.tod || 'auto']) + '）'; }
let mapBooted = false;
export function openMap() {
  if (mapBooted && document.getElementById('map').hidden) return cutTransition(openMapNow);
  mapBooted = true; openMapNow();
}
function openMapNow() {
  closeDlg(); closePhoto();
  const el = document.getElementById('map');
  el.hidden = false;
  X && X.setMapOpen && X.setMapOpen(true);
  const tip = document.getElementById('mapTip');
  if (!town) {
    try {
      town = new Town3D(document.getElementById('town'), document.getElementById('townLabels'), {
        onEnter: id => { tip.hidden = true; enterLoc(id); },
        onHover: (id, e) => {
          if (!id || !e) { tip.hidden = true; return; }
          const r = el.getBoundingClientRect(); tip.hidden = false; tip.textContent = LOCATIONS[id][2];
          tip.style.left = Math.min(e.clientX - r.left + 16, r.width - 250) + 'px'; tip.style.top = (e.clientY - r.top + 16) + 'px';
        },
      });
    } catch (err) { console.error(err); X.toast('3D 小镇加载失败：' + err.message); el.hidden = true; return; }
  }
  const ev = currentEvent(), tr = weekTrend();
  town.setSeason(ev ? ev.deco : 'none'); town.setPoster(tr, ev); town.setBoutique(profile.brand);
  applyTod();
  const nextLv = CAREER.find(lv => !profile.career[lv.id]);
  const st = ev ? eventState(ev) : null;
  town.setBadges({
    school: `${practiceStats().badges.length} 枚徽章`, commission: `${boardOrders().length} 单`, cafe: canClaimDaily() ? '可领取' : '', academy: nextLv ? `第 ${CAREER.indexOf(nextLv) + 1} 关` : '',
    runway: session.mode === 'week' ? '比赛中' : '', studio: session.mode !== 'free' ? '进行中' : '',
    gallery: `${ACHIEVEMENTS.filter(a => a.t(profile)).length}/${ACHIEVEMENTS.length}`,
    kiosk: st && st.n >= EVENT_GOAL && !st.claimed ? '可领奖' : `第${tr.key.week}周`, boutique: profile.brand ? '' : '可创立', station: profile.travel.passes.length ? '' : '新',
  });
  const h = new Date().getHours();
  document.getElementById('mapHello').textContent = `${h < 11 ? '早上好' : h < 18 ? '下午好' : '晚上好'}，${profile.brand ? profile.brand.name + ' 的主理人' : level().zh}`;
  document.getElementById('mapSub').textContent = `Lv.${level().n} · ${profile.coins} 纽扣 · 已交付 ${profile.delivered} 单 · 点击建筑或名牌进入 · 拖动旋转视角`;
  document.getElementById('mapSbx').checked = !!profile.sandbox;
  const evb = document.getElementById('mapEvt');
  if (ev) { evb.hidden = false; evb.innerHTML = `<i style="background:linear-gradient(135deg,${ev.palette.join(',')})"></i><span><b>${esc(ev.zh)}</b> 进行中 · ${st.n}/${EVENT_GOAL}</span>`; evb.onclick = () => enterLoc('kiosk'); }
  else evb.hidden = true;
  town.start();
  if (!town._userMoved) requestAnimationFrame(() => town.home()); // 名牌、底栏都排好后再取一次景
  profile.onboarded = true; saveProfile();
}
export function photoFromStudio() { openPhoto({ ...X, openMap, back: () => X.onEnterStudio() }); }
export function closeMap() { if (document.getElementById('map').hidden) return; cutTransition(closeMapNow); }
function closeMapNow() { document.getElementById('map').hidden = true; if (town) town.stop(); X && X.setMapOpen && X.setMapOpen(false); X && X.onEnterStudio && X.onEnterStudio(); }
function enterLoc(id) {
  if (id === 'studio') return closeMap();
  if (id === 'mall') return openShop();
  if (id === 'runway') return openWeek();
  if (id === 'academy') return openCareer();
  if (id === 'school') return openPractice();
  if (id === 'commission') return openBoard();
  if (id === 'dye') return openDyeHouse();
  if (id === 'gallery') return openGallery();
  if (id === 'cafe') return openCafe();
  if (id === 'station') return openStation();
  if (id === 'boutique') return openBoutique();
  if (id === 'kiosk') return openTrends(ctx());
  if (id === 'photo') { closeMap(); return openPhoto({ ...X, openMap, back: null }); }
}

export function openHub() {
  profile.onboarded = true; saveProfile();
  const L = level();
  const done = Object.keys(profile.career).length;
  const b = dlg(`<h2>欢迎来到裁梦工坊</h2>
    <p class="note">${esc(L.zh)} · Lv.${L.n} · ${profile.coins} 纽扣 · 已交付 ${profile.delivered} 单 · 生涯 ${done}/${CAREER.length} 关</p>
    <div class="modes">
      <button data-mode="studio">${ART.studio}<b>工作室接单</b><small>顾客带着需求和尺寸上门，做好交付拿报酬与口碑，攒钱买新面料。</small></button>
      <button data-mode="career">${ART.career}<b>设计师生涯</b><small>9 个教学关卡：收省、弧线、绱袖、导入纸样、输出打版图。</small></button>
      <button data-mode="week">${ART.week}<b>时装周挑战</b><small>限时主题赛，三位评委打分，与其他工作室排名，然后走秀。</small></button>
      <button data-mode="free">${ART.free}<b>自由创作</b><small>不设目标，用已解锁的面料和服型随意打版。</small></button>
    </div>
    <label class="chk" style="margin-top:10px"><input type="checkbox" id="sbx" ${profile.sandbox ? 'checked' : ''}> 沙盒模式：全部面料、配件与服型直接解锁（不影响进度）</label>`);
  b.querySelectorAll('[data-mode]').forEach(x => x.onclick = () => { const m = x.dataset.mode; closeDlg(); if (m === 'studio') openBoard(); else if (m === 'career') openCareer(); else if (m === 'week') openWeek(); else { session.mode = 'free'; saveSession(); renderQuest(); } });
  b.querySelector('#sbx').onchange = e => { profile.sandbox = e.target.checked; saveProfile(); X.refresh(); };
}

// ---------- 工作室：订单看板 ----------
function boardOrders() {
  if (!profile.board || profile.board.length < 3) {
    profile.board = [];
    let seed = Date.now() % 1e9;
    while (profile.board.length < 3 && seed < Date.now() % 1e9 + 400) { const o = makeOrder(seed++ * 7919); if (canUseGarment(o.garment) && !profile.board.some(b => b.type === o.type)) profile.board.push(o); }
    // 做工技能总等级 ≥ 5：报酬最高的一单变成精工单
    if (fineUnlocked() && profile.board.length) { const top = profile.board.reduce((a, b) => b.pay > a.pay ? b : a); top.fine = true; }
    saveProfile();
  }
  return profile.board;
}
/** 急单：大约四张里有一张，交付时报酬 +20% */
export const isRush = o => !!o && (o.seed % 4) === 1;
function trendTag(o) {
  const tr = weekTrend(); const hit = { dress: '连衣裙', skirt: 'A 字裙', jacket: '外套西装', suit: '外套西装', shirt: '衬衫', pants: '裤装', trousers: '裤装', hoodie: '卫衣' }[o.garment] === tr.item.zh;
  return `<p class="ttag ${hit ? 'hot' : ''}">${hit ? `本周流行单品！再配上${esc(tr.color.zh)}或${esc(tr.fabric.zh.split('（')[0])}报酬 ×2` : `潮流提示：${esc(tr.color.zh)} · ${esc(tr.fabric.zh.split('（')[0])} · ${esc(tr.detail.zh)}`}</p>`;
}
export function openBoard() {
  const os = boardOrders();
  const b = dlg(`<h2>今日订单</h2><p class="note">选一位顾客接单。接单后人台会换成顾客的号型。报酬取决于需求、做工和加分项；同时符合本周潮流还能 ×1.3 或 ×2。</p>
    <div class="orders">${os.map((o, i) => { const t = orderType(o); return `<div class="order">${isRush(o) ? stamp('急', '急单 · 报酬 +20%', 'rush') : ''}${o.fine ? stamp('精', '精工单 · 做工达标 ×1.35', 'fine') : ''}<div class="oh">${avatarSVG(o.seed, o.gender, 64)}<div><b>${esc(o.name)}</b><small>${esc(t.occasion)} · ${esc(o.sizeId)} · ${esc(getGarment(o.garment).zh)}</small></div></div>
      <p class="say">“${linkify(t.say)}”</p><ul>${t.checks.map(c => `<li class="${c.bonus ? 'bonus' : ''}">${linkify(c.zh)}</li>`).join('')}</ul>${trendTag(o)}
      <div class="of"><span class="pay">${money(o.pay)} 起</span><button class="pri" data-take="${i}">接单</button></div></div>`; }).join('')}</div>
    <div class="actions"><button id="reroll">换一批订单</button></div>`);
  b.querySelectorAll('[data-take]').forEach(x => x.onclick = () => takeOrder(os[+x.dataset.take]));
  b.querySelector('#reroll').onclick = () => { profile.board = null; openBoard(); };
}
function takeOrder(o) {
  session.mode = 'studio'; session.order = o; saveSession();
  state.flags = {};
  X.applyOrder(o);
  closeDlg(); closeMap(); renderQuest();
  X.toast(`已接单：${o.name} 的${getGarment(o.garment).zh}（${o.sizeId}）`);
}
// ---------- 交付前的做工环节（可选小游戏） ----------
export function deliver() {
  const o = session.order; if (!o) return;
  const done = {};   // id -> {score, detail}
  const MG = pickGames(o);
  const menu = () => {
    const played = Object.keys(done).length;
    const avg = played ? Math.round(Object.values(done).reduce((a, r) => a + r.score, 0) / played) : 0;
    const sb = skillBonus(Object.keys(done));
    const b = dlg(`<h2>做工环节 <small class="en">Atelier Craft · 可选</small></h2>
      <p class="note">这一单的做工题是按你的作品出的（用了条纹面料、拉链或纽扣会出对应的题）。每个 10–20 秒，做工分最多让报酬 +20%，技能等级再加最多 +10%（评价至少一星时生效）。不想玩可以直接交付，不影响评价。</p>
      ${o.fine ? `<p class="trendhit">精工单：至少玩 2 个、做工平均 ≥ ${FINE_MIN} 分，报酬 ×1.35</p>` : ''}
      <div class="mgpick">${MG.map(m => `<button class="mgcard ${done[m.id] ? 'done' : ''}" data-mg="${m.id}"><span class="ic">${m.icon}</span><b>${m.zh}</b><small>${m.desc}</small>${m.need ? `<i class="mgneed">因为：${m.need}</i>` : ''}${done[m.id] ? `<em>${done[m.id].score} 分</em>` : `<em>${SKILLS.find(s => s.id === m.skill).zh} Lv.${skillLv(m.skill)}</em>`}</button>`).join('')}</div>
      ${played ? `<p class="trendhit">做工分 ${avg} · 报酬 +${Math.round(avg * 0.2)}%${sb ? ` · 技能 +${Math.round(sb * 100)}%` : ''}</p>` : ''}
      <details class="skd"><summary>我的做工技能</summary>${skillsHTML()}</details>
      <div class="actions"><button id="mgSkip">${played ? '交付' : '直接交付'}</button></div>`, false);
    b.querySelectorAll('[data-mg]').forEach(x => x.onclick = () => play(getGame(x.dataset.mg)));
    b.querySelector('#mgSkip').onclick = () => deliverNow(played ? { avg, n: played, bonus: sb, games: MG.filter(m => done[m.id]).map(m => `${m.zh} ${done[m.id].score}`) } : null);
  };
  const play = async m => {
    const b = dlg(`<div class="mg"></div>`, true);
    b.classList.add('mgdlg');
    document.getElementById('dlgGame').onclick = null;   // 拖动时松手在画面外不要误关
    const host = b.querySelector('.mg');
    const r = await m.play(host);
    if (!host.isConnected) return;
    done[m.id] = r;
    const up = addSkill(m.id, r.score);
    const res = document.createElement('div'); res.className = 'mgres';
    res.innerHTML = `<span class="stampwrap">${stamp(r.score >= 85 ? '优' : r.score >= 60 ? '良' : '可', m.zh)}</span><b>${r.score} 分</b><small>${esc(r.detail)}</small>${up ? `<p class="lvup">${esc(up.skill)}技能升到 Lv.${up.lv}！</p>` : ''}<button class="pri">好</button>`;
    host.appendChild(res); sfx.thunk();
    res.querySelector('button').onclick = menu;
  };
  menu();
}
function deliverNow(craft) {
  const o = session.order; if (!o) return;
  const c = ctx(), g = gradeOrder(o, c);
  const tm = trendMatch(c), mult = g.stars ? tm.mult : 1;
  const rush = isRush(o) && g.stars > 0;
  const cm = craft && g.stars ? 1 + craft.avg * 0.002 + (craft.bonus || 0) : 1;
  const fineOK = !!(o.fine && g.stars && craft && craft.n >= 2 && craft.avg >= FINE_MIN);
  const pay = Math.round(g.pay * mult * (rush ? 1.2 : 1) * cm * (fineOK ? 1.35 : 1));
  const evSt = g.stars >= 2 ? eventProgress(c) : null, ev = currentEvent();
  const up = earn(pay, g.xp, g.rep);
  profile.delivered++; profile.board = (profile.board || []).filter(b => b.id !== o.id); saveProfile();
  X.saveToWardrobe({ name: `${o.name} · ${orderType(o).occasion}`, stars: g.stars });
  session.order = null; session.mode = 'free'; saveSession();
  renderTop(); renderQuest();
  const b = dlg(`<div class="result">${g.stars ? `<span class="stampwrap">${stamp(g.stars >= 3 ? '优' : '完成', '裁梦工坊 · 验收')}</span>` : ''}<div class="rh">${avatarSVG(o.seed, o.gender, 96)}<div><h2>${esc(o.name)} 的评价</h2>${STAR(g.stars)}<p class="say">“${esc(g.quote)}”</p></div></div>
    <div class="cols"><div><h3>需求</h3><ul class="chk">${g.res.map(r => `<li class="${r.ok ? 'ok' : ''} ${r.bonus ? 'bonus' : ''}">${esc(r.zh)}</li>`).join('')}</ul></div>
    <div><h3>工艺</h3><ul class="chk">${g.craft.map(r => `<li class="${r.ok ? 'ok' : ''}">${esc(r.zh)}</li>`).join('')}</ul></div></div>
    ${rush ? `<p class="trendhit">急单加价 ×1.2</p>` : ''}
    ${craft ? `<p class="trendhit">做工分 ${craft.avg}（${craft.games.map(esc).join(' · ')}）${g.stars ? ` · 报酬 ×${cm.toFixed(2)}` : ''}</p>` : ''}
    ${o.fine ? `<p class="trendhit">${fineOK ? '精工单达标 · 报酬 ×1.35' : `精工单未达标（要玩至少 2 个做工、平均 ≥ ${FINE_MIN} 分）`}</p>` : ''}
    ${tm.n ? `<p class="trendhit">潮流加成 ×${mult}：${tm.list.filter(x => x.ok).map(x => esc(x.zh)).join('、')}</p>` : ''}
    ${evSt ? `<p class="trendhit">${esc(ev.zh)} 活动进度 ${evSt.n}/${EVENT_GOAL}${evSt.n >= EVENT_GOAL ? ' · 去广场的潮流公告领奖！' : ''}</p>` : ''}
    <p class="gain">${money(pay, '+')} · 经验 +${g.xp}${up ? ` · <b class="lvup">升级！${esc(up.zh)} Lv.${up.n}</b>` : ''}</p></div>
    <div class="actions"><button id="toHub">回到小镇</button><button class="pri" id="next">接下一单</button></div>`, false);
  if (g.stars) setTimeout(() => sfx.thunk(), 120);
  b.querySelector('#next').onclick = openBoard; b.querySelector('#toHub').onclick = openMap;
}

// ---------- 生涯关卡 ----------
export function openCareer() {
  let unlocked = true;
  const html = CAREER.map((lv, i) => {
    const st = profile.career[lv.id]; const can = unlocked; unlocked = !!st;
    const head = i === 0 || CAREER[i - 1].ch !== lv.ch ? `<h3>${esc(lv.ch)}</h3>` : '';
    return `${head}<button class="lvl ${st ? 'done' : ''}" data-lv="${lv.id}" ${can ? '' : 'disabled'}><span class="n">${i + 1}</span><span class="grow"><b>${esc(lv.title)}</b><small>${can ? esc(lv.lesson.slice(0, 38)) + '…' : '完成上一关后解锁'}</small></span>${st ? '<span class="stars">★★★</span>' : `<span class="pay">${money(lv.reward)}</span>`}</button>`;
  }).join('');
  const b = dlg(`<h2>设计师生涯</h2><p class="note">从学徒做到设计师：每关学一个打版或设计技巧。</p><div class="lvls">${html}</div>`, false);
  b.querySelectorAll('[data-lv]').forEach(x => x.onclick = () => startLevel(x.dataset.lv));
}
function startLevel(id) {
  const lv = CAREER.find(x => x.id === id);
  session.mode = 'career'; session.careerId = id; saveSession();
  state.flags = {};
  if (lv.setup && lv.setup.garment) X.applyGarment(lv.setup.garment);
  closeDlg(); closeMap(); renderQuest();
}
function finishLevel() {
  const lv = CAREER.find(x => x.id === session.careerId); if (!lv) return;
  const first = !profile.career[lv.id];
  profile.career[lv.id] = 3; saveProfile();
  const up = first ? earn(lv.reward, 40) : null;
  if (!first) saveProfile();
  renderTop();
  const i = CAREER.indexOf(lv), next = CAREER[i + 1];
  const b = dlg(`<div class="result"><h2>关卡完成：${esc(lv.title)}</h2>${STAR(3)}<p class="gain">${first ? `${money(lv.reward, '+')} · 经验 +40` : '已完成过（无重复奖励）'}${up ? ` · <b class="lvup">升级！${esc(up.zh)}</b>` : ''}</p></div>
    <div class="actions"><button id="lvList">关卡列表</button>${next ? '<button class="pri" id="lvNext">下一关</button>' : ''}</div>`, false);
  b.querySelector('#lvList').onclick = openCareer;
  const n = b.querySelector('#lvNext'); if (n) n.onclick = () => startLevel(next.id);
  session.mode = 'free'; session.careerId = null; saveSession(); renderQuest();
}

// ---------- 时装周 ----------
export function openWeek() {
  const pick = THEMES.slice().sort(() => Math.random() - 0.5).slice(0, 3);
  const b = dlg(`<h2>时装周秀场 · 选择主题</h2><p class="note">限时内完成设计并提交，三位评委打分并与其他工作室排名。已参赛 ${profile.week.played} 场 · 冠军 ${profile.week.wins} 次 · 最高分 ${profile.week.best || '—'}</p>
    <div class="judges">${JUDGES.map(j => `<div>${judgeSVG(j, 48)}<b>${esc(j.zh)}</b><small>${esc(j.bio)}</small></div>`).join('')}</div>
    <div class="themes">${pick.map(t => `<button data-th="${t.id}"><i style="background:linear-gradient(135deg,${t.palette.join(',')})"></i><b>${esc(t.zh)}</b><small>${esc(t.desc)}</small></button>`).join('')}</div>
    <div class="row2" style="align-items:center"><span>时限</span><div class="seg" id="dur"><button data-m="5">5 分钟</button><button data-m="10" class="on">10 分钟</button><button data-m="15">15 分钟</button><button data-m="0">不限时</button></div></div>`);
  let mins = 10;
  b.querySelectorAll('#dur button').forEach(x => x.onclick = () => { mins = +x.dataset.m; b.querySelectorAll('#dur button').forEach(y => y.classList.toggle('on', y === x)); });
  b.querySelectorAll('[data-th]').forEach(x => x.onclick = () => {
    session.mode = 'week'; session.week = { theme: x.dataset.th, endAt: mins ? Date.now() + mins * 60000 : 0 }; saveSession();
    state.flags = {}; closeDlg(); closeMap(); renderQuest(); X.toast('时装周开始！');
  });
}
function submitWeek() {
  const th = THEMES.find(t => t.id === session.week?.theme); if (!th) return;
  const R = judge(th, ctx());
  const up = earn(R.prize, R.xp, R.rank === 1 ? 2 : 1);
  profile.week.played++; if (R.rank === 1) profile.week.wins++; profile.week.best = Math.max(profile.week.best, R.total); saveProfile();
  X.saveToWardrobe({ name: `时装周 · ${th.zh}`, stars: R.rank === 1 ? 3 : R.rank <= 3 ? 2 : 1 });
  session.mode = 'free'; session.week = null; saveSession(); renderTop(); renderQuest();
  X.runway(true);
  const d = document.getElementById('runway');
  d.hidden = false;
  d.innerHTML = `<h2>${esc(th.zh)} · 评审</h2><div class="jscore">${R.scores.map((j, i) => `<div style="animation-delay:${0.4 + i * 0.9}s">${judgeSVG(j, 46)}<b>${esc(j.zh)}</b><span class="big">${j.s.toFixed(1)}</span><small>“${esc(j.say)}”</small></div>`).join('')}</div>
    <ol class="board" style="animation-delay:3.3s">${R.board.map(r => `<li class="${r.me ? 'me' : ''}"><span>${esc(r.name)}</span><b>${r.s.toFixed(1)}</b></li>`).join('')}</ol>
    <p class="gain" style="animation-delay:3.6s">第 ${R.rank} 名 · ${money(R.prize, '+')} · 经验 +${R.xp}${up ? ` · <b class="lvup">升级！${esc(up.zh)}</b>` : ''}</p>
    <div class="actions"><button id="rwEnd" class="pri">结束走秀</button></div>`;
  d.insertAdjacentHTML('afterbegin', '<button class="ovx sm" aria-label="结束走秀" title="关闭（Esc）">✕</button>');
  d.querySelector('#rwEnd').onclick = d.querySelector('.ovx').onclick = () => endRunway();
}

// ---------- 任务卡（3D 窗口左上）：可拖动、可收起 ----------
function initQuestCard() {
  const q = document.getElementById('quest'), bar = document.getElementById('qbar'), btn = document.getElementById('qMin');
  let st = {}; try { st = JSON.parse(localStorage.getItem('atelier.quest') || '{}'); } catch (e) { /* 忽略 */ }
  // 手机横屏屏幕矮：任务卡默认收起，点「＋」展开
  if (st.min === undefined && window.matchMedia && (window.matchMedia('(max-height: 500px)').matches || window.matchMedia('(pointer: coarse) and (orientation: portrait)').matches)) st.min = true;
  const save = () => { try { localStorage.setItem('atelier.quest', JSON.stringify(st)); } catch (e) { /* 忽略 */ } };
  const apply = () => {
    q.classList.toggle('min', !!st.min); btn.textContent = st.min ? '＋' : '—';
    if (st.x != null) { const P = q.parentElement.getBoundingClientRect(); q.style.left = Math.max(0, Math.min(P.width - 120, st.x)) + 'px'; q.style.top = Math.max(0, Math.min(P.height - 40, st.y)) + 'px'; }
  };
  btn.onclick = e => { e.stopPropagation(); st.min = !st.min; save(); apply(); };
  let d = null;
  bar.addEventListener('pointerdown', e => { if (e.target === btn) return; bar.setPointerCapture(e.pointerId); d = { x: e.clientX, y: e.clientY, l: q.offsetLeft, t: q.offsetTop }; });
  bar.addEventListener('pointermove', e => { if (!d) return; st.x = d.l + e.clientX - d.x; st.y = d.t + e.clientY - d.y; apply(); });
  bar.addEventListener('pointerup', () => { if (d) save(); d = null; });
  bar.addEventListener('dblclick', () => { delete st.x; delete st.y; q.style.left = ''; q.style.top = ''; save(); });
  new ResizeObserver(apply).observe(q.parentElement);
  apply();
}
function ctx() { return designCtx({ flags: { ...(state.flags || {}), settled: X.isSettled() } }); }
let lastHTML = '';
export function renderQuest() {
  const el = document.getElementById('questBody'); if (!el || !X) return;
  let html = '';
  const li = r => `<li class="${r.ok ? 'ok' : ''} ${r.bonus ? 'bonus' : ''}">${linkify(r.zh)}</li>`;
  if (session.mode === 'studio' && session.order) {
    const o = session.order, t = orderType(o), c = ctx();
    const res = t.checks.map(k => { let ok = false; try { ok = !!k.t(c); } catch (e) { /* */ } return { zh: k.zh, ok, bonus: k.bonus }; });
    res.push({ zh: `号型 ${o.sizeId}`, ok: c.sizeId === o.sizeId && c.gender === o.gender });
    html = `<div class="qh">${avatarSVG(o.seed, o.gender, 44)}<div><b>${esc(o.name)}</b>${isRush(o) ? stamp('急', '急单', 'rush') : ''}${o.fine ? stamp('精', '精工单', 'fine') : ''}<small>${esc(t.occasion)} · ${money(o.pay)}</small></div></div><p class="say">“${linkify(t.say)}”</p><ul class="chk">${res.map(li).join('')}</ul>
      <div class="qa"><button data-q="drop">放弃</button><button data-q="vault" title="用以前做好的纸样直接交付">从仓库选</button><button class="pri" data-q="deliver">交付成衣</button></div>`;
  } else if (session.mode === 'career' && session.careerId) {
    const st = careerStatus(session.careerId, ctx());
    html = `<div class="qh"><span class="lvn">${CAREER.indexOf(st.lv) + 1}</span><div><b>${esc(st.lv.title)}</b><small>${esc(st.lv.ch)}</small></div></div><p class="say">${linkify(st.lv.lesson)}</p><ul class="chk">${st.res.map(li).join('')}</ul>
      <div class="qa"><button data-q="drop">退出关卡</button><button class="pri" data-q="finish" ${st.done ? '' : 'disabled'}>完成关卡</button></div>`;
  } else if (session.mode === 'week' && session.week) {
    const th = THEMES.find(t => t.id === session.week.theme), c = ctx();
    const left = session.week.endAt ? Math.max(0, session.week.endAt - Date.now()) : null;
    if (left === 0) { setTimeout(submitWeek, 0); return; }
    const res = th.checks.map(k => { let ok = false; try { ok = !!k.t(c); } catch (e) { /* */ } return { zh: k.zh, ok }; });
    html = `<div class="qh"><i class="pal" style="background:linear-gradient(135deg,${th.palette.join(',')})"></i><div><b>时装周 · ${esc(th.zh)}</b><small>${left !== null ? `剩余 <b class="timer">${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}</b>` : '不限时'}</small></div></div><p class="say">${linkify(th.desc)}</p><ul class="chk">${res.map(li).join('')}</ul>
      <div class="qa"><button data-q="drop">放弃</button><button class="pri" data-q="submit">提交走秀</button></div>`;
  } else {
    const tr = weekTrend(), tm = trendMatch(ctx()), ev = currentEvent();
    html = `<div class="qh"><div><b>自由创作</b><small>想要目标？回小镇去委托中心接一单</small></div></div>
      <p class="say">本周潮流（符合 ${tm.n}/4）</p><ul class="chk">${tm.list.map(li).join('')}</ul>${ev ? `<p class="say">季节活动：<b>${esc(ev.zh)}</b></p>` : ''}
      <div class="qa"><button data-q="save">存进衣橱</button><button data-q="vault">纸样仓库</button><button class="pri" data-q="hub">回到小镇</button></div>`;
  }
  if (html === lastHTML) return;
  lastHTML = html; el.innerHTML = html;
  el.querySelectorAll('[data-q]').forEach(b => b.onclick = () => {
    const q = b.dataset.q;
    if (q === 'deliver') deliver();
    if (q === 'finish') finishLevel();
    if (q === 'submit') submitWeek();
    if (q === 'hub') openMap();
    if (q === 'save') X.saveToWardrobe();
    if (q === 'vault') X.openVault();
    if (q === 'drop') { session.mode = 'free'; session.order = null; session.careerId = null; session.week = null; saveSession(); renderQuest(); }
  });
}

// ---------- 时尚商城 ----------
const dyeDot = hex => `<i style="background:${hex}"></i>`;
export function openShop(tab = 'fabric', focus = null) {
  const L = level();
  const item = (img, name, sub, owned, btn, id) => `<div class="item ${focus === id ? 'focus' : ''}">${img}<b>${esc(name)}</b><small>${esc(sub)}</small>${owned ? '<span class="own">已拥有</span>' : btn}</div>`;
  const price = (attr, id, p) => `<button class="pri" ${attr}="${id}" ${profile.coins < p ? 'disabled' : ''}>${money(p)}</button>`;
  let body = '';
  if (tab === 'fabric') body = FABRIC_GROUPS.map(([g, gz]) => { const L = shopFabrics().filter(f => (f.group || 'special') === g); return L.length ? `<h4 class="shg">${gz}</h4>` + L.map(f => item(`<img src="${fabricThumb(f.id)}" alt="">`, f.zh, f.note, canUseFabric(f.id), price('data-buyf', f.id, f.price), f.id)).join('') : ''; }).join('');
  if (tab === 'trim') body = [...TRIM_GROUPS.map(([g, gz]) => [gz, TRIMS.filter(t => t.group === g)]), ['沿边装饰', EDGE_TRIMS]].map(([gz, L]) => { L = L.filter(t => TRIM_PRICE[t.id]); return L.length ? `<h4 class="shg">${gz}</h4>` + L.map(t => item(`<img src="${EDGE_TRIMS.includes(t) ? edgeThumb(t.id) : trimThumb(t.id)}" alt="">`, t.zh, EDGE_TRIMS.includes(t) ? '沿边装饰' : '点状配饰', canUseTrim(t.id), price('data-buyt', t.id, TRIM_PRICE[t.id]), t.id)).join('') : ''; }).join('');
  if (tab === 'dye') body = DYES.filter(d => d.price).map(d => item(`<svg viewBox="0 0 100 100"><rect width="100" height="100" fill="#f4ece1"/><path d="M28 30 h44 l-6 52 q-16 8 -32 0 z" fill="#c9b8a6"/><ellipse cx="50" cy="30" rx="22" ry="7" fill="${d.hex}"/><path d="M30 42 h40 l-4 38 q-16 7 -32 0 z" fill="${d.hex}" opacity=".9"/></svg>`, d.zh, d.hex.toUpperCase(), profile.sandbox || profile.owned.dyes.includes(d.id), price('data-buyd', d.id, d.price), d.id)).join('')
    + item(`<svg viewBox="0 0 100 100"><rect width="100" height="100" fill="#f4ece1"/><path d="M50 18 c24 0 38 16 38 30 c0 10 -8 12 -16 10 c-8 -2 -12 4 -8 10 c4 8 -2 14 -14 14 c-22 0 -38 -16 -38 -32 c0 -18 16 -32 38 -32 z" fill="#efe3cf" stroke="#a27e5e" stroke-width="2"/>${['#c4587a', '#e6b85c', '#3e5f8a', '#7fa977', '#9a7cc8'].map((c, i) => `<circle cx="${30 + i * 10}" cy="${34 + (i % 2) * 10}" r="6" fill="${c}"/>`).join('')}</svg>`, '自由调色盘', '解锁任意颜色（取色器）', canFreeColor(), price('data-buyd', 'palette', PALETTE_PRICE), 'palette');
  if (tab === 'garment') body = GARMENTS.map(g => item(X.garmentThumb(g.id), g.zh, `${g.gender === 'female' ? '女装' : '男装'} · Lv.${GARMENT_LEVEL[g.id]} 自动解锁`, canUseGarment(g.id), GARMENT_PRICE[g.id] ? price('data-buyg', g.id, GARMENT_PRICE[g.id]) : '', g.id)).join('');
  const tabs = [['fabric', '面料'], ['garment', '服型纸样'], ['trim', '配饰'], ['dye', '染料']];
  const b = dlg(`<h2>时尚商城</h2><p class="note">${money(profile.coins)} · ${esc(L.zh)} Lv.${L.n}。接单、闯关、时装周都能赚纽扣；服型可以等升级解锁，也可以提前买纸样。</p>
    <div class="seg" id="shopTab">${tabs.map(([k, v]) => `<button data-t="${k}" class="${tab === k ? 'on' : ''}">${v}</button>`).join('')}</div>
    <div class="shop">${body}</div>`);
  b.querySelectorAll('#shopTab button').forEach(x => x.onclick = () => openShop(x.dataset.t));
  const after = (t, msg) => { X.toast(msg); renderTop(); X.refresh(); openShop(t); };
  b.querySelectorAll('[data-buyf]').forEach(x => x.onclick = () => { const f = shopFabrics().find(q => q.id === x.dataset.buyf); if (buy('fabrics', f.id, f.price)) after('fabric', `买到了 ${f.zh}！`); });
  b.querySelectorAll('[data-buyt]').forEach(x => x.onclick = () => { const id = x.dataset.buyt; if (buy('trims', id, TRIM_PRICE[id])) after('trim', '已购买'); });
  b.querySelectorAll('[data-buyd]').forEach(x => x.onclick = () => { const id = x.dataset.buyd; const p = id === 'palette' ? PALETTE_PRICE : DYES.find(d => d.id === id).price; if (buy('dyes', id, p)) after('dye', id === 'palette' ? '解锁了自由调色盘！' : '染料已入库'); });
  b.querySelectorAll('[data-buyg]').forEach(x => x.onclick = () => { const id = x.dataset.buyg; if (buy('garments', id, GARMENT_PRICE[id])) after('garment', `解锁了${getGarment(id).zh}纸样`); });
  const f = b.querySelector('.focus'); if (f) f.scrollIntoView({ block: 'center' });
}

// ---------- 染坊 ----------
export function openDyeHouse() {
  const dyes = ownedDyes();
  let a = dyes[0], c = dyes[2] || dyes[1], t = 0.5;
  const mixHex = () => {
    const p = h => [1, 3, 5].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));
    const A = p(a.hex), C = p(c.hex);
    return '#' + A.map((v, i) => Math.round(Math.pow(v * (1 - t) + C[i] * t, 1 / 2.2) * 255).toString(16).padStart(2, '0')).join('');
  };
  const draw = () => {
    const hex = mixHex();
    const b = dlg(`<h2>染坊</h2><p class="note">选两种已有的染料，拖动比例调出新颜色。每次调色 ${money(MIX_PRICE)}，新颜色会加入你的染料库，可在「面料」面板使用。</p>
      <div class="mix"><div>
        <h3>染料 A</h3><div class="dyes">${dyes.map((d, i) => `<button data-a="${i}" class="${d === a ? 'sel' : ''}">${dyeDot(d.hex)}${esc(d.zh)}</button>`).join('')}</div>
        <h3>染料 B</h3><div class="dyes">${dyes.map((d, i) => `<button data-c="${i}" class="${d === c ? 'sel' : ''}">${dyeDot(d.hex)}${esc(d.zh)}</button>`).join('')}</div>
        <div class="row"><span>A ← 比例 → B</span><input type="range" id="mixT" min="0" max="1" step="0.05" value="${t}"><output>${Math.round(t * 100)}%</output></div>
        <div class="row"><span>命名</span><input type="text" id="mixName" value="${esc(a.zh.slice(0, 2) + c.zh.slice(0, 2))}" style="grid-column:span 2"></div>
      </div><div><div class="pv" id="mixPv" style="background-image:url(${fabricThumb(state.fabric.id, { color: hex })})"></div><p class="note" style="text-align:center">${hex.toUpperCase()}</p></div></div>
      <div class="actions"><button id="mixApply">直接染当前衣服</button><button class="pri" id="mixSave" ${profile.coins < MIX_PRICE ? 'disabled' : ''}>${money(MIX_PRICE)} 调色并入库</button></div>`);
    b.querySelectorAll('[data-a]').forEach(x => x.onclick = () => { a = dyes[+x.dataset.a]; draw(); });
    b.querySelectorAll('[data-c]').forEach(x => x.onclick = () => { c = dyes[+x.dataset.c]; draw(); });
    b.querySelector('#mixT').onchange = e => { t = +e.target.value; draw(); };
    b.querySelector('#mixT').oninput = e => { t = +e.target.value; e.target.nextElementSibling.textContent = Math.round(t * 100) + '%'; };
    const save = () => {
      const name = (b.querySelector('#mixName').value || '调色').slice(0, 8);
      if (profile.coins < MIX_PRICE) return null;
      profile.coins -= MIX_PRICE;
      const d = { id: 'mix' + Date.now().toString(36), zh: name, hex: mixHex(), mixed: true };
      profile.owned.mixed.push(d); saveProfile(); renderTop(); return d;
    };
    b.querySelector('#mixSave').onclick = () => { const d = save(); if (d) { X.toast(`调出了「${d.zh}」`); X.refresh(); openDyeHouse(); } };
    b.querySelector('#mixApply').onclick = () => { const d = save(); if (d) { X.setColor(d.hex); X.toast(`已用「${d.zh}」染色`); closeDlg(); closeMap(); } else X.toast('纽扣不足'); };
  };
  draw();
}

// ---------- 展览馆 ----------
const MEDAL = (on, i) => `<svg viewBox="0 0 34 34"><path d="M10 2 h14 l-3 10 h-8 z" fill="${['#c4587a', '#7d63b8', '#3f8f83', '#c98a3a'][i % 4]}"/><circle cx="17" cy="21" r="11" fill="${on ? '#e6b85c' : '#d9cfc6'}" stroke="${on ? '#b8894f' : '#b9aea4'}" stroke-width="2"/><path d="M17 14 l2.2 4.6 5 .7 -3.6 3.5 .9 5 -4.5 -2.4 -4.5 2.4 .9 -5 -3.6 -3.5 5 -.7 z" fill="#fff"/></svg>`;
export function openGallery() {
  const ws = state.wardrobe.slice().reverse();
  const gb = dlg(`<h2>展览馆</h2><p class="note">口碑 ${profile.rep} 颗星 · 已交付 ${profile.delivered} 单 · 时装周 ${profile.week.played} 场（冠军 ${profile.week.wins}）· 染料 ${ownedDyes().length} 种</p>
    <h3>成就徽章</h3><div class="ach">${ACHIEVEMENTS.map((a, i) => { const on = a.t(profile); return `<div class="${on ? '' : 'off'}">${MEDAL(on, i)}<span><b>${esc(a.zh)}</b><small>${esc(a.desc)}</small></span></div>`; }).join('')}</div>
    <h3>杂志封面</h3><div class="gallery covers">${loadPhotos().slice().reverse().map(p => `<figure><img src="${p.img}" alt="${esc(p.title)}"><figcaption>${esc(p.title)}</figcaption></figure>`).join('') || '<p class="note">去摄影棚拍第一张封面吧。</p>'}</div>
    <h3>作品衣橱</h3><div class="gallery">${ws.map(w => `<figure class="wfig" data-wid="${w.id}"><img src="${w.img}" alt="${esc(w.name)}"><figcaption>${esc(w.name)} <span class="stars" style="font-size:12px">${'★'.repeat(w.stars || 0)}</span>${w.launched ? ' <small class="wl">已发布</small>' : ''}</figcaption><button class="wdel" data-wdel="${w.id}" title="从衣橱删除" aria-label="删除 ${esc(w.name)}">✕</button></figure>`).join('') || '<p class="note">还没有作品：交付订单、参加时装周，或在「工作室」面板手动保存。</p>'}</div>`);
  bindWardrobeDelete(gb, () => { openGallery(); X.refreshAll && X.refreshAll(); });
}

// ---------- 咖啡馆 ----------
const PATTERN_TIPS = [
  '袖山吃势一般 1–3 cm：吃势越大，袖山越圆润，但太多会起褶。',
  '省尖离胸点（BP）2–3 cm 停下，省尖直接指向 BP 会出现尖角。',
  '斜裁（布纹 45°）能让缎面和双绉的垂坠更柔顺，但更费布。',
  '裙摆展开量越大，越需要轻薄有垂感的面料，否则会像伞一样撑开。',
  '缝合线两侧长度要对齐：对位刀眼就是为了缝合时不走位。',
  '打印平铺纸样前，一定先量 10 cm 校验方块，确认 100% 比例。',
  '领口太紧时，先挖深前领，再微调领宽，后领尽量少动。',
];
export function openCafe() {
  const can = canClaimDaily();
  const d = new Date(), idx = (d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate());
  const theme = THEMES[idx % THEMES.length], tip = PATTERN_TIPS[idx % PATTERN_TIPS.length];
  const b = dlg(`<h2>咖啡馆</h2><p class="note">喝杯咖啡，看看今天的灵感。</p>
    <div class="cafe"><div class="tipc"><h3>今日奖励</h3><p>连续来访 ${profile.streak || 0} 天。每天来一次可领纽扣，连续来访奖励更多。</p>
      <button class="pri" id="claim" ${can ? '' : 'disabled'}>${can ? '领取今日纽扣' : '今天已经领过了'}</button></div>
    <div class="tipc"><h3>今日灵感 · ${esc(theme.zh)}</h3><i style="display:block;height:44px;border-radius:10px;background:linear-gradient(135deg,${theme.palette.join(',')})"></i><p>${esc(theme.desc)}</p><button id="goWeek">去秀场挑战这个主题</button></div>
    <div class="tipc" style="grid-column:1/-1"><h3>打版师小贴士</h3><p>${esc(tip)}</p></div></div>`, false);
  b.querySelector('#claim').onclick = () => { const c = claimDaily(); if (c) { X.toast(`领取了 ${c} 纽扣`); renderTop(); openCafe(); } };
  b.querySelector('#goWeek').onclick = openWeek;
}
