// 基于位置的布料求解器 (PBD / Verlet)
// - 拉伸约束：抗拉强、抗压弱 → 自然起皱
// - 弯曲约束：相邻三角形对顶点的距离
// - 缝合约束：两缝边对应点拉合，带限速“拉链式”收拢
// - 人体碰撞 + 摩擦，静止检测后自动休眠（性能）
export class ClothSim {
  constructor(n) {
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.prev = new Float32Array(n * 3);
    this.w = new Float32Array(n).fill(1);       // 逆质量
    this.margin = new Float32Array(n).fill(0.45); // 碰撞厚度（面料厚度 + 分层）
    this.gscale = new Float32Array(n).fill(1);    // 每个粒子的重量系数（按面料克重）
    this.band = new Uint8Array(n);                 // 腰头（有衬、不伸长）
    this.contact = new Uint8Array(n);
    this.side = new Int8Array(n); // 裤腿左右分隔（+1 左腿, −1 右腿）
    this.midY = -1;
    this.stretch = { i: new Uint32Array(0), r: new Float32Array(0) };
    this.bend = { i: new Uint32Array(0), r: new Float32Array(0) };
    this.sew = { i: new Uint32Array(0), r: new Float32Array(0) };
    this.params = { gravity: 1, stretch: 1, compress: 0.25, bend: 0.06, damping: 0.02, friction: 0.5, iterations: 3, substeps: 12, sewSpeed: 1, maxStrain: 1.06 };
    this.time = 0;
    this.sewDone = false;
    this.settled = false;
    this.calmFrames = 0;
    this.energy = 0;
    this.collider = null;
    this._n = new Float32Array(4);
  }
  setStretch(pairs, rest) { this.stretch = { i: pairs, r: rest }; }
  setBend(pairs, rest) { this.bend = { i: pairs, r: rest }; }
  setSew(pairs, rest) { this.sew = { i: pairs, r: rest }; }
  wake(resetSewing = false) { this.settled = false; this.calmFrames = 0; this.afterSew = 0; if (resetSewing) { this.time = 0; this.sewDone = false; } }

