// 版型检查：对 2D 纸样和 3D 垂坠结果做诊断，告诉玩家哪里不对、为什么，并给出一键修正
// 检查项：① 缝线两边长度差 ② 袖山吃势 ③ 局部过紧（会顶出 / 穿模）④ 布料穿进人台 ⑤ 缝线没合上 ⑥ 没缝合的衣片
import { edgeLength, edgePath, expandSeams, mirrorPartner } from '../patterns/piece.js';
import { bbox } from '../core/geom.js';
import { SEAM_NAMES } from '../export/layout.js';

const r1 = v => Math.round(v * 10) / 10;
const sname = k => { const n = (SEAM_NAMES[k] || SEAM_NAMES.custom)[0].replace(/^合|^绱|^缝/, ''); return /缝$|线$/.test(n) ? n : n + '缝'; };

/** 缝边容差：有些缝线本来就该一边长一点（吃势） */
function tolerance(kind) {
  if (kind === 'shoulder') return { min: -0.4, max: 1.3, note: '后肩可比前肩长 0.5~1 cm 作吃势' };
  if (kind === 'inseam') return { min: -0.4, max: 1.8, note: '前内缝可比后内缝长一点，缝时拉伸后片' };
  if (kind === 'collar') return { min: -0.6, max: 0.6 };
  return { min: -0.6, max: 0.6 };
}

/**
 * @param ctx { pieces, seams, G, body, params, garment, fabricId }
 * @returns issues: [{ id, level:'warn'|'info', title, detail, seamId?, pieceId?, verts?, fix?:{label, kind, ...} }]
 */
