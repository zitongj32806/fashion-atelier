// 玩家进度：金币、经验/等级、口碑、已购面料与配件、关卡记录；本地保存
import { FABRICS, getFabric } from '../render/fabrics.js';
import { TRIM_PRICE } from '../render/trims.js';
import { CITY_DYES } from './travel.js';

export const LEVELS = [
  { xp: 0, zh: '学徒裁缝' }, { xp: 120, zh: '打版助理' }, { xp: 300, zh: '样衣师' },
  { xp: 600, zh: '设计师' }, { xp: 1000, zh: '主设计师' }, { xp: 1600, zh: '创意总监' },
];
export const GARMENT_LEVEL = { bodice: 1, skirt: 1, dress: 1, shirt: 1, blouse: 1, slip: 1, pencil: 1, shorts: 1, pants: 2, trousers: 2, pleated: 2, circle: 2, wideleg: 2, tapered: 2, jeans: 2, shirtdress: 2, princess: 2, jacket: 3, hoodie: 3, mermaid: 3, qipao: 3, blazer: 3, suit: 4, trench: 4, coat: 4 };
// 提前购买服型纸样的价格
export const GARMENT_PRICE = { pants: 200, trousers: 200, pleated: 180, circle: 180, wideleg: 200, tapered: 200, jeans: 240, shirtdress: 260, princess: 280, jacket: 350, hoodie: 300, mermaid: 320, qipao: 360, blazer: 420, suit: 500, trench: 480, coat: 480 };

// 染料：price 0 为初始拥有
export const DYES = [
  { id: 'ivory', zh: '象牙白', hex: '#f4ede1', price: 0 }, { id: 'ink', zh: '墨黑', hex: '#1f1c22', price: 0 },
  { id: 'crimson', zh: '绯红', hex: '#b3263e', price: 0 }, { id: 'navy', zh: '藏青', hex: '#22355c', price: 0 },
  { id: 'sage', zh: '鼠尾草绿', hex: '#93a68a', price: 0 }, { id: 'camel', zh: '驼色', hex: '#b88b5a', price: 0 },
  { id: 'sakura', zh: '樱粉', hex: '#efc3cc', price: 0 }, { id: 'mist', zh: '雾紫', hex: '#b9a8d6', price: 0 },
  { id: 'peony', zh: '牡丹粉', hex: '#d9668a', price: 40 }, { id: 'coral', zh: '珊瑚', hex: '#ec8a72', price: 40 },
  { id: 'butter', zh: '奶油黄', hex: '#f2dc96', price: 40 }, { id: 'mustard', zh: '芥末黄', hex: '#c9a12f', price: 50 },
  { id: 'mint', zh: '薄荷', hex: '#a9dcc8', price: 40 }, { id: 'emerald', zh: '祖母绿', hex: '#1f7a5c', price: 60 },
  { id: 'teal', zh: '孔雀蓝', hex: '#1f7f8c', price: 60 }, { id: 'sky', zh: '天青', hex: '#9cc6e4', price: 40 },
  { id: 'cobalt', zh: '钴蓝', hex: '#2b55c2', price: 60 }, { id: 'lavender', zh: '薰衣草', hex: '#a993d9', price: 40 },
  { id: 'plum', zh: '梅子紫', hex: '#5e2a52', price: 60 }, { id: 'wine', zh: '酒红', hex: '#6d1f30', price: 60 },
  { id: 'rust', zh: '铁锈红', hex: '#a24a2a', price: 50 }, { id: 'chocolate', zh: '可可棕', hex: '#4e3326', price: 50 },
  { id: 'stone', zh: '岩灰', hex: '#8c8a86', price: 40 }, { id: 'gold', zh: '香槟金', hex: '#d4b27a', price: 80 },
];
export const PALETTE_PRICE = 400; // 自由调色盘：解锁任意颜色
export const MIX_PRICE = 20; // 染坊调一次色

export function ownedDyes() {
  if (profile.sandbox) return [...DYES, ...CITY_DYES, ...(profile.owned.mixed || [])];
  return [...DYES.filter(d => !d.price || profile.owned.dyes.includes(d.id)), ...CITY_DYES.filter(d => profile.owned.dyes.includes(d.id)), ...(profile.owned.mixed || [])];
}
export const canFreeColor = () => profile.sandbox || profile.owned.dyes.includes('palette');

