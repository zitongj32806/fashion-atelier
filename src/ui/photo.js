// 摄影棚：机位 × 灯光 × 背景 × 封面版式 × 滤镜 → 生成杂志封面 / 海报 / 卡牌 / 拍立得，存进展览馆或下载
import { state } from '../core/store.js';
import { designCtx } from '../game/context.js';
import { profile, saveProfile, earn } from '../game/progress.js';
import { weekTrend, trendMatch, currentEvent, eventMatch } from '../game/trends.js';
import { getFabric } from '../render/fabrics.js';
import { getGarment } from '../patterns/blocks.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PW = 900, PH = 1200;
const SHOTS = [['full', '全身正面'], ['three', '四分之三侧'], ['back', '背影'], ['low', '低角度仰拍'], ['upper', '上半身特写'], ['detail', '裙摆细节']];
const LIGHTS = [['soft', '柔光棚'], ['dream', '梦幻粉紫'], ['golden', '黄金时刻'], ['spot', '戏剧聚光'], ['neon', '霓虹'], ['moon', '月光']];
const BGS = [['paper', '无缝背景纸'], ['paris', '巴黎街角'], ['garden', '玫瑰花园'], ['runway', '秀场后台'], ['night', '星夜'], ['festive', '季节限定']];
const PAPERS = ['#f3e6da', '#f6d7e1', '#e8dcf6', '#d9e6d6', '#2a2630'];
const LAYOUTS = [['mag', '杂志封面'], ['poster', '系列海报'], ['card', '暖暖卡牌'], ['polaroid', '拍立得']];
const FILTERS = [['none', '原片'], ['film', '胶片'], ['soft', '柔焦'], ['bw', '黑白'], ['vintage', '复古']];
export const loadPhotos = () => { try { return JSON.parse(localStorage.getItem('atelier.photos') || '[]'); } catch (e) { return []; } };
const savePhotos = list => { for (let n = list.length; n > 0; n--) { try { localStorage.setItem('atelier.photos', JSON.stringify(list.slice(-n))); return n; } catch (e) { /* 存储满：少存几张 */ } } return 0; };

let X = null, el = null, raw = null, rawKey = '', busy = false;
const o = { shot: 'full', angle: 0, light: 'dream', bg: 'paper', paper: PAPERS[0], layout: 'mag', filter: 'none', title: '', sub: '', mast: '' };