export function fitCheck(ctx) {
  const { pieces, seams, G, body } = ctx;
  const map = Object.fromEntries(pieces.map(p => [p.id, p]));
  const issues = [];
  // ---------- ① 缝线长度 ----------
  const armholes = new Map();
  for (const s of seams) {
    const A = map[s.a.piece], B = map[s.b.piece]; if (!A || !B) continue;
    const la = edgeLength(A, s.a.from, s.a.to), lb = edgeLength(B, s.b.from, s.b.to);
    if (s.kind === 'armhole') { const sl = A.zone?.type === 'arm' ? A : B; const k = sl.id; const g = armholes.get(k) || { sleeve: sl, cap: 0, arm: 0, seams: [] }; g.cap += A === sl ? la : lb; g.arm += A === sl ? lb : la; g.seams.push(s.id); armholes.set(k, g); continue; }
    const tol = tolerance(s.kind), d = lb - la; // 正值：b 边更长
    const bad = s.kind === 'shoulder' || s.kind === 'inseam' ? (d < tol.min || d > tol.max) && (-d < tol.min || -d > tol.max) : Math.abs(d) > tol.max;
    if (!bad) continue;
    const same = A === B;
    issues.push({
      id: 'len-' + s.id, level: Math.abs(d) > 2 ? 'warn' : 'info', seamId: s.id,
      title: `${sname(s.kind)}：两边差 ${r1(Math.abs(d))} cm`,
      detail: `${A.zh}${same && s.a.inst === 'mirror' ? '（另一侧）' : ''} ${r1(la)} cm ↔ ${B.zh}${same && s.b.inst === 'mirror' ? '（另一侧）' : ''} ${r1(lb)} cm。缝合时长的一边会起皱或被拉歪${tol.note ? '；' + tol.note : ''}。`,
      fix: { label: `把「${B.zh}」这条边改成 ${r1(la + (s.kind === 'shoulder' ? 0.6 : 0))} cm`, kind: 'edge', piece: B.id, from: s.b.from, to: s.b.to, target: la + (s.kind === 'shoulder' ? 0.6 : 0) },
    });
  }
  // ---------- ② 袖山吃势 ----------
  for (const [, g] of armholes) {
    const pr = ctx.params || {};
    if (pr.sleeveType === 'puff' || pr.bicepAdj > 0) continue; // 泡泡袖：抽褶量是设计，不算吃势
    const ease = g.cap - g.arm, knit = /jersey|fleece|knit/.test(ctx.fabricId || '');
    const want = pr.capEase ?? (knit ? 0.5 : 1.8);
    const lo = Math.min(want, knit ? -0.5 : 0.3) - 0.3, hi = Math.max(want + 1.5, knit ? 1.5 : 3.5), target = want;
    if (ease >= lo && ease <= hi) continue;
    issues.push({
      id: 'cap-' + g.sleeve.id, level: 'warn', seamId: g.seams[0],
      title: ease < lo ? `袖山比袖窿短 ${r1(-ease)} cm` : `袖山吃势太多（${r1(ease)} cm）`,
      detail: `袖山弧线 ${r1(g.cap)} cm，前后袖窿合计 ${r1(g.arm)} cm。${ease < lo ? '袖子绱不上去，肩头会被拉紧、袖窿处穿模。' : '吃势过多会在袖山起褶。'}这件的设定吃势是 ${r1(want)} cm（薄料 0.5~1.5、衬衫 1~2、西装外套 2~3.5 cm）。`,
      fix: { label: `调整袖山，吃势改为 ${target} cm`, kind: 'cap', piece: g.sleeve.id, target: g.arm + target },
    });
  }
  if (!G || !G.sim) return issues;
  const sim = G.sim, P = sim.pos, lm = body.lm;
  // ---------- ⑤ 缝线没合上 ----------
  if (sim.sewDone) {
    const seen = new Set();
    for (const si of G.seamInfo || []) {
      const id = si.seam.id.replace(/~m$/, ''); if (seen.has(id)) continue;
      let worst = 0, wv = -1;
      const tb = si.B.ts.map(t => si.flip ? 1 - t : t);
      for (let k = 0; k < si.A.verts.length; k++) {
        let bi = 0, bd = 9; for (let j = 0; j < tb.length; j++) { const dd = Math.abs(tb[j] - si.A.ts[k]); if (dd < bd) { bd = dd; bi = j; } }
        const a = si.A.verts[k] * 3, b = si.B.verts[bi] * 3, d = Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]);
        if (d > worst) { worst = d; wv = si.A.verts[k]; }
      }
      if (worst > (si.seam.kind === 'crotch' ? 3 : 2.2) && !issues.some(x => x.id === 'gap-' + id)) { seen.add(id); issues.push({ id: 'gap-' + id, level: 'warn', seamId: id, verts: [...si.A.verts, ...si.B.verts], title: `${sname(si.seam.kind)}没有合上（最大 ${r1(worst)} cm）`, detail: '通常是两边长度差太多、或衣片初始位置离得太远。先修长度，再重新缝合。', fix: { label: '重新缝合并垂坠', kind: 'resew' } }); }
    }
  }
  // ---------- ③ 过紧 & ④ 穿进人台 ----------
  const inst = G.instances, band = (I, y) => {
    const z = I.piece.zone?.type;
    if (z === 'arm') return ['arm', '袖子 / 上臂'];
    if (z === 'leg') return y > lm.yKnee + 12 ? ['thigh', '大腿 / 臀部'] : ['leg', '小腿 / 膝'];
    if (z !== 'body') return null;
    if (Math.abs(y - lm.yBust) < 6) return ['bust', '胸围'];
    if (Math.abs(y - lm.yWaist) < 5) return ['waist', '腰围'];
    if (Math.abs(y - lm.yHip) < 7) return ['hip', '臀围'];
    if (y > lm.ySP - 5) return ['shoulder', '肩部 / 领口'];
    return null;
  };
  const owner = new Int32Array(sim.n);
  inst.forEach((I, k) => owner.fill(k, I.v0, I.v0 + I.nV));
  const acc = new Map();
  const { i: SI, r: SR } = sim.stretch;
  for (let k = 0, c = 0; k < SI.length; k += 2, c++) {
    const a = SI[k] * 3, b = SI[k + 1] * 3;
    const dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], d = Math.hypot(dx, dy, dz);
    if (Math.abs(dy) > 0.5 * d) continue; // 只看横向（围度方向）
    const I = inst[owner[SI[k]]], bd = band(I, (P[a + 1] + P[b + 1]) / 2); if (!bd) continue;
    const key = I.piece.id + '|' + bd[0];
    const e = acc.get(key) || { I, bd, s: 0, n: 0, v: [] }; e.s += d / SR[c]; e.n++; if (d / SR[c] > 1.035) e.v.push(SI[k]); acc.set(key, e);
  }
  // 穿进人台
  const tmp = new Float32Array(3), nO = new Float32Array(4), inside = new Map();
  for (let v = 0; v < sim.n; v++) {
    tmp[0] = P[v * 3]; tmp[1] = P[v * 3 + 1]; tmp[2] = P[v * 3 + 2];
    if (body.collide(tmp, 0, -0.2, nO) && nO[3] > 0.25) { const I = inst[owner[v]]; const e = inside.get(I.piece.id) || { I, v: [] }; e.v.push(v); inside.set(I.piece.id, e); }
  }
  const byBand = new Map();
  // 腰挂式衣片（半裙、裤子、连衣裙下片）：腰部本来就应贴合，阈值放宽
  const waistHung = I => { const z = I.piece.zone?.type; if (z !== 'body' && z !== 'leg') return false; const top = bbox(I.piece.pts).maxY + (I.piece.dy || 0); return Math.abs(top - lm.yWaist) < 3.5; };
  for (const e of acc.values()) {
    const avg = e.s / Math.max(1, e.n);
    e.hung = e.bd[0] === 'waist' && waistHung(e.I);
    if (e.n < 6 || avg < (e.hung ? 1.055 : 1.03)) continue;
    const k = e.bd[0], cur = byBand.get(k);
    if (!cur || avg > cur.avg) byBand.set(k, { ...e, avg });
  }
  const easeKey = { bust: 'bustEase', waist: 'waistEase', hip: 'hipEase', thigh: 'hipEase', shoulder: 'shoulderAdd', arm: 'bicepAdj', leg: 'knee' };
  const circ = { bust: body.M.B, waist: body.M.W, hip: body.M.Hp, thigh: body.M.Hp * 0.6, shoulder: 8, arm: body.M.A, leg: 40 };
  for (const [k, e] of byBand) {
    const need = Math.max(1, Math.round((e.avg - 1) * circ[k] * (e.hung ? 0.7 : 1.4) * 2) / 2);
    const key = easeKey[k], has = ctx.params && key in ctx.params;
    issues.push({
      id: 'tight-' + k, level: e.avg > (e.hung ? 1.09 : 1.045) ? 'warn' : 'info', pieceId: e.I.piece.id, verts: e.v,
      title: `${e.bd[1]}太紧（布料被拉伸 ${Math.round((e.avg - 1) * 100)}%）`,
      detail: `「${e.I.piece.zh}」在${e.bd[1]}处绷紧，人台会从布料里顶出来（看起来像穿模）。需要大约 ${need} cm 的放松量。${e.hung ? '（半裙 / 裤腰本来要贴身，只建议加一点，加太多会往下掉。）' : ''}`,
      fix: has ? { label: `${k === 'arm' ? '袖肥' : k === 'leg' ? '膝围' : k === 'shoulder' ? '肩宽' : '放松量'} +${need} cm`, kind: 'param', key, delta: k === 'shoulder' ? Math.min(2, need / 2) : need } : { label: `把「${e.I.piece.zh}」横向放宽 ${Math.round((e.avg - 1) * 100)}%`, kind: 'scale', piece: e.I.piece.id, sx: e.avg },
    });
  }
  for (const [pid, e] of inside) {
    if (e.v.length < 12) continue;
    if (issues.some(q => q.pieceId === pid && q.id.startsWith('tight'))) continue;
    issues.push({ id: 'in-' + pid, level: 'info', pieceId: pid, verts: e.v, title: `「${e.I.piece.zh}」有 ${e.v.length} 处穿进人台`, detail: '多半是这片太窄、或者摆放层级和别的衣片冲突。可以加一点放松量，或在「衣片」面板把叠放层级调高一级。', fix: { label: '叠放层级 +1 并重新垂坠', kind: 'layer', piece: pid } });
  }
  // ---------- ⑥ 掉落 / 没缝合 ----------
  const used = new Set(); for (const s of seams) { used.add(s.a.piece); used.add(s.b.piece); }
  for (const pc of pieces) if (!used.has(pc.id) && pieces.length > 1) issues.push({ id: 'loose-' + pc.id, level: 'info', pieceId: pc.id, title: `「${pc.zh}」没有任何缝合线`, detail: '它现在只是用大头针别在人台上。用 2D 工具栏的「缝合线」把它和相邻衣片连起来。' });
  return issues;
}

