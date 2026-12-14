import { isDress, isSkirt, isSkirtish, isPants, isOuter, isShirt } from './kinds.js';
// 每周潮流 + 季节活动：按真实日期变化。符合潮流的设计在订单、品牌发售里有加成
import { hueIn, profile, saveProfile } from './progress.js';
import { has } from './context.js';

// ---------- 每周潮流 ----------
const COLORS = [
  { zh: '樱花粉', hex: '#efb8c6', t: c => hueIn(c.hue, 320, 15) && c.lum > 0.6 },
  { zh: '复古酒红', hex: '#6d1f30', t: c => hueIn(c.hue, 330, 15) && c.lum < 0.42 && c.sat > 0.25 },
  { zh: '薄荷绿', hex: '#a9dcc8', t: c => hueIn(c.hue, 130, 175) && c.lum > 0.55 },
  { zh: '孔雀蓝', hex: '#1f7f8c', t: c => hueIn(c.hue, 175, 205) && c.sat > 0.3 },
  { zh: '奶油白', hex: '#f4ede1', t: c => c.lum > 0.85 && c.sat < 0.6 },
  { zh: '午夜黑', hex: '#1f1c22', t: c => c.lum < 0.18 },
  { zh: '薰衣草紫', hex: '#a993d9', t: c => hueIn(c.hue, 245, 290) && c.lum > 0.45 },
  { zh: '焦糖驼', hex: '#b88b5a', t: c => hueIn(c.hue, 20, 45) && c.sat > 0.2 && c.lum > 0.3 && c.lum < 0.7 },
  { zh: '钴蓝', hex: '#2b55c2', t: c => hueIn(c.hue, 210, 240) && c.sat > 0.45 },
  { zh: '香槟金', hex: '#d4b27a', t: c => hueIn(c.hue, 30, 55) && c.lum > 0.55 && c.sat > 0.2 },
];
const FABS = [
  { zh: '缎面光泽', ids: ['satin'] }, { zh: '双绉', ids: ['crepe'] }, { zh: '亚麻', ids: ['linen'] }, { zh: '牛仔', ids: ['denim'] },
  { zh: '丝绒', ids: ['velvet'] }, { zh: '粗花呢', ids: ['tweed'] }, { zh: '蕾丝', ids: ['lace'] }, { zh: '薄纱（雪纺/欧根纱/网纱）', ids: ['chiffon', 'organza', 'tulle'] },
  { zh: '织锦提花', ids: ['jacquard'] }, { zh: '皮革', ids: ['leather'] },
];
const ITEMS = [
  { zh: '连衣裙', t: isDress }, { zh: 'A 字裙', t: c => c.garmentId === 'skirt' }, { zh: '外套西装', t: isOuter },
  { zh: '衬衫', t: isShirt }, { zh: '裤装', t: isPants }, { zh: '卫衣', t: c => c.garmentId === 'hoodie' },
];
const DETAILS = [
  { zh: '珍珠', t: c => has(c, 'pearl', 'pearls') }, { zh: '蝴蝶结', t: c => has(c, 'bow') }, { zh: '格纹', t: c => ['gingham', 'tartan', 'houndstooth'].includes(c.fabric.print) },
  { zh: '碎花', t: c => c.fabric.print === 'floral' || has(c, 'flower') }, { zh: '流苏', t: c => has(c, 'tassel', 'fringe') }, { zh: '蕾丝花边', t: c => has(c, 'lace', 'cuffLace') },
  { zh: '金属扣件', t: c => has(c, 'buckle', 'stud', 'zipper') }, { zh: '波点', t: c => c.fabric.print === 'dots' },
];

