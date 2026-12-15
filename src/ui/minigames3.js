// 第三批做工小游戏：剪牙口 · 绱袖吃势 · 手缝暗缲 · 锁扣眼 · 归拔 · 打褶 · 量体
import { state } from '../core/store.js';
import * as sfx from './sfx.js';
import { W, H, INK, RED, CHALK, fabColor, canvasEl, hud, clamp01, dT, dTol, difficulty } from './minigames.js';

const now = () => performance.now() / 1000;
function loop(host, fn) {
  let raf = 0, stop = false;
  const step = () => { if (stop) return; if (!host.isConnected) { stop = true; return; } if (fn() === false) { stop = true; return; } raf = requestAnimationFrame(step); };
  raf = requestAnimationFrame(step);
  return () => { stop = true; cancelAnimationFrame(raf); };
}
function button(host, label, cls = '') { const b = document.createElement('button'); b.className = 'mgbtn ' + cls; b.textContent = label; host.appendChild(b); return b; }
function shade(hex, k) { const n = parseInt((hex || '#cccccc').replace('#', '').padEnd(6, '0').slice(0, 6), 16); const f = c => Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }
const lum = hex => { const n = parseInt((hex || '#cccccc').replace('#', '').slice(0, 6), 16); return (0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255; };
const lineCol = hex => lum(hex) > 0.55 ? INK : CHALK;
function weave(g, x, y, w, h, col) { g.fillStyle = col; g.fillRect(x, y, w, h); g.globalAlpha = 0.07; for (let yy = y; yy < y + h; yy += 3) { g.fillStyle = (yy - y) % 6 ? '#000' : '#fff'; g.fillRect(x, yy, w, 1); } g.globalAlpha = 1; }

// =====================================================================
// 10. 剪牙口：弧线缝份上按间距剪口，不能剪过净缝线
// =====================================================================
export function playClip(host) {
  return new Promise(resolve => {
    const { c, g, toXY } = canvasEl(host);
    const fab = fabColor(), lc = lineCol(fab), T = dT(16), SA = 30;
    // 一条袖窿 / 领口那样的凹弧：净缝线 + 外侧缝份边
    const N = 120, cx = 360, cy = 470, R = 300, a0 = -2.35, a1 = -0.79;
    const stitch = [], edge = [];
    for (let i = 0; i <= N; i++) { const a = a0 + (a1 - a0) * i / N; stitch.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R]); edge.push([cx + Math.cos(a) * (R - SA), cy + Math.sin(a) * (R - SA)]); }
    const clips = []; let drag = null, done = false, t0 = now(), over = 0;
    const GAP = 34; // 理想间距 ≈ 1.2 cm
    const param = (x, y) => { const a = Math.atan2(y - cy, x - cx), r = Math.hypot(x - cx, y - cy); return { t: (a - a0) / (a1 - a0), r }; };
    const finish = () => {
      if (done) return; done = true; stop();
      const ok = clips.filter(k => !k.over && k.depth > 0.55);
      const L = R * (a1 - a0), need = Math.floor(L / GAP);
      const ts = ok.map(k => k.t).sort((a, b) => a - b);
      let gapErr = 0; for (let i = 1; i < ts.length; i++) gapErr += Math.abs((ts[i] - ts[i - 1]) * L - GAP);
      gapErr = ts.length > 1 ? gapErr / (ts.length - 1) : GAP;
      const cover = Math.min(1, ok.length / need);
      const score = Math.round(100 * cover * clamp01(1 - gapErr / dTol(GAP)) * Math.max(0, 1 - over * 0.12));
      resolve({ score, meta: { over }, detail: `剪了 ${ok.length} 个有效牙口（大约要 ${need} 个）· 间距误差 ${(gapErr / GAP * 12).toFixed(1)} mm${over ? ` · 剪过线 ${over} 次` : ''}` });
    };
    const draw = () => {
      g.fillStyle = '#efe6d3'; g.fillRect(0, 0, W, H);
      // 布：缝份在弧线外侧（上方），衣身在下方
      g.save(); g.beginPath(); edge.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); for (let i = N; i >= 0; i--) { const a = a0 + (a1 - a0) * i / N; g.lineTo(cx + Math.cos(a) * (R + 90), cy + Math.sin(a) * (R + 90)); } g.closePath(); g.clip();
      weave(g, 0, 0, W, H, fab); g.restore();
      g.strokeStyle = shade(fab, -0.3); g.lineWidth = 1.2; g.beginPath(); edge.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
      g.setLineDash([6, 4]); g.strokeStyle = RED; g.lineWidth = 1.6; g.beginPath(); stitch.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); g.setLineDash([]);
      for (const k of clips) { g.strokeStyle = k.over ? RED : lc; g.lineWidth = 2; g.beginPath(); g.moveTo(...k.a); g.lineTo(...k.b); g.stroke(); }
      if (drag) { g.strokeStyle = 'rgba(38,50,74,.5)'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(...drag.a); g.lineTo(...drag.b); g.stroke(); g.setLineDash([]); }
      g.fillStyle = INK; g.font = '15px "Atelier Hand",cursive'; g.fillText('凹弧缝份（打了牙口才翻得平）', 30, 40); g.fillText('红虚线 = 净缝线，别剪过它', 30, 62);
    };
    const tick = () => { const left = T - (now() - t0); draw(); hud(host, `<b>剪牙口</b><span>从缝份边往里拖一刀，每隔约 1.2 cm 一个</span><span>${clips.filter(k => !k.over).length} 个</span><span class="mgt">${Math.max(0, left).toFixed(1)} s</span>`); if (left <= 0) { finish(); return false; } };
    const stop = loop(host, tick);
    const doneBtn = button(host, '剪好了', 'pri'); doneBtn.onclick = finish;
    c.addEventListener('pointerdown', e => { const p = toXY(e); const q = param(...p); if (q.t < 0 || q.t > 1 || q.r > R + 4 || q.r < R - SA - 12) return; drag = { a: p, b: p }; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', e => { if (drag) drag.b = toXY(e); });
    c.addEventListener('pointerup', () => {
      if (!drag) return; const qa = param(...drag.a), qb = param(...drag.b); const d = drag; drag = null;
      const inner = Math.max(qa.r, qb.r);
      const k = { a: d.a, b: d.b, t: (qa.t + qb.t) / 2, depth: (inner - (R - SA)) / SA, over: inner > R + 1 };
      if (Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]) < 6) return;
      clips.push(k); if (k.over) { over++; sfx.miss(); } else sfx.snip(1);
    });
    host._dbg = () => ({ cut: (t, depth) => { const a = a0 + (a1 - a0) * t, r0 = R - SA - 4, r1 = R - SA + SA * depth; clips.push({ a: [cx + Math.cos(a) * r0, cy + Math.sin(a) * r0], b: [cx + Math.cos(a) * r1, cy + Math.sin(a) * r1], t, depth: (r1 - (R - SA)) / SA, over: r1 > R + 1 }); }, gapT: GAP / (R * (a1 - a0)), finish });
  });
}

