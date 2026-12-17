import { completeM } from '../body/sizes.js';
// 四套制版体系：文化式原型（第 8 代）/ Armstrong / Aldrich / 中国比例裁剪法
// 每套体系只给出“数值”（领宽、袖窿深、背宽、肩斜、胸省角度、腰省分配…），
// 几何构造统一在 build.js 里完成，这样同一个服型可以切换体系对比。
// 说明：公式按常见教材整理，具体数值请以你使用的教材为准；界面里会列出每一条公式和计算结果，方便核对。

export const SYSTEMS = [
  { id: 'bunka', zh: '文化式原型（第 8 代）', short: '文化式', note: '日本文化服装学院。前片用袖窿省、6 个腰省分配，前片比后片长出胸省量。' },
  { id: 'armstrong', zh: 'Armstrong', short: 'Armstrong', note: 'Patternmaking for Fashion Design。按人体测量数据制版，前片肩省 + 腰省，后片肩省。' },
  { id: 'aldrich', zh: 'Aldrich', short: 'Aldrich', note: 'Metric Pattern Cutting。按尺码表数据制版，前片肩省，后片无肩省。男装用 Aldrich 男装公式。' },
  { id: 'gb', zh: '中国比例裁剪法', short: '比例法', note: '按 GB 号型的比例公式，前片腋下省，前腰节比后腰节长出省量。' },
];
export const getSystem = id => SYSTEMS.find(s => s.id === id) || SYSTEMS[0];
/** 各体系原型的默认放松量（胸围 / 腰围 / 臀围，全身合计 cm） */
export const BLOCK_EASE = {
  bunka: { bust: 12, waist: 6, hip: 4 }, armstrong: { bust: 5, waist: 2.5, hip: 4 },
  aldrich: { bust: 10, waist: 4, hip: 5 }, gb: { bust: 10, waist: 4, hip: 4 },
};

const r1 = v => Math.round(v * 10) / 10;
const deg = Math.PI / 180;

/** 制版用的全部尺寸：直接取尺码表（背长、腰长、股上、胸高、乳间距…）；旧存档缺的量按国标比例补 */
export function measures(M, lm, gender) {
  const g = gender || (M.B >= 86 && M.H >= 165 && M.S > 42 ? 'male' : 'female');
  const o = completeM(M, g);
  o.AD = o.AD ?? r1(o.BL / 2 + 0.5);   // 净体袖窿深（后颈点→腋下水平），Aldrich 尺码表的比例
  return o;
}

/**
 * 衣身数值
 * @returns F: { yCBN, bnw, bnr, bSlope, fSlope, bSPx, fSPx, bkw, chw, armD, fTopAbove, fnw, fnd,
 *   halfB(e), split(halfB)→{bW,fW}, bp:{x, dy(相对胸围线)}, dart:{loc, theta(度)} | null, bsDart:{w,len}|null,
 *   waist: [{side:'f'|'b', share, at(fW,bW,bp)→x, apex(yBL,bp)→y}] , sideShare, cbShare, formulas }
 */
