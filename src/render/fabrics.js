// 面料库：45 种基础面料 + 12 种城市特产（渲染 + 物理 + 价格/解锁）、印花、材质构建
import * as THREE from 'three';
import { fabricTextures } from './textures.js';

// tile：一个纹理周期对应的厘米数；phys.bend 弯曲刚度，compress 抗压（越低越易起皱）
export const FABRICS = [
  { id: 'satin', group: 'silk', zh: '缎面', en: 'Satin', weave: 'satin', tile: 1.2, color: '#d9a3b1', rough: 0.24, sheen: 0.45, sheenRough: 0.3, aniso: 0.75, clearcoat: 0.15, gsm: 90, thick: 0.2, phys: { bend: 0.012, compress: 0.12, damping: 0.015, friction: 0.25, gravity: 1 }, note: '高光泽、液态般的垂坠', price: 0 },
  { id: 'crepe', group: 'silk', zh: '双绉', en: 'Crepe de Chine', weave: 'crepe', tile: 2, color: '#c9a99a', rough: 0.68, sheen: 0.55, sheenRough: 0.55, gsm: 75, thick: 0.18, phys: { bend: 0.018, compress: 0.15, damping: 0.02, friction: 0.45, gravity: 1 }, note: '柔光细绉、流动感', price: 0 },
  { id: 'muslin', group: 'cotton', zh: '坯布', en: 'Muslin / Toile', weave: 'plain', tile: 1.0, color: '#efe4d0', rough: 0.9, gsm: 130, thick: 0.3, phys: { bend: 0.05, compress: 0.3, damping: 0.03, friction: 0.6, gravity: 1 }, note: '立裁试样用白坯布', price: 0 },
  { id: 'poplin', group: 'cotton', zh: '棉府绸', en: 'Cotton Poplin', weave: 'plain', tile: 0.8, color: '#f4f2ec', rough: 0.78, sheen: 0.15, gsm: 115, thick: 0.22, phys: { bend: 0.04, compress: 0.28, damping: 0.03, friction: 0.55, gravity: 1 }, note: '挺括细密、衬衫常用', price: 0 },
  { id: 'linen', group: 'cotton', zh: '亚麻', en: 'Linen', weave: 'linen', tile: 2.6, color: '#d8cbb0', rough: 0.92, sheen: 0.1, gsm: 170, thick: 0.35, phys: { bend: 0.06, compress: 0.35, damping: 0.03, friction: 0.65, gravity: 1 }, note: '竹节纱、自然褶皱', price: 0 },
  { id: 'denim', group: 'cotton', zh: '牛仔', en: 'Denim', weave: 'twill', tile: 1.6, color: '#2c4670', color2: '#c9cdd3', rough: 0.9, gsm: 380, thick: 0.8, phys: { bend: 0.16, compress: 0.5, damping: 0.04, friction: 0.7, gravity: 1.1 }, note: '靛蓝经纱 × 白纬斜纹', price: 0 },
  { id: 'jersey', group: 'knit', zh: '针织汗布', en: 'Cotton Jersey', weave: 'knit', tile: 1.2, color: '#d7dbe3', rough: 0.9, sheen: 0.3, gsm: 160, thick: 0.5, phys: { bend: 0.02, compress: 0.15, damping: 0.03, friction: 0.6, gravity: 1, stretch: 0.8 }, note: '有弹性、贴身柔软', price: 0 },
  { id: 'chiffon', group: 'silk', zh: '雪纺', en: 'Chiffon', weave: 'plain', tile: 0.7, color: '#f1d6dc', rough: 0.6, sheen: 0.6, sheenRough: 0.5, opacity: 0.72, gsm: 45, thick: 0.1, phys: { bend: 0.006, compress: 0.1, damping: 0.03, friction: 0.35, gravity: 0.75 }, note: '轻薄半透、飘逸', price: 120 },
  { id: 'organza', group: 'silk', zh: '欧根纱', en: 'Organza', weave: 'plain', tile: 0.6, color: '#e7dcf3', rough: 0.3, sheen: 1, sheenRough: 0.3, opacity: 0.5, iridescence: 0.8, gsm: 40, thick: 0.12, phys: { bend: 0.09, compress: 0.4, damping: 0.03, friction: 0.35, gravity: 0.7 }, note: '硬挺透明、梦幻虹彩', price: 160 },
  { id: 'tulle', group: 'special', zh: '网纱', en: 'Tulle', weave: 'plain', tile: 0.5, color: '#f3d0dd', rough: 0.6, opacity: 0.38, sheen: 0.6, gsm: 25, thick: 0.2, phys: { bend: 0.05, compress: 0.3, damping: 0.04, friction: 0.4, gravity: 0.6 }, note: '六角网眼、蓬松', price: 140 },
  { id: 'taffeta', group: 'silk', zh: '塔夫绸', en: 'Silk Taffeta', weave: 'plain', tile: 0.6, color: '#7c3b5c', rough: 0.32, sheen: 0.9, sheenRough: 0.3, iridescence: 0.45, gsm: 85, thick: 0.2, phys: { bend: 0.08, compress: 0.4, damping: 0.03, friction: 0.35, gravity: 0.95 }, note: '沙沙作响、闪色光泽', price: 200 },
  { id: 'wool', group: 'wool', zh: '羊毛呢', en: 'Wool Suiting', weave: 'twill', tile: 1.2, color: '#5a5560', color2: '#4d4852', rough: 0.85, sheen: 0.35, sheenRough: 0.7, gsm: 260, thick: 0.6, phys: { bend: 0.1, compress: 0.45, damping: 0.035, friction: 0.65, gravity: 1.05 }, note: '有身骨、西装外套', price: 150 },
  { id: 'tweed', group: 'wool', zh: '粗花呢', en: 'Bouclé Tweed', weave: 'tweed', tile: 3, color: '#d9c7b0', palette: ['#2b2b2b', '#c94f6d', '#f2efe8', '#5f86b5'], rough: 0.95, sheen: 0.2, gsm: 400, thick: 1.4, phys: { bend: 0.14, compress: 0.5, damping: 0.04, friction: 0.75, gravity: 1.1 }, note: '多色花纱、小香风', price: 260 },
  { id: 'corduroy', group: 'cotton', zh: '灯芯绒', en: 'Corduroy', weave: 'corduroy', tile: 1.5, color: '#a86b3c', rough: 0.92, sheen: 0.6, sheenRough: 0.8, gsm: 300, thick: 1.1, phys: { bend: 0.13, compress: 0.45, damping: 0.04, friction: 0.7, gravity: 1.1 }, note: '直条绒、复古温暖', price: 180 },
  { id: 'velvet', group: 'special', zh: '丝绒', en: 'Velvet', weave: 'velvet', tile: 3, color: '#6d2a43', rough: 0.95, sheen: 1, sheenRough: 0.7, gsm: 220, thick: 1.0, phys: { bend: 0.03, compress: 0.2, damping: 0.03, friction: 0.7, gravity: 1.1 }, note: '浓郁绒光', price: 220 },
  { id: 'fleece', group: 'knit', zh: '卫衣绒布', en: 'French Terry', weave: 'fleece', tile: 2, color: '#b9c2cc', rough: 0.98, sheen: 0.4, sheenRough: 0.9, gsm: 300, thick: 1.5, phys: { bend: 0.07, compress: 0.4, damping: 0.04, friction: 0.7, gravity: 1.05, stretch: 0.85 }, note: '针织毛圈、柔软', price: 90 },
  { id: 'lace', group: 'special', zh: '蕾丝', en: 'Chantilly Lace', weave: 'lace', tile: 12, color: '#f6efe6', rough: 0.8, sheen: 0.3, alphaTest: true, gsm: 110, thick: 0.4, phys: { bend: 0.02, compress: 0.2, damping: 0.03, friction: 0.5, gravity: 0.8 }, note: '镂空花朵、网底', price: 300 },
  { id: 'jacquard', group: 'special', zh: '提花织锦', en: 'Brocade Jacquard', weave: 'jacquard', tile: 11, color: '#6b2737', color2: '#c9a15e', rough: 0.55, sheen: 0.6, metal: 0.15, gsm: 280, thick: 0.6, phys: { bend: 0.15, compress: 0.5, damping: 0.04, friction: 0.6, gravity: 1.1 }, note: '大马士革卷草、金线', price: 320 },
  { id: 'sequin', group: 'special', zh: '亮片', en: 'Sequin', weave: 'sequin', tile: 1.8, color: '#d9b8e8', rough: 0.25, metal: 0.85, clearcoat: 0.6, gsm: 350, thick: 1.0, phys: { bend: 0.06, compress: 0.3, damping: 0.04, friction: 0.4, gravity: 1.2 }, note: '满钉亮片、舞台光', price: 350 },
  { id: 'leather', group: 'special', zh: '皮革', en: 'Lambskin Leather', weave: 'leather', tile: 5, color: '#3d2a24', rough: 0.45, clearcoat: 0.35, gsm: 600, thick: 0.9, phys: { bend: 0.3, compress: 0.65, damping: 0.05, friction: 0.6, gravity: 1.15 }, note: '粒面纹理、硬挺', price: 380 },
  // ---- v6 新增：丝缎 · 绉纱 ----
  { id: 'acetate', group: 'silk', family: 'satin', zh: '醋酸缎', en: 'Acetate Satin', weave: 'satin', tile: 1.1, color: '#e7c9a8', rough: 0.22, sheen: 0.55, sheenRough: 0.3, aniso: 0.7, clearcoat: 0.25, gsm: 120, thick: 0.25, phys: { bend: 0.02, compress: 0.16, damping: 0.02, friction: 0.28, gravity: 1 }, note: '珍珠般柔光、比真丝挺一点，礼服内衬与吊带裙常用', price: 140 },
  { id: 'stretchSatin', group: 'silk', family: 'satin', zh: '弹力缎', en: 'Stretch Satin', weave: 'satin', tile: 1.1, color: '#5d2140', rough: 0.26, sheen: 0.5, sheenRough: 0.35, aniso: 0.65, clearcoat: 0.18, gsm: 160, thick: 0.3, phys: { bend: 0.03, compress: 0.2, damping: 0.02, friction: 0.3, gravity: 1.05, stretch: 0.86 }, note: '含氨纶、贴合身形，合体礼服与铅笔裙', price: 160 },
  { id: 'polySatin', group: 'silk', family: 'satin', zh: '色丁', en: 'Charmeuse Polyester Satin', weave: 'satin', tile: 1, color: '#c7d6ef', rough: 0.2, sheen: 0.45, sheenRough: 0.28, aniso: 0.8, clearcoat: 0.3, gsm: 100, thick: 0.2, phys: { bend: 0.014, compress: 0.13, damping: 0.016, friction: 0.24, gravity: 1 }, note: '亮面涤纶缎，镜面光泽、价格亲民', price: 60 },
  { id: 'crepeSatin', group: 'silk', family: 'satin', zh: '缎背绉', en: 'Crepe-back Satin', weave: 'crepeSatin', tile: 1.3, color: '#d8b9c3', rough: 0.3, sheen: 0.6, sheenRough: 0.4, aniso: 0.45, clearcoat: 0.1, gsm: 140, thick: 0.25, phys: { bend: 0.016, compress: 0.14, damping: 0.018, friction: 0.35, gravity: 1.02 }, note: '一面缎光一面细绉，两面都能用；垂坠极好', price: 220 },
  { id: 'heavyCrepe', group: 'silk', family: 'crepe', zh: '重绉', en: 'Heavy Silk Crepe', weave: 'crepe', tile: 1.6, color: '#2e2a33', rough: 0.7, sheen: 0.5, sheenRough: 0.6, gsm: 180, thick: 0.3, phys: { bend: 0.03, compress: 0.2, damping: 0.025, friction: 0.5, gravity: 1.12 }, note: '比双绉更厚更沉，垂感好、不透', price: 200 },
  { id: 'georgette', group: 'silk', family: 'crepe', zh: '乔其纱', en: 'Silk Georgette', weave: 'crepe', tile: 0.9, color: '#efd3cf', rough: 0.72, sheen: 0.45, sheenRough: 0.6, opacity: 0.66, gsm: 55, thick: 0.15, phys: { bend: 0.008, compress: 0.1, damping: 0.03, friction: 0.45, gravity: 0.8 }, note: '强捻起绉的透明纱，比雪纺更有颗粒感', price: 160 },
  { id: 'dupioni', group: 'silk', family: 'taffeta', zh: '双宫绸', en: 'Silk Dupioni', weave: 'linen', tile: 1.8, color: '#c99a3e', rough: 0.4, sheen: 0.85, sheenRough: 0.35, iridescence: 0.35, gsm: 110, thick: 0.3, phys: { bend: 0.1, compress: 0.42, damping: 0.03, friction: 0.4, gravity: 1 }, note: '双茧丝的竹节肌理与闪色，挺括有型', price: 240 },
  // ---- v6 新增：西装 · 外套呢料 ----
  { id: 'gabardine', group: 'wool', family: 'wool', zh: '华达呢', en: 'Wool Gabardine', weave: 'twill', tile: 0.6, color: '#b49a74', color2: '#a58c68', rough: 0.72, sheen: 0.3, sheenRough: 0.6, gsm: 250, thick: 0.5, phys: { bend: 0.09, compress: 0.42, damping: 0.035, friction: 0.6, gravity: 1.05 }, note: '密实陡斜纹，风衣与西裤的经典面料', price: 170 },
  { id: 'flannel', group: 'wool', family: 'wool', zh: '法兰绒', en: 'Wool Flannel', weave: 'flannel', tile: 1.4, color: '#7d7f86', rough: 0.97, sheen: 0.45, sheenRough: 0.85, gsm: 300, thick: 0.9, phys: { bend: 0.1, compress: 0.45, damping: 0.04, friction: 0.72, gravity: 1.05 }, note: '拉毛起绒、手感软糯，秋冬西装', price: 170 },
  { id: 'herringbone', group: 'wool', family: 'wool', zh: '人字呢', en: 'Herringbone Tweed', weave: 'herringbone', tile: 1.6, color: '#4b4540', color2: '#a79b8a', rough: 0.9, sheen: 0.25, sheenRough: 0.8, gsm: 380, thick: 1.2, phys: { bend: 0.12, compress: 0.48, damping: 0.04, friction: 0.72, gravity: 1.08 }, note: '人字形斜纹，英伦外套', price: 210 },
  { id: 'plaidWool', group: 'wool', family: 'wool', zh: '格子呢', en: 'Tartan Wool', weave: 'plaid', tile: 9, color: '#24304f', palette: ['#9c2a35', '#2f5b3e', '#e7d7a8'], rough: 0.9, sheen: 0.25, sheenRough: 0.8, gsm: 330, thick: 1.0, phys: { bend: 0.11, compress: 0.46, damping: 0.04, friction: 0.7, gravity: 1.06 }, note: '色织大格，学院风半裙与大衣', price: 200 },
  { id: 'cashmere', group: 'wool', family: 'wool', zh: '羊绒大衣呢', en: 'Double-face Cashmere', weave: 'flannel', tile: 1.8, color: '#c6a27c', rough: 0.95, sheen: 0.7, sheenRough: 0.7, gsm: 550, thick: 2.4, phys: { bend: 0.13, compress: 0.5, damping: 0.045, friction: 0.7, gravity: 1.12 }, note: '双面羊绒，可做无里布的双面大衣', price: 420 },
  { id: 'mohair', group: 'wool', family: 'wool', zh: '马海毛', en: 'Mohair', weave: 'fleece', tile: 3, color: '#e7b6c4', rough: 0.98, sheen: 0.9, sheenRough: 0.9, gsm: 280, thick: 2.0, phys: { bend: 0.06, compress: 0.35, damping: 0.045, friction: 0.75, gravity: 0.95 }, note: '长毛闪光、蓬松轻盈', price: 260 },
  // ---- v6 新增：棉麻衬衫面料 ----
  { id: 'oxford', group: 'cotton', family: 'poplin', zh: '牛津纺', en: 'Oxford Cloth', weave: 'oxford', tile: 0.9, color: '#9bb6d8', color2: '#f4f4f2', rough: 0.86, sheen: 0.1, gsm: 140, thick: 0.35, phys: { bend: 0.05, compress: 0.32, damping: 0.03, friction: 0.6, gravity: 1 }, note: '色经白纬的方平组织，休闲衬衫', price: 70 },
  { id: 'seersucker', group: 'cotton', family: 'poplin', zh: '泡泡纱', en: 'Seersucker', weave: 'seersucker', tile: 2.4, color: '#f4f2ec', color2: '#8fb0d6', rough: 0.85, sheen: 0.1, gsm: 120, thick: 0.4, phys: { bend: 0.035, compress: 0.26, damping: 0.03, friction: 0.6, gravity: 0.95 }, note: '泡泡条与平条相间，凉爽不贴身', price: 90 },
  { id: 'twillCotton', group: 'cotton', zh: '斜纹棉', en: 'Cotton Twill / Chino', weave: 'twill', tile: 0.9, color: '#c8b08a', color2: '#bba37e', rough: 0.85, sheen: 0.12, gsm: 250, thick: 0.5, phys: { bend: 0.09, compress: 0.4, damping: 0.035, friction: 0.65, gravity: 1.05 }, note: '卡其斜纹，休闲裤与工装', price: 80 },
  { id: 'canvas', group: 'cotton', zh: '帆布', en: 'Cotton Canvas', weave: 'plain', tile: 1.6, color: '#d9ccb2', rough: 0.95, gsm: 400, thick: 0.8, phys: { bend: 0.22, compress: 0.6, damping: 0.05, friction: 0.72, gravity: 1.15 }, note: '厚实粗犷，外套与包袋', price: 90 },
  { id: 'tencel', group: 'cotton', zh: '天丝', en: 'Tencel Lyocell', weave: 'twill', tile: 0.7, color: '#a7b9b0', color2: '#9fb1a8', rough: 0.55, sheen: 0.5, sheenRough: 0.45, gsm: 140, thick: 0.25, phys: { bend: 0.02, compress: 0.15, damping: 0.025, friction: 0.45, gravity: 1.02 }, note: '木浆纤维，柔滑垂顺、微光', price: 130 },
  { id: 'linenCotton', group: 'cotton', family: 'linen', zh: '麻棉混纺', en: 'Linen-Cotton', weave: 'linen', tile: 1.8, color: '#e4dac6', rough: 0.88, sheen: 0.12, gsm: 160, thick: 0.32, phys: { bend: 0.05, compress: 0.3, damping: 0.03, friction: 0.62, gravity: 1 }, note: '有麻的肌理，比纯麻少皱', price: 80 },
  // ---- v6 新增：针织与特殊面料 ----
  { id: 'rib', group: 'knit', family: 'jersey', zh: '罗纹针织', en: 'Rib Knit', weave: 'rib', tile: 1.2, color: '#d9cfc4', rough: 0.9, sheen: 0.2, gsm: 220, thick: 0.8, phys: { bend: 0.025, compress: 0.15, damping: 0.03, friction: 0.62, gravity: 1, stretch: 0.72 }, note: '横向弹力大，贴身上衣、领口袖口', price: 80 },
  { id: 'terry', group: 'knit', family: 'fleece', zh: '毛圈布', en: 'Loop Terry', weave: 'terry', tile: 1.4, color: '#efe7da', rough: 0.98, sheen: 0.3, sheenRough: 0.9, gsm: 300, thick: 1.6, phys: { bend: 0.06, compress: 0.38, damping: 0.04, friction: 0.72, gravity: 1.05, stretch: 0.88 }, note: '反面毛圈、吸湿蓬松', price: 90 },
  { id: 'scuba', group: 'knit', family: 'jersey', zh: '太空棉', en: 'Scuba Knit', weave: 'knit', tile: 0.6, color: '#2b2f3a', rough: 0.62, sheen: 0.25, gsm: 320, thick: 2.2, phys: { bend: 0.12, compress: 0.5, damping: 0.04, friction: 0.55, gravity: 1, stretch: 0.85 }, note: '夹层针织，挺括有弹性、立体廓形', price: 150 },
  { id: 'mesh', group: 'special', zh: '网眼布', en: 'Sport Mesh', weave: 'mesh', tile: 1.2, color: '#f2f2f2', rough: 0.7, alphaTest: true, gsm: 120, thick: 0.6, phys: { bend: 0.03, compress: 0.2, damping: 0.03, friction: 0.5, gravity: 0.9, stretch: 0.85 }, note: '圆孔网眼，运动风叠穿', price: 90 },
  { id: 'lurex', group: 'special', zh: '金银丝', en: 'Lurex Lamé', weave: 'lurex', tile: 0.9, color: '#3a2c48', color2: '#e7c873', rough: 0.4, metal: 0.55, sheen: 0.5, clearcoat: 0.2, gsm: 200, thick: 0.4, phys: { bend: 0.03, compress: 0.2, damping: 0.03, friction: 0.42, gravity: 1.05 }, note: '织入金属丝的闪光面料', price: 260 },
  { id: 'suede', group: 'special', family: 'leather', zh: '麂皮', en: 'Suede', weave: 'suede', tile: 4, color: '#a67a56', rough: 0.98, sheen: 0.55, sheenRough: 0.85, gsm: 450, thick: 1.1, phys: { bend: 0.18, compress: 0.55, damping: 0.05, friction: 0.75, gravity: 1.12 }, note: '绒面皮，哑光柔雾', price: 340 },
  // ---- 旅行城市特产（只能在当地集市买到；family 表示评判时按哪种面料算）----
  { id: 'charmeuse', city: 'suzhou', family: 'satin', zh: '真丝重缎', en: 'Silk Charmeuse', weave: 'satin', tile: 1.0, color: '#ecd6c0', rough: 0.18, sheen: 0.6, sheenRough: 0.25, aniso: 0.85, clearcoat: 0.2, gsm: 120, thick: 0.22, phys: { bend: 0.01, compress: 0.1, damping: 0.015, friction: 0.22, gravity: 1.05 }, note: '苏州桑蚕丝，珠光般柔亮', price: 260 },
  { id: 'songjin', city: 'suzhou', family: 'jacquard', zh: '宋锦', en: 'Song Brocade', weave: 'jacquard', tile: 9, color: '#24466c', color2: '#d9b56a', rough: 0.5, sheen: 0.7, metal: 0.12, gsm: 260, thick: 0.6, phys: { bend: 0.13, compress: 0.45, damping: 0.04, friction: 0.55, gravity: 1.05 }, note: '宋式几何锦纹，青金相间', price: 360 },
  { id: 'xiangyun', city: 'suzhou', family: 'crepe', zh: '香云纱', en: 'Gambiered Silk', weave: 'crepe', tile: 1.6, color: '#3b2a22', rough: 0.42, sheen: 0.5, sheenRough: 0.4, clearcoat: 0.45, gsm: 100, thick: 0.2, phys: { bend: 0.03, compress: 0.2, damping: 0.02, friction: 0.4, gravity: 1 }, note: '薯莨染、河泥晒，乌亮挺爽', price: 300 },
  { id: 'leavers', city: 'paris', family: 'lace', zh: '列维斯黑蕾丝', en: 'Leavers Lace', weave: 'lace', tile: 12, color: '#1c181d', rough: 0.75, sheen: 0.4, alphaTest: true, gsm: 90, thick: 0.4, phys: { bend: 0.02, compress: 0.2, damping: 0.03, friction: 0.5, gravity: 0.8 }, note: '法国老织机织造的黑色蕾丝', price: 380 },
  { id: 'mikado', city: 'paris', family: 'taffeta', zh: '米卡多真丝', en: 'Silk Mikado', weave: 'satin', tile: 1.4, color: '#f3ebdd', rough: 0.3, sheen: 0.75, sheenRough: 0.35, aniso: 0.4, clearcoat: 0.2, gsm: 260, thick: 0.5, phys: { bend: 0.12, compress: 0.45, damping: 0.035, friction: 0.35, gravity: 1.05 }, note: '高定礼服用的厚挺真丝', price: 340 },
  { id: 'coutureTweed', city: 'paris', family: 'tweed', zh: '高定花呢', en: 'Couture Tweed', weave: 'tweed', tile: 3, color: '#f1e3e6', palette: ['#d4b27a', '#e9a1b5', '#fbf7f0', '#2b2b2b'], rough: 0.9, sheen: 0.35, metal: 0.08, gsm: 420, thick: 1.6, phys: { bend: 0.13, compress: 0.5, damping: 0.04, friction: 0.75, gravity: 1.1 }, note: '粉金色花纱、镶金线', price: 360 },
  { id: 'nishijin', city: 'kyoto', family: 'jacquard', zh: '西阵织', en: 'Nishijin Brocade', weave: 'jacquard', tile: 10, color: '#4a2347', color2: '#e3c372', rough: 0.45, sheen: 0.7, metal: 0.18, gsm: 300, thick: 0.7, phys: { bend: 0.15, compress: 0.5, damping: 0.04, friction: 0.55, gravity: 1.1 }, note: '京都金银线织锦', price: 380 },
  { id: 'chirimen', city: 'kyoto', family: 'crepe', zh: '绉缅', en: 'Chirimen Crepe', weave: 'crepe', tile: 1.3, color: '#c65d6d', rough: 0.75, sheen: 0.45, sheenRough: 0.6, gsm: 110, thick: 0.3, phys: { bend: 0.02, compress: 0.16, damping: 0.02, friction: 0.5, gravity: 1 }, note: '强捻纱起粒的丝绉', price: 240 },
  { id: 'omiLinen', city: 'kyoto', family: 'linen', zh: '近江麻', en: 'Omi Linen', weave: 'linen', tile: 2.2, color: '#ece4d2', rough: 0.88, sheen: 0.15, gsm: 140, thick: 0.3, phys: { bend: 0.05, compress: 0.32, damping: 0.03, friction: 0.62, gravity: 1 }, note: '手揉加工的轻柔麻布', price: 220 },
  { id: 'merino', city: 'italy', family: 'wool', zh: '比耶拉美利奴', en: 'Biella Merino', weave: 'twill', tile: 0.9, color: '#3d4250', color2: '#353a46', rough: 0.8, sheen: 0.45, sheenRough: 0.6, gsm: 230, thick: 0.45, phys: { bend: 0.07, compress: 0.4, damping: 0.03, friction: 0.6, gravity: 1.05 }, note: '超细羊毛、垂顺有光', price: 300 },
  { id: 'comoTwill', city: 'italy', family: 'satin', zh: '科莫真丝斜纹', en: 'Como Silk Twill', weave: 'twill', tile: 0.7, color: '#b4314a', color2: '#a82c44', rough: 0.3, sheen: 0.7, sheenRough: 0.3, aniso: 0.5, gsm: 90, thick: 0.2, phys: { bend: 0.012, compress: 0.12, damping: 0.02, friction: 0.3, gravity: 1 }, note: '科莫湖畔的丝巾面料', price: 320 },
  { id: 'tuscanLeather', city: 'italy', family: 'leather', zh: '托斯卡纳小羊皮', en: 'Tuscan Lambskin', weave: 'leather', tile: 5, color: '#9a6a3f', rough: 0.5, clearcoat: 0.3, gsm: 650, thick: 1.0, phys: { bend: 0.26, compress: 0.6, damping: 0.05, friction: 0.6, gravity: 1.1 }, note: '植鞣皮、焦糖色', price: 420 },
];
export const FABRIC_GROUPS = [['silk', '丝缎 · 绉纱'], ['cotton', '棉麻'], ['wool', '呢料'], ['knit', '针织'], ['special', '特殊 · 装饰']];
export const getFabric = id => FABRICS.find(f => f.id === id) || FABRICS[0];

