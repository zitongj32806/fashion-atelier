// 工艺学堂：练习场。所有做工小游戏随时练，不用接单；分数不算进做工技能，只记个人最佳。
// 自由练习（难度、练习面料）· 教学关 · 计时挑战 · 每日一题 · 立裁课程 · 我的记录与徽章
import { state } from '../core/store.js';
import { GAMES, getGame } from './craft.js';
import { difficulty } from './minigames.js';
import { getFabric } from '../render/fabrics.js';
import { DRAPE_LESSONS } from '../drape/panels.js';
import { stamp } from './motif.js';
import * as sfx from './sfx.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEY = 'atelier.practice';
const load = () => { try { return { best: {}, hist: {}, badges: [], tut: [], lessons: [], fabrics: {}, daily: {}, streak: 0, challengeBest: 0, plays: 0, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { return { best: {}, hist: {}, badges: [], tut: [], lessons: [], fabrics: {}, daily: {}, streak: 0, challengeBest: 0, plays: 0 }; } };
let P = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) { /* 忽略 */ } };
const today = () => new Date().toISOString().slice(0, 10);

const DIFFS = ['简单', '普通', '困难'];
const PFABRICS = [['satin', 'solid', '缎面'], ['crepe', 'solid', '双绉'], ['chiffon', 'solid', '雪纺'], ['linen', 'solid', '亚麻'], ['denim', 'solid', '牛仔'], ['wool', 'solid', '羊毛呢'], ['poplin', 'stripe', '条纹府绸'], ['wool', 'tartan', '苏格兰格呢']];

/** 每个小游戏的教学：步骤 + 工艺知识 */
export const TUTORIALS = {
  cut: { steps: ['从红点开始，沿虚线（净线）拖剪刀', '剪完一整圈，越贴线越好'], know: '裁剪时剪刀下刃贴着桌面、一刀到底，线条才顺；弧线处用剪刀中段慢慢转。' },
  sew: { steps: ['圆点走到针下时按空格或点「踩踏板」', '踩准节奏，线迹才整齐'], know: '车缝时手只引导布料、不推不拉；针距一般 12–14 针 / 3 cm，薄料针距更密。' },
  pin: { steps: ['把衣片拖到人台上，对齐两个红色剪口', '在红色 × 处别上珠针'], know: '试衣先对剪口再别针：先别中线和对位点，再别中间，布料才不会歪。' },
  press: { steps: ['按住熨斗沿红色缝线来回走', '按住「喷蒸汽」压得更快、更不容易烫坏', '停太久会烫焦'], know: '分缝熨烫：先把缝线烫平再分开。丝缎低温快走、垫布；呢料要蒸汽；棉麻耐高温。' },
  marker: { steps: ['从右边拖衣片进布里', '布纹线要顺着布长方向，可以转 180°', '不要重叠、不能出布边，越紧凑越省料'], know: '排料先排大片、再用小片填空；有方向的面料（丝绒、印花）只能同一个方向排。' },
  qc: { steps: ['在成衣上找出跳线、起皱、线头、污渍、对位错、小破洞', '点错会扣分'], know: '质检先看正面整体、再翻看反面缝份；量尺寸要在平放、不拉伸的状态下量。' },
  plaid: { steps: ['上下拖动后片', '让条纹在侧缝处对齐，再点「车缝」'], know: '对格对条要在裁剪时就对好：先裁一片，把它翻过来压在布上对准格子，再裁另一片。' },
  zip: { steps: ['左右拖动（或 ← →）控制压脚', '跟着白色划粉线走'], know: '普通拉链用单边压脚贴齿车缝；隐形拉链用隐形压脚，车到止口前 1 cm 停。' },
  buttons: { steps: ['在门襟中线上点出中间每一粒扣子的位置', '扣距要均匀'], know: '扣位先定第一粒和最后一粒，再等分中间；女装扣眼在右片，男装在左片。' },
  drape: { steps: ['拖动坯布让经向线压住前中、纬向线压住胸围线', '从前中往两侧抹平', '在肩线和侧缝别针'], know: '立裁先对布纹：经向线对前中、纬向线对胸围线，布纹正了，衣服才不会扭。' },
  clip: { steps: ['从缝份边往里拖一刀', '每隔约 1.2 cm 一个', '别剪过红色净缝线'], know: '凹弧（领口、袖窿）要打剪口，凸弧要剪三角口去掉多余缝份；剪口离净线留 1–2 mm。' },
  ease: { steps: ['左右拖动袖山上的红色珠针', '让每一段的吃量都合适，肩点附近多一点'], know: '袖山比袖窿长出的量叫吃势：薄料 0.5–1.5 cm，西装 2–3.5 cm，集中在肩点两侧。' },
  blind: { steps: ['针尖落在浅红色窄条里时按空格挑一针', '针距均匀，正面就看不到线'], know: '暗缲针每针只挑衣身一两根纱，线不要拉太紧，否则正面会出现小凹点。' },
  buttonhole: { steps: ['按住沿扣眼周围画一圈', '速度均匀，针密才一致'], know: '扣眼长度 = 扣子直径 + 扣子厚度；先锁边再剪开，两头打套结加固。' },
  shape: { steps: ['选「拔」或「归」', '按住熨斗在边线附近来回走，把边线烫成红色虚线的形状'], know: '归拔是用熨斗让布料收缩或伸长：裤子内缝膝部拔开、袖子肘部归拢，衣服才贴合人体曲线。' },
  pleat: { steps: ['拖动每个褶顶上的圆点', '把实线（折线）叠到虚线（放置线）上'], know: '顺褶朝一个方向倒，工字褶两边对折相对；先按记号别好、烫好，再车缝腰线固定。' },
  measure: { steps: ['拖软尺中间上下移动，放到正确的位置', '拖两头把软尺转平', '点「记下这个尺寸」'], know: '胸围量最丰满处、腰围量最细处、臀围量最丰满处；软尺要水平、贴身但不勒紧，可以放进一根手指。' },
};