export function weekKey(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const w = Math.ceil(((t - y0) / 864e5 + 1) / 7);
  return { year: t.getUTCFullYear(), week: w, id: t.getUTCFullYear() * 100 + w };
}
export function weekTrend(d = new Date()) {
  const k = weekKey(d); let s = k.id * 2654435761 >>> 0;
  const r = n => { s = (s * 1103515245 + 12345) >>> 0; return s % n; };
  return { key: k, color: COLORS[r(COLORS.length)], fabric: FABS[r(FABS.length)], item: ITEMS[r(ITEMS.length)], detail: DETAILS[r(DETAILS.length)] };
}
/** 设计符合几条潮流 → 倍率：0 条 ×1，1 条 ×1.3，2 条及以上 ×2 */
export function trendMatch(ctx, tr = weekTrend()) {
  const fid = ctx.fabric.id;
  const list = [
    { zh: `流行色：${tr.color.zh}`, ok: safe(() => tr.color.t(ctx)) },
    { zh: `流行面料：${tr.fabric.zh}`, ok: tr.fabric.ids.includes(fid) },
    { zh: `流行单品：${tr.item.zh}`, ok: safe(() => tr.item.t(ctx)) },
    { zh: `流行元素：${tr.detail.zh}`, ok: safe(() => tr.detail.t(ctx)) },
  ];
  const n = list.filter(x => x.ok).length;
  return { list, n, mult: n >= 2 ? 2 : n === 1 ? 1.3 : 1 };
}
const safe = f => { try { return !!f(); } catch (e) { return false; } };

