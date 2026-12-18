// 立裁人台网格（参照美式 Wolf 立裁人台）：躯干 + 颈桩（平切，金属颈盖）+ 平切的肩部（金属臂板）
// + 圆润的下摆（到大腿根，平底板）；做裤子时换成带腿的裤装人台，做袖子时装上布手臂。
// 用“平滑并集”合成一个隐式曲面，再用 Surface Nets 提取成一整块无缝网格。
// 同时生成人台上的黑色斜纹标记带（前中/后中/侧缝/公主线/肩线/领根/胸腰臀围线）。

const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

/** 人台各部分的尺寸（臂板、底边、颈盖位置），网格、碰撞和金属件共用 */
export function formGeom(body) {
  const { lm, M } = body;
  const S = M.S, ySP = lm.ySP;
  const xCut = S / 2 - 0.8;                                  // 肩部平切位置（臂板）
  const dl = { a: [S / 2 - 9, ySP - 3.2, -0.6], b: [S / 2 - 0.2, ySP - 4.6, -0.9], r: 5.1 };   // 三角肌 / 袖窿体块
  return { xCut, dl, yBot: lm.yCrotch - 2, yHipL: lm.yHip, yAnk: lm.yAnkle + 1.5 };
}

export function makeFormSDF(body, withHead = false, withArms = true, withLegs = true) {
  const { torsoAt, y0, y1, H } = body;
  const FG = formGeom(body), sHip = torsoAt(FG.yHipL);
  // 手：从手腕顺着手臂方向延伸的“手套”形
  const arms = body.arms.map(a => {
    const w = a.pts[a.pts.length - 1];
    const L = 0.1 * H;
    return [...a.pts, { x: w.x + a.d.x * L * 0.55, y: w.y + a.d.y * L * 0.55, z: w.z + 0.3, r: w.r * 1.05 }, { x: w.x + a.d.x * L, y: w.y + a.d.y * L, z: w.z + 0.6, r: w.r * 0.62 }];
  });
  const legs = body.legs.map(l => [...l, { x: l[l.length - 1].x, y: 0.012 * H, z: 0, r: l[l.length - 1].r * 0.95 }]);
  const head = body.head;
  const feet = body.feet;

  // ---- Wolf 人台的体表细节 ----
  const lm = body.lm, M = body.M, fem = body.gender !== 'male';
  // 颈部前倾约 10°：从颈根往上 6 cm 内平滑起倾（突然起倾会让距离场在颈根处折一下，拖布时布会被猛拽一下）
  const yN0 = lm.ySNP - 4, tilt = 0.18, ramp = 6;
  const zShift = y => y <= yN0 ? 0 : y < yN0 + ramp ? tilt * (y - yN0) ** 2 / (2 * ramp) : tilt * (y - yN0 - ramp / 2);
  const sB = torsoAt(lm.yBust), kB = Math.sqrt(M.B / 84);
  // 两个胸峰（中间平滑填满，像真人台的“胸桥”）
  // 年轻的胸型：胸峰位置高一点、圆而小巧（不往下坠）
  const bust = fem ? [1, -1].map(sd => ({ x: sd * lm.bpX * 0.95, y: lm.yBust - 0.2, z: sB.rzF * 0.44, rx: 5.9 * kB, ry: 6.2 * kB, rz: sB.rzF * 0.56 + 2.6 * kB })) : [];
  // 肩胛骨：后背上部两块很浅的鼓起
  const yBl = lm.yBust + (lm.ySP - lm.yBust) * 0.42, sBl = torsoAt(yBl);
  const blades = [1, -1].map(sd => ({ x: sd * sBl.rx * 0.42, y: yBl, z: -sBl.rzB + 2.6, rx: 6.2, ry: 8.5, rz: 3.0 }));
  // 臀部：后腰下方的圆润鼓起
  // 臀部：位置高、圆翘（年轻体型）
  const sSeat = torsoAt(lm.yHip + 4), seat = fem ? [{ x: 0, y: lm.yHip + 3.6, z: -sSeat.rzB + 3.2, rx: sSeat.rx * 0.76, ry: 9.6, rz: 4.8 }] : [];
  function sdTorso(x, y, z) {
    const yc = Math.min(y1, Math.max(y0, y));
    const s = torsoAt(yc);
    z -= zShift(yc);
    const rz = z >= 0 ? s.rzF : s.rzB;
    const u = x / s.rx, v = z / rz;
    const d = Math.sqrt(u * u + v * v);
    const rho = Math.sqrt(x * x + z * z);
    const radial = d < 1e-6 ? -Math.min(s.rx, rz) : rho * (1 - 1 / d);
    return Math.max(radial, y0 - y, y - y1);
  }
  function sdChain(ch, x, y, z) {
    let best = 1e9;
    for (let i = 0; i < ch.length - 1; i++) {
      const a = ch[i], b = ch[i + 1];
      const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z;
      const L2 = bx * bx + by * by + bz * bz;
      let t = ((x - a.x) * bx + (y - a.y) * by + (z - a.z) * bz) / L2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = x - a.x - bx * t, dy = y - a.y - by * t, dz = z - a.z - bz * t;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) - (a.r + (b.r - a.r) * t);
      if (d < best) best = d;
    }
    return best;
  }
  function sdEll(E, x, y, z) {
    const px = (x - E.x) / E.rx, py = (y - E.y) / E.ry, pz = (z - E.z) / E.rz;
    const k0 = Math.sqrt(px * px + py * py + pz * pz);
    const qx = px / E.rx, qy = py / E.ry, qz = pz / E.rz;
    const k1 = Math.sqrt(qx * qx + qy * qy + qz * qz);
    return k1 < 1e-9 ? -Math.min(E.rx, E.ry, E.rz) : k0 * (k0 - 1) / k1;
  }
  // 臀下体块：从臀围线往下略收，到大腿根平切，底边倒圆（Wolf 人台的下摆）
  function sdLower(x, y, z) {
    const t = Math.min(1, Math.max(0, (FG.yHipL - y) / (FG.yHipL - FG.yBot)));
    const k = 1 - 0.09 * t * t;
    const rx = sHip.rx * k, rz = (z >= 0 ? sHip.rzF * 0.98 : sHip.rzB * (1 - 0.06 * t)) * k;
    const u = x / rx, v = z / rz, dd = Math.sqrt(u * u + v * v), rho = Math.sqrt(x * x + z * z);
    const radial = dd < 1e-6 ? -Math.min(rx, rz) : rho * (1 - 1 / dd);
    const r = 1.6, qx = radial + r, qy = FG.yBot - y + r;
    const bottom = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
    return Math.max(bottom, y - FG.yHipL);   // 顶面正好在臀围线：那里躯干和下摆体块一样大、都竖直，接得上，不起棱
  }
  // 三角肌体块（两侧），没装手臂时在 xCut 处平切
  const dl = FG.dl;
  function sdDelt(x, y, z) {
    const ax = Math.abs(x), A = dl.a, B = dl.b;
    const bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], L2 = bx * bx + by * by + bz * bz;
    let t = ((ax - A[0]) * bx + (y - A[1]) * by + (z - A[2]) * bz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
    return Math.hypot(ax - A[0] - bx * t, y - A[1] - by * t, z - A[2] - bz * t) - dl.r;
  }
  // 没装手臂时：圆润的肩头（像高级立裁人台，不切平、不装臂板），肩头刚过肩点，往下顺到腋下
  // 做法：一根上粗下细的圆柱（肩头 → 腋下），肩头圆、下面顺着收进躯干侧面，没有吊在外面的“球”
  const sArm = torsoAt(lm.yArmpit + 0.5);
  // 肩头小巧、圆润、略往下溜（年轻女性的肩型）
  const capA = { x: M.S / 2 - 4.0, y: lm.ySP - 2.9, z: -0.8, r: 4.0 }, capB = { x: sArm.rx - 3.0, y: lm.yArmpit + 0.5, z: -0.6, r: 2.9 };
  function sdCap(x, y, z) {
    const ax = Math.abs(x), bx = capB.x - capA.x, by = capB.y - capA.y, bz = capB.z - capA.z, L2 = bx * bx + by * by + bz * bz;
    let t = ((ax - capA.x) * bx + (y - capA.y) * by + (z - capA.z) * bz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
    return Math.hypot(ax - capA.x - bx * t, y - capA.y - by * t, z - capA.z - bz * t) - (capA.r + (capB.r - capA.r) * t);
  }
  return function sdf(x, y, z) {
    let d = sdTorso(x, y, z);
    for (const E of bust) d = smin(d, sdEll(E, x, y, z), 3.4);
    for (const E of blades) d = smin(d, sdEll(E, x, y, z), 3.0);
    for (const E of seat) d = smin(d, sdEll(E, x, y, z), 4.0);
    d = withArms ? smin(d, sdDelt(x, y, z), 2.6) : smin(d, sdCap(x, y, z), 3.4);
    if (withLegs) {
      d = smin(d, Math.min(sdChain(legs[0], x, y, z), sdChain(legs[1], x, y, z)), 3.2);
      d = Math.max(d, FG.yAnk - y);                       // 裤装人台：腿到脚踝平切
    } else d = smin(d, sdLower(x, y, z), 1.4);
    if (withArms) d = smin(d, Math.min(sdChain(arms[0], x, y, z), sdChain(arms[1], x, y, z)), 2.4);
    if (withHead) d = smin(d, sdEll(head, x, y, z), 2.2);
    return d;
  };
}