export function torsoFrame(sysId, Mraw, lm, gender = 'female') {
  const M = measures(Mraw, lm, gender), B = M.B, N = M.N, S = M.S;
  const fem = gender !== 'male';
  const F = { sys: sysId, M, formulas: [] };
  const fx = (zh, expr, v) => F.formulas.push([zh, expr, r1(v)]);
  const sys = fem ? sysId : (sysId === 'gb' ? 'gb' : 'aldrichM');
  F.menFallback = !fem && (sysId === 'bunka' || sysId === 'armstrong');
  F.yCBN = lm.yWaist + M.BL;
  // 前长（颈侧点经 BP 到腰）：胸高 + BP 到腰的体表长度；肩省 / 腰省类原型的前片颈侧点比后片高出「前长 − 后长」
  const frontLen = M.BD + (lm.yBust - lm.yWaist) * 1.08;
  const lift = bnr => Math.max(0.5, Math.min(3.5, frontLen - (M.BL + bnr)));
  fx('背长', '尺码表（后颈点—腰围线）', M.BL);

  if (sys === 'bunka') {
    const nk = B / 24 + 3.4; // ◎
    F.armD = B / 12 + 13.7; F.bnw = nk + 0.2; F.bnr = F.bnw / 3;
    F.bkw = B / 8 + 7.4; F.chw = B / 8 + 6.2;
    F.fnw = nk; F.fnd = nk + 0.5;
    F.bSlope = 18; F.fSlope = 22;
    F.fSPx = F.chw + 1.8;
    F.theta = B / 4 - 2.5;
    F.fTopAbove = B / 5 + 8.3 - F.armD; // 前片上平线高出后颈点
    F.bsDart = { w: B / 32 - 0.8, len: 7 };
    F.bp = { x: F.chw / 2 + 0.7, dy: 0 };
    F.natural = 'armhole';
    F.split = h => { const gap = h - F.bkw - F.chw; return { bW: F.bkw + gap / 2, fW: F.chw + gap / 2 }; };
    // 腰省分配 a~f：14% 15% 11% 35% 18% 7%
    F.waist = [
      { side: 'f', share: 0.14, at: (fW, bW, bp) => bp.x, apex: (y, bp) => bp.y - 2, name: 'WD' },
      { side: 'f', share: 0.15, at: (fW, bW, bp) => (bp.x + fW) / 2 + 1.2, apex: y => y - 1.5, name: 'W2' },
      { side: 'b', share: 0.35, at: (fW, bW) => F.bkw / 2 + 1, apex: y => y + 2, name: 'WD' },
      { side: 'b', share: 0.18, at: (fW, bW) => F.bkw - 0.8, apex: y => y - 0.5, name: 'W2' },
    ];
    F.sideShare = 0.11; F.cbShare = 0.07;
    fx('袖窿深', 'B/12 + 13.7', F.armD); fx('背宽', 'B/8 + 7.4', F.bkw); fx('胸宽', 'B/8 + 6.2', F.chw);
    fx('前领宽 ◎', 'B/24 + 3.4', nk); fx('前领深', '◎ + 0.5', F.fnd); fx('后领宽', '◎ + 0.2', F.bnw); fx('后领深', '后领宽 / 3', F.bnr);
    fx('前片上平线', '胸围线上 B/5 + 8.3', B / 5 + 8.3); fx('前肩点', '胸宽线外 1.8', F.fSPx);
    fx('胸省角度（°）', 'B/4 − 2.5', F.theta); fx('后肩省', 'B/32 − 0.8', F.bsDart.w);
    fx('BP 位置', '胸宽/2 + 0.7（在胸围线上）', F.bp.x);
    fx('肩斜', '前 22° / 后 18°', 22);
    fx('腰省分配', 'a 14% · b 15% · c 11% · d 35% · e 18% · f 7%', 100);
  } else if (sys === 'armstrong') {
    // Armstrong 在人台上量：侧缝长从袖窿板下 1″ 量到腰；背宽 / 胸宽在袖窿中部量
    F.armD = M.AD + 2.5; F.sideLen = M.BL - F.armD; F.bnw = N / 6 + 1.3; F.bnr = 1.6;
    F.bkw = B * 0.391 / 2 + 0.6; F.chw = B * 0.368 / 2 + 0.3;
    F.fnw = F.bnw - 0.3; F.fnd = N / 5 + 0.6;
    F.bSlope = 19; F.fSlope = 23;
    F.fSPx = S / 2 - 1.2;   // 前肩点（合上肩省时）；后肩 = 前肩 + 后肩省
    F.dartIntake = 6.4 * (B - M.W) / 19;                         // 肩省量：US 8 约 2½″，按胸腰差缩放
    F.theta = 2 * Math.asin(Math.min(0.45, F.dartIntake / 2 / M.BD)) / deg;
    F.fTopAbove = F.bnr + lift(F.bnr);
    F.bsDart = { w: 1.25, len: 7.6 };
    F.bp = { x: M.BS / 2, dy: null, fromSNP: M.BD };
    F.natural = 'shoulder';
    F.split = h => ({ bW: h / 2 - 0.6, fW: h / 2 + 0.6 });
    F.waist = [
      { side: 'f', share: 0.32, at: (fW, bW, bp) => bp.x, apex: (y, bp) => bp.y - 1.5, name: 'WD' },
      { side: 'b', share: 0.38, at: (fW, bW) => bW * 0.48, apex: y => y + 1.5, name: 'WD' },
    ];
    F.sideShare = 0.30; F.cbShare = 0;
    fx('袖窿深', '人台袖窿深 + 1″（腋下降 2.5）', F.armD); fx('侧缝长 Side length', '背长 − 袖窿深', F.sideLen);
    fx('后领宽', 'N/6 + 1.3', F.bnw); fx('后领深', '1.6（5/8″）', F.bnr);
    fx('背宽（半）Across back', '人台背宽/2 + ¼″', F.bkw); fx('胸宽（半）Across chest', '人台胸宽/2 + ⅛″', F.chw);
    fx('前领宽', '后领宽 − 0.3', F.fnw); fx('前领深', 'N/5 + 0.6', F.fnd);
    fx('胸高 Bust depth', '尺码表：颈侧点 → BP', M.BD); fx('乳间距/2 Bust span', '尺码表', M.BS / 2);
    fx('肩省量 Dart intake', '2½″ × (B − W)/19', F.dartIntake); fx('肩省角度（°）', '2·asin(省量/2 ÷ 胸高)', F.theta); fx('后肩省', '1.25（1/2″）', 1.25);
    fx('前长 Full length', '胸高 + BP→腰', frontLen); fx('前颈侧点高出后片', '前长 − (背长 + 后领深)', F.fTopAbove - F.bnr);
    fx('肩斜', '前 23° / 后 19°', 23);
  } else if (sys === 'aldrich') {
    // 尺码表里有的量直接用（UK 8–16），自定义尺寸按尺码表档差推
    const k = (B - 88) / 4, neck = M.ns ?? N + 3;
    F.armD = (M.ad ?? 21 + 0.5 * k) + 0.5; F.bnw = neck / 5 - 0.2; F.bnr = 2;
    F.bkw = (M.bw ?? 34.4 + k) / 2 + 0.5; F.chw = (M.ch ?? 32.4 + 1.2 * k) / 2;
    F.fnw = neck / 5 - 0.7; F.fnd = neck / 5;
    F.bSlope = 18; F.fSlope = 24;
    const sh = M.sh ?? 12.25 + 0.25 * k;
    F.fShoulder = sh; F.backEase = 1;   // 后肩比前肩长 1 cm（吃势）
    const dartW = M.dart ?? 7 + 0.6 * k;
    F.dartW = dartW;
    F.bp = { x: B * 0.105, dy: -2.5 };
    F.theta = null; // 由肩省宽度换算
    F.fTopAbove = F.bnr + lift(F.bnr);
    F.natural = 'shoulder';
    F.bsDart = null;
    F.split = h => ({ bW: h / 2 - 0.5, fW: h / 2 + 0.5 });
    F.waist = [
      { side: 'f', share: 0.3, at: (fW, bW, bp) => bp.x, apex: (y, bp) => bp.y - 2, name: 'WD' },
      { side: 'b', share: 0.32, at: (fW, bW) => bW * 0.5, apex: y => y + 2, name: 'WD' },
    ];
    F.sideShare = 0.38; F.cbShare = 0;
    fx('袖窿深', '尺码表 armscye depth + 0.5', F.armD); fx('后领宽', '领围/5 − 0.2', F.bnw); fx('后领深', '2', 2);
    fx('背宽（半）', '½ back width + 0.5', F.bkw); fx('胸宽（半）', '½ chest', F.chw);
    fx('前领宽', '领围/5 − 0.7', F.fnw); fx('前领深', '领围/5', F.fnd);
    fx('肩长', '尺码表 shoulder', sh); fx('肩省宽', '尺码表 dart', dartW); fx('BP 位置', '胸围线下 2.5', 2.5);
    fx('前颈侧点高出后片', '前长 − (背长 + 后领深)', F.fTopAbove - F.bnr);
  } else if (sys === 'gb') {
    // 张文斌《服装结构设计》比例法：公式里的 B 是成品胸围（净胸围 + 10）
    const Bp = B + 10;
    F.bnw = N / 5 + 0.3; F.bnr = F.bnw / 3;
    F.armD = 0.15 * Bp + 8.5 - F.bnr; // 自上平线量
    F.bkw = 0.15 * Bp + 4; F.chw = 0.15 * Bp + 3;
    F.fnw = F.bnw - 0.3; F.fnd = N / 5 + 0.8;
    F.bSlope = Math.atan(5 / 15) / deg; F.fSlope = Math.atan(6 / 15) / deg;
    F.bSPx = S / 2; F.fSPx = S / 2 - 0.7;
    const w = fem ? Math.max(1.5, Math.min(3.2, (B - M.W) / 7)) : 0;
    F.sideDartW = w;
    F.theta = fem ? 2 * Math.asin(w / 2 / 13) / deg : 0;
    F.fTopAbove = fem ? 0.26 * F.theta - 0.4 + F.bnr : F.bnr;
    F.bp = { x: B * 0.11, dy: null, fromY: lm.yBust };
    F.natural = fem ? 'side' : null;
    F.bsDart = null;
    F.split = h => ({ bW: h / 2 - 0.5, fW: h / 2 + 0.5 });
    F.waist = [
      { side: 'f', share: 0.3, at: (fW, bW, bp) => bp.x, apex: (y, bp) => bp.y - 3, name: 'WD' },
      { side: 'b', share: 0.3, at: (fW, bW) => bW * 0.46, apex: y => y + 1, name: 'WD' },
    ];
    F.sideShare = 0.4; F.cbShare = 0;
    fx('成品胸围 B′', '净胸围 + 10', Bp);
    fx('袖窿深', '1.5B′/10 + 8.5（自上平线）', F.armD + F.bnr); fx('后领宽', 'N/5 + 0.3', F.bnw); fx('后领深', '后领宽/3', F.bnr);
    fx('背宽', '1.5B′/10 + 4', F.bkw); fx('胸宽', '1.5B′/10 + 3', F.chw);
    fx('前领宽', '后领宽 − 0.3', F.fnw); fx('前领深', 'N/5 + 0.8', F.fnd);
    fx('肩斜', '后 15:5 · 前 15:6', 0);
    fx('前后肩宽', '后 S/2 · 前 S/2 − 0.7', S / 2);
    if (fem) fx('腋下省量', '(B − W)/7（1.5~3.2）', w);
  } else { // Aldrich 男装（也是文化式 / Armstrong 男装的替代）
    const C = B;
    F.armD = 0.1 * C + 13.6; F.bnw = (N + 2) / 5 - 0.3; F.bnr = 2;
    F.bkw = C * 0.2; F.chw = C * 0.19;
    F.fnw = F.bnw - 0.2; F.fnd = (N + 2) / 5 + 0.5;
    F.bSlope = 18; F.fSlope = 21;
    F.bSPx = S / 2 + 0.5; F.fSPx = S / 2;
    F.theta = 0; F.fTopAbove = F.bnr;
    F.bp = { x: C * 0.1, dy: -2 };
    F.natural = null; F.bsDart = null;
    F.split = h => ({ bW: h / 2 + 0.5, fW: h / 2 - 0.5 });
    F.waist = [];
    F.sideShare = 1; F.cbShare = 0;
    fx('袖窿深', 'Aldrich 男装：C/10 + 13.6', F.armD); fx('后领宽', '(领围+2)/5 − 0.3', F.bnw);
    fx('背宽（半）', 'C × 0.2', F.bkw); fx('胸宽（半）', 'C × 0.19', F.chw); fx('前领深', '(领围+2)/5 + 0.5', F.fnd);
    if (F.menFallback) fx('说明', '该体系没有通用男装原型，男装沿用 Aldrich 男装公式', 0);
  }
  if (F.bnw === undefined) F.bnw = 7;
  return F;
}

