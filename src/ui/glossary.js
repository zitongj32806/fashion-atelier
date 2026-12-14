// 名词引导：订单 / 关卡 / 主题里出现的面料、配件、印花、款式、颜色、工具名都可以点击，
// 弹出「这是什么 · 在哪里找 · 是否已解锁」，并能一键带你过去。
import { FABRICS, PRINTS } from '../render/fabrics.js';
import { TRIMS, EDGE_TRIMS, TRIM_PRICE } from '../render/trims.js';
import { GARMENTS, CATS } from '../patterns/blocks.js';
import { DYES, canUseFabric, canUseTrim, canUseGarment, GARMENT_LEVEL, ownedDyes } from '../game/progress.js';
import { CITIES, visited } from '../game/travel.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
import { moneyText } from './motif.js';

// ---------- 词条 ----------
// 每个词条：words（会被识别的写法）→ targets（可能对应的若干个东西）
const ENTRIES = [];
const add = (words, targets, note = '') => ENTRIES.push({ words: [].concat(words), targets: [].concat(targets), note });

const FAB_ALIAS = {
  satin: ['缎面', '缎料', '缎面光泽'], crepe: ['双绉'], poplin: ['棉府绸', '府绸'], linen: ['亚麻'], denim: ['牛仔'], jersey: ['针织汗布', '针织'],
  chiffon: ['雪纺'], organza: ['欧根纱'], tulle: ['网纱'], taffeta: ['塔夫绸'], wool: ['羊毛呢', '毛呢'], tweed: ['粗花呢', '花呢'], corduroy: ['灯芯绒'],
  velvet: ['丝绒'], cashmere: ['羊绒'], twillCotton: ['卡其', '斜纹布'], suede: ['绒面皮'], lurex: ['金银线', '闪光面料'], scuba: ['空气层'], polySatin: ['色丁缎'], acetate: ['醋酸'], rib: ['罗纹布'], mesh: ['网眼'], fleece: ['卫衣绒布'], lace: ['蕾丝'], jacquard: ['提花织锦', '织锦提花', '织锦', '提花'], sequin: ['亮片'], leather: ['皮革'], muslin: ['坯布', '白坯布'],
};
for (const f of FABRICS) add([f.zh, ...(FAB_ALIAS[f.id] || [])], { kind: 'fabric', id: f.id });
add(['薄纱', '垂感面料', '轻薄面料'], ['chiffon', 'georgette', 'organza', 'tulle', 'crepe', 'crepeSatin'].map(id => ({ kind: 'fabric', id })), '这一类面料都算。');

const PRINT_ALIAS = { gingham: ['格纹', '格子'], tartan: ['苏格兰格'], houndstooth: ['千鸟格'], dots: ['波点'], floral: ['小碎花', '碎花印花', '碎花'], stripe: ['细条纹', '条纹'], solid: ['素色'] };
for (const p of PRINTS) if (p.id !== 'upload') add([p.zh, ...(PRINT_ALIAS[p.id] || [])], { kind: 'print', id: p.id });

