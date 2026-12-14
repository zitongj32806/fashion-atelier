// 自有品牌：系列（3–5 件作品）→ 橱窗 → 定价 → 一周销售模拟 → 营业额、分成金币、粉丝、评价
import { profile, saveProfile } from './progress.js';
import { ctxFromSummary } from './context.js';
import { weekTrend, trendMatch, currentEvent, eventMatch } from './trends.js';
import { getFabric } from '../render/fabrics.js';

export const STYLES = [
  { id: 'elegant', zh: '优雅', desc: '流动的面料、裙装、柔和的颜色', fit: c => (['satin', 'crepe', 'chiffon', 'lace', 'taffeta'].includes(c.fabric.id) ? 0.25 : 0) + (['dress', 'skirt'].includes(c.garmentId) ? 0.2 : 0) + (c.sat < 0.5 ? 0.05 : 0) },
  { id: 'street', zh: '街头', desc: '牛仔、皮革、卫衣与高饱和色', fit: c => (['denim', 'leather', 'fleece', 'jersey'].includes(c.fabric.id) ? 0.25 : 0) + (['hoodie', 'pants', 'trousers'].includes(c.garmentId) ? 0.2 : 0) + (c.sat > 0.45 ? 0.1 : 0) },
  { id: 'luxe', zh: '轻奢', desc: '城市特产面料、织锦丝绒、精致配件', fit: c => (c.fabric.city ? 0.25 : 0) + (['jacquard', 'velvet', 'sequin', 'satin', 'tweed'].includes(c.fabric.id) ? 0.15 : 0) + (c.trimCount + c.edge.length >= 2 ? 0.1 : 0) },
  { id: 'avant', zh: '前卫', desc: '大胆改版：弧线、自建缝合、多次修改', fit: c => Math.min(0.45, c.arcs * 0.05 + c.customSeams * 0.1 + (c.editCount || 0) * 0.02) + (c.fabric.print !== 'solid' ? 0.05 : 0) },
];
export const LOGOS = ['serif', 'script', 'mono', 'crest'];
export const WINDOWS = [
  { id: 'garden', zh: '玫瑰花园', deco: ['blossom'] }, { id: 'paris', zh: '巴黎夜色', deco: [] },
  { id: 'minimal', zh: '极简白', deco: [] }, { id: 'festive', zh: '节日橱窗', deco: ['snow', 'lantern', 'hearts', 'pumpkin', 'confetti', 'leaves', 'sun'] },
];
export const PROPS = [['flowers', '花束'], ['gifts', '礼盒'], ['lights', '灯串'], ['mirror', '古董镜'], ['balloons', '气球'], ['books', '时装书']];

export const TIERS = [{ f: 0, zh: '新锐品牌' }, { f: 300, zh: '设计师品牌' }, { f: 1000, zh: '人气品牌' }, { f: 3000, zh: '高定品牌' }];
export const tier = (fans = 0) => { let t = TIERS[0]; for (const x of TIERS) if (fans >= x.f) t = x; return t; };

export function createBrand({ name, logo, color, style }) {
  profile.brand = { name: name.trim().slice(0, 14) || 'Maison', logo, color, style, fans: 0, launches: [], created: Date.now() };
  saveProfile();
  return profile.brand;
}

/** 单件成本：面料单价折算 + 人工 */
export function lookCost(m) { const f = getFabric(m.realFabric || m.fabric); return Math.round(60 + (f.price || 60) * 0.35 + (m.trimCount || 0) * 8); }
export function lookQuality(item) {
  const m = item.meta; if (!m) return 0.6;
  return Math.min(1.15, 0.45 + (m.seamWorst < 1.5 ? 0.2 : 0) + (m.settled ? 0.15 : 0) + (item.stars || 0) * 0.05 + Math.min(0.15, (m.arcs || 0) * 0.02 + (m.customSeams || 0) * 0.05));
}
export function lookAppeal(item, brand = profile.brand) {
  const m = item.meta; if (!m) return { q: 0.6, t: 1, e: 1, f: 1, tm: null, em: null };
  const c = ctxFromSummary(m);
  const tm = trendMatch(c, weekTrend()), ev = currentEvent(), em = ev ? eventMatch(c, ev) : null;
  const st = STYLES.find(s => s.id === brand?.style) || STYLES[0];
  return { q: lookQuality(item), t: tm.mult, e: em && em.all ? 1.4 : 1, f: 0.85 + Math.min(0.5, st.fit(c)), tm, em };
}
/** 建议零售价 */
export function refPrice(item) { const a = lookAppeal(item); return Math.round((lookCost(item.meta || {}) * 2.2 + 140 * a.q + (profile.brand?.style === 'luxe' ? 80 : 0)) / 10) * 10; }
export function demandLevel(item, price) {
  const a = lookAppeal(item), P0 = refPrice(item);
  const v = a.q * a.t * a.e * a.f * Math.exp(-1.6 * (price / P0 - 1));
  return v > 1.6 ? '火爆' : v > 1.0 ? '高' : v > 0.6 ? '中' : '低';
}

