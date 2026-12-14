// 音效：全部用 Web Audio 现场合成，不需要音频文件
// 剪布声 snip、缝纫机哒哒声 sew、熨斗蒸汽声 steam、珠针落盒声 pin、盖章 thunk、翻纸 paper
let ctx = null, master = null, noiseBuf = null;
let on = true;
try { on = localStorage.getItem('atelier.sound') !== '0'; } catch (_) {}
export const soundOn = () => on;
export function setSound(v) { on = !!v; try { localStorage.setItem('atelier.sound', on ? '1' : '0'); } catch (_) {} }

function ac() {
  if (!on) return null;
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
    ctx = new C(); master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
// 浏览器要求用户先点一下才能出声：第一次点击时解锁
window.addEventListener('pointerdown', () => { if (on) ac(); }, { once: true, capture: true });

function noise(t0, dur, { type = 'bandpass', freq = 3000, q = 1, gain = 0.5, attack = 0.002, release = null } = {}) {
  const c = ac(); if (!c) return;
  const src = c.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = c.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0008, t0 + (release ?? dur));
  src.connect(f).connect(g).connect(master); src.start(t0, Math.random() * 0.5); src.stop(t0 + dur + 0.05);
  return f;
}
function tone(t0, dur, freq, { type = 'sine', gain = 0.3, to = null } = {}) {
  const c = ac(); if (!c) return;
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t0); if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain, t0 + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  o.connect(g).connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
}

/** 剪刀“咔嚓” */
export function snip(n = 1) {
  const c = ac(); if (!c) return;
  for (let k = 0; k < n; k++) {
    const t = c.currentTime + k * 0.13;
    noise(t, 0.05, { type: 'highpass', freq: 4200, gain: 0.45 });
    noise(t + 0.045, 0.09, { type: 'bandpass', freq: 2600, q: 3, gain: 0.35 });
    tone(t + 0.05, 0.06, 1800, { type: 'triangle', gain: 0.05, to: 900 });
  }
}
/** 缝纫机一针“哒” */
export function sew(n = 1, gap = 0.09) {
  const c = ac(); if (!c) return;
  for (let k = 0; k < n; k++) {
    const t = c.currentTime + k * gap;
    noise(t, 0.035, { type: 'bandpass', freq: 1400, q: 4, gain: 0.5 });
    tone(t, 0.05, 180, { type: 'square', gain: 0.05, to: 90 });
  }
}
/** 熨斗蒸汽“呲——” */
export function steam() {
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  const f = noise(t, 0.9, { type: 'bandpass', freq: 5000, q: 0.7, gain: 0.32, attack: 0.08, release: 0.9 });
  if (f) { f.frequency.setValueAtTime(6500, t); f.frequency.exponentialRampToValueAtTime(2500, t + 0.9); }
}
/** 珠针落盒“叮” */
export function pin() {
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  tone(t, 0.25, 3100, { gain: 0.12 }); tone(t, 0.18, 4650, { gain: 0.06 });
  tone(t + 0.07, 0.15, 2900, { gain: 0.06 });
}
/** 盖章“嘭” */
export function thunk() {
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  tone(t, 0.18, 140, { gain: 0.5, to: 60 }); noise(t, 0.08, { type: 'lowpass', freq: 900, gain: 0.4 });
}
/** 翻纸 */
export function paper() {
  const c = ac(); if (!c) return;
  const t = c.currentTime;
  const f = noise(t, 0.22, { type: 'bandpass', freq: 2200, q: 0.6, gain: 0.16, attack: 0.03, release: 0.22 });
  if (f) { f.frequency.setValueAtTime(1500, t); f.frequency.linearRampToValueAtTime(3800, t + 0.2); }
}
/** 布标按钮轻点 */
export function tap() { const c = ac(); if (!c) return; noise(c.currentTime, 0.04, { type: 'bandpass', freq: 900, q: 2, gain: 0.18 }); }
/** 错误 / 偏离 */
export function miss() { const c = ac(); if (!c) return; tone(c.currentTime, 0.16, 220, { type: 'triangle', gain: 0.12, to: 150 }); }