const TRIM_ALIAS = { frog: ['盘扣', '花扣'], knot: ['一字扣'], covered: ['包扣'], cnPatch: ['中式绣片', '绣片'], horn: ['牛角扣'], snap: ['四合扣', '按扣'], jeanBtn: ['工字扣'], eyelet: ['抽绳', '气眼'], rose: ['玫瑰'], feather: ['羽毛'], beadPatch: ['钉珠', '珠片绣'], crystalChain: ['水晶链'], invisZip: ['隐形拉链'], nylonZip: ['尼龙拉链'], resinZip: ['树脂拉链'], twoWayZip: ['双头拉链'], decoZip: ['装饰拉链'], pocket: ['贴袋', '口袋'], kangaroo: ['袋鼠兜'], button: ['纽扣', '两粒扣'], pearl: ['珍珠'], crystal: ['水钻'], bow: ['蝴蝶结'], flower: ['立体花'], zipper: ['金属拉链', '拉链'], buckle: ['腰带扣'], embroidery: ['刺绣贴花', '刺绣'], stud: ['铆钉'], brooch: ['珠宝胸针', '胸针'], tassel: ['流苏坠'] };
for (const t of TRIMS) add([t.zh, ...(TRIM_ALIAS[t.id] || [])].filter(w => w !== '拉链'), { kind: 'trim', id: t.id });
const EDGE_ALIAS = { ruffle: ['荷叶边', '木耳边'], picot: ['狗牙边'], ribHem: ['罗纹下摆'], ribCuff: ['罗纹袖口'], cnBinding: ['中式滚边', '镶滚'], beadEdge: ['钉珠边'], grosgrain: ['罗缎织带', '罗缎'], lace: ['下摆蕾丝', '蕾丝花边'], fringe: ['下摆流苏边', '流苏边'], pearls: ['领口珍珠链', '珍珠链'], belt: ['缎带腰带', '腰带'], piping: ['领口滚边', '滚边'], cuffLace: ['袖口蕾丝'] };
for (const t of EDGE_TRIMS) add([t.zh, ...(EDGE_ALIAS[t.id] || [])], { kind: 'edge', id: t.id });
add('流苏', [{ kind: 'trim', id: 'tassel' }, { kind: 'edge', id: 'fringe' }]);
add('金属扣件', ['zipper', 'buckle', 'stud', 'snap', 'jeanBtn'].map(id => ({ kind: 'trim', id })));
add(['拉链'], ['zipper', 'invisZip', 'nylonZip', 'resinZip', 'twoWayZip', 'decoZip'].map(id => ({ kind: 'trim', id })), '各种拉链都在「配件」页的「拉链」一组。');
add(['扣子'], ['button', 'covered', 'frog', 'knot', 'horn', 'snap', 'jeanBtn'].map(id => ({ kind: 'trim', id })));
add(['罗纹'], [{ kind: 'edge', id: 'ribHem' }, { kind: 'edge', id: 'ribCuff' }, { kind: 'fabric', id: 'rib' }]);
add(['珠宝类配件', '珠宝'], [...['crystal', 'brooch', 'pearl'].map(id => ({ kind: 'trim', id })), { kind: 'edge', id: 'pearls' }]);
add(['配件', '沿边装饰'], { kind: 'tab', id: 'trim', zh: '配件面板', how: '左侧「配件」页：上半部分是点放配件（选好后在 2D 衣片上点一下放置），下半部分是沿边装饰（勾选要装饰的边）。' });

// 款式
for (const g of GARMENTS) add(g.zh.replace(/（.*?）/g, ''), { kind: 'garment', id: g.id });
const catT = c => ({ kind: 'cat', id: c });
add(['连衣裙', '长裙', '晚礼服', '礼服', '婚纱'], catT('dress'));
add(['半裙', '半身裙'], catT('skirt'));
add(['裙装'], [catT('dress'), catT('skirt')]);
add(['裤装', '裤子'], [catT('pants'), { kind: 'garment', id: 'trousers' }]);
add(['外套', '西装', '风衣', '大衣'], catT('top'));
add(['衬衫'], [{ kind: 'garment', id: 'blouse' }, { kind: 'garment', id: 'shirt' }]);
add(['卫衣'], { kind: 'garment', id: 'hoodie' });
add(['原型', '合体原型'], { kind: 'garment', id: 'bodice' });

// 部位（参数）
const P = (words, key, zh) => add(words, { kind: 'param', id: key, zh });
P(['裙长'], 'length', '裙长');
P(['衣长'], 'length', '衣长');
P(['下摆展开', '裙摆', '摆量'], 'flare', '下摆展开');
P(['袖长'], 'sleeve', '袖长');
P(['膝围'], 'knee', '膝围');
P(['胸围放松量', '放松量', '松量'], 'bustEase', '胸围放松量');
P(['袖山吃势', '吃势'], 'capEase', '袖山吃势');
P(['领口'], 'neckDepth', '领口深');
P(['省道', '省'], 'dartLoc', '胸省位置');