/** 一周销售模拟 */
export function simulateLaunch({ items, prices, window, props, name }) {
  const b = profile.brand, ev = currentEvent();
  const winMult = 1 + props.length * 0.05 + (WINDOWS.find(w => w.id === window)?.deco.includes(ev?.deco) ? 0.15 : 0) + (window === 'paris' && b.style === 'luxe' ? 0.08 : 0) + (window === 'minimal' && b.style === 'avant' ? 0.08 : 0) + (window === 'garden' && b.style === 'elegant' ? 0.08 : 0);
  const D0 = 3 + b.fans / 400;
  const curve = [1.7, 1.25, 1, 0.9, 0.85, 1.15, 1.3];
  let seed = Date.now() >>> 0; const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
  const crowd = Math.pow(items.length, 0.3);
  const looks = items.map((it, i) => {
    const a = lookAppeal(it, b), cost = lookCost(it.meta || {}), P0 = refPrice(it), price = prices[i];
    const el = Math.max(0.15, Math.min(2.5, Math.exp(-1.6 * (price / P0 - 1))));
    const days = curve.map(k => Math.max(0, Math.round(D0 * a.q * a.t * a.e * a.f * winMult * el * k * (0.85 + rnd() * 0.3) / crowd * 1.6)));
    const units = days.reduce((x, y) => x + y, 0);
    return { id: it.id, name: it.name, img: it.img, price, cost, units, days, revenue: units * price, profit: units * (price - cost), a, P0 };
  });
  const daily = curve.map((_, d) => looks.reduce((s, l) => s + l.days[d] * l.price, 0));
  const revenue = looks.reduce((s, l) => s + l.revenue, 0), profit = looks.reduce((s, l) => s + l.profit, 0);
  const coins = Math.max(30, Math.round(profit / 40));
  const fans = Math.round(looks.reduce((s, l) => s + l.units * (0.6 + 0.3 * l.a.q) * (l.a.t > 1 ? 1.3 : 1), 0));
  const best = looks.slice().sort((x, y) => y.units - x.units)[0];
  const pricey = looks.filter(l => l.price > l.P0 * 1.35), cheap = looks.filter(l => l.price < l.P0 * 0.75);
  const reviews = [];
  if (best) reviews.push({ who: '时尚博主 Mia', say: `「${best.name}」是这季的爆款，${best.a.t > 1 ? '完全踩中了本周潮流' : '版型干净耐看'}。` });
  if (looks.some(l => l.a.e > 1) && ev) reviews.push({ who: '老顾客', say: `正好赶上${ev.zh}，买来就穿上了！` });
  if (pricey.length) reviews.push({ who: '路人', say: `「${pricey[0].name}」好看是好看，就是价格有点下不去手……` });
  if (cheap.length) reviews.push({ who: '买手店老板', say: `「${cheap[0].name}」这个价格太良心了，你不赚钱吗？` });
  if (looks.every(l => l.a.q > 0.85)) reviews.push({ who: 'Vera · 主编', say: '整个系列的缝线都很干净，看得出打版功底。' });
  if (reviews.length < 3) reviews.push({ who: '店员', say: winMult > 1.2 ? '橱窗太好看了，好多人停下来拍照。' : '橱窗可以再多点装饰，吸引路过的人。' });
  const L = { id: 'L' + Date.now().toString(36), name: name || `${new Date().getFullYear()} 系列`, date: Date.now(), looks: looks.map(l => ({ id: l.id, name: l.name, units: l.units, price: l.price })), revenue, profit, coins, fans, window, props };
  b.launches.push(L); if (b.launches.length > 20) b.launches.shift();
  b.fans += fans;
  saveProfile();
  return { ...L, looks, daily, best, reviews, winMult };
}
