// 号型数据：每套制版体系用它自己书上的尺码表（单位 cm，全部是「净体」尺寸）
//   H 身高 · B 胸围 · W 腰围 · Hp 臀围 · S 肩宽（总肩宽）· N 颈围（颈根围）· A 上臂围
//   BL 背长（第七颈椎点→腰围线）· WL 腰长（腰围线→臀围线）· CR 股上（立裆）· SL 袖长（肩点→手腕）
//   BD 胸高（颈侧点→BP，沿体表）· BS 乳间距 · WH 腰围高（腰围线→地面）
// vs：背长是沿后背曲线量的（英美量法），竖直落差比背长短 vs
// Aldrich 另有尺码表里的专用量：bw 背宽 · ch 胸宽 · sh 肩长 · dart 胸省 · ad 袖窿深 · ns 领围（衬衫领）
// 说明：数值按各教材 / 标准的公开数据整理，界面「人台」面板里每个数都可以改成你们课上用的数据。

/** 由基准码与档差生成一列尺码 */
function series(base, step, ids, i0) {
  return ids.map((id, i) => {
    const k = i - i0, o = { id };
    for (const key of Object.keys(base)) if (key !== 'id' && key !== 'label') o[key] = +(base[key] + (step[key] || 0) * k).toFixed(2);
    o.label = base.label ? base.label.replace('#', id) : id;
    return o;
  });
}

// ---------- 中国号型 GB/T 1335.2-2008 女子 5·4A（比例法用）----------
// 控制部位：身高、颈椎点高 136、坐姿颈椎点高、全臂长 50.5、腰围高 98、胸围、颈围 33.6、总肩宽 39.4、腰围、臀围
// 背长 = 颈椎点高 − 腰围高 = 38；袖长取全臂长
const GB_F = series(
  { H: 160, B: 84, W: 68, Hp: 90, S: 39.4, N: 33.6, A: 26, BL: 38, WL: 18, CR: 25.5, SL: 50.5, BD: 24.5, BS: 17.5, WH: 98 },
  { H: 5, B: 4, W: 4, Hp: 3.6, S: 1, N: 0.8, A: 1.2, BL: 1, WL: 0.5, CR: 0.5, SL: 1.5, BD: 0.6, BS: 0.5, WH: 3 },
  ['155/80A', '160/84A', '165/88A', '170/92A'], 1);
// 男子 5·4A：颈椎点高 145、腰围高 102.5、全臂长 55.5、颈围 36.8、总肩宽 43.6
const GB_M = series(
  { H: 170, B: 88, W: 74, Hp: 90, S: 43.6, N: 36.8, A: 28, BL: 42.5, WL: 19, CR: 26.5, SL: 55.5, BD: 26, BS: 19, WH: 102.5 },
  { H: 5, B: 4, W: 4, Hp: 3.2, S: 1.2, N: 1, A: 1.2, BL: 1, WL: 0.5, CR: 0.5, SL: 1.5, BD: 0.6, BS: 0.5, WH: 3 },
  ['165/84A', '170/88A', '175/92A', '180/96A'], 1);

// ---------- 文化式：日本 JIS L4005 成人女子 A 体型 R（身高 158）----------
// 文化式原型只用 胸围 B、腰围 W、背长；裙原型用 臀围、腰长；袖原型用 袖长
const BUNKA_F = series(
  { H: 158, B: 83, W: 64, Hp: 91, S: 38.5, N: 33.6, A: 26, BL: 38, WL: 18, CR: 25.5, SL: 52, BD: 24.5, BS: 17, WH: 96.5 },
  { B: 3, W: 3, Hp: 2, S: 0.6, N: 0.6, A: 1, BL: 0.5, CR: 0.3, SL: 0.3, BD: 0.5, BS: 0.5 },
  ['7AR', '9AR', '11AR', '13AR'], 1);