/**
 * Surface Nets 网格化
 * @returns { positions, normals, uvs, indices }
 */
/** 只生成碰撞距离场（测试 / 无渲染时用） */
export function attachGrid(body, h = 0.9, opts = {}) {
  const sdf = makeFormSDF(body, false, opts.arms !== false, opts.legs !== false), H = body.H;
  const reach = body.arms[0].pts[body.arms[0].pts.length - 1].x + 0.12 * H;
  const min = [-reach - 4, -1, -26], max = [reach + 4, body.y1 + 3, 28];
  const nx = Math.ceil((max[0] - min[0]) / h) + 1, ny = Math.ceil((max[1] - min[1]) / h) + 1, nz = Math.ceil((max[2] - min[2]) / h) + 1;
  const V = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) { const z = min[2] + k * h; for (let j = 0; j < ny; j++) { const y = min[1] + j * h; const row = nx * (j + ny * k); for (let i = 0; i < nx; i++) V[row + i] = sdf(min[0] + i * h, y, z); } }
  body.setGrid({ V, nx, ny, nz, min, h });
}

export function buildFormMesh(body, h = 0.9, opts = {}) {
  // opts.arms === false：不带手臂（肩部平切装臂板）；opts.legs === false：不带腿（到大腿根平底）
  // opts.grid === false：不替换 body 的碰撞网格（立裁台的「无手臂」备用网格用）
  const withArms = opts.arms !== false, withLegs = opts.legs !== false;
  const sdf = makeFormSDF(body, false, withArms, withLegs);
  const H = body.H;
  const reach = body.arms[0].pts[body.arms[0].pts.length - 1].x + 0.12 * H;
  const min = [-reach - 4, -1, -26], max = [reach + 4, body.y1 + 3, 28];
  const nx = Math.ceil((max[0] - min[0]) / h) + 1, ny = Math.ceil((max[1] - min[1]) / h) + 1, nz = Math.ceil((max[2] - min[2]) / h) + 1;
  const V = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) { const z = min[2] + k * h; for (let j = 0; j < ny; j++) { const y = min[1] + j * h; const row = nx * (j + ny * k); for (let i = 0; i < nx; i++) V[row + i] = sdf(min[0] + i * h, y, z); } }
  if (body.setGrid && opts.grid !== false) body.setGrid({ V, nx, ny, nz, min, h });
  const idx = (i, j, k) => i + nx * (j + ny * k);
  const cx = nx - 1, cy = ny - 1;
  const cellV = new Int32Array(cx * cy * (nz - 1)).fill(-1);
  const pos = [];
  const cidx = (i, j, k) => i + cx * (j + cy * k);
  const corners = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cv = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let neg = 0;
    for (let c = 0; c < 8; c++) { const o = corners[c]; cv[c] = V[idx(i + o[0], j + o[1], k + o[2])]; if (cv[c] < 0) neg++; }
    if (neg === 0 || neg === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of edges) {
      const va = cv[a], vb = cv[b];
      if ((va < 0) === (vb < 0)) continue;
      const t = va / (va - vb), A = corners[a], B = corners[b];
      sx += A[0] + (B[0] - A[0]) * t; sy += A[1] + (B[1] - A[1]) * t; sz += A[2] + (B[2] - A[2]) * t; n++;
    }
    cellV[cidx(i, j, k)] = pos.length / 3;
    pos.push(min[0] + (i + sx / n) * h, min[1] + (j + sy / n) * h, min[2] + (k + sz / n) * h);
  }
  // 小幅投影到真实曲面，让网格更圆润
  const grad = (x, y, z) => {
    const e = 0.15;
    const gx = sdf(x + e, y, z) - sdf(x - e, y, z), gy = sdf(x, y + e, z) - sdf(x, y - e, z), gz = sdf(x, y, z + e) - sdf(x, y, z - e);
    const L = Math.hypot(gx, gy, gz) || 1;
    return [gx / L, gy / L, gz / L];
  };
  const nrm = new Float32Array(pos.length);
  for (let v = 0; v < pos.length; v += 3) {
    let x = pos[v], y = pos[v + 1], z = pos[v + 2];
    for (let it = 0; it < 2; it++) { const d = sdf(x, y, z), g = grad(x, y, z); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; }
    pos[v] = x; pos[v + 1] = y; pos[v + 2] = z;
    const g = grad(x, y, z); nrm[v] = g[0]; nrm[v + 1] = g[1]; nrm[v + 2] = g[2];
  }
  const ind = [];
  const quad = (a, b, c, d, axis, outPositive) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    // 以面法线与外向方向一致来决定绕序
    const P = i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    const pa = P(a), pb = P(b), pc = P(c);
    const ux = pb[0] - pa[0], uy = pb[1] - pa[1], uz = pb[2] - pa[2], wx = pc[0] - pa[0], wy = pc[1] - pa[1], wz = pc[2] - pa[2];
    const n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
    const flip = (n[axis] > 0) !== outPositive;
    if (flip) ind.push(a, c, b, a, d, c); else ind.push(a, b, c, a, c, d);
  };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const v0 = V[idx(i, j, k)];
    if (i < nx - 1 && j > 0 && k > 0) { const v1 = V[idx(i + 1, j, k)]; if ((v0 < 0) !== (v1 < 0)) quad(cellV[cidx(i, j - 1, k - 1)], cellV[cidx(i, j, k - 1)], cellV[cidx(i, j, k)], cellV[cidx(i, j - 1, k)], 0, v1 > v0); }
    if (j < ny - 1 && i > 0 && k > 0) { const v1 = V[idx(i, j + 1, k)]; if ((v0 < 0) !== (v1 < 0)) quad(cellV[cidx(i - 1, j, k - 1)], cellV[cidx(i - 1, j, k)], cellV[cidx(i, j, k)], cellV[cidx(i, j, k - 1)], 1, v1 > v0); }
    if (k < nz - 1 && i > 0 && j > 0) { const v1 = V[idx(i, j, k + 1)]; if ((v0 < 0) !== (v1 < 0)) quad(cellV[cidx(i - 1, j - 1, k)], cellV[cidx(i, j - 1, k)], cellV[cidx(i, j, k)], cellV[cidx(i - 1, j, k)], 2, v1 > v0); }
  }
  // 盒式投影 UV（亚麻纹理用）
  const TILE = 2.4;
  const uvs = new Float32Array(pos.length / 3 * 2);
  for (let v = 0, u = 0; v < pos.length; v += 3, u += 2) {
    const ax = Math.abs(nrm[v]), ay = Math.abs(nrm[v + 1]), az = Math.abs(nrm[v + 2]);
    let a, b;
    if (ay > ax && ay > az) { a = pos[v]; b = pos[v + 2]; } else if (ax > az) { a = pos[v + 2]; b = pos[v + 1]; } else { a = pos[v]; b = pos[v + 1]; }
    uvs[u] = a / TILE; uvs[u + 1] = b / TILE;
  }
  return { positions: Float32Array.from(pos), normals: nrm, uvs, indices: ind.length > 65535 ? Uint32Array.from(ind) : Uint16Array.from(ind), sdf, grad, opts: { arms: withArms, legs: withLegs }, plates: formPlates(body, sdf, withArms, withLegs) };
}

