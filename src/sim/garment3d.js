// 2D 衣片 → 3D：网格、初始摆放（类似 CLO 的安排点）、缝合约束、状态迁移、配件锚点
import { meshPiece, locate } from './mesher.js';
import { ClothSim } from './cloth.js';
import { edgePath, dartInterior, expandSeams } from '../patterns/piece.js';
import { buildSupports, hasSupports, bodyKey, drapeLookup } from './supports.js';

const GAP = 3.2;
const ellP = (a, b) => Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));

function rowHalfWidth(xy) {
  // 每 1cm 高度带的最大 |x|
  const m = new Map();
  for (let i = 0; i < xy.length; i += 2) {
    const k = Math.round(xy[i + 1]);
    m.set(k, Math.max(m.get(k) || 0, Math.abs(xy[i])));
  }
  return y => {
    const k = Math.round(y);
    return Math.max(m.get(k) || 0, m.get(k - 1) || 0, m.get(k + 1) || 0);
  };
}

/** 主实例的初始摆放 */
function placeMain(pc, xy, body) {
  const lm = body.lm, n = xy.length / 2;
  const out = new Float32Array(n * 3);
  const wHalf = rowHalfWidth(xy);
  const z = pc.zone || { type: 'body', angle: 0 };
  const back = ((z.angle || 0) % 360 + 360) % 360 > 90 && ((z.angle || 0) % 360 + 360) % 360 < 270;
  const a0 = (z.angle || 0) * Math.PI / 180;
  const dy = pc.dy || 0;
  for (let i = 0; i < n; i++) {
    const x = xy[i * 2], y0 = xy[i * 2 + 1], y = y0 + dy;
    let X = 0, Y = y, Z = 0;
    if (z.type === 'body') {
      const yc = Math.min(body.y1 - 0.5, Math.max(lm.yCrotch + 6, y));
      const s = body.torsoAt(yc);
      let rx = s.rx + GAP, rzF = s.rzF + GAP, rzB = s.rzB + GAP;
      let Ravg = ellP(rx, (rzF + rzB) / 2) / (2 * Math.PI);
      const need = wHalf(y0) / 1.42;
      if (need > Ravg) { const k = need / Ravg; rx *= k; rzF *= k; rzB *= k; Ravg = need; }
      const th = back ? a0 - x / Ravg : a0 + x / Ravg;
      const c = Math.cos(th);
      X = rx * Math.sin(th); Z = c * (c >= 0 ? rzF : rzB);
    } else if (z.type === 'leg') {
      const yC = lm.yCrotch;
      const leg = body.legAt(Math.min(y, yC), 1);
      let R = leg.r + GAP;
      R = Math.max(R, wHalf(y0) / 1.5);
      let cx = leg.x, shift = 0;
      if (y > yC) {
        const k = Math.min(1, (y - yC) / 12);
        const s = body.torsoAt(Math.min(body.y1, Math.max(body.y0 + 1, y)));
        const Rt = Math.max(s.rx, s.rzF, s.rzB) + GAP;
        cx = leg.x * (1 - k);
        R = Math.max(R * (1 - k) + Rt * k, wHalf(y0) / 1.5);
        shift = k * Math.atan2(leg.x, Rt);
      }
      const th = back ? Math.PI - shift - x / R : shift + x / R;
      X = cx + R * Math.sin(th); Z = R * Math.cos(th);
      // 内侧（裆部/内缝）不越过身体中线；越往下越贴近本侧腿
      const L2 = body.legAt(Math.min(y, yC), 1);
      const xMin = Math.max(0.8, L2.x - L2.r - 1.6);
      if (X < xMin) { X = xMin; Z = Math.sign(Z || 1) * Math.max(Math.abs(Z), 1.5); }
    } else if (z.type === 'arm') {
      const A = body.arms[0];
      const s = 3 - y0 - dy;
      let R = body.armRadiusAt(Math.max(0, s)) + GAP;
      R = Math.max(R, wHalf(y0) / 2.85);
      const ph = x / R;
      const c = Math.cos(ph), sn = Math.sin(ph);
      X = A.J.x + A.d.x * s + R * c * A.out.x;
      Y = A.J.y + A.d.y * s + R * c * A.out.y;
      Z = A.J.z + R * sn;
    } else if (z.type === 'head') {
      const H = body.head;
      X = H.x + H.rx + 4.5; Y = lm.yNeck - 1 + y; Z = H.z + H.rz + 2 - x;
    } else if (z.type === 'neck') {
      const s = body.torsoAt(lm.yNeck);
      const R = (s.rx + s.rzF) / 2 + 2.2;
      const th = Math.PI - x / R;
      X = R * Math.sin(th); Y = lm.yNeck - 0.8 + y; Z = R * Math.cos(th);
    }
    out[i * 3] = X; out[i * 3 + 1] = Y; out[i * 3 + 2] = Z;
  }
  return out;
}

