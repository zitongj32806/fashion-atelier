// 立裁练习（约 20 秒）：把白坯布别到人台上
// ① 对布纹：坯布上的经向线对准人台前中标记带，纬向线对准胸围线（拖动移动，拖底部红钮旋转）
// ② 抚平：顺着前中往两侧抹，把胸部的余量抚平
// ③ 别针：在肩线和侧缝的红色 × 处别上珠针
import * as sfx from './sfx.js';
import { W, H, INK, RED, CHALK, canvasEl, hud, clamp01, dT } from './minigames.js';

const now = () => performance.now() / 1000;

export function playDrape(host) {
  return new Promise(resolve => {
    const { c, g, toXY } = canvasEl(host);
    const CX = 360, BUST = 168, WAIST = 262, NECK = 70;
    // 坯布：中心、角度、尺寸（px）
    const mw = 250, mh = 330;
    let mx = CX + (Math.random() < 0.5 ? -1 : 1) * (40 + Math.random() * 30), my = 215 + (Math.random() - 0.5) * 60, ang = (Math.random() < 0.5 ? -1 : 1) * (0.08 + Math.random() * 0.08);
    // 坯布上的经纬线（相对坯布中心）
    const GX = 0, GY = BUST - 215;
    // 余量（皱褶）网格：坯布局部坐标 12×14 格
    const NX = 12, NY = 14, wr = new Float32Array(NX * NY);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const u = (i + 0.5) / NX - 0.5, v = (j + 0.5) / NY; const side = Math.abs(u) * 2; wr[j * NX + i] = clamp01((0.25 + side * 0.9) * (v < 0.75 ? 1 : 0.4) * (0.75 + Math.random() * 0.4)); }
    const pins = [[CX - 78, 96], [CX + 78, 96], [CX - 112, 205], [CX + 112, 205]].map(([x, y]) => ({ x, y, done: false }));
    let stage = 0, drag = null, done = false, t0 = now(), misses = 0, lastSmooth = 0;
    let gErr = 0, aErr = 0;
    const T = dT(24);
    const toLocal = (x, y) => { const dx = x - mx, dy = y - my, cs = Math.cos(-ang), sn = Math.sin(-ang); return [dx * cs - dy * sn, dx * sn + dy * cs]; };
    const toWorld = (u, v) => { const cs = Math.cos(ang), sn = Math.sin(ang); return [mx + u * cs - v * sn, my + u * sn + v * cs]; };
    const wrMean = () => wr.reduce((a, b) => a + b, 0) / wr.length;
    const grainErr = () => {
      // 经向线（u=GX）应与 x=CX 重合；纬向线（v=GY）应过 y=BUST
      const [ax, ay] = toWorld(GX, GY);
      return { pos: Math.hypot(ax - CX, ay - BUST), ang: Math.abs(ang) };
    };
    const btn = document.createElement('button'); btn.className = 'mgbtn pri'; btn.textContent = '布纹对好了，别前中'; host.appendChild(btn);
    const nextStage = () => {
      if (stage === 0) { const e = grainErr(); gErr = e.pos; aErr = e.ang; stage = 1; sfx.pin(); btn.textContent = '抚平好了'; }
      else if (stage === 1) { stage = 2; btn.textContent = '完成'; sfx.paper(); }
      else finish();
    };
    btn.onclick = nextStage;
    const finish = (timeout) => {
      if (done) return; done = true; stopLoop();
      if (stage === 0) { const e = grainErr(); gErr = e.pos; aErr = e.ang; }
      const grain = clamp01(1 - gErr / 40) * clamp01(1 - aErr / 0.12);
      const smooth = clamp01(1 - (wrMean() - 0.06) / 0.5);
      const pinOK = pins.filter(p => p.done).length / pins.length;
      const score = Math.round(100 * (0.4 * grain + 0.35 * smooth + 0.25 * pinOK) * (misses > 3 ? 0.9 : 1));
      draw();
      resolve({ score, detail: `布纹偏 ${(gErr / 10).toFixed(1)} cm、歪 ${(aErr * 57.3).toFixed(1)}° · 余量剩 ${Math.round(wrMean() * 100)}% · 珠针 ${pins.filter(p => p.done).length}/${pins.length}${timeout ? ' · 时间到' : ''}` });
    };
    const drawForm = () => {
      g.fillStyle = '#efe4cf'; g.strokeStyle = '#b89b6e'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(CX - 30, NECK - 30); g.lineTo(CX + 30, NECK - 30); g.lineTo(CX + 32, NECK - 8); g.bezierCurveTo(CX + 110, NECK + 2, CX + 120, NECK + 32, CX + 110, 140); g.bezierCurveTo(CX + 96, 200, CX + 82, 230, CX + 96, 300); g.bezierCurveTo(CX + 104, 350, CX + 90, 390, CX + 78, 410); g.lineTo(CX - 78, 410); g.bezierCurveTo(CX - 90, 390, CX - 104, 350, CX - 96, 300); g.bezierCurveTo(CX - 82, 230, CX - 96, 200, CX - 110, 140); g.bezierCurveTo(CX - 120, NECK + 32, CX - 110, NECK + 2, CX - 32, NECK - 8); g.closePath(); g.fill(); g.stroke();
      // 黑色标记带：前中、胸围、腰围、公主线
      g.strokeStyle = '#2a2224'; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(CX, NECK - 8); g.lineTo(CX, 410); g.stroke();
      g.beginPath(); g.moveTo(CX - 112, BUST); g.quadraticCurveTo(CX, BUST + 10, CX + 112, BUST); g.stroke();
      g.beginPath(); g.moveTo(CX - 88, WAIST); g.quadraticCurveTo(CX, WAIST + 8, CX + 88, WAIST); g.stroke();
      g.lineWidth = 1.4; for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(CX + sd * 62, 86); g.quadraticCurveTo(CX + sd * 52, BUST, CX + sd * 44, WAIST); g.lineTo(CX + sd * 58, 400); g.stroke(); }
      g.fillStyle = '#6d5a46'; g.fillRect(CX - 8, 410, 16, 26);
    };
    const draw = () => {
      g.fillStyle = '#d9cbb0'; g.fillRect(0, 0, W, H);
      drawForm();
      // 坯布
      g.save(); g.translate(mx, my); g.rotate(ang);
      g.globalAlpha = 0.82; g.fillStyle = '#f4ecd9'; g.fillRect(-mw / 2, -mh / 2, mw, mh); g.globalAlpha = 1;
      g.globalAlpha = 0.06; for (let y = -mh / 2; y < mh / 2; y += 3) { g.fillStyle = '#000'; g.fillRect(-mw / 2, y, mw, 1); } g.globalAlpha = 1;
      // 余量（皱褶）
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
        const k = wr[j * NX + i]; if (k < 0.08) continue;
        const u = -mw / 2 + (i + 0.5) * mw / NX, v = -mh / 2 + (j + 0.5) * mh / NY;
        g.strokeStyle = `rgba(120,100,70,${k * 0.55})`; g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(u - 7, v - 8); g.quadraticCurveTo(u + 4 * k, v, u - 7, v + 8); g.stroke();
        g.beginPath(); g.moveTo(u + 3, v - 7); g.quadraticCurveTo(u + 10 * k + 3, v, u + 3, v + 7); g.stroke();
      }
      // 坯布上的经纬向线（红铅笔）
      g.strokeStyle = RED; g.lineWidth = 1.6; g.setLineDash([10, 4, 2, 4]);
      g.beginPath(); g.moveTo(GX, -mh / 2 + 6); g.lineTo(GX, mh / 2 - 6); g.stroke();
      g.beginPath(); g.moveTo(-mw / 2 + 6, GY); g.lineTo(mw / 2 - 6, GY); g.stroke(); g.setLineDash([]);
      g.strokeStyle = 'rgba(184,155,110,.9)'; g.lineWidth = 1; g.strokeRect(-mw / 2, -mh / 2, mw, mh);
      if (stage === 0) { g.fillStyle = RED; g.beginPath(); g.arc(0, mh / 2 - 4, 9, 0, 7); g.fill(); g.fillStyle = CHALK; g.font = '11px sans-serif'; g.textAlign = 'center'; g.fillText('转', 0, mh / 2); g.textAlign = 'left'; }
      g.restore();
      // 前中两根珠针（第一步完成后）
      if (stage > 0) for (const y of [NECK + 8, WAIST]) { g.strokeStyle = '#8f96a3'; g.lineWidth = 2; g.beginPath(); g.moveTo(CX - 8, y + 8); g.lineTo(CX + 4, y - 4); g.stroke(); g.fillStyle = RED; g.beginPath(); g.arc(CX + 5, y - 5, 4.5, 0, 7); g.fill(); }
      if (stage === 2) for (const p of pins) {
        if (p.done) { g.strokeStyle = '#8f96a3'; g.lineWidth = 2; g.beginPath(); g.moveTo(p.x - 9, p.y + 9); g.lineTo(p.x + 4, p.y - 4); g.stroke(); g.fillStyle = RED; g.beginPath(); g.arc(p.x + 5, p.y - 5, 5, 0, 7); g.fill(); }
        else { g.strokeStyle = RED; g.lineWidth = 2; g.beginPath(); g.moveTo(p.x - 7, p.y - 7); g.lineTo(p.x + 7, p.y + 7); g.moveTo(p.x + 7, p.y - 7); g.lineTo(p.x - 7, p.y + 7); g.stroke(); }
      }
      g.fillStyle = INK; g.font = '16px "Atelier Hand",cursive';
      const tip = ['① 拖动坯布，让红色经向线压住前中标记带、纬向线压住胸围线；拖底部红钮可以转正', '② 从前中往两侧抹，把皱褶抚平', '③ 在肩线和侧缝的红色 × 处点一下，别上珠针'][stage];
      g.fillText(tip, 20, 26);
      // 小仪表
      if (stage === 0) { const e = grainErr(); g.font = '13px sans-serif'; g.fillStyle = e.pos < 8 && e.ang < 0.02 ? '#3c7a4a' : RED; g.fillText(`布纹偏 ${(e.pos / 10).toFixed(1)} cm · 歪 ${(e.ang * 57.3).toFixed(1)}°`, 20, 48); }
      if (stage >= 1) { g.font = '13px sans-serif'; g.fillStyle = INK; g.fillText(`余量 ${Math.round(wrMean() * 100)}%`, 20, 48); }
    };
    const tick = () => {
      const left = T - (now() - t0);
      draw();
      hud(host, `<b>立裁练习</b><span>${['对布纹', '抚平', '别针'][stage]}</span><span class="mgt">${Math.max(0, left).toFixed(1)} s</span>`);
      if (left <= 0) { finish(true); return false; }
    };
    let raf = 0, stopped = false;
    const step = () => { if (stopped || !host.isConnected) return; if (tick() === false) return; raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    const stopLoop = () => { stopped = true; cancelAnimationFrame(raf); };
    c.addEventListener('pointerdown', e => {
      if (done) return; const p = toXY(e);
      if (stage === 0) {
        const [u, v] = toLocal(p[0], p[1]);
        if (Math.hypot(u, v - (mh / 2 - 4)) < 18) drag = { rot: true, a0: ang, x: p[0] };
        else if (Math.abs(u) < mw / 2 && Math.abs(v) < mh / 2) drag = { move: true, p, mx, my };
        if (drag) c.setPointerCapture(e.pointerId);
      } else if (stage === 1) { drag = { smooth: true, last: p }; c.setPointerCapture(e.pointerId); }
      else { const q = pins.find(q => !q.done && Math.hypot(q.x - p[0], q.y - p[1]) < 18); if (q) { q.done = true; sfx.pin(); if (pins.every(q => q.done)) setTimeout(() => finish(false), 350); } else { misses++; sfx.miss(); } }
    });
    c.addEventListener('pointermove', e => {
      if (!drag) return; const p = toXY(e);
      if (drag.move) { mx = drag.mx + p[0] - drag.p[0]; my = drag.my + p[1] - drag.p[1]; }
      else if (drag.rot) { ang = Math.max(-0.4, Math.min(0.4, drag.a0 - (p[0] - drag.x) / 260)); }
      else if (drag.smooth) {
        const dx = p[0] - drag.last[0], dy = p[1] - drag.last[1], L = Math.hypot(dx, dy); if (L < 2) return;
        const [u, v] = toLocal(p[0], p[1]);
        const i = Math.floor((u + mw / 2) / mw * NX), j = Math.floor((v + mh / 2) / mh * NY);
        // 往外抹（离开前中）效果好，往里抹会把余量推回去一点
        const out = Math.sign(u || 1) * dx > 0 ? 1 : -0.35;
        for (let jj = j - 1; jj <= j + 1; jj++) for (let ii = i - 1; ii <= i + 1; ii++) {
          if (ii < 0 || jj < 0 || ii >= NX || jj >= NY) continue;
          const k = jj * NX + ii, f = (ii === i && jj === j) ? 1 : 0.45;
          wr[k] = clamp01(wr[k] - out * f * L * 0.0055);
        }
        drag.last = p;
        const t = now(); if (t - lastSmooth > 0.18) { sfx.tap && sfx.tap(); lastSmooth = t; }
      }
    });
    c.addEventListener('pointerup', () => { drag = null; });
    host._dbg = () => ({ get stage() { return stage; }, align: () => { const [ax, ay] = [GX, GY]; ang = 0; mx = CX - ax; my = BUST - ay; }, next: nextStage, smoothAll: () => wr.fill(0.03), pins });
  });
}
