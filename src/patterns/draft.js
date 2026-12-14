// 通用制版函数：衣身、袖子、裙、裤、帽、领
// 所有尺寸 cm，衣身高度与人台地标一致（y 即穿着高度）
import { P, C } from './piece.js';
import { dist } from '../core/geom.js';

const pathLen = pts => { let s = 0; for (let i = 0; i < pts.length - 1; i++) s += dist(pts[i], pts[i + 1]); return s; };

/**
 * 衣身前/后片右半边
 * o: { bustEase, waistEase, hipEase, hemY, flare, neckDepth, neckWidth, shoulderAdd, shoulderPad,
 *      armholeDrop, bustDart, waistDart, sideShape(0~1), ext (前门襟搭门), backCB (后中破缝收腰) , vneck }
 */
export function draftTorso(M, lm, o) {
  const fem = M.gender !== 'male';
  const nw = M.N / 5 + 0.2 + (o.neckWidth || 0);
  const yNP = lm.yNeck;
  const fnd = nw + 0.5 + (o.neckDepth || 0);
  const yCFN = yNP - fnd;
  const yCBN = yNP - 2;
  const ySP = lm.ySP + (o.shoulderPad || 0) - (o.dropShoulder ? 1.5 : 0);
  const spx = M.S / 2 + (o.shoulderAdd || 0);
  const yUA = ySP - (M.B / 6 + 2) - (o.armholeDrop || 0);
  const ad = ySP - yUA;
  const fw = (M.B + o.bustEase) / 4 + 0.5, bw = (M.B + o.bustEase) / 4 - 0.5;
  const cw = Math.min(spx - 1.2, M.S / 2 - 1.8 + (o.shoulderAdd || 0) * 0.6), bkw = Math.min(spx - 0.4, M.S / 2 - 1.0 + (o.shoulderAdd || 0) * 0.8);
  const fwW = (M.W + o.waistEase) / 4 + 0.5, bwW = (M.W + o.waistEase) / 4 - 0.5;
  const fh = (M.Hp + (o.hipEase ?? 4)) / 4 + 0.3, bh = (M.Hp + (o.hipEase ?? 4)) / 4 - 0.3;
  const hemY = o.hemY ?? lm.yWaist;
  const toWaistOnly = hemY >= lm.yWaist - 0.5;
  const bdW = (fem && o.bustDart) ? Math.max(1.5, Math.min(3.2, (M.B - M.W) / 7)) : 0;
  const bpx = lm.bpX;
  const shape = o.sideShape ?? 1;

  // ---- 腰部收量分配 ----
  const fSupp = Math.max(0, fw - fwW) * shape, bSupp = Math.max(0, bw - bwW) * shape;
  const dartOK = o.waistDart && toWaistOnly;
  const fDart = dartOK ? fSupp * 0.6 : 0, bDart = dartOK ? bSupp * 0.55 : 0;
  const fSide = Math.min(fSupp - fDart, 3.5), bSide = Math.min(bSupp - bDart, 3.5);

  // ---- 前片 ----
  const front = [];
  const ext = o.ext || 0;
  const vY = o.vneck ? Math.max(lm.yBust - 6, o.vneckY ?? (lm.yBust - 2)) : null;
  if (vY !== null) {
    front.push(P('CFN', 0, vY));
    front.push(...C({ x: 0, y: vY }, { x: nw * 0.3, y: vY + (yNP - vY) * 0.35 }, { x: nw * 0.8, y: yNP - 3 }, { x: nw, y: yNP }, 6));
  } else {
    front.push(P('CFN', 0, yCFN));
    front.push(...C({ x: 0, y: yCFN }, { x: nw * 0.62, y: yCFN }, { x: nw, y: yCFN + fnd * 0.42 }, { x: nw, y: yNP }, 5));
  }
  front.push(P('SNP', nw, yNP), P('SP', spx, ySP));
  const fArm = [{ x: spx, y: ySP }, ...C({ x: spx, y: ySP }, { x: cw, y: ySP - 0.5 * ad }, { x: cw + 0.3, y: yUA + 0.12 * ad }, { x: fw, y: yUA }, 7), { x: fw, y: yUA }];
  front.push(...fArm.slice(1, -1), P('UA', fw, yUA));
  let yS = yUA; // 当前侧缝高度（未偏移）
  if (bdW) {
    front.push(P('BDu', fw, yUA - 5), P('BDa', bpx + 2.2, lm.yBust + 0.5), P('BDl', fw - 0.15, yUA - 5 - bdW));
    yS = yUA - 5;
  }
  const sh = bdW; // 胸省以下整体下移
  const fWaistX = fw - fSide;
  if (toWaistOnly) {
    front.push(...C({ x: fw, y: yS - sh }, { x: fw, y: (yS + hemY) / 2 - sh }, { x: fWaistX + 0.3, y: hemY + 3 - sh }, { x: fWaistX, y: hemY - sh }, 3));
    front.push(P('SW', fWaistX, hemY - sh));
    if (fDart > 0.3) front.push(P('WDo', bpx + fDart / 2, hemY - sh), P('WDa', bpx, lm.yBust - 3), P('WDi', bpx - fDart / 2, hemY - sh));
    front.push(P('CFB', 0, hemY - sh));
  } else {
    front.push(P('SW', fWaistX, lm.yWaist - sh));
    const hipX = Math.max(fWaistX, fh);
    if (hemY < lm.yHip - 1) {
      front.push(...C({ x: fWaistX, y: lm.yWaist - sh }, { x: fWaistX, y: lm.yWaist - 6 - sh }, { x: hipX, y: lm.yHip + 6 - sh }, { x: hipX, y: lm.yHip - sh }, 4));
      front.push(P('SHip', hipX, lm.yHip - sh));
      front.push(P('SH', hipX + (o.flare || 0), hemY - sh + (o.curvedHem ? 4 : 0)));
    } else {
      const t = (lm.yWaist - hemY) / (lm.yWaist - lm.yHip);
      front.push(P('SH', fWaistX + (hipX - fWaistX) * t + (o.flare || 0), hemY - sh));
    }
    if (o.curvedHem) front.push(...C({ x: hipX + (o.flare || 0), y: hemY + 4 - sh }, { x: hipX * 0.7, y: hemY + 3 - sh }, { x: hipX * 0.4, y: hemY - sh }, { x: 0, y: hemY - sh }, 4));
    front.push(P('CFB', 0, hemY - sh));
  }
  if (ext > 0) front.push(P('FEB', -ext, front[front.length - 1].y), P('FET', -ext, front[0].y));

  // ---- 后片 ----
  const back = [];
  const cbIn = o.backCB ? 1.6 : 0;
  back.push(P('CBN', 0, yCBN));
  back.push(...C({ x: 0, y: yCBN }, { x: nw * 0.5, y: yCBN }, { x: nw + 0.3, y: yCBN + 0.8 }, { x: nw + 0.3, y: yNP }, 4));
  back.push(P('SNP', nw + 0.3, yNP), P('SP', spx + 0.5, ySP));
  const bArm = [{ x: spx + 0.5, y: ySP }, ...C({ x: spx + 0.5, y: ySP }, { x: bkw, y: ySP - 0.5 * ad }, { x: bkw + 0.4, y: yUA + 0.15 * ad }, { x: bw, y: yUA }, 7), { x: bw, y: yUA }];
  back.push(...bArm.slice(1, -1), P('UA', bw, yUA));
  const bWaistX = bw - bSide;
  if (toWaistOnly) {
    back.push(...C({ x: bw, y: yUA }, { x: bw, y: (yUA + hemY) / 2 }, { x: bWaistX + 0.3, y: hemY + 3 }, { x: bWaistX, y: hemY }, 3));
    back.push(P('SW', bWaistX, hemY));
    const bdx = bw * 0.46;
    if (bDart > 0.3) back.push(P('WDo', bdx + bDart / 2, hemY), P('WDa', bdx, hemY + 15), P('WDi', bdx - bDart / 2, hemY));
    back.push(P('CBB', 0, hemY));
  } else {
    back.push(P('SW', bWaistX, lm.yWaist));
    const hipX = Math.max(bWaistX, bh);
    if (hemY < lm.yHip - 1) {
      back.push(...C({ x: bWaistX, y: lm.yWaist }, { x: bWaistX, y: lm.yWaist - 6 }, { x: hipX, y: lm.yHip + 6 }, { x: hipX, y: lm.yHip }, 4));
      back.push(P('SHip', hipX, lm.yHip));
      back.push(P('SH', hipX + (o.flare || 0), hemY + (o.curvedHem ? 4 : 0)));
    } else {
      const t = (lm.yWaist - hemY) / (lm.yWaist - lm.yHip);
      back.push(P('SH', bWaistX + (hipX - bWaistX) * t + (o.flare || 0), hemY));
    }
    if (o.curvedHem) back.push(...C({ x: hipX + (o.flare || 0), y: hemY + 4 }, { x: hipX * 0.7, y: hemY + 3 }, { x: hipX * 0.4, y: hemY }, { x: cbIn, y: hemY }, 4));
    back.push(P('CBB', cbIn * 0.7, hemY));
    if (cbIn) back.push(P('CBW', cbIn, lm.yWaist)); // 后中破缝：收腰
  }

  const frontArm = pathLen(fArm), backArm = pathLen(bArm);
  return { front, back, frontArm, backArm, frontNeck: neckLen(front), backNeck: neckLen(back), yUA, ySP, nw };
}
function neckLen(pts) {
  const i = pts.findIndex(p => p.name === 'SNP');
  return pathLen(pts.slice(0, i + 1));
}

