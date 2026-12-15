// 三个招牌小游戏（交付订单前可选玩，每个 10–20 秒）
//  · 裁剪：拖着剪刀沿纸样净线剪下来，剪得越准、越完整，做工分越高
//  · 缝纫节奏：缝纫机按节拍走针，踩准节奏线迹就整齐
//  · 别针试穿：把衣片别到人台上，对上剪口，再别上珠针
// 只“读取”当前纸样的轮廓来画图，不会改动纸样本身。
import { state } from '../core/store.js';
import * as sfx from './sfx.js';
import { getFabric } from '../render/fabrics.js';
export const fabColor = () => { try { return state.fabric.color || getFabric(state.fabric.id).color || '#e9dcc4'; } catch (e) { return '#e9dcc4'; } };

const reduced = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const W = 720, H = 440;
export const INK = '#26324a', RED = '#b2322e', CHALK = '#f5f1e8';

/** 当前作品里面积最大的衣片轮廓（只读；对称衣片已是完整轮廓） */
export function mainOutline() {
  let best = null, area = 0;
  for (const pc of state.pieces || []) {
    const P = pc.pts.map(q => [q.x, q.y]); if (P.length < 3) continue;
    let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; }
    a = Math.abs(a / 2); if (a > area) { area = a; best = { pc, P }; }
  }
  if (!best) { const P = [[-20, 0], [20, 0], [24, -40], [-24, -40]]; return { name: '衣片', P }; }
  return { name: best.pc.zh || '衣片', P: best.P };
}
/** 把轮廓缩放进一个矩形（屏幕坐标，y 朝下） */
export function fit(P, box, pad = 0) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [x, y] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const s = Math.min((box.w - pad * 2) / (x1 - x0), (box.h - pad * 2) / (y1 - y0));
  const ox = box.x + (box.w - (x1 - x0) * s) / 2, oy = box.y + (box.h - (y1 - y0) * s) / 2;
  return { pts: P.map(([x, y]) => [ox + (x - x0) * s, oy + (y1 - y) * s]), s };
}
/** 沿多边形均匀取 n 个点 */
export function resample(pts, n) {
  const segs = []; let L = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); segs.push([a, b, l]); L += l; }
  const out = []; let k = 0, acc = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n * L;
    while (k < segs.length - 1 && acc + segs[k][2] < t) { acc += segs[k][2]; k++; }
    const [a, b, l] = segs[k], u = l ? (t - acc) / l : 0;
    out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
  }
  return { pts: out, L };
}
function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
}
export const polyDist = (p, pts) => { let d = 1e9; for (let i = 0; i < pts.length; i++) d = Math.min(d, segDist(p, pts[i], pts[(i + 1) % pts.length])); return d; };
export function pathPoly(g, pts) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); }
export function fabricBg(g, color = '#e9dcc4') {
  g.fillStyle = '#cdb68d'; g.fillRect(0, 0, W, H);
  g.fillStyle = color; g.fillRect(20, 20, W - 40, H - 40);
  g.globalAlpha = 0.08; for (let y = 20; y < H - 20; y += 3) { g.fillStyle = y % 6 ? '#000' : '#fff'; g.fillRect(20, y, W - 40, 1); } g.globalAlpha = 1;
}
export function canvasEl(host) {
  const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2; c.className = 'mgc';
  host.appendChild(c); const g = c.getContext('2d'); g.scale(2, 2);
  const toXY = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
  return { c, g, toXY };
}
export function hud(host, html) { let h = host.querySelector('.mgh'); if (!h) { h = document.createElement('div'); h.className = 'mgh'; host.prepend(h); } h.innerHTML = html; }
export const clamp01 = v => Math.max(0, Math.min(1, v));
/** 难度（练习场可选）：0 简单 · 1 普通 · 2 困难。时间和容差随难度变化 */
export const difficulty = { level: 1 };
export const dT = t => t * [1.35, 1, 0.75][difficulty.level];
export const dTol = x => x * [1.4, 1, 0.7][difficulty.level];