// 颜色
const dyeWords = DYES.map(d => d.zh);
add([...dyeWords, ...CITIES.flatMap(c => c.dyes.map(d => d.zh))], { kind: 'color' });
add(['浅色系', '浅色', '深色', '颜色', '高饱和度颜色', '高饱和', '明度高', '粉紫色', '粉色', '红色系', '红色', '蓝绿色', '白色', '象牙色', '金色', '墨绿', '藏青', '黑'], { kind: 'color' });

// 工具 / 概念
add(['号型'], { kind: 'tab', id: 'body', zh: '人台面板', how: '左侧「人台」页选择性别与号型（如 160/84A）。订单里的号型必须和顾客一致。' });
add(['一键缝合成衣', '一键缝合', '缝合后', '垂坠', '静止'], { kind: 'ui', sel: '#bSew', zh: '一键缝合成衣', how: '顶栏右边的「一键缝合成衣」按钮。缝合后等 3D 里的衣服停止晃动（右上角显示「已静止」）。' });
add(['缝边长度匹配', '长度匹配'], { kind: 'ui', sel: '#bCheck', zh: '版型检查', how: '3D 窗口上方的「版型检查」会列出长度对不上的缝线，并能一键修正。' });
add(['缝合线'], { kind: 'ui', sel: '[data-tool="seam"]', zh: '缝合线工具', how: '2D 工具栏的「缝合线」：先点第一片的一条边（起点→终点），再点要缝上的另一条边。' });
add(['画衣片'], { kind: 'ui', sel: '[data-tool="draw"]', zh: '画衣片工具', how: '2D 工具栏的「画衣片」：连续点击画出轮廓，点回起点闭合。' });
add(['编辑点'], { kind: 'ui', sel: '[data-tool="point"]', zh: '编辑点工具', how: '拖动点改形；双击点变弧线；按住 Shift 拖动可锁定水平 / 垂直。' });
add(['导入纸样'], { kind: 'ui', sel: '#bImport', zh: '导入纸样', how: '顶栏「导入纸样」：上传纸样照片 / PNG / SVG，修正识别结果后导入。' });
add(['生成打版图', '打版图'], { kind: 'ui', sel: '#bExport', zh: '生成打版图', how: '顶栏「生成打版图」：导出带缝份、刀眼、布纹线的 SVG / PDF（A4 拼贴或 1:1 整张）。' });
add(['加省'], { kind: 'ui', sel: '[data-tool="dart"]', zh: '加省工具', how: '2D 工具栏的「加省」：点击衣片边缘加一个省，再用「编辑点」拖动省尖。' });
add(['弧线', '双击'], { kind: 'ui', sel: '[data-tool="point"]', zh: '双击变弧线', how: '切到「编辑点」，双击一个点，它两侧会变成平滑弧线；再双击一次恢复直线。' });