/**
 * 一片袖（袖山顶点在 (0,0)，前袖在 +x）
 * o: { capEase, capK, length, cuff, }
 */
export function draftSleeve(frontAH, backAH, o) {
  const AH = frontAH + backAH;
  const capH = Math.max(6, AH / 4 + (o.capK ?? 1.5));
  const fd = frontAH + (o.capEase ?? 1) * 0.45, bd = backAH + (o.capEase ?? 1) * 0.55;
  const hwF = Math.sqrt(Math.max(4, fd * fd - capH * capH)) * 0.96;
  const hwB = Math.sqrt(Math.max(4, bd * bd - capH * capH)) * 0.96;
  const L = o.length, cuffH = o.cuff / 2;
  const pts = [P('BU', -hwB, -capH)];
  pts.push(...C({ x: -hwB, y: -capH }, { x: -hwB * 0.7, y: -capH * 0.62 }, { x: -hwB * 0.38, y: 0 }, { x: 0, y: 0 }, 7));
  pts.push(P('CT', 0, 0));
  pts.push(...C({ x: 0, y: 0 }, { x: hwF * 0.36, y: 0 }, { x: hwF * 0.78, y: -capH * 0.68 }, { x: hwF, y: -capH }, 7));
  pts.push(P('FU', hwF, -capH));
  if (o.elbow) pts.push(P('FE', (hwF + cuffH) / 2 + 0.4, -capH - (L - capH) * 0.5));
  pts.push(P('FW', cuffH + (hwF - hwB) / 4, -L), P('BW', -cuffH + (hwF - hwB) / 4, -L));
  if (o.elbow) pts.push(P('BE', -(hwB + cuffH) / 2 - 0.6, -capH - (L - capH) * 0.48));
  return { pts, capH, width: hwF + hwB };
}