// =====================================================================
// 11. 绱袖吃势：把袖山的吃量均匀分到肩点两侧
// =====================================================================
export function playEase(host) {
  return new Promise(resolve => {
    const { c, g, toXY } = canvasEl(host);
    const fab = fabColor(), T = dT(18);
    // 袖窿（下）与袖山（上）展开成两条线；袖山比袖窿长 ease
    const AH = 520, EASE = 34, X0 = 100, YA = 300, YC = 170, K = 5;
    const ah = [0, 0.18, 0.38, 0.5, 0.64, 0.84, 1].map(t => X0 + AH * t);   // 袖窿对位点（固定）
    // 袖山上的对位点（可拖动），一开始堆得不均匀
    const cap = [0, 0.08, 0.22, 0.5, 0.86, 0.95, 1].map(t => X0 + (AH + EASE) * t - EASE / 2);
    const want = [0.12, 0.17, 0.21, 0.21, 0.17, 0.12]; // 理想分配：肩点附近多一点
    let drag = -1, done = false, t0 = now();
    const segEase = () => cap.slice(1).map((x, i) => (x - cap[i]) - (ah[i + 1] - ah[i]));
    const finish = () => {
      if (done) return; done = true; stop();
      const e = segEase(), tot = EASE;
      let err = 0; e.forEach((v, i) => err += Math.abs(v - want[i] * tot)); err /= e.length;
      const neg = e.filter(v => v < -0.5).length;
      const score = Math.round(100 * clamp01(1 - err / dTol(5)) * Math.max(0, 1 - neg * 0.2));
      resolve({ score, detail: `吃势平均偏差 ${(err / tot * 1.8 * 10).toFixed(1)} mm${neg ? ` · ${neg} 段被拉紧` : ' · 没有拉紧的地方'}` });
    };
    const draw = () => {
      g.fillStyle = '#efe6d3'; g.fillRect(0, 0, W, H);
      weave(g, X0 - 30, YC - 90, AH + 60, 90, fab);
      weave(g, X0 - 30, YA, AH + 60, 90, shade(fab, -0.08));
      g.fillStyle = INK; g.font = '15px "Atelier Hand",cursive'; g.fillText('袖山（长一点）', X0 - 20, YC - 70); g.fillText('袖窿', X0 - 20, YA + 80);
      g.fillText('前', X0 - 20, YA - 50); g.fillText('后', X0 + AH + 6, YA - 50); g.fillText('肩点', ah[3] - 14, YA + 26);
      const e = segEase();
      for (let i = 0; i < 6; i++) {
        const xa = cap[i], xb = cap[i + 1], ex = e[i], tgt = want[i] * EASE;
        // 吃量：太多起褶（波浪），拉紧变红
        g.strokeStyle = ex < -0.5 ? RED : ex > tgt * 1.8 + 2 ? '#c98a3d' : INK; g.lineWidth = 2; g.beginPath();
        for (let k = 0; k <= 30; k++) { const x = xa + (xb - xa) * k / 30, amp = ex > tgt * 1.8 + 2 ? 4 : ex > 0 ? Math.min(2, ex / 6) : 0; const y = YC + Math.sin(k * 1.3) * amp; k ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.stroke();
        g.fillStyle = ex < -0.5 ? RED : 'rgba(38,50,74,.6)'; g.font = '11px sans-serif'; g.fillText((ex / EASE * 1.8).toFixed(1), (xa + xb) / 2 - 8, YC + 22);
      }
      g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(ah[0], YA); g.lineTo(ah[6], YA); g.stroke();
      for (let i = 0; i < 7; i++) {
        g.strokeStyle = 'rgba(38,50,74,.3)'; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(cap[i], YC); g.lineTo(ah[i], YA); g.stroke(); g.setLineDash([]);
        g.fillStyle = INK; g.beginPath(); g.moveTo(ah[i] - 5, YA + 8); g.lineTo(ah[i] + 5, YA + 8); g.lineTo(ah[i], YA); g.fill();
        const fixed = i === 0 || i === 6;
        g.fillStyle = fixed ? INK : RED; g.beginPath(); g.arc(cap[i], YC - 12, fixed ? 5 : 8, 0, 7); g.fill();
        if (!fixed) { g.strokeStyle = '#8f96a3'; g.lineWidth = 2; g.beginPath(); g.moveTo(cap[i], YC - 4); g.lineTo(cap[i], YC + 12); g.stroke(); }
      }
      g.fillStyle = 'rgba(38,50,74,.7)'; g.font = '12px sans-serif'; g.fillText('数字 = 这一段的吃量（cm）。肩点附近 0.3–0.4，两头 0.2 左右；红色 = 被拉紧了', X0 - 20, H - 24);
    };
    const tick = () => { const left = T - (now() - t0); draw(); hud(host, `<b>绱袖吃势</b><span>左右拖动袖山上的红色珠针，让吃量分布均匀</span><span class="mgt">${Math.max(0, left).toFixed(1)} s</span>`); if (left <= 0) { finish(); return false; } };
    const stop = loop(host, tick);
    button(host, '分配好了，缝上', 'pri').onclick = finish;
    c.addEventListener('pointerdown', e => { const p = toXY(e); let bi = -1, bd = 22; for (let i = 1; i < 6; i++) { const d = Math.hypot(p[0] - cap[i], p[1] - (YC - 12)); if (d < bd) { bd = d; bi = i; } } if (bi > 0) { drag = bi; c.setPointerCapture(e.pointerId); sfx.tap(); } });
    c.addEventListener('pointermove', e => { if (drag < 0) return; const x = toXY(e)[0]; cap[drag] = Math.max(cap[drag - 1] + 8, Math.min(cap[drag + 1] - 8, x)); });
    c.addEventListener('pointerup', () => { if (drag >= 0) sfx.pin(); drag = -1; });
    host._dbg = () => ({ ideal: () => { let x = cap[0]; for (let i = 0; i < 6; i++) { x += (ah[i + 1] - ah[i]) + want[i] * EASE; if (i < 5) cap[i + 1] = x; } }, finish });
  });
}

// =====================================================================
// 12. 手缝暗缲：挑针要小、针距要匀，正面不露线
// =====================================================================
export function playBlind(host) {
  return new Promise(resolve => {
    const { c, g } = canvasEl(host);
    const fab = fabColor(), lc = lineCol(fab), NEED = 10, FOLD = 230, PICK = [FOLD - 4 - dTol(14), FOLD - 4];
    const T = dT(17), FREQ = [0.75, 0.95, 1.2][difficulty.level], GAPI = 44, SPEED = GAPI * FREQ, AMP = 50;
    const stitches = []; let t0 = now(), done = false;
    const needle = () => { const t = now() - t0; return [70 + t * SPEED, FOLD - 8 + Math.sin(t * FREQ * Math.PI) * AMP * 0.5]; };
    const finish = () => {
      if (done) return; done = true; stop(); document.removeEventListener('keydown', key);
      const good = stitches.filter(s => s.y >= PICK[0] && s.y <= PICK[1]);
      const show = stitches.filter(s => s.y < PICK[0]).length;
      let gap = 0; for (let i = 1; i < stitches.length; i++) gap += Math.abs(stitches[i].x - stitches[i - 1].x - GAPI); gap = stitches.length > 1 ? gap / (stitches.length - 1) : GAPI;
      const score = Math.round(100 * Math.min(1, good.length / NEED) * clamp01(1 - gap / dTol(40)) * Math.max(0, 1 - show * 0.1));
      resolve({ score, detail: `挑好 ${good.length}/${NEED} 针 · 针距误差 ${(gap / 44 * 10).toFixed(1)} mm${show ? ` · 正面露线 ${show} 处` : ' · 正面看不到线'}` });
    };
    const stitch = () => { if (done) return; const [x, y] = needle(); stitches.push({ x, y }); (y >= PICK[0] && y <= PICK[1] ? sfx.pin : sfx.miss)(); if (stitches.length >= NEED + 2) finish(); };
    const key = e => { if (e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); stitch(); } };
    document.addEventListener('keydown', key);
    c.addEventListener('pointerdown', e => { e.preventDefault(); stitch(); });
    button(host, '挑一针', 'pri mgpedal').onpointerdown = e => { e.preventDefault(); stitch(); };
    const tick = () => {
      const left = T - (now() - t0), [nx, ny] = needle();
      g.fillStyle = '#efe6d3'; g.fillRect(0, 0, W, H);
      weave(g, 30, 60, W - 60, FOLD - 60, fab);                    // 衣身（反面）
      weave(g, 30, FOLD, W - 60, 90, shade(fab, -0.1));             // 折上来的下摆
      g.strokeStyle = shade(fab, -0.3); g.beginPath(); g.moveTo(30, FOLD); g.lineTo(W - 30, FOLD); g.stroke();
      g.fillStyle = 'rgba(178,50,46,.12)'; g.fillRect(30, PICK[0], W - 60, PICK[1] - PICK[0]);
      g.strokeStyle = lc; g.lineWidth = 1.5;
      stitches.forEach((s, i) => { const p = stitches[i - 1]; if (p) { g.beginPath(); g.moveTo(p.x, FOLD + 6); g.quadraticCurveTo((p.x + s.x) / 2, FOLD + 16, s.x, FOLD + 6); g.stroke(); } g.beginPath(); g.moveTo(s.x - 2, s.y); g.lineTo(s.x + 2, s.y); g.lineTo(s.x, FOLD + 6); g.stroke(); });
      const ls = stitches[stitches.length - 1]; g.strokeStyle = lc; g.lineWidth = 1; g.beginPath(); g.moveTo(ls ? ls.x : 70, FOLD + 6); g.quadraticCurveTo(nx - 20, ny - 40, nx, ny - 26); g.stroke();
      g.fillStyle = '#7d8593'; g.beginPath(); g.moveTo(nx - 3, ny - 30); g.lineTo(nx + 3, ny - 30); g.lineTo(nx, ny + 6); g.fill(); g.strokeStyle = '#fff'; g.beginPath(); g.ellipse(nx, ny - 26, 1.2, 3, 0, 0, 7); g.stroke();
      // 正面预览
      weave(g, 30, 340, W - 60, 60, fab); g.fillStyle = INK; g.font = '13px "Atelier Hand",cursive'; g.fillText('正面效果', 36, 336);
      for (const s of stitches) if (s.y < PICK[0]) { g.fillStyle = lc; g.fillRect(s.x - 2, 368, 4, 3); }
      g.fillStyle = INK; g.font = '15px "Atelier Hand",cursive'; g.fillText('针尖落在浅红色的窄条里再挑：只挑起一两根纱，正面就看不到线', 36, 46);
      hud(host, `<b>手缝暗缲</b><span>针尖上下摆动、向右走，在合适的时候按空格 / 点画面挑一针</span><span>${stitches.length}/${NEED}</span><span class="mgt">${Math.max(0, left).toFixed(1)} s</span>`);
      if (left <= 0 || nx > W - 40) { finish(); return false; }
    };
    const stop = loop(host, tick);
    host._dbg = () => ({ needle, PICK, stitch, finish });
  });
}

