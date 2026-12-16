// 支撑物：垫棉 / 肩垫（椭球）和裙撑 / 衬裙（绕身体的椭圆截面旋转面）
// 立裁工作台和工作室 3D 都用它：布料会被撑在支撑物外面，做出体积。
// cfg = { pads: { shoulder, bust, hip, bustle }, padT: 1–4 cm, crin: { shape: 'none'|'A'|'bell'|'pannier'|'bustle', len, flare } }

export const PAD_TYPES = [['shoulder', '肩垫'], ['bust', '胸垫'], ['hip', '胯垫（两侧）'], ['bustle', '后臀垫']];
export const CRIN_TYPES = [['none', '不用'], ['A', 'A 字衬裙'], ['bell', '钟形裙撑'], ['pannier', '宽摆侧撑'], ['bustle', '后撑']];
export const defaultSupports = () => ({ pads: {}, padT: 2, crin: { shape: 'none', len: 62, flare: 22 } });
export const hasSupports = cfg => !!cfg && (Object.values(cfg.pads || {}).some(Boolean) || (cfg.crin && cfg.crin.shape && cfg.crin.shape !== 'none'));

/** 把一个点沿着人体距离场投到表面上 */
function projector(sd) {
  const e = 0.3;
  const grad = (x, y, z) => { const gx = sd(x + e, y, z) - sd(x - e, y, z), gy = sd(x, y + e, z) - sd(x, y - e, z), gz = sd(x, y, z + e) - sd(x, y, z - e), l = Math.hypot(gx, gy, gz) || 1; return [gx / l, gy / l, gz / l]; };
  return (x, y, z) => { for (let it = 0; it < 12; it++) { const d = sd(x, y, z); if (!isFinite(d) || Math.abs(d) < 0.05) break; const g = grad(x, y, z); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; } return [x, y, z]; };
}

/**
 * @param cfg  支撑物设置
 * @param body createBody() 的结果（用 lm、M、torsoAt）
 * @param sd   人台 / 人体的距离场 (x,y,z) → cm，用来把垫子放到表面上
 */
export function buildSupports(cfg, body, sd) {
  const items = [];
  if (!hasSupports(cfg)) return { items, sdf: () => 1e9, grad: () => [0, 1, 0], any: false, collide: base => base };
  const lm = body.lm, M = body.M || {}, t = Math.max(0.5, Math.min(5, cfg.padT || 2));
  const sdf0 = sd || body.sdBody, proj = projector(sdf0);
  const pads = cfg.pads || {};
  // 从外面沿固定方向「走」到人台表面（比如肩垫从正上方往下放），找不到再退回到最近点投影
  const march = (st, dir) => { let [x, y, z] = st; for (let i = 0; i < 160; i++) { const d = sdf0(x, y, z); if (d < 0.05) return [x, y, z]; const k = Math.max(0.15, Math.min(2, d * 0.8)); x += dir[0] * k; y += dir[1] * k; z += dir[2] * k; } return proj(...st); };
  const ell = (start, r, dir) => { const c = dir ? march(start, dir) : proj(...start); items.push({ type: 'ell', c, r }); };
  const S2 = (M.S || 38) / 2;
  if (pads.shoulder) for (const s of [1, -1]) ell([s * (S2 - 4.5), lm.ySP + 14, 0], [6.5, t, 6], [0, -1, 0]);
  if (pads.bust) for (const s of [1, -1]) ell([s * lm.bpX, lm.yBust, 40], [4.8, 5.2, t], [0, 0, -1]);
  if (pads.hip) for (const s of [1, -1]) ell([s * 45, lm.yHip + 3, 0], [t * 1.1, 9, 6], [-s, 0, 0]);
  if (pads.bustle) ell([0, lm.yHip + 6, -45], [13, 9, t * 2.4], [0, 0, 1]);
  const cr = cfg.crin || {};
  if (cr.shape && cr.shape !== 'none') {
    const yTop = lm.yWaist - 1, len = Math.max(15, Math.min(110, cr.len || 62)), yBot = Math.max(2, yTop - len), fl = Math.max(0, Math.min(70, cr.flare ?? 22));
    const shape = cr.shape;
    const at = y => {
      const tt = Math.max(0, Math.min(1, (yTop - y) / (yTop - yBot)));
      const s = body.torsoAt(Math.max(body.y0 + 0.5, Math.min(body.y1 - 0.5, Math.max(y, lm.yCrotch + 4)))) || { rx: 15, rzF: 10, rzB: 11 };
      const rx0 = s.rx + 0.8, rzF0 = s.rzF + 0.8, rzB0 = s.rzB + 0.8;
      let ax = rx0, azF = rzF0, azB = rzB0;
      if (shape === 'A') { const f = tt; ax += fl * f; azF += fl * f * 0.9; azB += fl * f; }
      else if (shape === 'bell') { const f = Math.pow(tt, 0.55); ax += fl * f; azF += fl * f * 0.95; azB += fl * f; }
      else if (shape === 'pannier') { const f = Math.pow(tt, 0.4); ax += fl * 1.5 * f; azF += fl * 0.2 * f; azB += fl * 0.25 * f; }
      else if (shape === 'bustle') { const f = Math.pow(tt, 0.5) * (1 - 0.35 * tt); ax += fl * 0.25 * tt; azF += fl * 0.1 * tt; azB += fl * 1.1 * f; }
      return { ax, azF, azB };
    };
    items.push({ type: 'cage', yTop, yBot, at, shape });
  }
  const sdItem = (it, x, y, z) => {
    if (it.type === 'ell') {
      const [cx, cy, cz] = it.c, [rx, ry, rz] = it.r;
      const qx = (x - cx) / rx, qy = (y - cy) / ry, qz = (z - cz) / rz, k = Math.sqrt(qx * qx + qy * qy + qz * qz);
      return (k - 1) * Math.min(rx, ry, rz);
    }
    if (y > it.yTop + 0.5 || y < it.yBot) return 1e9;
    const { ax, azF, azB } = it.at(y), az = z >= 0 ? azF : azB;
    const e = Math.sqrt((x / ax) ** 2 + (z / az) ** 2);
    return (e - 1) * Math.min(ax, az);
  };
  const sdf = (x, y, z) => { let d = 1e9; for (const it of items) d = Math.min(d, sdItem(it, x, y, z)); return d; };
  const grad = (x, y, z) => { const e = 0.25; const gx = sdf(x + e, y, z) - sdf(x - e, y, z), gy = sdf(x, y + e, z) - sdf(x, y - e, z), gz = sdf(x, y, z + e) - sdf(x, y, z - e), l = Math.hypot(gx, gy, gz) || 1; return [gx / l, gy / l, gz / l]; };
  /** 包一层碰撞：先碰人台，再碰支撑物（在支撑物里面的布推到外面） */
  const collide = base => (p, i, margin, nn) => {
    let hit = base ? base(p, i, margin, nn) : false;
    const x = p[i], y = p[i + 1], z = p[i + 2];
    const d = sdf(x, y, z);
    if (d < margin && d > -60) {
      const g = grad(x, y, z), k = margin - d;
      p[i] += g[0] * k; p[i + 1] += g[1] * k; p[i + 2] += g[2] * k;
      nn[0] = g[0]; nn[1] = g[1]; nn[2] = g[2]; nn[3] = Math.max(hit ? nn[3] || 0 : 0, k); hit = true;
    }
    return hit;
  };
  return { items, sdf, grad, any: items.length > 0, collide };
}