/** 半身裙右半边（前/后） */
export function draftSkirt(M, lm, o, back = false) {
  const yW = lm.yWaist;
  const yTop = back ? yW - 1 : yW;
  const wq = (M.W + o.waistEase) / 4 + (back ? -0.5 : 0.5);
  const hq = (M.Hp + o.hipEase) / 4 + (back ? -0.5 : 0.5);
  const dw = back ? o.dart * 1.25 : o.dart, dl = back ? 12 : 9;
  const yHem = yW - o.length;
  const dx = back ? wq * 0.48 : wq * 0.46;
  const half = [P(back ? 'CBW' : 'CFW', 0, yTop)];
  if (dw > 0.2) half.push(P('WDi', dx - dw / 2, yW - 0.15), P('WDa', dx, yW - dl), P('WDo', dx + dw / 2, yW - 0.15));
  const swx = wq + dw;
  half.push(P('SW', swx, yW + 0.7));
  const yHipUse = Math.max(lm.yHip, yHem + 3);
  half.push(...C({ x: swx, y: yW + 0.7 }, { x: swx + (hq - swx) * 0.55, y: yW - 4 }, { x: hq, y: yHipUse + 7 }, { x: hq, y: yHipUse }, 5));
  half.push(P('SHip', hq, yHipUse));
  const shx = hq + o.flare * (yHipUse - yHem) / Math.max(1, yHipUse - (yW - 60));
  const shy = yHem + Math.min(5, o.flare * 0.15);
  half.push(P('SH', shx, shy));
  half.push(...C({ x: shx, y: shy }, { x: shx * 0.68, y: yHem + 0.3 }, { x: shx * 0.33, y: yHem }, { x: 0, y: yHem }, 5));
  half.push(P(back ? 'CBH' : 'CFH', 0, yHem));
  return half;
}