// ---------- Armstrong：美国 Misses 尺码（接近 ASTM D5585，身高约 5′6″）----------
// Armstrong 的方法是在人台上量：胸高、乳间距、侧缝长、背宽、胸宽等都从人台取
const US_F = [
  { id: 'US6', label: 'US 6', B: 87.6, W: 68.6, Hp: 94, S: 38.7, N: 34.9, A: 27, BL: 40.3, WL: 20.6, CR: 26.4, SL: 57.8, BD: 25.1, BS: 18.1, WH: 104 },
  { id: 'US8', label: 'US 8', B: 90.2, W: 71.1, Hp: 96.5, S: 39.4, N: 35.6, A: 28, BL: 40.6, WL: 20.6, CR: 26.7, SL: 58.4, BD: 25.4, BS: 18.4, WH: 104 },
  { id: 'US10', label: 'US 10', B: 92.7, W: 73.7, Hp: 99.1, S: 40, N: 36.2, A: 29, BL: 41, WL: 20.6, CR: 27, SL: 58.7, BD: 25.7, BS: 19, WH: 104 },
  { id: 'US12', label: 'US 12', B: 96.5, W: 77.5, Hp: 102.9, S: 41, N: 37.1, A: 30.5, BL: 41.3, WL: 21, CR: 27.6, SL: 59.1, BD: 26.4, BS: 19.7, WH: 104 },
].map(s => ({ H: 168, vs: 1.2, ...s }));

// ---------- Aldrich：Metric Pattern Cutting for Women's Wear 尺码表（英国，身高 160–170）----------
const UK_F = [
  { id: 'UK8', B: 80, W: 62, Hp: 86, bw: 32.4, ch: 30.0, sh: 11.75, ns: 35, dart: 5.8, A: 26, ad: 20, BL: 40, WL: 20.3, CR: 27.2, SL: 57.2, WH: 104 },
  { id: 'UK10', B: 84, W: 66, Hp: 90, bw: 33.4, ch: 31.2, sh: 12, ns: 36, dart: 6.4, A: 27.2, ad: 20.5, BL: 40.5, WL: 20.6, CR: 27.9, SL: 57.8, WH: 104.5 },
  { id: 'UK12', B: 88, W: 70, Hp: 94, bw: 34.4, ch: 32.4, sh: 12.25, ns: 37, dart: 7, A: 28.4, ad: 21, BL: 41, WL: 20.6, CR: 28.6, SL: 58.4, WH: 105 },
  { id: 'UK14', B: 92, W: 74, Hp: 98, bw: 35.4, ch: 33.6, sh: 12.5, ns: 38, dart: 7.6, A: 29.6, ad: 21.5, BL: 41.5, WL: 20.9, CR: 29.3, SL: 59, WH: 105.5 },
].map(s => ({
  label: s.id.replace('UK', 'UK '), H: 168, vs: 1.2, ...s,
  S: +(2 * s.sh + s.ns / Math.PI * 1.2).toFixed(1),    // 总肩宽（沿体表）≈ 两个肩长 + 颈根宽
  N: +(s.ns - 3).toFixed(1),                           // 颈根围（领围尺码比颈根大约 3 cm）
  BD: +(s.B * 0.165 + 10.9).toFixed(1), BS: +(s.B * 0.105 + 8.8).toFixed(1),
}));

/** 每套体系的尺码表（男装只有国标） */
export const SIZE_CHARTS = {
  gb: { zh: '中国号型 GB/T 1335.2（5·4A）', female: GB_F, male: GB_M, def: { female: '160/84A', male: '170/88A' } },
  bunka: { zh: '文化式参考尺寸（JIS L4005 · A 体型 R）', female: BUNKA_F, male: GB_M, def: { female: '9AR', male: '170/88A' } },
  armstrong: { zh: 'Armstrong · 美国 Misses 尺码', female: US_F, male: GB_M, def: { female: 'US8', male: '170/88A' } },
  aldrich: { zh: 'Aldrich · 英国尺码表', female: UK_F, male: GB_M, def: { female: 'UK12', male: '170/88A' } },
};
const ALL = { female: [...GB_F, ...BUNKA_F, ...US_F, ...UK_F], male: GB_M };

