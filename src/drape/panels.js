// 立裁的款式与布块
// 坐标：u = 坯布横向（cm，0 = 前中 / 后中 / 袖中 / 领后中），v = 穿在身上的高度（袖子、领子按各自 3D 区域的约定）
export const PLANS = {
  bodice: { zh: '上衣原型', garment: 'bodice', panels: ['front', 'back'] },
  skirt: { zh: '半裙', garment: 'skirt', panels: ['skirtF', 'skirtB'] },
  dress: { zh: '连衣裙', garment: 'dress', panels: ['front', 'back', 'skirtF', 'skirtB'] },
  princess: { zh: '公主线上衣', garment: 'bodice', panels: ['cfront', 'sfront', 'cback', 'sback'] },
  cowl: { zh: '垂坠领上衣', garment: 'blouse', panels: ['cowl', 'back'] },
  asym: { zh: '不对称上衣', garment: 'bodice', panels: ['fullF', 'fullB'] },
  free: { zh: '自由披挂', garment: 'bodice', panels: ['freeF', 'freeB'] },
};
export const ADDONS = ['sleeve', 'collar'];

export function panelSpec(id, lm, M, H = 160) {
  const top = lm.yNeck + 7, sk = lm.yWaist + 5, B4 = M.B / 4, ab = lm.bpX;
  const T = (o) => ({ zone: 'body', fold: false, single: false, bias: false, anchor: 0, side: 'front', ...o });
  const S = {
    front: T({ zh: '前片', fold: true, u: [-5, B4 + 9], v: [lm.yWaist - 9, top], tip: '前中对折。在胸围线以上抚平、别肩线，腰部余量捏成腰省。' }),
    back: T({ zh: '后片', side: 'back', u: [-5, B4 + 7], v: [lm.yWaist - 9, top], tip: '后中开缝（左右两片）。肩胛骨下的余量可以捏成腰省。' }),
    skirtF: T({ zh: '前裙片', fold: true, u: [-5, M.Hp / 4 + 11], v: [lm.yWaist - 62, sk], tip: '前中对折。臀围线以上抚平，腰部余量捏成腰省；下摆放开做 A 字。' }),
    skirtB: T({ zh: '后裙片', side: 'back', u: [-5, M.Hp / 4 + 11], v: [lm.yWaist - 62, sk], tip: '后中开缝，可以装拉链。' }),
    cfront: T({ zh: '前中片', fold: true, u: [-5, ab + 5], v: [lm.yWaist - 9, top], tip: '公主线前中片：前中对折，侧边沿公主线标记带划粉。' }),
    sfront: T({ zh: '前侧片', u: [ab - 6, B4 + 5], v: [lm.yWaist - 9, lm.ySP + 6], anchor: (ab + B4) / 2, tip: '前侧片：沿公主线和侧缝划粉，胸部弧线要顺。' }),
    cback: T({ zh: '后中片', side: 'back', u: [-5, ab + 5], v: [lm.yWaist - 9, top], tip: '后中片：后中开缝，侧边沿后公主线划粉。' }),
    sback: T({ zh: '后侧片', side: 'back', u: [ab - 6, B4 + 5], v: [lm.yWaist - 9, lm.ySP + 6], anchor: (ab + B4) / 2, tip: '后侧片：沿后公主线和侧缝划粉。' }),
    cowl: T({ zh: '垂坠领前片', fold: true, bias: true, u: [-5, B4 + 12], v: [lm.yWaist - 9, top + 10], tip: '斜裁。把上沿往肩部拉起、别在肩线上，中间自然垂下就是荡领。' }),
    fullF: T({ zh: '整片前片', single: true, u: [-(B4 + 9), B4 + 9], v: [lm.yWaist - 9, top], tip: '不对折，左右可以做不一样的领口、褶和下摆。' }),
    fullB: T({ zh: '整片后片', side: 'back', single: true, u: [-(B4 + 8), B4 + 8], v: [lm.yWaist - 9, top], tip: '不对折的整片后片。' }),
    freeF: T({ zh: '前片（自由）', u: [-30, 30], v: [lm.yHip - 25, top], tip: '一大块坯布，随你披挂、打褶。' }),
    freeB: T({ zh: '后片（自由）', side: 'back', u: [-30, 30], v: [lm.yHip - 25, top], tip: '一大块坯布，随你披挂。' }),
    sleeve: { zh: '袖子', zone: 'arm', fold: false, single: false, bias: false, anchor: 0, side: 'front', u: [-(M.A / 2 + 7), M.A / 2 + 7], v: [-(H * 0.33), 7], tip: '坯布绕在手臂上：袖中线对着手臂外侧。袖底两边别在一起，上沿对着袖窿划粉。' },
    collar: { zh: '领子', zone: 'neck', fold: true, single: false, bias: false, anchor: 0, side: 'back', u: [-3, M.N / 2 + 5], v: [-2.5, 10], tip: '领后中对折。下沿贴着领口线划粉，上沿就是领子的外口。' },
  };
  return { id, ...S[id] };
}

