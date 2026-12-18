// 服型库：按体系自动制版的 24 个服型，全部参数化、按部位分组
import { makePiece, symFull, assemble, S, P, C } from './piece.js';
import { buildTorso, buildSleeve, bandCollar, shirtCollar, notchCollar, addLapel, buildSkirt, pencilBack, buildGores, buildPants, splitPoly, princessSplit, DART_LOCS, namedLen, equalizeEdge, nudge } from './build.js';
import { BLOCK_EASE } from './systems.js';
import { bbox } from '../core/geom.js';
import { edgeLength, edgePath, mirrorPartner } from './piece.js';
import { fixEdge } from '../sim/fitcheck.js';
/** 腰线缝：把裙片腰线调到与上身腰线等长（移动侧腰点，等于自动调整省量） */
/** 移动轮廓上第 i 个点，并把它与前后命名点之间的曲线点按比例一起带过去（闭合轮廓，首尾相接） */
function nudgeIdx(pts, i, dx, dy) {
  const n = pts.length;
  const stop = q => q.name && !/(^|\.)SHip$/.test(q.name);   // 臀围点（切点）只是标记，不当作「固定点」，调整量顺着整条侧缝渐变
  let a = (i - 1 + n) % n, sa = 1; while (!stop(pts[a]) && sa < n) { a = (a - 1 + n) % n; sa++; }
  let b = (i + 1) % n, sb = 1; while (!stop(pts[b]) && sb < n) { b = (b + 1) % n; sb++; }
  const sm = t => t * t * (3 - 2 * t);   // smoothstep：带过去的量两头渐变，曲线不起折角（下摆中线不会出尖）
  for (let k = 1; k < sa; k++) { const j = (i - k + n) % n, t = sm(1 - k / sa); pts[j].x += dx * t; pts[j].y += dy * t; }
  for (let k = 1; k < sb; k++) { const j = (i + k) % n, t = sm(1 - k / sb); pts[j].x += dx * t; pts[j].y += dy * t; }
  pts[i].x += dx; pts[i].y += dy;
}
/**
 * 缝合边等长：侧缝、公主线两边量出来不一样长时，较长一片把下端点（下摆）沿缝边缩回差值。
 * 对称片的镜像点同时移动。裤子侧缝在 pantsPieces 里已经按腰口调好，这里差值为 0 不动。
 */
function matchSeams(out, kinds = ['side', 'princess', 'collar', 'hood']) {
  const map = Object.fromEntries(out.pieces.map(p => [p.id, p]));
  for (const s of out.seams) {
    if (!kinds.includes(s.kind) || s.mirrored) continue;
    const A = map[s.a.piece], B = map[s.b.piece]; if (!A || !B || A === B) continue;
    const onlyA = s.kind === 'collar' || s.kind === 'hood';   // 领子、帽子：只改领 / 帽片，不动衣身领口
    // 领子 / 帽子分前后两段缝，中间的分段点（肩缝对位点）两段共用，只能动另一头（领前端 / 帽前中、后中）
    let freeEnd = 'to';
    if (onlyA) {
      const shared = new Set(out.seams.filter(t => t !== s && !t.mirrored && t.kind === s.kind && t.a.piece === s.a.piece && t.b.piece !== t.a.piece).flatMap(t => [t.a.from, t.a.to]));
      const ids = new Set([s.a.from, s.a.to]); const mp = id => mirrorPartner(A, id);
      const isShared = id => shared.has(id) || shared.has(mp(id));
      if (!isShared(s.a.to)) freeEnd = 'to'; else if (!isShared(s.a.from)) freeEnd = 'from'; else continue;
    }
    for (let it = 0; it < 8; it++) {
      const d = edgeLength(A, s.a.from, s.a.to) - edgeLength(B, s.b.from, s.b.to);
      if (Math.abs(d) < 0.03) break;
      const [pc, sd] = onlyA ? [A, s.a] : d > 0 ? [A, s.a] : [B, s.b];
      const path = edgePath(pc, sd.from, sd.to); if (!path || path.length < 2) break;
      const atEnd = freeEnd === 'to', ie = path[atEnd ? path.length - 1 : 0], e = pc.pts[ie], q = pc.pts[path[atEnd ? path.length - 2 : 1]];
      const L = Math.hypot(q.x - e.x, q.y - e.y) || 1, k = onlyA ? d : Math.abs(d), dx = (q.x - e.x) / L * k, dy = (q.y - e.y) / L * k;
      const mid = pc.symmetric ? mirrorPartner(pc, e.id) : null;
      nudgeIdx(pc.pts, ie, dx, dy);
      if (mid && mid !== e.id) nudgeIdx(pc.pts, pc.pts.findIndex(r => r.id === mid), -dx, dy);
    }
  }
  return out;
}
/**
 * 上下身腰线等长：先改裙片腰省的大小（省收小 → 腰线变长，反之变短），侧缝不动——纸样上的标准做法；
 * 省收到最小还不够时，才把侧腰点横向挪一点（侧缝曲线顺着渐变）。
 */
function matchWaist(out) {
  const map = Object.fromEntries(out.pieces.map(p => [p.id, p]));
  for (const s of out.seams) if (s.kind === 'waist') {
    const A = map[s.a.piece], B = map[s.b.piece]; if (!A || !B) continue;
    const target = edgeLength(A, s.a.from, s.a.to);
    const path = new Set(edgePath(B, s.b.from, s.b.to, true) || []);
    const P = id => B.pts.find(p => p.id === id);
    const darts = B.darts.filter(d => path.has(B.pts.findIndex(p => p.id === d.a)) && path.has(B.pts.findIndex(p => p.id === d.b)));
    for (let it = 0; it < 6 && darts.length; it++) {
      const d = target - edgeLength(B, s.b.from, s.b.to); if (Math.abs(d) < 0.03) break;
      const ws = darts.map(q => Math.hypot(P(q.a).x - P(q.b).x, P(q.a).y - P(q.b).y)), W = ws.reduce((x, y) => x + y, 0); if (W < 0.5) break;
      darts.forEach((q, k) => {
        const a = P(q.a), b = P(q.b), w = ws[k], nw = Math.max(0.3, w - d * w / W), f = (w - nw) / 2 / (w || 1);
        const ax = a.x, ay = a.y; a.x += (b.x - ax) * f; a.y += (b.y - ay) * f; b.x += (ax - b.x) * f; b.y += (ay - b.y) * f;
      });
    }
    const ends = [s.b.from, s.b.to].map(id => B.pts.findIndex(p => p.id === id)).filter(i => i >= 0);
    const side = ends.filter(i => Math.abs(B.pts[i].x) > 0.5);
    for (let it = 0; it < 6 && side.length; it++) {
      const d = target - edgeLength(B, s.b.from, s.b.to); if (Math.abs(d) < 0.03) break;
      for (const i of side) nudgeIdx(B.pts, i, Math.sign(B.pts[i].x) * d / side.length, 0);
    }
  }
  return out;
}

// ---------- 参数定义 ----------
const mk = kind => (zh, key, def, min, max, step) => ({ key, zh, def, min, max, step: step ?? (kind === 'pct' ? 0.05 : kind === 'deg' ? 1 : 0.5), kind });
const L = mk('len'), D = mk('deg'), K = mk('pct');
const SEL = (zh, key, def, opts) => ({ key, zh, def, kind: 'sel', opts });
const BOOL = (zh, key, def) => ({ key, zh, def, kind: 'bool' });
const grp = (g, list) => list.map(p => ({ ...p, g }));
const ease = (k, add = 0) => (lm, sys) => (BLOCK_EASE[sys] || BLOCK_EASE.bunka)[k] + add;