/** 袖山高（按体系） */
export function sleeveCap(sysId, ctx) {
  const { AH, fShoulderH, bShoulderH, A } = ctx; // fShoulderH/bShoulderH：前后肩点到胸围线的高度
  const avg = (fShoulderH + bShoulderH) / 2;
  if (sysId === 'bunka') return { capH: avg * 5 / 6, fAdd: 0, bAdd: 1, f: '袖山高 = 前后肩高平均 × 5/6；前袖山斜线 = 前 AH，后 = 后 AH + 1' };
  if (sysId === 'armstrong') return { capH: avg * 0.78, fAdd: 0.3, bAdd: 0.6, bicep: A + 5, f: '袖山高 ≈ 肩高平均 × 0.78；袖肥 = 上臂围 + 5' };
  if (sysId === 'aldrich') return { capH: AH / 3 - 1, fAdd: 0, bAdd: 0.5, f: '袖山高 = AH/3 − 1；袖山斜线按前后 AH' };
  return { capH: AH / 4 + 2.5, fAdd: -0.5, bAdd: 0, f: '袖山高 = AH/4 + 2.5；前斜线 = 前 AH − 0.5，后 = 后 AH' };
}

/** 半身裙数值 */
export function skirtFrame(sysId, Mraw, lm) {
  const M = measures(Mraw, lm, 'female');
  const fl = [];
  const fx = (zh, expr, v) => fl.push([zh, expr, r1(v)]);
  let o;
  if (sysId === 'bunka') { o = { fShift: 1, bShift: -1, fDarts: 1, bDarts: 2, cbDrop: 1, sideRise: 0.7 }; fx('裙宽', 'H/2 + 2（前 +1 / 后 −1）', M.Hp / 2 + 2); fx('腰长', '人台', M.WL); fx('后中下落', '1', 1); }
  else if (sysId === 'armstrong') { o = { fShift: 0.6, bShift: -0.6, fDarts: 2, bDarts: 2, cbDrop: 0.6, sideRise: 0.6 }; fx('前臀弧', 'Hip arc + 1/2″', M.Hp / 4 + 1.25); fx('省', '前 2 / 后 2', 4); }
  else if (sysId === 'aldrich') { o = { fShift: 0.5, bShift: -0.5, fDarts: 1, bDarts: 2, cbDrop: 1, sideRise: 0.5 }; fx('裙宽', '½ hip + 1.5', M.Hp / 2 + 1.5); fx('省', '前 1 / 后 2', 3); }
  else { o = { fShift: 0.5, bShift: -0.5, fDarts: 1, bDarts: 1, cbDrop: 1, sideRise: 0.7 }; fx('前臀围', 'H/4 + 0.5', M.Hp / 4 + 0.5); fx('后臀围', 'H/4 − 0.5', M.Hp / 4 - 0.5); fx('腰长', '人台', M.WL); }
  return { ...o, M, formulas: fl };
}

