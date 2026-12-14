import { isDress, isSkirt, isSkirtish, isPants, isOuter, isShirt } from './kinds.js';
// 时装周：限时主题赛 → 三位评委打分 → 与其他设计师排名 → 走秀
import { has } from './context.js';
import { hueIn } from './progress.js';

const C = (zh, t) => ({ zh, t });
export const THEMES = [
  { id: 'galaxy', zh: '午夜星河', desc: '深色、会闪光，像夜空一样的礼服。', palette: ['#141a3a', '#3b2a6b', '#c9b8ff'], checks: [
    C('深色（明度低）', c => c.lum < 0.35), C('闪光面料：亮片/缎面/丝绒/欧根纱', c => ['sequin', 'satin', 'velvet', 'organza'].includes(c.fabric.id)), C('水钻或珠宝胸针', c => has(c, 'crystal', 'brooch')), C('裙摆展开 ≥ 15 cm', c => (c.params.flare || 0) >= 15)] },
  { id: 'garden', zh: '法式花园', desc: '粉嫩、轻盈、到处是花。', palette: ['#f6d7e1', '#c9e3c4', '#f3cf6a'], checks: [
    C('浅色系（明度高）', c => c.lum > 0.7), C('碎花印花或立体花/刺绣', c => c.fabric.print === 'floral' || has(c, 'flower', 'embroidery')), C('轻薄面料：雪纺/欧根纱/双绉/蕾丝', c => ['chiffon', 'organza', 'crepe', 'lace'].includes(c.fabric.id)), C('裙装', isSkirtish)] },
  { id: 'minimal', zh: '未来极简', desc: '干净的线条，克制到只剩廓形。', palette: ['#f4f4f2', '#1d1d1f', '#9aa3ad'], checks: [
    C('素色', c => c.fabric.print === 'solid'), C('黑或白（饱和度低）', c => c.sat < 0.15 && (c.lum < 0.25 || c.lum > 0.85)), C('配件 ≤ 1', c => c.trimCount + c.edge.length <= 1), C('有身骨的面料：皮革/塔夫绸/羊毛呢/府绸', c => ['leather', 'taffeta', 'wool', 'poplin'].includes(c.fabric.id))] },
  { id: 'preppy', zh: '复古学院', desc: '格纹、纽扣、毛呢——图书馆里的秋天。', palette: ['#6b2737', '#2c4670', '#d9c7b0'], checks: [
    C('格纹/千鸟格/苏格兰格', c => ['gingham', 'tartan', 'houndstooth'].includes(c.fabric.print)), C('羊毛呢/粗花呢/灯芯绒', c => ['wool', 'tweed', 'corduroy'].includes(c.fabric.id)), C('至少 2 粒纽扣', c => c.trims.filter(t => t.type === 'button').length >= 2), C('外套、西装或半裙', c => isOuter(c) || isSkirt(c))] },
  { id: 'ocean', zh: '海洋之歌', desc: '蓝绿色的流动感，像浪花。', palette: ['#2f8fa5', '#9fd7d9', '#f3efe6'], checks: [
    C('蓝绿色系', c => hueIn(c.hue, 165, 235) && c.sat > 0.2), C('流动面料：缎面/雪纺/双绉/欧根纱', c => ['satin', 'chiffon', 'crepe', 'organza'].includes(c.fabric.id)), C('珍珠', c => has(c, 'pearl', 'pearls')), C('下摆展开 ≥ 12 cm', c => (c.params.flare || 0) >= 12)] },
  { id: 'punk', zh: '街头朋克', desc: '牛仔、皮革、铆钉，越叛逆越好。', palette: ['#1d1d1f', '#c4334f', '#c0c3c8'], checks: [
    C('牛仔或皮革', c => ['denim', 'leather'].includes(c.fabric.id)), C('铆钉或拉链', c => has(c, 'stud', 'zipper')), C('深色', c => c.lum < 0.4), C('至少 3 个配件', c => c.trimCount >= 3)] },
  { id: 'orient', zh: '东方雅韵', desc: '红与金、织锦与流苏，含蓄的华丽。', palette: ['#9b1d2a', '#c9a15e', '#f3e6d0'], checks: [
    C('红色系', c => hueIn(c.hue, 340, 20) && c.sat > 0.3), C('提花织锦/缎面/双绉', c => ['jacquard', 'satin', 'crepe'].includes(c.fabric.id)), C('流苏、刺绣或胸针', c => has(c, 'tassel', 'embroidery', 'brooch', 'fringe')), C('修过领口或衣片（有弧线/省）', c => c.arcs > 0 || c.darts > 4)] },
  { id: 'bridal', zh: '高定婚纱', desc: '纯白、蕾丝、层层纱。', palette: ['#fbf7f0', '#efe3d6', '#d9c3b8'], checks: [
    C('白色/象牙色', c => c.lum > 0.85 && c.sat < 0.35), C('蕾丝/缎面/网纱/欧根纱', c => ['lace', 'satin', 'tulle', 'organza'].includes(c.fabric.id)), C('连衣裙', isDress), C('珍珠或蕾丝花边', c => has(c, 'pearl', 'pearls', 'lace'))] },
];