// =====================================================================
// 1. 裁剪
// =====================================================================
export function playCut(host) {
  return new Promise(resolve => {
    const { name, P } = mainOutline();
    const { c, g, toXY } = canvasEl(host);
    const F = fit(P, { x: 60, y: 40, w: W - 120, h: H - 80 }, 10);
    const outline = F.pts, R = resample(outline, 240);
    const hitN = new Uint8Array(R.pts.length);
    const path = []; let devSum = 0, devN = 0, lastSnip = 0, lastMiss = 0, down = false, travel = 0;
    const T = dT(20), t0 = performance.now(); let done = false, raf;
    const fabric = fabColor();
    const draw = () => {
      fabricBg(g, '#efe6d3');
      g.save(); pathPoly(g, outline); g.fillStyle = fabric; g.globalAlpha = 0.55; g.fill(); g.restore();
      g.setLineDash([7, 6]); g.strokeStyle = INK; g.lineWidth = 1.6; pathPoly(g, outline); g.stroke(); g.setLineDash([]);
      // 起点
      const s = R.pts[0]; g.fillStyle = RED; g.beginPath(); g.arc(s[0], s[1], 6, 0, 7); g.fill();
      g.font = '15px "Atelier Hand",cursive'; g.fillText('从这里开始剪', s[0] + 10, s[1] - 10);
      // 已剪的线
      g.lineWidth = 2.6; g.lineCap = 'round'; g.lineJoin = 'round';
      for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i]; if (b.br) continue; g.strokeStyle = b.d > 10 ? '#c97a3d' : RED; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
    };
    const finish = () => {
      if (done) return; done = true; cancelAnimationFrame(raf);
      const cov = hitN.reduce((a, b) => a + b, 0) / hitN.length, mean = devN ? devSum / devN : 30;
      const acc = clamp01(1 - mean / dTol(16));
      const score = Math.round(100 * Math.pow(cov, 1.15) * acc);
      // 剪下来的衣片“抬起来”
      draw(); g.save(); g.shadowColor = 'rgba(40,30,15,.35)'; g.shadowBlur = 14; g.shadowOffsetY = 8; pathPoly(g, outline); g.fillStyle = fabric; g.fill(); g.restore();
      g.strokeStyle = INK; g.lineWidth = 1.2; pathPoly(g, outline); g.stroke();
      resolve({ score, detail: `剪到 ${Math.round(cov * 100)}% 的轮廓 · 平均偏离 ${(mean / F.s).toFixed(1)} cm` });
    };
    const tick = () => {
      const left = T - (performance.now() - t0) / 1000;
      const cov = hitN.reduce((a, b) => a + b, 0) / hitN.length;
      hud(host, `<b>裁剪 · ${name}</b><span>沿虚线拖动剪刀，剪完一圈就好</span><span class="mgt">${Math.max(0, left).toFixed(1)} s</span><span class="mgbar"><i style="width:${Math.round(cov * 100)}%"></i></span>`);
      draw();
      if (left <= 0 || cov >= 0.97) return finish();
      raf = requestAnimationFrame(tick);
    };
    const move = e => {
      if (!down || done) return; const p = toXY(e); const last = path[path.length - 1];
      const d = polyDist(p, outline); p.d = d; path.push(p); devSum += Math.min(d, 30); devN++;
      for (let i = 0; i < R.pts.length; i++) if (!hitN[i] && Math.hypot(R.pts[i][0] - p[0], R.pts[i][1] - p[1]) < 13) hitN[i] = 1;
      if (last && !last.br) travel += Math.hypot(p[0] - last[0], p[1] - last[1]);
      const now = performance.now();
      if (travel > 40 && now - lastSnip > 120) { sfx.snip(); travel = 0; lastSnip = now; }
      if (d > 14 && now - lastMiss > 500) { sfx.miss(); lastMiss = now; }
    };
    c.addEventListener('pointerdown', e => { down = true; c.setPointerCapture(e.pointerId); const p = toXY(e); p.br = true; p.d = polyDist(p, outline); path.push(p); });
    c.addEventListener('pointermove', move);
    c.addEventListener('pointerup', () => { down = false; });
    c.addEventListener('pointercancel', () => { down = false; });
    c.style.cursor = 'crosshair';
    tick();
  });
}