/** 在一个切平面上取人台截面的外接椭圆（金属颈盖 / 臂板 / 底板 / 脚踝板用） */
function sectionEllipse(sdf, plane, u0, u1, v0, v1, step = 0.25) {
  let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9, n = 0;
  for (let u = u0; u <= u1; u += step) for (let v = v0; v <= v1; v += step) if (sdf(...plane(u, v)) < 0) { a0 = Math.min(a0, u); a1 = Math.max(a1, u); b0 = Math.min(b0, v); b1 = Math.max(b1, v); n++; }
  return n ? { cu: (a0 + a1) / 2, cv: (b0 + b1) / 2, ru: (a1 - a0) / 2 + step / 2, rv: (b1 - b0) / 2 + step / 2 } : null;
}
export function formPlates(body, sdf, withArms, withLegs) {
  const FG = formGeom(body), lm = body.lm, out = [];
  const nk = sectionEllipse(sdf, (x, z) => [x, body.y1 - 0.15, z], -14, 14, -14, 14);
  if (nk) out.push({ kind: 'neck', c: [nk.cu, body.y1, nk.cv], n: [0, 1, 0], rx: nk.ru, rz: nk.rv });
  if (!withLegs) {
    const b = sectionEllipse(sdf, (x, z) => [x, FG.yBot + 0.2, z], -30, 30, -26, 26, 0.4);
    if (b) out.push({ kind: 'bottom', c: [b.cu, FG.yBot, b.cv], n: [0, -1, 0], rx: b.ru, rz: b.rv });
  } else for (const sd of [1, -1]) {
    const e = sectionEllipse(sdf, (x, z) => [x, FG.yAnk + 0.15, z], sd > 0 ? 0 : -30, sd > 0 ? 30 : 0, -15, 15);
    if (e) out.push({ kind: 'ankle', side: sd, c: [e.cu, FG.yAnk, e.cv], n: [0, -1, 0], rx: e.ru, rz: e.rv });
  }
  return out;
}

