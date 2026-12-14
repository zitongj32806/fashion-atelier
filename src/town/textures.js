// 小镇用的程序化贴图（Canvas）：灰泥墙、鱼鳞瓦、条纹遮阳篷、石板路、草地、木板、招牌、钟面、海报
import * as THREE from 'three';

const cache = new Map();
function canvasTex(key, w, h, draw, { repeat = [1, 1], srgb = true } = {}) {
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = 4;
  cache.set(key, t);
  return t;
}
let seed = 1;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
export const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16);
  const f = c => Math.max(0, Math.min(255, Math.round(k > 0 ? c + (255 - c) * k : c * (1 + k))));
  return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map(v => v.toString(16).padStart(2, '0')).join('');
};

export const plaster = color => canvasTex('pl' + color, 128, 128, (g, w, h) => {
  seed = 11; g.fillStyle = color; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.06)' : 'rgba(80,50,40,.05)'; const s = 1 + rnd() * 3; g.fillRect(rnd() * w, rnd() * h, s, s); }
});

/** 鱼鳞瓦（行沿 u 方向排布） */
export const shingles = color => canvasTex('sh' + color, 128, 128, (g, w, h) => {
  g.fillStyle = shade(color, -0.25); g.fillRect(0, 0, w, h);
  const rows = 4, cols = 4, rw = w / cols, rh = h / rows;
  for (let r = 0; r < rows + 1; r++) for (let c = -1; c < cols + 1; c++) {
    const x = c * rw + (r % 2) * rw / 2, y = r * rh;
    const gr = g.createLinearGradient(0, y - rh, 0, y);
    gr.addColorStop(0, shade(color, 0.08)); gr.addColorStop(1, shade(color, -0.12));
    g.fillStyle = gr; g.beginPath(); g.moveTo(x, y - rh); g.lineTo(x + rw, y - rh); g.lineTo(x + rw, y - rh * 0.3);
    g.arc(x + rw / 2, y - rh * 0.3, rw / 2, 0, Math.PI); g.closePath(); g.fill();
    g.strokeStyle = shade(color, -0.35); g.lineWidth = 1.5; g.beginPath(); g.arc(x + rw / 2, y - rh * 0.3, rw / 2 - 1, 0.1, Math.PI - 0.1); g.stroke();
  }
});

export const stripes = (a, b, n = 8) => canvasTex(`st${a}${b}${n}`, 128, 16, (g, w, h) => {
  for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(i * w / n, 0, w / n + 1, h); }
});

export const cobble = (color = '#e5d3b8', key = 'cb') => canvasTex(key + color, 256, 256, (g, w, h) => {
  // 纸雕小镇：路面是一条牛皮打版纸，两边缝份虚线，中间布纹线
  seed = 5; g.fillStyle = '#d8c094'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 1400; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(255,250,235,.10)' : 'rgba(90,60,25,.08)'; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1); }
  g.strokeStyle = 'rgba(38,50,74,.55)'; g.lineWidth = 3; g.setLineDash([14, 10]);
  g.beginPath(); g.moveTo(22, 0); g.lineTo(22, h); g.moveTo(w - 22, 0); g.lineTo(w - 22, h); g.stroke();
  g.setLineDash([]); g.strokeStyle = 'rgba(178,50,46,.45)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(w / 2, 30); g.lineTo(w / 2, h - 30); g.stroke();
  g.beginPath(); g.moveTo(w / 2 - 9, 46); g.lineTo(w / 2, 30); g.lineTo(w / 2 + 9, 46); g.stroke();
});

export const grass = (color = '#b9d197') => canvasTex('gr' + color, 256, 256, (g, w, h) => {
  // 纸雕小镇：地面是一张绿色切割垫，带网格、45° 角度线和刻度
  g.fillStyle = '#3f6b58'; g.fillRect(0, 0, w, h);
  seed = 3; for (let i = 0; i < 900; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.03)' : 'rgba(0,0,0,.04)'; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
  for (let k = 0; k <= 16; k++) {
    const p = k * 16, major = k % 4 === 0;
    g.strokeStyle = major ? 'rgba(232,240,226,.55)' : 'rgba(232,240,226,.22)'; g.lineWidth = major ? 1.6 : 1;
    g.beginPath(); g.moveTo(p, 0); g.lineTo(p, h); g.moveTo(0, p); g.lineTo(w, p); g.stroke();
    if (major) { g.fillStyle = 'rgba(232,240,226,.5)'; g.font = '9px sans-serif'; g.fillText(String(k / 4 + 1), p + 2, 9); }
  }
  g.strokeStyle = 'rgba(232,240,226,.18)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, h); g.lineTo(w, 0); g.stroke();
}, { repeat: [40, 40] });

