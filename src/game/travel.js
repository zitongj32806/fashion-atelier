// 旅行采购：从小镇车站出发去面料之城，买当地特产面料与限定染料，集邮票
import { FABRICS } from '../render/fabrics.js';
import { profile, saveProfile, level } from './progress.js';

export const CITIES = [
  {
    id: 'suzhou', zh: '苏州', en: 'Suzhou', ticket: 150, lv: 1, sky: ['#cfe3e8', '#f6efe2'], accent: '#24466c',
    desc: '丝绸之府：桑蚕丝、宋锦、香云纱。小桥流水边的绸缎庄。',
    greet: '老板娘：今朝新到的重缎，侬摸摸看，滑得来像水。',
    dyes: [{ id: 'tianshui', zh: '天水碧', hex: '#8fb9b1', price: 50 }, { id: 'yanzhi', zh: '胭脂', hex: '#c0485a', price: 50 }, { id: 'qiuxiang', zh: '秋香', hex: '#c7b15c', price: 50 }],
  },
  {
    id: 'paris', zh: '巴黎', en: 'Paris', ticket: 300, lv: 2, sky: ['#dfd6ea', '#f7ece6'], accent: '#1c181d',
    desc: '高定之都：列维斯蕾丝、米卡多真丝、粉金花呢。',
    greet: 'Madame Odile：Bonjour！这卷黑蕾丝是加莱老织机织的，全城只剩三卷。',
    dyes: [{ id: 'dove', zh: '鸽灰', hex: '#b8b2ac', price: 60 }, { id: 'rosegold', zh: '玫瑰金', hex: '#d9a691', price: 70 }, { id: 'minuit', zh: '午夜蓝', hex: '#1e2a4e', price: 60 }],
  },
  {
    id: 'kyoto', zh: '京都', en: 'Kyoto', ticket: 300, lv: 3, sky: ['#f4dfe3', '#f6efe2'], accent: '#4a2347',
    desc: '织锦与染色：西阵织、绉缅、近江麻。',
    greet: '织元师傅：西阵织要织一个月，金线是一根根手捻的。',
    dyes: [{ id: 'kyomurasaki', zh: '京紫', hex: '#6b3f7a', price: 60 }, { id: 'matcha', zh: '抹茶', hex: '#7c8e4d', price: 50 }, { id: 'shuurushi', zh: '朱漆', hex: '#c8462f', price: 60 }],
  },
  {
    id: 'italy', zh: '意大利', en: 'Biella · Como · Firenze', ticket: 400, lv: 4, sky: ['#f2dcc0', '#f7efe4'], accent: '#9a6a3f',
    desc: '比耶拉羊毛、科莫真丝、托斯卡纳皮革。',
    greet: 'Signor Bruno：摸摸这块美利奴，19 微米，西装做出来像第二层皮肤。',
    dyes: [{ id: 'ocra', zh: '托斯卡纳赭', hex: '#c27c45', price: 60 }, { id: 'oliva', zh: '橄榄', hex: '#6f6e3b', price: 50 }, { id: 'venezia', zh: '威尼斯红', hex: '#9e2b2b', price: 60 }],
  },
];
export const cityById = id => CITIES.find(c => c.id === id);
export const cityFabrics = id => FABRICS.filter(f => f.city === id);
export const CITY_DYES = CITIES.flatMap(c => c.dyes.map(d => ({ ...d, city: c.id })));

export const visited = id => profile.sandbox || (profile.travel?.passes || []).includes(id);
export const canTravel = c => profile.sandbox || level().n >= c.lv;
export function buyTicket(c) {
  if (visited(c.id)) return true;
  if (profile.coins < c.ticket || !canTravel(c)) return false;
  profile.coins -= c.ticket;
  profile.travel.passes.push(c.id);
  saveProfile();
  return true;
}
/** 每次到访盖一个邮戳（同一天同一城市只盖一次） */
export function stamp(c) {
  const day = new Date().toDateString();
  const s = profile.travel.stamps;
  if (s.some(x => x.city === c.id && x.day === day)) return false;
  s.push({ city: c.id, day, t: Date.now() });
  if (s.length > 60) s.shift();
  saveProfile();
  return true;
}