// =====================================================================
// 2. 缝纫节奏
// =====================================================================
export function playSew(host) {
  return new Promise(resolve => {
    const { c, g } = canvasEl(host);
    const BPM = [92, 108, 126][difficulty.level], beat = 60 / BPM, N = 16, lead = 1.8, NEEDLE = 430, SPEED = 200; // px/s
    const notes = Array.from({ length: N }, (_, i) => ({ t: lead + i * beat, hit: null }));
    // 中段加两个半拍，增加一点变化
    notes[9].t -= beat / 2; notes[13].t -= beat / 2;
    const stitches = []; let t0 = performance.now(), done = false, raf, combo = 0;
    const now = () => (performance.now() - t0) / 1000;
    const judge = () => {
      if (done) return; const t = now();
      let best = null, bd = 1e9; for (const n of notes) if (!n.hit) { const d = Math.abs(n.t - t); if (d < bd) { bd = d; best = n; } }
      if (!best || bd > 0.25) { sfx.miss(); combo = 0; return; }
      best.hit = bd <= dTol(0.075) ? 'perfect' : bd <= dTol(0.15) ? 'good' : 'miss';
      if (best.hit === 'miss') { sfx.miss(); combo = 0; } else { sfx.sew(); combo++; }
      stitches.push({ q: best.hit, x0: t });
    };
    const draw = () => {
      const t = now();
      g.fillStyle = '#cdb68d'; g.fillRect(0, 0, W, H);
      // 布料（向左走）
      g.fillStyle = fabColor(); g.fillRect(0, 150, W, 140);
      g.globalAlpha = 0.08; for (let y = 150; y < 290; y += 3) { g.fillStyle = y % 6 ? '#000' : '#fff'; g.fillRect(0, y, W, 1); } g.globalAlpha = 1;
      // 净线（虚线）
      g.setLineDash([6, 6]); g.strokeStyle = 'rgba(38,50,74,.45)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 220); g.lineTo(W, 220); g.stroke(); g.setLineDash([]);
      // 已缝线迹：从针的位置往左移（漏针处留空）
      for (const s of stitches) {
        const x = NEEDLE - (t - s.x0) * SPEED; if (x < -30) continue;
        if (s.q === 'miss') continue;
        const wob = s.q === 'perfect' ? 0 : 5;
        g.strokeStyle = RED; g.lineWidth = 3; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x - 9, 220 + wob); g.lineTo(x + 9, 220 - wob * 0.4); g.stroke();
      }
      // 节拍点（从右往左）
      for (const n of notes) {
        const x = NEEDLE + (n.t - t) * SPEED; if (x < -20 || x > W + 20) continue;
        if (n.hit && n.hit !== 'miss') continue;
        if (!n.hit && t - n.t > 0.2) { n.hit = 'miss'; combo = 0; }
        g.fillStyle = n.hit === 'miss' ? 'rgba(38,50,74,.25)' : INK;
        g.beginPath(); g.arc(x, 110, 11, 0, 7); g.fill();
        g.fillStyle = CHALK; g.beginPath(); g.arc(x, 110, 4, 0, 7); g.fill();
      }
      // 缝纫机：机头 + 压脚 + 针
      g.fillStyle = '#2f3c57'; g.beginPath(); g.moveTo(NEEDLE - 60, 0); g.lineTo(W, 0); g.lineTo(W, 40); g.lineTo(NEEDLE + 46, 40); g.lineTo(NEEDLE + 46, 70); g.lineTo(NEEDLE - 46, 70); g.lineTo(NEEDLE - 46, 30); g.closePath(); g.fill();
      g.fillStyle = '#9aa1ad'; g.fillRect(NEEDLE - 18, 196, 36, 8); g.fillRect(NEEDLE + 10, 70, 5, 128);
      g.fillStyle = '#e7d4b1'; g.font = '13px "Playfair Display",serif'; g.textAlign = 'center'; g.fillText('ATELIER', NEEDLE + 140, 26); g.textAlign = 'left';
      const recent = stitches.length && t - stitches[stitches.length - 1].x0 < 0.08;
      g.strokeStyle = '#9aa1ad'; g.lineWidth = 3; g.beginPath(); g.moveTo(NEEDLE, 70); g.lineTo(NEEDLE, recent ? 222 : 188); g.stroke();
      g.strokeStyle = 'rgba(178,50,46,.5)'; g.lineWidth = 2; g.beginPath(); g.arc(NEEDLE, 110, 16, 0, 7); g.stroke();
      // 提示
      g.fillStyle = INK; g.font = '18px "Atelier Hand",cursive';
      if (t < lead - 0.2) g.fillText(`准备…  ${Math.ceil(lead - t)}`, 300, 350);
      else if (combo >= 4) g.fillText(`连续踩准 ${combo} 针！`, 300, 350);
    };
    const finish = () => {
      if (done) return; done = true; cancelAnimationFrame(raf);
      const p = notes.filter(n => n.hit === 'perfect').length, gd = notes.filter(n => n.hit === 'good').length;
      const score = Math.round((p + gd * 0.6) / N * 100);
      resolve({ score, detail: `正好 ${p} 针 · 稍偏 ${gd} 针 · 漏针 ${N - p - gd} 针` });
    };
    const tick = () => {
      const t = now();
      hud(host, `<b>缝纫节奏</b><span>圆点走到针下时按空格 / 点画面 / 点「踩踏板」</span><span class="mgt">${notes.filter(n => n.hit === 'perfect' || n.hit === 'good').length} / ${N} 针</span>`);
      draw();
      if (t > notes[N - 1].t + 0.8) return finish();
      raf = requestAnimationFrame(tick);
    };
    const key = e => { if (e.code === 'Space' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); judge(); } };
    document.addEventListener('keydown', key);
    c.addEventListener('pointerdown', e => { e.preventDefault(); judge(); });
    const pedal = document.createElement('button'); pedal.className = 'pri mgpedal'; pedal.textContent = '踩踏板'; pedal.onpointerdown = e => { e.preventDefault(); judge(); };
    host.appendChild(pedal);
    const p0 = new Promise(r => r()); p0.then(tick);
    const _resolve = resolve; resolve = v => { document.removeEventListener('keydown', key); _resolve(v); };
  });
}

