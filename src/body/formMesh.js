// 高级立裁人台网格：把躯干、四肢、头、脚用“平滑并集”合成一个隐式曲面，
// 再用 Surface Nets 提取成一整块无缝网格——关节处平滑过渡，没有空洞或断口。
// 同时生成人台上的黑色标记带（前中/后中/侧缝/公主线/胸腰臀围线/肩线）。

const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

export function makeFormSDF(body, withHead = false, withArms = true) {
  const { torsoAt, y0, y1, H } = body;
  // 手：从手腕顺着手臂方向延伸的“手套”形
  const arms = body.arms.map(a => {
    const w = a.pts[a.pts.length - 1];
    const L = 0.1 * H;
    return [...a.pts, { x: w.x + a.d.x * L * 0.55, y: w.y + a.d.y * L * 0.55, z: w.z + 0.3, r: w.r * 1.05 }, { x: w.x + a.d.x * L, y: w.y + a.d.y * L, z: w.z + 0.6, r: w.r * 0.62 }];
  });
  const legs = body.legs.map(l => [...l, { x: l[l.length - 1].x, y: 0.012 * H, z: 0, r: l[l.length - 1].r * 0.95 }]);
  const head = body.head;
  const feet = body.feet;

  function sdTorso(x, y, z) {
    const yc = Math.min(y1, Math.max(y0, y));
    const s = torsoAt(yc);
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
  return function sdf(x, y, z) {
    let d = sdTorso(x, y, z);
    d = smin(d, Math.min(sdChain(legs[0], x, y, z), sdChain(legs[1], x, y, z)), 3.2);
    if (withArms) d = smin(d, Math.min(sdChain(arms[0], x, y, z), sdChain(arms[1], x, y, z)), 2.4);
    if (withHead) d = smin(d, sdEll(head, x, y, z), 2.2);
    d = smin(d, Math.min(sdEll(feet[0], x, y, z), sdEll(feet[1], x, y, z)), 1.6);
    return d;
  };
}

/**
 * Surface Nets 网格化
 * @returns { positions, normals, uvs, indices }
 */
/** 只生成碰撞距离场（测试 / 无渲染时用） */
export function attachGrid(body, h = 0.9) {
  const sdf = makeFormSDF(body, false), H = body.H;
  const reach = body.arms[0].pts[body.arms[0].pts.length - 1].x + 0.12 * H;
  const min = [-reach - 4, -1, -26], max = [reach + 4, body.y1 + 3, 28];
  const nx = Math.ceil((max[0] - min[0]) / h) + 1, ny = Math.ceil((max[1] - min[1]) / h) + 1, nz = Math.ceil((max[2] - min[2]) / h) + 1;
  const V = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) { const z = min[2] + k * h; for (let j = 0; j < ny; j++) { const y = min[1] + j * h; const row = nx * (j + ny * k); for (let i = 0; i < nx; i++) V[row + i] = sdf(min[0] + i * h, y, z); } }
  body.setGrid({ V, nx, ny, nz, min, h });
}

export function buildFormMesh(body, h = 0.9, opts = {}) {
  // opts.arms === false：不带手臂的立裁人台（真实的立裁人台没有手臂，做袖子时才装上）；这种不改 body 的碰撞网格
  const withArms = opts.arms !== false;
  const sdf = makeFormSDF(body, false, withArms);
  const H = body.H;
  const reach = body.arms[0].pts[body.arms[0].pts.length - 1].x + 0.12 * H;
  const min = [-reach - 4, -1, -26], max = [reach + 4, body.y1 + 3, 28];
  const nx = Math.ceil((max[0] - min[0]) / h) + 1, ny = Math.ceil((max[1] - min[1]) / h) + 1, nz = Math.ceil((max[2] - min[2]) / h) + 1;
  const V = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) { const z = min[2] + k * h; for (let j = 0; j < ny; j++) { const y = min[1] + j * h; const row = nx * (j + ny * k); for (let i = 0; i < nx; i++) V[row + i] = sdf(min[0] + i * h, y, z); } }
  if (body.setGrid && withArms) body.setGrid({ V, nx, ny, nz, min, h });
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
  return { positions: Float32Array.from(pos), normals: nrm, uvs, indices: ind.length > 65535 ? Uint32Array.from(ind) : Uint16Array.from(ind), sdf, grad };
}

/** 人台标记带：返回若干条曲线（点列），已贴合到曲面并略微外移 */
export function formTapes(body, sdf, grad) {
  const lm = body.lm, M = body.M;
  const proj = (x, y, z, off = -0.05) => {
    for (let it = 0; it < 8; it++) { const d = sdf(x, y, z), g = grad(x, y, z); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; }
    const g = grad(x, y, z);
    return [x + g[0] * off, y + g[1] * off, z + g[2] * off];
  };
  const tapes = [];
  const ring = y => { const s = body.torsoAt(y); const pts = []; for (let k = 0; k < 72; k++) { const a = k / 72 * Math.PI * 2, c = Math.cos(a); pts.push(proj(s.rx * Math.sin(a) * 1.05, y, c * (c >= 0 ? s.rzF : s.rzB) * 1.05)); } return { pts, closed: true }; };
  tapes.push(ring(lm.yBust), ring(lm.yWaist), ring(lm.yHip), ring(lm.yNeck + 0.5));
  const vline = (fx, fz, ya, yb, n = 40) => {
    const pts = [];
    for (let k = 0; k <= n; k++) {
      const y = ya + (yb - ya) * k / n; const s = body.torsoAt(y);
      const x = fx(y, s), z = fz(y, s);
      pts.push(proj(x * 1.1, y, z * 1.1));
    }
    return { pts, closed: false };
  };
  const yTop = lm.yNeck - 0.5, yBot = body.y0 + 3;
  tapes.push(vline(() => 0, (y, s) => s.rzF + 2, yTop - 6.5, yBot)); // 前中
  tapes.push(vline(() => 0, (y, s) => -s.rzB - 2, yTop - 1.5, yBot)); // 后中
  for (const sd of [1, -1]) {
    tapes.push(vline((y, s) => sd * (s.rx + 2), () => 0, lm.yArmpit - 2, lm.yHip - 6)); // 侧缝
    // 前公主线：肩中 → 胸点 → 腰 → 臀
    const fp = y => {
      const P = [[lm.ySP + 1, M.S / 4 + 1], [lm.yBust, lm.bpX], [lm.yWaist, lm.bpX * 0.82], [lm.yHip - 4, lm.bpX * 1.12]];
      for (let i = 0; i < P.length - 1; i++) if (y <= P[i][0] && y >= P[i + 1][0]) { const t = (y - P[i][0]) / (P[i + 1][0] - P[i][0]); return P[i][1] + (P[i + 1][1] - P[i][1]) * t; }
      return P[P.length - 1][1];
    };
    tapes.push(vline(y => sd * fp(y), (y, s) => s.rzF + 3, lm.ySP + 1, lm.yHip - 4));
    tapes.push(vline(y => sd * fp(y) * 1.05, (y, s) => -s.rzB - 3, lm.ySP + 1, lm.yHip - 4));
    // 肩线
    const sh = []; for (let k = 0; k <= 12; k++) { const t = k / 12; sh.push(proj(sd * ((M.N / 6.3) + (M.S / 2 - 1.5 - M.N / 6.3) * t), lm.yNeck - (lm.yNeck - lm.ySP) * t + 3, -0.5)); }
    tapes.push({ pts: sh, closed: false });
  }
  return tapes;
}