// =====================================================================
// 13. 锁扣眼：沿扣眼一圈锁边，针密均匀
// =====================================================================
export function playButtonhole(host) {
  return new Promise(resolve => {
    const { c, g, toXY } = canvasEl(host);
    const fab = fabColor(), lc = lineCol(fab), T = dT(14);
    const cx = 360, cy = 220, L = 220, Wd = 46, r = Wd / 2;
    const path = []; // 圆角长方形一圈
    for (let i = 0; i <= 40; i++) path.push([cx - L / 2 + L * i / 40, cy - r]);
    for (let i = 0; i <= 20; i++) { const a = -Math.PI / 2 + Math.PI * i / 20; path.push([cx + L / 2 + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    for (let i = 0; i <= 40; i++) path.push([cx + L / 2 - L * i / 40, cy + r]);
    for (let i = 0; i <= 20; i++) { const a = Math.PI / 2 + Math.PI * i / 20; path.push([cx - L / 2 + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    const hit = new Uint8Array(path.length), marks = []; let down = false, last = null, t0 = now(), done = false, devSum = 0, devN = 0, speeds = [];
    const near = p => { let bi = 0, bd = 1e9; path.forEach((q, i) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; bi = i; } }); return [bi, bd]; };
    const finish = () => {
      if (done) return; done = true; stop();
      const cov = hit.reduce((a, b) => a + b, 0) / hit.length, dev = devN ? devSum / devN : 20;
      const m = speeds.length ? speeds.reduce((a, b) => a + b, 0) / speeds.length : 0, sd = speeds.length ? Math.sqrt(speeds.reduce((a, b) => a + (b - m) ** 2, 0) / speeds.length) : 1;
      const even = m ? clamp01(1 - sd / m) : 0;
      const score = Math.round(100 * Math.pow(cov, 1.2) * clamp01(1 - dev / dTol(12)) * (0.6 + 0.4 * even));
      resolve({ score, detail: `锁了 ${Math.round(cov * 100)}% 一圈 · 偏离 ${(dev / 20).toFixed(1)} mm · 针密均匀度 ${Math.round(even * 100)}%` });
    };
    const tick = () => {
      const left = T - (now() - t0);
      g.fillStyle = '#efe6d3'; g.fillRect(0, 0, W, H); weave(g, 80, 60, W - 160, 320, fab);
      g.fillStyle = shade(fab, -0.45); g.fillRect(cx - L / 2 + 6, cy - 2, L - 12, 4); // 剪开的扣眼
      g.setLineDash([4, 4]); g.strokeStyle = 'rgba(178,50,46,.6)'; g.lineWidth = 1.2; g.beginPath(); path.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.stroke(); g.setLineDash([]);
      g.strokeStyle = lc; g.lineWidth = 1.6; for (const m of marks) { g.beginPath(); g.moveTo(m[0], m[1]); g.lineTo(m[2], m[3]); g.stroke(); }
      g.fillStyle = INK; g.font = '15px "Atelier Hand",cursive'; g.fillText('沿红虚线绕一圈：速度均匀，针密才一致', 90, 46);
      hud(host, `<b>锁扣眼</b><span>按住沿扣眼周围画一圈</span><span class="mgbar"><i style="width:${Math.round(hit.reduce((a, b) => a + b, 0) / hit.length * 100)}%"></i></span><span class="mgt">${Math.max(0, left).toFixed(1)} s</span>`);
      if (left <= 0 || hit.every(Boolean)) { finish(); return false; }
    };
    const stop = loop(host, tick);
    const add = (p, tt) => {
      const [i, d] = near(p); devSum += Math.min(d, 30); devN++;
      for (let k = -2; k <= 2; k++) { const j = (i + k + path.length) % path.length; if (Math.hypot(path[j][0] - p[0], path[j][1] - p[1]) < 14) hit[j] = 1; }
      if (last) { const dl = Math.hypot(p[0] - last.p[0], p[1] - last.p[1]), dt = tt - last.t; if (dt > 0.008) speeds.push(dl / dt); }
      // 锁边针脚：垂直于路径的小短线
      const q = path[i], q2 = path[(i + 1) % path.length], tx = q2[0] - q[0], ty = q2[1] - q[1], tl = Math.hypot(tx, ty) || 1, nx = -ty / tl * 7, ny = tx / tl * 7;
      if (!last || Math.hypot(p[0] - last.mark[0], p[1] - last.mark[1]) > 4) { marks.push([p[0] - nx, p[1] - ny, p[0] + nx, p[1] + ny]); if (marks.length % 6 === 0) sfx.sew(1, 0.02); last = { p, t: tt, mark: p }; } else last = { ...last, p, t: tt };
    };
    c.addEventListener('pointerdown', e => { down = true; last = null; c.setPointerCapture(e.pointerId); add(toXY(e), now()); });
    c.addEventListener('pointermove', e => { if (down && !done) add(toXY(e), now()); });
    c.addEventListener('pointerup', () => { down = false; });
    host._dbg = () => ({ path, trace: () => { let tt = now(); for (const p of path) { add([p[0] + 1, p[1]], tt); tt += 0.02; } }, finish });
  });
}

// =====================================================================
// 14. 归拔：用熨斗把边线归拢（收）或拔开（伸）到目标弧线
// =====================================================================
export function playShape(host) {
  return new Promise(resolve => {
    const { c, g, toXY } = canvasEl(host);
    const fab = fabColor(), T = dT(18), N = 60, X0 = 90, X1 = 630, BASE = 250;
    const edge = new Float32Array(N + 1); // 边线相对 BASE 的偏移（正 = 往外凸）
    const target = Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return 26 * Math.exp(-((t - 0.38) ** 2) / 0.012) - 18 * Math.exp(-((t - 0.75) ** 2) / 0.01); });
    let mode = 1, iron = null, down = false, t0 = now(), done = false, last = t0;
    const err = () => { let e = 0; for (let i = 0; i <= N; i++) e += Math.abs(edge[i] - target[i]); return e / (N + 1); };
    const e0 = err();
    const finish = () => { if (done) return; done = true; stop(); const e = err(); const score = Math.round(100 * clamp01(1 - e / dTol(e0 * 0.85))); resolve({ score, detail: `离目标弧线平均 ${(e / 10).toFixed(1)} mm（开始时 ${(e0 / 10).toFixed(1)} mm）` }); };
    const bG = button(host, '拔（拉伸，边线外凸）', 'on'), bS = button(host, '归（归拢，边线内收）');
    const setMode = m => { mode = m; bG.classList.toggle('on', m > 0); bS.classList.toggle('on', m < 0); };
    bG.onclick = () => setMode(1); bS.onclick = () => setMode(-1);
    const tick = () => {
      const t = now(), dt = Math.min(0.05, t - last); last = t; const left = T - (t - t0);
      if (iron && down) for (let i = 0; i <= N; i++) { const x = X0 + (X1 - X0) * i / N, d = Math.abs(x - iron[0]); if (d < 50 && Math.abs(iron[1] - (BASE - edge[i])) < 70) edge[i] += mode * dt * 32 * (1 - d / 50); }
      g.fillStyle = '#efe6d3'; g.fillRect(0, 0, W, H);
      g.save(); g.beginPath(); g.moveTo(X0, 420); for (let i = 0; i <= N; i++) g.lineTo(X0 + (X1 - X0) * i / N, BASE - edge[i]); g.lineTo(X1, 420); g.closePath(); g.clip(); weave(g, 0, 0, W, H, fab); g.restore();
      g.strokeStyle = shade(fab, -0.35); g.lineWidth = 1.5; g.beginPath(); for (let i = 0; i <= N; i++) { const x = X0 + (X1 - X0) * i / N; i ? g.lineTo(x, BASE - edge[i]) : g.moveTo(x, BASE - edge[i]); } g.stroke();
      g.setLineDash([6, 5]); g.strokeStyle = RED; g.lineWidth = 1.6; g.beginPath(); for (let i = 0; i <= N; i++) { const x = X0 + (X1 - X0) * i / N; i ? g.lineTo(x, BASE - target[i]) : g.moveTo(x, BASE - target[i]); } g.stroke(); g.setLineDash([]);
      g.fillStyle = INK; g.font = '15px "Atelier Hand",cursive'; g.fillText('红虚线 = 目标弧线（像裤子内缝的膝部要拔开，外侧要归拢）', 40, 40);
      if (iron) { g.fillStyle = 'rgba(201,206,214,.9)'; g.strokeStyle = '#5d6577'; g.beginPath(); g.ellipse(iron[0], iron[1], 50, 22, 0, 0, 7); g.fill(); g.stroke(); g.fillStyle = mode > 0 ? RED : '#2f5d8a'; g.font = 'bold 14px sans-serif'; g.fillText(mode > 0 ? '拔' : '归', iron[0] - 7, iron[1] + 5); }
      hud(host, `<b>归拔</b><span>选「拔」或「归」，按住熨斗在边线附近来回走</span><span class="mgt">${Math.max(0, left).toFixed(1)} s</span>`);
      if (left <= 0) { finish(); return false; }
    };
    const stop = loop(host, tick);
    button(host, '烫好了', 'pri').onclick = finish;
    c.addEventListener('pointerdown', e => { down = true; iron = toXY(e); c.setPointerCapture(e.pointerId); sfx.steam(); });
    c.addEventListener('pointermove', e => { iron = toXY(e); });
    c.addEventListener('pointerup', () => { down = false; });
    host._dbg = () => ({ perfect: () => target.forEach((v, i) => edge[i] = v), finish });
  });
}

// =====================================================================
// 15. 打褶：把每个褶的折线拖到放置线上，褶宽一致
// =====================================================================
export function playPleat(host) {
  return new Promise(resolve => {
    const { c, g, toXY } = canvasEl(host);
    const fab = fabColor(), lc = lineCol(fab), T = dT(18), N = 5, D = 26, S0 = 70, STEP = 112, Y0 = 90, Y1 = 380;
    const box = state.garmentId === 'pleated' ? false : Math.random() < 0.35; // 偶尔出工字褶
    const folds = Array.from({ length: N }, (_, i) => ({ x0: S0 + i * STEP + D * 2, target: S0 + i * STEP + (box ? D : 0), x: S0 + i * STEP + D * 2, done: false }));
    let drag = -1, t0 = now(), done = false;
    const finish = () => {
      if (done) return; done = true; stop();
      const errs = folds.map(f => Math.abs(f.x - f.target)), mean = errs.reduce((a, b) => a + b, 0) / N;
      const placed = folds.filter(f => Math.abs(f.x - f.target) < dTol(6)).length;
      const score = Math.round(100 * (placed / N) * clamp01(1 - mean / dTol(14)));
      resolve({ score, detail: `${placed}/${N} 个褶对准 · 平均偏 ${(mean / 26 * 10).toFixed(1)} mm${box ? ' · 工字褶' : ' · 顺褶'}` });
    };
    const tick = () => {
      const left = T - (now() - t0);
      g.fillStyle = '#efe6d3'; g.fillRect(0, 0, W, H); weave(g, 40, Y0, W - 80, Y1 - Y0, fab);
      for (const f of folds) {
        // 放置线（虚线）和折线（实线）
        g.setLineDash([5, 5]); g.strokeStyle = 'rgba(38,50,74,.55)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(f.target, Y0); g.lineTo(f.target, Y1); g.stroke(); g.setLineDash([]);
        const w = f.x0 - f.x; // 折进去的量
        if (w > 1) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(f.x, Y0, Math.min(w, 60), Y1 - Y0); }
        g.strokeStyle = Math.abs(f.x - f.target) < dTol(6) ? '#3c7a4a' : RED; g.lineWidth = 2.2; g.beginPath(); g.moveTo(f.x, Y0); g.lineTo(f.x, Y1); g.stroke();
        g.fillStyle = g.strokeStyle; g.beginPath(); g.arc(f.x, Y0 - 12, 9, 0, 7); g.fill();
        g.fillStyle = INK; g.beginPath(); g.moveTo(f.x - 10, Y0 + 30); g.lineTo(f.x - 20, Y0 + 24); g.lineTo(f.x - 20, Y0 + 36); g.fill();
      }
      g.fillStyle = INK; g.font = '15px "Atelier Hand",cursive'; g.fillText('拖动每个褶顶上的圆点，把实线（折线）叠到虚线（放置线）上', 40, 40);
      hud(host, `<b>打褶</b><span>${box ? '工字褶' : '顺褶'} · 褶宽要一致</span><span class="mgt">${Math.max(0, left).toFixed(1)} s</span>`);
      if (left <= 0) { finish(); return false; }
    };
    const stop = loop(host, tick);
    button(host, '褶都烫好了', 'pri').onclick = finish;
    c.addEventListener('pointerdown', e => { const p = toXY(e); let bi = -1, bd = 26; folds.forEach((f, i) => { const d = Math.hypot(p[0] - f.x, p[1] - (Y0 - 12)); if (d < bd || (Math.abs(p[0] - f.x) < 12 && p[1] > Y0 && p[1] < Y1)) { bd = Math.min(bd, d); bi = i; } }); if (bi >= 0) { drag = bi; c.setPointerCapture(e.pointerId); } });
    c.addEventListener('pointermove', e => { if (drag < 0) return; const f = folds[drag]; f.x = Math.max(f.target - 60, Math.min(f.x0 + 10, toXY(e)[0])); });
    c.addEventListener('pointerup', () => { if (drag >= 0) { const f = folds[drag]; if (Math.abs(f.x - f.target) < dTol(6)) sfx.pin(); else sfx.tap(); } drag = -1; });
    host._dbg = () => ({ folds, finish });
  });
}

// =====================================================================
// 16. 量体：软尺放在胸围（最丰满）、腰围（最细）、臀围（最丰满），保持水平
// =====================================================================
export function playMeasure(host) {
  return new Promise(resolve => {
    const { c, g, toXY } = canvasEl(host);
    const T = dT(20), CX = 360;
    // 人体半宽（剪影）：控制点之间用余弦插值，极值正好在控制点上
    const CP = [[64, 16], [74, 58], [96, 66], [142, 70], [176, 62], [222, 50], [262, 62], [302, 76], [346, 70], [400, 56]];
    const prof = y => { if (y <= CP[0][0]) return CP[0][1]; for (let i = 0; i + 1 < CP.length; i++) { const [y0, w0] = CP[i], [y1, w1] = CP[i + 1]; if (y <= y1) { const t = (1 - Math.cos(Math.PI * (y - y0) / (y1 - y0))) / 2; return w0 + (w1 - w0) * t; } } return CP[CP.length - 1][1]; };
    let ymin = 0, best = { bust: 0, waist: 0, hip: 0 };
    const scan = (a, b, f) => { let by = a, bv = f > 0 ? -1e9 : 1e9; for (let y = a; y <= b; y++) { const v = prof(y); if (f > 0 ? v > bv : v < bv) { bv = v; by = y; } } return by; };
    best.bust = scan(110, 190, 1); best.waist = scan(190, 260, -1); best.hip = scan(260, 350, 1);
    const tasks = [['bust', '胸围', '胸部最丰满处'], ['waist', '腰围', '腰部最细处'], ['hip', '臀围', '臀部最丰满处']];
    let k = 0, tape = { y: 100, tilt: 0 }, drag = null, t0 = now(), done = false; const res = [];
    const finish = () => {
      if (done) return; done = true; stop();
      while (res.length < 3) res.push({ dy: 40, tilt: 0.2 });
      const sc = res.map(r => clamp01(1 - r.dy / dTol(22)) * clamp01(1 - Math.abs(r.tilt) / 0.12));
      const score = Math.round(100 * sc.reduce((a, b) => a + b, 0) / 3);
      resolve({ score, detail: res.map((r, i) => `${tasks[i][1]} 偏 ${(r.dy / 6).toFixed(1)} cm${Math.abs(r.tilt) > 0.04 ? '、没放平' : ''}`).join(' · ') });
    };
    const record = () => { const t = tasks[k]; res.push({ dy: Math.abs(tape.y - best[t[0]]), tilt: tape.tilt }); sfx.pin(); k++; tape = { y: 100 + k * 30, tilt: (Math.random() - 0.5) * 0.15 }; if (k >= 3) finish(); };
    button(host, '记下这个尺寸', 'pri').onclick = record;
    const tick = () => {
      const left = T - (now() - t0);
      g.fillStyle = '#efe6d3'; g.fillRect(0, 0, W, H);
      // 顾客剪影
      g.fillStyle = '#e8d6c0'; g.strokeStyle = '#b89b6e'; g.lineWidth = 2; g.beginPath();
      for (let y = 60; y <= 400; y += 4) g.lineTo(CX + prof(y), y); for (let y = 400; y >= 60; y -= 4) g.lineTo(CX - prof(y), y); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.arc(CX, 36, 24, 0, 7); g.fill(); g.stroke();
      // 软尺
      if (k < 3) {
        const w = prof(tape.y) + 16;
        g.save(); g.translate(CX, tape.y); g.rotate(tape.tilt);
        g.fillStyle = '#f4d35e'; g.fillRect(-w, -7, w * 2, 14); g.fillStyle = INK; for (let x = -w; x < w; x += 8) g.fillRect(x, -7, 1, x % 40 === 0 ? 8 : 4);
        g.fillStyle = RED; g.fillRect(w - 6, -9, 6, 18); g.fillRect(-w, -9, 6, 18);
        g.restore();
        g.fillStyle = INK; g.font = '13px sans-serif'; g.fillText(`读数 ${(prof(tape.y) * 2 * 0.95 / 1.7 + 30).toFixed(1)} cm`, CX + prof(tape.y) + 30, tape.y + 4);
      }
      g.fillStyle = INK; g.font = '16px "Atelier Hand",cursive';
      tasks.forEach((t, i) => g.fillText(`${i < k ? '✓' : i === k ? '→' : '·'} ${t[1]}：${t[2]}`, 24, 120 + i * 26));
      g.font = '13px "Atelier Hand",cursive'; g.fillText('拖中间上下移动，拖两头转平', 24, 210);
      hud(host, `<b>量体</b><span>${k < 3 ? `把软尺放到${tasks[k][2]}，并且放平` : '量完了'}</span><span class="mgt">${Math.max(0, left).toFixed(1)} s</span>`);
      if (left <= 0) { finish(); return false; }
    };
    const stop = loop(host, tick);
    c.addEventListener('pointerdown', e => { const p = toXY(e); const w = prof(tape.y) + 16; drag = Math.abs(p[0] - CX) > w * 0.6 ? { tilt: true, side: Math.sign(p[0] - CX) } : { y: true, dy: p[1] - tape.y }; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', e => {
      if (!drag) return; const p = toXY(e);
      if (drag.y) tape.y = Math.max(70, Math.min(390, p[1] - drag.dy));
      else tape.tilt = Math.max(-0.4, Math.min(0.4, drag.side > 0 ? Math.atan2(p[1] - tape.y, p[0] - CX) : Math.atan2(tape.y - p[1], CX - p[0])));
    });
    c.addEventListener('pointerup', () => { drag = null; });
    host._dbg = () => ({ best, set: (y, tilt) => { tape.y = y; tape.tilt = tilt; }, record });
  });
}
