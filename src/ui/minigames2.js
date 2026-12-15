// 第二批做工小游戏：熨烫分缝 · 排料 · 对格对条 · 装拉链 · 钉扣 · 质检找茬
// 和第一批一样：只“读取”当前纸样画图，不会改动纸样。
import { state } from '../core/store.js';
import * as sfx from './sfx.js';
import { getFabric } from '../render/fabrics.js';
import { getTrim } from '../render/trims.js';
import { W, H, INK, RED, CHALK, fabColor, mainOutline, fit, pathPoly, canvasEl, hud, clamp01, resample, dT, dTol, difficulty } from './minigames.js';

const now = () => performance.now() / 1000;
function shade(hex, k) {
  const n = parseInt((hex || '#cccccc').replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  const f = c => Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
const lum = hex => { const n = parseInt((hex || '#cccccc').replace('#', '').slice(0, 6), 16); return (0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255; };
const lineCol = hex => lum(hex) > 0.55 ? INK : CHALK;
/** 通用：只在宿主还在页面上时继续循环；关掉弹窗后自动停下 */
function loop(host, fn) {
  let raf = 0, stop = false;
  const step = () => { if (stop) return; if (!host.isConnected) { stop = true; return; } if (fn() === false) { stop = true; return; } raf = requestAnimationFrame(step); };
  raf = requestAnimationFrame(step);
  return () => { stop = true; cancelAnimationFrame(raf); };
}
function button(host, label, cls = '') {
  const b = document.createElement('button'); b.className = 'mgbtn ' + cls; b.textContent = label; host.appendChild(b); return b;
}
function pip(x, y, P) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
const areaOf = P => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a / 2); };

/** 面料耐热：丝缎类低温，呢料要蒸汽，棉麻高温 */
function heatProfile() {
  const id = state.fabric.id;
  if (['leather', 'suede', 'tuscanLeather'].includes(id)) return { rate: 1.25, zh: '皮革 · 不能直接烫，垫布快走', steamNeed: false };
  if (['satin', 'crepe', 'chiffon', 'organza', 'velvet', 'tulle', 'sequin', 'lace', 'charmeuse', 'georgette', 'acetate', 'stretchSatin', 'polySatin', 'crepeSatin', 'heavyCrepe', 'dupioni', 'lurex', 'mesh', 'songjin', 'xiangyun', 'leavers', 'mikado', 'nishijin', 'chirimen', 'taffeta'].includes(id)) return { rate: 1.05, zh: '低温 · 丝缎怕烫，要快走', steamNeed: false };
  if (['wool', 'tweed', 'cashmere', 'flannel', 'gabardine', 'herringbone', 'plaidWool', 'mohair', 'coutureTweed', 'merino', 'comoTwill', 'fleece'].includes(id)) return { rate: 0.65, zh: '中温 · 呢料要蒸汽才压得开', steamNeed: true };
  if (['linen', 'denim', 'poplin', 'muslin', 'corduroy', 'canvas', 'oxford', 'twillCotton', 'seersucker', 'linenCotton', 'omiLinen', 'terry'].includes(id)) return { rate: 0.42, zh: '高温 · 棉麻耐烫', steamNeed: false };
  return { rate: 0.8, zh: '中低温', steamNeed: false };
}

// =====================================================================
// 4. 熨烫分缝
// =====================================================================
export function playPress(host) {
  return new Promise(resolve => {
    const { c, g, toXY } = canvasEl(host);
    const HP = heatProfile(), fab = fabColor(), lc = lineCol(fab);
    const X0 = 60, X1 = 660, SY = 220, NC = 100, cw = (X1 - X0) / NC;
    const open = new Float32Array(NC), heat = new Float32Array(NC), scorch = new Uint8Array(NC);
    let iron = null, down = false, steam = false, water = 1, t0 = now(), last = t0, done = false, lastSnd = 0;
    const T = dT(16);
    const steamBtn = button(host, '按住喷蒸汽', 'mgsteam');
    const sOn = e => { e.preventDefault(); steam = true; }, sOff = () => { steam = false; };
    steamBtn.addEventListener('pointerdown', sOn); steamBtn.addEventListener('pointerup', sOff); steamBtn.addEventListener('pointerleave', sOff);
    const key = e => { if (e.code === 'Space' || e.key === 'Shift') { e.preventDefault(); steam = e.type === 'keydown'; } };
    document.addEventListener('keydown', key); document.addEventListener('keyup', key);
    const finish = () => {
      if (done) return; done = true; stopLoop();
      document.removeEventListener('keydown', key); document.removeEventListener('keyup', key);
      const cov = open.reduce((a, v) => a + Math.min(1, v), 0) / NC, sc = scorch.reduce((a, v) => a + v, 0) / NC;
      const score = Math.round(100 * clamp01(Math.pow(cov, 1.2) * (1 - sc * 2.5)));
      resolve({ score, meta: { scorch: sc, fabric: state.fabric.id }, detail: `压开 ${Math.round(cov * 100)}% 的缝份${sc > 0 ? ` · 烫坏 ${Math.max(1, Math.round(sc * 100))}%` : ' · 没有烫坏'}` });
    };
    const drawIron = (x, y) => {
      g.save(); g.translate(x, y);
      g.fillStyle = 'rgba(40,30,15,.18)'; g.beginPath(); g.ellipse(4, 26, 62, 12, 0, 0, 7); g.fill();
      g.fillStyle = '#c9ced6'; g.strokeStyle = '#5d6577'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(-58, 18); g.lineTo(52, 18); g.quadraticCurveTo(64, 18, 58, 4); g.lineTo(30, -12); g.lineTo(-58, -12); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#26324a'; g.beginPath(); g.moveTo(-40, -12); g.quadraticCurveTo(-36, -38, -10, -38); g.lineTo(26, -38); g.quadraticCurveTo(36, -36, 30, -12); g.closePath(); g.fill();
      g.fillStyle = '#b2322e'; g.fillRect(-6, -30, 14, 6);
      if (steam && water > 0) { g.fillStyle = 'rgba(255,255,255,.75)'; for (let k = 0; k < 6; k++) { const a = (performance.now() / 160 + k) % 3; g.globalAlpha = 0.7 - a * 0.22; g.beginPath(); g.arc(-50 + k * 20 + Math.sin(k + a) * 4, 22 + a * 10, 5 + a * 4, 0, 7); g.fill(); } g.globalAlpha = 1; }
      g.restore();
    };
    const tick = () => {
      const t = now(), dt = Math.min(0.05, t - last); last = t;
      const left = T - (t - t0);
      if (steam && water > 0) water = Math.max(0, water - dt * 0.28); else water = Math.min(1, water + dt * 0.06);
      const st = steam && water > 0;
      for (let k = 0; k < NC; k++) {
        const cx = X0 + (k + 0.5) * cw;
        const under = iron && down && Math.abs(cx - iron[0]) < 52 && Math.abs(iron[1] - SY) < 34;
        if (under) {
          const near = 1 / (1 + Math.abs(iron[1] - SY) / 16);
          open[k] += dt * near * (st ? 2.6 : 1.3) * (HP.steamNeed && !st ? 0.35 : 1);
          heat[k] += dt * HP.rate * (st ? 0.55 : 1);
          if (heat[k] > 1 && !scorch[k]) { scorch[k] = 1; sfx.miss(); }
        } else heat[k] = Math.max(0, heat[k] - dt * 0.9);
      }
      if (st && t - lastSnd > 0.9) { sfx.steam(); lastSnd = t; }
      // ---- 画 ----
      g.fillStyle = '#cdb68d'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#8fa0b5'; g.fillRect(30, 120, W - 60, 200); // 烫台
      g.fillStyle = fab; g.fillRect(X0 - 20, 150, X1 - X0 + 40, 140);
      g.globalAlpha = 0.08; for (let y = 150; y < 290; y += 3) { g.fillStyle = y % 6 ? '#000' : '#fff'; g.fillRect(X0 - 20, y, X1 - X0 + 40, 1); } g.globalAlpha = 1;
      for (let k = 0; k < NC; k++) {
        const x = X0 + k * cw, o = Math.min(1, open[k]);
        // 没压开的缝份鼓起一道棱
        if (o < 1) { const gr = g.createLinearGradient(0, SY - 10, 0, SY + 10); gr.addColorStop(0, shade(fab, 0.18 * (1 - o))); gr.addColorStop(0.5, shade(fab, -0.25 * (1 - o))); gr.addColorStop(1, shade(fab, 0.12 * (1 - o))); g.fillStyle = gr; g.fillRect(x, SY - 10, cw + 0.5, 20); }
        // 压开后缝份向两边分开
        if (o > 0.15) { g.strokeStyle = shade(fab, -0.18); g.globalAlpha = o; g.lineWidth = 1; g.beginPath(); g.moveTo(x, SY - 4 - o * 8); g.lineTo(x + cw, SY - 4 - o * 8); g.moveTo(x, SY + 4 + o * 8); g.lineTo(x + cw, SY + 4 + o * 8); g.stroke(); g.globalAlpha = 1; }
        if (scorch[k]) { g.fillStyle = 'rgba(120,70,25,.55)'; g.beginPath(); g.ellipse(x + cw / 2, SY + Math.sin(k) * 4, cw * 1.6, 9, 0, 0, 7); g.fill(); }
        if (heat[k] > 0.55 && !scorch[k]) { g.fillStyle = `rgba(178,50,46,${(heat[k] - 0.55) * 0.9})`; g.fillRect(x, SY - 18, cw + 0.5, 3); }
      }
      g.setLineDash([5, 4]); g.strokeStyle = RED; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X0 - 20, SY); g.lineTo(X1 + 20, SY); g.stroke(); g.setLineDash([]);
      if (iron) drawIron(iron[0], iron[1]);
      // 仪表
      g.fillStyle = INK; g.font = '16px "Atelier Hand",cursive'; g.fillText(`${getFabric(state.fabric.id).zh}：${HP.zh}`, 32, 36);
      const hmax = iron ? Math.max(...Array.from(heat).map((h, k) => Math.abs(X0 + (k + 0.5) * cw - iron[0]) < 52 ? h : 0)) : 0;
      g.fillStyle = 'rgba(38,50,74,.15)'; g.fillRect(32, 52, 180, 8); g.fillStyle = hmax > 0.8 ? RED : '#c98a3d'; g.fillRect(32, 52, 180 * Math.min(1, hmax), 8);
      g.fillStyle = INK; g.font = '12px sans-serif'; g.fillText('温度', 220, 60);
      g.fillStyle = 'rgba(38,50,74,.15)'; g.fillRect(32, 68, 180, 8); g.fillStyle = '#6f9cc9'; g.fillRect(32, 68, 180 * water, 8);
      g.fillStyle = INK; g.fillText('水箱', 220, 76);
      const cov = open.reduce((a, v) => a + Math.min(1, v), 0) / NC;
      hud(host, `<b>熨烫分缝</b><span>按住熨斗沿红色缝线来回走，把缝份压开；停太久会烫坏</span><span class="mgt">${Math.max(0, left).toFixed(1)} s</span><span class="mgbar"><i style="width:${Math.round(cov * 100)}%"></i></span>`);
      if (left <= 0 || cov >= 0.985) { finish(); return false; }
    };
    const stopLoop = loop(host, tick);
    c.addEventListener('pointerdown', e => { down = true; iron = toXY(e); c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', e => { iron = toXY(e); });
    c.addEventListener('pointerup', () => { down = false; });
    c.addEventListener('pointercancel', () => { down = false; });
    c.style.cursor = 'none';
    host._dbg = () => ({ open, scorch, setIron: (x, y, d) => { iron = [x, y]; down = d; } });
  });
}

// =====================================================================
// 5. 排料
// =====================================================================
/** 当前纸样的裁片清单（成对的裁两片），cm，y 向上；只读 */
export function cutList(max = 8) {
  const out = [];
  for (const pc of state.pieces || []) {
    const P = pc.pts.map(q => [q.x, q.y]); if (P.length < 3) continue;
    const a = areaOf(P); if (a < 40) continue;
    out.push({ name: pc.zh || '衣片', P, a });
    if (pc.pair) out.push({ name: pc.zh || '衣片', P: P.map(([x, y]) => [-x, y]), a });
  }
  out.sort((p, q) => q.a - p.a);
  return out.slice(0, max);
}
export function playMarker(host) {
  return new Promise(resolve => {
    const { c, g, toXY } = canvasEl(host);
    const fab = fabColor(), lc = lineCol(fab);
    let list = cutList(8);
    if (!list.length) list = [{ name: '衣片', P: [[-20, 0], [20, 0], [24, -40], [-24, -40]], a: 1760 }];
    // 排料时布纹线（衣片 y）沿布长方向（画面 x）：衣片转 90°
    const pieces = list.map((p, i) => {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of p.P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const loc = p.P.map(([x, y]) => [y - (y0 + y1) / 2, x - (x0 + x1) / 2]); // 旋转后，中心为原点
      return { i, name: p.name, loc, a: p.a, w: y1 - y0, h: x1 - x0, at: null, flip: false, ok: false };
    });
    const maxH = Math.max(...pieces.map(p => p.h));
    const FW = maxH > 138 ? 150 : 140;                        // 幅宽（cm）
    const MX0 = 20, MY0 = 64, MX1 = 540, MY1 = 404;
    const s = (MY1 - MY0) / FW, LMAX = (MX1 - MX0) / s;         // px/cm
    const queue = pieces.slice(); let held = null, done = false, t0 = now();
    const T = dT(30);
    const shapeAt = p => p.loc.map(([x, y]) => [p.at[0] + (p.flip ? -x : x), p.at[1] + (p.flip ? -y : y)]);
    const GW = Math.ceil(LMAX), GH = FW, grid = new Uint8Array(GW * GH);
    const validate = () => {
      grid.fill(0);
      for (const p of pieces) { p.ok = false; p.cells = null; }
      const placed = pieces.filter(p => p.at);
      for (const p of placed) {
        const S = shapeAt(p); const cells = [];
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of S) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        p.inside = x0 >= -0.5 && y0 >= -0.5 && x1 <= LMAX + 0.5 && y1 <= FW + 0.5;
        for (let gx = Math.max(0, Math.floor(x0)); gx <= Math.min(GW - 1, Math.ceil(x1)); gx++) for (let gy = Math.max(0, Math.floor(y0)); gy <= Math.min(GH - 1, Math.ceil(y1)); gy++) if (pip(gx + 0.5, gy + 0.5, S)) cells.push(gy * GW + gx);
        p.cells = cells; for (const k of cells) grid[k]++;
      }
      for (const p of placed) { const ov = p.cells.filter(k => grid[k] > 1).length; p.ok = p.inside && ov <= p.cells.length * 0.015; }
    };
    const finish = () => {
      if (done) return; done = true; stopLoop(); validate();
      const ok = pieces.filter(p => p.ok);
      let L = 0; for (const p of ok) for (const [x] of shapeAt(p)) L = Math.max(L, x);
      const util = L ? ok.reduce((a, p) => a + p.a, 0) / (FW * L) : 0;
      const placedFrac = ok.length / pieces.length;
      const score = Math.round(100 * placedFrac * clamp01(0.25 + (util - 0.35) / 0.35 * 0.75));
      resolve({ score, meta: { util, all: ok.length === pieces.length }, detail: `排好 ${ok.length}/${pieces.length} 片 · 用料 ${(L / 100).toFixed(2)} m（幅宽 ${FW} cm）· 利用率 ${Math.round(util * 100)}%` });
    };
    const flipBtn = button(host, '转 180°（布纹不变）');
    const doneBtn = button(host, '排好了', 'pri');
    let lastPlaced = null;
    flipBtn.onclick = () => { if (lastPlaced) { lastPlaced.flip = !lastPlaced.flip; validate(); sfx.paper(); } };
    doneBtn.onclick = finish;
    const toCm = ([x, y]) => [(x - MX0) / s, (MY1 - y) / s];
    const toPx = ([x, y]) => [MX0 + x * s, MY1 - y * s];
    const tick = () => {
      const left = T - (now() - t0);
      g.fillStyle = '#efe6d3'; g.fillRect(0, 0, W, H);
      // 布：两侧布边
      g.fillStyle = fab; g.fillRect(MX0, MY0, MX1 - MX0, MY1 - MY0);
      g.globalAlpha = 0.07; for (let y = MY0; y < MY1; y += 3) { g.fillStyle = y % 6 ? '#000' : '#fff'; g.fillRect(MX0, y, MX1 - MX0, 1); } g.globalAlpha = 1;
      g.fillStyle = shade(fab, -0.2); g.fillRect(MX0, MY0, MX1 - MX0, 4); g.fillRect(MX0, MY1 - 4, MX1 - MX0, 4);
      g.fillStyle = INK; g.font = '13px "Atelier Hand",cursive'; g.fillText(`布边 · 幅宽 ${FW} cm`, MX0 + 6, MY0 - 6);
      g.fillText('→ 经向（布纹线方向）', MX1 - 140, MY0 - 6);
      for (let m = 50; m < LMAX; m += 50) { const x = MX0 + m * s; g.strokeStyle = 'rgba(38,50,74,.25)'; g.beginPath(); g.moveTo(x, MY1); g.lineTo(x, MY1 + 6); g.stroke(); g.fillStyle = 'rgba(38,50,74,.6)'; g.font = '10px sans-serif'; g.fillText(m + '', x - 8, MY1 + 16); }
      // 已排的衣片
      for (const p of pieces) {
        if (!p.at || p === held) continue;
        const S = shapeAt(p).map(toPx);
        g.save(); pathPoly(g, S); g.fillStyle = p.ok ? 'rgba(245,241,232,.92)' : 'rgba(178,50,46,.35)'; g.fill();
        g.strokeStyle = p.ok ? INK : RED; g.lineWidth = 1.3; g.stroke();
        // 布纹线
        const [cx, cy] = toPx(p.at); g.strokeStyle = p.ok ? 'rgba(38,50,74,.55)' : RED; g.beginPath(); g.moveTo(cx - p.w * s * 0.3, cy); g.lineTo(cx + p.w * s * 0.3, cy); g.stroke();
        g.beginPath(); g.moveTo(cx + p.w * s * 0.3 - 5, cy - 4); g.lineTo(cx + p.w * s * 0.3, cy); g.lineTo(cx + p.w * s * 0.3 - 5, cy + 4); g.stroke();
        g.restore();
      }
      // 待排区
      g.fillStyle = 'rgba(38,50,74,.06)'; g.fillRect(MX1 + 14, MY0, W - MX1 - 26, MY1 - MY0);
      g.fillStyle = INK; g.font = '14px "Atelier Hand",cursive'; g.fillText(`待排 ${queue.length} 片`, MX1 + 24, MY0 + 20);
      const nx = queue[0];
      if (nx && nx !== held) {
        const k = Math.min(1, (W - MX1 - 50) / (nx.w * s), 140 / (nx.h * s));
        const cx = (MX1 + W) / 2 + 6, cy = MY0 + 120;
        const S = nx.loc.map(([x, y]) => [cx + x * s * k, cy - y * s * k]);
        pathPoly(g, S); g.fillStyle = 'rgba(245,241,232,.95)'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.2; g.stroke();
        g.fillStyle = INK; g.font = '13px sans-serif'; g.fillText(nx.name, MX1 + 24, MY0 + 214);
        nx._preview = { cx, cy, r: Math.max(nx.w, nx.h) * s * k / 2 + 10 };
        if (queue[1]) { g.fillStyle = 'rgba(38,50,74,.5)'; g.font = '12px sans-serif'; g.fillText(`下一片：${queue[1].name}`, MX1 + 24, MY0 + 236); }
      }
      if (held) {
        const S = shapeAt(held).map(toPx);
        g.save(); g.shadowColor = 'rgba(40,30,15,.3)'; g.shadowBlur = 12; g.shadowOffsetY = 6; pathPoly(g, S); g.fillStyle = 'rgba(245,241,232,.95)'; g.fill(); g.restore();
        g.strokeStyle = INK; g.lineWidth = 1.4; pathPoly(g, S); g.stroke();
      }
      validate();
      const ok = pieces.filter(p => p.ok); let L = 0; for (const p of ok) for (const [x] of shapeAt(p)) L = Math.max(L, x);
      const util = L ? ok.reduce((a, p) => a + p.a, 0) / (FW * L) : 0;
      if (L) { const x = MX0 + L * s; g.setLineDash([6, 5]); g.strokeStyle = RED; g.beginPath(); g.moveTo(x, MY0 - 2); g.lineTo(x, MY1 + 2); g.stroke(); g.setLineDash([]); g.fillStyle = RED; g.font = '13px "Atelier Hand",cursive'; g.fillText(`${(L / 100).toFixed(2)} m`, x + 4, MY1 - 8); }
      hud(host, `<b>排料</b><span>把衣片拖进布里，紧凑地排、不要重叠、不能出布边</span><span>利用率 ${Math.round(util * 100)}%</span><span class="mgt">${Math.max(0, left).toFixed(1)} s</span>`);
      if (left <= 0) { finish(); return false; }
      if (!queue.length && !held && pieces.every(p => p.ok)) { setTimeout(finish, 600); return false; }
    };
    const stopLoop = loop(host, tick);
    let grabOff = [0, 0];
    c.addEventListener('pointerdown', e => {
      if (done) return; const p = toXY(e), cm = toCm(p);
      const nx = queue[0];
      if (nx && nx._preview && Math.hypot(p[0] - nx._preview.cx, p[1] - nx._preview.cy) < nx._preview.r) { held = nx; held.at = cm; grabOff = [0, 0]; queue.shift(); c.setPointerCapture(e.pointerId); sfx.paper(); return; }
      for (let i = pieces.length - 1; i >= 0; i--) { const q = pieces[i]; if (q.at && pip(cm[0], cm[1], shapeAt(q))) { held = q; grabOff = [q.at[0] - cm[0], q.at[1] - cm[1]]; c.setPointerCapture(e.pointerId); return; } }
    });
    c.addEventListener('pointermove', e => { if (!held) return; const cm = toCm(toXY(e)); held.at = [cm[0] + grabOff[0], cm[1] + grabOff[1]]; });
    c.addEventListener('pointerup', () => {
      if (!held) return; const p = held; held = null; lastPlaced = p; validate();
      // 轻微吸附到布边
      const S = shapeAt(p); let y0 = 1e9, y1 = -1e9, x0 = 1e9; for (const [x, y] of S) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); x0 = Math.min(x0, x); }
      if (y0 < 3 && y0 > -6) p.at[1] -= y0; else if (y1 > FW - 3 && y1 < FW + 6) p.at[1] -= y1 - FW;
      if (x0 < 3 && x0 > -6) p.at[0] -= x0;
      validate(); (p.ok ? sfx.pin : sfx.miss)();
    });
    host._dbg = () => ({ pieces, queue, FW, s, MX0, MY1, LMAX, place: (i, x, y, flip) => { const p = pieces[i]; const qi = queue.indexOf(p); if (qi >= 0) queue.splice(qi, 1); p.at = [x, y]; p.flip = !!flip; validate(); return p.ok; } });
  });
}