const FIT = (b = ease('bust'), w = ease('waist'), h = ease('hip')) => grp('围度放松量', [L('胸围放松量', 'bustEase', b, 0, 44), L('腰围放松量', 'waistEase', w, 0, 50), L('臀围放松量', 'hipEase', h, 0, 40)]);
const NECK = (nd = 0, nw = 0) => grp('领口', [L('领宽加大', 'neckWidth', nw, -1, 9), L('前领深加深', 'neckDepth', nd, -2, 22), L('后领深加深', 'backNeckDepth', 0, -1, 12)]);
const SHOULDER = (add = 0, pad = 0) => grp('肩部', [L('肩宽（每侧）', 'shoulderAdd', add, -5, 9), D('前肩斜调整（°）', 'fSlopeAdj', 0, -8, 8), D('后肩斜调整（°）', 'bSlopeAdj', 0, -8, 8), L('垫肩厚', 'shoulderPad', pad, 0, 3, 0.25)]);
const ARM = (drop = 0) => grp('袖窿', [L('袖窿开深', 'armholeDrop', drop, -3, 10), L('背宽调整', 'bkwAdj', 0, -3, 4), L('胸宽调整', 'chwAdj', 0, -3, 4)]);
const DART = (loc = 'natural', withWaist = true) => grp('省道', [SEL('胸省位置', 'dartLoc', loc, DART_LOCS), K('胸省量', 'dartK', 1, 0, 1.5), L('省尖离 BP', 'dartToBP', 2.5, 0.5, 6), ...(withWaist ? [K('腰省量', 'waistDartK', 1, 0, 1.5)] : []), BOOL('后肩省（否则转为吃势）', 'backShoulderDart', true)]);
const LEN = (zh, def, min, max) => grp('长度与下摆', [L(zh, 'length', def, min, max)]);
const HEM = (flare = 0, curved = false) => grp('长度与下摆', [L('下摆展开', 'flare', flare, -4, 40), BOOL('圆摆', 'curvedHem', curved)]);
const FRONT = (ext = 2) => grp('门襟', [L('搭门宽', 'ext', ext, 0, 10, 0.25)]);
const SLEEVE = (type = 'long', len = lm => Math.round((lm.SL ?? lm.H * 0.316) + 4), cuff = 26, ease_ = 1.5) => grp('袖子', [
  SEL('袖型', 'sleeveType', type, [['long', '长袖'], ['elbow', '合体弯袖'], ['short', '短袖'], ['puff', '泡泡袖'], ['cap', '盖袖']]),
  L('袖长', 'sleeve', len, 6, 78), L('袖口围', 'cuff', cuff, 16, 50), L('袖山高调整', 'capAdj', 0, -5, 6), L('袖山吃势', 'capEase', ease_, 0, 6, 0.25), L('袖肥加大', 'bicepAdj', 0, -4, 14), L('泡泡量', 'puff', 6, 0, 18)]);
const COLLAR = (type = 'band', h = 3.5) => grp('领子', [SEL('领型', 'collarType', type, [['none', '无领'], ['band', '立领'], ['shirt', '衬衫翻领']]), L('领座高', 'collar', h, 2, 6, 0.25), L('翻领宽', 'collarFall', 4.5, 3, 9, 0.25)]);
const LAPEL = (bk = 6) => grp('驳领', [L('驳头宽', 'lapelW', 8, 5, 13, 0.25), L('驳折点（腰上）', 'breakAbove', bk, -6, 18), L('领座高', 'collarStand', 3, 2, 4.5, 0.25), L('翻领宽', 'collarFall', 4.5, 3.5, 7, 0.25)]);
const SKIRT = (len = 58, flare = 8, ease_ = [2, 4]) => grp('裙子', [L('裙长', 'length', len, 30, 120), L('下摆展开', 'flare', flare, -6, 40), L('腰围放松量', 'waistEase', ease_[0], 0, 10), L('臀围放松量', 'hipEase', ease_[1], 0, 16), K('裙腰省量', 'skirtDartK', 1, 0, 1.6)]);
const PANTS = (o = {}) => grp('裤子', [L('裤长', 'length', o.length ?? (lm => Math.round(lm.yWaist - lm.yAnkle - 1)), 20, 120), L('立裆加深', 'rise', o.rise ?? 0, -3, 8), L('臀围放松量', 'hipEase', o.hip ?? 6, 0, 24), L('腰围放松量', 'waistEase', 2, 0, 10), L('膝围', 'knee', o.knee ?? 42, 30, 80), L('脚口围', 'hem', o.hem ?? 40, 26, 90), L('前裆宽调整', 'fCrotchAdj', 0, -2, 3, 0.25), L('后裆宽调整', 'bCrotchAdj', 0, -2, 4, 0.25), L('后翘调整', 'backRaiseAdj', 0, -2, 3, 0.25), L('低腰量', 'lowRise', o.low ?? 0, 0, 8)]);