/** 沿缝边的顶点序列与参数 t∈[0,1] */
function sideSeq(inst, side, applySkip = true) {
  const pc = inst.piece, mesh = inst.mesh, n = pc.pts.length;
  const path = edgePath(pc, side.from, side.to);
  if (!path || path.length < 2) return null;
  const skip = applySkip ? dartInterior(pc) : new Set();
  const kept = path.filter((i, k) => k === 0 || k === path.length - 1 || !skip.has(i));
  const verts = [mesh.outlineV[kept[0]]], ts = [0];
  let acc = 0;
  const xy = inst.xy;
  const d2 = (a, b) => Math.hypot(xy[a * 2] - xy[b * 2], xy[a * 2 + 1] - xy[b * 2 + 1]);
  for (let k = 0; k < kept.length - 1; k++) {
    const i = kept[k], j = kept[k + 1];
    let seq = null;
    if ((i + 1) % n === j) seq = mesh.segV[i];
    else if ((j + 1) % n === i) seq = mesh.segV[j].slice().reverse();
    if (!seq) { verts.push(mesh.outlineV[j]); ts.push(acc); continue; } // 跨过省道
    for (let q = 1; q < seq.length; q++) { acc += d2(seq[q - 1], seq[q]); verts.push(seq[q]); ts.push(acc); }
  }
  const L = acc || 1;
  return { verts: verts.map(v => v + inst.v0), ts: ts.map(t => t / L), len: acc };
}

function pairSeqs(A, B, flip, out) {
  const tb = B.ts.map(t => flip ? 1 - t : t);
  const nearest = (arr, t) => { let bi = 0, bd = Infinity; for (let i = 0; i < arr.length; i++) { const d = Math.abs(arr[i] - t); if (d < bd) { bd = d; bi = i; } } return bi; };
  for (let i = 0; i < A.verts.length; i++) out.add(A.verts[i], B.verts[nearest(tb, A.ts[i])]);
  for (let j = 0; j < B.verts.length; j++) out.add(B.verts[j], A.verts[nearest(A.ts, tb[j])]);
}

/**
 * @param o { pieces, seams, trims, body, spacing, prev }
 */
/** 面料厚度 → 碰撞厚度；克重 → 重量系数。fab(I) 返回 { thick(mm), gsm } */
export const weightFactor = gsm => Math.max(0.45, Math.min(1.6, Math.pow((gsm || 150) / 150, 0.38)));
export function applyFabricBody(G, fab) {
  const sim = G.sim;
  for (const I of G.instances) {
    const f = fab(I) || {}, t = (f.thick ?? 0.4) / 10; // cm
    const layer = (I.piece.layer || 0) + (I.piece.overInst === I.inst ? 1 : 0);
    // 内表面离人台约 0.4 cm（低于这个值，网格三角形中间会略微陷进人台）；外层叠在内层（含其厚度）之上
    sim.margin.fill(0.4 + t / 2 + layer * (0.35 + t), I.v0, I.v0 + I.nV);
    if (I.folded) for (let v = 0; v < I.nV; v++) if (I.folded[v]) sim.margin[I.v0 + v] += 0.55 + t;
    sim.gscale.fill(weightFactor(f.gsm), I.v0, I.v0 + I.nV);
    // 腰挂式衣片（半裙、裤子、连衣裙下片）上沿 3 cm 当作腰头：有衬布、不会被自重拉开
    const z = I.piece.zone?.type;
    if ((z === 'body' || z === 'leg') && G.yWaist) {
      let top = -1e9; for (let v = 0; v < I.nV; v++) top = Math.max(top, I.xy[v * 2 + 1]);
      if (Math.abs(top + (I.piece.dy || 0) - G.yWaist) < 3.5) for (let v = 0; v < I.nV; v++) sim.band[I.v0 + v] = I.xy[v * 2 + 1] > top - 3 ? 1 : 0;
    }
  }
}

