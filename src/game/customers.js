import { isDress, isSkirt, isSkirtish, isPants, isOuter, isShirt } from './kinds.js';
// 工作室订单：顾客（插画头像）+ 需求 + 号型 + 预算；交付评分
import { has, designCtx } from './context.js';
import { hueIn } from './progress.js';
import { SIZES } from '../body/sizes.js';

// ---------- 头像插画（扁平风，随机组合） ----------
const SKIN = ['#f6d7c3', '#eec1a2', '#d9a27e', '#b97c56', '#8d5a3b', '#f3cfb3'];
const HAIR = ['#2b1d18', '#5b3a29', '#a8693f', '#d9b36c', '#c4c0bb', '#6d2a43', '#1f2b44'];
const TOP = ['#c4587a', '#7d63b8', '#3f8f83', '#c98a3a', '#4b79b5', '#e3b6c6', '#5a5560', '#d8cbb0'];
const BG = ['#f6d7e1', '#e8dcf6', '#dcefe9', '#f7e6cc', '#dde8f6'];

export function avatarSVG(seed, gender = 'female', size = 88) {
  let s = seed >>> 0; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const pick = a => a[Math.floor(r() * a.length)];
  const skin = pick(SKIN), hair = pick(HAIR), top = pick(TOP), bg = pick(BG);
  const style = Math.floor(r() * 4), glasses = r() < 0.3, earring = gender === 'female' && r() < 0.5;
  const back = gender === 'female' ? [
    `<path d="M24 52 Q22 22 50 20 Q78 22 76 52 L78 82 Q50 90 22 82 Z" fill="${hair}"/>`,
    `<path d="M26 50 Q24 22 50 20 Q76 22 74 50 Q74 60 70 62 L30 62 Q26 60 26 50 Z" fill="${hair}"/>`,
    `<circle cx="50" cy="20" r="11" fill="${hair}"/><path d="M27 50 Q25 24 50 23 Q75 24 73 50 Z" fill="${hair}"/>`,
    `<path d="M22 54 Q20 20 50 19 Q80 20 78 54 Q86 70 76 86 L24 86 Q14 70 22 54 Z" fill="${hair}"/>`,
  ][style] : [
    `<path d="M29 40 Q28 22 50 21 Q72 22 71 40 Q64 30 50 31 Q36 30 29 40 Z" fill="${hair}"/>`,
    `<path d="M28 42 Q26 20 50 19 Q74 20 72 42 L68 34 Q50 26 32 34 Z" fill="${hair}"/>`,
    `<path d="M30 38 Q34 24 50 24 Q66 24 70 38 Q60 32 50 33 Q40 32 30 38 Z" fill="${hair}"/>`,
    `<path d="M28 44 Q24 22 50 20 Q76 22 72 44 Q70 30 58 30 Q46 36 34 32 Q30 36 28 44 Z" fill="${hair}"/>`,
  ][style];
  const front = gender === 'female' && style !== 2 ? `<path d="M30 40 Q36 26 52 27 Q66 28 70 42 Q58 34 44 36 Q36 38 30 40 Z" fill="${hair}"/>` : '';
  return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="顾客头像"><circle cx="50" cy="50" r="50" fill="${bg}"/>${back}
    <path d="M20 100 Q22 74 50 72 Q78 74 80 100 Z" fill="${top}"/><path d="M42 72 L50 82 L58 72" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2"/>
    <rect x="44" y="56" width="12" height="12" rx="5" fill="${skin}"/>
    <ellipse cx="50" cy="46" rx="18" ry="21" fill="${skin}"/>${front}
    <circle cx="43" cy="47" r="1.9" fill="#3a2631"/><circle cx="57" cy="47" r="1.9" fill="#3a2631"/>
    <path d="M45 57 Q50 60.5 55 57" fill="none" stroke="#b5576f" stroke-width="1.8" stroke-linecap="round"/>
    <ellipse cx="39" cy="53" rx="3.2" ry="2" fill="#f08cab" opacity=".35"/><ellipse cx="61" cy="53" rx="3.2" ry="2" fill="#f08cab" opacity=".35"/>
    ${glasses ? '<g fill="none" stroke="#3a2631" stroke-width="1.4"><circle cx="43" cy="47" r="5"/><circle cx="57" cy="47" r="5"/><path d="M48 47 h4"/></g>' : ''}
    ${earring ? '<circle cx="32" cy="55" r="1.8" fill="#e0b67a"/><circle cx="68" cy="55" r="1.8" fill="#e0b67a"/>' : ''}</svg>`;
}

// ---------- 订单模板 ----------
const NAMES_F = ['林晓雨', 'Amelia', '陈奶奶', 'Priya', '苏小满', 'Sofia', '阿依古丽', 'Hana', '周婧', 'Camille', '何悠悠', 'Maya'];
const NAMES_M = ['王先生', 'Marco', 'Kenji', '小周', 'Liam', '赵老师', 'Omar', '陆川', 'Mateo', '韩东'];
const flowing = ['satin', 'crepe', 'chiffon', 'taffeta', 'jersey'];
const T = (zh, t, bonus = false) => ({ zh, t, bonus });

export const ORDER_TYPES = [
  { id: 'bridesmaid', g: ['dress'], who: 'f', pay: 260, occasion: '闺蜜婚礼伴娘', say: '下个月做伴娘，想要一条柔和粉紫色、能跳舞的长裙。', checks: [
    T('连衣裙', isDress), T('垂感面料（缎面/双绉/雪纺/塔夫绸）', c => ['satin', 'crepe', 'chiffon', 'taffeta'].includes(c.fabric.id)),
    T('粉色或紫色系', c => hueIn(c.hue, 270, 25) && c.sat > 0.15), T('裙长 ≥ 60 cm', c => (c.params.length || 0) >= 60), T('加分：珍珠或水钻', c => has(c, 'pearl', 'crystal', 'pearls'), true)] },
  { id: 'interview', g: ['shirt'], who: 'm', pay: 180, occasion: '求职面试', say: '第一次正式面试，要一件干净利落的浅色衬衫。', checks: [
    T('男衬衫', c => c.garmentId === 'shirt'), T('棉府绸或亚麻', c => ['poplin', 'linen'].includes(c.fabric.id)), T('浅色（明度高）', c => c.lum > 0.75), T('素色或细条纹', c => ['solid', 'stripe'].includes(c.fabric.print)), T('加分：袖长合适（≥ 58 cm）', c => (c.params.sleeve || 0) >= 58, true)] },
  { id: 'picnic', g: ['skirt'], who: 'f', pay: 150, occasion: '周末野餐', say: '想要一条轻松的 A 字裙，最好有格子或小碎花。', checks: [
    T('A 字裙', c => c.garmentId === 'skirt'), T('亚麻/棉府绸/双绉', c => ['linen', 'poplin', 'crepe'].includes(c.fabric.id)), T('格纹或碎花', c => ['gingham', 'floral', 'tartan'].includes(c.fabric.print)), T('裙长 50–70 cm', c => (c.params.length || 0) >= 50 && c.params.length <= 70), T('加分：贴袋', c => has(c, 'pocket'), true)] },
  { id: 'autumn', g: ['jacket'], who: 'f', pay: 320, occasion: '秋冬通勤', say: '需要一件有身骨、能盖住臀部的外套。', checks: [
    T('女外套（外套 / 西装 / 风衣 / 大衣均可）', c => isOuter(c) && c.garmentId !== 'suit'), T('羊毛呢/粗花呢/灯芯绒', c => ['wool', 'tweed', 'corduroy'].includes(c.fabric.id)), T('衣长（腰下）≥ 18 cm', c => (c.params.length || 0) >= 18), T('至少 1 粒纽扣', c => has(c, 'button')), T('加分：胸针', c => has(c, 'brooch'), true)] },
  { id: 'dance', g: ['hoodie'], who: 'm', pay: 220, occasion: '街舞比赛', say: '要一件宽松、颜色抢眼的卫衣，口袋别忘了。', checks: [
    T('连帽卫衣', c => c.garmentId === 'hoodie'), T('卫衣绒布/针织/牛仔', c => ['fleece', 'jersey', 'denim'].includes(c.fabric.id)), T('高饱和度颜色', c => c.sat > 0.45), T('保留袋鼠兜或贴袋', c => has(c, 'kangaroo', 'pocket')), T('加分：铆钉或拉链', c => has(c, 'stud', 'zipper'), true)] },
  { id: 'gala', g: ['dress'], who: 'f', pay: 420, occasion: '慈善晚宴', say: '我要一件会发光的晚礼服，裙摆要大。', checks: [
    T('连衣裙', isDress), T('丝绒/亮片/缎面/提花', c => ['velvet', 'sequin', 'satin', 'jacquard'].includes(c.fabric.id)), T('下摆展开 ≥ 20 cm', c => (c.params.flare || 0) >= 20), T('珠宝类配件', c => has(c, 'crystal', 'brooch', 'pearl', 'pearls')), T('加分：裙长 ≥ 80 cm', c => (c.params.length || 0) >= 80, true)] },
  { id: 'groom', g: ['suit'], who: 'm', pay: 480, occasion: '婚礼新郎', say: '想要一件深色西装，两粒扣，经典一点。', checks: [
    T('男西装', c => c.garmentId === 'suit'), T('羊毛呢或粗花呢', c => ['wool', 'tweed'].includes(c.fabric.id)), T('深色', c => c.lum < 0.35), T('两粒纽扣', c => c.trims.filter(t => t.type === 'button').length >= 2), T('加分：胸针', c => has(c, 'brooch'), true)] },
  { id: 'workwear', g: ['pants', 'trousers'], who: 'any', pay: 200, occasion: '工作室工装', say: '平时在工作室干活穿，要耐磨的裤子。', checks: [
    T('裤子', isPants), T('牛仔/灯芯绒/亚麻', c => ['denim', 'corduroy', 'linen'].includes(c.fabric.id)), T('膝围 ≥ 42 cm（活动方便）', c => (c.params.knee || 0) >= 42), T('加分：铆钉或拉链', c => has(c, 'stud', 'zipper'), true)] },
  { id: 'toile', g: ['bodice'], who: 'f', pay: 160, occasion: '打版老师的试样', say: '帮我用坯布做一件合体原型，我要检查省道。', checks: [
    T('女装上衣原型', c => c.garmentId === 'bodice'), T('坯布', c => c.fabric.id === 'muslin'), T('至少 4 个省', c => c.darts >= 4), T('胸围放松量 6–12 cm', c => (c.params.bustEase || 0) >= 6 && c.params.bustEase <= 12), T('加分：修过领口弧线', c => c.arcs > 0 || (c.params.neckDepth || 0) !== 0, true)] },
  { id: 'stage', g: ['dress', 'skirt'], who: 'f', pay: 360, occasion: '舞台演出', say: '晚上在舞台上演出，灯一打要闪，动起来要飘。', checks: [
    T('连衣裙或半裙', isSkirtish), T('亮片/欧根纱/网纱/塔夫绸', c => ['sequin', 'organza', 'tulle', 'taffeta'].includes(c.fabric.id)), T('至少 3 个配件或沿边装饰', c => c.trimCount + c.edge.length >= 3), T('下摆展开 ≥ 15 cm', c => (c.params.flare || 0) >= 15), T('加分：流苏或水钻', c => has(c, 'tassel', 'fringe', 'crystal'), true)] },
];

export function makeOrder(seed = Date.now()) {
  let s = seed >>> 0; const r = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  const type = ORDER_TYPES[Math.floor(r() * ORDER_TYPES.length)];
  const g = type.g[Math.floor(r() * type.g.length)];
  const gender = type.who === 'f' ? 'female' : type.who === 'm' ? 'male' : (g === 'trousers' ? 'male' : 'female');
  const names = gender === 'female' ? NAMES_F : NAMES_M;
  const size = SIZES[gender][Math.floor(r() * SIZES[gender].length)];
  return { id: 'o' + seed, type: type.id, garment: g, gender, sizeId: size.id, name: names[Math.floor(r() * names.length)], seed: Math.floor(r() * 1e9), pay: type.pay + Math.round(r() * 6) * 10 };
}
export const orderType = o => ORDER_TYPES.find(t => t.id === o.type);

/** 交付评分：必需条件 + 工艺 + 加分项 → 星级、报酬、评价 */
export function gradeOrder(o, ctx) {
  const tp = orderType(o);
  const res = tp.checks.map(c => { let ok = false; try { ok = !!c.t(ctx); } catch (e) { ok = false; } return { zh: c.zh, ok, bonus: c.bonus }; });
  const req = res.filter(x => !x.bonus), need = req.filter(x => x.ok).length;
  const craft = [
    { zh: '缝边长度匹配（误差 < 1.5 cm）', ok: ctx.seamWorst < 1.5 },
    { zh: '成衣已缝合并自然垂坠', ok: !!ctx.flags.settled },
    { zh: '号型与顾客一致', ok: ctx.sizeId === o.sizeId && ctx.gender === o.gender },
  ];
  const bonus = res.filter(x => x.bonus && x.ok).length;
  let stars = need === req.length ? 2 : need >= req.length - 1 ? 1 : 0;
  if (stars === 2 && craft.every(c => c.ok) && bonus) stars = 3;
  if (stars && craft.filter(c => !c.ok).length >= 2) stars--;
  const pay = stars ? Math.round(o.pay * (0.55 + stars * 0.2) + bonus * 30) : 20;
  const quotes = [
    ['唔……和我说的不太一样，下次再来吧。', '有点可惜，不过谢谢你的辛苦。'],
    ['还可以，有几处不是我想要的。', '能穿，但差了点意思。'],
    ['很好看！就是我想要的样子。', '做工很扎实，谢谢！'],
    ['太完美了！我要推荐给所有朋友！', '比我想象的还好，细节好用心！'],
  ][stars];
  return { res, craft, stars, pay, xp: 20 + stars * 25, rep: stars, quote: quotes[o.seed % 2] };
}
export { designCtx };
