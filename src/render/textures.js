// 程序化面料纹理：按组织结构生成 高度场 → 法线贴图、粗糙度贴图、颜色贴图（含纱线色差/花纹）、透明贴图
// 全部可无缝平铺；每种组织在 WEAVES 里定义。
import * as THREE from 'three';

// ---------- 可平铺噪声 ----------
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function makeNoise(P, seed) {
  const r = rng(seed), g = new Float32Array(P * P);
  for (let i = 0; i < g.length; i++) g[i] = r();
  return (x, y) => { // x,y ∈ [0,1)，周期为 1
    const fx = x * P, fy = y * P;
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const i0 = ((x0 % P) + P) % P, j0 = ((y0 % P) + P) % P, i1 = (i0 + 1) % P, j1 = (j0 + 1) % P;
    const a = g[j0 * P + i0], b = g[j0 * P + i1], c = g[j1 * P + i0], d = g[j1 * P + i1];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}
function fbm(oct, base, seed) {
  const ns = []; for (let o = 0; o < oct; o++) ns.push(makeNoise(base << o, seed + o * 77));
  return (x, y) => { let v = 0, a = 0.5, s = 0; for (const n of ns) { v += n(x, y) * a; s += a; a *= 0.5; } return v / s; };
}
const frac = v => v - Math.floor(v);
const thread = f => Math.sin(Math.PI * f); // 纱线截面

/**
 * 组织结构：f(u, v, ctx) → { h 高度0~1, a 明度系数, m 副色掩膜0~1, r 粗糙度0~1, al 透明度 }
 * u,v ∈ [0,1) 为一个贴图周期
 */
const WEAVES = {
  plain: { N: 16, f(u, v, c) {
    const U = u * this.N, V = v * this.N, i = Math.floor(U), j = Math.floor(V);
    const warpTop = (i + j) % 2 === 0;
    const jw = c.jit(i, 0), jf = c.jit(j, 1);
    const hw = thread(frac(U)) * (0.85 + jw * 0.3) * (0.75 + 0.25 * thread(frac(V))), hf = thread(frac(V)) * (0.85 + jf * 0.3) * (0.75 + 0.25 * thread(frac(U)));
    const h = warpTop ? Math.max(hw, hf * 0.6) : Math.max(hf, hw * 0.6);
    return { h: h * 0.8 + c.n(u, v) * 0.2, a: 0.9 + h * 0.12 + (jw - 0.5) * 0.06, m: 0, r: 0.75 + (1 - h) * 0.2 };
  } },
  twill: { N: 14, f(u, v, c) {
    const U = u * this.N, V = v * this.N, i = Math.floor(U), j = Math.floor(V);
    const warpTop = ((i - j) % 3 + 3) % 3 !== 0;
    const h = warpTop ? thread(frac(U)) : thread(frac(V));
    return { h: h * 0.85 + c.n(u, v) * 0.15, a: 0.88 + h * 0.14, m: warpTop ? 0 : 1, r: 0.8 };
  } },
  satin: { N: 40, f(u, v, c) {
    const U = u * this.N, V = v * 8, i = Math.floor(U), j = Math.floor(V);
    const weftTop = ((i * 2 + j) % 5) === 0;
    const h = weftTop ? 0.25 : 0.5 + 0.5 * thread(frac(U));
    return { h: h * 0.4 + c.n(u, v) * 0.08, a: 0.97 + h * 0.05, m: 0, r: weftTop ? 0.45 : 0.18 };
  } },
  crepe: { f(u, v, c) { const n = c.f2(u, v), t = Math.abs(Math.sin((u * 60 + n * 8) * Math.PI)); return { h: n * 0.7 + t * 0.3, a: 0.92 + n * 0.1, m: 0, r: 0.72 + n * 0.15 }; } },
  linen: { N: 14, f(u, v, c) {
    const U = u * this.N, V = v * this.N, i = Math.floor(U), j = Math.floor(V);
    const slubW = c.slub(j, u), slubU = c.slub(i + 50, v);
    const hw = thread(frac(U)) * (0.7 + slubU * 0.8), hf = thread(frac(V)) * (0.7 + slubW * 0.8);
    const h = (i + j) % 2 === 0 ? Math.max(hw, hf * 0.6) : Math.max(hf, hw * 0.6);
    return { h: Math.min(1, h * 0.8 + c.n(u, v) * 0.25), a: 0.86 + h * 0.12 + (slubW + slubU) * 0.06 + (c.jit(i, 3) - 0.5) * 0.1, m: 0, r: 0.9 };
  } },
  knit: { N: 10, f(u, v, c) {
    const U = u * this.N, V = v * this.N * 1.4;
    const fu = frac(U), fv = frac(V);
    const left = Math.abs((fu - 0.25) - (fv - 0.5) * 0.35), right = Math.abs((fu - 0.75) + (fv - 0.5) * 0.35);
    const h = Math.max(0, 1 - Math.min(left, right) * 5.5);
    return { h: h * 0.85 + c.n(u, v) * 0.15, a: 0.88 + h * 0.14, m: 0, r: 0.9 };
  } },
  fleece: { f(u, v, c) { const n = c.f2(u, v); return { h: n, a: 0.93 + n * 0.08, m: 0, r: 0.98 }; } },
  velvet: { f(u, v, c) { const n = c.f2(u, v), s = c.f1(u, v); return { h: n * 0.4, a: 0.85 + s * 0.25, m: 0, r: 0.95 }; } },
  leather: { f(u, v, c) {
    let d1 = 9, d2 = 9; const P = 9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const ci = Math.floor(u * P) + a, cj = Math.floor(v * P) + b;
      const px = (ci + c.jit(((ci % P) + P) % P * 31 + ((cj % P) + P) % P, 5)) / P, py = (cj + c.jit(((ci % P) + P) % P * 17 + ((cj % P) + P) % P, 6)) / P;
      const d = Math.hypot(u - px, v - py); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    const edge = Math.min(1, (d2 - d1) * P * 3);
    const n = c.n(u, v);
    return { h: edge * 0.8 + n * 0.2, a: 0.85 + edge * 0.12 + n * 0.05, m: 0, r: 0.35 + (1 - edge) * 0.35 };
  } },
  tweed: { N: 12, f(u, v, c) {
    const U = u * this.N, V = v * this.N, i = Math.floor(U), j = Math.floor(V);
    const top = ((i - j) % 4 + 4) % 4 < 2;
    const h = (top ? thread(frac(U)) : thread(frac(V))) * (0.7 + c.n(u, v) * 0.6);
    const fleck = c.fl(u, v);
    return { h: Math.min(1, h), a: 0.8 + h * 0.2, m: fleck, r: 0.95, fleckId: c.fid(u, v) };
  } },
  corduroy: { N: 8, f(u, v, c) { const w = frac(u * this.N); const h = Math.pow(thread(Math.min(1, w * 1.15)), 0.5); return { h: h * 0.9 + c.n(u, v) * 0.1, a: 0.75 + h * 0.3, m: 0, r: 0.92 }; } },
  lace: { f(u, v, c) {
    // 六角网底 + 密集花朵与叶片
    const U = u * 36, V = v * 36 * 0.866;
    const a = Math.abs(Math.sin(Math.PI * U)), b = Math.abs(Math.sin(Math.PI * (U * 0.5 + V))), d = Math.abs(Math.sin(Math.PI * (U * 0.5 - V)));
    const net = Math.min(a, b, d) < 0.22 ? 1 : 0;
    let motif = 0, fill = 0;
    const F = [[0.25, 0.25, 0.2], [0.75, 0.75, 0.2], [0.75, 0.25, 0.12], [0.25, 0.75, 0.12], [0.5, 0.5, 0.08], [0, 0.5, 0.08], [0.5, 0, 0.08]];
    for (const [cx, cy, R] of F) for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 0], [0, -1], [-1, -1], [1, -1], [-1, 1]]) {
      const dx = u - cx - ox, dy = v - cy - oy, r = Math.hypot(dx, dy); if (r > R * 1.1) continue;
      const th = Math.atan2(dy, dx), petal = R * (0.6 + 0.4 * Math.abs(Math.cos(th * 2.5)));
      if (r < petal) fill = 1;
      if (r < petal && r > petal * 0.86) motif = 1;
      if (r < petal * 0.55 && r > petal * 0.45) motif = 1;
      if (r < petal * 0.18) motif = 1;
      if (r < petal * 0.9 && Math.abs(Math.sin(th * 5)) < 0.08) motif = 1;
    }
    // 卷曲藤蔓
    const vine = Math.abs(v - 0.5 - 0.18 * Math.sin(u * Math.PI * 4)) < 0.012 ? 1 : 0;
    const al = motif || vine ? 1 : fill ? 0.82 : net ? 0.62 : 0.06;
    return { h: motif * 0.9 + fill * 0.35 + net * 0.3, a: 0.9 + motif * 0.1, m: 0, r: 0.8, al };
  } },
  tulle: { f(u, v) { const U = u * 30, V = v * 30 * 0.866; const a = Math.abs(Math.sin(Math.PI * U)), b = Math.abs(Math.sin(Math.PI * (U * 0.5 + V))), d = Math.abs(Math.sin(Math.PI * (U * 0.5 - V))); const net = Math.min(a, b, d) < 0.16 ? 1 : 0; return { h: net * 0.6, a: 1, m: 0, r: 0.6, al: net }; } },
  sequin: { N: 6, f(u, v, c) {
    const N = this.N, U = u * N, V = v * N * 1.1547;
    let best = 9, bi = 0, bj = 0, dx0 = 0, dy0 = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const j = Math.floor(V) + b, i = Math.floor(U) + a;
      const cx = i + 0.5 + (j % 2 ? 0.5 : 0), cy = (j + 0.5);
      const dx = U - cx, dy = (V - cy) * 0.866; const d = Math.hypot(dx, dy);
      if (d < best) { best = d; bi = i; bj = j; dx0 = dx; dy0 = dy; }
    }
    const R = 0.47, inDisc = best < R ? 1 : 0;
    const tx = (c.jit(((bi % N) + N) % N * 13 + ((bj % 7) + 7) % 7, 7) - 0.5) * 1.6, ty = (c.jit(((bi % N) + N) % N * 7 + ((bj % 7) + 7) % 7, 8) - 0.5) * 1.6;
    const hole = best < 0.07;
    const h = inDisc ? 0.55 + (dx0 * tx + dy0 * ty) * 0.5 : 0.1;
    return { h: hole ? 0.3 : h, a: inDisc ? 0.85 + (tx + 1) * 0.12 : 0.4, m: 0, r: inDisc ? 0.12 : 0.8 };
  } },
  jacquard: { f(u, v, c) {
    // 大马士革：S 形“洋葱拱”格架 + 格内花苞，色织提花
    const x = u * 2, y = v * 2, fx = frac(x), fy = frac(y);
    const curve = t => 0.25 * Math.sin(Math.PI * 2 * t);
    const l1 = Math.abs(fy - 0.5 - curve(fx)), l2 = Math.abs(fy - 0.5 + curve(fx));
    let m = Math.min(l1, l2) < 0.025 ? 1 : 0;
    const dx = Math.abs(fx - 0.5), dy = fy - 0.5;
    const rr = Math.hypot(dx * 1.4, dy), th = Math.atan2(dy, dx);
    const bud = 0.12 + 0.05 * Math.cos(th * 4);
    if (Math.abs(rr - bud) < 0.018 || rr < 0.03) m = 1;
    for (const s2 of [-1, 1]) { const lx = Math.abs(fx - 0.5 - s2 * 0.0), ly = fy - (s2 > 0 ? 0.08 : 0.92); if (Math.abs(ly) < 0.06 && lx < 0.06 - Math.abs(ly) * 0.6 && Math.abs(fy - 0.5) > 0.3) m = 1; }
    const tw = thread(frac(u * 90 + v * 45));
    return { h: m * 0.5 + tw * 0.3, a: 0.9 + tw * 0.1, m, r: m ? 0.3 : 0.62 };
  } },
  // ---------- v6 新增组织 ----------
  herringbone: { N: 16, f(u, v, c) {
    const U = u * this.N, V = v * this.N, i = Math.floor(U), j = Math.floor(V);
    const dir = Math.floor(i / 4) % 2 === 0 ? 1 : -1;
    const warpTop = (((i * dir - j) % 4) + 4) % 4 < 2;
    const h = warpTop ? thread(frac(U)) : thread(frac(V));
    return { h: h * 0.85 + c.n(u, v) * 0.15, a: 0.86 + h * 0.16, m: warpTop ? 0 : 1, r: 0.88 };
  } },
  plaid: { N: 24, f(u, v, c) {
    const U = u * this.N, V = v * this.N, i = Math.floor(U), j = Math.floor(V);
    const warpTop = ((i - j) % 4 + 4) % 4 < 2;
    const h = (warpTop ? thread(frac(U)) : thread(frac(V))) * (0.8 + c.n(u, v) * 0.4);
    const band = t => { const b = Math.floor(t * 8); return b === 1 ? 1 : b === 5 ? 2 : (b === 3 || b === 6) ? 3 : 0; };
    const bw = band(u), bf = band(v), b = warpTop ? (bw || bf) : (bf || bw);
    return { h: Math.min(1, h), a: 0.82 + h * 0.18 - (bw && bf ? 0.12 : 0), m: b ? 1 : 0, r: 0.92, fleckId: b ? (b - 0.5) / 3 : 0 };
  } },
  oxford: { N: 16, f(u, v, c) {
    const U = u * this.N, V = v * this.N * 0.5, i = Math.floor(U / 2), j = Math.floor(V);
    const warpTop = (i + j) % 2 === 0;
    const hw = thread(frac(U / 2)), hf = thread(frac(V));
    const h = warpTop ? Math.max(hw, hf * 0.5) : Math.max(hf, hw * 0.5);
    return { h: h * 0.8 + c.n(u, v) * 0.2, a: 0.88 + h * 0.12, m: warpTop ? 1 : 0, r: 0.85 };
  } },
  seersucker: { N: 18, f(u, v, c) {
    const U = u * this.N, V = v * this.N, i = Math.floor(U), j = Math.floor(V);
    const stripe = Math.floor(u * 6) % 2 === 0;
    const pucker = stripe ? 0.5 + 0.5 * Math.sin(v * Math.PI * 14 + c.f2(u, v) * 6) : 0;
    const hw = thread(frac(U)), hf = thread(frac(V));
    const h = (i + j) % 2 === 0 ? Math.max(hw, hf * 0.6) : Math.max(hf, hw * 0.6);
    return { h: h * 0.4 + pucker * 0.6, a: 0.9 + h * 0.08 + pucker * 0.06, m: stripe ? 0 : 1, r: 0.82 };
  } },
  flannel: { N: 12, f(u, v, c) {
    const U = u * this.N, V = v * this.N, i = Math.floor(U), j = Math.floor(V);
    const top = ((i - j) % 4 + 4) % 4 < 2;
    const tw = (top ? thread(frac(U)) : thread(frac(V))) * 0.25;
    const n = c.f2(u, v);
    return { h: n * 0.55 + tw, a: 0.9 + n * 0.12, m: 0, r: 0.97 };
  } },
  rib: { N: 10, f(u, v, c) {
    const U = u * this.N, V = v * this.N * 1.6, fu = frac(U), fv = frac(V);
    const wale = Math.floor(U) % 2 === 0;
    const loop = Math.max(0, 1 - Math.abs(fu - 0.5) * 2.4) * (0.75 + 0.25 * Math.sin(fv * Math.PI));
    const h = wale ? loop : loop * 0.25;
    return { h: h * 0.9 + c.n(u, v) * 0.1, a: wale ? 0.95 + h * 0.08 : 0.78, m: 0, r: 0.88 };
  } },
  terry: { N: 14, f(u, v, c) {
    const U = u * this.N, V = v * this.N;
    let best = 9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const i = Math.floor(U) + a, j = Math.floor(V) + b;
      const cx = i + 0.2 + c.jit(((i % 14) + 14) % 14 * 15 + ((j % 14) + 14) % 14, 2) * 0.6, cy = j + 0.2 + c.jit(((i % 14) + 14) % 14 * 9 + ((j % 14) + 14) % 14, 4) * 0.6;
      best = Math.min(best, Math.hypot(U - cx, V - cy));
    }
    const h = Math.max(0, 1 - best * 1.8);
    return { h: h * 0.85 + c.n(u, v) * 0.15, a: 0.82 + h * 0.2, m: 0, r: 0.97 };
  } },
  mesh: { f(u, v, c) {
    const U = u * 14, V = v * 14 * 1.15, j = Math.floor(V), off = j % 2 ? 0.5 : 0;
    const dx = frac(U + off) - 0.5, dy = frac(V) - 0.5, r = Math.hypot(dx, dy * 1.2);
    const hole = r < 0.3;
    const h = hole ? 0 : 0.6 + 0.4 * thread(Math.min(1, (r - 0.3) * 3));
    return { h, a: 0.9 + h * 0.1, m: 0, r: 0.75, al: hole ? 0.04 : 1 };
  } },
  lurex: { N: 16, f(u, v, c) {
    const U = u * this.N, V = v * this.N, i = Math.floor(U), j = Math.floor(V);
    const hw = thread(frac(U)), hf = thread(frac(V));
    const warpTop = (i + j) % 2 === 0;
    const h = warpTop ? Math.max(hw, hf * 0.6) : Math.max(hf, hw * 0.6);
    const metal = !warpTop && c.jit(j, 9) > 0.35;
    return { h: h * 0.8 + c.n(u, v) * 0.2, a: metal ? 1.08 : 0.82 + h * 0.12, m: metal ? 1 : 0, r: metal ? 0.18 : 0.7 };
  } },
  suede: { f(u, v, c) { const n = c.f2(u, v), s = c.f1(u, v), g = c.n(u * 3 % 1, v * 3 % 1); return { h: n * 0.25 + g * 0.1, a: 0.86 + s * 0.16 + g * 0.04, m: 0, r: 0.96 }; } },
  crepeSatin: { N: 40, f(u, v, c) {
    const U = u * this.N, V = v * 8, i = Math.floor(U), j = Math.floor(V);
    const weftTop = ((i * 2 + j) % 5) === 0;
    const n = c.f2(u, v);
    const h = (weftTop ? 0.25 : 0.5 + 0.5 * thread(frac(U))) * 0.35 + n * 0.25;
    return { h, a: 0.95 + h * 0.06, m: 0, r: weftTop ? 0.45 : 0.24 + n * 0.1 };
  } },
};
export const WEAVE_IDS = Object.keys(WEAVES);