export const PRINTS = [
  { id: 'solid', zh: '素色' }, { id: 'stripe', zh: '条纹' }, { id: 'gingham', zh: '格纹' }, { id: 'tartan', zh: '苏格兰格' },
  { id: 'houndstooth', zh: '千鸟格' }, { id: 'dots', zh: '波点' }, { id: 'floral', zh: '小碎花' }, { id: 'upload', zh: '上传印花' },
];

const pcache = new Map();
/** 印花贴图（一格 = 10 cm） */
export function printTexture(print, color, accent = '#ffffff', image = null) {
  const key = `print:${print}:${color}:${accent}:${image ? image.src.length + image.src.slice(-24) : 0}`;
  if (pcache.has(key)) return pcache.get(key);
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, N, N);
  g.fillStyle = accent; g.strokeStyle = accent;
  if (print === 'stripe') { g.globalAlpha = 0.85; for (let x = 0; x < N; x += 128) g.fillRect(x, 0, 44, N); }
  if (print === 'gingham') { g.globalAlpha = 0.45; for (let x = 0; x < N; x += 128) g.fillRect(x, 0, 64, N); for (let y = 0; y < N; y += 128) g.fillRect(0, y, N, 64); }
  if (print === 'tartan') {
    const bands = [[0, 80, 0.5], [120, 18, 0.8], [170, 6, 1], [256, 80, 0.5], [376, 18, 0.8]];
    for (const [o, w, a] of bands) { g.globalAlpha = a * 0.55; g.fillRect(o, 0, w, N); g.fillRect(0, o, N, w); }
    g.globalAlpha = 0.9; g.fillStyle = '#f2d36b'; g.fillRect(222, 0, 4, N); g.fillRect(0, 222, N, 4);
  }
  if (print === 'houndstooth') {
    g.globalAlpha = 1; const s = 32;
    for (let y = 0; y < N; y += s) for (let x = 0; x < N; x += s) {
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + s / 2, y); g.lineTo(x + s, y + s / 2); g.lineTo(x + s, y + s); g.lineTo(x + s / 2, y + s); g.lineTo(x, y + s / 2); g.closePath();
      g.save(); g.clip(); g.fillRect(x, y, s / 2, s / 2); g.restore();
      g.beginPath(); g.moveTo(x + s / 2, y); g.lineTo(x + s, y); g.lineTo(x + s, y + s / 4); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(x, y + s / 2); g.lineTo(x + s / 4, y + s); g.lineTo(x, y + s); g.closePath(); g.fill();
    }
  }
  if (print === 'dots') { g.globalAlpha = 0.9; for (let y = 0; y < N; y += 128) for (let x = 0; x < N; x += 128) { g.beginPath(); g.arc(x + 64 + (y / 128 % 2) * 64, y + 64, 20, 0, Math.PI * 2); g.fill(); } }
  if (print === 'floral') {
    const pts = [[80, 100], [340, 60], [220, 260], [440, 320], [100, 400], [320, 460], [470, 150]];
    for (const [x, y] of pts) {
      g.globalAlpha = 0.6; g.strokeStyle = '#6f9a6a'; g.lineWidth = 5; g.beginPath(); g.moveTo(x + 18, y + 20); g.quadraticCurveTo(x + 40, y + 60, x + 70, y + 50); g.stroke();
      g.fillStyle = '#7fa977'; g.beginPath(); g.ellipse(x + 52, y + 50, 12, 6, -0.5, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 0.95; g.fillStyle = accent;
      for (let k = 0; k < 5; k++) { const a = k * Math.PI * 2 / 5; g.beginPath(); g.ellipse(x + Math.cos(a) * 17, y + Math.sin(a) * 17, 15, 10, a, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = '#f6d36b'; g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.fill(); g.fillStyle = accent;
    }
  }
  if (print === 'upload' && image) { g.globalAlpha = 1; g.drawImage(image, 0, 0, N, N); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  pcache.set(key, t);
  return t;
}

/** 面料材质 */
export function makeFabricMaterial(fab, opts = {}) {
  const color = opts.color || fab.color;
  const tx = fabricTextures(fab.weave, { color, color2: fab.color2, palette: fab.palette, size: ['lace', 'jacquard', 'sequin', 'tweed', 'leather'].includes(fab.weave) ? 512 : 256 });
  const rep = 10 / fab.tile; // 视图 UV 以 10 cm 为 1
  const clone = t => { const c = t.clone(); c.needsUpdate = true; c.repeat.set(rep, rep); return c; };
  const alphaTest = !!fab.alphaTest;
  const print = opts.print && opts.print !== 'solid' && !alphaTest; // 镂空面料保留自身组织
  const map = print ? printTexture(opts.print, color, opts.accent || '#ffffff', opts.image) : clone(tx.map);
  const mat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff', map,
    normalMap: clone(tx.normalMap), normalScale: new THREE.Vector2(fab.tile < 1.3 ? 0.55 : 0.9, fab.tile < 1.3 ? 0.55 : 0.9),
    roughness: Math.min(1, fab.rough / Math.max(0.05, tx.avgR)), roughnessMap: clone(tx.roughnessMap),
    metalness: fab.metal || 0,
    sheen: fab.sheen || 0, sheenRoughness: fab.sheenRough ?? 0.5, sheenColor: fab.sheenColor ? new THREE.Color(fab.sheenColor) : new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.5), // 丝光带本色，深色缎面不再泛白
    clearcoat: fab.clearcoat || 0, clearcoatRoughness: 0.3,
    iridescence: fab.iridescence || 0,
    anisotropy: fab.aniso || 0,
    side: THREE.DoubleSide,
    transparent: (fab.opacity ?? 1) < 1 || alphaTest,
    opacity: fab.opacity ?? 1,
    depthWrite: (fab.opacity ?? 1) >= 1 && !alphaTest,
    alphaTest: alphaTest ? 0.04 : 0,
  });
  mat.userData.fabric = fab.id;
  return mat;
}