// ---------- 季节活动（按月日，跨年也可） ----------
const E = (id, zh, from, to, deco, palette, desc, checks, reward) => ({ id, zh, from, to, deco, palette, desc, checks, reward });
export const EVENTS = [
  E('newyear', '新春织锦节', [1, 20], [2, 19], 'lantern', ['#b3263e', '#d9b56a', '#fbe9d2'], '红灯笼挂满小镇。用红与金、织锦和流苏做一套新年衣。',
    [{ zh: '红色系', t: c => hueIn(c.hue, 340, 20) && c.sat > 0.3 }, { zh: '织锦/缎面/丝绒', t: c => ['jacquard', 'satin', 'velvet'].includes(c.fabric.id) }, { zh: '流苏、刺绣或胸针', t: c => has(c, 'tassel', 'fringe', 'embroidery', 'brooch') }], 400),
  E('valentine', '情人节限定', [2, 7], [2, 14], 'hearts', ['#f6c1cf', '#c4587a', '#fff2f5'], '给心上人的一件衣服：粉色、蝴蝶结、珍珠。',
    [{ zh: '粉色或红色', t: c => hueIn(c.hue, 320, 15) && c.sat > 0.2 }, { zh: '蝴蝶结或珍珠', t: c => has(c, 'bow', 'pearl', 'pearls') }, { zh: '缎面/雪纺/蕾丝', t: c => ['satin', 'chiffon', 'lace'].includes(c.fabric.id) }], 300),
  E('garden', '春季花园周', [3, 15], [4, 30], 'blossom', ['#f6d7e1', '#c9e3c4', '#fff6dc'], '樱花开了。轻盈的花朵与浅色是这季主角。',
    [{ zh: '浅色系', t: c => c.lum > 0.7 }, { zh: '碎花或立体花', t: c => c.fabric.print === 'floral' || has(c, 'flower', 'embroidery') }, { zh: '裙装', t: isSkirtish }], 350),
  E('grad', '毕业季', [5, 20], [6, 30], 'confetti', ['#22355c', '#f4ede1', '#d4b27a'], '为毕业典礼和第一份工作准备一套得体的衣服。',
    [{ zh: '衬衫、西装或外套', t: c => isShirt(c) || isOuter(c) }, { zh: '藏青、黑或白', t: c => c.sat < 0.45 && (c.lum < 0.35 || c.lum > 0.82) }, { zh: '缝边长度匹配', t: c => c.seamWorst < 1.5 }], 350),
  E('summer', '夏日海滨', [7, 1], [8, 31], 'sun', ['#2f8fa5', '#9fd7d9', '#f3efe6'], '海风、亚麻和蓝白条纹。',
    [{ zh: '亚麻/棉府绸/雪纺', t: c => ['linen', 'poplin', 'chiffon'].includes(c.fabric.id) }, { zh: '蓝绿色或白色', t: c => (hueIn(c.hue, 170, 235) && c.sat > 0.2) || c.lum > 0.85 }, { zh: '条纹或素色', t: c => ['stripe', 'solid'].includes(c.fabric.print) }], 300),
  E('campus', '开学学院风', [9, 1], [10, 20], 'leaves', ['#6b2737', '#2c4670', '#d9c7b0'], '格纹、纽扣、毛呢——新学期的衣橱。',
    [{ zh: '格纹/千鸟格', t: c => ['gingham', 'tartan', 'houndstooth'].includes(c.fabric.print) }, { zh: '羊毛呢/粗花呢/灯芯绒', t: c => ['wool', 'tweed', 'corduroy'].includes(c.fabric.id) }, { zh: '至少 2 粒纽扣', t: c => c.trims.filter(t => t.type === 'button').length >= 2 }], 350),
  E('halloween', '万圣夜', [10, 21], [10, 31], 'pumpkin', ['#1d1d1f', '#e07a2e', '#6b3f7a'], '南瓜灯亮起来：黑、橙、紫，越戏剧越好。',
    [{ zh: '黑/橙/紫', t: c => c.lum < 0.2 || (hueIn(c.hue, 15, 40) && c.sat > 0.5) || (hueIn(c.hue, 260, 300) && c.sat > 0.3) }, { zh: '丝绒/蕾丝/塔夫绸/网纱', t: c => ['velvet', 'lace', 'taffeta', 'tulle'].includes(c.fabric.id) }, { zh: '至少 2 个配件', t: c => c.trimCount + c.edge.length >= 2 }], 300),
  E('fw', '秋冬时装月', [11, 1], [11, 30], 'leaves', ['#5a5560', '#a86b3c', '#efe4d0'], '大衣与西装的季节：有身骨的面料、利落的版型。',
    [{ zh: '外套或西装', t: isOuter }, { zh: '羊毛呢/粗花呢/皮革', t: c => ['wool', 'tweed', 'leather'].includes(c.fabric.id) }, { zh: '缝边长度匹配', t: c => c.seamWorst < 1.5 }], 400),
  E('winter', '冬日节庆', [12, 1], [1, 6], 'snow', ['#7d1d2c', '#1f5c45', '#d4b27a'], '小镇下雪了，广场亮起圣诞树。做一套节日派对的衣服吧。',
    [{ zh: '酒红、墨绿或金色', t: c => (hueIn(c.hue, 330, 15) && c.lum < 0.45) || (hueIn(c.hue, 130, 170) && c.lum < 0.4) || (hueIn(c.hue, 30, 55) && c.sat > 0.25) }, { zh: '丝绒/亮片/缎面/提花', t: c => ['velvet', 'sequin', 'satin', 'jacquard'].includes(c.fabric.id) }, { zh: '珍珠、水钻、蝴蝶结或胸针', t: c => has(c, 'pearl', 'pearls', 'crystal', 'bow', 'brooch') }], 450),
];
const md = d => (d.getMonth() + 1) * 100 + d.getDate();
export function currentEvent(d = new Date()) {
  const x = md(d);
  return EVENTS.find(e => { const a = e.from[0] * 100 + e.from[1], b = e.to[0] * 100 + e.to[1]; return a <= b ? x >= a && x <= b : x >= a || x <= b; }) || null;
}
export function eventMatch(ctx, ev = currentEvent()) {
  if (!ev) return { list: [], all: false };
  const list = ev.checks.map(k => ({ zh: k.zh, ok: safe(() => k.t(ctx)) }));
  return { list, all: list.every(x => x.ok) };
}
/** 活动进度：交付 / 发售 3 件全部符合的作品即可领奖（每个活动每年一次） */
export const EVENT_GOAL = 3;
export function eventState(ev = currentEvent()) {
  if (!ev) return null;
  const k = ev.id + new Date().getFullYear();
  profile.events = profile.events || {};
  const st = profile.events[k] = profile.events[k] || { n: 0, claimed: false };
  return st;
}
export function eventProgress(ctx) {
  const ev = currentEvent(); if (!ev) return null;
  const st = eventState(ev);
  if (eventMatch(ctx, ev).all && st.n < EVENT_GOAL) { st.n++; saveProfile(); return st; }
  return null;
}