const cache = new Map();
function hexRGB(h) { const n = parseInt(h.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }

/**
 * 生成一组纹理
 * @param weave 组织 id
 * @param o { color, color2, size, normalStrength, seed, palette }
 */
export function fabricTextures(weave, o = {}) {
  const key = [weave, o.color, o.color2, o.size, o.seed, (o.palette || []).join()].join('|');
  if (cache.has(key)) return cache.get(key);
  const W = WEAVES[weave] || WEAVES.plain;
  const S = o.size || 256, seed = o.seed || 7;
  const n1 = makeNoise(8, seed), f1 = fbm(3, 4, seed + 3), f2 = fbm(5, 8, seed + 9), fl = makeNoise(48, seed + 21), fid = makeNoise(48, seed + 33);
  const jr = new Float32Array(4096); const r = rng(seed + 99); for (let i = 0; i < jr.length; i++) jr[i] = r();
  const ctx = {
    n: (u, v) => n1(u, v), f1, f2,
    jit: (i, k) => jr[((i * 7 + k * 131) % 4096 + 4096) % 4096],
    slub: (i, t) => { const s = jr[((i * 13) % 4096 + 4096) % 4096]; return s > 0.82 ? Math.max(0, Math.sin(Math.PI * frac(t * 2 + s * 5))) : 0; },
    fl: (u, v) => fl(u, v) > 0.78 ? 1 : 0,
    fid: (u, v) => fid(u, v),
  };
  const N = S * S;
  const H = new Float32Array(N), A = new Float32Array(N), Mk = new Float32Array(N), R = new Float32Array(N), AL = new Float32Array(N), FID = new Float32Array(N);
  let hasAlpha = false;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const s = W.f((x + 0.5) / S, (y + 0.5) / S, ctx);
    const i = y * S + x;
    H[i] = s.h; A[i] = s.a; Mk[i] = s.m || 0; R[i] = s.r; FID[i] = s.fleckId || 0;
    if (s.al !== undefined) { AL[i] = s.al; hasAlpha = true; } else AL[i] = 1;
  }
  const c1 = hexRGB(o.color || '#cccccc'), c2 = hexRGB(o.color2 || '#ffffff');
  const pal = (o.palette || []).map(hexRGB);
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
  // 颜色
  const cA = mk(), gA = cA.getContext('2d'), iA = gA.createImageData(S, S);
  for (let i = 0; i < N; i++) {
    let col = c1;
    if (Mk[i] > 0) col = pal.length ? pal[Math.floor(FID[i] * pal.length) % pal.length] : c2;
    const m = Mk[i] > 0 ? Mk[i] : 0;
    for (let k = 0; k < 3; k++) iA.data[i * 4 + k] = Math.max(0, Math.min(255, (c1[k] * (1 - m) + col[k] * m) * A[i]));
    iA.data[i * 4 + 3] = Math.round(AL[i] * 255);
  }
  gA.putImageData(iA, 0, 0);
  // 法线（Sobel，环绕）
  const strength = o.normalStrength ?? 3;
  const cN = mk(), gN = cN.getContext('2d'), iN = gN.createImageData(S, S);
  const h = (x, y) => H[((y + S) % S) * S + ((x + S) % S)];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (h(x + 1, y - 1) + 2 * h(x + 1, y) + h(x + 1, y + 1)) - (h(x - 1, y - 1) + 2 * h(x - 1, y) + h(x - 1, y + 1));
    const dy = (h(x - 1, y + 1) + 2 * h(x, y + 1) + h(x + 1, y + 1)) - (h(x - 1, y - 1) + 2 * h(x, y - 1) + h(x + 1, y - 1));
    let nx = -dx * strength, ny = dy * strength, nz = 1; const L = Math.hypot(nx, ny, nz);
    const i = (y * S + x) * 4;
    iN.data[i] = (nx / L * 0.5 + 0.5) * 255; iN.data[i + 1] = (ny / L * 0.5 + 0.5) * 255; iN.data[i + 2] = (nz / L * 0.5 + 0.5) * 255; iN.data[i + 3] = 255;
  }
  gN.putImageData(iN, 0, 0);
  // 粗糙度（G 通道）
  const cR = mk(), gR = cR.getContext('2d'), iR = gR.createImageData(S, S);
  for (let i = 0; i < N; i++) { const v = Math.round(R[i] * 255); iR.data[i * 4] = v; iR.data[i * 4 + 1] = v; iR.data[i * 4 + 2] = v; iR.data[i * 4 + 3] = 255; }
  gR.putImageData(iR, 0, 0);
  const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  let sr = 0; for (let i = 0; i < N; i++) sr += R[i];
  const out = { map: tex(cA, true), normalMap: tex(cN, false), roughnessMap: tex(cR, false), hasAlpha, canvas: cA, avgR: sr / N };
  cache.set(key, out);
  return out;
}