// ---------- 通用拼装 ----------
const torsoOpts = (lm, p, extra = {}) => ({ ...p, hemY: lm.yWaist - (p.length ?? 0), ...extra });
const tags = (arr) => arr;
function torsoPieces(t, p, { fPair = false, bPair = false, fId = 'front', bId = 'back', fZh = '前片', bZh = '后片', hemTag = true } = {}) {
  const hasHem = t.front.some(q => q.name === 'SH');
  const fTags = [], bTags = [];
  if (fPair) { if (hasHem) fTags.push(['hem', 'SH', t.front.some(q => q.name === 'FEB') ? 'FEB' : 'CFB']); fTags.push(['neckline', t.front.some(q => q.name === 'FET') ? 'FET' : 'CFN', 'SNP']); }
  else { if (hasHem && hemTag) fTags.push(['hem', 'P.SH', 'N.SH']); else fTags.push(['hem', 'P.SW', 'N.SW']); fTags.push(['neckline', 'P.SNP', 'N.SNP']); }
  if (bPair) { if (hasHem) bTags.push(['hem', 'SH', 'CBB']); }
  else { if (hasHem && hemTag) bTags.push(['hem', 'P.SH', 'N.SH']); else bTags.push(['hem', 'P.SW', 'N.SW']); bTags.push(['neckline', 'P.SNP', 'N.SNP']); }
  const front = makePiece({ id: fId, zh: fZh, en: 'Front', pts: fPair ? t.front : symFull(t.front), pair: fPair, symmetric: !fPair, darts: fPair ? t.darts.front : t.darts.front.flatMap(n => ['P.' + n, 'N.' + n]), zone: { type: 'body', angle: 0 }, tags: fTags });
  const back = makePiece({ id: bId, zh: bZh, en: 'Back', pts: bPair ? t.back : symFull(t.back), pair: bPair, symmetric: !bPair, darts: bPair ? t.darts.back : t.darts.back.flatMap(n => ['P.' + n, 'N.' + n]), zone: { type: 'body', angle: 180 }, tags: bTags });
  return [front, back];
}
const nm = (pair, n) => pair ? n : 'P.' + n;
function bodySeams(fPair, bPair, sideEnd = 'SW', fId = 'front', bId = 'back') {
  const list = [
    S('shoulder', [fId, nm(fPair, 'SNP'), nm(fPair, 'SP')], [bId, nm(bPair, 'SNP'), nm(bPair, 'SP')]),
    S('side', [fId, nm(fPair, 'UA'), nm(fPair, sideEnd)], [bId, nm(bPair, 'UA'), nm(bPair, sideEnd)]),
  ];
  if (bPair) list.push(S('cb', [bId, 'CBN', 'CBB'], [bId, 'CBN', 'CBB', 'mirror'], false));
  return list;
}
function sleeveSeams(f, b, fp, bp) {
  return [
    S('armhole', ['sleeve', 'CT', 'FU'], [f, nm(fp, 'SP'), nm(fp, 'UA')]),
    S('armhole', ['sleeve', 'CT', 'BU'], [b, nm(bp, 'SP'), nm(bp, 'UA')]),
    S('sleeve', ['sleeve', 'FU', 'FW'], ['sleeve', 'BU', 'BW']),
  ];
}
function sleevePiece(sys, t, M, p) {
  const type = p.sleeveType || 'long';
  const len = type === 'short' ? Math.min(p.sleeve ?? 22, 30) : type === 'cap' ? Math.min(p.sleeve ?? 8, 12) : type === 'puff' ? Math.min(p.sleeve ?? 24, 60) : (p.sleeve ?? 58);
  const sl = buildSleeve(sys, t, M, { ...p, length: len, sleeveType: type });
  return makePiece({ id: 'sleeve', zh: type === 'puff' ? '泡泡袖' : '袖片', en: 'Sleeve', pts: sl.pts, pair: true, zone: { type: 'arm' }, tags: [['cuff', 'FW', 'BW']] });
}
function collarPiece(type, t, p, fPair) {
  const fn = t.frontNeck - (fPair ? 0 : 0), bn = t.backNeck;
  if (type === 'shirt') {
    const pc = makePiece({ id: 'collar', zh: '衬衫翻领', en: 'Shirt Collar', pts: symFull(shirtCollar(fn, bn, p.collar ?? 3.2, p.collarFall ?? 4.5)), symmetric: true, zone: { type: 'neck' }, grain: 90, tags: [['neckline', 'P.FT', 'N.FT']] });
    pc.fold = { a: { x: -50, y: p.collar ?? 3.2 }, b: { x: 50, y: p.collar ?? 3.2 } };
    return pc;
  }
  return makePiece({ id: 'collar', zh: '立领', en: 'Band Collar', pts: symFull(bandCollar(fn, bn, p.collar ?? 3.5)), symmetric: true, zone: { type: 'neck' }, grain: 90, tags: [['neckline', 'P.FT', 'N.FT']] });
}
function collarSeams(fPair) {
  return fPair
    ? [S('collar', ['collar', 'P.FB', 'P.S'], ['front', 'CFN', 'SNP']), S('collar', ['collar', 'P.S', 'N.S'], ['back', 'P.SNP', 'N.SNP'], false)]
    : [S('collar', ['collar', 'P.FB', 'P.S'], ['front', 'CFN', 'P.SNP']), S('collar', ['collar', 'P.S', 'N.S'], ['back', 'P.SNP', 'N.SNP'], false)];
}
function buttons(t, lm, p, n, from, to, color, scale = 1) {
  const ys = []; if (n <= 1) ys.push(from); else for (let i = 0; i < n; i++) ys.push(from + (to - from) * i / (n - 1));
  return ys;
}
// 半身裙拼装
function skirtPieces(sys, M, lm, p, { idF = 'skirtF', idB = 'skirtB', pencil = false } = {}) {
  const f = buildSkirt(sys, M, lm, p), b = buildSkirt(sys, M, lm, p, true);
  equalizeEdge(f.half, b.half, 'SW', 'SH', 'SH', { x: 0, y: 1 });   // 前后侧缝等长
  const fd = f.half.filter(q => /a$/.test(q.name || '') && q.name !== 'CBW').map(q => q.name);
  const bd = b.half.filter(q => /a$/.test(q.name || '')).map(q => q.name);
  const front = makePiece({ id: idF, zh: '前裙片', en: 'Skirt Front', pts: symFull(f.half), symmetric: true, darts: fd.flatMap(n => ['P.' + n, 'N.' + n]), zone: { type: 'body', angle: 0 }, tags: [['hem', 'P.SH', 'N.SH'], ['waist', 'P.SW', 'N.SW']] });
  let back;
  if (pencil) back = makePiece({ id: idB, zh: '后裙片', en: 'Skirt Back', pts: pencilBack(b.half, p), pair: true, darts: bd, zone: { type: 'body', angle: 180 }, tags: [['hem', 'SH', 'CBH'], ['waist', 'CBW', 'SW']] });
  else back = makePiece({ id: idB, zh: '后裙片', en: 'Skirt Back', pts: symFull(b.half), symmetric: true, darts: bd.flatMap(n => ['P.' + n, 'N.' + n]), zone: { type: 'body', angle: 180 }, tags: [['hem', 'P.SH', 'N.SH'], ['waist', 'P.SW', 'N.SW']] });
  const seams = [S('side', [idF, 'P.SW', 'P.SH'], [idB, pencil ? 'SW' : 'P.SW', pencil ? 'SH' : 'P.SH'])];
  if (pencil) seams.push(S('cb', [idB, 'CBW', 'VT'], [idB, 'CBW', 'VT', 'mirror'], false));
  return { pieces: [front, back], seams, formulas: f.formulas };
}
// 多片裙拼装（n = 8：前中、前侧、侧、后侧、后中）
function gorePieces(M, lm, p) {
  const g = buildGores(M, lm, p);
  const pieces = [], seams = [];
  const tagsP = [['hem', 'BR', 'BL'], ['waist', 'TL', 'TR']];
  pieces.push(makePiece({ id: 'g0', zh: '前中片', en: 'CF Gore', pts: g.pts, symmetric: true, zone: { type: 'body', angle: 0 }, tags: tagsP }));
  pieces.push(makePiece({ id: 'g1', zh: '前侧片', en: 'Side Front Gore', pts: g.pts, pair: true, zone: { type: 'body', angle: 45 }, tags: tagsP }));
  pieces.push(makePiece({ id: 'g2', zh: '侧片', en: 'Side Gore', pts: g.pts, pair: true, zone: { type: 'body', angle: 90 }, tags: tagsP }));
  pieces.push(makePiece({ id: 'g3', zh: '后侧片', en: 'Side Back Gore', pts: g.pts, pair: true, zone: { type: 'body', angle: 135 }, tags: tagsP }));
  pieces.push(makePiece({ id: 'g4', zh: '后中片', en: 'CB Gore', pts: g.pts, symmetric: true, zone: { type: 'body', angle: 180 }, tags: tagsP }));
  seams.push(S('side', ['g0', 'TR', 'BR'], ['g1', 'TL', 'BL']), S('side', ['g1', 'TR', 'BR'], ['g2', 'TL', 'BL']), S('side', ['g2', 'TR', 'BR'], ['g3', 'TR', 'BR']), S('side', ['g3', 'TL', 'BL'], ['g4', 'TR', 'BR']));
  return { pieces, seams };
}
// 裤子拼装
function pantsPieces(sys, M, lm, p) {
  const f = buildPants(sys, M, lm, p), b = buildPants(sys, M, lm, p, true);
  equalizeEdge(f.pts, b.pts, 'SW', 'SHem', 'SW', { x: 0, y: -1 });   // 前后侧缝等长（较长一片侧腰点下落）
  // 下裆：后片比前片短 0.7 cm（缝时把后片拔开）；多出来的差值靠抬高后裆点消掉
  for (let it = 0; it < 5 && f.pts.some(q => q.name === 'IHem'); it++) {
    const d = namedLen(f.pts, 'CP', 'IHem') - namedLen(b.pts, 'CP', 'IHem') - 0.7;
    if (Math.abs(d) < 0.05) break;
    nudge(b.pts, 'CP', 0, d);
  }
  const short = !f.pts.some(q => q.name === 'IK');
  const fd = ['WDa', 'WDa2'].filter(n => f.pts.some(q => q.name === n)), bd = ['WDa', 'WDa2'].filter(n => b.pts.some(q => q.name === n));
  const pieces = [makePiece({ id: 'front', zh: '前裤片', en: 'Trouser Front', pts: f.pts, pair: true, darts: fd, zone: { type: 'leg', angle: 0 }, tags: [['hem', 'SHem', 'IHem'], ['waist', 'CFW', 'SW']] })];
  const seams = [S('inseam', ['front', 'CP', 'IHem'], ['back', 'CP', 'IHem']), S('crotch', ['front', 'CP', 'CFW'], ['front', 'CP', 'CFW', 'mirror'], false)];
  if (p.yoke) {
    const cb = b.pts.find(q => q.name === 'CBW'), sw = b.pts.find(q => q.name === 'SW');
    const parts = splitPoly(b.pts, { x: cb.x - 3, y: cb.y - 8 }, { x: sw.x + 3, y: sw.y - 4 }, 'YC', 'YS');
    if (parts) {
      const [yoke, leg] = parts[0].some(q => q.name === 'CBW') ? parts : [parts[1], parts[0]];
      // 切点命名：靠侧缝的叫 YS，靠后中的叫 YC
      const k1 = yoke.find(q => q.name === 'YC'), k2 = yoke.find(q => q.name === 'YS');
      if (Math.hypot(k1.x - sw.x, k1.y - sw.y) < Math.hypot(k2.x - sw.x, k2.y - sw.y)) for (const arr of [yoke, leg]) for (const q of arr) { if (q.name === 'YC') q.name = 'YS'; else if (q.name === 'YS') q.name = 'YC'; }
      const ysLen = namedLen(yoke, 'SW', 'YS');
      const fpts = insertAt(f.pts, 'SW', 'SHem', ysLen, 'FY');
      pieces[0] = makePiece({ id: 'front', zh: '前裤片', en: 'Trouser Front', pts: fpts, pair: true, darts: fd, zone: { type: 'leg', angle: 0 }, tags: [['hem', 'SHem', 'IHem'], ['waist', 'CFW', 'SW']] });
      pieces.push(makePiece({ id: 'yoke', zh: '后育克', en: 'Back Yoke', pts: yoke, pair: true, zone: { type: 'leg', angle: 180 }, tags: [['waist', 'CBW', 'SW']] }));
      pieces.push(makePiece({ id: 'back', zh: '后裤片', en: 'Trouser Back', pts: leg, pair: true, zone: { type: 'leg', angle: 180 }, tags: [['hem', 'SHem', 'IHem']] }));
      seams.push(S('side', ['front', 'SW', 'FY'], ['yoke', 'SW', 'YS']), S('side', ['front', 'FY', 'SHem'], ['back', 'YS', 'SHem']),
        S('waist', ['yoke', 'YC', 'YS'], ['back', 'YC', 'YS']),
        S('crotch', ['back', 'CP', 'YC'], ['back', 'CP', 'YC', 'mirror'], false), S('crotch', ['yoke', 'YC', 'CBW'], ['yoke', 'YC', 'CBW', 'mirror'], false));
      return { pieces, seams, formulas: f.formulas };
    }
  }
  pieces.push(makePiece({ id: 'back', zh: '后裤片', en: 'Trouser Back', pts: b.pts, pair: true, darts: bd, zone: { type: 'leg', angle: 180 }, tags: [['hem', 'SHem', 'IHem'], ['waist', 'CBW', 'SW']] }));
  seams.push(S('side', ['front', 'SW', 'SHem'], ['back', 'SW', 'SHem']), S('crotch', ['back', 'CP', 'CBW'], ['back', 'CP', 'CBW', 'mirror'], false));
  if (short) { /* 短裤内缝较短，照常缝合 */ }
  return { pieces, seams, formulas: f.formulas };
}