/** 兼容旧代码：国标表（订单、推码默认用） */
export const SIZES = { female: GB_F, male: GB_M };
export const DEFAULT_SIZE = { female: '160/84A', male: '170/88A' };

export const chartOf = sys => SIZE_CHARTS[sys] || SIZE_CHARTS.gb;
export const sizesFor = (gender, sys) => chartOf(sys)[gender] || SIZES[gender];
export const defaultSizeFor = (gender, sys) => chartOf(sys).def[gender] || DEFAULT_SIZE[gender];
/** 尺码 id 属于哪套体系的表（gb / bunka / armstrong / aldrich），找不到返回 null */
export function systemOfSize(gender, id) {
  for (const [k, c] of Object.entries(SIZE_CHARTS)) if (k !== 'gb' && gender === 'female' && c.female.some(s => s.id === id)) return k;
  return SIZES[gender].some(s => s.id === id) ? 'gb' : null;
}
/** 换体系时找对应的码：按「比默认码大几档」对应（来回切换不会越换越大） */
export function equivalentSize(gender, id, sys) {
  const from = systemOfSize(gender, id), list = sizesFor(gender, sys);
  if (!from) return defaultSizeFor(gender, sys);
  const fl = sizesFor(gender, from), k = fl.findIndex(s => s.id === id) - fl.findIndex(s => s.id === defaultSizeFor(gender, from));
  const i0 = list.findIndex(s => s.id === defaultSizeFor(gender, sys));
  return list[Math.max(0, Math.min(list.length - 1, i0 + k))].id;
}

export const MEASURE_FIELDS = [
  { key: 'H', zh: '身高' }, { key: 'B', zh: '胸围' }, { key: 'W', zh: '腰围' }, { key: 'Hp', zh: '臀围' },
  { key: 'S', zh: '肩宽' }, { key: 'N', zh: '颈围' }, { key: 'A', zh: '上臂围' },
  { key: 'BL', zh: '背长' }, { key: 'WL', zh: '腰长' }, { key: 'CR', zh: '股上（立裆）' }, { key: 'SL', zh: '袖长' },
  { key: 'BD', zh: '胸高（颈侧点→BP）' }, { key: 'BS', zh: '乳间距' }, { key: 'WH', zh: '腰围高' },
];

/** 补全旧存档 / 自定义尺寸里缺的量（按国标比例估，界面里可改） */
export function completeM(M, gender = 'female') {
  const o = { ...M }, fem = gender !== 'male', H = o.H || (fem ? 160 : 170);
  o.H = H;
  if (!o.BL) o.BL = +(fem ? 38 + (H - 160) * 0.2 : 42.5 + (H - 170) * 0.2).toFixed(1);
  if (!o.WL) o.WL = +(fem ? 18 + (H - 160) * 0.1 : 19 + (H - 170) * 0.1).toFixed(1);
  if (!o.CR) o.CR = +((fem ? 25.5 : 26.5) + (o.Hp - (fem ? 90 : 90)) * 0.1).toFixed(1);
  if (!o.SL) o.SL = +(fem ? 50.5 + (H - 160) * 0.3 : 55.5 + (H - 170) * 0.3).toFixed(1);
  if (!o.BD) o.BD = +((fem ? 24.5 : 26) + (o.B - (fem ? 84 : 88)) * 0.15).toFixed(1);
  if (!o.BS) o.BS = +((fem ? 17.5 : 19) + (o.B - (fem ? 84 : 88)) * 0.12).toFixed(1);
  if (!o.WH) o.WH = +(H * (fem ? 0.6125 : 0.603)).toFixed(1);
  if (!o.A) o.A = fem ? 26 : 28;
  return o;
}

export function getSize(gender, id) {
  const s = ALL[gender].find(s => s.id === id) || SIZES[gender].find(s => s.id === DEFAULT_SIZE[gender]);
  return completeM({ ...s }, gender);
}
