// 设计师生涯：9 个教学关卡，每关教一个打版/设计技巧，完成后得纽扣并解锁下一关
import { has } from './context.js';

const S = (zh, t) => ({ zh, t });
export const CAREER = [
  { id: 'c1', ch: '第一章 · 学徒', title: '认识人台与坯布', reward: 80,
    lesson: '打版师先用便宜的白坯布在人台上试样（toile）。选择「女装上衣原型」，面料换成「坯布」，然后点「一键缝合成衣」。',
    setup: { garment: 'bodice' },
    steps: [S('选择女装上衣原型', c => c.garmentId === 'bodice'), S('面料：坯布', c => c.fabric.id === 'muslin'), S('一键缝合并等它静止', c => !!c.flags.sewed && !!c.flags.settled)] },
  { id: 'c2', ch: '第一章 · 学徒', title: '裙长与下摆', reward: 90,
    lesson: '在「服型 → 部位修改」里拖动滑杆：裙长决定比例，下摆展开量决定 A 字的张开程度。观察 3D 里垂坠的变化。',
    setup: { garment: 'skirt' },
    steps: [S('选择 A 字裙', c => c.garmentId === 'skirt'), S('裙长 ≥ 70 cm', c => (c.params.length || 0) >= 70), S('下摆展开 ≥ 14 cm', c => (c.params.flare || 0) >= 14)] },
  { id: 'c3', ch: '第一章 · 学徒', title: '收一个省', reward: 100,
    lesson: '省道把平面布料收成立体。用 2D 工具栏的「加省」点击衣片边缘加一个省，再用「编辑点」拖动省尖调整省长。',
    setup: { garment: 'skirt' },
    steps: [S('A 字裙上的省 ≥ 5 个（新加一个）', c => c.garmentId === 'skirt' && c.darts >= 5), S('缝合后静止', c => !!c.flags.settled)] },
  { id: 'c4', ch: '第二章 · 样衣间', title: '画一条漂亮的领口弧线', reward: 120,
    lesson: '切到「编辑点」，双击领口上的一个点，它会变成穿过该点的平滑弧线；拖动紫色控制点调整弧度。',
    setup: { garment: 'dress' },
    steps: [S('选择连衣裙', c => c.garmentId === 'dress'), S('至少一条弧线（双击点）', c => c.arcs >= 1)] },
  { id: 'c5', ch: '第二章 · 样衣间', title: '面料决定垂坠', reward: 120,
    lesson: '同一张纸样，换成缎面会像水一样流动，换成皮革会立起来。把连衣裙做成「大摆缎面裙」。',
    setup: { garment: 'dress' },
    steps: [S('连衣裙', c => c.garmentId === 'dress'), S('缎面', c => c.fabric.id === 'satin'), S('下摆展开 ≥ 22 cm', c => (c.params.flare || 0) >= 22), S('垂坠静止', c => !!c.flags.settled)] },
  { id: 'c6', ch: '第二章 · 样衣间', title: '装饰的分寸', reward: 130,
    lesson: '在「配件」面板选配件，点击衣片放置。勾选「左右对称放置」会自动在另一侧也放一个。再加一条沿边装饰。',
    setup: null,
    steps: [S('至少 2 个点状配件', c => c.trimCount >= 2), S('至少 1 种沿边装饰', c => c.edge.length >= 1)] },
  { id: 'c7', ch: '第三章 · 设计师', title: '自己画一片衣片', reward: 160,
    lesson: '用「画衣片」画一个口袋或育克，在「衣片」面板设定 3D 位置，再用「缝合线」把它和另一片缝起来。',
    setup: null,
    steps: [S('新画/导入一片衣片', c => c.pieces.some(p => /新衣片|导入衣片/.test(p.zh))), S('建立一条自定义缝合线', c => c.customSeams >= 1)] },
  { id: 'c8', ch: '第三章 · 设计师', title: '把手绘纸样搬进来', reward: 160,
    lesson: '点顶栏的「导入纸样」，上传一张纸样照片或 SVG，修正识别结果后导入。',
    setup: null,
    steps: [S('成功导入纸样', c => !!c.flags.imported)] },
  { id: 'c9', ch: '第三章 · 设计师', title: '交给样衣间：输出打版图', reward: 200,
    lesson: '设计完成后，点「生成打版图」下载 SVG 或 PDF。确认缝合编号、刀眼和布纹线都在。',
    setup: null,
    steps: [S('下载一份打版图', c => !!c.flags.exported)] },
];

export function careerStatus(id, ctx) {
  const lv = CAREER.find(x => x.id === id);
  const res = lv.steps.map(s => { let ok = false; try { ok = !!s.t(ctx); } catch (e) { ok = false; } return { zh: s.zh, ok }; });
  return { lv, res, done: res.every(r => r.ok) };
}
export { has };