export const JUDGES = [
  { id: 'vera', zh: 'Vera · 主编', look: 'fit', color: '#3a2631', bio: '看做工与合体' },
  { id: 'kai', zh: 'Kai · 先锋设计师', look: 'idea', color: '#7d63b8', bio: '看创意与改动' },
  { id: 'mia', zh: 'Mia · 时尚博主', look: 'theme', color: '#c4587a', bio: '看主题与色彩' },
];
const RIVALS = ['Atelier Nova', '陈墨工作室', 'Maison Lune', '白鹭', 'Studio Ferro'];

export function judge(theme, ctx) {
  const res = theme.checks.map(c => { let ok = false; try { ok = !!c.t(ctx); } catch (e) { ok = false; } return { zh: c.zh, ok }; });
  const themeScore = res.filter(r => r.ok).length / res.length;
  const craft = (ctx.seamWorst < 1.5 ? 0.5 : 0.2) + (ctx.flags.settled ? 0.3 : 0) + (ctx.darts > 0 ? 0.2 : 0.1);
  const idea = Math.min(1, (ctx.arcs * 0.25 + ctx.customSeams * 0.25 + new Set([...ctx.trimTypes, ...ctx.edge]).size * 0.12 + (ctx.fabric.print !== 'solid' ? 0.15 : 0) + ((ctx.editCount || 0) > 0 ? 0.2 : 0)));
  const j = v => Math.max(3, Math.min(10, Math.round((3 + v * 7) * 10) / 10));
  const scores = [
    { ...JUDGES[0], s: j(craft * 0.7 + themeScore * 0.3), say: craft > 0.8 ? '缝线干净，垂坠利落，这才是专业。' : '版型还能再推敲，缝边要对齐。' },
    { ...JUDGES[1], s: j(idea * 0.7 + themeScore * 0.3), say: idea > 0.6 ? '我喜欢你对纸样的改动，有自己的语言！' : '安全，但我想看到更大胆的改动。' },
    { ...JUDGES[2], s: j(themeScore * 0.85 + idea * 0.15), say: themeScore > 0.74 ? '完全踩中主题，照片一发就会火！' : '主题感还不够明显哦。' },
  ];
  const total = Math.round(scores.reduce((a, b) => a + b.s, 0) / 3 * 10) / 10;
  const seed = [...theme.id].reduce((a, c) => a + c.charCodeAt(0), 0) + Math.floor(Date.now() / 3.6e6);
  let r = seed; const rnd = () => ((r = (r * 1103515245 + 12345) >>> 0) / 4294967296);
  const board = RIVALS.map(n => ({ name: n, s: Math.round((6.2 + rnd() * 2.6) * 10) / 10 })).concat([{ name: '你', s: total, me: true }]).sort((a, b) => b.s - a.s);
  const rank = board.findIndex(b => b.me) + 1;
  const prize = [0, 450, 280, 160][rank] || 60;
  return { res, scores, total, board, rank, prize, xp: 30 + Math.max(0, 4 - rank) * 20 };
}

export function judgeSVG(j, size = 54) {
  const hair = { vera: '#1d1d1f', kai: '#c4c0bb', mia: '#d9b36c' }[j.id];
  const skin = { vera: '#f3cfb3', kai: '#b97c56', mia: '#eec1a2' }[j.id];
  return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="${j.zh}"><circle cx="50" cy="50" r="50" fill="${j.color}"/>
    ${j.id === 'vera' ? `<path d="M26 56 Q22 20 50 20 Q78 20 74 56 L74 64 L26 64 Z" fill="${hair}"/>` : j.id === 'kai' ? `<path d="M30 38 Q34 18 52 20 Q72 22 70 40 Q60 30 30 38 Z" fill="${hair}"/>` : `<path d="M22 60 Q18 20 50 18 Q82 20 78 60 Q84 80 72 88 L28 88 Q16 80 22 60 Z" fill="${hair}"/>`}
    <path d="M22 100 Q24 76 50 74 Q76 76 78 100 Z" fill="#fff" opacity=".9"/><ellipse cx="50" cy="48" rx="17" ry="20" fill="${skin}"/>
    ${j.id === 'vera' ? '<g fill="none" stroke="#1d1d1f" stroke-width="2"><rect x="36" y="42" width="11" height="8" rx="2"/><rect x="53" y="42" width="11" height="8" rx="2"/><path d="M47 46 h6"/></g>' : '<circle cx="43" cy="47" r="2" fill="#3a2631"/><circle cx="57" cy="47" r="2" fill="#3a2631"/>'}
    <path d="M44 58 Q50 61 56 58" fill="none" stroke="#a24f6c" stroke-width="2" stroke-linecap="round"/></svg>`;
}