/** 人台标记带：返回若干条曲线（点列 + 法线），已贴合到曲面（Wolf 人台的黑色斜纹带） */
export function formTapes(body, sdf, grad, opts = {}) {
  const lm = body.lm, M = body.M, FG = formGeom(body);
  const legs = opts.legs !== false, arms = opts.arms !== false;
  const proj = (x, y, z, off = 0.07) => {
    for (let it = 0; it < 10; it++) { const d = sdf(x, y, z), g = grad(x, y, z); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; }
    const g = grad(x, y, z);
    return [x + g[0] * off, y + g[1] * off, z + g[2] * off];
  };
  const tapes = [];
  const ring = y => { const s = body.torsoAt(y); const pts = []; for (let k = 0; k < 96; k++) { const a = k / 96 * Math.PI * 2, c = Math.cos(a); pts.push(proj(s.rx * Math.sin(a) * 1.08, y, c * (c >= 0 ? s.rzF : s.rzB) * 1.08)); } return { pts, closed: true }; };
  tapes.push({ ...ring(lm.yBust), taut: true, y: lm.yBust }, ring(lm.yWaist), ring(lm.yHip));
  // 领根线：后颈点 → 颈侧点 → 前颈点（前面低）
  const fnd = M.N / 5 - 0.6, neck = [];
  for (let k = 0; k < 96; k++) {
    const a = k / 96 * Math.PI * 2, c = Math.cos(a), y = c >= 0 ? lm.ySNP - fnd * c * c : lm.ySNP - (lm.ySNP - lm.yNeck) * c * c;
    const s = body.torsoAt(lm.ySNP - 0.5);   // 横向按颈根截面取，竖向前低后高，再投到人台表面
    neck.push(proj(s.rx * Math.sin(a) * 0.92, y, c * (c >= 0 ? s.rzF : s.rzB) * 0.92));
  }
  tapes.push({ pts: neck, closed: true });
  const vline = (fx, fz, ya, yb, n = 48) => {
    const pts = [];
    for (let k = 0; k <= n; k++) {
      const y = ya + (yb - ya) * k / n; const s = body.torsoAt(Math.max(body.y0 + 0.2, Math.min(body.y1 - 0.2, y))) || body.torsoAt(body.y0 + 0.2);
      pts.push(proj(fx(y, s) * 1.1, y, fz(y, s) * 1.1));
    }
    return { pts, closed: false };
  };
  const yEnd = legs ? lm.yCrotch + 4 : FG.yBot + 1.2;
  tapes.push(vline(() => 0, (y, s) => s.rzF + 2, lm.ySNP - fnd + 0.3, yEnd)); // 前中
  tapes.push(vline(() => 0, (y, s) => -s.rzB - 2, lm.yNeck - 0.3, yEnd));       // 后中
  for (const sd of [1, -1]) {
    tapes.push(vline((y, s) => sd * (s.rx + 2), () => 0, lm.yArmpit - (arms ? 2 : 1), legs ? lm.yHip - 6 : FG.yBot + 1.2)); // 侧缝
    // 公主线：肩中 → 胸点 → 腰 → 臀 → 下摆
    const fp = y => {
      const P = [[lm.ySNP, M.S / 4 + 0.6], [lm.ySP - 3, M.S / 4 + 0.4], [lm.yBust, lm.bpX], [lm.yWaist, lm.bpX * 0.82], [lm.yHip, lm.bpX * 1.1], [FG.yBot, lm.bpX * 1.12]];
      for (let i = 0; i < P.length - 1; i++) if (y <= P[i][0] && y >= P[i + 1][0]) { const t = (y - P[i][0]) / (P[i + 1][0] - P[i][0]); return P[i][1] + (P[i + 1][1] - P[i][1]) * t; }
      return P[P.length - 1][1];
    };
    const yP = legs ? lm.yHip - 4 : FG.yBot + 1.2;
    // 从肩线中点（肩顶）往前 / 往后翻下来：最上面 7 cm 里 z 从肩顶过渡到前 / 后
    const yS = lm.ySNP - (lm.ySNP - lm.ySP) * 0.45 + 1.5, wrap = (y, edge) => { const t = Math.min(1, Math.max(0, (yS - y) / 7)); return -0.6 + (edge + 0.6) * Math.sin(t * Math.PI / 2); };
    tapes.push(vline(y => sd * fp(y), (y, s) => wrap(y, s.rzF + 3), yS, yP, 60));
    tapes.push(vline(y => sd * fp(y) * 1.06, (y, s) => wrap(y, -s.rzB - 3), yS, yP, 60));
    // 肩线：颈侧点 → 肩点（没装手臂时到臂板边）
    const sh = [], x0 = body.torsoAt(lm.ySNP).rx, x1 = M.S / 2 - 1.2;
    for (let k = 0; k <= 16; k++) { const t = k / 16; sh.push(proj(sd * (x0 + (x1 - x0) * t), lm.ySNP + 3 - (lm.ySNP - lm.ySP) * t, -0.6)); }
    tapes.push({ pts: sh, closed: false });
  }
  // 平滑：带子贴着曲面走，不能有折角（胸点、肩顶附近投影会跳）——平均后再投回曲面，反复几次
  for (const t of tapes) {
    const n = t.pts.length;
    for (let pass = 0; pass < 6; pass++) {
      const q = t.pts.map(p => p.slice());
      for (let i = 0; i < n; i++) {
        if (!t.closed && (i === 0 || i === n - 1)) continue;
        const a = t.pts[(i - 1 + n) % n], b = t.pts[(i + 1) % n], p = t.pts[i];
        q[i] = proj((a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4, (a[2] + 2 * p[2] + b[2]) / 4);
      }
      t.pts = q;
    }
    if (t.taut) {   // 胸围带是拉紧的：两胸峰之间直接跨过去（取水平凸包）
      const y = t.y;
      // 在 y 这个水平面上沿射线找人台截面（不投影，避免点上下滑动）
      const sec = [];
      for (let k = 0; k < 240; k++) { const ang = k / 240 * 2 * Math.PI, sx = Math.sin(ang), cz = Math.cos(ang); let lo = 0, hi = 45; for (let it = 0; it < 28; it++) { const m = (lo + hi) / 2; if (sdf(sx * m, y, cz * m) < 0) lo = m; else hi = m; } sec.push([sx * lo, cz * lo]); }
      const P2 = sec.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
      for (const p of P2) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
      for (const p of P2.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
      const hull = lo.slice(0, -1).concat(up.slice(0, -1)), seg = [];
      let per = 0; for (let i = 0; i < hull.length; i++) { const a = hull[i], b = hull[(i + 1) % hull.length]; seg.push(Math.hypot(b[0] - a[0], b[1] - a[1])); per += seg[i]; }
      const out = []; let i = 0, acc = 0;
      for (let k = 0; k < 120; k++) { const d = k / 120 * per; while (acc + seg[i] < d) { acc += seg[i]; i = (i + 1) % hull.length; } const a = hull[i], b = hull[(i + 1) % hull.length], f = (d - acc) / (seg[i] || 1); out.push([a[0] + (b[0] - a[0]) * f, y, a[1] + (b[1] - a[1]) * f]); }
      t.pts = out.map(p => { const r = Math.hypot(p[0], p[2]) || 1; return [p[0] * (1 + 0.07 / r), p[1], p[2] * (1 + 0.07 / r)]; });
    }
    t.nrm = t.pts.map(p => grad(p[0], p[1], p[2]));
  }
  return tapes;
}

/** 把一条标记带做成贴着人台的扁平带子（宽 w），返回 { positions, normals, indices } */
export function tapeRibbon(t, w = 0.62) {
  const P = t.pts, N = t.nrm, n = P.length, pos = [], nor = [], ind = [];
  for (let i = 0; i < n; i++) {
    const a = P[t.closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = P[t.closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
    const g = N[i];
    let sx = g[1] * tz - g[2] * ty, sy = g[2] * tx - g[0] * tz, sz = g[0] * ty - g[1] * tx;
    const L = Math.hypot(sx, sy, sz) || 1; sx /= L; sy /= L; sz /= L;
    for (const k of [-1, 1]) { pos.push(P[i][0] + sx * w / 2 * k, P[i][1] + sy * w / 2 * k, P[i][2] + sz * w / 2 * k); nor.push(g[0], g[1], g[2]); }
  }
  const segs = t.closed ? n : n - 1;
  for (let i = 0; i < segs; i++) { const j = (i + 1) % n, a = i * 2, b = i * 2 + 1, c = j * 2, d = j * 2 + 1; ind.push(a, c, b, b, c, d); }
  return { positions: Float32Array.from(pos), normals: Float32Array.from(nor), indices: Uint16Array.from(ind) };
}