/** 裤片（左腿为主，挺缝线 x=0，侧缝在 +x） */
export function draftPants(M, lm, o, back = false) {
  const yW = lm.yWaist, yH = lm.yHip, yC = lm.yCrotch - (o.rise || 0), yK = lm.yKnee, yHem = yW - o.length;
  const hip = (M.Hp + o.hipEase) / 4 + (back ? 1 : -1);
  const ce = back ? M.Hp / 10 + 0.5 : M.Hp / 20 + 0.3;
  const span = hip + ce;
  const xc = -span / 2 + ce; // 前/后中线位置
  const waist = (M.W + o.waistEase) / 4 + (back ? 1 : -1);
  const dw = back ? 2.5 : 1.6;
  const knee = (o.knee / 2) + (back ? 1 : -1), hem = (o.hem / 2) + (back ? 1 : -1);
  const pts = [];
  if (!back) {
    const cfw = { x: xc + 0.8, y: yW };
    pts.push(P('CFW', cfw.x, cfw.y));
    pts.push(P('WDi', -dw / 2, yW), P('WDa', 0, yW - 8), P('WDo', dw / 2, yW));
    const swx = cfw.x + waist + dw;
    pts.push(P('SW', swx, yW + 0.5));
    pts.push(...C({ x: swx, y: yW + 0.5 }, { x: swx + 1.5, y: yW - 5 }, { x: xc + hip, y: yH + 6 }, { x: xc + hip, y: yH }, 4));
    pts.push(P('SHip', xc + hip, yH));
    pts.push(...C({ x: xc + hip, y: yH }, { x: xc + hip, y: yH - 10 }, { x: knee + 1, y: yK + 15 }, { x: knee, y: yK }, 4));
    pts.push(P('SK', knee, yK), P('SHem', hem, yHem), P('IHem', -hem, yHem), P('IK', -knee, yK));
    pts.push(...C({ x: -knee, y: yK }, { x: -knee - 0.5, y: yK + 12 }, { x: xc - ce + 1, y: yC - 3 }, { x: xc - ce, y: yC }, 4));
    pts.push(P('CP', xc - ce, yC));
    pts.push(...C({ x: xc - ce, y: yC }, { x: xc - ce * 0.4, y: yC + 0.3 }, { x: xc, y: yC + (yH - yC) * 0.4 }, { x: xc, y: yH - 1 }, 5));
    pts.push(P('CFH', xc, yH - 1));
  } else {
    const cbw = { x: xc + 2.6, y: yW + 2.5 };
    pts.push(P('CBW', cbw.x, cbw.y));
    const dx = cbw.x + waist * 0.5;
    pts.push(P('WDi', dx - dw / 2, yW + 1.6), P('WDa', dx, yW - 11), P('WDo', dx + dw / 2, yW + 1.3));
    const swx = cbw.x + waist + dw;
    pts.push(P('SW', swx, yW + 0.5));
    pts.push(...C({ x: swx, y: yW + 0.5 }, { x: swx + 1.5, y: yW - 5 }, { x: xc + hip, y: yH + 6 }, { x: xc + hip, y: yH }, 4));
    pts.push(P('SHip', xc + hip, yH));
    pts.push(...C({ x: xc + hip, y: yH }, { x: xc + hip, y: yH - 10 }, { x: knee + 1, y: yK + 15 }, { x: knee, y: yK }, 4));
    pts.push(P('SK', knee, yK), P('SHem', hem, yHem), P('IHem', -hem, yHem), P('IK', -knee, yK));
    pts.push(...C({ x: -knee, y: yK }, { x: -knee - 1, y: yK + 12 }, { x: xc - ce + 2, y: yC - 4 }, { x: xc - ce, y: yC - 1.2 }, 4));
    pts.push(P('CP', xc - ce, yC - 1.2));
    pts.push(...C({ x: xc - ce, y: yC - 1.2 }, { x: xc - ce * 0.35, y: yC - 0.8 }, { x: xc + 0.6, y: yC + (yH - yC) * 0.35 }, { x: xc + 1.2, y: yH - 2 }, 5));
    pts.push(P('CBH', xc + 1.2, yH - 2));
  }
  // 腰线 → 侧缝 → 下摆 → 内缝 → 裆弯 的顺时针顺序：起点在中线腰部，向 +x 走
  return pts;
}