// ======================================================================
const fem = 'female', male = 'male';
export const CATS = [['block', '原型'], ['dress', '连衣裙'], ['skirt', '半身裙'], ['pants', '裤装'], ['top', '上衣 · 外套'], ['men', '男装']];
export const GARMENTS = [
  // ---------------- 原型 ----------------
  { id: 'bodice', cat: 'block', zh: '女装上衣原型', en: 'Bodice Block', gender: fem, fabric: 'muslin', desc: '按所选体系绘制的合体原型：胸省、腰省、后肩省',
    params: [...FIT(), ...NECK(), ...SHOULDER(), ...ARM(), ...DART()],
    draft(M, lm, p, sys) {
      const t = buildTorso(sys, M, lm, { ...p, hemY: lm.yWaist }, fem);
      return { ...assemble(torsoPieces(t, p), bodySeams(false, false)), formulas: t.F.formulas };
    } },
  // ---------------- 连衣裙 ----------------
  { id: 'dress', cat: 'dress', zh: '腰线连衣裙', en: 'Waist-seam Dress', gender: fem, fabric: 'satin', desc: '合体上身 + 喇叭裙，腰线分割，无袖',
    params: [...SKIRT(62, 14, [3, 6]), ...FIT(ease('bust', -3), 3, 6), ...NECK(4, 2), ...SHOULDER(-2.5), ...ARM(-1), ...DART()],
    draft(M, lm, p, sys) {
      const t = buildTorso(sys, M, lm, { ...p, hemY: lm.yWaist }, fem);
      const [bf, bb] = torsoPieces(t, p, { fId: 'bodiceF', bId: 'bodiceB', fZh: '上身前片', bZh: '上身后片' });
      const sk = skirtPieces(sys, M, lm, { ...p, skirtDartK: (p.skirtDartK ?? 1) * 0.7 });
      return matchWaist({ ...assemble([bf, bb, ...sk.pieces], [...bodySeams(false, false, 'SW', 'bodiceF', 'bodiceB'), ...sk.seams,
        S('waist', ['bodiceF', 'P.SW', 'N.SW'], ['skirtF', 'P.SW', 'N.SW'], false), S('waist', ['bodiceB', 'P.SW', 'N.SW'], ['skirtB', 'P.SW', 'N.SW'], false)]), formulas: [...t.F.formulas, ...sk.formulas] });
    } },
  { id: 'princess', cat: 'dress', zh: '公主线连衣裙', en: 'Princess-line Dress', gender: fem, fabric: 'crepe', desc: '袖窿公主线，前后各 4 片，无腰线、收腰放摆',
    params: [...LEN('衣长（腰下）', 60, 20, 110), L('公主线摆量', 'princessFlare', 4, 0, 16), ...FIT(ease('bust', -2), 4, 6), ...NECK(3, 1.5), ...SHOULDER(-2), ...ARM(-0.5)],
    draft(M, lm, p, sys) {
      const o = { ...p, hemY: lm.yWaist - p.length, dartLoc: 'armhole', waistDart: false, backShoulderDart: false, sideShape: 1, flare: (p.princessFlare || 0) * 0.6 };
      const t = buildTorso(sys, M, lm, o, fem);
      const pf = princessSplit(t, lm, o, 'f'), pb = princessSplit(t, lm, o, 'b');
      const pieces = [
        makePiece({ id: 'cf', zh: '前中片', en: 'Centre Front', pts: symFull(pf.center), symmetric: true, zone: { type: 'body', angle: 0 }, tags: [['hem', 'P.PH', 'N.PH'], ['neckline', 'P.SNP', 'N.SNP']] }),
        makePiece({ id: 'sf', zh: '前侧片', en: 'Side Front', pts: pf.side, pair: true, zone: { type: 'body', angle: 0 }, tags: [['hem', 'SH', 'PH']] }),
        makePiece({ id: 'cb', zh: '后中片', en: 'Centre Back', pts: symFull(pb.center), symmetric: true, zone: { type: 'body', angle: 180 }, tags: [['hem', 'P.PH', 'N.PH'], ['neckline', 'P.SNP', 'N.SNP']] }),
        makePiece({ id: 'sb', zh: '后侧片', en: 'Side Back', pts: pb.side, pair: true, zone: { type: 'body', angle: 180 }, tags: [['hem', 'SH', 'PH']] }),
      ];
      return { ...assemble(pieces, [
        S('shoulder', ['cf', 'P.SNP', 'P.SP'], ['cb', 'P.SNP', 'P.SP']),
        S('princess', ['cf', 'P.PU', 'P.PH'], ['sf', 'PU', 'PH']), S('princess', ['cb', 'P.PU', 'P.PH'], ['sb', 'PU', 'PH']),
        S('side', ['sf', 'UA', 'SH'], ['sb', 'UA', 'SH']),
      ]), formulas: t.F.formulas };
    } },
  { id: 'shirtdress', cat: 'dress', zh: '衬衫裙', en: 'Shirt Dress', gender: fem, fabric: 'poplin', desc: '衬衫式上身（翻领、门襟、短袖）+ A 字裙',
    params: [...SKIRT(60, 10, [4, 8]), ...FIT(ease('bust', 2), 6, 8), ...FRONT(1.5), ...COLLAR('shirt', 3), ...SLEEVE('short', 22, 30, 1), ...NECK(), ...SHOULDER(), ...ARM(1), ...DART('side')],
    draft(M, lm, p, sys) {
      const t = buildTorso(sys, M, lm, { ...p, hemY: lm.yWaist }, fem);
      const [bf, bb] = torsoPieces(t, p, { fPair: true, fId: 'front', bId: 'back', fZh: '上身前片', bZh: '上身后片' });
      bf.overInst = 'main'; bf.closure = buttons(t, lm, p, 4, t.front[0].y - 1.5, lm.yWaist + 2);
      const sk = skirtPieces(sys, M, lm, { ...p, skirtDartK: (p.skirtDartK ?? 1) * 0.6 });
      const pieces = [bf, bb, ...sk.pieces, sleevePiece(sys, t, M, p)];
      const seams = [...bodySeams(true, false), ...sk.seams, ...sleeveSeams('front', 'back', true, false),
        S('waist', ['front', 'SW', 'CFB'], ['skirtF', 'P.SW', 'CFW'], true), S('waist', ['back', 'P.SW', 'N.SW'], ['skirtB', 'P.SW', 'N.SW'], false)];
      if (p.collarType !== 'none') { pieces.push(collarPiece(p.collarType, t, p, true)); seams.push(...collarSeams(true)); }
      const out = assemble(pieces, seams);
      out.trims = bf.closure.map(y => ({ type: 'button', piece: 'front', inst: 'main', x: 0, y, scale: 0.8, color: '#f5f1ea' }));
      return matchWaist({ ...out, formulas: t.F.formulas });
    } },
  { id: 'slip', cat: 'dress', zh: '吊带裙', en: 'Slip Dress', gender: fem, fabric: 'satin', desc: '细肩带、V 领、斜裁感的长吊带裙',
    params: [...LEN('裙长（腰下）', 70, 20, 110), ...HEM(10), ...FIT(ease('bust', -2), 8, 8), L('前 V 深（BP 上）', 'vDepth', 3, -4, 10), L('肩带宽', 'strapW', 1.2, 0.6, 4, 0.1)],
    draft(M, lm, p, sys) {
      const t = buildTorso(sys, M, lm, { ...p, hemY: lm.yWaist - p.length, bustDart: false, waistDart: false }, fem);
      const cut = (pts, front) => {
        const iUA = pts.findIndex(q => q.name === 'UA'), UA = pts[iUA], SNP = pts.find(q => q.name === 'SNP');
        const sw = p.strapW ?? 1.2, bx = front ? t.BP.x : SNP.x + 2;
        const topY = front ? t.BP.y + (p.vDepth ?? 3) : t.yBL + 2;
        const ua2 = { x: UA.x, y: UA.y - 1.5 };
        const head = [{ x: 0, y: topY, name: front ? 'CFN' : 'CBN' }, { x: bx - sw, y: topY + (front ? 5 : 3) }, { x: SNP.x + 1.2, y: SNP.y - 0.4, name: 'SNP' }, { x: SNP.x + 1.2 + sw, y: SNP.y - 0.6, name: 'SP' }, { x: bx + sw * 0.8, y: topY + (front ? 4.5 : 3) }, { x: (bx + ua2.x) / 2 + 1, y: ua2.y + 1.5 }, { ...ua2, name: 'UA' }];
        const rest = pts.slice(iUA + 1).filter(q => q.y < ua2.y - 0.3);
        return [...head, ...rest].map(q => ({ ...q, name: q.name && /^BD/.test(q.name) ? undefined : q.name }));
      };
      const f = cut(t.front, true), b = cut(t.back, false);
      const pieces = [
        makePiece({ id: 'front', zh: '前片', en: 'Front', pts: symFull(f), symmetric: true, zone: { type: 'body', angle: 0 }, tags: [['hem', 'P.SH', 'N.SH']] }),
        makePiece({ id: 'back', zh: '后片', en: 'Back', pts: symFull(b), symmetric: true, zone: { type: 'body', angle: 180 }, tags: [['hem', 'P.SH', 'N.SH']] }),
      ];
      return matchWaist({ ...assemble(pieces, bodySeams(false, false, 'SH')), formulas: t.F.formulas });
    } },
  { id: 'qipao', cat: 'dress', zh: '旗袍', en: 'Qipao', gender: fem, fabric: 'jacquard', desc: '立领、合体收腰、两侧开衩、盖袖',
    params: [...LEN('衣长（腰下）', 78, 40, 95), L('开衩高（下摆上）', 'slit', 26, 0, 60), ...FIT(ease('bust', -4), 4, 4), ...COLLAR('band', 4), ...SLEEVE('cap', 9, 30, 0.8), ...NECK(), ...SHOULDER(-1), ...ARM(-1), ...DART('side')],
    draft(M, lm, p, sys) {
      const t = buildTorso(sys, M, lm, { ...p, hemY: lm.yWaist - p.length, waistDart: false, sideShape: 1.15, flare: -1.5 }, fem);
      const [f, b] = torsoPieces(t, p);
      const pieces = [f, b], seams = bodySeams(false, false, t.front.some(q => q.name === 'SLT') ? 'SLT' : 'SH');
      if (p.sleeveType !== 'none') { pieces.push(sleevePiece(sys, t, M, p)); seams.push(...sleeveSeams('front', 'back', false, false)); }
      if (p.collarType !== 'none') { pieces.push(collarPiece('band', t, p, false)); seams.push(...collarSeams(false)); }
      return { ...assemble(pieces, seams), formulas: t.F.formulas };
    } },
  // ---------------- 半身裙 ----------------
  { id: 'skirt', cat: 'skirt', zh: 'A 字裙', en: 'A-line Skirt', gender: fem, fabric: 'crepe', desc: '按体系的裙原型，可调裙长、下摆展开、腰省',
    params: [...SKIRT(58, 8)],
    draft(M, lm, p, sys) { const s = skirtPieces(sys, M, lm, p, { idF: 'front', idB: 'back' }); return { ...assemble(s.pieces, s.seams), formulas: s.formulas }; } },
  { id: 'pencil', cat: 'skirt', zh: '铅笔裙', en: 'Pencil Skirt', gender: fem, fabric: 'wool', desc: '下摆收窄、后中破缝开衩',
    params: [...SKIRT(60, -3, [2, 3]), L('开衩长', 'vent', 16, 0, 30)],
    draft(M, lm, p, sys) { const s = skirtPieces(sys, M, lm, p, { idF: 'front', idB: 'back', pencil: true }); return { ...assemble(s.pieces, s.seams), formulas: s.formulas }; } },
  { id: 'pleated', cat: 'skirt', zh: '百褶裙', en: 'Pleated Skirt', gender: fem, fabric: 'crepe', desc: '腰部压线的倒褶，下摆自然打开',
    params: [L('裙长', 'length', 60, 30, 110), L('每片褶数（半边）', 'pleats', 4, 2, 8, 1), L('褶量', 'pleatDepth', 3.5, 1.5, 10), L('压线长', 'pleatLen', 13, 4, 20), L('腰围放松量', 'waistEase', 2, 0, 8), L('臀围放松量', 'hipEase', 6, 2, 16)],
    draft(M, lm, p, sys) {
      const f = buildSkirt(sys, M, lm, p), b = buildSkirt(sys, M, lm, p, true);
      const pieces = [
        makePiece({ id: 'front', zh: '前裙片', en: 'Pleated Front', pts: symFull(f.half), symmetric: true, darts: f.pleatNames.flatMap(n => ['P.' + n, 'N.' + n]), zone: { type: 'body', angle: 0 }, tags: [['hem', 'P.SH', 'N.SH']] }),
        makePiece({ id: 'back', zh: '后裙片', en: 'Pleated Back', pts: symFull(b.half), symmetric: true, darts: b.pleatNames.flatMap(n => ['P.' + n, 'N.' + n]), zone: { type: 'body', angle: 180 }, tags: [['hem', 'P.SH', 'N.SH']] }),
      ];
      return { ...assemble(pieces, [S('side', ['front', 'P.SW', 'P.SH'], ['back', 'P.SW', 'P.SH'])]), formulas: f.formulas };
    } },
  { id: 'mermaid', cat: 'skirt', zh: '鱼尾裙', en: 'Mermaid Skirt', gender: fem, fabric: 'satin', desc: '8 片分割，合体到膝，下摆鱼尾展开',
    params: [L('裙长', 'length', 85, 50, 120), L('鱼尾起点（腰下）', 'flareFrom', 50, 30, 80), L('鱼尾摆量（每片单边）', 'flare', 9, 2, 24), L('腰围放松量', 'waistEase', 2, 0, 8), L('臀围放松量', 'hipEase', 3, 0, 10)],
    draft(M, lm, p) { const g = gorePieces(M, lm, { ...p, gores: 8, mermaid: true }); return assemble(g.pieces, g.seams); } },
  { id: 'circle', cat: 'skirt', zh: '太阳裙', en: 'Circle Skirt', gender: fem, fabric: 'chiffon', desc: '整圆裙，8 片扇形拼合',
    params: [L('裙长', 'length', 55, 30, 100), L('腰围放松量', 'waistEase', 2, 0, 8)],
    draft(M, lm, p) { const g = gorePieces(M, lm, { ...p, gores: 8, circle: 1 }); return assemble(g.pieces, g.seams); } },
  // ---------------- 裤装 ----------------
  { id: 'pants', cat: 'pants', zh: '女裤基础版', en: 'Basic Trousers (W)', gender: fem, fabric: 'crepe', desc: '直筒裤：前后各一省，按体系的裆宽公式',
    params: [...PANTS()], draft(M, lm, p, sys) { const r = pantsPieces(sys, M, lm, p); return { ...assemble(r.pieces, r.seams), formulas: r.formulas }; } },
  { id: 'wideleg', cat: 'pants', zh: '阔腿裤', en: 'Wide-leg Trousers', gender: fem, fabric: 'crepe', desc: '高腰、宽松裤腿，脚口很大',
    params: [...PANTS({ knee: 62, hem: 70, hip: 10 })], draft(M, lm, p, sys) { const r = pantsPieces(sys, M, lm, p); return { ...assemble(r.pieces, r.seams), formulas: r.formulas }; } },
  { id: 'tapered', cat: 'pants', zh: '锥形裤', en: 'Tapered Trousers', gender: fem, fabric: 'wool', desc: '臀部宽松、裤脚收窄、九分长',
    params: [...PANTS({ knee: 40, hem: 32, hip: 10, length: lm => Math.round(lm.yWaist - lm.yAnkle - 6) })], draft(M, lm, p, sys) { const r = pantsPieces(sys, M, lm, p); return { ...assemble(r.pieces, r.seams), formulas: r.formulas }; } },
  { id: 'shorts', cat: 'pants', zh: '短裤', en: 'Shorts', gender: fem, fabric: 'linen', desc: '裤长到大腿中部',
    params: [...PANTS({ length: 34, hip: 8, hem: 60 })], draft(M, lm, p, sys) { const r = pantsPieces(sys, M, lm, p); return { ...assemble(r.pieces, r.seams), formulas: r.formulas }; } },
  { id: 'jeans', cat: 'pants', zh: '牛仔裤', en: 'Jeans', gender: fem, fabric: 'denim', desc: '低腰、后育克、修身裤腿',
    params: [...PANTS({ knee: 38, hem: 34, hip: 3, low: 4 })], draft(M, lm, p, sys) { const r = pantsPieces(sys, M, lm, { ...p, yoke: true }); const out = assemble(r.pieces, r.seams); out.trims = [{ type: 'stud', piece: 'front', inst: 'main', x: 4, y: lm.yWaist - (p.lowRise || 0) - 3, scale: 0.9 }, { type: 'stud', piece: 'front', inst: 'mirror', x: 4, y: lm.yWaist - (p.lowRise || 0) - 3, scale: 0.9 }]; return { ...out, formulas: r.formulas }; } },
  // ---------------- 上衣 · 外套 ----------------
  { id: 'blouse', cat: 'top', zh: '女衬衫', en: 'Blouse', gender: fem, fabric: 'crepe', desc: '可换领型（立领/翻领/无领）与袖型（长袖/短袖/泡泡袖）',
    params: [...LEN('衣长（腰下）', 18, 0, 40), ...HEM(2, true), ...FIT(ease('bust', 2), 10, 8), ...FRONT(1.5), ...COLLAR('shirt', 3), ...SLEEVE('puff', lm => Math.round((lm.SL ?? lm.H * 0.316) + 3), 24, 1), ...NECK(), ...SHOULDER(), ...ARM(1), ...DART('side', false)],
    draft(M, lm, p, sys) {
      const t = buildTorso(sys, M, lm, torsoOpts(lm, p, { ext: p.ext, sideShape: 0.6 }), fem);
      const [f, b] = torsoPieces(t, p, { fPair: true });
      f.overInst = 'main'; f.closure = buttons(t, lm, p, 5, t.front[0].y - 1.5, lm.yWaist - p.length + 6);
      const pieces = [f, b, sleevePiece(sys, t, M, p)];
      const seams = [...bodySeams(true, false, 'SH'), ...sleeveSeams('front', 'back', true, false)];
      if (p.collarType !== 'none') { pieces.push(collarPiece(p.collarType, t, p, true)); seams.push(...collarSeams(true)); }
      const out = assemble(pieces, seams); out.trims = f.closure.map(y => ({ type: 'button', piece: 'front', inst: 'main', x: 0, y, scale: 0.7, color: '#f5f1ea' }));
      return { ...out, formulas: t.F.formulas };
    } },
  { id: 'jacket', cat: 'top', zh: '女外套基础版', en: 'Basic Jacket (W)', gender: fem, fabric: 'wool', desc: '无领一粒扣，侧胸省，合体弯袖',
    params: [...LEN('衣长（腰下）', 16, 0, 50), ...FIT(ease('bust', 4), 10, 10), ...FRONT(2.5), ...SLEEVE('elbow', lm => Math.round((lm.SL ?? lm.H * 0.316) + 3.5), 26, 3.5), ...NECK(), ...SHOULDER(0.8, 0.6), ...ARM(1.5), ...DART('side', false)],
    draft(M, lm, p, sys) {
      const t = buildTorso(sys, M, lm, torsoOpts(lm, p, { ext: p.ext, sideShape: 0.75 }), fem);
      const [f, b] = torsoPieces(t, p, { fPair: true });
      f.overInst = 'mirror'; f.closure = [lm.yWaist - 1];
      const out = assemble([f, b, sleevePiece(sys, t, M, p)], [...bodySeams(true, false, 'SH'), ...sleeveSeams('front', 'back', true, false)]);
      out.trims = [{ type: 'button', piece: 'front', inst: 'mirror', x: 0, y: lm.yWaist - 1, scale: 1.2 }];
      return { ...out, formulas: t.F.formulas };
    } },
  { id: 'blazer', cat: 'top', zh: '驳领西装（女）', en: 'Notched-lapel Blazer', gender: fem, fabric: 'wool', desc: '平驳头、两粒扣、合体弯袖',
    params: [...LEN('衣长（腰下）', 20, 5, 50), ...FIT(ease('bust', 4), 10, 10), ...FRONT(2.5), ...LAPEL(6), ...SLEEVE('elbow', lm => Math.round((lm.SL ?? lm.H * 0.316) + 3.5), 26, 3.5), ...SHOULDER(1, 1), ...ARM(1.5), ...DART('side', false)],
    draft(M, lm, p, sys) { return lapelGarment(sys, M, lm, p, fem); } },
  { id: 'trench', cat: 'top', zh: '风衣', en: 'Trench Coat', gender: fem, fabric: 'poplin', desc: '双排扣、衬衫翻领、长及膝下',
    params: [...LEN('衣长（腰下）', 60, 30, 90), ...HEM(6), ...FIT(ease('bust', 12), 22, 14), ...FRONT(8), ...COLLAR('shirt', 3.5), ...SLEEVE('long', lm => Math.round((lm.SL ?? lm.H * 0.316) + 6), 30, 3), ...SHOULDER(1.5, 0.8), ...ARM(3), ...DART('side', false)],
    draft(M, lm, p, sys) {
      const t = buildTorso(sys, M, lm, torsoOpts(lm, p, { ext: p.ext, sideShape: 0.3 }), fem);
      const [f, b] = torsoPieces(t, p, { fPair: true });
      f.overInst = 'mirror';
      const top = t.front[0].y - 3, ys = [top, top - 11, top - 22, lm.yWaist - 4];
      f.closure = ys;
      const pieces = [f, b, sleevePiece(sys, t, M, p)], seams = [...bodySeams(true, false, 'SH'), ...sleeveSeams('front', 'back', true, false)];
      if (p.collarType !== 'none') { pieces.push(collarPiece(p.collarType, t, p, true)); seams.push(...collarSeams(true)); }
      const out = assemble(pieces, seams);
      out.trims = ys.flatMap(y => [{ type: 'button', piece: 'front', inst: 'mirror', x: 0, y, scale: 1.2, color: '#3a2a22' }, { type: 'button', piece: 'front', inst: 'mirror', x: p.ext * 1.3, y, scale: 1.2, color: '#3a2a22' }]);
      return { ...out, formulas: t.F.formulas };
    } },
  { id: 'coat', cat: 'top', zh: '驳领大衣', en: 'Lapel Coat', gender: fem, fabric: 'wool', desc: '长款驳领大衣，宽松一粒扣',
    params: [...LEN('衣长（腰下）', 55, 25, 85), ...HEM(4), ...FIT(ease('bust', 14), 24, 16), ...FRONT(4), ...LAPEL(3), ...SLEEVE('long', lm => Math.round((lm.SL ?? lm.H * 0.316) + 6), 32, 3), ...SHOULDER(2, 0.8), ...ARM(3.5), ...DART('side', false)],
    draft(M, lm, p, sys) { return lapelGarment(sys, M, lm, p, fem, 1); } },
  // ---------------- 男装 ----------------
  { id: 'shirt', cat: 'men', zh: '男衬衫', en: "Men's Shirt", gender: male, fabric: 'poplin', desc: '立领或衬衫翻领、门襟、圆摆，一片长袖',
    params: [...LEN('衣长（腰下）', 26, 10, 45), ...HEM(0, true), ...FIT(20, 18, 12), ...FRONT(1.75), ...COLLAR('band', 3.5), ...SLEEVE('long', lm => Math.round((lm.SL ?? lm.H * 0.316) + 5), 25, 0.6), ...NECK(), ...SHOULDER(1), ...ARM(1.5)],
    draft(M, lm, p, sys) {
      const t = buildTorso(sys, M, lm, torsoOpts(lm, p, { ext: p.ext, sideShape: 0.3 }), male);
      const [f, b] = torsoPieces(t, p, { fPair: true });
      f.overInst = 'main';
      const ys = []; for (let y = t.front[0].y - 1.5; y > lm.yWaist - p.length + 7; y -= 9.5) ys.push(y);
      f.closure = ys;
      const pieces = [f, b, sleevePiece(sys, t, M, p)], seams = [...bodySeams(true, false, 'SH'), ...sleeveSeams('front', 'back', true, false)];
      if (p.collarType !== 'none') { pieces.push(collarPiece(p.collarType, t, p, true)); seams.push(...collarSeams(true)); }
      const out = assemble(pieces, seams); out.trims = ys.map(y => ({ type: 'button', piece: 'front', inst: 'main', x: 0, y, scale: 0.8, color: '#f5f1ea' }));
      return { ...out, formulas: t.F.formulas };
    } },
  { id: 'suit', cat: 'men', zh: '男西装', en: "Men's Suit Jacket", gender: male, fabric: 'wool', desc: '平驳头两粒扣、后中破缝收腰、合体弯袖',
    params: [...LEN('衣长（腰下）', 30, 15, 45), ...FIT(16, 12, 10), ...FRONT(2), ...LAPEL(6), ...SLEEVE('elbow', lm => Math.round((lm.SL ?? lm.H * 0.316) + 4), 28, 3.5), ...SHOULDER(1.2, 1.2), ...ARM(1.5)],
    draft(M, lm, p, sys) { return lapelGarment(sys, M, lm, { ...p, backCB: true }, male); } },
  { id: 'trousers', cat: 'men', zh: '男西裤', en: "Men's Trousers", gender: male, fabric: 'wool', desc: '直筒西裤：前片一褶省、后片一省',
    params: [...PANTS({ length: lm => Math.round(lm.yWaist - lm.yAnkle - 0.5), knee: 46, hem: 42, hip: 8 })], draft(M, lm, p, sys) { const r = pantsPieces(sys, M, lm, p); return { ...assemble(r.pieces, r.seams), formulas: r.formulas }; } },
  { id: 'hoodie', cat: 'men', zh: '连帽卫衣', en: 'Hoodie', gender: male, fabric: 'fleece', desc: '落肩宽松版、两片帽、袋鼠兜',
    params: [...LEN('衣长（腰下）', 20, 5, 40), ...FIT(26, 26, 20), ...SLEEVE('long', lm => Math.round((lm.SL ?? lm.H * 0.316) + 1), 24, 0.4), ...grp('帽子', [L('帽高', 'hoodH', 34, 28, 42), L('帽深', 'hoodD', 26, 20, 32)]), ...NECK(1, 1)],
    draft(M, lm, p, sys) {
      const t = buildTorso(sys, M, lm, torsoOpts(lm, p, { shoulderAdd: 4, dropShoulder: true, armholeDrop: 3.5, sideShape: 0 }), male);
      const hood = draftHood(t.frontNeck, t.backNeck, { height: p.hoodH, depth: p.hoodD });
      const [f, b] = torsoPieces(t, p);
      const pieces = [f, b, sleevePiece(sys, t, M, { ...p, capAdj: -6 }), makePiece({ id: 'hood', zh: '帽片', en: 'Hood', pts: hood, pair: true, zone: { type: 'head' }, tags: [['neckline', 'HT', 'HFm']] })];
      const out = assemble(pieces, [...bodySeams(false, false, 'SH'), ...sleeveSeams('front', 'back', false, false),
        S('hood', ['hood', 'HF', 'HS'], ['front', 'CFN', 'P.SNP']), S('hood', ['hood', 'HS', 'HB'], ['back', 'CBN', 'P.SNP']), S('hood', ['hood', 'HB', 'HT'], ['hood', 'HB', 'HT', 'mirror'], false)]);
      out.trims = [{ type: 'kangaroo', piece: 'front', inst: 'main', x: 0, y: lm.yWaist - p.length + 12, scale: 1 }];
      return { ...out, formulas: t.F.formulas };
    } },
];