/** 人台号型的指纹：立裁时记下的 3D 形状只在同一个号型上直接用 */
export const bodyKey = (M, gender) => JSON.stringify([gender || '', ...Object.keys(M || {}).sort().map(k => [k, Math.round((+M[k] || 0) * 10) / 10])]);

/** 立裁取下来的布在人台上的样子（按纸样坐标的网格采样）→ 查某个纸样点在 3D 里的位置 */
export function drapeLookup(d, x, y) {
  if (!d || !d.pos) return null;
  const neg = d.fold && x < 0; if (d.fold) x = Math.abs(x);
  const gx = (x - d.x0) / d.step, gy = (y - d.y0) / d.step;
  const at = (i, j) => { if (i < 0 || j < 0 || i >= d.nx || j >= d.ny) return null; const k = (j * d.nx + i) * 3; return d.pos[k] === null || d.pos[k] === undefined ? null : [d.pos[k], d.pos[k + 1], d.pos[k + 2]]; };
  const i0 = Math.floor(gx), j0 = Math.floor(gy), fx = gx - i0, fy = gy - j0;
  let acc = [0, 0, 0], wsum = 0;
  for (const [i, j, w] of [[i0, j0, (1 - fx) * (1 - fy)], [i0 + 1, j0, fx * (1 - fy)], [i0, j0 + 1, (1 - fx) * fy], [i0 + 1, j0 + 1, fx * fy]]) { const p = at(i, j); if (p && w > 0) { acc[0] += p[0] * w; acc[1] += p[1] * w; acc[2] += p[2] * w; wsum += w; } }
  if (wsum < 0.15) { // 边缘：找附近最近的有效格点
    let best = null, bd = 1e9;
    for (let r = 1; r <= 3 && !best; r++) for (let j = j0 - r; j <= j0 + r + 1; j++) for (let i = i0 - r; i <= i0 + r + 1; i++) { const p = at(i, j); if (!p) continue; const dd = (i - gx) ** 2 + (j - gy) ** 2; if (dd < bd) { bd = dd; best = p; } }
    if (!best) return null; acc = best.slice(); wsum = 1;
  }
  const o = [acc[0] / wsum, acc[1] / wsum, acc[2] / wsum]; if (neg) o[0] = -o[0]; return o;
}