// =====================================================================
// 3. 别针试穿
// =====================================================================
export function playPin(host) {
  return new Promise(resolve => {
    const { name, P } = mainOutline();
    const { c, g, toXY } = canvasEl(host);
    // 人台（正面剪影）
    const FORM = { x: 230, y: 30, w: 260, h: 380 };
    const F = fit(P, { x: FORM.x + 20, y: FORM.y + 30, w: FORM.w - 40, h: FORM.h - 60 }, 0);
    const target = F.pts;
    // 剪口：取左右最高的两点（肩）和最低的两点（下摆）
    const byY = target.map((p, i) => [p, i]).sort((a, b) => a[0][1] - b[0][1]);
    const cx = target.reduce((s, p) => s + p[0], 0) / target.length;
    const pick = (list, side) => list.find(([p]) => (side < 0 ? p[0] < cx : p[0] >= cx)) || list[0];
    const notches = [pick(byY, -1), pick(byY, 1)].map(([p]) => p);
    // 珠针位：腰线两侧 + 下摆两侧
    const midY = (byY[0][0][1] + byY[byY.length - 1][0][1]) / 2;
    const sideAt = (y, side) => { let best = null, bd = 1e9; for (const p of target) { if ((side < 0) !== (p[0] < cx)) continue; const d = Math.abs(p[1] - y); if (d < bd) { bd = d; best = p; } } return best || target[0]; };
    const pinSpots = [sideAt(midY, -1), sideAt(midY, 1), byY[byY.length - 1][0], byY[byY.length - 2][0]].map(p => ({ x: p[0], y: p[1], done: false }));
    let off = [-170 + Math.random() * 40, 60 + Math.random() * 30], drag = null, snapped = false, snapErr = 0, misses = 0;
    const T = dT(20), t0 = performance.now(); let done = false, raf;
    const fabric = fabColor();
    const draw = () => {
      g.fillStyle = '#efe6d3'; g.fillRect(0, 0, W, H);
      // 人台
      g.fillStyle = '#efe4cf'; g.strokeStyle = '#b89b6e'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(330, 30); g.lineTo(390, 30); g.lineTo(392, 52); g.bezierCurveTo(470, 62, 480, 92, 470, 140); g.bezierCurveTo(452, 200, 440, 230, 455, 300); g.bezierCurveTo(462, 350, 448, 390, 436, 410); g.lineTo(284, 410); g.bezierCurveTo(272, 390, 258, 350, 265, 300); g.bezierCurveTo(280, 230, 268, 200, 250, 140); g.bezierCurveTo(240, 92, 250, 62, 328, 52); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#6d5a46'; g.fillRect(352, 410, 16, 26);
      // 目标轮廓（淡）与剪口
      g.setLineDash([5, 6]); g.strokeStyle = 'rgba(38,50,74,.3)'; pathPoly(g, target); g.stroke(); g.setLineDash([]);
      for (const n of notches) { g.fillStyle = RED; g.beginPath(); g.moveTo(n[0] - 7, n[1] - 9); g.lineTo(n[0] + 7, n[1] - 9); g.lineTo(n[0], n[1]); g.closePath(); g.fill(); }
      // 衣片
      const shifted = target.map(([x, y]) => [x + off[0], y + off[1]]);
      g.save(); g.shadowColor = 'rgba(40,30,15,.3)'; g.shadowBlur = drag ? 16 : 6; g.shadowOffsetY = drag ? 10 : 3;
      pathPoly(g, shifted); g.fillStyle = fabric; g.globalAlpha = 0.92; g.fill(); g.restore();
      g.strokeStyle = INK; g.lineWidth = 1.4; pathPoly(g, shifted); g.stroke();
      for (const n of notches) { const x = n[0] + off[0], y = n[1] + off[1]; g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 6, y - 9); g.lineTo(x, y); g.lineTo(x + 6, y - 9); g.stroke(); }
      // 珠针位
      if (snapped) for (const s of pinSpots) {
        if (s.done) { g.strokeStyle = '#8f96a3'; g.lineWidth = 2; g.beginPath(); g.moveTo(s.x - 9, s.y + 9); g.lineTo(s.x + 4, s.y - 4); g.stroke(); g.fillStyle = RED; g.beginPath(); g.arc(s.x + 5, s.y - 5, 5, 0, 7); g.fill(); }
        else { g.strokeStyle = RED; g.lineWidth = 2; g.beginPath(); g.moveTo(s.x - 6, s.y - 6); g.lineTo(s.x + 6, s.y + 6); g.moveTo(s.x + 6, s.y - 6); g.lineTo(s.x - 6, s.y + 6); g.stroke(); }
      }
      g.fillStyle = INK; g.font = '17px "Atelier Hand",cursive';
      g.fillText(snapped ? '在红色 × 处点一下，别上珠针' : '把衣片拖到人台上，对齐两个红色剪口', 24, 34);
    };
    const finish = (timeout = false) => {
      if (done) return; done = true; cancelAnimationFrame(raf);
      const pins = pinSpots.filter(s => s.done).length;
      const tUsed = (performance.now() - t0) / 1000;
      const align = snapped ? clamp01(1 - snapErr / 30) : 0;
      const score = Math.round(100 * (0.45 * align + 0.4 * pins / pinSpots.length + 0.15 * clamp01((T - tUsed) / T)) * (misses > 3 ? 0.85 : 1));
      draw();
      resolve({ score, detail: `${snapped ? `剪口误差 ${(snapErr / F.s).toFixed(1)} cm` : '没对上剪口'} · 别上 ${pins}/${pinSpots.length} 根珠针${timeout ? ' · 时间到' : ''}` });
    };
    const tick = () => {
      const left = T - (performance.now() - t0) / 1000;
      hud(host, `<b>别针试穿 · ${name}</b><span>${snapped ? '别珠针' : '对剪口'}</span><span class="mgt">${Math.max(0, left).toFixed(1)} s</span>`);
      draw();
      if (left <= 0) return finish(true);
      raf = requestAnimationFrame(tick);
    };
    const inside = (p, pts) => { let c2 = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c2 = !c2; } return c2; };
    c.addEventListener('pointerdown', e => {
      if (done) return; const p = toXY(e);
      if (!snapped) {
        if (inside(p, target.map(([x, y]) => [x + off[0], y + off[1]]))) { drag = { p, off: [...off] }; c.setPointerCapture(e.pointerId); }
        return;
      }
      const s = pinSpots.find(s => !s.done && Math.hypot(s.x - p[0], s.y - p[1]) < 18);
      if (s) { s.done = true; sfx.pin(); if (pinSpots.every(s => s.done)) setTimeout(() => finish(), 350); }
      else { misses++; sfx.miss(); }
    });
    host._dbg = () => ({ off, target, pinSpots });   // 仅供自动测试读取
    c.addEventListener('pointermove', e => { if (!drag) return; const p = toXY(e); off = [drag.off[0] + p[0] - drag.p[0], drag.off[1] + p[1] - drag.p[1]]; });
    c.addEventListener('pointerup', () => {
      if (!drag) return; drag = null;
      const err = Math.hypot(off[0], off[1]);
      if (err < 24) { snapErr = err; off = [0, 0]; snapped = true; sfx.pin(); }
      else { misses++; sfx.miss(); }
    });
    tick();
  });
}

export const GAMES = [
  { id: 'cut', zh: '裁剪', en: 'Cutting', desc: '拖着剪刀沿纸样净线剪下来', play: playCut, icon: '✂' },
  { id: 'sew', zh: '缝纫节奏', en: 'Sewing', desc: '按节拍踩踏板，线迹才整齐', play: playSew, icon: '〰' },
  { id: 'pin', zh: '别针试穿', en: 'Pinning', desc: '把衣片别到人台上，对上剪口', play: playPin, icon: '📍' },
];
export { reduced };