/** 裤子数值（前小裆宽、后大裆宽、后翘、后中斜度） */
export function pantsFrame(sysId, Mraw, lm) {
  const M = measures(Mraw, lm), H = M.Hp;
  const fl = [];
  const fx = (zh, expr, v) => fl.push([zh, expr, r1(v)]);
  let o;
  if (sysId === 'bunka') { o = { fExt: H / 20 - 0.5, bExt: H / 10 - 0.5, backRaise: 2.5, cbSlant: 0.22 }; fx('前裆宽', 'H/20 − 0.5', o.fExt); fx('后裆宽', 'H/10 − 0.5', o.bExt); }
  else if (sysId === 'armstrong') { o = { fExt: H / 16, bExt: H / 16 * 1.8, backRaise: 1.9, cbSlant: 0.25 }; fx('前裆宽', '¼ front hip arc ≈ H/16', o.fExt); fx('后裆宽', '前裆宽 × 1.8', o.bExt); }
  else if (sysId === 'aldrich') { o = { fExt: H / 16, bExt: H / 8 - 1, backRaise: 2, cbSlant: 0.24 }; fx('前裆宽', 'H/16', o.fExt); fx('后裆宽', 'H/8 − 1', o.bExt); }
  else { o = { fExt: 0.04 * H, bExt: 0.1 * H, backRaise: 2.5, cbSlant: 3.5 / 15 }; fx('前小裆宽', '0.04H', o.fExt); fx('后大裆宽', '0.1H', o.bExt); fx('后中斜度', '15 : 3.5', 0); }
  fx('股上（立裆）', '人台', M.CR); fx('后翘', '', o.backRaise);
  return { ...o, M, formulas: fl };
}