// ---------- 背景绘制（1024²，上 = 背墙顶，下 = 前景地面） ----------
function rr(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function paintBg(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); const r = rr(7);
  const HZ = 560; // 背墙与地面交界（圆弧中段）
  const grad = (y0, y1, a, b) => { const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, y0, 1024, y1 - y0); };
  if (kind === 'paper') {
    const col = o.paper, dark = col === '#2a2630';
    grad(0, 1024, shade(col, dark ? 0.15 : 0.12), shade(col, dark ? -0.2 : -0.1));
    const v = g.createRadialGradient(512, 420, 80, 512, 480, 640); v.addColorStop(0, 'rgba(255,255,255,.22)'); v.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = v; g.fillRect(0, 0, 1024, 1024);
  }
  if (kind === 'paris') {
    grad(0, HZ, '#d9cbe6', '#f6e6df');
    g.fillStyle = 'rgba(120,110,140,.35)'; g.beginPath(); g.moveTo(780, HZ - 60); g.lineTo(812, 150); g.lineTo(818, 110); g.lineTo(824, 150); g.lineTo(856, HZ - 60); g.closePath(); g.fill();
    for (let b = 0; b < 4; b++) {
      const x = b * 270 - 40, w = 260, top = 230 + (b % 2) * 30;
      g.fillStyle = ['#efe2cf', '#f2e7d8', '#eadbc6', '#f1e4d1'][b]; g.fillRect(x, top, w, HZ - top);
      g.fillStyle = '#8796ad'; g.beginPath(); g.moveTo(x - 6, top); g.lineTo(x + 20, top - 60); g.lineTo(x + w - 20, top - 60); g.lineTo(x + w + 6, top); g.fill();
      for (let fl = 0; fl < 4; fl++) for (let k = 0; k < 4; k++) {
        const wx = x + 22 + k * 60, wy = top + 26 + fl * 72;
        g.fillStyle = '#6c7a92'; g.fillRect(wx, wy, 30, 46); g.fillStyle = 'rgba(255,240,210,.5)'; g.fillRect(wx + 3, wy + 3, 11, 18);
        g.strokeStyle = '#3a3433'; g.lineWidth = 2; g.beginPath(); g.moveTo(wx - 6, wy + 46); g.lineTo(wx + 36, wy + 46); g.stroke();
        for (let q = 0; q < 6; q++) { g.beginPath(); g.moveTo(wx - 4 + q * 7.5, wy + 46); g.lineTo(wx - 4 + q * 7.5, wy + 34); g.stroke(); }
      }
      g.fillStyle = b % 2 ? '#a24f6c' : '#2f5a45'; g.fillRect(x + 20, HZ - 90, w - 40, 22);
      g.fillStyle = '#fff'; g.font = 'italic 16px Georgia'; g.fillText(['Boulangerie', 'Café', 'Mercerie', 'Fleurs'][b], x + 34, HZ - 74);
    }
    grad(HZ, 1024, '#c9b8a4', '#b09c86');
    for (let y = HZ; y < 1024; y += 18) for (let x = (y / 18 % 2) * 14; x < 1024; x += 28) { g.fillStyle = `rgba(255,255,255,${0.05 + r() * 0.08})`; g.beginPath(); g.roundRect(x, y, 24, 14, 5); g.fill(); }
  }
  if (kind === 'garden') {
    grad(0, 220, '#e3f0f2', '#f6efe4');
    grad(200, HZ, '#5f8f5a', '#4e7a4a');
    for (let i = 0; i < 2600; i++) { g.fillStyle = ['#6e9e66', '#4a7445', '#7fae74', '#5c8a55'][i % 4]; g.beginPath(); g.arc(r() * 1024, 200 + r() * (HZ - 200), 3 + r() * 5, 0, 7); g.fill(); }
    for (let i = 0; i < 160; i++) { const x = r() * 1024, y = 220 + r() * (HZ - 230); g.fillStyle = ['#f4a6bd', '#fff4f6', '#e57c9c', '#f7d3dd'][i % 4]; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + Math.cos(k * 1.26) * 5, y + Math.sin(k * 1.26) * 5, 5, 0, 7); g.fill(); } g.fillStyle = '#f6d36b'; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
    g.strokeStyle = '#fbf8f2'; g.lineWidth = 16; g.beginPath(); g.moveTo(330, HZ); g.lineTo(330, 300); g.arc(512, 300, 182, Math.PI, 0); g.lineTo(694, HZ); g.stroke();
    g.lineWidth = 5; for (let k = 0; k < 9; k++) { g.beginPath(); g.moveTo(320, 320 + k * 26); g.lineTo(340, 320 + k * 26); g.moveTo(684, 320 + k * 26); g.lineTo(704, 320 + k * 26); g.stroke(); }
    grad(HZ, 1024, '#9cc48a', '#86b076');
    for (let i = 0; i < 1500; i++) { g.fillStyle = r() < 0.5 ? '#a9cf95' : '#7aa86c'; g.fillRect(r() * 1024, HZ + r() * 464, 2, 5); }
  }
  if (kind === 'runway') {
    grad(0, HZ, '#1b1220', '#3b2440');
    for (let i = 0; i < 70; i++) { const x = r() * 1024, y = 60 + r() * (HZ - 160), rad = 10 + r() * 34; const gr = g.createRadialGradient(x, y, 0, x, y, rad); const col = ['255,214,170', '255,170,210', '200,180,255', '255,240,220'][i % 4]; gr.addColorStop(0, `rgba(${col},.55)`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
    g.fillStyle = '#120b16'; for (let i = 0; i < 26; i++) { const x = i * 42 + (i % 2) * 10; g.beginPath(); g.arc(x, HZ - 40, 16, 0, 7); g.fill(); g.fillRect(x - 20, HZ - 26, 40, 30); }
    grad(HZ, 1024, '#2a1b2e', '#0f0a12');
    const sh = g.createLinearGradient(380, 0, 644, 0); sh.addColorStop(0, 'rgba(255,240,230,0)'); sh.addColorStop(0.5, 'rgba(255,240,230,.18)'); sh.addColorStop(1, 'rgba(255,240,230,0)'); g.fillStyle = sh; g.fillRect(380, HZ, 264, 464);
  }
  if (kind === 'night') {
    grad(0, HZ, '#0d1230', '#3a2f62');
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,250,230,${0.3 + r() * 0.7})`; g.beginPath(); g.arc(r() * 1024, r() * (HZ - 160), r() * 1.8 + 0.4, 0, 7); g.fill(); }
    g.fillStyle = '#fff6dc'; g.beginPath(); g.arc(780, 150, 52, 0, 7); g.fill(); g.fillStyle = '#121638'; g.beginPath(); g.arc(800, 136, 48, 0, 7); g.fill();
    for (let i = 0; i < 18; i++) { const x = i * 60 - 10, h = 80 + r() * 150; g.fillStyle = '#1b1838'; g.fillRect(x, HZ - h, 56, h); for (let k = 0; k < 14; k++) if (r() < 0.45) { g.fillStyle = 'rgba(255,214,140,.8)'; g.fillRect(x + 6 + (k % 4) * 12, HZ - h + 10 + Math.floor(k / 4) * 18, 6, 9); } }
    grad(HZ, 1024, '#25204a', '#110e24');
  }
  if (kind === 'festive') {
    const ev = currentEvent(); const P = ev ? ev.palette : ['#7d1d2c', '#1f5c45', '#d4b27a'];
    grad(0, HZ, shade(P[1], -0.1), shade(P[1], -0.35));
    for (let i = 0; i < 80; i++) { const x = r() * 1024, y = 40 + r() * (HZ - 100), rad = 8 + r() * 26; const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, 'rgba(255,220,150,.6)'); gr.addColorStop(1, 'rgba(255,220,150,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
    g.strokeStyle = shade(P[1], 0.1); g.lineWidth = 26; g.beginPath(); g.moveTo(0, 120); for (let x = 0; x <= 1024; x += 128) g.quadraticCurveTo(x + 64, 190, x + 128, 120); g.stroke();
    for (let x = 64; x < 1024; x += 128) { g.fillStyle = P[0]; g.beginPath(); g.arc(x, 168, 14, 0, 7); g.fill(); g.fillStyle = P[2]; g.fillRect(x - 5, 150, 10, 6); }
    if (ev && ev.deco === 'snow') for (let i = 0; i < 120; i++) { g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(r() * 1024, r() * 1024, 1 + r() * 2.5, 0, 7); g.fill(); }
    grad(HZ, 1024, shade(P[0], -0.05), shade(P[0], -0.4));
  }
  return c;
}
function shade(hex, k) { const n = parseInt(hex.slice(1), 16); const f = v => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)))); return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map(v => v.toString(16).padStart(2, '0')).join(''); }

// ---------- 风格属性（暖暖式） ----------
export function styleAttrs(c) {
  const f = c.fabric.id, cl = v => Math.max(5, Math.min(99, Math.round(v)));
  const deco = c.trimCount + c.edge.length;
  const lavish = ['jacquard', 'sequin', 'velvet', 'lace', 'taffeta', 'organza'].includes(f);
  return [
    ['华丽', cl(25 + deco * 9 + (lavish ? 30 : 0) + (c.fabric.print !== 'solid' ? 8 : 0) + (c.fabric.city ? 10 : 0))],
    ['优雅', cl(30 + (['satin', 'crepe', 'chiffon', 'taffeta', 'lace'].includes(f) ? 30 : 0) + (['dress', 'skirt'].includes(c.garmentId) ? 18 : 0) + ((c.params.length || 0) > 70 ? 10 : 0))],
    ['甜美', cl(20 + (c.lum > 0.7 ? 20 : 0) + ((c.hue > 300 || c.hue < 20) && c.sat > 0.2 ? 18 : 0) + (c.trimTypes.has('bow') ? 18 : 0) + (c.trimTypes.has('pearl') || c.edge.includes('pearls') ? 12 : 0) + (c.fabric.print === 'floral' || c.fabric.print === 'dots' ? 12 : 0))],
    ['性感', cl(18 + (['lace', 'satin', 'velvet', 'leather'].includes(f) ? 28 : 0) + (c.lum < 0.3 ? 18 : 0) + (c.darts >= 4 ? 12 : 0) + (c.hue > 340 || c.hue < 15 ? 8 : 0))],
    ['保暖', cl(12 + (['wool', 'tweed', 'fleece', 'corduroy', 'leather', 'velvet'].includes(f) ? 45 : 0) + (['jacket', 'suit', 'hoodie'].includes(c.garmentId) ? 25 : 0))],
  ];
}
export function rarity(c) {
  const tm = trendMatch(c), em = eventMatch(c);
  let n = (c.seamWorst < 1.5 ? 1 : 0) + (c.flags.settled ? 1 : 0) + (tm.n >= 2 ? 1 : 0) + (em.all ? 1 : 0) + (c.arcs || c.customSeams || (c.editCount || 0) > 3 ? 1 : 0);
  return n >= 5 ? 'UR' : n >= 3 ? 'SSR' : n >= 2 ? 'SR' : 'R';
}

// ---------- 合成 ----------
function luminance(img, x, y, w, h) {
  const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d'); g.drawImage(img, x, y, w, h, 0, 0, 8, 8);
  const d = g.getImageData(0, 0, 8, 8).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; return s / 64 / 255;
}
function drawPhoto(g, img, x, y, w, h) {
  const F = o.filter;
  g.save();
  g.filter = { film: 'sepia(.22) saturate(1.15) contrast(1.06)', bw: 'grayscale(1) contrast(1.12)', vintage: 'sepia(.45) saturate(.85) contrast(.92) brightness(1.05)' }[F] || 'none';
  g.drawImage(img, x, y, w, h);
  g.filter = 'none';
  if (F === 'soft') { g.globalAlpha = 0.35; g.globalCompositeOperation = 'screen'; g.filter = 'blur(10px) brightness(1.1)'; g.drawImage(img, x, y, w, h); g.filter = 'none'; g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
  if (F === 'film' || F === 'vintage') {
    const r = rr(3); g.globalAlpha = 0.06; for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.5 ? '#000' : '#fff'; g.fillRect(x + r() * w, y + r() * h, 1.5, 1.5); } g.globalAlpha = 1;
  }
  if (F !== 'none') { const v = g.createRadialGradient(x + w / 2, y + h / 2, h * 0.35, x + w / 2, y + h / 2, h * 0.8); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(20,8,16,.35)'); g.fillStyle = v; g.fillRect(x, y, w, h); }
  g.restore();
}
function sparkle(g, x, y, s, col = '#fff6dc') {
  g.save(); g.translate(x, y); g.fillStyle = col; g.beginPath();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rad = i % 2 ? s * 0.22 : s; g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); }
  g.closePath(); g.fill(); g.restore();
}
function fitText(g, text, maxW, size, font) { let s = size; do { g.font = font.replace('%s', s); s -= 2; } while (g.measureText(text).width > maxW && s > 12); return s + 2; }
function goldGrad(g, x0, y0, x1, y1) { const gr = g.createLinearGradient(x0, y0, x1, y1); [['0', '#f6e3b6'], ['.3', '#c99a5b'], ['.55', '#f3dfb0'], ['.8', '#b8894f'], ['1', '#ecd3a0']].forEach(([s, c]) => gr.addColorStop(+s, c)); return gr; }

function compose(c) {
  const out = document.createElement('canvas'); out.width = PW; out.height = PH; const g = out.getContext('2d');
  const ctx = designCtx({ flags: { ...(state.flags || {}), settled: X.isSettled() } });
  const fab = getFabric(state.fabric.id), gar = getGarment(state.garmentId);
  const title = o.title || `${fab.zh}${gar.zh}`, sub = o.sub || (currentEvent() ? currentEvent().zh : '本周潮流 · ' + weekTrend().color.zh);
  const mast = (o.mast || (profile.brand ? profile.brand.name : 'ATELIER')).slice(0, 14);
  const L = o.layout;
  if (L === 'mag') {
    drawPhoto(g, raw, 0, 0, PW, PH);
    const lightTop = luminance(raw, 0, 0, PW, 260) > 0.55, ink = lightTop ? '#2a1d26' : '#fffaf3';
    g.textAlign = 'center'; g.fillStyle = ink; g.shadowColor = lightTop ? 'rgba(255,255,255,.4)' : 'rgba(0,0,0,.35)'; g.shadowBlur = 12;
    const ms = mast.toUpperCase(); g.letterSpacing = '6px';
    fitText(g, ms, PW - 80, 168, '700 %spx "Playfair Display", "Didot", "Bodoni 72", Georgia, serif'); g.fillText(ms, PW / 2, 175);
    g.letterSpacing = '3px'; g.font = '600 18px "Playfair Display", Georgia, serif';
    const d = new Date(); g.fillText(`NO.${(profile.photoCount || 0) + 1}  ·  ${['JANVIER', 'FÉVRIER', 'MARS', 'AVRIL', 'MAI', 'JUIN', 'JUILLET', 'AOÛT', 'SEPTEMBRE', 'OCTOBRE', 'NOVEMBRE', 'DÉCEMBRE'][d.getMonth()]} ${d.getFullYear()}  ·  ÉDITION COUTURE`, PW / 2, 214);
    g.letterSpacing = '0px'; g.textAlign = 'left'; g.shadowBlur = 16; g.shadowColor = 'rgba(0,0,0,.45)'; g.fillStyle = '#fffaf3';
    fitText(g, title, 420, 64, '%spx "ZCOOL XiaoWei", "Songti SC", serif'); g.fillText(title, 46, PH - 300);
    g.font = '26px "ZCOOL XiaoWei", serif'; g.fillStyle = '#f6d7e1'; g.fillText(sub, 46, PH - 252);
    const tm = trendMatch(ctx);
    const lines = [`${fab.zh} · ${fab.note}`, tm.n ? `踩中本周 ${tm.n} 个潮流` : '独家：打版师的工作台', `${(state.wardrobe || []).length} 件作品的设计手记`];
    g.font = '22px "PingFang SC", sans-serif'; g.fillStyle = '#fffaf3'; lines.forEach((t, i) => { g.fillStyle = i === 1 ? '#f3cf6a' : '#fffaf3'; g.fillText(t, 46, PH - 200 + i * 34); });
    g.shadowBlur = 0;
    g.fillStyle = '#fff'; g.fillRect(PW - 170, PH - 110, 130, 76); g.fillStyle = '#111';
    const r = rr(5); for (let x = PW - 162; x < PW - 48; x += 3) { if (r() < 0.6) g.fillRect(x, PH - 102, r() < 0.3 ? 2 : 1, 48); }
    g.font = '11px monospace'; g.fillText('6 924651 20261', PW - 160, PH - 42);
  }
  if (L === 'poster') {
    drawPhoto(g, raw, 0, 0, PW, PH);
    const gr = g.createLinearGradient(0, PH - 420, 0, PH); gr.addColorStop(0, 'rgba(20,10,20,0)'); gr.addColorStop(1, 'rgba(20,10,20,.78)'); g.fillStyle = gr; g.fillRect(0, PH - 420, PW, 420);
    g.strokeStyle = goldGrad(g, 0, 0, PW, PH); g.lineWidth = 3; g.strokeRect(28, 28, PW - 56, PH - 56); g.lineWidth = 1; g.strokeRect(38, 38, PW - 76, PH - 76);
    g.textAlign = 'center'; g.fillStyle = '#fffaf3'; g.letterSpacing = '8px'; g.font = 'italic 24px "Playfair Display", Georgia, serif'; g.fillText(mast.toUpperCase(), PW / 2, 92);
    g.letterSpacing = '4px'; fitText(g, title, PW - 160, 92, '%spx "ZCOOL XiaoWei", "Songti SC", serif'); g.fillStyle = goldGrad(g, 200, PH - 260, 700, PH - 160); g.fillText(title, PW / 2, PH - 190);
    g.letterSpacing = '2px'; g.fillStyle = '#fbeee8'; g.font = '28px "ZCOOL XiaoWei", serif'; g.fillText(sub, PW / 2, PH - 132);
    g.letterSpacing = '10px'; g.font = '600 16px "Playfair Display", Georgia, serif'; g.fillStyle = '#e8cf9a'; g.fillText(`COLLECTION  ${new Date().getFullYear()}`, PW / 2, PH - 86); g.letterSpacing = '0px';
  }
  if (L === 'card') {
    const bg = g.createLinearGradient(0, 0, PW, PH); bg.addColorStop(0, '#fbe3ec'); bg.addColorStop(0.5, '#efe0fb'); bg.addColorStop(1, '#fde9d6'); g.fillStyle = bg; g.fillRect(0, 0, PW, PH);
    const ix = 70, iy = 110, iw = PW - 140, ih = PH - 330;
    g.save(); g.beginPath(); g.roundRect(ix, iy, iw, ih, 36); g.clip(); drawPhoto(g, raw, ix - 30, iy - 20, iw + 60, (iw + 60) * PH / PW); g.restore();
    g.lineWidth = 14; g.strokeStyle = goldGrad(g, 0, 0, PW, PH); g.beginPath(); g.roundRect(ix - 7, iy - 7, iw + 14, ih + 14, 40); g.stroke();
    g.lineWidth = 2; g.strokeStyle = '#fff6e4'; g.beginPath(); g.roundRect(ix + 8, iy + 8, iw - 16, ih - 16, 30); g.stroke();
    // 四角花饰
    for (const [cx, cy, sx, sy] of [[ix, iy, 1, 1], [ix + iw, iy, -1, 1], [ix, iy + ih, 1, -1], [ix + iw, iy + ih, -1, -1]]) { g.save(); g.translate(cx, cy); g.scale(sx, sy); g.fillStyle = goldGrad(g, -40, -40, 60, 60); g.beginPath(); g.moveTo(-26, -26); g.quadraticCurveTo(40, -30, 60, 8); g.quadraticCurveTo(20, -6, 8, 8); g.quadraticCurveTo(-6, 20, 8, 60); g.quadraticCurveTo(-30, 40, -26, -26); g.fill(); g.fillStyle = '#e07d9b'; g.beginPath(); g.arc(4, 4, 8, 0, 7); g.fill(); g.restore(); }
    // 稀有度缎带
    const rar = rarity(ctx);
    g.fillStyle = { UR: '#c4334f', SSR: '#c99a5b', SR: '#9a7cc8', R: '#7fa9c8' }[rar];
    g.beginPath(); g.moveTo(PW / 2 - 170, 52); g.lineTo(PW / 2 + 170, 52); g.lineTo(PW / 2 + 150, 82); g.lineTo(PW / 2 + 170, 112); g.lineTo(PW / 2 - 170, 112); g.lineTo(PW / 2 - 150, 82); g.closePath(); g.fill();
    g.textAlign = 'center'; g.fillStyle = '#fffaf3'; g.font = '700 40px "Playfair Display", Georgia, serif'; g.letterSpacing = '6px'; g.fillText(rar, PW / 2, 97); g.letterSpacing = '0px';
    const stars = { UR: 5, SSR: 4, SR: 3, R: 2 }[rar]; for (let i = 0; i < stars; i++) sparkle(g, PW / 2 - (stars - 1) * 22 + i * 44, 140, 16, '#fff6dc');
    // 名牌
    const ny = PH - 210; g.fillStyle = 'rgba(255,250,243,.95)'; g.beginPath(); g.roundRect(90, ny, PW - 180, 70, 35); g.fill(); g.lineWidth = 4; g.strokeStyle = goldGrad(g, 90, ny, PW - 90, ny + 70); g.stroke();
    g.fillStyle = '#7a3f58'; fitText(g, title, PW - 260, 40, '%spx "ZCOOL XiaoWei", "Songti SC", serif'); g.fillText(title, PW / 2, ny + 48);
    // 属性
    const at = styleAttrs(ctx); const bw = (PW - 180) / 5;
    at.forEach(([k, v], i) => {
      const x = 90 + i * bw + bw / 2, y = PH - 110;
      g.fillStyle = '#fffaf3'; g.beginPath(); g.arc(x, y, 34, 0, 7); g.fill(); g.lineWidth = 3; g.strokeStyle = '#e8cf9a'; g.stroke();
      g.strokeStyle = ['#e07d9b', '#9a7cc8', '#f08cab', '#c4334f', '#c99a5b'][i]; g.lineWidth = 6; g.beginPath(); g.arc(x, y, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * v / 100); g.stroke();
      g.fillStyle = '#3a2631'; g.font = '700 22px "Playfair Display", Georgia, serif'; g.fillText(String(v), x, y + 8);
      g.font = '18px "ZCOOL XiaoWei", serif'; g.fillStyle = '#7a3f58'; g.fillText(k, x, y + 62);
    });
    const r = rr(11); for (let i = 0; i < 26; i++) sparkle(g, r() * PW, r() * PH, 5 + r() * 12, r() < 0.5 ? '#fff' : '#f6e3b6');
  }
  if (L === 'polaroid') {
    g.fillStyle = '#efe6da'; g.fillRect(0, 0, PW, PH);
    const r = rr(9); for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(120,90,60,${r() * 0.05})`; g.fillRect(r() * PW, r() * PH, 2, 2); }
    g.save(); g.translate(PW / 2, PH / 2 - 10); g.rotate(-0.035);
    const fw = 700, fh = 900; g.shadowColor = 'rgba(60,30,20,.3)'; g.shadowBlur = 30; g.shadowOffsetY = 12; g.fillStyle = '#fffdf8'; g.fillRect(-fw / 2, -fh / 2, fw, fh); g.shadowColor = 'transparent';
    const pw = fw - 70, ph = 680; g.save(); g.beginPath(); g.rect(-pw / 2, -fh / 2 + 35, pw, ph); g.clip(); drawPhoto(g, raw, -pw / 2 - 20, -fh / 2 + 35 - 80, pw + 40, (pw + 40) * PH / PW); g.restore();
    g.fillStyle = '#4a3a44'; g.textAlign = 'center'; fitText(g, title, fw - 100, 52, '%spx "ZCOOL XiaoWei", "Songti SC", serif'); g.fillText(title, 0, fh / 2 - 112);
    g.font = 'italic 30px "Great Vibes", "Snell Roundhand", "Brush Script MT", cursive'; g.fillStyle = '#a24f6c'; g.fillText(`${sub} · ${new Date().toLocaleDateString('zh-CN')}`, 0, fh / 2 - 60);
    g.restore();
    for (const [x, y, a, c] of [[220, 120, -0.5, 'rgba(246,215,225,.85)'], [700, 130, 0.45, 'rgba(232,220,246,.85)']]) { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.fillRect(-90, -22, 180, 44); g.fillStyle = 'rgba(255,255,255,.4)'; for (let k = -80; k < 90; k += 20) g.fillRect(k, -22, 8, 44); g.restore(); }
  }
  return out;
}