  maxSeamGap() {
    const { i } = this.sew, p = this.pos;
    let m = 0;
    for (let k = 0; k < i.length; k += 2) {
      const a = i[k] * 3, b = i[k + 1] * 3;
      const d = Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]);
      if (d > m) m = d;
    }
    return m;
  }

  solvePairs(set, kStretch, kCompress, maxStep) {
    const { i: I, r: R } = set, p = this.pos, w = this.w;
    for (let k = 0, c = 0; k < I.length; k += 2, c++) {
      const a = I[k] * 3, b = I[k + 1] * 3;
      const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < 1e-7) continue;
      const wa = w[I[k]], wb = w[I[k + 1]], ws = wa + wb;
      if (ws === 0) continue;
      let diff = d - R[c];
      const kk = diff > 0 ? kStretch : kCompress;
      if (kk === 0) continue;
      let corr = diff * kk;
      if (maxStep && Math.abs(corr) > maxStep) corr = Math.sign(corr) * maxStep;
      const s = corr / (d * ws);
      p[a] += dx * s * wa; p[a + 1] += dy * s * wa; p[a + 2] += dz * s * wa;
      p[b] -= dx * s * wb; p[b + 1] -= dy * s * wb; p[b + 2] -= dz * s * wb;
    }
  }

  /** 应变限制：任何边被拉长超过 maxStrain 倍时直接投影回去（抑制 PBD 的“橡皮筋”感） */
  limitStrain(maxStrain) {
    const { i: I, r: R } = this.stretch, p = this.pos, w = this.w, gs = this.gscale, ex = maxStrain - 1;
    for (let k = 0, c = 0; k < I.length; k += 2, c++) {
      const a = I[k] * 3, b = I[k + 1] * 3;
      const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2];
      // 重的面料不会因为自重被拉得更长：按重量收紧允许的伸长量
      const g = (gs[I[k]] + gs[I[k + 1]]) * 0.5, bd = this.band[I[k]] && this.band[I[k + 1]];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz), lim = R[c] * (1 + (bd ? 0.008 : g > 1 ? ex / g : ex));
      if (d <= lim || d < 1e-7) continue;
      const wa = w[I[k]], wb = w[I[k + 1]], ws = wa + wb;
      if (!ws) continue;
      const s = (d - lim) / (d * ws);
      p[a] += dx * s * wa; p[a + 1] += dy * s * wa; p[a + 2] += dz * s * wa;
      p[b] -= dx * s * wb; p[b + 1] -= dy * s * wb; p[b + 2] -= dz * s * wb;
    }
  }

  step(frameDt = 1 / 60) {
    if (this.settled || this.n === 0) return false;
    const P = this.params;
    const sub = Math.max(1, P.substeps | 0), h = Math.min(frameDt, 1 / 30) / sub;
    const p = this.pos, q = this.prev, n = this.n, nn = this._n;
    const sewing = !this.sewDone;
    const g = sewing ? 0 : -981 * P.gravity;
    const damp = sewing ? 0.12 : Math.min(0.2, P.damping + (P.air || 0));
    const gs = this.gscale;
    const its = Math.max(1, P.iterations | 0);
    const kS = 1 - Math.pow(1 - Math.min(0.999, P.stretch), 1 / its) ;
    const kC = 1 - Math.pow(1 - Math.min(0.999, P.stretch * P.compress), 1 / its);
    const kB = 1 - Math.pow(1 - Math.min(0.999, P.bend), 1 / its);
    const sewMax = sewing ? 0.45 * P.sewSpeed : 0;
    let e = 0;
    for (let s = 0; s < sub; s++) {
      for (let i = 0; i < n; i++) {
        if (this.w[i] === 0) continue;
        const j = i * 3;
        const vx = (p[j] - q[j]) * (1 - damp), vy = (p[j + 1] - q[j + 1]) * (1 - damp), vz = (p[j + 2] - q[j + 2]) * (1 - damp);
        q[j] = p[j]; q[j + 1] = p[j + 1]; q[j + 2] = p[j + 2];
        p[j] += vx; p[j + 1] += vy + g * gs[i] * h * h; p[j + 2] += vz;
      }
      for (let it = 0; it < its; it++) {
        this.solvePairs(this.stretch, kS, kC, 0);
        if (sewing) this.solvePairs(this.sew, 0.5, 0.5, sewMax / its);
        else this.solvePairs(this.sew, 1, 1, 0);
        if (kB > 0) this.solvePairs(this.bend, kB, kB, 0);
      }
      this.limitStrain(P.maxStrain);
      if (!sewing) this.solvePairs(this.sew, 1, 1, 0); // 缝线硬投影：省道、缝份不会被撑开
      // 碰撞与摩擦（迭代内已交替投影；最后一次同时处理摩擦）
      if (this.collider) {
        const fr = P.friction;
        for (let i = 0; i < n; i++) {
          const j = i * 3;
          if (this.collider(p, j, this.margin[i], nn)) {
            this.contact[i] = 1;
            // 位置级库仑摩擦：静摩擦锁定，动摩擦按穿透深度衰减
            const depth = nn[3];
            let dx = p[j] - q[j], dy = p[j + 1] - q[j + 1], dz = p[j + 2] - q[j + 2];
            let dn = dx * nn[0] + dy * nn[1] + dz * nn[2];
            let tx = dx - dn * nn[0], ty = dy - dn * nn[1], tz = dz - dn * nn[2];
            const tl = Math.sqrt(tx * tx + ty * ty + tz * tz);
            const muS = fr * 1.2, muK = fr * 0.8;
            let k = 1;
            if (tl > 1e-9) k = tl < muS * depth ? 1 : Math.min(1, muK * depth / tl);
            else k = 0;
            p[j] -= tx * k; p[j + 1] -= ty * k; p[j + 2] -= tz * k;
            // 速度：去掉法向（非弹性），保留剩余切向
            tx *= (1 - k); ty *= (1 - k); tz *= (1 - k);
            q[j] = p[j] - tx; q[j + 1] = p[j + 1] - ty; q[j + 2] = p[j + 2] - tz;
          } else this.contact[i] = 0;
          const sd = this.side[i];
          if (sd && p[j + 1] < this.midY) {
            const lim = 0.5 + (this.midY - p[j + 1]) * 0.08;
            if (sd > 0 ? p[j] < lim : p[j] > -lim) { p[j] = sd * lim; q[j] = p[j]; }
          }
        }
      }
      // 额外的碰撞（立裁：布碰布、叠层）；没设置时什么都不做
      if (this.post) this.post(p, q, this.w);
    }
    for (let i = 0; i < n * 3; i += 3) {
      const vx = p[i] - q[i], vy = p[i + 1] - q[i + 1], vz = p[i + 2] - q[i + 2];
      e += vx * vx + vy * vy + vz * vz;
    }
    this.energy = Math.sqrt(e / Math.max(1, n)) / h; // 平均速度 cm/s
    this.time += frameDt;
    if (sewing) {
      const gap = this.maxSeamGap();
      if ((gap < 0.8 && this.time > 0.3) || this.time > 4) { this.sewDone = true; this.calmFrames = 0; }
    } else {
      if (this.energy < 1.2) this.calmFrames++; else this.calmFrames = 0;
      this.afterSew = (this.afterSew || 0) + frameDt;
      if (this.calmFrames > 40 || this.time > 25 || (this.afterSew > 6 && this.energy < 10)) this.settled = true;
    }
    return true;
  }
}