/** 在两个命名点之间、距起点 dist 处插入一个命名点 */
function insertAt(pts, a, b, dist, name) {
  const out = pts.map(q => ({ ...q }));
  let i = out.findIndex(q => q.name === a); const j = out.findIndex(q => q.name === b);
  let acc = 0;
  for (; i < j; i++) {
    const p = out[i], q = out[i + 1], L = Math.hypot(q.x - p.x, q.y - p.y);
    if (acc + L >= dist) { const t = (dist - acc) / L; out.splice(i + 1, 0, P(name, p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t)); return out; }
    acc += L;
  }
  return out;
}
/** 驳领外套（女西装 / 大衣 / 男西装） */
function lapelGarment(sys, M, lm, p, g, nBtn = 2) {
  const t = buildTorso(sys, M, lm, torsoOpts(lm, p, { ext: 0, sideShape: g === male ? 0.65 : 0.75 }), g);
  const breakY = lm.yWaist + (p.breakAbove ?? 6);
  const lap = addLapel(t.front, t, { ext: p.ext ?? 2.5, breakY, lapelW: p.lapelW ?? 8 });
  const f = makePiece({ id: 'front', zh: '前片（含驳头）', en: 'Front with Lapel', pts: lap.pts, pair: true, darts: t.darts.front, zone: { type: 'body', angle: 0 }, tags: [['hem', 'SH', 'FEB']] });
  f.fold = lap.fold; f.overInst = 'main';
  const bt = []; for (let i = 0; i < nBtn; i++) bt.push(breakY - 1.5 - i * 10);
  f.closure = bt;
  const bPair = !!p.backCB;
  const [, b] = torsoPieces(t, p, { fPair: true, bPair });
  let gl = lap.gorgeLen, half;
  for (let k = 0; k < 3; k++) { half = notchCollar(t.backNeck, gl, p.collarStand ?? 3, p.collarFall ?? 4.5); gl += lap.gorgeLen - namedLen(half, 'S', 'FB'); }
  const col = makePiece({ id: 'collar', zh: '翻领', en: 'Notched Collar', pts: symFull(half), symmetric: true, zone: { type: 'neck' }, grain: 90 });
  col.fold = { a: { x: -60, y: p.collarStand ?? 3 }, b: { x: 60, y: p.collarStand ?? 3 } };
  const seams = [
    S('shoulder', ['front', 'SNP', 'SP'], ['back', nm(bPair, 'SNP'), nm(bPair, 'SP')]),
    S('side', ['front', 'UA', 'SH'], ['back', nm(bPair, 'UA'), nm(bPair, 'SH')]),
    ...sleeveSeams('front', 'back', true, bPair),
    S('collar', ['collar', 'P.FB', 'P.S'], ['front', 'GP', 'SNP']),
  ];
  if (bPair) {
    seams.push(S('collar', ['collar', 'P.S', 'CB'], ['back', 'SNP', 'CBN']));
    seams.push(S('cb', ['back', 'CBN', 'CBW'], ['back', 'CBN', 'CBW', 'mirror'], false), S('cb', ['back', 'CBW', 'CBB'], ['back', 'CBW', 'CBB', 'mirror'], false));
  } else seams.push(S('collar', ['collar', 'P.S', 'N.S'], ['back', 'P.SNP', 'N.SNP'], false));
  const out = assemble([f, b, sleevePiece(sys, t, M, p), col], seams);
  out.trims = bt.map(y => ({ type: 'button', piece: 'front', inst: 'main', x: 0, y, scale: 1.25, color: g === male ? '#2b2522' : '#3a2a22' }));
  return { ...out, formulas: t.F.formulas };
}