export const BADGES = [
  { id: 'first', zh: '初来乍到', desc: '第一次在工艺学堂练习' },
  { id: 'iron', zh: '熨烫大师', desc: '用 5 种不同面料熨烫分缝都没烫坏，且 ≥ 80 分' },
  { id: 'marker', zh: '排料达人', desc: '排料利用率 ≥ 75%，所有衣片都排进去' },
  { id: 'plaid', zh: '零误差对格', desc: '对格对条平均错位 < 1 mm' },
  { id: 'rhythm', zh: '稳如缝纫机', desc: '缝纫节奏 100 分' },
  { id: 'eye', zh: '火眼金睛', desc: '质检找茬全部找出、一次没点错' },
  { id: 'tut', zh: '全勤学徒', desc: '完成全部教学关' },
  { id: 'challenger', zh: '挑战者', desc: '计时挑战总分 ≥ 400' },
  { id: 'streak', zh: '每日打卡', desc: '每日一题连续 3 天' },
  { id: 'drape1', zh: '立裁入门', desc: '完成第一节立裁课' },
  { id: 'drapeAll', zh: '立裁全通', desc: '完成全部 7 节立裁课' },
  { id: 'master', zh: '全能裁缝', desc: '所有小游戏个人最佳都 ≥ 80' },
];
function award(id) { if (P.badges.includes(id)) return null; P.badges.push(id); save(); const b = BADGES.find(x => x.id === id); X && X.toast && X.toast(`获得徽章：${b.zh}！`); sfx.thunk(); return b; }

function record(gid, r) {
  P.plays++;
  P.best[gid] = Math.max(P.best[gid] || 0, r.score);
  P.hist[gid] = [...(P.hist[gid] || []), r.score].slice(-20);
  award('first');
  const m = r.meta || {};
  if (gid === 'press' && m.scorch === 0 && r.score >= 80) { P.fabrics[m.fabric] = 1; if (Object.keys(P.fabrics).length >= 5) award('iron'); }
  if (gid === 'marker' && m.all && m.util >= 0.75) award('marker');
  if (gid === 'plaid' && m.mm !== undefined && m.mm < 1) award('plaid');
  if (gid === 'sew' && r.score >= 100) award('rhythm');
  if (gid === 'qc' && m.found === m.total && !m.misses) award('eye');
  if (GAMES.every(g => (P.best[g.id] || 0) >= 80)) award('master');
  save();
}
/** 立裁课完成（由立裁工作台回调） */
export function markLesson(id) { if (!P.lessons.includes(id)) { P.lessons.push(id); save(); } award('drape1'); if (DRAPE_LESSONS.every(l => P.lessons.includes(l.id))) award('drapeAll'); }

