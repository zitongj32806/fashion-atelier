// 转场：一张打版纸盖住画面，剪刀沿虚线剪开，两半分开露出新画面
import { SCISSORS } from './motif.js';
import { snip } from './sfx.js';

let busy = false;
const reduced = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** swap 在画面被纸盖住时执行（切换小镇 / 工作室等） */
export function cutTransition(swap) {
  if (busy || reduced()) { swap(); return; }
  busy = true;
  const el = document.createElement('div');
  el.className = 'cutfx';
  el.innerHTML = `<div class="cfh cfTop"></div><div class="cfh cfBot"></div><div class="cutline"></div><div class="cutsc">${SCISSORS}</div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('cover'));
  setTimeout(() => {
    try { swap(); } catch (e) { console.error(e); }
    el.classList.add('cut');
    snip(4);
    setTimeout(() => { el.classList.add('open'); }, 620);
    setTimeout(() => { el.remove(); busy = false; }, 1200);
  }, 300);
}