// =====================================================================
// 6. 对格对条
// =====================================================================
export function playPlaid(host) {
  return new Promise(resolve => {
    const { c, g, toXY } = canvasEl(host);
    const fab = fabColor(), acc = state.fabric.accent || '#ffffff', print = state.fabric.print;
    const P = 56, R = 3, T = dT(18);
    let round = 0, off = 0, target = 0, drag = null, done = false, t0 = now();
    const errs = [];
    const newRound = () => { target = (Math.random() - 0.5) * P * 0.9; off = target + (Math.random() < 0.5 ? -1 : 1) * (P * 0.25 + Math.random() * P * 0.2); };
    newRound();
    const stripes = (x0, x1, dy, slope) => {
      g.save(); g.beginPath(); g.rect(x0, 70, x1 - x0, 300); g.clip();
      g.fillStyle = fab; g.fillRect(x0, 70, x1 - x0, 300);
      for (let y = -P * 2; y < 300 + P * 2; y += P) {
        const yy = 70 + y + (dy % P);
        g.fillStyle = acc; g.globalAlpha = 0.85; g.fillRect(x0, yy, x1 - x0, 10); g.globalAlpha = 0.5; g.fillRect(x0, yy + 18, x1 - x0, 3); g.globalAlpha = 1;
      }
      if (print !== 'stripe') for (let x = x0 - P; x < x1 + P; x += P) { g.fillStyle = acc; g.globalAlpha = 0.35; g.fillRect(x + ((x0 / P) % 1) * P, 70, 10, 300); g.globalAlpha = 1; }
      g.restore();
    };
    const finish = () => {
      if (done) return; done = true; stopLoop();
      while (errs.length < R) errs.push(P / 2);
      const mean = errs.reduce((a, b) => a + b, 0) / errs.length;
      const score = Math.round(100 * clamp01(1 - mean / dTol(P * 0.35)));
      resolve({ score, meta: { mm: mean / P * 6 }, detail: `平均错位 ${(mean / P * 6).toFixed(1)} mm（每道侧缝）` });
    };
    const btn = button(host, '对好了，车缝', 'pri');
    btn.onclick = () => {
      if (done) return;
      let e = Math.abs(off - target) % P; e = Math.min(e, P - e); errs.push(e);
      sfx.sew(); round++;
      if (round >= R) finish(); else newRound();
    };
    const tick = () => {
      const left = T - (now() - t0);
      g.fillStyle = '#efe6d3'; g.fillRect(0, 0, W, H);
      stripes(110, 360, target, 0);
      stripes(360, 610, off, 0);
      g.strokeStyle = INK; g.lineWidth = 1.5; g.strokeRect(110, 70, 250, 300); g.strokeRect(360, 70, 250, 300);
      g.setLineDash([6, 5]); g.strokeStyle = RED; g.lineWidth = 2; g.beginPath(); g.moveTo(360, 60); g.lineTo(360, 380); g.stroke(); g.setLineDash([]);
      g.fillStyle = INK; g.font = '15px "Atelier Hand",cursive'; g.fillText('前片（不动）', 160, 62); g.fillText('后片 ↕ 拖动', 420, 62); g.fillText('侧缝', 344, 400);
      g.fillText(`第 ${Math.min(R, round + 1)} / ${R} 道缝`, 30, 36);
      hud(host, `<b>对格对条</b><span>上下拖动右边的后片，让条纹在侧缝处对齐</span><span class="mgt">${Math.max(0, left).toFixed(1)} s</span>`);
      if (left <= 0) { finish(); return false; }
    };
    const stopLoop = loop(host, tick);
    c.addEventListener('pointerdown', e => { const p = toXY(e); drag = { y: p[1], off }; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', e => { if (!drag) return; off = drag.off + (toXY(e)[1] - drag.y); });
    c.addEventListener('pointerup', () => { drag = null; });
    host._dbg = () => ({ get target() { return target; }, set off(v) { off = v; }, get off() { return off; }, sew: () => btn.onclick() });
  });
}

// =====================================================================
// 7. 装拉链
// =====================================================================
export function playZip(host) {
  return new Promise(resolve => {
    const { c, g, toXY } = canvasEl(host);
    const fab = fabColor();
    const zt = (state.trims || []).find(t => getTrim(t.type)?.group === 'zip');
    const invis = zt && zt.type === 'invisZip';
    const zcol = (zt && getTrim(zt.type)?.color) || '#c9a46a';
    const ZX = 300, GAPX = invis ? 9 : 20, Y0 = 50, Y1 = 400, DUR = [12, 10, 8][difficulty.level];
    let nx = ZX + GAPX + 30, t0 = now(), done = false, last = t0, keys = 0;
    const trail = [], devs = [];
    const drift = y => Math.sin(y / 46) * 9 + Math.sin(y / 17 + 1) * 3;   // 布料被拉动的偏移
    const key = e => { if (e.key === 'ArrowLeft') { keys = e.type === 'keydown' ? -1 : 0; e.preventDefault(); } if (e.key === 'ArrowRight') { keys = e.type === 'keydown' ? 1 : 0; e.preventDefault(); } };
    document.addEventListener('keydown', key); document.addEventListener('keyup', key);
    const finish = () => {
      if (done) return; done = true; stopLoop();
      document.removeEventListener('keydown', key); document.removeEventListener('keyup', key);
      const mean = devs.length ? devs.reduce((a, b) => a + b, 0) / devs.length : 20;
      const score = Math.round(100 * clamp01(1 - (mean - 1.2) / dTol(11)));
      resolve({ score, detail: `${invis ? '隐形拉链 · ' : ''}线迹平均偏离 ${(mean / 20 * 6).toFixed(1)} mm` });
    };
    const tick = () => {
      const t = now(), dt = Math.min(0.05, t - last); last = t;
      const k = clamp01((t - t0 - 1) / DUR), y = Y0 + (Y1 - Y0) * k;
      if (keys) nx += keys * dt * 90;
      const dx = drift(y);
      if (t - t0 > 1 && k < 1) { trail.push([nx, y]); devs.push(Math.abs(nx - (ZX + GAPX + dx))); if (trail.length % 6 === 0) sfx.sew(1, 0.02); }
      g.fillStyle = '#cdb68d'; g.fillRect(0, 0, W, H);
      g.save(); g.translate(0, 0);
      // 布 + 拉链（随布被拉动轻微摆动）
      g.fillStyle = fab; g.fillRect(120, 20, 480, 400);
      g.globalAlpha = 0.07; for (let yy = 20; yy < 420; yy += 3) { g.fillStyle = yy % 6 ? '#000' : '#fff'; g.fillRect(120, yy, 480, 1); } g.globalAlpha = 1;
      for (let yy = 20; yy < 420; yy += 4) {
        const d = drift(yy);
        g.fillStyle = invis ? shade(fab, -0.12) : '#2b2526'; g.fillRect(ZX - 14 + d, yy, 28, 4);
        g.fillStyle = invis ? shade(fab, -0.3) : zcol; if (!invis || yy % 8 === 0) g.fillRect(ZX - (invis ? 1 : 4) + d + (yy % 8 ? 2 : -2), yy, invis ? 2 : 6, 3);
      }
      // 参考线（划粉）
      g.setLineDash([3, 7]); g.strokeStyle = 'rgba(245,241,232,.8)'; g.lineWidth = 1.5; g.beginPath(); for (let yy = Y0; yy <= Y1; yy += 4) { const x = ZX + GAPX + drift(yy); yy === Y0 ? g.moveTo(x, yy) : g.lineTo(x, yy); } g.stroke(); g.setLineDash([]);
      // 已缝线迹
      g.strokeStyle = RED; g.lineWidth = 2.2; g.setLineDash([6, 3]); g.beginPath(); trail.forEach(([x, yy], i) => i ? g.lineTo(x, yy) : g.moveTo(x, yy)); g.stroke(); g.setLineDash([]);
      // 压脚
      g.fillStyle = 'rgba(154,161,173,.9)'; g.fillRect(nx - (invis ? 4 : 14), y - 12, invis ? 18 : 22, 24);
      g.fillStyle = INK; g.beginPath(); g.arc(nx, y, 2.5, 0, 7); g.fill();
      g.restore();
      g.fillStyle = INK; g.font = '15px "Atelier Hand",cursive'; g.fillText(invis ? '隐形拉链：贴着齿边走' : '压脚贴齿，沿划粉线缝', 20, 36);
      if (t - t0 < 1) { g.font = '22px "Atelier Hand",cursive'; g.fillText('准备…', 330, 230); }
      hud(host, `<b>装拉链</b><span>左右拖动（或 ← →）控制压脚，跟着白色划粉线走</span><span class="mgt">${Math.round(k * 100)}%</span>`);
      if (k >= 1) { finish(); return false; }
    };
    const stopLoop = loop(host, tick);
    let drag = null;
    c.addEventListener('pointerdown', e => { drag = { x: toXY(e)[0], nx }; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', e => { if (!drag) return; nx = drag.nx + (toXY(e)[0] - drag.x); });
    c.addEventListener('pointerup', () => { drag = null; });
    host._dbg = () => ({ setX: v => { nx = v; }, target: y => ZX + GAPX + drift(y), get y() { return Y0 + (Y1 - Y0) * clamp01((now() - t0 - 1) / DUR); } });
  });
}

// =====================================================================
// 8. 钉扣 / 扣眼
// =====================================================================
export function buttonCount() {
  const t = (state.trims || []).filter(t => ['button', 'cn'].includes(getTrim(t.type)?.group) && t.inst !== 'mirror' && t.x >= 0);
  return Math.max(4, Math.min(7, t.length || 5));
}
export function playButtons(host) {
  return new Promise(resolve => {
    const { c, g, toXY } = canvasEl(host);
    const fab = fabColor(), lc = lineCol(fab);
    const N = buttonCount(), CX = 360, YA = 72, YB = 388, T = dT(14);
    const btns = [[CX, YA], [CX, YB]];
    const bt = (state.trims || []).find(t => ['button', 'cn'].includes(getTrim(t.type)?.group));
    const bcol = (bt && getTrim(bt.type)?.color) || '#3b2b26';
    let t0 = now(), done = false;
    const finish = (timeout) => {
      if (done) return; done = true; stopLoop();
      const ys = btns.map(b => b[1]).sort((a, b) => a - b);
      const ideal = (YB - YA) / (N - 1);
      let err = 0; for (let i = 1; i < ys.length; i++) err += Math.abs(ys[i] - ys[i - 1] - ideal);
      err = ys.length > 1 ? err / (ys.length - 1) : ideal;
      const xe = btns.slice(2).reduce((a, b) => a + Math.abs(b[0] - CX), 0) / Math.max(1, btns.length - 2);
      const miss = N - btns.length;
      const score = Math.round(100 * clamp01(1 - err / ideal * 1.6) * clamp01(1 - xe / 22) * (miss ? Math.max(0, 1 - miss * 0.3) : 1));
      resolve({ score, detail: `${btns.length}/${N} 粒 · 扣距误差 ${(err / ideal * 100).toFixed(0)}% · 偏离门襟中线 ${(xe / 30 * 10).toFixed(1)} mm${timeout ? ' · 时间到' : ''}` });
    };
    const drawBtn = (x, y) => {
      g.save(); g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 4; g.shadowOffsetY = 2;
      g.fillStyle = bcol; g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill(); g.restore();
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, 8, 0, 7); g.stroke();
      g.fillStyle = 'rgba(0,0,0,.45)'; for (const [a, b] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) { g.beginPath(); g.arc(x + a, y + b, 1.3, 0, 7); g.fill(); }
    };
    const tick = () => {
      const left = T - (now() - t0);
      g.fillStyle = '#efe6d3'; g.fillRect(0, 0, W, H);
      g.fillStyle = fab; g.fillRect(180, 30, 360, 390);
      g.globalAlpha = 0.07; for (let y = 30; y < 420; y += 3) { g.fillStyle = y % 6 ? '#000' : '#fff'; g.fillRect(180, y, 360, 1); } g.globalAlpha = 1;
      g.fillStyle = shade(fab, -0.08); g.fillRect(CX - 30, 30, 60, 390);
      g.setLineDash([4, 4]); g.strokeStyle = lc; g.globalAlpha = 0.5; g.lineWidth = 1; g.beginPath(); g.moveTo(CX - 30, 30); g.lineTo(CX - 30, 420); g.moveTo(CX + 30, 30); g.lineTo(CX + 30, 420); g.stroke(); g.globalAlpha = 1; g.setLineDash([]);
      g.setLineDash([2, 6]); g.strokeStyle = 'rgba(178,50,46,.35)'; g.beginPath(); g.moveTo(CX, 40); g.lineTo(CX, 410); g.stroke(); g.setLineDash([]);
      btns.forEach(([x, y], i) => { drawBtn(x, y); if (i < 2) { g.fillStyle = RED; g.font = '13px "Atelier Hand",cursive'; g.fillText(i ? '最后一粒' : '第一粒', x + 18, y + 4); } });
      g.fillStyle = INK; g.font = '16px "Atelier Hand",cursive'; g.fillText(`一共 ${N} 粒，中间还要 ${N - btns.length} 粒`, 24, 34);
      g.fillText('扣距要均匀', 24, 56);
      hud(host, `<b>钉扣</b><span>在门襟中线上点出中间每一粒扣子的位置</span><span class="mgt">${Math.max(0, left).toFixed(1)} s</span>`);
      if (left <= 0) { finish(true); return false; }
    };
    const stopLoop = loop(host, tick);
    c.addEventListener('pointerdown', e => {
      if (done) return; const p = toXY(e);
      if (p[0] < CX - 60 || p[0] > CX + 60 || p[1] < YA + 8 || p[1] > YB - 8) { sfx.miss(); return; }
      btns.push(p); sfx.pin();
      if (btns.length >= N) setTimeout(() => finish(false), 400);
    });
    host._dbg = () => ({ N, CX, YA, YB, click: (x, y) => { btns.push([x, y]); if (btns.length >= N) finish(false); } });
  });
}

// =====================================================================
// 9. 质检找茬
// =====================================================================
const DEFECTS = [
  { id: 'skip', zh: '跳线' }, { id: 'pucker', zh: '起皱' }, { id: 'tail', zh: '线头' },
  { id: 'stain', zh: '污渍' }, { id: 'notch', zh: '对位错' }, { id: 'hole', zh: '小破洞' },
];
export function playQC(host) {
  return new Promise(resolve => {
    const { c, g, toXY } = canvasEl(host);
    const { name, P } = mainOutline();
    const F = fit(P, { x: 150, y: 36, w: 420, h: 380 }, 6);
    const pts = F.pts, fab = fabColor(), lc = lineCol(fab);
    const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    const inset = pts.map(([x, y]) => { const dx = cx - x, dy = cy - y, d = Math.hypot(dx, dy) || 1; return [x + dx / d * 9, y + dy / d * 9]; });
    const R = resample(inset, 160).pts;
    // 随机挑 5 个瑕疵（跳线 / 起皱 / 线头 / 对位错 在缝线上；污渍 / 破洞 在布面）
    const kinds = DEFECTS.slice().sort(() => Math.random() - 0.5).slice(0, 5);
    const used = [];
    const defects = kinds.map((d, i) => {
      let p;
      if (['stain', 'hole'].includes(d.id)) { for (let k = 0; k < 40; k++) { const q = [cx + (Math.random() - 0.5) * 220, cy + (Math.random() - 0.5) * 260]; if (pipT(q) && used.every(u => Math.hypot(u[0] - q[0], u[1] - q[1]) > 60)) { p = q; break; } } }
      if (!p) { for (let k = 0; k < 60; k++) { const idx = Math.floor(Math.random() * R.length); const q = R[idx]; if (used.every(u => Math.hypot(u[0] - q[0], u[1] - q[1]) > 60)) { p = [...q, idx]; break; } } }
      if (!p) p = [...R[Math.floor(i * R.length / 5)], Math.floor(i * R.length / 5)];
      used.push(p);
      return { ...d, x: p[0], y: p[1], idx: p[2], found: false, rot: Math.random() * 6 };
    });
    function pipT(q) { return pip(q[0], q[1], pts); }
    const skipSet = new Set(); defects.filter(d => d.id === 'skip').forEach(d => { for (let k = -3; k <= 3; k++) skipSet.add((d.idx + k + R.length) % R.length); });
    let misses = 0, done = false, t0 = now(); const T = dT(18), marks = [];
    const finish = () => {
      if (done) return; done = true; stopLoop();
      const f = defects.filter(d => d.found).length;
      draw(true);
      const score = Math.round(clamp01(f / defects.length - misses * 0.06) * 100);
      resolve({ score, meta: { found: f, total: defects.length, misses }, detail: `找出 ${f}/${defects.length} 处${misses ? ` · 点错 ${misses} 次` : ''}${f < defects.length ? ` · 漏了：${defects.filter(d => !d.found).map(d => d.zh).join('、')}` : ''}` });
    };
    const draw = (reveal) => {
      g.fillStyle = '#efe6d3'; g.fillRect(0, 0, W, H);
      g.save(); g.shadowColor = 'rgba(40,30,15,.25)'; g.shadowBlur = 10; g.shadowOffsetY = 4; pathPoly(g, pts); g.fillStyle = fab; g.fill(); g.restore();
      g.save(); pathPoly(g, pts); g.clip(); g.globalAlpha = 0.07; for (let y = 0; y < H; y += 3) { g.fillStyle = y % 6 ? '#000' : '#fff'; g.fillRect(0, y, W, 1); } g.restore();
      g.strokeStyle = shade(fab, -0.3); g.lineWidth = 1.2; pathPoly(g, pts); g.stroke();
      // 缝线（跳线处断开，并留一个松线圈）
      g.strokeStyle = lc; g.globalAlpha = 0.75; g.lineWidth = 1.3;
      for (let i = 0; i < R.length; i += 2) { if (skipSet.has(i) || skipSet.has(i + 1)) continue; const a = R[i], b = R[(i + 1) % R.length]; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
      g.globalAlpha = 1;
      for (const d of defects) {
        g.save(); g.translate(d.x, d.y);
        if (d.id === 'skip') { g.strokeStyle = lc; g.globalAlpha = 0.6; g.lineWidth = 1; g.beginPath(); g.moveTo(-6, 0); g.bezierCurveTo(-2, 9, 6, 9, 5, 2); g.stroke(); }
        if (d.id === 'pucker') { g.strokeStyle = shade(fab, -0.28); g.lineWidth = 1.2; g.rotate(d.rot); for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(k * 5, -8); g.quadraticCurveTo(k * 5 + 3, 0, k * 5, 8); g.stroke(); } }
        if (d.id === 'tail') { g.strokeStyle = lc; g.lineWidth = 0.9; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(8, -4, 4, 12, 14, 10); g.bezierCurveTo(20, 9, 18, 18, 24, 16); g.stroke(); }
        if (d.id === 'stain') { g.fillStyle = 'rgba(110,80,40,.22)'; g.beginPath(); g.ellipse(0, 0, 9, 6, d.rot, 0, 7); g.fill(); g.beginPath(); g.ellipse(5, 3, 4, 3, 0, 0, 7); g.fill(); }
        if (d.id === 'notch') { g.strokeStyle = RED; g.globalAlpha = 0.7; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-4, -6); g.lineTo(0, 0); g.lineTo(4, -6); g.moveTo(5, 2); g.lineTo(9, 8); g.lineTo(13, 2); g.stroke(); }
        if (d.id === 'hole') { g.fillStyle = 'rgba(30,25,20,.7)'; g.beginPath(); g.ellipse(0, 0, 2.6, 1.8, d.rot, 0, 7); g.fill(); g.strokeStyle = shade(fab, -0.25); g.lineWidth = 0.8; for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28; g.beginPath(); g.moveTo(Math.cos(a) * 3, Math.sin(a) * 2.2); g.lineTo(Math.cos(a) * 5, Math.sin(a) * 4); g.stroke(); } }
        g.restore();
        if (d.found || reveal) { g.strokeStyle = d.found ? RED : 'rgba(38,50,74,.7)'; g.lineWidth = 2; g.setLineDash(d.found ? [] : [4, 3]); g.beginPath(); g.ellipse(d.x + 4, d.y + 2, 22, 18, -0.2, 0, 7); g.stroke(); g.setLineDash([]); g.fillStyle = d.found ? RED : INK; g.font = '14px "Atelier Hand",cursive'; g.fillText(d.zh, d.x + 26, d.y - 12); }
      }
      for (const m of marks) { g.strokeStyle = 'rgba(38,50,74,.55)'; g.lineWidth = 2; g.beginPath(); g.moveTo(m[0] - 5, m[1] - 5); g.lineTo(m[0] + 5, m[1] + 5); g.moveTo(m[0] + 5, m[1] - 5); g.lineTo(m[0] - 5, m[1] + 5); g.stroke(); }
      g.fillStyle = INK; g.font = '15px "Atelier Hand",cursive';
      g.fillText('要找的：', 24, 40); DEFECTS.forEach((d, i) => g.fillText(d.zh, 24, 64 + i * 22));
      g.fillText(`${name} · 质检`, W - 140, 40);
    };
    const tick = () => {
      const left = T - (now() - t0);
      draw(false);
      hud(host, `<b>质检找茬</b><span>成衣上藏着 ${defects.length} 处瑕疵，点出来</span><span>${defects.filter(d => d.found).length}/${defects.length}</span><span class="mgt">${Math.max(0, left).toFixed(1)} s</span>`);
      if (left <= 0) { finish(); return false; }
    };
    const stopLoop = loop(host, tick);
    c.addEventListener('pointerdown', e => {
      if (done) return; const p = toXY(e);
      const d = defects.find(d => !d.found && Math.hypot(d.x + 4 - p[0], d.y + 2 - p[1]) < 24);
      if (d) { d.found = true; sfx.pin(); if (defects.every(d => d.found)) setTimeout(finish, 450); }
      else { misses++; marks.push(p); sfx.miss(); }
    });
    host._dbg = () => ({ defects, click: (x, y) => c.dispatchEvent(new PointerEvent('pointerdown', { clientX: c.getBoundingClientRect().left + x / W * c.getBoundingClientRect().width, clientY: c.getBoundingClientRect().top + y / H * c.getBoundingClientRect().height })) });
  });
}
