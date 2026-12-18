// 参数化人台：由围度生成躯干截面轮廓、四肢链、头部；
// 同一份数据同时用于 ① 三维网格 ② 布料碰撞 ③ 制版关键高度（地标）。
// 坐标：cm，y 向上，地面 y=0，正面朝 +z，人台左侧为 +x。

import { completeM } from './sizes.js';

const ellipsePerim = (a, b) => Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

export function createBody(M0, gender = 'female') {
  const M = completeM(M0, gender);
  const H = M.H, fem = gender === 'female';
  // ---- 地标高度：全部由尺码表的长度量推出来（不再按身高比例估）----
  const yWaist = M.WH;                    // 腰围高
  const yC7 = yWaist + M.BL - (M.vs || 0); // 第七颈椎点（后颈点）= 腰围高 + 背长（英美尺码背长沿曲线量，减去 vs）
  const ySNP = yC7 + (fem ? 2 : 2.3);     // 颈侧点比后颈点高约 2 cm（原型后领深）
  const ySP = ySNP - (fem ? 4.8 : 5.4);   // 肩点：肩斜约 20°
  const yBust = ySNP - M.BD * 0.94;       // 胸高沿体表量，竖直落差约 0.94 倍
  const yArmpit = yC7 - M.BL * (fem ? 0.47 : 0.48);  // 腋窝水平：比 BP 高约 3 cm
  const yHip = yWaist - M.WL, yCrotch = yWaist - M.CR;
  const yC = yCrotch + 1.5;               // 躯干截面最下一档（裆底）
  const yNeckTop = ySNP + (fem ? 0.052 : 0.04) * H;   // 颈部（女装人台颈子修长一点）
  // ---- 躯干截面关键帧 (高度, 围度或直接半径, 前/后深度比) ----
  const mid = (a, b, t) => a + (b - a) * t;
  const keys = fem ? [
    [yC, { c: M.Hp * 0.50, kF: .80, kB: .90 }],
    [yC + 0.016 * H, { c: M.Hp * 0.86, kF: .74, kB: .88 }],
    // 年轻纤细的体型：围度不变，截面更圆（正面看腰、胯更窄），臀部后面更翘
    [yHip, { c: M.Hp * 0.955, kF: .72, kB: .88 }],   // 臀部后面的鼓起由人台上的臀部体块补上，围度按臀围校准
    [mid(yHip, yWaist, 0.52), { c: (M.Hp + M.W) / 2 + 0.6, kF: .74, kB: .80 }],
    [yWaist, { c: M.W, kF: .78, kB: .74 }],
    [mid(yWaist, yBust, 0.47), { c: M.W + (M.B - M.W) * 0.40, kF: .77, kB: .69 }],
    [yBust, { c: M.B * 0.83, kF: .80, kB: .62 }],   // 胸部的鼓起由人台上两个胸峰体块补上（formMesh），围度按胸围校准
    [mid(yBust, ySP, 0.3), { c: M.B * 0.87, kF: .74, kB: .62 }],
    [mid(yBust, ySP, 0.62), { c: M.B * 0.91, kF: .60, kB: .58 }],
    [ySP - 0.3, { rx: M.S / 2 - 2.7, rzF: 6.0, rzB: 7.0 }],
    [mid(ySP, ySNP, 0.55), { rx: 8.4, rzF: 5.6, rzB: 6.1 }],
    [ySNP, { c: M.N, kF: .92, kB: .92 }],
    [mid(ySNP, yNeckTop, 0.45), { c: M.N * 0.9, kF: .94, kB: .94 }],
    [yNeckTop, { c: M.N * 0.87, kF: .94, kB: .94 }],
  ] : [
    [yC, { c: M.Hp * 0.50, kF: .80, kB: .86 }],
    [yC + 0.016 * H, { c: M.Hp * 0.88, kF: .74, kB: .82 }],
    [yHip, { c: M.Hp, kF: .74, kB: .82 }],
    [mid(yHip, yWaist, 0.52), { c: (M.Hp + M.W) / 2, kF: .74, kB: .74 }],
    [yWaist, { c: M.W, kF: .76, kB: .70 }],
    [mid(yWaist, yBust, 0.5), { c: M.W + (M.B - M.W) * 0.5, kF: .74, kB: .68 }],
    [yBust, { c: M.B, kF: .78, kB: .66 }],
    [mid(yBust, ySP, 0.3), { c: M.B * 1.0, kF: .68, kB: .64 }],
    [mid(yBust, ySP, 0.62), { c: M.B * 0.97, kF: .60, kB: .58 }],
    [ySP - 0.3, { rx: M.S / 2 - 2.4, rzF: 7.5, rzB: 8.5 }],
    [mid(ySP, ySNP, 0.55), { rx: 10.0, rzF: 6.8, rzB: 7.2 }],
    [ySNP, { c: M.N, kF: .92, kB: .92 }],
    [yNeckTop, { c: M.N * 0.93, kF: .92, kB: .92 }],
  ];
  const K = keys.map(([y, k]) => {
    let rx, rzF, rzB;
    if (k.c) {
      rx = k.c * 2 / (ellipsePerim(1, k.kF) + ellipsePerim(1, k.kB));
      rzF = rx * k.kF; rzB = rx * k.kB;
    } else ({ rx, rzF, rzB } = k);
    return { y, rx, rzF, rzB };
  });
  const y0 = K[0].y, y1 = K[K.length - 1].y, STEP = 0.5;
  const nT = Math.ceil((y1 - y0) / STEP) + 1;
  const TX = new Float32Array(nT), TF = new Float32Array(nT), TB = new Float32Array(nT);
  for (let i = 0; i < nT; i++) {
    const y = Math.min(y1, y0 + i * STEP);
    let j = 0; while (j < K.length - 2 && K[j + 1].y < y) j++;
    const a = K[Math.max(0, j - 1)], b = K[j], c = K[j + 1], d = K[Math.min(K.length - 1, j + 2)];
    const t = (y - b.y) / (c.y - b.y);
    TX[i] = Math.max(1, catmull(a.rx, b.rx, c.rx, d.rx, t));
    TF[i] = Math.max(1, catmull(a.rzF, b.rzF, c.rzF, d.rzF, t));
    TB[i] = Math.max(1, catmull(a.rzB, b.rzB, c.rzB, d.rzB, t));
  }
  function torsoAt(y) {
    if (y < y0 || y > y1) return null;
    const f = (y - y0) / STEP, i = Math.min(nT - 2, Math.floor(f)), t = f - i;
    return { rx: TX[i] + (TX[i + 1] - TX[i]) * t, rzF: TF[i] + (TF[i + 1] - TF[i]) * t, rzB: TB[i] + (TB[i + 1] - TB[i]) * t };
  }
  const maxR = y => { const s = torsoAt(Math.min(y1, Math.max(y0, y))); return Math.max(s.rx, s.rzF, s.rzB); };

  // ---- 地标 (制版用) ----
  const hipS = torsoAt(yHip);
  const lm = {
    H, yNeck: yC7, ySNP, yNeckTop: y1, ySP, yArmpit, yBust,
    yWaist, yHip, yCrotch, yKnee: 0.285 * H,
    yAnkle: 0.045 * H, legX: hipS.rx * 0.56,
    bpX: M.BS / 2, SL: M.SL,
  };

  // ---- 四肢链 ----
  const thigh = M.Hp * 0.54 / (2 * Math.PI);
  const legChain = side => {
    // 双脚略分开站立，大腿内侧留出布料空间
    const s = side, x = lm.legX * s;
    const c = yC; // 裆底高度：腿长随股上变化
    return [
      { x: x, y: c * 1.051, z: 0, r: thigh },
      { x: x * 1.06, y: c * 0.885, z: 0, r: M.Hp * 0.52 / (2 * Math.PI) },
      { x: x * 1.2, y: 0.285 * H, z: 0.3, r: M.Hp * 0.38 / (2 * Math.PI) },
      { x: x * 1.26, y: 0.215 * H, z: -0.6, r: M.Hp * 0.37 / (2 * Math.PI) },
      { x: x * 1.36, y: 0.065 * H, z: -0.3, r: M.Hp * 0.235 / (2 * Math.PI) },
      { x: x * 1.38, y: 0.035 * H, z: 0, r: M.Hp * 0.22 / (2 * Math.PI) },
    ];
  };
  const ALPHA = 45 * Math.PI / 180; // A 字姿态
  const ua = M.A / (2 * Math.PI);
  const armChain = side => {
    const J = { x: side * (M.S / 2 - 3.5), y: ySP - 2.5, z: -0.5 };
    const d = { x: side * Math.sin(ALPHA), y: -Math.cos(ALPHA), z: 0 };
    const at = (s, r) => ({ x: J.x + d.x * s, y: J.y + d.y * s, z: J.z + d.z * s, r, s });
    const L1 = M.SL * 0.57 + 2.5, L2 = M.SL * 0.43;   // 上臂 / 前臂（袖长从肩点量，关节在肩点内侧下方）
    return {
      J, d, out: { x: side * Math.cos(ALPHA), y: Math.sin(ALPHA), z: 0 },
      pts: [at(0, ua * 1.15), at(L1 * 0.4, ua * 1.02), at(L1, ua * 0.82), at(L1 + L2 * 0.3, ua * 0.84), at(L1 + L2, ua * 0.58)],
      hand: { ...at(L1 + L2 + 0.05 * H, 0), rx: 2.8, ry: 0.055 * H, rz: 1.6 },
    };
  };
  const arms = [armChain(1), armChain(-1)];
  const legs = [legChain(1), legChain(-1)];
  const head = { x: 0, y: y1 + 0.068 * H - 3.5, z: 1, rx: 0.047 * H, ry: 0.068 * H, rz: 0.058 * H };
  const feet = [1, -1].map(s => ({ x: s * lm.legX * 1.38, y: 0.02 * H, z: 4, rx: 4.2, ry: 0.022 * H, rz: 0.075 * H }));
  const ellipsoids = [head, ...arms.map(a => a.hand), ...feet];
  const armRadiusAt = s => { // 沿手臂距离 s 处半径
    const p = arms[0].pts;
    if (s <= 0) return p[0].r;
    for (let i = 0; i < p.length - 1; i++) if (s <= p[i + 1].s) return p[i].r + (p[i + 1].r - p[i].r) * (s - p[i].s) / (p[i + 1].s - p[i].s);
    return p[p.length - 1].r;
  };
  const legAt = (y, side = 1) => { // 腿部截面中心与半径
    const c = legs[side > 0 ? 0 : 1];
    if (y >= c[0].y) return { x: c[0].x, r: c[0].r };
    for (let i = 0; i < c.length - 1; i++) if (y >= c[i + 1].y) {
      const t = (y - c[i].y) / (c[i + 1].y - c[i].y);
      return { x: c[i].x + (c[i + 1].x - c[i].x) * t, r: c[i].r + (c[i + 1].r - c[i].r) * t };
    }
    const l = c[c.length - 1]; return { x: l.x, r: l.r };
  };

  // ---- 碰撞：躯干隐式面（水平径向有符号距离 + 数值梯度） ----
  function sdTorso(x, y, z) {
    const s = torsoAt(y);
    if (!s) return 99;
    const rz = z >= 0 ? s.rzF : s.rzB;
    const u = x / s.rx, v = z / rz;
    const d = Math.sqrt(u * u + v * v);
    const rho = Math.sqrt(x * x + z * z);
    if (d < 1e-5) return -Math.min(s.rx, rz);
    return rho * (1 - 1 / d);
  }
  const chains = [...legs, ...arms.map(a => a.pts)];

  /**
   * 将点推出人体表面。返回 true 表示发生接触，法线写入 nOut。
   * p: Float32Array, i: 起始下标
   */
  // 四肢/椭球的包围盒，快速剔除
  const chainBox = c => {
    let a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9], r = 0;
    for (const q of c) { a = [Math.min(a[0], q.x), Math.min(a[1], q.y), Math.min(a[2], q.z)]; b = [Math.max(b[0], q.x), Math.max(b[1], q.y), Math.max(b[2], q.z)]; r = Math.max(r, q.r); }
    return [a[0] - r - 3, a[1] - r - 3, a[2] - r - 3, b[0] + r + 3, b[1] + r + 3, b[2] + r + 3];
  };
  let boxes = null;

  // 与可见人台完全一致的距离场网格（由 formMesh 生成后挂上）。有网格时用它做碰撞，
  // 避免“看到的人台”与“碰撞体”不一致造成的穿模（肩、臀的平滑过渡处最明显）。
  let grid = null;
  function setGrid(g) { grid = g; }
  function gridD(x, y, z) {
    const { V, nx, ny, nz, min, h } = grid;
    let fx = (x - min[0]) / h, fy = (y - min[1]) / h, fz = (z - min[2]) / h;
    if (fx < 0 || fy < 0 || fz < 0 || fx >= nx - 1 || fy >= ny - 1 || fz >= nz - 1) return 99;
    const i = fx | 0, j = fy | 0, k = fz | 0; fx -= i; fy -= j; fz -= k;
    const o = i + nx * (j + ny * k), sx = 1, sy = nx, sz = nx * ny;
    const c00 = V[o] + (V[o + sx] - V[o]) * fx, c10 = V[o + sy] + (V[o + sy + sx] - V[o + sy]) * fx;
    const c01 = V[o + sz] + (V[o + sz + sx] - V[o + sz]) * fx, c11 = V[o + sz + sy] + (V[o + sz + sy + sx] - V[o + sz + sy]) * fx;
    const c0 = c00 + (c10 - c00) * fy, c1 = c01 + (c11 - c01) * fy;
    return c0 + (c1 - c0) * fz;
  }
  function sdBody(x, y, z) { return grid ? gridD(x, y, z) : Math.min(sdTorso(x, y, z), 99); }

  function collide(p, i, margin, nOut) {
    if (grid) return collideGrid(p, i, margin, nOut);
    let x = p[i], y = p[i + 1], z = p[i + 2], hit = false;
    const x0 = x, y0_ = y, z0 = z;
    if (!boxes) boxes = chains.map(chainBox);
    // 躯干
    if (y > y0 - 1 && y < y1 + 1) {
      const sd = sdTorso(x, y, z);
      if (sd < margin) {
        const h = 0.25;
        let gx = (sdTorso(x + h, y, z) - sdTorso(x - h, y, z)) / (2 * h);
        let gy = (sdTorso(x, y + h, z) - sdTorso(x, y - h, z)) / (2 * h);
        let gz = (sdTorso(x, y, z + h) - sdTorso(x, y, z - h)) / (2 * h);
        if (Math.abs(gy) > 50) gy = 0;
        const g2 = gx * gx + gy * gy + gz * gz;
        if (g2 > 1e-6 && g2 < 1e4) {
          const k = (margin - sd) / g2;
          x += gx * k; y += gy * k; z += gz * k;
          const gl = Math.sqrt(g2);
          nOut[0] = gx / gl; nOut[1] = gy / gl; nOut[2] = gz / gl; hit = true;
        }
      }
    }
    // 四肢 (锥形胶囊链)
    for (let c = 0; c < chains.length; c++) {
      const ch = chains[c], bx = boxes[c];
      if (x < bx[0] || y < bx[1] || z < bx[2] || x > bx[3] || y > bx[4] || z > bx[5]) continue;
      for (let k = 0; k < ch.length - 1; k++) {
        const a = ch[k], b = ch[k + 1];
        const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
        const L2 = abx * abx + aby * aby + abz * abz;
        let t = ((x - a.x) * abx + (y - a.y) * aby + (z - a.z) * abz) / L2;
        if (t < -0.3 || t > 1.3) continue;
        t = Math.max(0, Math.min(1, t));
        const cx = a.x + abx * t, cy = a.y + aby * t, cz = a.z + abz * t;
        const r = a.r + (b.r - a.r) * t + margin;
        let dx = x - cx, dy = y - cy, dz = z - cz;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < r * r && d2 > 1e-8) {
          const d = Math.sqrt(d2), s = r / d;
          x = cx + dx * s; y = cy + dy * s; z = cz + dz * s;
          nOut[0] = dx / d; nOut[1] = dy / d; nOut[2] = dz / d; hit = true;
        }
      }
    }
    // 椭球：头、手、脚
    for (let e = 0; e < ellipsoids.length; e++) {
      const E = ellipsoids[e];
      if (Math.abs(x - E.x) > E.rx + 2 || Math.abs(y - E.y) > E.ry + 2 || Math.abs(z - E.z) > E.rz + 2) continue;
      const qx = (x - E.x) / (E.rx + margin), qy = (y - E.y) / (E.ry + margin), qz = (z - E.z) / (E.rz + margin);
      const d = Math.sqrt(qx * qx + qy * qy + qz * qz);
      if (d < 1 && d > 1e-5) {
        x = E.x + (x - E.x) / d; y = E.y + (y - E.y) / d; z = E.z + (z - E.z) / d;
        let nx = qx / (E.rx + margin), ny = qy / (E.ry + margin), nz = qz / (E.rz + margin);
        const nl = Math.hypot(nx, ny, nz) || 1;
        nOut[0] = nx / nl; nOut[1] = ny / nl; nOut[2] = nz / nl; hit = true;
      }
    }
    if (y < 0.3) { y = 0.3; nOut[0] = 0; nOut[1] = 1; nOut[2] = 0; hit = true; }
    p[i] = x; p[i + 1] = y; p[i + 2] = z;
    if (hit) nOut[3] = Math.hypot(x - x0, y - y0_, z - z0);
    return hit;
  }

  function collideGrid(p, i, margin, nOut) {
    let x = p[i], y = p[i + 1], z = p[i + 2], hit = false;
    const x0 = x, y0_ = y, z0 = z;
    let d = gridD(x, y, z);
    if (d < margin) {
      for (let it = 0; it < 2 && d < margin; it++) {
        const e = 0.35;
        let gx = gridD(x + e, y, z) - gridD(x - e, y, z), gy = gridD(x, y + e, z) - gridD(x, y - e, z), gz = gridD(x, y, z + e) - gridD(x, y, z - e);
        const gl = Math.sqrt(gx * gx + gy * gy + gz * gz);
        if (gl < 1e-6 || gl > 50) break;
        gx /= gl; gy /= gl; gz /= gl;
        const push = margin - d;
        x += gx * push; y += gy * push; z += gz * push;
        nOut[0] = gx; nOut[1] = gy; nOut[2] = gz; hit = true;
        d = gridD(x, y, z);
      }
    }
    // 头（可见人台不含头部，但帽子要挂住）
    const E = head;
    if (E && Math.abs(x - E.x) < E.rx + 2 && Math.abs(y - E.y) < E.ry + 2 && Math.abs(z - E.z) < E.rz + 2) {
      const qx = (x - E.x) / (E.rx + margin), qy = (y - E.y) / (E.ry + margin), qz = (z - E.z) / (E.rz + margin);
      const dd = Math.sqrt(qx * qx + qy * qy + qz * qz);
      if (dd < 1 && dd > 1e-5) {
        x = E.x + (x - E.x) / dd; y = E.y + (y - E.y) / dd; z = E.z + (z - E.z) / dd;
        const nx = qx / (E.rx + margin), ny = qy / (E.ry + margin), nz = qz / (E.rz + margin), nl = Math.hypot(nx, ny, nz) || 1;
        nOut[0] = nx / nl; nOut[1] = ny / nl; nOut[2] = nz / nl; hit = true;
      }
    }
    if (y < 0.3) { y = 0.3; nOut[0] = 0; nOut[1] = 1; nOut[2] = 0; hit = true; }
    p[i] = x; p[i + 1] = y; p[i + 2] = z;
    if (hit) nOut[3] = Math.hypot(x - x0, y - y0_, z - z0);
    return hit;
  }

  return { M, gender, H, lm, torsoAt, maxR, y0, y1, arms, legs, head, feet, armRadiusAt, legAt, collide, setGrid, sdBody, hasGrid: () => !!grid, ALPHA };
}