// ---------- 识别 ----------
const WORDS = [];
ENTRIES.forEach((e, i) => e.words.forEach(w => w && WORDS.push([w, i])));
WORDS.sort((a, b) => b[0].length - a[0].length);
const RX = new RegExp(WORDS.map(([w]) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
const lookup = new Map(WORDS.map(([w, i]) => [w, i]));

/** 把一段纯文本变成带可点击名词的 HTML */
export function linkify(text) {
  const s = String(text ?? ''); let out = '', last = 0, m;
  RX.lastIndex = 0;
  while ((m = RX.exec(s))) {
    out += esc(s.slice(last, m.index));
    out += `<a class="term" data-term="${lookup.get(m[0])}" tabindex="0">${esc(m[0])}</a>`;
    last = m.index + m[0].length;
  }
  return out + esc(s.slice(last));
}

// ---------- 弹窗 ----------
let api = null, pop = null;
const CITY = Object.fromEntries(CITIES.map(c => [c.id, c.zh]));
const fab = id => FABRICS.find(f => f.id === id);

function describe(t) {
  // 返回 { name, sub, where, status:'ok'|'buy'|'travel'|'level', actions:[[label, fn]] }
  if (t.kind === 'fabric') {
    const f = fab(t.id); if (!f) return null;
    const ok = canUseFabric(f.id);
    const r = { name: f.zh, sub: f.note || f.en, where: `左侧「面料」页 → 「${f.zh}」` };
    if (ok) return { ...r, status: 'ok', actions: [['直接换上', () => { api.setFabric({ id: f.id }); hide(); }], ['带我去', () => go('fabric', `[data-f="${f.id}"]`)]] };
    if (f.city) return { ...r, status: 'travel', where: `只在 ${CITY[f.city]} 的面料市场能买到`, actions: [[visited(f.city) ? `去${CITY[f.city]}` : '去火车站买票', () => { hide(); visited(f.city) ? api.openCity(f.city) : api.openStation(); }]] };
    return { ...r, status: 'buy', where: `时尚商城 → 面料，${moneyText(f.price)}`, actions: [['去商城购买', () => { hide(); api.openShop('fabric', f.id); }]] };
  }
  if (t.kind === 'print') {
    const p = PRINTS.find(x => x.id === t.id);
    return { name: p.zh, sub: '印花：可以叠加在任何面料上', where: '左侧「面料」页 → 「印花」一行', status: 'ok', actions: [['直接用上', () => { api.setFabric({ print: p.id }); hide(); }], ['带我去', () => go('fabric', `[data-pr="${p.id}"]`)]] };
  }
  if (t.kind === 'trim') {
    const x = TRIMS.find(q => q.id === t.id), ok = canUseTrim(x.id);
    const r = { name: x.zh, sub: '点放配件：选中后在 2D 衣片上点一下放置', where: `左侧「配件」页 → 「${x.zh}」` };
    if (ok) return { ...r, status: 'ok', actions: [['带我去', () => { go('trim', `[data-tt="${x.id}"]`, true); }]] };
    return { ...r, status: 'buy', where: `时尚商城 → 配件，${moneyText(TRIM_PRICE[x.id])}`, actions: [['去商城购买', () => { hide(); api.openShop('trim', x.id); }]] };
  }
  if (t.kind === 'edge') {
    const x = EDGE_TRIMS.find(q => q.id === t.id), ok = canUseTrim(x.id);
    const r = { name: x.zh, sub: '沿边装饰：自动贴着一整条边（下摆 / 领口 / 袖口 / 腰线）', where: `左侧「配件」页 → 沿边装饰 → 「${x.zh}」` };
    if (ok) return { ...r, status: 'ok', actions: [['带我去', () => go('trim', `[data-et="${x.id}"]`)]] };
    return { ...r, status: 'buy', where: `时尚商城 → 配件，${moneyText(TRIM_PRICE[x.id])}`, actions: [['去商城购买', () => { hide(); api.openShop('trim', x.id); }]] };
  }
  if (t.kind === 'garment') {
    const g = GARMENTS.find(q => q.id === t.id); if (!g) return null;
    const ok = canUseGarment(g.id);
    const r = { name: g.zh, sub: g.desc, where: `左侧「服型」页 → ${(CATS.find(c => c[0] === g.cat) || [])[1] || ''} → 「${g.zh}」` };
    if (ok) return { ...r, status: 'ok', actions: [['直接换成这个款', () => { hide(); api.setGarment(g.id); }], ['带我去', () => go('garment', `[data-g="${g.id}"]`, false, g.cat)]] };
    return { ...r, status: 'level', where: `Lv.${GARMENT_LEVEL[g.id]} 自动解锁，或在时尚商城 → 版型 提前购买`, actions: [['去商城看看', () => { hide(); api.openShop('garment', g.id); }]] };
  }
  if (t.kind === 'cat') {
    const cz = (CATS.find(q => q[0] === t.id) || [])[1] || t.id, list = GARMENTS.filter(g => g.cat === t.id);
    return { name: cz, sub: '这一类里的任何款式都算：' + list.map(g => g.zh).join('、'), where: `左侧「服型」页 → 类别「${cz}」`, status: 'ok', actions: [['带我去', () => go('garment', `[data-cat="${t.id}"]`, false, t.id)]] };
  }
  if (t.kind === 'param') {
    return { name: t.zh, sub: '服型的部位尺寸，拖动滑杆或直接输入', where: `左侧「服型」页 → 部位修改 → 「${t.zh}」（当前款式没有这个部位时不会显示）`, status: 'ok', actions: [['带我去', () => go('garment', `[data-p="${t.id}"],[data-pn="${t.id}"],[data-ps="${t.id}"],[data-pb="${t.id}"]`)]] };
  }
  if (t.kind === 'color') {
    return { name: '颜色', sub: `已拥有 ${ownedDyes().length} 种染料。没有的颜色可以去商城买染料，或去染坊自己调色；各城市还有特色染料。`, where: '左侧「面料」页 → 「染色」', status: 'ok', actions: [['带我去', () => go('fabric', '#dyeMain')], ['买染料', () => { hide(); api.openShop('dye'); }]] };
  }
  if (t.kind === 'tab') return { name: t.zh, sub: t.how, where: '', status: 'ok', actions: [['带我去', () => go(t.id, null)]] };
  if (t.kind === 'ui') return { name: t.zh, sub: t.how, where: '', status: 'ok', actions: [['指给我看', () => { hide(); flash(document.querySelector(t.sel)); }]] };
  return null;
}

function flash(el) {
  if (!el) { api.toast('当前页面上找不到它（可能这个款式没有该部位）'); return; }
  const d = el.closest('details'); if (d && !d.open) d.open = true;
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  setTimeout(() => el.classList.remove('flash'), 2600);
}
function go(tab, sel, pick = false, cat = null) {
  hide();
  api.showTab(tab);
  if (cat) { const c = document.querySelector(`#panel [data-cat="${cat}"]`); if (c && !c.classList.contains('on')) c.click(); }
  if (!sel) return;
  requestAnimationFrame(() => { const el = document.querySelector('#panel ' + sel.split(',').join(',#panel ')); if (pick && el) el.click(); flash(pick ? document.querySelector('#panel ' + sel) : el); });
}

const ST = { ok: ['已拥有', 'ok'], buy: ['需购买', 'buy'], travel: ['需旅行', 'buy'], level: ['未解锁', 'buy'] };
function show(anchor) {
  const e = ENTRIES[+anchor.dataset.term]; if (!e) return;
  const items = e.targets.map(describe).filter(Boolean);
  if (!items.length) return;
  pop = pop || Object.assign(document.createElement('div'), { className: 'gloss', id: 'gloss' });
  document.body.appendChild(pop);
  pop.innerHTML = `<button class="gx" aria-label="关闭">✕</button>${e.note ? `<p class="gn">${esc(e.note)}</p>` : ''}` + items.map((d, k) => `<div class="gi">
    <div class="gt"><b>${esc(d.name)}</b>${ST[d.status] ? `<span class="gs ${ST[d.status][1]}">${ST[d.status][0]}</span>` : ''}</div>
    ${d.sub ? `<p>${esc(d.sub)}</p>` : ''}${d.where ? `<p class="gw">📍 ${esc(d.where)}</p>` : ''}
    <div class="ga">${d.actions.map((a, j) => `<button data-ga="${k}:${j}" class="${j === 0 ? 'pri' : ''}">${esc(a[0])}</button>`).join('')}</div></div>`).join('');
  pop.querySelector('.gx').onclick = hide;
  pop.querySelectorAll('[data-ga]').forEach(b => b.onclick = ev => { ev.stopPropagation(); const [k, j] = b.dataset.ga.split(':').map(Number); items[k].actions[j][1](); });
  const r = anchor.getBoundingClientRect(), W = Math.min(320, innerWidth - 16);
  pop.style.width = W + 'px';
  pop.style.left = Math.max(8, Math.min(innerWidth - W - 8, r.left + r.width / 2 - W / 2)) + 'px';
  pop.hidden = false;
  const h = pop.offsetHeight;
  pop.style.top = (r.bottom + 8 + h < innerHeight ? r.bottom + 8 : Math.max(8, r.top - h - 8)) + 'px';
}
function hide() { if (pop) pop.hidden = true; }

export function initGlossary(_api) {
  api = _api;
  document.addEventListener('click', e => {
    const a = e.target.closest('.term');
    if (a) { e.preventDefault(); e.stopPropagation(); show(a); return; }
    if (pop && !pop.hidden && !e.target.closest('#gloss')) hide();
  }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); if (e.key === 'Enter' && e.target.classList?.contains('term')) show(e.target); });
}