// ---------- 界面 ----------
function chips(key, list) { return `<div class="chips" data-k="${key}">${list.map(([v, zh]) => `<button data-v="${v}" class="${o[key] === v ? 'on' : ''}">${zh}</button>`).join('')}</div>`; }
function ui() {
  const side = el.querySelector('.ph-side');
  side.innerHTML = `<h2>摄影棚</h2><p class="note">调好机位、灯光和背景，选一个封面版式。立裁人台不能摆姿势，所以这里用「机位 + 转台角度」来构图。</p>
    <h3>机位</h3>${chips('shot', SHOTS)}
    <div class="row"><span>转台角度</span><input type="range" id="phAng" min="-90" max="90" step="5" value="${o.angle}"><output>${o.angle}°</output></div>
    <h3>灯光</h3>${chips('light', LIGHTS)}
    <h3>背景</h3>${chips('bg', BGS)}
    ${o.bg === 'paper' ? `<div class="chips" data-k="paper">${PAPERS.map(c => `<button data-v="${c}" class="sw1 ${o.paper === c ? 'on' : ''}" style="--c:${c}" aria-label="背景纸颜色"></button>`).join('')}</div>` : ''}
    <h3>封面版式</h3>${chips('layout', LAYOUTS)}
    <h3>滤镜</h3>${chips('filter', FILTERS)}
    <h3>文字</h3>
    <div class="row"><span>${o.layout === 'mag' ? '刊名' : '品牌'}</span><input type="text" id="phMast" maxlength="14" placeholder="${esc(profile.brand ? profile.brand.name : 'ATELIER')}" value="${esc(o.mast)}" style="grid-column:span 2"></div>
    <div class="row"><span>标题</span><input type="text" id="phTitle" maxlength="16" placeholder="${esc(getFabric(state.fabric.id).zh + getGarment(state.garmentId).zh)}" value="${esc(o.title)}" style="grid-column:span 2"></div>
    <div class="row"><span>副标题</span><input type="text" id="phSub" maxlength="20" placeholder="${esc(currentEvent() ? currentEvent().zh : '本周潮流')}" value="${esc(o.sub)}" style="grid-column:span 2"></div>
    <div class="actions"><button id="phClose">${X.back ? '返回工作室' : '回小镇'}</button><button id="phDl">下载 PNG</button><button class="pri" id="phSave">存进展览馆</button></div>`;
  side.querySelectorAll('.chips[data-k] button').forEach(b => b.onclick = () => { const k = b.parentElement.dataset.k; o[k] = b.dataset.v; ui(); render(['shot', 'light', 'bg', 'paper'].includes(k)); });
  const ang = side.querySelector('#phAng');
  ang.oninput = () => { o.angle = +ang.value; ang.nextElementSibling.textContent = o.angle + '°'; };
  ang.onchange = () => render(true);
  for (const [id, k] of [['#phMast', 'mast'], ['#phTitle', 'title'], ['#phSub', 'sub']]) side.querySelector(id).oninput = e => { o[k] = e.target.value; render(false); };
  side.querySelector('#phClose').onclick = () => leavePhoto();
  side.querySelector('#phDl').onclick = () => { const c = el.querySelector('#phCanvas'); c.toBlob(b => X.download(`couture-cover-${Date.now().toString(36)}.png`, b), 'image/png'); };
  side.querySelector('#phSave').onclick = save;
}
let rT = 0;
function render(re3d) {
  clearTimeout(rT);
  rT = setTimeout(async () => {
    if (busy) return; busy = true;
    try {
      const key = [o.shot, o.angle, o.light, o.bg, o.paper].join('|');
      if (re3d || !raw || key !== rawKey) { raw = X.photo({ w: PW, h: PH, shot: o.shot, angle: o.angle, light: o.light, bg: paintBg(o.bg) }); rawKey = key; }
      const out = compose();
      const cv = el.querySelector('#phCanvas'); cv.width = PW; cv.height = PH; cv.getContext('2d').drawImage(out, 0, 0);
    } catch (e) { console.error(e); X.toast('拍照失败：' + e.message); }
    busy = false;
  }, re3d ? 30 : 80);
}
function save() {
  const cv = el.querySelector('#phCanvas'); const t = document.createElement('canvas'); t.width = 480; t.height = 640; t.getContext('2d').drawImage(cv, 0, 0, 480, 640);
  const list = loadPhotos(); list.push({ img: t.toDataURL('image/jpeg', 0.82), title: o.title || getFabric(state.fabric.id).zh + getGarment(state.garmentId).zh, layout: o.layout, date: Date.now() });
  const kept = savePhotos(list.slice(-12));
  profile.photoCount = (profile.photoCount || 0) + 1;
  const day = new Date().toDateString(); let msg = '已存进展览馆';
  if (profile.photoDay !== day) { profile.photoDay = day; earn(40, 15); msg += ' · 今日首拍 +40 金币'; X.refresh(); }
  saveProfile();
  X.toast(kept ? msg : '浏览器存储已满，请先下载 PNG');
}
export function openPhoto(api) {
  X = api;
  if (!el) {
    el = document.createElement('div'); el.className = 'photo'; el.id = 'photo'; el.hidden = true;
    el.innerHTML = '<div class="ph-stage"><canvas id="phCanvas" width="900" height="1200"></canvas><span class="ph-tip">实时预览 · 900 × 1200</span></div><aside class="ph-side"></aside><button class="ovx" id="phX" aria-label="关闭摄影棚" title="关闭（Esc）">✕</button>';
    document.body.appendChild(el);
    el.querySelector('#phX').onclick = () => leavePhoto();
  }
  el.hidden = false; raw = null; ui();
  const fonts = ['700 40px "Playfair Display"', 'italic 24px "Playfair Display"', '40px "ZCOOL XiaoWei"', '30px "Great Vibes"'];
  Promise.all(fonts.map(f => document.fonts.load(f).catch(() => null))).finally(() => render(true));
  if (!X.isSettled()) X.toast('提示：衣服还在垂坠中，等「已静止」后拍会更好看');
}
export function closePhoto() { if (el) el.hidden = true; }
/** 关闭摄影棚并回到来的地方（工作室或小镇） */
export function leavePhoto() { closePhoto(); if (X && X.back) X.back(); else if (X) X.openMap(); }
export const photoOpen = () => el && !el.hidden;