/** 明信片风城市插画（SVG），供旅行界面使用 */
export function citySVG(c, w = 320, h = 180) {
  const [s1, s2] = c.sky;
  const sky = `<defs><linearGradient id="sk_${c.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s1}"/><stop offset="1" stop-color="${s2}"/></linearGradient></defs><rect width="320" height="180" fill="url(#sk_${c.id})"/>`;
  let art = '';
  if (c.id === 'suzhou') art = `<circle cx="250" cy="46" r="18" fill="#fff6dc" opacity=".9"/>
    <path d="M0 132 Q160 120 320 132 V180 H0Z" fill="#9fc3c6"/><path d="M0 140 q20 -4 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0" stroke="#fff" stroke-opacity=".6" fill="none"/>
    <path d="M110 132 Q160 84 210 132" fill="none" stroke="#6d6a66" stroke-width="7"/><path d="M110 132 Q160 160 210 132" fill="none" stroke="#6d6a66" stroke-opacity=".3" stroke-width="5"/>
    <g fill="#f4f1ea" stroke="#3a3433" stroke-width="1.5"><rect x="14" y="78" width="70" height="54"/><rect x="232" y="84" width="76" height="48"/></g>
    <g fill="#3a3433"><path d="M6 80 L92 80 L80 64 L18 64Z"/><path d="M224 86 L316 86 L302 70 L238 70Z"/><rect x="30" y="96" width="12" height="16"/><rect x="56" y="96" width="12" height="16"/><rect x="252" y="100" width="12" height="16"/><rect x="278" y="100" width="12" height="16"/></g>
    <path d="M140 40 q8 -10 16 0 q-8 6 -16 0z M150 30 v-14" stroke="#3a3433" fill="#c0485a"/><g stroke="#7d9a6a" stroke-width="2" fill="none"><path d="M98 132 q-10 -40 -30 -60"/><path d="M98 132 q4 -30 18 -48"/></g>`;
  if (c.id === 'paris') art = `<circle cx="70" cy="44" r="16" fill="#fff6dc" opacity=".9"/>
    <path d="M200 166 L224 40 L232 18 L240 40 L264 166 Z M214 120 h36 M220 84 h24" fill="none" stroke="#5d5560" stroke-width="3"/><path d="M206 166 q26 -40 52 0" fill="none" stroke="#5d5560" stroke-width="3"/>
    <g fill="#efe4d6" stroke="#6b5f60" stroke-width="1.3"><rect x="10" y="88" width="76" height="78"/><rect x="92" y="98" width="80" height="68"/><rect x="276" y="92" width="44" height="74"/></g>
    <g fill="#7d8aa6"><path d="M6 90 L90 90 L80 72 L16 72Z"/><path d="M88 100 L176 100 L166 82 L98 82Z"/></g>
    <g fill="#5d5560">${[22, 44, 66, 104, 128, 152].map(x => `<rect x="${x}" y="${x < 90 ? 104 : 112}" width="10" height="16"/><rect x="${x - 2}" y="${x < 90 ? 121 : 129}" width="14" height="3"/>`).join('')}</g>
    <path d="M0 166 H320 V180 H0Z" fill="#cdbfae"/><g fill="#c4587a">${[30, 120, 150].map(x => `<circle cx="${x}" cy="160" r="4"/>`).join('')}</g>`;
  if (c.id === 'kyoto') art = `<circle cx="70" cy="50" r="22" fill="#e9a6b6" opacity=".55"/>
    <g fill="#3a2a33"><path d="M210 60 h70 l-10 -10 h-50z"/><path d="M204 92 h82 l-12 -12 h-58z"/><path d="M198 126 h94 l-14 -14 h-66z"/><rect x="243" y="18" width="4" height="32"/></g>
    <g fill="#c8462f"><rect x="222" y="60" width="46" height="20"/><rect x="216" y="92" width="58" height="20"/><rect x="210" y="126" width="70" height="30"/></g>
    <g stroke="#c8462f" stroke-width="6"><path d="M40 166 V96 M110 166 V96"/></g><path d="M26 96 H124 M32 110 H118" stroke="#2c2226" stroke-width="7"/>
    <path d="M0 160 H320 V180 H0Z" fill="#d9cbb8"/><g fill="#f1bfcc">${Array.from({ length: 14 }, (_, i) => `<circle cx="${(i * 47) % 320}" cy="${20 + (i * 31) % 120}" r="3"/>`).join('')}</g>`;
  if (c.id === 'italy') art = `<circle cx="260" cy="40" r="18" fill="#fff1c4"/>
    <path d="M0 120 Q60 80 120 110 T240 100 T320 96 V180 H0Z" fill="#b9c48d"/><path d="M0 140 Q80 112 160 136 T320 128 V180 H0Z" fill="#9fb06f"/>
    <g fill="#e3b98a" stroke="#8c5a3a" stroke-width="1.3"><rect x="40" y="70" width="60" height="70"/><rect x="100" y="90" width="40" height="50"/></g>
    <path d="M70 70 a30 30 0 0 1 60 0" fill="none"/><path d="M36 72 L104 72 L70 52Z" fill="#b5532f"/><path d="M60 24 h20 v46 h-20z" fill="#e3b98a" stroke="#8c5a3a"/><path d="M56 26 L84 26 L70 12Z" fill="#b5532f"/>
    <g fill="#355e3b">${[190, 214, 238, 284].map(x => `<path d="M${x} 150 q-6 -30 0 -60 q6 30 0 60z"/>`).join('')}</g>
    <g fill="#6d4a32"><rect x="56" y="100" width="10" height="16"/><rect x="76" y="100" width="10" height="16"/><rect x="112" y="108" width="10" height="16"/></g>`;
  return `<svg viewBox="0 0 320 180" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${c.zh}">${sky}${art}
    <text x="16" y="34" font-family="Playfair Display, ZCOOL XiaoWei, serif" font-size="20" font-style="italic" fill="${c.accent}">${c.en.split(' ')[0]}</text></svg>`;
}

/** 邮戳 */
export function stampSVG(c, size = 64) {
  return `<svg viewBox="0 0 80 80" width="${size}" height="${size}" aria-hidden="true"><g transform="rotate(-12 40 40)"><circle cx="40" cy="40" r="34" fill="none" stroke="${c.accent}" stroke-width="3" stroke-dasharray="2 3"/><circle cx="40" cy="40" r="27" fill="none" stroke="${c.accent}" stroke-width="1.5"/>
    <text x="40" y="38" text-anchor="middle" font-size="15" font-family="ZCOOL XiaoWei, serif" fill="${c.accent}">${c.zh}</text><text x="40" y="52" text-anchor="middle" font-size="7" letter-spacing="1" fill="${c.accent}">${c.en.split(' ')[0].toUpperCase()}</text></g></svg>`;
}