export const planks = (color = '#c99b74') => canvasTex('pk' + color, 128, 128, (g, w, h) => {
  seed = 9; g.fillStyle = color; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 16) {
    g.fillStyle = shade(color, (rnd() - 0.5) * 0.15); g.fillRect(x, 0, 15, h);
    g.fillStyle = shade(color, -0.35); g.fillRect(x + 15, 0, 1, h);
    for (let k = 0; k < 4; k++) { g.fillStyle = 'rgba(70,40,20,.12)'; g.fillRect(x + 3 + rnd() * 9, rnd() * h, 1, 10 + rnd() * 20); }
  }
});

export const water = () => canvasTex('water', 256, 256, (g, w, h) => {
  // 法线贴图：柔和波纹
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = Math.sin((x / w) * Math.PI * 6 + Math.sin((y / h) * Math.PI * 4) * 1.2), b = Math.sin((y / h) * Math.PI * 8 + Math.sin((x / w) * Math.PI * 2) * 2);
    const i = (y * w + x) * 4; img.data[i] = 128 + a * 40; img.data[i + 1] = 128 + b * 40; img.data[i + 2] = 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}, { srgb: false, repeat: [3, 12] });

/** 招牌：图标 + 中文名，暖暖式金边 */
export function signTex(text, icon, bg = '#fffaf3', fg = '#3a2631') {
  return canvasTex(`sg${text}${icon}${bg}`, 512, 160, (g, w, h) => {
    g.fillStyle = bg; g.beginPath(); g.roundRect(6, 6, w - 12, h - 12, 26); g.fill();
    g.strokeStyle = '#c9a15e'; g.lineWidth = 8; g.stroke();
    g.strokeStyle = '#e8cf9a'; g.lineWidth = 2; g.beginPath(); g.roundRect(20, 20, w - 40, h - 40, 18); g.stroke();
    g.fillStyle = fg; g.font = '64px "ZCOOL XiaoWei","Songti SC",serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText((icon ? icon + ' ' : '') + text, w / 2, h / 2 + 4);
  }, { repeat: [1, 1] });
}
export function clockTex() {
  return canvasTex('clock', 256, 256, (g, w) => {
    g.fillStyle = '#fbf5e8'; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill();
    g.strokeStyle = '#c9a15e'; g.lineWidth = 12; g.stroke();
    g.fillStyle = '#3a2631'; g.font = '28px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    ['XII', 'III', 'VI', 'IX'].forEach((t, i) => { const a = i * Math.PI / 2 - Math.PI / 2; g.fillText(t, 128 + Math.cos(a) * 90, 128 + Math.sin(a) * 90); });
    g.lineCap = 'round'; g.lineWidth = 8; g.beginPath(); g.moveTo(128, 128); g.lineTo(128, 62); g.stroke();
    g.lineWidth = 6; g.beginPath(); g.moveTo(128, 128); g.lineTo(178, 140); g.stroke();
  }, { repeat: [1, 1] });
}
/** 广告柱海报：本周潮流色 + 活动 */
export function posterTex(trend, ev) {
  return canvasTex('poster' + trend.key.id + (ev ? ev.id : ''), 512, 256, (g, w, h) => {
    g.fillStyle = '#f3ead9'; g.fillRect(0, 0, w, h);
    const ps = [
      { bg: trend.color.hex, t1: '本周流行色', t2: trend.color.zh },
      { bg: '#2b1d33', t1: '流行面料', t2: trend.fabric.zh.split('（')[0] },
      { bg: ev ? ev.palette[0] : '#c4587a', t1: ev ? '季节活动' : '流行单品', t2: ev ? ev.zh : trend.item.zh },
      { bg: '#e8dcf6', t1: '流行元素', t2: trend.detail.zh },
    ];
    ps.forEach((p, i) => {
      const x = i * 128 + 8; g.fillStyle = p.bg; g.fillRect(x, 20, 112, 216);
      g.strokeStyle = '#c9a15e'; g.lineWidth = 3; g.strokeRect(x + 6, 26, 100, 204);
      const dark = parseInt(p.bg.slice(1, 3), 16) + parseInt(p.bg.slice(3, 5), 16) + parseInt(p.bg.slice(5, 7), 16) < 380;
      g.fillStyle = dark ? '#fbf3e6' : '#3a2631'; g.textAlign = 'center';
      g.font = '17px "ZCOOL XiaoWei",serif'; g.fillText(p.t1, x + 56, 60);
      g.font = '26px "ZCOOL XiaoWei",serif';
      const t = p.t2; if (t.length > 4) { g.fillText(t.slice(0, 4), x + 56, 130); g.fillText(t.slice(4, 8), x + 56, 164); } else g.fillText(t, x + 56, 140);
      g.font = 'italic 13px serif'; g.fillText('TENDANCE', x + 56, 214);
    });
  }, { repeat: [1, 1] });
}
export function boardNotes() {
  return canvasTex('notes', 256, 160, (g, w, h) => {
    seed = 21; g.fillStyle = '#b88b5a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) { g.fillStyle = 'rgba(60,30,10,.15)'; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
    const cols = ['#fff6dc', '#f6d7e1', '#e8dcf6', '#dcefe9', '#fffaf3'];
    for (let i = 0; i < 9; i++) {
      const x = 12 + (i % 3) * 80 + rnd() * 10, y = 10 + Math.floor(i / 3) * 48 + rnd() * 6;
      g.save(); g.translate(x + 30, y + 20); g.rotate((rnd() - 0.5) * 0.3); g.fillStyle = cols[i % 5]; g.fillRect(-30, -20, 60, 40);
      g.fillStyle = 'rgba(58,38,49,.5)'; for (let k = 0; k < 3; k++) g.fillRect(-22, -10 + k * 9, 30 + rnd() * 14, 2);
      g.fillStyle = '#c4587a'; g.beginPath(); g.arc(0, -17, 3, 0, 7); g.fill(); g.restore();
    }
  }, { repeat: [1, 1] });
}
export function skyTex(top, mid, bot) {
  // 纸雕背景：渐变的卡纸，带一点纸纤维
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, top); gr.addColorStop(0.55, mid); gr.addColorStop(1, bot);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 256);
  seed = 21; for (let i = 0; i < 1600; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(60,40,20,.04)'; g.fillRect(rnd() * 128, rnd() * 256, 1 + rnd() * 2, 1); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function glowTex(color = '255,230,180') {
  return canvasTex('glow' + color, 64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, `rgba(${color},1)`); gr.addColorStop(0.35, `rgba(${color},.45)`); gr.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  }, { repeat: [1, 1] });
}
export function ringTex() {
  return canvasTex('ring', 128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 30, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,240,200,0)'); gr.addColorStop(0.7, 'rgba(255,220,160,.85)'); gr.addColorStop(1, 'rgba(255,220,160,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }, { repeat: [1, 1] });
}
export const snowGround = () => canvasTex('snowg', 256, 256, (g, w, h) => {
  // 冬季：切割垫上撒了一层白色纸屑雪花
  g.drawImage(grass().image, 0, 0, w, h);
  g.fillStyle = 'rgba(244,241,232,.5)'; g.fillRect(0, 0, w, h);
  seed = 7; for (let i = 0; i < 520; i++) { g.fillStyle = rnd() < 0.8 ? 'rgba(255,255,255,.95)' : 'rgba(220,228,236,.9)'; const x = rnd() * w, y = rnd() * h, r = 1 + rnd() * 2.4; g.save(); g.translate(x, y); g.rotate(rnd() * 3); g.fillRect(-r, -r * 0.6, r * 2, r * 1.2); g.restore(); }
}, { repeat: [40, 40] });

/** 纸纤维（乘在所有纸雕材质上） */
export const paperFiber = () => canvasTex('paperFiber', 128, 128, (g, w, h) => {
  seed = 33; g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2200; i++) { const v = 228 + Math.floor(rnd() * 27); g.fillStyle = `rgb(${v},${v - 2},${v - 6})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1); }
}, { repeat: [1, 1] });