// ---------- 玩一局（临时换面料、难度、随机种子，结束后恢复） ----------
async function playOnce(g, { diff = 1, fab = null, seed = null } = {}) {
  const saved = { fabric: { ...state.fabric }, level: difficulty.level, random: Math.random };
  difficulty.level = diff;
  if (fab) { const f = getFabric(fab[0]); Object.assign(state.fabric, { id: fab[0], print: fab[1], color: f.color, accent: fab[1] === 'tartan' ? '#2f5d8a' : '#26324a' }); }
  if (seed !== null) { let s = seed >>> 0; Math.random = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
  const b = X.dlg(`<div class="mg"></div>`, true); b.classList.add('mgdlg');
  document.getElementById('dlgGame').onclick = null;
  const host = b.querySelector('.mg');
  let r;
  try { r = await g.play(host); }
  finally { Object.assign(state.fabric, saved.fabric); difficulty.level = saved.level; Math.random = saved.random; }
  return { r, host };
}
function resultCard(host, g, r, opts = {}) {
  const res = document.createElement('div'); res.className = 'mgres';
  const best = P.best[g.id] || 0, nb = r.score >= best && r.score > 0;
  res.innerHTML = `<span class="stampwrap">${stamp(r.score >= 85 ? '优' : r.score >= 60 ? '良' : '可', g.zh)}</span><b>${r.score} 分</b><small>${esc(r.detail)}</small>
    <p class="lvup">${nb ? '个人最佳！' : `个人最佳 ${best} 分`}</p><p class="note">练习场的分数不算进做工技能</p>
    <div class="actions">${opts.again !== false ? '<button id="pAgain">再来一次</button>' : ''}<button class="pri" id="pOk">${opts.okText || '回到学堂'}</button></div>`;
  host.appendChild(res); sfx.thunk();
  return res;
}

let X = null, tab = 'free', diff = 1, fabSel = 0;
export function initPractice(api) { X = api; }
export function openPractice(t) {
  if (t) tab = t;
  const TABS = [['free', '自由练习'], ['tut', '教学关'], ['challenge', '计时挑战'], ['daily', '每日一题'], ['lessons', '立裁课程'], ['records', '我的记录']];
  const b = X.dlg(`<h2>工艺学堂 <small class="en">École d'Atelier</small></h2>
    <p class="note">不用接单，随时来练。这里的分数不算进做工技能，只记个人最佳和徽章。</p>
    <div class="tabs ptabs">${TABS.map(([k, zh]) => `<button data-t="${k}" class="${tab === k ? 'on' : ''}">${zh}</button>`).join('')}</div>
    <div class="pbody">${body()}</div>`, true);
  b.querySelectorAll('[data-t]').forEach(x => x.onclick = () => { tab = x.dataset.t; openPractice(); });
  wire(b);
}
const spark = arr => { if (!arr || arr.length < 2) return ''; const w = 80, h = 22, mx = 100; return `<svg class="spark" viewBox="0 0 ${w} ${h}"><polyline fill="none" stroke="#b2322e" stroke-width="1.5" points="${arr.map((v, i) => `${(i / (arr.length - 1) * w).toFixed(1)},${(h - v / mx * (h - 2) - 1).toFixed(1)}`).join(' ')}"/></svg>`; };
function body() {
  if (tab === 'free') return `<div class="popts"><span class="seg">${DIFFS.map((d, i) => `<button data-d="${i}" class="${diff === i ? 'on' : ''}">${d}</button>`).join('')}</span>
      <label>练习面料 <select id="pFab">${PFABRICS.map((f, i) => `<option value="${i}" ${fabSel === i ? 'selected' : ''}>${f[2]}</option>`).join('')}</select></label></div>
    <div class="mgpick pgrid">${GAMES.map(g => `<button class="mgcard" data-play="${g.id}"><span class="ic">${g.icon}</span><b>${g.zh}</b><small>${g.desc}</small><em>最佳 ${P.best[g.id] ?? '—'}</em>${spark(P.hist[g.id])}</button>`).join('')}</div>`;
  if (tab === 'tut') return `<p class="note">每个小游戏先看步骤和工艺知识，再用简单难度练一遍。完成全部教学关得「全勤学徒」徽章。（${P.tut.length}/${GAMES.length}）</p>
    <div class="mgpick pgrid">${GAMES.map(g => `<button class="mgcard ${P.tut.includes(g.id) ? 'done' : ''}" data-tut="${g.id}"><span class="ic">${g.icon}</span><b>${g.zh}</b><small>${esc(TUTORIALS[g.id]?.know || '')}</small></button>`).join('')}</div>`;
  if (tab === 'challenge') return `<p>连做 <b>5 个</b>随机工序，普通难度，比总分（满分 500）。</p><p class="note">最高 ${P.challengeBest} 分 · 400 分以上得「挑战者」徽章</p><div class="actions"><button class="pri" id="pChal">开始挑战</button></div>`;
  if (tab === 'daily') { const g = dailyGame(), d = P.daily[today()]; return `<p>今天的题目：<b>${g.zh}</b>（普通难度 · 每个人今天的题目、面料、随机都一样）</p><p class="note">${d !== undefined ? `今天最好 ${d} 分，可以再挑战。` : '今天还没做。'}连续打卡 ${P.streak} 天 · 连续 3 天得「每日打卡」徽章</p><div class="actions"><button class="pri" id="pDaily">开始今天的一题</button></div>`; }
  if (tab === 'lessons') return `<p class="note">按真实立裁课的顺序。每课有分步提示和检查点，完成后的作品自动成为一个立裁项目，可以接着做成衣服。</p>
    <div class="plessons">${DRAPE_LESSONS.map((l, i) => `<div class="plesson ${P.lessons.includes(l.id) ? 'done' : ''}"><b>第 ${i + 1} 课 · ${esc(l.zh)}</b><small>${esc(l.intro)}</small><button class="${P.lessons.includes(l.id) ? '' : 'pri'}" data-lesson="${l.id}">${P.lessons.includes(l.id) ? '再上一次' : '开始上课'}</button></div>`).join('')}</div>`;
  return `<h3>徽章 ${P.badges.length}/${BADGES.length}</h3><div class="pbadges">${BADGES.map(b => `<div class="pbadge ${P.badges.includes(b.id) ? 'got' : ''}">${stamp(b.zh.slice(0, 2), b.zh)}<small>${esc(b.desc)}</small></div>`).join('')}</div>
    <h3>个人最佳</h3><table class="ptable"><tr><th>小游戏</th><th>最佳</th><th>次数</th><th>最近 20 次</th></tr>${GAMES.map(g => `<tr><td>${g.zh}</td><td>${P.best[g.id] ?? '—'}</td><td>${(P.hist[g.id] || []).length}</td><td>${spark(P.hist[g.id])}</td></tr>`).join('')}</table>
    <p class="note">一共练了 ${P.plays} 次 · 计时挑战最高 ${P.challengeBest} 分</p>`;
}
function dailyGame() { const d = today(); let h = 0; for (const c of d) h = (h * 31 + c.charCodeAt(0)) >>> 0; return GAMES.filter(g => !g.when)[h % GAMES.filter(g => !g.when).length]; }
function wire(b) {
  b.querySelectorAll('[data-d]').forEach(x => x.onclick = () => { diff = +x.dataset.d; openPractice(); });
  const fs = b.querySelector('#pFab'); if (fs) fs.onchange = e => { fabSel = +e.target.value; };
  b.querySelectorAll('[data-play]').forEach(x => x.onclick = () => free(getGame(x.dataset.play)));
  b.querySelectorAll('[data-tut]').forEach(x => x.onclick = () => tutorial(getGame(x.dataset.tut)));
  const ch = b.querySelector('#pChal'); if (ch) ch.onclick = challenge;
  const dl = b.querySelector('#pDaily'); if (dl) dl.onclick = daily;
  b.querySelectorAll('[data-lesson]').forEach(x => x.onclick = () => { X.closeDlg(); X.openDrapeLesson(x.dataset.lesson); });
}
async function free(g) {
  const { r, host } = await playOnce(g, { diff, fab: PFABRICS[fabSel] });
  if (!host.isConnected) return;
  record(g.id, r);
  const res = resultCard(host, g, r);
  res.querySelector('#pAgain').onclick = () => free(g); res.querySelector('#pOk').onclick = () => openPractice();
}
function tutorial(g) {
  const t = TUTORIALS[g.id] || { steps: [], know: '' };
  const b = X.dlg(`<h2>教学关 · ${esc(g.zh)}</h2><ol class="psteps">${t.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
    <div class="pknow"><b>工艺知识</b><p>${esc(t.know)}</p></div>
    <p class="note">教学关用简单难度。${g.need ? `（交付订单时，${esc(g.need)}才会出这道题）` : ''}</p>
    <div class="actions"><button id="pBack">返回</button><button class="pri" id="pGo">开始练</button></div>`, true);
  b.querySelector('#pBack').onclick = () => openPractice();
  b.querySelector('#pGo').onclick = async () => {
    const { r, host } = await playOnce(g, { diff: 0, fab: g.id === 'plaid' ? PFABRICS[6] : null });
    if (!host.isConnected) return;
    record(g.id, r);
    if (!P.tut.includes(g.id)) { P.tut.push(g.id); save(); if (GAMES.every(x => P.tut.includes(x.id))) award('tut'); }
    const res = resultCard(host, g, r, { okText: '下一关' });
    res.querySelector('#pAgain').onclick = () => tutorial(g);
    res.querySelector('#pOk').onclick = () => { const nx = GAMES.find(x => !P.tut.includes(x.id)); nx ? tutorial(nx) : openPractice('tut'); };
  };
}
async function challenge() {
  const pool = GAMES.filter(g => !g.when || g.id === 'plaid').slice().sort(() => Math.random() - 0.5).slice(0, 5);
  let total = 0; const lines = [];
  for (let i = 0; i < pool.length; i++) {
    const g = pool[i];
    const { r, host } = await playOnce(g, { diff: 1, fab: g.id === 'plaid' ? PFABRICS[6] : null });
    if (!host.isConnected) return;
    record(g.id, r); total += r.score; lines.push(`${g.zh} ${r.score}`);
    if (i < pool.length - 1) {
      const res = document.createElement('div'); res.className = 'mgres';
      res.innerHTML = `<b>${r.score} 分</b><small>第 ${i + 1}/5 题 · 累计 ${total} 分</small><button class="pri">下一题：${pool[i + 1].zh}</button>`;
      host.appendChild(res); sfx.thunk();
      await new Promise(ok => res.querySelector('button').onclick = ok);
    }
  }
  const nb = total > P.challengeBest; P.challengeBest = Math.max(P.challengeBest, total); save();
  if (total >= 400) award('challenger');
  const b = X.dlg(`<div class="result"><span class="stampwrap">${stamp(total >= 400 ? '优' : total >= 300 ? '良' : '可', '计时挑战')}</span><h2>计时挑战 · ${total} 分</h2><p>${lines.map(esc).join(' · ')}</p><p class="lvup">${nb ? '新纪录！' : `最高 ${P.challengeBest} 分`}</p></div>
    <div class="actions"><button id="pAgain2">再挑战</button><button class="pri" id="pOk2">回到学堂</button></div>`, false);
  b.querySelector('#pAgain2').onclick = challenge; b.querySelector('#pOk2').onclick = () => openPractice();
}
async function daily() {
  const g = dailyGame(), d = today(); let h = 0; for (const c of d) h = (h * 131 + c.charCodeAt(0)) >>> 0;
  const { r, host } = await playOnce(g, { diff: 1, fab: PFABRICS[h % PFABRICS.length], seed: h });
  if (!host.isConnected) return;
  record(g.id, r);
  const first = P.daily[d] === undefined;
  P.daily[d] = Math.max(P.daily[d] || 0, r.score);
  if (first) { const y = new Date(Date.now() - 86400000).toISOString().slice(0, 10); P.streak = P.daily[y] !== undefined ? (P.streak || 0) + 1 : 1; if (P.streak >= 3) award('streak'); }
  save();
  const res = resultCard(host, g, r, { again: true });
  res.querySelector('#pAgain').onclick = daily; res.querySelector('#pOk').onclick = () => openPractice('daily');
}
export const practiceStats = () => P;