/** 把一条缝边改到目标长度：移动“自由端”（离中线更远 / 更低的那一端），对称片同步镜像点 */
export function fixEdge(pc, from, to, target) {
  const path = edgePath(pc, from, to); if (!path) return false;
  for (let it = 0; it < 4; it++) {
    const L = edgeLength(pc, from, to), d = target - L;
    if (Math.abs(d) < 0.05) break;
    const ia = path[0], ib = path[path.length - 1];
    const pa = pc.pts[ia], pb = pc.pts[ib];
    const partnerA = pc.symmetric ? mirrorPartner(pc, pa.id) : null;
    // 两端互为镜像（例如腰线 P.SW→N.SW）：两端各放一半
    if (partnerA && partnerA === pb.id) { pa.x += Math.sign(pa.x || 1) * d / 2; pb.x += Math.sign(pb.x || -1) * d / 2; continue; }
    const freeB = pb.y < pa.y - 1 || (Math.abs(pb.y - pa.y) <= 1 && Math.abs(pb.x) >= Math.abs(pa.x));
    const end = freeB ? ib : ia, prev = freeB ? path[path.length - 2] : path[1];
    const p = pc.pts[end], q = pc.pts[prev];
    const L2 = Math.hypot(p.x - q.x, p.y - q.y) || 1;
    const ux = (p.x - q.x) / L2, uy = (p.y - q.y) / L2;
    const mp = pc.symmetric ? mirrorPartner(pc, p.id) : null;
    p.x += ux * d; p.y += uy * d;
    if (mp && mp !== p.id) { const m = pc.pts.find(r => r.id === mp); m.x = -p.x; m.y = p.y; }
  }
  return true;
}
/** 袖山：横向缩放袖山部分，使袖山弧线长度达到 target */
export function fixCap(pc, seams, target) {
  const capSides = seams.filter(s => s.kind === 'armhole').map(s => (s.a.piece === pc.id ? s.a : s.b)).filter(s => s.piece === pc.id);
  if (!capSides.length) return false;
  const yU = Math.min(...['FU', 'BU'].map(n => pc.pts.find(p => p.name === n)?.y ?? 0));
  const orig = pc.pts.map(p => p.x);
  const capLen = () => capSides.reduce((s, sd) => s + edgeLength(pc, sd.from, sd.to), 0);
  let lo = 0.6, hi = 1.6;
  for (let it = 0; it < 26; it++) {
    const k = (lo + hi) / 2;
    pc.pts.forEach((p, i) => { p.x = p.y >= yU - 0.01 ? orig[i] * k : orig[i]; });
    if (capLen() > target) hi = k; else lo = k;
  }
  // 袖底缝跟着袖肥变化：袖口点不动，FU/BU 已经移动
  return true;
}
export { bbox };