/** 帽片（左侧为主：x 从面部开口往后脑递增，y 从领口向上） */
export function draftHood(frontNeck, backNeck, o) {
  const nl = frontNeck + backNeck;
  const H = o.height, D = o.depth;
  const pts = [P('HF', 1.5, 0)];
  pts.push(P('HS', 1.5 + frontNeck * 0.98, -1.2));
  pts.push(...C({ x: 1.5 + frontNeck, y: -1.2 }, { x: 1.5 + nl * 0.75, y: -1.8 }, { x: 1.5 + nl * 0.95, y: -0.5 }, { x: 1.5 + nl, y: 0.5 }, 4));
  pts.push(P('HB', 1.5 + nl, 0.5));
  pts.push(...C({ x: 1.5 + nl, y: 0.5 }, { x: D + 2, y: H * 0.35 }, { x: D + 1, y: H * 0.9 }, { x: D * 0.62, y: H }, 7));
  pts.push(P('HT', D * 0.62, H));
  pts.push(...C({ x: D * 0.62, y: H }, { x: D * 0.3, y: H + 0.5 }, { x: 0, y: H * 0.8 }, { x: 0, y: H * 0.55 }, 5));
  pts.push(P('HFm', 0, H * 0.55));
  return pts;
}

/** 立领（中心在后中 x=0，向两侧对称展开） */
export function draftCollar(frontNeck, backNeck, o) {
  const h = o.height;
  const half = [P('CBT', 0, h), P('ST', backNeck, h), P('FT', backNeck + frontNeck - 0.5, h - 0.4), P('FB', backNeck + frontNeck, 0.3), P('S', backNeck, 0), P('CB', 0, 0)];
  // 顺时针：后中顶部 → 右侧 → 后中底部
  return half;
}
