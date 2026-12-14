// 评判上下文：把当前设计整理成便于判断的数据
import { state } from '../core/store.js';
import { getFabric } from '../render/fabrics.js';
import { hsl } from './progress.js';
import { edgeLength } from '../patterns/piece.js';

// 新配件在评判时也算作对应的大类（例如包扣、盘扣算纽扣，各种拉链都算拉链）
const FAM = { covered: 'button', horn: 'button', snap: 'button', jeanBtn: 'button', frog: 'button', knot: 'button', invisZip: 'zipper', nylonZip: 'zipper', resinZip: 'zipper', twoWayZip: 'zipper', decoZip: 'zipper', crystalChain: 'crystal', beadPatch: 'embroidery', cnPatch: 'embroidery', rose: 'flower', beadEdge: 'crystal', cnBinding: 'piping', grosgrain: 'belt', ribHem: 'ribTrim', ribCuff: 'ribTrim' };
const withFam = ids => [...new Set(ids.flatMap(id => FAM[id] ? [id, FAM[id]] : [id]))];

export function designCtx(extra = {}) {
  const fab = getFabric(state.fabric.id);
  const color = state.fabric.color || fab.color;
  const c = hsl(color);
  const trims = state.trims || [];
  const edge = withFam(Object.entries(state.edgeTrims || {}).filter(([k, v]) => v === true).map(([k]) => k));
  const darts = state.pieces.reduce((n, p) => n + (p.darts || []).length, 0);
  const arcs = state.pieces.reduce((n, p) => n + p.pts.filter(q => q.arcC).length, 0);
  // 工艺：缝边两侧长度差（袖山吃势除外）
  let worst = 0;
  const map = Object.fromEntries(state.pieces.map(p => [p.id, p]));
  for (const s of state.seams) {
    if (s.kind === 'armhole' || !map[s.a.piece] || !map[s.b.piece]) continue;
    const d = Math.abs(edgeLength(map[s.a.piece], s.a.from, s.a.to) - edgeLength(map[s.b.piece], s.b.from, s.b.to));
    worst = Math.max(worst, d);
  }
  return {
    ...state, fab, color, hue: c.h, sat: c.s, lum: c.l,
    // 旅行特产按所属面料大类参与评判（例如真丝重缎算缎面）
    fabric: { ...state.fabric, id: fab.family || fab.id, realId: fab.id, city: fab.city || null },
    trimTypes: new Set(withFam(trims.map(t => t.type))), trimCount: trims.length, edge, darts, arcs,
    customSeams: state.seams.filter(s => s.kind === 'custom').length,
    seamWorst: worst, flags: state.flags || {}, ...extra,
  };
}
export const has = (ctx, ...types) => types.some(t => ctx.trimTypes.has(t) || ctx.edge.includes(t));

/** 作品摘要：存进衣橱，供品牌系列发售时评估 */
export function designSummary(c = designCtx()) {
  return {
    garmentId: c.garmentId, gender: c.gender, fabric: c.fabric.id, realFabric: c.fabric.realId, city: c.fabric.city, print: c.fabric.print,
    color: c.color, hue: c.hue, sat: c.sat, lum: c.lum, trims: [...c.trimTypes], trimCount: c.trimCount, edge: c.edge,
    darts: c.darts, arcs: c.arcs, customSeams: c.customSeams, seamWorst: +c.seamWorst.toFixed(2), settled: !!c.flags.settled,
    params: { length: c.params.length, flare: c.params.flare }, editCount: c.editCount || 0,
  };
}
/** 用摘要还原一个“可评判”的上下文（潮流/活动的判断函数可直接用） */
export function ctxFromSummary(m) {
  return {
    garmentId: m.garmentId, gender: m.gender, fabric: { id: m.fabric, realId: m.realFabric, city: m.city, print: m.print || 'solid' },
    color: m.color, hue: m.hue, sat: m.sat, lum: m.lum, trimTypes: new Set(m.trims || []), trims: (m.trims || []).map(type => ({ type })),
    trimCount: m.trimCount || 0, edge: m.edge || [], darts: m.darts || 0, arcs: m.arcs || 0, customSeams: m.customSeams || 0,
    seamWorst: m.seamWorst ?? 9, flags: { settled: m.settled }, params: m.params || {}, editCount: m.editCount || 0,
  };
}