export const DRAPE_LESSONS = [
  { id: 'L1', zh: '原型前片', plan: 'bodice', panel: 'front', intro: '立裁第一课：把坯布的经向线对准前中，纬向线对准胸围线，在胸围线以上抚平，腰部的余量捏成一个腰省。',
    steps: [['pins', '沿前中别好至少 3 根针', s => s.cfPins >= 3], ['shoulder', '在肩线上别针', s => s.shoulderPins >= 1], ['smooth', '把胸围线以上抚平（贴住人台）', s => s.fitTop >= 0.85], ['dart', '在腰部捏一个省', s => s.darts >= 1], ['chalk', '划粉画好轮廓并闭合', s => s.closed], ['take', '剪下、取下展平', s => s.taken]] },
  { id: 'L2', zh: '原型后片', plan: 'bodice', panel: 'back', intro: '后片从后中开始：经向线对后中，肩胛骨下面的余量可以做腰省。肩线要和前片别在同一条标记带上，存进仓库时才会自动配出肩缝。',
    steps: [['pins', '沿后中别好至少 3 根针', s => s.cfPins >= 3], ['shoulder', '在肩线上别针', s => s.shoulderPins >= 1], ['side', '在侧缝上别针', s => s.sidePins >= 1], ['chalk', '划粉画好轮廓并闭合', s => s.closed], ['take', '剪下、取下展平', s => s.taken]] },
  { id: 'L3', zh: '半裙', plan: 'skirt', panel: 'skirtF', intro: '半裙以臀围线为纬向基准。臀围线以上抚平，腰部余量分成两个腰省，下摆可以放开一点做 A 字。',
    steps: [['pins', '沿前中别好至少 3 根针', s => s.cfPins >= 3], ['smooth', '臀围以上抚平', s => s.fitTop >= 0.8], ['dart', '腰部捏两个省', s => s.darts >= 2], ['chalk', '划粉画好轮廓并闭合', s => s.closed], ['take', '剪下、取下展平', s => s.taken]] },
  { id: 'L4', zh: '公主线', plan: 'princess', panel: 'cfront', intro: '公主线把胸省藏进分割线：前中片沿公主线标记带划粉，前侧片单独再披一块。',
    steps: [['pins', '沿前中别好至少 3 根针', s => s.cfPins >= 3], ['chalk', '划粉沿公主线标记带画好轮廓（打开吸附）', s => s.closed && s.snapped >= 3], ['take', '剪下、取下展平', s => s.taken]] },
  { id: 'L5', zh: '袖子', plan: 'bodice', panel: 'sleeve', addon: true, intro: '袖子绕在手臂上：袖中线对着手臂外侧，袖底两边别在一起，上沿对着袖窿划粉成袖山。',
    steps: [['pins', '在袖中线上别针', s => s.cfPins >= 2], ['under', '把袖底两边别在一起（至少 2 针）', s => s.pins >= 4], ['chalk', '划粉画好袖片轮廓并闭合', s => s.closed], ['take', '剪下、取下展平', s => s.taken]] },
  { id: 'L6', zh: '领子', plan: 'bodice', panel: 'collar', addon: true, intro: '领子从后中开始：坯布领后中对折，下沿贴着领口线（打开吸附，沿领围标记带划粉）。',
    steps: [['pins', '在领后中别针', s => s.cfPins >= 1], ['chalk', '划粉画好领子轮廓并闭合', s => s.closed], ['take', '剪下、取下展平', s => s.taken]] },
  { id: 'L7', zh: '垂坠领', plan: 'cowl', panel: 'cowl', intro: '荡领要用斜裁：坯布转 45°，上沿往肩部拉起、别在肩线上，中间自然垂下来就是荡领。',
    steps: [['shoulder', '把上沿拉到肩线上别针', s => s.shoulderPins >= 1], ['drape', '让前中垂下来（前中上沿比肩低 6 cm 以上）', s => s.cowlDrop >= 6], ['chalk', '划粉画好轮廓并闭合', s => s.closed], ['take', '剪下、取下展平', s => s.taken]] },  { id: 'L8', zh: '翻折与体积', plan: 'bodice', panel: 'front', intro: '真实立裁不只是贴着人台：把布边翻折过来、把两处布别在一起捏出鼓包、把布拉离人台悬空别住，就有了体积。取下展平时，折线和对位点都会标在纸样上。',
    steps: [['pins', '沿前中别好至少 3 根针', s => s.cfPins >= 3], ['fold', '用「翻折」把一段布边翻过来（比如下摆往上翻、驳头往外翻）', s => s.folds >= 1], ['tack', '用「布别布」把两处布别在一起，捏出一个鼓包', s => s.tacks >= 1], ['air', '用「拖布」勾「往外拉」把布拉离人台，再用别针悬空别住', s => s.airPins >= 1], ['chalk', '划粉画好轮廓并闭合', s => s.closed], ['take', '剪下、取下展平（看看纸样上的折线和对位点）', s => s.taken]] },
];