export function buildGarment(o) {
  const { pieces, body, spacing = 2.5, prev } = o;
  const instances = [];
  let v0 = 0;
  for (const pc of pieces) {
    let mesh;
    try { mesh = meshPiece(pc.pts, spacing); } catch (e) { console.warn('三角化失败', pc.id, e); continue; }
    if (!mesh.tris.length) continue;
    const insts = pc.pair ? ['main', 'mirror'] : ['main'];
    // 翻折（驳头、翻领）：折线一侧的顶点在摆放与弯曲静止形状中按折线镜像
    let fxy = mesh.xy, folded = null;
    if (pc.fold) {
      const { a, b } = pc.fold, dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
      fxy = Float32Array.from(mesh.xy); folded = new Uint8Array(mesh.nV);
      for (let v = 0; v < mesh.nV; v++) {
        const px = mesh.xy[v * 2] - a.x, py = mesh.xy[v * 2 + 1] - a.y;
        if (dx * py - dy * px <= 0.05) continue;
        const t = (px * dx + py * dy) / L2, fx = a.x + dx * t, fy = a.y + dy * t;
        fxy[v * 2] = 2 * fx - mesh.xy[v * 2]; fxy[v * 2 + 1] = 2 * fy - mesh.xy[v * 2 + 1]; folded[v] = 1;
      }
    }
    const placedMain = placeMain(pc, fxy, body);
    // 立裁做出来的布块：同一个号型时，直接按它在人台上的样子摆（翻折、扭转、体积都保留）
    if (pc.drape3d && pc.drape3d.key === bodyKey(body.M, body.gender)) {
      for (let v = 0; v < mesh.nV; v++) { const q = drapeLookup(pc.drape3d, mesh.xy[v * 2], mesh.xy[v * 2 + 1]); if (q) { placedMain[v * 3] = q[0]; placedMain[v * 3 + 1] = q[1]; placedMain[v * 3 + 2] = q[2]; } }
    }
    if (folded) { // 翻过来的部分略微抬离表面
      const c = { x: 0, z: 0 };
      for (let v = 0; v < mesh.nV; v++) if (folded[v]) { const X = placedMain[v * 3], Z = placedMain[v * 3 + 2], r = Math.hypot(X, Z) || 1; placedMain[v * 3] += X / r * 0.6; placedMain[v * 3 + 2] += Z / r * 0.6; }
    }
    for (const inst of insts) {
      const xy = inst === 'mirror' ? mesh.xy.map((v, i) => i % 2 === 0 ? -v : v) : mesh.xy;
      const bxy = folded ? (inst === 'mirror' ? fxy.map((v, i) => i % 2 === 0 ? -v : v) : fxy) : xy;
      const placed = inst === 'mirror' ? placedMain.map((v, i) => i % 3 === 0 ? -v : v) : placedMain;
      instances.push({ key: pc.id + ':' + inst, piece: pc, inst, mesh, xy, bxy, folded, placed, v0, nV: mesh.nV });
      v0 += mesh.nV;
    }
  }
  const N = v0;
  const sim = new ClothSim(N);
  sim.collider = body.collide;
  // 支撑物（立裁里加的垫棉、裙撑）：衣服撑在它外面
  const supCfg = (pieces.find(p => p.supports && hasSupports(p.supports)) || {}).supports;
  const SUPP = supCfg ? buildSupports(supCfg, body, body.sdBody) : null;
  if (SUPP && SUPP.any) sim.collider = SUPP.collide(body.collide);
  sim.midY = body.lm.yCrotch;
  const instMap = Object.fromEntries(instances.map(I => [I.key, I]));

  // ---- 初始位置：迁移旧状态或按摆放 ----
  let transferred = 0;
  for (const I of instances) {
    const old = prev && prev.instMap[I.key];
    const dst = sim.pos.subarray(I.v0 * 3, (I.v0 + I.nV) * 3);
    if (old) {
      const src = prev.sim.pos;
      const oxy = old.xy, oMesh = { xy: oxy, tris: old.mesh.tris };
      for (let v = 0; v < I.nV; v++) {
        const L = locate(oMesh, I.xy[v * 2], I.xy[v * 2 + 1]);
        if (!L) { dst.set(I.placed.subarray(v * 3, v * 3 + 3), v * 3); continue; }
        for (let c = 0; c < 3; c++) {
          dst[v * 3 + c] = src[(old.v0 + L.a) * 3 + c] * L.u + src[(old.v0 + L.b) * 3 + c] * L.v + src[(old.v0 + L.c) * 3 + c] * L.w;
        }
      }
      transferred++;
    } else dst.set(I.placed);
  }
  sim.prev.set(sim.pos);

  // ---- 拉伸 & 弯曲约束 ----
  const st = [], sr = [], bd = [], br = [];
  for (const I of instances) {
    const T = I.mesh.tris, xy = I.xy, bxy = I.bxy || xy, base = I.v0;
    const edges = new Map();
    const len2 = (a, b) => Math.hypot(xy[a * 2] - xy[b * 2], xy[a * 2 + 1] - xy[b * 2 + 1]);
    const lenB = (a, b) => Math.hypot(bxy[a * 2] - bxy[b * 2], bxy[a * 2 + 1] - bxy[b * 2 + 1]);
    for (let t = 0; t < T.length; t += 3) {
      const tri = [T[t], T[t + 1], T[t + 2]];
      for (let e = 0; e < 3; e++) {
        const a = tri[e], b = tri[(e + 1) % 3], c = tri[(e + 2) % 3];
        const key = a < b ? a * 1e6 + b : b * 1e6 + a;
        const rec = edges.get(key);
        if (!rec) { edges.set(key, { a, b, opp: c }); st.push(base + a, base + b); sr.push(len2(a, b)); }
        else if (rec.opp2 === undefined) { rec.opp2 = c; bd.push(base + rec.opp, base + c); br.push(lenB(rec.opp, c)); }
      }
    }
    if (I.piece.zone?.type === 'leg') sim.side.fill(I.inst === 'mirror' ? -1 : 1, I.v0, I.v0 + I.nV);
  }
  sim.setStretch(Uint32Array.from(st), Float32Array.from(sr));
  sim.setBend(Uint32Array.from(bd), Float32Array.from(br));

  // ---- 缝合约束 ----
  const seen = new Set(), sw = [], swr = [];
  const sink = { add(a, b, r = 0) { if (a === b) return; const k = a < b ? a + ':' + b : b + ':' + a; if (seen.has(k)) return; seen.add(k); sw.push(a, b); swr.push(r); } };
  const startPos = (I, v) => [I.placed[v * 3], I.placed[v * 3 + 1], I.placed[v * 3 + 2]];
  const dist3 = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  const seamInfo = [];
  const allSeams = expandSeams(pieces, o.seams || []);
  const addSide = (Ia, sa, Ib, sb, skip, explicitFlip) => {
    const A = sideSeq(Ia, sa, skip), B = sideSeq(Ib, sb, skip);
    if (!A || !B || A.verts.length < 2 || B.verts.length < 2) return null;
    let flip = explicitFlip;
    if (flip === undefined) {
      const a0 = startPos(Ia, A.verts[0] - Ia.v0), a1 = startPos(Ia, A.verts[A.verts.length - 1] - Ia.v0);
      const b0 = startPos(Ib, B.verts[0] - Ib.v0), b1 = startPos(Ib, B.verts[B.verts.length - 1] - Ib.v0);
      flip = dist3(a0, b1) + dist3(a1, b0) < dist3(a0, b0) + dist3(a1, b1);
    }
    pairSeqs(A, B, flip, sink);
    return { A, B, flip };
  };
  for (const s of allSeams) {
    const Ia = instMap[s.a.piece + ':' + (s.a.inst || 'main')], Ib = instMap[s.b.piece + ':' + (s.b.inst || 'main')];
    if (!Ia || !Ib) continue;
    const r = addSide(Ia, s.a, Ib, s.b, true);
    if (r) seamInfo.push({ seam: s, ...r });
  }
  // 省道：两条省边互缝（apex 重合）
  for (const I of instances) {
    for (const d of I.piece.darts || []) {
      addSide(I, { from: d.a, to: d.apex }, I, { from: d.apex, to: d.b }, false, true);
    }
  }
  // 门襟钉扣（左右前片在前中重合）
  for (const pc of pieces) {
    if (!pc.pair || !pc.closure) continue;
    const Im = instMap[pc.id + ':main'], Ir = instMap[pc.id + ':mirror'];
    if (!Im || !Ir) continue;
    for (const y of pc.closure) {
      const near = I => { let bi = 0, bdd = Infinity; for (let v = 0; v < I.nV; v++) { const d = Math.hypot(I.xy[v * 2], I.xy[v * 2 + 1] - y); if (d < bdd) { bdd = d; bi = v; } } return bi; };
      sink.add(Im.v0 + near(Im), Ir.v0 + near(Ir), 0.35);
    }
  }
  // 抽褶（立裁里做的）：沿这段边把布收短，3D 里自然皱起来
  for (const I of instances) for (const g of I.piece.gathers || []) {
    const seq = sideSeq(I, { from: g.from, to: g.to }, false); if (!seq || seq.verts.length < 3) continue;
    for (let k = 0; k + 1 < seq.verts.length; k++) {
      const a = seq.verts[k] - I.v0, b = seq.verts[k + 1] - I.v0;
      sink.add(seq.verts[k], seq.verts[k + 1], Math.hypot(I.xy[a * 2] - I.xy[b * 2], I.xy[a * 2 + 1] - I.xy[b * 2 + 1]) * (g.ratio || 0.6));
    }
  }
  // 布别布（立裁里两处布别在一起）：缝一针，体积和翻折就固定住
  for (const I of instances) for (const t of I.piece.tacks || []) {
    const sx = I.inst === 'mirror' ? -1 : 1;
    const near = (x, y) => { let bi = -1, bd = 1e9; for (let v = 0; v < I.nV; v++) { const d = Math.hypot(I.xy[v * 2] - x, I.xy[v * 2 + 1] - y); if (d < bd) { bd = d; bi = v; } } return bd < 3 ? bi : -1; };
    const a = near(sx * t.a.x, t.a.y), b = near(sx * t.b.x, t.b.y); if (a >= 0 && b >= 0 && a !== b) sink.add(I.v0 + a, I.v0 + b, 0.4);
  }
  sim.setSew(Uint32Array.from(sw), Float32Array.from(swr));

  // ---- 配件锚点 ----
  const anchors = (o.trims || []).map((t, idx) => {
    const I = instMap[t.piece + ':' + (t.inst || 'main')];
    if (!I) return null;
    const L = locate({ xy: I.xy, tris: I.mesh.tris }, t.x, t.y);
    if (!L) return null;
    return { trim: t, idx, a: I.v0 + L.a, b: I.v0 + L.b, c: I.v0 + L.c, u: L.u, v: L.v, w: L.w };
  }).filter(Boolean);

  // ---- 边缘装饰序列（下摆/领口/腰线/袖口） ----
  const edges = [];
  for (const I of instances) {
    for (const tg of I.piece.tags || []) {
      const seq = sideSeq(I, tg, true);
      if (!seq || seq.verts.length < 2) continue;
      // 每个边界顶点找一个“向内”参考点，用于求 3D 外向方向
      const inner = seq.verts.map((gv, k) => {
        const v = gv - I.v0;
        const pv = seq.verts[Math.max(0, k - 1)] - I.v0, nv = seq.verts[Math.min(seq.verts.length - 1, k + 1)] - I.v0;
        let tx = I.xy[nv * 2] - I.xy[pv * 2], ty = I.xy[nv * 2 + 1] - I.xy[pv * 2 + 1];
        const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
        const x = I.xy[v * 2], y = I.xy[v * 2 + 1];
        let best = null;
        for (const sgn of [1, -1]) {
          const L = locate({ xy: I.xy, tris: I.mesh.tris }, x - ty * sgn * spacing * 1.2, y + tx * sgn * spacing * 1.2);
          const sc = L ? Math.max(0, -L.u) + Math.max(0, -L.v) + Math.max(0, -L.w) : 9;
          if (!best || sc < best.sc) best = { sc, L };
        }
        const L = best.L;
        return L ? { a: I.v0 + L.a, b: I.v0 + L.b, c: I.v0 + L.c, u: L.u, v: L.v, w: L.w } : null;
      });
      edges.push({ tag: tg.tag, key: I.key, verts: seq.verts, inner });
    }
  }

  const G = { sim, instances, instMap, anchors, edges, seamInfo, N, transferred, yWaist: o.body.lm.yWaist, supports: SUPP && SUPP.any ? SUPP.items : [] };
  applyFabricBody(G, o.fabricOf || (() => ({})));
  return G;
}
