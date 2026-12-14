// 预览图渲染：用独立的小渲染器，把每种面料渲染成“带褶皱的布样”，把每个配件放在布样上拍一张
import * as THREE from 'three';
import { RoomEnvironment } from '../../vendor/RoomEnvironment.js';
import { getFabric, makeFabricMaterial } from './fabrics.js';
import { makeTrimObject, getTrim, EDGE_TRIMS } from './trims.js';

let R = null;
function setup() {
  if (R) return R;
  const size = 160;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.8;
  scene.add(new THREE.HemisphereLight('#fff6ea', '#b89484', 0.4));
  const key = new THREE.DirectionalLight('#fff1e0', 2.4); key.position.set(30, 60, 50); scene.add(key);
  const rim = new THREE.DirectionalLight('#e8b5ff', 1); rim.position.set(-40, 20, -30); scene.add(rim);
  // 起伏布样：24 × 24 cm，两道柔和褶
  const geo = new THREE.PlaneGeometry(24, 24, 90, 90);
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    p.setZ(i, 1.6 * Math.sin(x * 0.45 + y * 0.08) * Math.exp(-((y + 2) ** 2) / 260) + 0.8 * Math.sin(y * 0.35));
    uv.setXY(i, (x + 12) / 10, (y + 12) / 10);
  }
  geo.computeVertexNormals();
  const swatch = new THREE.Mesh(geo, new THREE.MeshStandardMaterial());
  swatch.rotation.x = -1.05; scene.add(swatch);
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshBasicMaterial({ color: '#efe6dc' }));
  backdrop.position.set(0, -10, -12); backdrop.rotation.x = -1.05; scene.add(backdrop);
  const cam = new THREE.PerspectiveCamera(32, 1, 1, 500);
  cam.position.set(0, 26, 22); cam.lookAt(0, 0, 0);
  R = { renderer, scene, swatch, cam, holder: new THREE.Group() };
  scene.add(R.holder);
  return R;
}
const cache = new Map();

export function fabricThumb(id, opts = {}) {
  const key = `f:${id}:${opts.color || ''}:${opts.print || ''}:${opts.accent || ''}`;
  if (cache.has(key)) return cache.get(key);
  const r = setup();
  const fab = getFabric(id);
  const mat = makeFabricMaterial(fab, { color: opts.color || fab.color, print: opts.print || 'solid', accent: opts.accent });
  r.swatch.material = mat; r.swatch.visible = true; r.holder.clear();
  r.renderer.render(r.scene, r.cam);
  const url = r.renderer.domElement.toDataURL('image/jpeg', 0.86);
  cache.set(key, url);
  return url;
}

export function trimThumb(type) {
  const key = 't:' + type;
  if (cache.has(key)) return cache.get(key);
  const r = setup();
  const fab = getFabric('muslin');
  r.swatch.material = makeFabricMaterial(fab, { color: '#e9dfd0' });
  r.holder.clear();
  const def = getTrim(type);
  const o = makeTrimObject({ type, scale: 1 }, '#d9cbb6');
  // 按尺寸缩放到画面
  const box = new THREE.Box3().setFromObject(o), sz = box.getSize(new THREE.Vector3());
  const k = 11 / Math.max(sz.x, sz.y, 1);
  o.scale.multiplyScalar(k);
  o.rotation.x = -1.05 + Math.PI / 2 - Math.PI / 2; // 平贴在布样上
  const pivot = new THREE.Group(); pivot.add(o); pivot.rotation.x = -1.05; pivot.position.set(0, 1.5, 1.2);
  r.holder.add(pivot);
  r.renderer.render(r.scene, r.cam);
  const url = r.renderer.domElement.toDataURL('image/jpeg', 0.86);
  cache.set(key, url);
  return url;
}

/** 沿边装饰的预览：在一块布样边缘画出这条装饰 */
export function edgeThumb(id) {
  const key = 'e:' + id;
  if (cache.has(key)) return cache.get(key);
  const d = EDGE_TRIMS.find(e => e.id === id) || EDGE_TRIMS[0];
  const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d');
  g.fillStyle = '#efe6d8'; g.fillRect(0, 0, 96, 96);
  g.fillStyle = '#e2d6c3'; g.fillRect(0, 0, 96, 58);
  for (let y = 0; y < 58; y += 3) { g.fillStyle = y % 6 ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.04)'; g.fillRect(0, y, 96, 1); }
  const col = d.color, Y = 58;
  g.fillStyle = col; g.strokeStyle = col;
  if (d.kind === 'beads') {
    for (let x = 6; x < 96; x += d.bead === 'crystal' ? 7 : 10) { if (d.bead === 'crystal') { g.save(); g.translate(x, Y - 4); g.rotate(Math.PI / 4); g.fillStyle = '#dfe9ff'; g.fillRect(-3, -3, 6, 6); g.restore(); } else { const gr = g.createRadialGradient(x - 1.5, Y - 6, 1, x, Y - 4, 5); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#d9cfc0'); g.fillStyle = gr; g.beginPath(); g.arc(x, Y - 4, 4.5, 0, Math.PI * 2); g.fill(); } }
  } else if (d.kind === 'ruffle') {
    g.beginPath(); g.moveTo(0, Y); for (let x = 0; x <= 96; x += 2) g.lineTo(x, Y + 22 + Math.sin(x / 6) * 6); g.lineTo(96, Y); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.12)'; for (let x = 6; x < 96; x += 12) { g.beginPath(); g.moveTo(x, Y); g.lineTo(x + 2, Y + 24); g.stroke(); }
  } else if (d.tex === 'fringe') { g.fillRect(0, Y, 96, 4); for (let x = 1; x < 96; x += 3) g.fillRect(x, Y + 3, 1.4, 30); }
  else if (d.tex === 'lace') { g.fillRect(0, Y, 96, 5); for (let x = 0; x < 96; x += 16) { g.beginPath(); g.arc(x + 8, Y + 5, 8, 0, Math.PI); g.fill(); } g.globalCompositeOperation = 'destination-out'; for (let x = 0; x < 96; x += 16) { g.beginPath(); g.arc(x + 8, Y + 8, 3, 0, Math.PI * 2); g.fill(); } g.globalCompositeOperation = 'source-over'; }
  else if (d.tex === 'picot') { g.fillRect(0, Y, 96, 3); for (let x = 0; x < 96; x += 6) { g.beginPath(); g.arc(x + 3, Y + 4, 3, 0, Math.PI * 2); g.fill(); } }
  else {
    const h = Math.abs(d.w) * 4; const top = d.w < 0 ? Y - h : Y;
    g.fillRect(0, top, 96, Math.max(4, h));
    if (d.tex === 'rib' || d.tex === 'grosgrain') { g.fillStyle = 'rgba(0,0,0,.14)'; for (let x = 0; x < 96; x += d.tex === 'rib' ? 5 : 2) g.fillRect(x, top, 1, Math.max(4, h)); }
    if (d.mat === 'sheen') { const gr = g.createLinearGradient(0, top, 0, top + h); gr.addColorStop(0, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, top, 96, Math.max(4, h)); }
  }
  const url = c.toDataURL('image/png');
  cache.set(key, url);
  return url;
}