/** 帽片（左侧为主：x 从面部开口往后脑递增，y 从领口向上） */
function draftHood(frontNeck, backNeck, o) {
  const nl = frontNeck + backNeck, H = o.height, Dp = o.depth;
  const pts = [P('HF', 1.5, 0), P('HS', 1.5 + frontNeck * 0.98, -1.2)];
  pts.push(...C({ x: 1.5 + frontNeck, y: -1.2 }, { x: 1.5 + nl * 0.75, y: -1.8 }, { x: 1.5 + nl * 0.95, y: -0.5 }, { x: 1.5 + nl, y: 0.5 }, 4), P('HB', 1.5 + nl, 0.5));
  pts.push(...C({ x: 1.5 + nl, y: 0.5 }, { x: Dp + 2, y: H * 0.35 }, { x: Dp + 1, y: H * 0.9 }, { x: Dp * 0.62, y: H }, 7), P('HT', Dp * 0.62, H));
  pts.push(...C({ x: Dp * 0.62, y: H }, { x: Dp * 0.3, y: H + 0.5 }, { x: 0, y: H * 0.8 }, { x: 0, y: H * 0.55 }, 5), P('HFm', 0, H * 0.55));
  return pts;
}

for (const g of GARMENTS) { const seen = new Set(); g.params = g.params.filter(p => !seen.has(p.key) && seen.add(p.key)); }
export function getGarment(id) { return GARMENTS.find(g => g.id === id) || GARMENTS[0]; }

export function defaultParams(g, lm, sys = 'bunka') {
  const o = {};
  for (const p of g.params) o[p.key] = typeof p.def === 'function' ? p.def(lm, sys) : p.def;
  return o;
}

/** 生成服型，并做 2D 排列 */
export function draftGarment(id, M, lm, params, sys = 'bunka') {
  const g = getGarment(id);
  const p = { ...defaultParams(g, lm, sys), ...params };
  const out = g.draft(M, lm, p, sys);
  matchSeams(out);   // 侧缝、公主线前后等长（下摆端修正）
  autoLayout(out.pieces, lm);
  out.trims = out.trims || [];
  out.formulas = out.formulas || [];
  return out;
}

export function autoLayout(pieces, lm) {
  let x = 0;
  for (const pc of pieces) {
    const b = bbox(pc.pts);
    let ly = 0;
    if (pc.zone.type === 'arm') ly = lm.ySP - b.maxY;
    if (pc.zone.type === 'head') ly = lm.yNeck + 6 - b.minY;
    if (pc.zone.type === 'neck') ly = lm.yNeck + 12 - b.minY;
    pc.layout = { x: x - b.minX, y: ly };
    x += b.w + 10;
  }
}