const KEY = 'atelier.profile';
export const profile = {
  coins: 300, xp: 0, rep: 0, delivered: 0,
  owned: { fabrics: [], trims: [], dyes: [], garments: [], mixed: [] },
  career: {}, week: { played: 0, wins: 0, best: 0 },
  sandbox: false, onboarded: false,
  travel: { passes: [], stamps: [] },
  brand: null, // { name, logo, color, style, fans, launches: [] }
};
export function loadProfile() {
  try { Object.assign(profile, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* 忽略 */ }
  profile.owned = { fabrics: [], trims: [], dyes: [], garments: [], mixed: [], ...(profile.owned || {}) };
  profile.week = { played: 0, wins: 0, best: 0, ...(profile.week || {}) };
  profile.travel = { passes: [], stamps: [], ...(profile.travel || {}) };
}
export function saveProfile() { try { localStorage.setItem(KEY, JSON.stringify(profile)); } catch (e) { /* 忽略 */ } }

export function level() {
  let i = 0; while (i < LEVELS.length - 1 && profile.xp >= LEVELS[i + 1].xp) i++;
  const cur = LEVELS[i], next = LEVELS[i + 1];
  return { n: i + 1, zh: cur.zh, next, pct: next ? (profile.xp - cur.xp) / (next.xp - cur.xp) : 1 };
}
export function earn(coins, xp, rep = 0) {
  const before = level().n;
  profile.coins += coins; profile.xp += xp; profile.rep += rep;
  saveProfile();
  return level().n > before ? level() : null; // 返回升级信息
}
export const canUseFabric = id => profile.sandbox || (getFabric(id).price || 0) === 0 || profile.owned.fabrics.includes(id);
export const canUseTrim = id => profile.sandbox || !TRIM_PRICE[id] || profile.owned.trims.includes(id);
export const canUseGarment = id => profile.sandbox || level().n >= (GARMENT_LEVEL[id] || 1) || profile.owned.garments.includes(id);
export function buy(kind, id, price) {
  if (profile.coins < price) return false;
  profile.coins -= price;
  (profile.owned[kind] = profile.owned[kind] || []).push(id);
  saveProfile();
  return true;
}
export const shopFabrics = () => FABRICS.filter(f => f.price > 0 && !f.city);

// ---------- 成就（展览馆） ----------
export const ACHIEVEMENTS = [
  { id: 'first', zh: '第一位顾客', desc: '完成第一笔订单', t: p => p.delivered >= 1 },
  { id: 'ten', zh: '小有名气', desc: '累计交付 10 单', t: p => p.delivered >= 10 },
  { id: 'rep', zh: '口碑载道', desc: '口碑累计 20 颗星', t: p => p.rep >= 20 },
  { id: 'career3', zh: '出师', desc: '完成生涯第一章', t: p => ['c1', 'c2', 'c3'].every(k => p.career[k]) },
  { id: 'career9', zh: '独当一面', desc: '完成全部 9 个生涯关卡', t: p => Object.keys(p.career).length >= 9 },
  { id: 'week1', zh: '登上 T 台', desc: '参加一次时装周', t: p => p.week.played >= 1 },
  { id: 'champ', zh: '时装周冠军', desc: '时装周拿到第 1 名', t: p => p.week.wins >= 1 },
  { id: 'fab8', zh: '面料收藏家', desc: '购买 8 种面料', t: p => p.owned.fabrics.length >= 8 },
  { id: 'dye', zh: '调色师', desc: '在染坊调出 3 种颜色', t: p => (p.owned.mixed || []).length >= 3 },
  { id: 'rich', zh: '工坊老板', desc: '同时持有 2000 金币', t: p => p.coins >= 2000 },
  { id: 'travel1', zh: '出发吧', desc: '第一次去面料之城旅行', t: p => (p.travel?.passes || []).length >= 1 },
  { id: 'travel4', zh: '环球买手', desc: '四座城市都去过', t: p => (p.travel?.passes || []).length >= 4 },
  { id: 'brand', zh: '自立门户', desc: '创立自己的品牌', t: p => !!p.brand },
  { id: 'launch', zh: '首个系列', desc: '发布第一个系列', t: p => (p.brand?.launches || []).length >= 1 },
  { id: 'fans', zh: '人气品牌', desc: '品牌粉丝达到 1000', t: p => (p.brand?.fans || 0) >= 1000 },
  { id: 'cover', zh: '封面人物', desc: '拍出第一张杂志封面', t: p => (p.photoCount || 0) >= 1 },
];

// ---------- 每日（咖啡馆） ----------
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
export const canClaimDaily = () => profile.daily !== today();
export function claimDaily() { if (!canClaimDaily()) return 0; profile.daily = today(); profile.streak = (profile.streak || 0) + 1; const c = 50 + Math.min(6, profile.streak - 1) * 10; profile.coins += c; saveProfile(); return c; }

// ---------- 颜色工具（挑战/订单评判用） ----------
export function hsl(hex) {
  const n = parseInt(String(hex || '#888888').slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  let h = 0, s = 0;
  if (mx !== mn) {
    const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60;
  }
  return { h, s, l };
}
export const hueIn = (h, a, b) => a <= b ? h >= a && h <= b : h >= a || h <= b;
