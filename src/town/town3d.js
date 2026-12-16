import { maxPixelRatio } from '../ui/device.js';
// 3D 小镇：12 个可进入的地点、昼夜光照、季节装饰、行人与小火车。点击建筑或名牌进入。
import * as THREE from 'three';
import { OrbitControls } from '../../vendor/OrbitControls.js';
import { paperFiber, snowGround, plaster, shingles, stripes, cobble, grass, planks, water, signTex, clockTex, posterTex, boardNotes, skyTex, glowTex, ringTex, shade } from './textures.js';

export const LOCATIONS = {
  studio: ['我的工作室', 'Atelier', '打版、换面料、加配件、看 3D 垂坠'],
  mall: ['时尚商城', 'Grand Magasin', '买面料、服型纸样、配饰和染料'],
  runway: ['时装周秀场', 'Fashion Week', '限时主题赛 · 评委打分 · 走秀'],
  academy: ['设计学院', 'Académie', '9 个教学关卡，学打版技巧'],
  commission: ['委托中心', 'Commissions', '顾客在这里留下订单'],
  dye: ['染坊', 'Teinturerie', '用两种染料调出新颜色'],
  gallery: ['展览馆', 'Galerie', '作品衣橱、杂志封面与成就徽章'],
  cafe: ['咖啡馆', 'Café', '每日奖励与打版小贴士'],
  station: ['旅行车站', 'Gare', '去苏州、巴黎、京都、意大利采购特产面料'],
  boutique: ['品牌精品店', 'Boutique', '创立品牌、发布系列、布置橱窗'],
  photo: ['摄影棚', 'Studio Photo', '给作品拍杂志封面和海报'],
  kiosk: ['潮流公告', 'Tendances', '本周流行与季节活动'],
  school: ['工艺学堂', "École d'Atelier", '做工小游戏练习场 · 教学关 · 每日一题 · 立裁课程'],
};

const TOPS = {studio: 16, mall: 21.5, runway: 18.5, academy: 27, commission: 10.5, dye: 12.5, gallery: 15.5, cafe: 11, boutique: 11.5, photo: 12, station: 11.5, kiosk: 8.5, school: 14};
// ---------- 几何与材质工具 ----------
const gcache = new Map();
function rboxGeo(w, h, d, b = 0.18) {
  const key = [w, h, d, b].map(v => v.toFixed(2)).join();
  if (gcache.has(key)) return gcache.get(key);
  b = Math.min(b, w / 4, h / 4, d / 4);
  const s = new THREE.Shape(), x = w / 2 - b, y = h / 2 - b;
  s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, d - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 3 });
  g.translate(0, 0, -(d - 2 * b) / 2);
  gcache.set(key, g);
  return g;
}
const mcache = new Map();
// 纸雕小镇：所有颜色归到几种卡纸色上（粉笔白、马尼拉、牛皮、墨蓝、裁缝红、香槟、灰绿、雾蓝、浅杏）
const PAPERS = ['#f3eee2', '#ead9b5', '#cfae7d', '#3b4a68', '#b8453d', '#e2cc9f', '#9fb59a', '#9fb3c8', '#e8c9b8', '#6d5a46'];
const hex2rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
function toPaper(color) {
  if (typeof color !== 'string' || color[0] !== '#' || color.length !== 7) return color;
  const c = hex2rgb(color); let best = PAPERS[0], bd = 1e9;
  for (const p of PAPERS) { const q = hex2rgb(p); const d = (c[0] - q[0]) ** 2 * 0.3 + (c[1] - q[1]) ** 2 * 0.59 + (c[2] - q[2]) ** 2 * 0.11; if (d < bd) { bd = d; best = p; } }
  return best;
}
function M(color, o = {}) {
  const key = color + JSON.stringify(o, (k, v) => (v && v.isTexture ? v.uuid : v));
  if (mcache.has(key)) return mcache.get(key);
  const metal = (o.metalness || 0) > 0.5;
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, ...o });
  // 卡纸：哑光、无金属感；金属件变成香槟色烫金纸
  m.color.set(metal ? '#e2cc9f' : toPaper(color)); m.roughness = metal ? 0.45 : 1; m.metalness = metal ? 0.35 : 0;
  if (!m.map) m.map = paperFiber();
  mcache.set(key, m);
  return m;
}
const texM = (tex, rep, o = {}) => { const t = tex.clone(); t.needsUpdate = true; t.repeat.set(rep[0], rep[1]); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, ...o }); };
const GOLD = () => M('#d6b06a', { metalness: 0.85, roughness: 0.28 });
function mesh(geo, mat, x = 0, y = 0, z = 0, cast = true) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; return m;
}
const box = (w, h, d, mat, x, y, z, b = 0.15) => mesh(rboxGeo(w, h, d, b), mat, x, y, z);

export class Town3D {
  constructor(el, labelsEl, { onEnter, onHover }) {
    this.el = el; this.labelsEl = labelsEl; this.onEnter = onEnter; this.onHover = onHover;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true });
    r.setPixelRatio(Math.min(Math.min(1.75, maxPixelRatio), window.devicePixelRatio || 1));
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(r.domElement);
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog('#eadfc8', 170, 340);
    this.camera = new THREE.PerspectiveCamera(34, 1, 1, 900);
    this.controls = new OrbitControls(this.camera, r.domElement);
    Object.assign(this.controls, { enableDamping: true, minDistance: 45, maxDistance: 260, minPolarAngle: 0.45, maxPolarAngle: 1.18, screenSpacePanning: false, rotateSpeed: 0.6 });
    this.controls.addEventListener('start', () => { this._userMoved = true; });
    this.locs = {}; this.hits = []; this.anim = []; this.windows = []; this.lamps = []; this.roofSlabs = []; this.walkers = [];
    this.glassMat = new THREE.MeshStandardMaterial({ color: '#a9cbe0', roughness: 0.12, metalness: 0.35, emissive: '#ffcf87', emissiveIntensity: 0 });
    this.bulbMat = new THREE.MeshStandardMaterial({ color: '#fff3d0', emissive: '#ffd98a', emissiveIntensity: 0.3 });
    this._lights(); this._ground(); this._river(); this._plaza(); this._buildings(); this._roads(); this._nature(); this._people(); this._clouds();
    this._paperEdges();
    this._pick();
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el);
    this.resize(); this.home();
    this.time = 0; this.running = false;
  }

  // ---------------- 纸雕：每个房子、树、人物的折边都画上墨蓝虚线（像剪下来的纸样） ----------------
  _paperEdges() {
    const mat = new THREE.LineDashedMaterial({ color: '#26324a', dashSize: 0.75, gapSize: 0.5, transparent: true, opacity: 0.7, fog: true });
    const ecache = new Map(), skip = new Set([this.groundMesh]);
    const targets = [];
    this.scene.traverse(o => {
      if (!o.isMesh || skip.has(o) || o.userData.noEdge) return;
      const m = o.material; if (!m || Array.isArray(m) || m.transparent || !m.isMeshStandardMaterial) return;
      const g = o.geometry; if (!g || !g.attributes.position || g.attributes.position.count > 6000) return;
      g.computeBoundingSphere(); if (g.boundingSphere.radius * Math.max(o.scale.x, o.scale.y, o.scale.z) > 60) return;
      targets.push(o);
    });
    for (const o of targets) {
      let eg = ecache.get(o.geometry.uuid);
      if (!eg) { eg = new THREE.EdgesGeometry(o.geometry, 32); ecache.set(o.geometry.uuid, eg); }
      const l = new THREE.LineSegments(eg, mat); l.computeLineDistances(); l.raycast = () => {}; o.add(l);
    }
  }

  // ---------------- 光照与天空 ----------------
  _lights() {
    const s = this.scene;
    this.hemi = new THREE.HemisphereLight('#fff3e6', '#a7b88a', 0.9); s.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight('#fff0dc', 2.6);
    sun.position.set(-70, 110, 60); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -95, right: 95, top: 80, bottom: -80, near: 20, far: 330 });
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.4; sun.shadow.radius = 3;
    s.add(sun, sun.target);
    this.fillL = new THREE.DirectionalLight('#ffd6e8', 0.5); this.fillL.position.set(80, 40, 90); s.add(this.fillL);
    // 夜晚星空
    const n = 400, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, e = 0.25 + Math.random() * 1.1; pos.set([Math.cos(a) * Math.cos(e) * 400, Math.sin(e) * 400, Math.sin(a) * Math.cos(e) * 400], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ size: 2.2, color: '#fff8e6', map: glowTex('255,250,230'), transparent: true, depthWrite: false, fog: false, sizeAttenuation: false }));
    this.stars.visible = false; s.add(this.stars);
  }
  /** mode: day | dusk | night */
  setTimeOfDay(mode) {
    this.tod = mode;
    const P = {
      day: { sky: ['#b9cbd8', '#e6e2d4', '#efe3c9'], sun: ['#fff4e2', 2.4, [-70, 110, 60]], hemi: ['#fff6ea', '#b8a27a', 1.0], fill: 0.45, exp: 1.0, win: 0, bulb: 0.3, lamp: 0, fog: '#eadfc8' },
      dusk: { sky: ['#6f6aa8', '#f0a8a0', '#ffd8a8'], sun: ['#ffb27a', 2.0, [-110, 34, 40]], hemi: ['#ffd2b8', '#8a7a8a', 0.7], fill: 0.6, exp: 1.0, win: 0.8, bulb: 1.4, lamp: 40, fog: '#f3c7ae' },
      night: { sky: ['#0d1230', '#2b2a55', '#4d3c66'], sun: ['#9db4ff', 0.7, [60, 120, -40]], hemi: ['#5a6aa8', '#2a2238', 0.55], fill: 0.35, exp: 1.15, win: 1.6, bulb: 2.4, lamp: 90, fog: '#2e2a4a' },
    }[mode];
    this.scene.background = skyTex(...P.sky);
    this.scene.fog.color.set(P.fog);
    this.sun.color.set(P.sun[0]); this.sun.intensity = P.sun[1]; this.sun.position.set(...P.sun[2]);
    this.hemi.color.set(P.hemi[0]); this.hemi.groundColor.set(P.hemi[1]); this.hemi.intensity = P.hemi[2];
    this.fillL.intensity = P.fill; this.renderer.toneMappingExposure = P.exp;
    this.glassMat.emissiveIntensity = P.win; this.bulbMat.emissiveIntensity = P.bulb;
    for (const l of this.lamps) l.intensity = P.lamp;
    this.stars.visible = mode === 'night';
    if (this.beams) this.beams.forEach(b => b.material.opacity = mode === 'day' ? 0.08 : 0.22);
    this.dirty = true;
  }

  // ---------------- 地面、河流、广场 ----------------
  _ground() {
    const g = new THREE.Mesh(new THREE.CircleGeometry(340, 64), new THREE.MeshStandardMaterial({ map: grass(), roughness: 1, color: '#ffffff' }));
    g.rotation.x = -Math.PI / 2; g.receiveShadow = true; this.scene.add(g); this.groundMesh = g;
    const hm = new THREE.MeshStandardMaterial({ color: '#cfae7d', roughness: 1, flatShading: true, map: paperFiber() });
    this.hillMat = hm;
    for (let i = 0; i < 14; i++) { const a = -Math.PI * 0.95 + i * 0.15, r = 175 + (i % 3) * 18; const h = mesh(new THREE.IcosahedronGeometry(30 + (i % 4) * 8, 1), hm, Math.cos(a) * r, -8, Math.sin(a) * r, false); h.scale.y = 0.45 + (i % 3) * 0.12; this.scene.add(h); }
  }
  _ribbon(pts, width, mat, y = 0.03, segs = 80) {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1])));
    const P = curve.getSpacedPoints(segs), pos = [], uv = [], idx = [];
    let acc = 0;
    for (let i = 0; i < P.length; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
      const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
      if (i) acc += P[i].distanceTo(P[i - 1]);
      pos.push(P[i].x + nx * width / 2, y, P[i].z + nz * width / 2, P[i].x - nx * width / 2, y, P[i].z - nz * width / 2);
      uv.push(0, acc / width, 1, acc / width);
      if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; this.scene.add(m);
    return { mesh: m, curve, points: P };
  }
  _river() {
    const path = [[54, -200], [50, -80], [58, -40], [51, 0], [56, 40], [49, 90], [55, 200]];
    this._ribbon(path, 17, new THREE.MeshStandardMaterial({ color: '#d9c6a4', roughness: 1 }), 0.02, 120);
    const wt = water(); wt.repeat.set(2, 30);
    this.waterMat = new THREE.MeshStandardMaterial({ color: '#8fb0cc', roughness: 0.6, metalness: 0, normalMap: wt, normalScale: new THREE.Vector2(0.25, 0.25), transparent: true, opacity: 0.96 });
    this.river = this._ribbon(path, 12, this.waterMat, 0.06, 120);
    // 拱桥
    const br = new THREE.Group(); br.position.set(51, 0, -6);
    const stone = M('#e9dcc6'), rail = M('#fbf5e8');
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(22, 22, 6, 48, 1, false, -0.4, 0.8), stone);
    deck.rotation.set(-Math.PI / 2, 0, 0);
    deck.position.y = -19.6; deck.castShadow = true; deck.receiveShadow = true;
    br.add(deck);
    for (const z of [-3, 3]) {
      const arc = []; for (let i = -8; i <= 8; i++) { const x = i * 1.05; arc.push(new THREE.Vector3(x, Math.sqrt(22 * 22 - x * x) - 19.6 + 1.3, z)); }
      br.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arc), 40, 0.16, 6), rail));
      for (let i = -8; i <= 8; i += 2) { const x = i * 1.05; br.add(mesh(new THREE.CylinderGeometry(0.15, 0.15, 1.3, 8), rail, x, Math.sqrt(22 * 22 - x * x) - 19.6 + 0.65, z)); }
    }
    br.rotation.y = 0; this.scene.add(br);
  }
  _plaza() {
    const s = this.scene;
    const cb = cobble('#ead9bf'); cb.repeat.set(5, 5);
    const pl = new THREE.Mesh(new THREE.CircleGeometry(17, 64), new THREE.MeshStandardMaterial({ map: cb, roughness: 0.95 }));
    pl.rotation.x = -Math.PI / 2; pl.position.y = 0.05; pl.receiveShadow = true; s.add(pl);
    const rim = new THREE.Mesh(new THREE.RingGeometry(16.6, 17.6, 64), M('#c9b394')); rim.rotation.x = -Math.PI / 2; rim.position.y = 0.06; s.add(rim);
    // 喷泉
    const f = new THREE.Group(); s.add(f);
    const stone = M('#f1e7d6', { roughness: 0.6 });
    const basin = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [5.2, 0], [5.6, 0.4], [5.6, 1.2], [5.1, 1.3], [4.9, 0.5], [0, 0.5]].map(p => new THREE.Vector2(p[0], p[1])), 48), stone);
    basin.castShadow = basin.receiveShadow = true; f.add(basin);
    const wtr = new THREE.Mesh(new THREE.CircleGeometry(4.95, 48), this.waterMat); wtr.rotation.x = -Math.PI / 2; wtr.position.y = 1.0; f.add(wtr);
    const col = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.9, 0], [0.6, 1.5], [0.5, 2.6], [1.8, 2.8], [1.9, 3.1], [0.4, 3.2], [0.35, 4.4], [0.9, 4.6], [0, 4.9]].map(p => new THREE.Vector2(p[0], p[1])), 32), stone);
    col.position.y = 0.5; col.castShadow = true; f.add(col);
    const pts = 160, pp = new Float32Array(pts * 3), seeds = new Float32Array(pts);
    for (let i = 0; i < pts; i++) seeds[i] = Math.random();
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
    const spray = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.38, color: '#e9f6ff', transparent: true, opacity: 0.85, depthWrite: false }));
    f.add(spray);
    this.anim.push(t => {
      for (let i = 0; i < pts; i++) {
        const ph = (t * 0.6 + seeds[i]) % 1, a = seeds[i] * Math.PI * 2 * 7, r = ph * 3.4;
        pp[i * 3] = Math.cos(a) * r; pp[i * 3 + 2] = Math.sin(a) * r; pp[i * 3 + 1] = 5.4 + ph * 3.2 - ph * ph * 7.4;
      }
      pg.attributes.position.needsUpdate = true;
    });
    // 长椅与花坛
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + Math.PI / 4, b = new THREE.Group(); b.position.set(Math.cos(a) * 11, 0, Math.sin(a) * 11); b.rotation.y = -a - Math.PI / 2;
      b.add(box(3.4, 0.25, 1, M('#a8714a'), 0, 0.9, 0, 0.08), box(3.4, 0.9, 0.2, M('#a8714a'), 0, 1.5, -0.45, 0.08), box(0.2, 0.9, 0.9, M('#3a3433'), -1.4, 0.45, 0), box(0.2, 0.9, 0.9, M('#3a3433'), 1.4, 0.45, 0));
      s.add(b);
    }
  }

  // ---------------- 建筑 ----------------
  _place(id, g, x, z, face = null, size = 10) {
    const dx = -x, dz = -z, L = Math.hypot(dx, dz) || 1;
    const fx = dx / L * 0.4, fz = dz / L * 0.4 + 1, ang = face !== null ? face : Math.atan2(fx, fz);
    g.position.set(x, 0, z); g.rotation.y = ang;
    g.traverse(o => { if (o.isMesh) o.userData.loc = id; });
    const hit = new THREE.Mesh(new THREE.BoxGeometry(size * 1.3, g.userData.h || 14, size * 1.1), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = (g.userData.h || 14) / 2; hit.userData.loc = id; g.add(hit); this.hits.push(hit);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(size * 0.95, 48), new THREE.MeshBasicMaterial({ map: ringTex(), transparent: true, depthWrite: false, opacity: 0 }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.12; g.add(glow);
    this.scene.add(g);
    const front = new THREE.Vector3(Math.sin(ang), 0, Math.cos(ang));
    this.locs[id] = { g, glow, anchor: new THREE.Vector3(x, TOPS[id] || (g.userData.h || 14), z), front, pos: new THREE.Vector2(x, z), size, hover: 0 };
    return g;
  }
  _gable(g, w, d, h, rh, color, over = 0.8) {
    const run = d / 2 + over, slope = rh / (d / 2), drop = over * slope;
    const R = new THREE.Vector2(0, h + rh), E = new THREE.Vector2(run, h - drop);
    const L = R.distanceTo(E), ang = Math.atan2(rh + drop, run);
    const tex = shingles(color);
    const mat = texM(tex, [(w + 2 * over) / 2.2, L / 1.5], { roughness: 0.75 });
    for (const s of [1, -1]) {
      const slab = mesh(new THREE.BoxGeometry(w + 2 * over, 0.5, L), mat, 0, (R.y + E.y) / 2, s * run / 2);
      slab.rotation.x = s * ang; g.add(slab);
      this.roofSlabs.push({ g, w: w + 2 * over, L, y: (R.y + E.y) / 2, z: s * run / 2, rx: s * ang });
    }
    const tri = new THREE.Shape(); tri.moveTo(-d / 2, 0); tri.lineTo(d / 2, 0); tri.lineTo(0, rh); tri.closePath();
    const wallMat = g.userData.wallMat;
    for (const s of [1, -1]) { const t = mesh(new THREE.ExtrudeGeometry(tri, { depth: 0.2, bevelEnabled: false }), wallMat, s * (w / 2 - 0.1), h, 0); t.rotation.y = Math.PI / 2; g.add(t); }
    const ridge = mesh(new THREE.CylinderGeometry(0.35, 0.35, w + 2 * over + 0.2, 10), M(shade(color, -0.3)), 0, h + rh + 0.15, 0); ridge.rotation.z = Math.PI / 2; g.add(ridge);
  }
  _walls(g, w, h, d, color, b = 0.35) {
    const mat = texM(plaster(color), [w / 6, h / 6]); g.userData.wallMat = mat;
    const m = box(w, h, d, mat, 0, h / 2, 0, b); g.add(m); return m;
  }
  _window(g, x, y, z, w = 1.8, h = 2.4, { arch = false, shutters = null, box: fb = null, frame = '#fffaf3', rot = 0 } = {}) {
    const win = new THREE.Group(); win.position.set(x, y, z); win.rotation.y = rot;
    const fm = M(frame);
    if (arch) {
      const s = new THREE.Shape(); s.moveTo(-w / 2, -h / 2); s.lineTo(w / 2, -h / 2); s.lineTo(w / 2, h / 2 - w / 2); s.absarc(0, h / 2 - w / 2, w / 2, 0, Math.PI, false); s.closePath();
      const outer = new THREE.Shape(); const W = w + 0.5, H = h + 0.5; outer.moveTo(-W / 2, -H / 2); outer.lineTo(W / 2, -H / 2); outer.lineTo(W / 2, H / 2 - W / 2); outer.absarc(0, H / 2 - W / 2, W / 2, 0, Math.PI, false); outer.closePath();
      const fr = mesh(new THREE.ExtrudeGeometry(outer, { depth: 0.2, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 }), fm); win.add(fr);
      const gl = mesh(new THREE.ShapeGeometry(s), this.glassMat, 0, 0, 0.27, false); win.add(gl);
    } else {
      win.add(box(w + 0.45, h + 0.45, 0.25, fm, 0, 0, 0.05, 0.08));
      win.add(mesh(new THREE.PlaneGeometry(w, h), this.glassMat, 0, 0, 0.19, false));
    }
    win.add(box(0.12, h, 0.12, fm, 0, 0, 0.24, 0.03), box(w, 0.12, 0.12, fm, 0, arch ? -0.1 : 0, 0.24, 0.03));
    win.add(box(w + 0.7, 0.18, 0.5, fm, 0, -h / 2 - 0.25, 0.25, 0.05));
    if (shutters) for (const s of [-1, 1]) { const sh = box(w / 2 + 0.1, h + 0.2, 0.12, M(shutters), s * (w * 0.75 + 0.35), 0, 0.12, 0.05); win.add(sh); for (let k = -2; k <= 2; k++) win.add(box(w / 2 - 0.15, 0.06, 0.08, M(shade(shutters, -0.2)), s * (w * 0.75 + 0.35), k * h / 6, 0.2, 0.02)); }
    if (fb) {
      win.add(box(w + 0.5, 0.5, 0.6, M(fb), 0, -h / 2 - 0.6, 0.45, 0.08));
      const fl = new THREE.SphereGeometry(0.22, 8, 6);
      for (let i = 0; i < 7; i++) { const c = ['#f08cab', '#fff6f0', '#f6d36b', '#c4587a', '#b9a8d6'][i % 5]; win.add(mesh(fl, M(c), -w / 2 + i * w / 6, -h / 2 - 0.25 + (i % 2) * 0.12, 0.5 + (i % 3) * 0.08, false)); }
      for (let i = 0; i < 4; i++) win.add(mesh(new THREE.SphereGeometry(0.28, 8, 6), M('#7fa977'), -w / 2 + 0.2 + i * w / 3, -h / 2 - 0.4, 0.62, false));
    }
    g.add(win); return win;
  }
  _door(g, x, z, { w = 2, h = 3.4, color = '#7a4b3a', steps = true, rot = 0 } = {}) {
    const d = new THREE.Group(); d.position.set(x, 0, z); d.rotation.y = rot;
    const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2); s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); s.closePath();
    const o = new THREE.Shape(); const W = w + 0.5; o.moveTo(-W / 2, 0); o.lineTo(W / 2, 0); o.lineTo(W / 2, h + 0.25 - W / 2); o.absarc(0, h + 0.25 - W / 2, W / 2, 0, Math.PI, false); o.closePath();
    d.add(mesh(new THREE.ExtrudeGeometry(o, { depth: 0.15, bevelEnabled: false }), M('#fffaf3'), 0, steps ? 0.4 : 0, 0));
    const dm = mesh(new THREE.ExtrudeGeometry(s, { depth: 0.25, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 }), M(color, { roughness: 0.6 }), 0, steps ? 0.4 : 0, 0.05); d.add(dm);
    d.add(mesh(new THREE.SphereGeometry(0.13, 10, 8), GOLD(), w / 4, (steps ? 0.4 : 0) + h * 0.45, 0.4));
    if (steps) { d.add(box(w + 1.6, 0.4, 1.4, M('#e9dcc6'), 0, 0.2, 0.6, 0.06)); }
    g.add(d); return d;
  }
  _awning(g, x, y, z, w, a, b, depth = 1.8) {
    const aw = new THREE.Group(); aw.position.set(x, y, z);
    const mat = texM(stripes(a, b), [w / 3, 1], { side: THREE.DoubleSide, roughness: 0.9 });
    const slab = mesh(new THREE.BoxGeometry(w, 0.08, depth), mat, 0, -depth * 0.28, depth / 2); slab.rotation.x = 0.55; aw.add(slab);
    const s = new THREE.Shape(); const n = Math.max(3, Math.round(w / 0.9)), sw = w / n;
    s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, -0.3);
    for (let i = n - 1; i >= 0; i--) s.absarc(-w / 2 + sw * (i + 0.5), -0.3, sw / 2, 0, Math.PI, true);
    s.closePath();
    const val = mesh(new THREE.ShapeGeometry(s), mat, 0, -depth * 0.52, depth * 0.86, false); aw.add(val);
    g.add(aw); return aw;
  }
  _sign(g, x, y, z, text, icon, { w = 4.2, bg, fg, hang = false, rot = 0 } = {}) {
    const s = new THREE.Group(); s.position.set(x, y, z); s.rotation.y = rot;
    const board = mesh(new THREE.BoxGeometry(w, w * 0.31, 0.18), [M('#c9a15e'), M('#c9a15e'), M('#c9a15e'), M('#c9a15e'), new THREE.MeshStandardMaterial({ map: signTex(text, icon, bg, fg), roughness: 0.6 }), M('#c9a15e')]);
    s.add(board);
    if (hang) { s.add(box(0.12, 0.12, 2, M('#3a3433'), 0, w * 0.31 / 2 + 0.5, -0.9, 0.03)); board.position.z = 0.2; }
    g.add(s); return s;
  }
  _chimney(g, x, y, z) {
    g.add(box(1.1, 3, 1.1, M('#b5735a'), x, y, z, 0.08), box(1.4, 0.35, 1.4, M('#8e5a46'), x, y + 1.6, z, 0.06));
    const puffs = [];
    for (let i = 0; i < 4; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, depthWrite: false })); g.add(p); puffs.push(p); }
    this.anim.push(t => puffs.forEach((p, i) => { const ph = (t * 0.25 + i / 4) % 1; p.position.set(x + ph * 1.2, y + 2 + ph * 6, z); p.scale.setScalar(0.6 + ph * 1.6); p.material.opacity = 0.55 * (1 - ph); }));
  }
  _flowers(g, x, z, w, d = 1.2) {
    g.add(box(w, 0.5, d, M('#8a6044'), x, 0.25, z, 0.1));
    const geo = new THREE.SphereGeometry(0.3, 8, 6), cols = ['#f08cab', '#fff6f0', '#f6d36b', '#c4587a', '#b9a8d6', '#ec8a72'];
    const n = Math.round(w * 2.2);
    for (let i = 0; i < n; i++) g.add(mesh(geo, M(cols[(i * 7) % cols.length]), x - w / 2 + 0.3 + (i / n) * (w - 0.6), 0.75 + (i % 3) * 0.12, z + ((i % 2) - 0.5) * 0.4, false));
    for (let i = 0; i < n / 2; i++) g.add(mesh(new THREE.SphereGeometry(0.36, 8, 6), M('#86b07a'), x - w / 2 + 0.5 + i * 2 * (w - 1) / n, 0.6, z, false));
  }
  _mannequin(g, x, z, color = '#efe4d0', s = 1) {
    const m = new THREE.Group(); m.position.set(x, 0, z); m.scale.setScalar(s);
    const prof = [[0, 0], [0.75, 0], [0.75, 0.12], [0.1, 0.2], [0.1, 1.6], [0.55, 1.7], [0.75, 2.5], [0.55, 3.1], [0.72, 3.7], [0.62, 4.1], [0.25, 4.3], [0.2, 4.6], [0, 4.6]];
    m.add(mesh(new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0], p[1])), 24), M(color, { roughness: 0.7 })));
    const dress = mesh(new THREE.CylinderGeometry(0.66, 1.25, 2.1, 24, 1, true), M(color === '#efe4d0' ? '#f08cab' : color, { side: THREE.DoubleSide, roughness: 0.5 }), 0, 2.2, 0);
    m.add(dress); g.add(m); return m;
  }

  _buildings() {
    const ST = this;
    // 我的工作室：粉色半木结构小屋 + 橱窗里的人台
    {
      const g = new THREE.Group(); g.userData.h = 17;
      this._walls(g, 13, 9.5, 9, '#f6d3d9');
      const tim = M('#6e4a3a');
      for (const x of [-6.2, -2.2, 2.2, 6.2]) g.add(box(0.35, 4.6, 0.25, tim, x, 7.2, 4.55, 0.05));
      g.add(box(13, 0.35, 0.3, tim, 0, 4.85, 4.55, 0.05), box(13, 0.35, 0.3, tim, 0, 9.4, 4.55, 0.05));
      for (const s of [-1, 1]) { const d = box(0.3, 5.6, 0.22, tim, s * 4.2, 7.1, 4.56, 0.04); d.rotation.z = s * 0.62; g.add(d); }
      this._gable(g, 13, 9, 9.5, 5.4, '#7b3f5e');
      this._chimney(g, 4, 14, -1.5);
      // 橱窗
      g.add(box(6.2, 3.8, 0.4, M('#fffaf3'), -2.8, 2.5, 4.55, 0.1)); g.add(mesh(new THREE.PlaneGeometry(5.6, 3.2), this.glassMat, -2.8, 2.5, 4.78, false));
      this._mannequin(g, -2.8, 3.4, '#efe4d0', 0.62);
      this._awning(g, -2.8, 4.9, 4.6, 7, '#f08cab', '#fffaf3');
      this._door(g, 3.6, 4.5, { color: '#7d63b8' });
      this._window(g, -4.2, 7.2, 4.55, 1.8, 2.2, { shutters: '#9a7cc8', box: '#8a6044' });
      this._window(g, 0, 7.2, 4.55, 1.8, 2.2, { shutters: '#9a7cc8', box: '#8a6044' });
      this._window(g, 4.2, 7.2, 4.55, 1.8, 2.2, { shutters: '#9a7cc8', box: '#8a6044' });
      this._sign(g, 8, 6.2, 5.6, '工作室', '✂', { w: 3.4, hang: true, rot: -Math.PI / 2 }).rotation.y = Math.PI / 2;
      this._flowers(g, -2.8, 6.2, 6);
      this._place('studio', g, -32, 14, null, 11);
    }
    // 时尚商城：奶油色三层百货 + 双斜坡屋顶 + 圆顶转角塔
    {
      const g = new THREE.Group(); g.userData.h = 24;
      this._walls(g, 22, 13, 12, '#f4e7d3');
      g.add(box(22.6, 0.8, 12.6, M('#e3cfae'), 0, 13.2, 0, 0.2), box(22.6, 0.6, 12.6, M('#e3cfae'), 0, 4.6, 0, 0.15));
      const man = mesh(new THREE.CylinderGeometry(1, 1.4, 4.2, 4, 1).rotateY(Math.PI / 4), texM(shingles('#3f7b7a'), [6, 2]), 0, 15.6, 0); man.scale.set(11.2, 1, 6); man.castShadow = true; g.add(man);
      g.add(box(16, 0.6, 3, M('#2d5a59'), 0, 17.9, 0, 0.1));
      for (const x of [-7.5, -2.5, 2.5, 7.5]) { const dm = new THREE.Group(); dm.position.set(x, 15.4, 4.4); dm.rotation.x = -0.45; dm.add(box(2.2, 2.4, 1.4, M('#f4e7d3'), 0, 0, 0, 0.1)); dm.add(mesh(new THREE.PlaneGeometry(1.4, 1.5), this.glassMat, 0, 0, 0.72, false)); const rf = mesh(new THREE.ConeGeometry(1.7, 1.2, 4), M('#2d5a59'), 0, 1.8, 0); rf.rotation.y = Math.PI / 4; dm.add(rf); g.add(dm); }
      for (const x of [-8, -2.7, 2.7, 8]) { this._window(g, x, 2.6, 6, 3.6, 3.8, { arch: true, frame: '#fbf5e8' }); }
      for (const x of [-8, -2.7, 2.7, 8]) for (const y of [7, 10.6]) this._window(g, x, y, 6, 1.8, 2.4, { arch: y > 8, frame: '#fbf5e8', box: y < 8 ? '#2d5a59' : null });
      this._awning(g, -5.3, 5, 6.1, 9.2, '#3f7b7a', '#fffaf3'); this._awning(g, 5.3, 5, 6.1, 9.2, '#3f7b7a', '#fffaf3');
      this._sign(g, 0, 5.1, 6.6, '时尚商城', '❦', { w: 6.4 });
      this._door(g, 0, 6, { w: 2.6, h: 3.6, color: '#2d5a59' });
      // 转角塔
      const tw = new THREE.Group(); tw.position.set(11, 0, 5.4);
      tw.add(mesh(new THREE.CylinderGeometry(2.6, 2.6, 16, 24), texM(plaster('#f4e7d3'), [3, 3]), 0, 8, 0));
      tw.add(mesh(new THREE.SphereGeometry(2.9, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), GOLD(), 0, 16, 0));
      tw.add(mesh(new THREE.CylinderGeometry(0.08, 0.08, 3, 6), M('#3a3433'), 0, 20, 0));
      const flag = mesh(new THREE.PlaneGeometry(2, 1.2, 8, 1), M('#c4587a', { side: THREE.DoubleSide }), 1, 20.8, 0, false); tw.add(flag);
      this.anim.push(t => { const p = flag.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 1; p.setZ(i, Math.sin(t * 4 + x * 2) * 0.18 * x); } p.needsUpdate = true; });
      for (const a of [0.3, 1.2, -0.6]) this._window(tw, Math.sin(a) * 2.6, 9, Math.cos(a) * 2.6, 1.2, 2, { arch: true, rot: a });
      g.add(tw);
      this._place('mall', g, -24, -30, null, 14);
    }
    // 时装周秀场：拱顶大厅 + 灯泡跑马灯 + 红毯 + 探照灯
    {
      const g = new THREE.Group(); g.userData.h = 20;
      this._walls(g, 26, 10, 14, '#5b3a63');
      const vault = mesh(new THREE.CylinderGeometry(7.4, 7.4, 26.4, 40, 1, false, 0, Math.PI), M('#2f2138', { roughness: 0.5, metalness: 0.2 }), 0, 10, 0);
      vault.rotation.z = Math.PI / 2; vault.scale.set(1, 1, 0.85); g.add(vault);
      for (let k = -5; k <= 5; k++) { const rib = mesh(new THREE.TorusGeometry(7.5, 0.16, 6, 40, Math.PI), GOLD(), k * 2.5, 10, 0); rib.rotation.y = Math.PI / 2; rib.scale.set(0.85, 1, 1); g.add(rib); }
      // 正门立面
      g.add(box(14, 13, 1, M('#e8dcf6'), 0, 6.5, 7.2, 0.3));
      const arch = new THREE.Shape(); arch.moveTo(-4, 0); arch.lineTo(4, 0); arch.lineTo(4, 6); arch.absarc(0, 6, 4, 0, Math.PI, false); arch.closePath();
      g.add(mesh(new THREE.ShapeGeometry(arch), M('#1a1220', { emissive: '#3a1f40', emissiveIntensity: 0.6 }), 0, 0.01, 7.75, false));
      const mq = box(12, 2.6, 0.6, M('#2b1d33'), 0, 11.3, 7.9, 0.15); g.add(mq);
      this._sign(g, 0, 11.3, 8.25, '时装周', '✦', { w: 7, bg: '#2b1d33', fg: '#f3cf6a' });
      const bulb = new THREE.SphereGeometry(0.2, 8, 6);
      for (let i = 0; i < 26; i++) { const t = i / 26, per = 2 * (12 + 2.6); let d = t * per, x, y; if (d < 12) { x = -6 + d; y = 12.6; } else if (d < 14.6) { x = 6; y = 12.6 - (d - 12); } else if (d < 26.6) { x = 6 - (d - 14.6); y = 10; } else { x = -6; y = 10 + (d - 26.6); } g.add(mesh(bulb, this.bulbMat, x, y, 8.3, false)); }
      // 红毯与围栏
      const carpet = mesh(new THREE.BoxGeometry(5, 0.12, 12), M('#a6203a', { roughness: 0.95 }), 0, 0.07, 13.6); g.add(carpet);
      for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { g.add(mesh(new THREE.CylinderGeometry(0.15, 0.25, 2, 10), GOLD(), s * 3.4, 1, 9 + k * 3.4)); if (k < 3) { const rope = mesh(new THREE.TorusGeometry(1.7, 0.08, 6, 16, Math.PI), M('#a6203a'), s * 3.4, 1.9, 10.7 + k * 3.4); rope.rotation.set(Math.PI, Math.PI / 2, 0); g.add(rope); } }
      // 探照灯
      this.beams = [];
      for (const s of [-1, 1]) {
        const base = new THREE.Group(); base.position.set(s * 10, 0, 11);
        base.add(mesh(new THREE.CylinderGeometry(0.9, 1.1, 1, 12), M('#3a3433'), 0, 0.5, 0));
        const head = new THREE.Group(); head.position.y = 1.4; base.add(head);
        head.add(mesh(new THREE.CylinderGeometry(0.7, 0.9, 1.6, 14), M('#e9e3dc', { metalness: 0.6, roughness: 0.3 })));
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 4.5, 40, 24, 1, true), new THREE.MeshBasicMaterial({ color: '#fff2d6', transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
        beam.position.y = 20.5; head.add(beam); this.beams.push(beam);
        this.anim.push(t => { head.rotation.z = Math.sin(t * 0.6 + s) * 0.42; head.rotation.x = -0.15 + Math.cos(t * 0.45) * 0.12; });
        g.add(base);
      }
      // 海报
      for (const s of [-1, 1]) g.add(box(3, 4.2, 0.2, M(s < 0 ? '#c4587a' : '#9a7cc8'), s * 10.2, 5, 7.1, 0.05));
      this._place('runway', g, 6, -40, null, 16);
    }
    // 设计学院：红砖主楼 + 钟楼
    {
      const g = new THREE.Group(); g.userData.h = 26;
      this._walls(g, 16, 10, 10, '#d39a7c');
      for (const x of [-7.6, 7.6]) for (let y = 0.8; y < 10; y += 1.6) g.add(box(0.9, 0.7, 0.3, M('#f4ead8'), x, y, 5.1, 0.05));
      this._gable(g, 16, 10, 10, 4.2, '#3d4a66');
      const tw = new THREE.Group(); tw.position.set(0, 0, 3.8);
      tw.add(box(4.6, 19, 4.6, texM(plaster('#d39a7c'), [1, 3]), 0, 9.5, 0, 0.2));
      tw.add(box(5.2, 0.6, 5.2, M('#f4ead8'), 0, 19.2, 0, 0.1));
      const roof = mesh(new THREE.ConeGeometry(3.8, 6, 4), texM(shingles('#3d4a66'), [3, 2]), 0, 22.4, 0); roof.rotation.y = Math.PI / 4; tw.add(roof);
      tw.add(mesh(new THREE.SphereGeometry(0.35, 10, 8), GOLD(), 0, 25.6, 0));
      const cl = mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.2, 32), [M('#c9a15e'), new THREE.MeshStandardMaterial({ map: clockTex() }), M('#c9a15e')], 0, 16.4, 2.4); cl.rotation.x = Math.PI / 2; tw.add(cl);
      this._window(tw, 0, 11.5, 2.35, 1.4, 2.6, { arch: true });
      g.add(tw);
      this._door(tw, 0, 2.35, { w: 2.4, h: 3.8, color: '#3d4a66' });
      for (const x of [-5.2, 5.2]) for (const y of [2.8, 7]) this._window(g, x, y, 5.05, 2, 2.6, { arch: true, frame: '#f4ead8' });
      for (const s of [-1, 1]) { const bn = mesh(new THREE.PlaneGeometry(1.4, 3.6), M('#7d63b8', { side: THREE.DoubleSide }), s * 2.9, 7.5, 6.3, false); g.add(bn); }
      this._place('academy', g, -46, -10, null, 12);
    }
    // 委托中心：薄荷色小楼 + 公告板 + 邮筒
    {
      const g = new THREE.Group(); g.userData.h = 13;
      this._walls(g, 10, 8, 8, '#cfe6dc');
      g.add(box(10.8, 1, 8.8, M('#f4ead8'), 0, 8.4, 0, 0.2), box(10.2, 0.5, 8.2, M('#9cc3b4'), 0, 9.1, 0, 0.1));
      this._awning(g, 0, 4.6, 4.1, 9, '#f2dc96', '#fffaf3');
      this._door(g, -2.4, 4, { color: '#3f8f83' });
      this._window(g, 2.4, 2.7, 4.05, 2.6, 2.6, { frame: '#fffaf3' });
      this._window(g, -2.4, 6.6, 4.05, 1.6, 1.6, {}); this._window(g, 2.4, 6.6, 4.05, 1.6, 1.6, {});
      const bd = new THREE.Group(); bd.position.set(4.8, 0, 6.4); bd.rotation.y = -0.4;
      bd.add(box(0.25, 3.6, 0.25, M('#6e4a3a'), -1.9, 1.8, 0), box(0.25, 3.6, 0.25, M('#6e4a3a'), 1.9, 1.8, 0));
      bd.add(mesh(new THREE.BoxGeometry(4.2, 2.6, 0.2), [M('#6e4a3a'), M('#6e4a3a'), M('#6e4a3a'), M('#6e4a3a'), new THREE.MeshStandardMaterial({ map: boardNotes() }), M('#6e4a3a')], 0, 2.6, 0));
      bd.add(mesh(new THREE.ConeGeometry(2.8, 0.9, 4, 1).rotateY(Math.PI / 4), M('#3f8f83'), 0, 4.3, 0));
      g.add(bd);
      const mb = new THREE.Group(); mb.position.set(-5.2, 0, 5.6);
      mb.add(box(1.1, 1.6, 1.1, M('#c4334f'), 0, 1.6, 0, 0.12), mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.1, 16, 1, false, 0, Math.PI), M('#c4334f'), 0, 2.4, 0), box(0.3, 0.8, 0.3, M('#3a3433'), 0, 0.4, 0, 0.05));
      mb.children[1].rotation.z = Math.PI / 2; mb.children[1].rotation.y = Math.PI / 2;
      g.add(mb);
      this._sign(g, 0, 8.4, 4.6, '委托中心', '✉', { w: 4.6 });
      this._place('commission', g, 38, -18, null, 10);
    }
    // 染坊：木屋 + 晾布架 + 染缸
    {
      const g = new THREE.Group(); g.userData.h = 15;
      const wm = texM(planks('#c99b74'), [12 / 4, 7 / 4]); g.userData.wallMat = wm;
      g.add(box(12, 7, 9, wm, 0, 3.5, 0, 0.25));
      this._gable(g, 12, 9, 7, 4.2, '#8a5a3c');
      this._door(g, -2.6, 4.5, { color: '#5b3a28', steps: false, w: 2.6, h: 3.6 });
      this._window(g, 2.8, 3.4, 4.5, 2, 2, { shutters: '#3f8f83' });
      this._sign(g, 0, 6.4, 4.75, '染坊', '❀', { w: 3 });
      const cols = ['#c4587a', '#3f7b7a', '#e6b85c', '#7d63b8', '#ec8a72', '#2b55c2'];
      const rack = new THREE.Group(); rack.position.set(-9, 0, 2); rack.rotation.y = Math.PI / 2;
      for (const x of [-4, 4]) rack.add(box(0.25, 5.4, 0.25, M('#6e4a3a'), x, 2.7, 0, 0.05));
      rack.add(box(8.4, 0.2, 0.2, M('#6e4a3a'), 0, 5.3, 0, 0.05));
      const cloths = cols.map((c, i) => { const p = mesh(new THREE.PlaneGeometry(1.1, 3.4, 1, 6), M(c, { side: THREE.DoubleSide, roughness: 0.9 }), -3.2 + i * 1.28, 3.55, 0, true); rack.add(p); return p; });
      this.anim.push(t => cloths.forEach((p, i) => { p.rotation.x = Math.sin(t * 1.6 + i) * 0.18; }));
      g.add(rack);
      for (let i = 0; i < 3; i++) { const v = new THREE.Group(); v.position.set(2 + i * 2.6, 0, 7); v.add(mesh(new THREE.CylinderGeometry(1, 0.9, 1.6, 18), texM(planks('#a8714a'), [1, 0.5]), 0, 0.8, 0)); v.add(mesh(new THREE.CircleGeometry(0.85, 18).rotateX(-Math.PI / 2), M(cols[i * 2], { roughness: 0.2 }), 0, 1.55, 0, false)); g.add(v); }
      this._place('dye', g, 30, 30, null, 11);
    }
    // 展览馆：白色新古典 + 柱廊 + 山花
    {
      const g = new THREE.Group(); g.userData.h = 17;
      this._walls(g, 18, 10, 10, '#f3efe6');
      g.add(box(19, 0.8, 11, M('#e7e0d2'), 0, 10.3, 0, 0.15));
      const ped = new THREE.Shape(); ped.moveTo(-10, 0); ped.lineTo(10, 0); ped.lineTo(0, 3.6); ped.closePath();
      g.add(mesh(new THREE.ExtrudeGeometry(ped, { depth: 3.6, bevelEnabled: true, bevelSize: 0.15, bevelThickness: 0.15, bevelSegments: 1 }), M('#f6f2ea'), 0, 10.7, 4.2));
      g.add(mesh(new THREE.TorusGeometry(1.3, 0.12, 8, 30), GOLD(), 0, 12, 7.95));
      g.add(box(20, 0.8, 4.4, M('#f6f2ea'), 0, 10.3, 6.1, 0.15));
      for (let i = 0; i < 6; i++) { const x = -7.5 + i * 3; g.add(mesh(new THREE.CylinderGeometry(0.55, 0.65, 9.2, 16), M('#fbf8f2', { roughness: 0.5 }), x, 5.3, 7.4)); g.add(box(1.6, 0.4, 1.6, M('#efe7da'), x, 9.9, 7.4, 0.05)); g.add(box(1.6, 0.4, 1.6, M('#efe7da'), x, 0.8, 7.4, 0.05)); }
      for (let k = 0; k < 3; k++) g.add(box(20 - k * 0.8, 0.3, 3.4 - k * 0.6, M('#e9e1d3'), 0, 0.15 + k * 0.3, 8.6 - k * 0.5, 0.05));
      const ban = mesh(new THREE.PlaneGeometry(7, 2), new THREE.MeshStandardMaterial({ map: signTex('展览馆', '♛', '#c4587a', '#fffaf3'), side: THREE.DoubleSide }), 0, 8.3, 7.1, false); g.add(ban);
      this._door(g, 0, 5, { w: 2.8, h: 4.4, color: '#c9a15e', steps: false });
      for (const s of [-1, 1]) { g.add(box(1.4, 1, 1.4, M('#e7e0d2'), s * 11.5, 0.5, 8, 0.1)); g.add(mesh(new THREE.SphereGeometry(1.1, 14, 10), M('#7fa977'), s * 11.5, 2, 8)); }
      this._place('gallery', g, 30, -36, null, 14);
    }
    // 工艺学堂：奶油色学堂 + 墨蓝山墙 + 门口的大线轴和顶针
    {
      const g = new THREE.Group(); g.userData.h = 15;
      this._walls(g, 11, 7.5, 8, '#f3ead8');
      this._gable(g, 11, 8, 7.5, 4.2, '#3b4a68', 0.7);
      this._door(g, 0, 4, { w: 2.4, h: 3.8, color: '#3b4a68' });
      for (const x of [-3.6, 3.6]) { this._window(g, x, 2.6, 4.05, 1.8, 2.4, { arch: true }); this._window(g, x, 6, 4.05, 1.4, 1.4, {}); }
      this._sign(g, 0, 8.6, 4.4, '工艺学堂', '✂', { w: 4.8, bg: '#fffaf3' });
      const sp = new THREE.Group(); sp.position.set(6.6, 0, 5.2);
      sp.add(mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.4, 24), M('#c9a15e'), 0, 0.2, 0), mesh(new THREE.CylinderGeometry(1.1, 1.1, 2.6, 24), M('#b2322e'), 0, 1.7, 0), mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.4, 24), M('#c9a15e'), 0, 3.2, 0));
      g.add(sp);
      const th = mesh(new THREE.CylinderGeometry(0.9, 1.1, 1.8, 20, 1, true), M('#c0c3c8', { side: THREE.DoubleSide }), -6.4, 0.9, 5.4); g.add(th);
      g.add(mesh(new THREE.SphereGeometry(0.9, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), M('#c0c3c8'), -6.4, 1.8, 5.4));
      this._place('school', g, -22, 51, null, 11);
    }
    // 咖啡馆：奶黄小店 + 红白遮阳篷 + 露天桌椅
    {
      const g = new THREE.Group(); g.userData.h = 13;
      this._walls(g, 9, 6.5, 7, '#f6e3b4');
      this._gable(g, 9, 7, 6.5, 3.4, '#c4334f', 0.6);
      this._awning(g, 0, 4.4, 3.55, 9.2, '#c4334f', '#fffaf3', 2.2);
      this._window(g, -2.4, 2.4, 3.55, 2.6, 2.6, {}); this._door(g, 2.4, 3.5, { color: '#c4334f', steps: false, h: 3.2 });
      this._sign(g, 0, 7.6, 3.4, '咖啡馆', '☕', { w: 3.4, bg: '#fffaf3' });
      this._chimney(g, -2.8, 9, -1.2);
      for (const [x, z, c] of [[-3.5, 7.5, '#c4587a'], [3.5, 7.8, '#3f7b7a']]) {
        const t = new THREE.Group(); t.position.set(x, 0, z);
        t.add(mesh(new THREE.CylinderGeometry(1, 1, 0.12, 20), M('#fffaf3'), 0, 1.6, 0), mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.6, 8), M('#3a3433'), 0, 2.3, 0));
        t.add(mesh(new THREE.ConeGeometry(2.5, 1.1, 12, 1, true), texM(stripes(c, '#fffaf3', 12), [1, 1], { side: THREE.DoubleSide }), 0, 4.6, 0));
        for (const a of [0, Math.PI]) { const ch = new THREE.Group(); ch.position.set(Math.cos(a) * 1.6, 0, Math.sin(a) * 1.6); ch.add(box(0.8, 0.12, 0.8, M('#a8714a'), 0, 1, 0, 0.03), box(0.8, 0.9, 0.1, M('#a8714a'), 0, 1.5, a ? -0.35 : 0.35, 0.03)); ch.rotation.y = a + Math.PI / 2; t.add(ch); }
        t.add(mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.3, 10), M('#fffaf3'), 0.3, 1.8, 0));
        g.add(t);
      }
      this._place('cafe', g, 8, 32, null, 9);
    }
    // 品牌精品店：黑金立面 + 橱窗人台
    {
      const g = new THREE.Group(); g.userData.h = 14;
      this._walls(g, 11, 8.5, 8, '#2a2630');
      g.add(box(11.8, 0.6, 8.6, GOLD(), 0, 8.6, 0, 0.1), box(11.4, 1.2, 8.4, M('#2a2630'), 0, 9.4, 0, 0.15));
      g.add(box(9.6, 4.6, 0.3, GOLD(), 0, 2.8, 4.05, 0.06)); g.add(mesh(new THREE.PlaneGeometry(9.1, 4.1), this.glassMat, 0, 2.8, 4.22, false));
      this.boutiqueForms = [-3, 0, 3].map((x, i) => this._mannequin(g, x, 2.6, ['#c4587a', '#f4ede1', '#7d63b8'][i], 0.62));
      this._awning(g, 0, 5.6, 4.1, 10.6, '#1d1d1f', '#fffaf3', 1.6);
      this.boutiqueSign = this._sign(g, 0, 7.3, 4.2, '品牌店', '✦', { w: 5, bg: '#1d1d1f', fg: '#f3cf6a' });
      for (const s of [-1, 1]) { g.add(box(1.2, 1.2, 1.2, M('#1d1d1f'), s * 6.6, 0.6, 5, 0.1)); g.add(mesh(new THREE.SphereGeometry(1, 14, 10), M('#6d9a62'), s * 6.6, 2, 5)); g.add(mesh(new THREE.SphereGeometry(0.7, 14, 10), M('#6d9a62'), s * 6.6, 3.4, 5)); }
      this._place('boutique', g, 36, 8, null, 10);
    }
    // 摄影棚：玻璃天窗工作室 + 柔光箱
    {
      const g = new THREE.Group(); g.userData.h = 14;
      this._walls(g, 11, 7, 9, '#efe6f2');
      const sky = mesh(new THREE.BoxGeometry(11.4, 0.3, 9.6), this.glassMat, 0, 8.6, -0.3); sky.rotation.x = 0.32; g.add(sky);
      for (let k = -2; k <= 2; k++) { const b = box(0.2, 0.35, 9.8, M('#3a3433'), k * 2.7, 8.65, -0.3, 0.04); b.rotation.x = 0.32; g.add(b); }
      g.add(box(11.2, 3, 0.4, texM(plaster('#efe6f2'), [2, 1]), 0, 8.4, 4.4, 0.1));
      this._door(g, 3, 4.5, { color: '#7d63b8' }); this._window(g, -2.6, 3, 4.5, 3.4, 2.6, {});
      this._sign(g, -2.6, 7.6, 4.75, '摄影棚', '◉', { w: 4 });
      const sb = new THREE.Group(); sb.position.set(-6.6, 0, 6.2); sb.rotation.y = 0.6;
      sb.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 4, 6), M('#3a3433'), 0, 2, 0));
      for (const a of [0, 2.1, 4.2]) { const leg = mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6), M('#3a3433'), Math.cos(a) * 0.5, 0.6, Math.sin(a) * 0.5); leg.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); sb.add(leg); }
      const um = mesh(new THREE.SphereGeometry(1.3, 16, 8, 0, Math.PI * 2, 0, 1.1), M('#fffaf3', { side: THREE.DoubleSide, emissive: '#fff4e0', emissiveIntensity: 0.25 }), 0, 4.2, 0.3); um.rotation.x = -1.2; sb.add(um);
      g.add(sb);
      this._place('photo', g, -16, 32, null, 10);
    }
    // 旅行车站：站房 + 月台 + 小火车（河对岸）
    {
      const g = new THREE.Group(); g.userData.h = 14;
      this._walls(g, 11, 6.5, 7, '#ddd0ee');
      this._gable(g, 11, 7, 6.5, 3.6, '#5d4c7a', 0.6);
      g.add(mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.2, 28).rotateX(Math.PI / 2), [M('#c9a15e'), new THREE.MeshStandardMaterial({ map: clockTex() }), M('#c9a15e')], 0, 8.2, 3.7));
      this._door(g, 0, 3.5, { color: '#5d4c7a', steps: false }); this._window(g, -3.4, 3, 3.55, 1.8, 2.2, { box: '#8a6044' }); this._window(g, 3.4, 3, 3.55, 1.8, 2.2, { box: '#8a6044' });
      this._sign(g, 0, 5.4, 3.9, '旅行车站', '✈', { w: 4.4 });
      // 月台与铁轨（站房背后）
      const pf = box(30, 1, 5, M('#d8cdbf'), 0, 0.5, -6.5, 0.1); g.add(pf);
      for (const x of [-12, -4, 4, 12]) g.add(mesh(new THREE.CylinderGeometry(0.15, 0.15, 5, 8), M('#3a3433'), x, 3.5, -6.5));
      g.add(box(30, 0.3, 5.6, M('#5d4c7a'), 0, 6, -6.5, 0.08));
      const rails = new THREE.Group(); rails.position.z = -11;
      for (const z of [-1, 1]) rails.add(box(80, 0.3, 0.3, M('#8c8a86', { metalness: 0.6, roughness: 0.4 }), 0, 0.35, z, 0.05));
      for (let x = -40; x <= 40; x += 1.6) rails.add(box(0.5, 0.2, 3, M('#7a5a40'), x, 0.12, 0, 0.03));
      g.add(rails);
      const train = new THREE.Group(); train.position.set(-6, 0, -11);
      const loco = new THREE.Group();
      loco.add(mesh(new THREE.CylinderGeometry(1.3, 1.3, 5, 20).rotateZ(Math.PI / 2), M('#3f7b7a', { metalness: 0.3, roughness: 0.5 }), 0, 2.4, 0));
      loco.add(box(2.6, 3.4, 2.8, M('#c4587a'), -3, 2.6, 0, 0.2), box(3, 0.4, 3.2, M('#2b1d33'), -3, 4.5, 0, 0.1));
      loco.add(mesh(new THREE.CylinderGeometry(0.45, 0.35, 1.6, 12), M('#2b1d33'), 1.6, 4.2, 0));
      loco.add(mesh(new THREE.SphereGeometry(0.45, 12, 8), this.bulbMat, 2.6, 2.6, 0));
      for (const x of [-3, -1, 1.2]) for (const z of [-1.25, 1.25]) { const w = mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.3, 16), M('#2b1d33'), x, 0.8, z); w.rotation.x = Math.PI / 2; loco.add(w); }
      train.add(loco);
      for (const [k, c] of [[1, '#f6d3d9'], [2, '#e8dcf6']]) { const car = new THREE.Group(); car.position.x = -6.4 * k - 1.2; car.add(box(5.6, 3, 2.8, M(c), 0, 2.4, 0, 0.3), box(5.8, 0.4, 3, M('#2b1d33'), 0, 4.1, 0, 0.1)); for (const x of [-1.6, 0, 1.6]) car.add(mesh(new THREE.PlaneGeometry(1, 1.1), this.glassMat, x, 2.8, 1.42, false)); for (const x of [-1.8, 1.8]) for (const z of [-1.25, 1.25]) { const w = mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.3, 16), M('#2b1d33'), x, 0.75, z); w.rotation.x = Math.PI / 2; car.add(w); } train.add(car); }
      g.add(train); this.train = train;
      const puffs = []; for (let i = 0; i < 5; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 8), new THREE.MeshStandardMaterial({ color: '#fff', transparent: true, depthWrite: false })); train.add(p); puffs.push(p); }
      this.anim.push(t => { train.position.x = -6 + Math.sin(t * 0.25) * 1.5; puffs.forEach((p, i) => { const ph = (t * 0.4 + i / 5) % 1; p.position.set(1.6 - ph * 3, 5 + ph * 5, 0); p.scale.setScalar(0.6 + ph * 2); p.material.opacity = 0.6 * (1 - ph); }); });
      this._place('station', g, 70, -4, -Math.PI / 2, 12);
    }
    // 潮流广告柱（广场）
    {
      const g = new THREE.Group(); g.userData.h = 7;
      g.add(mesh(new THREE.CylinderGeometry(1.5, 1.7, 0.6, 24), M('#2f5a45'), 0, 0.3, 0));
      g.add(mesh(new THREE.CylinderGeometry(1.3, 1.3, 5, 24), M('#2f5a45'), 0, 3, 0));
      this.posterMat = new THREE.MeshStandardMaterial({ roughness: 0.7, side: THREE.DoubleSide });
      g.add(mesh(new THREE.CylinderGeometry(1.36, 1.36, 3.3, 32, 1, true), this.posterMat, 0, 3.1, 0));
      g.add(mesh(new THREE.CylinderGeometry(1.7, 1.5, 0.4, 24), M('#2f5a45'), 0, 5.7, 0));
      g.add(mesh(new THREE.SphereGeometry(1.5, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), M('#2f5a45', { metalness: 0.3, roughness: 0.4 }), 0, 5.8, 0));
      g.add(mesh(new THREE.SphereGeometry(0.3, 12, 8), GOLD(), 0, 7.5, 0));
      this._place('kiosk', g, 9, 7, 0, 3.5);
    }
  }

  // ---------------- 道路 ----------------
  _roads() {
    const cb = cobble('#e9d6b6', 'road');
    const mat = new THREE.MeshStandardMaterial({ map: cb, roughness: 0.95, color: '#ffffff' });
    this.roadSamples = [];
    for (const [id, L] of Object.entries(this.locs)) {
      if (id === 'kiosk') continue;
      const f = L.front, front = new THREE.Vector2(L.pos.x + f.x * (L.size * 0.55 + 4), L.pos.y + f.z * (L.size * 0.55 + 4));
      const toward = new THREE.Vector2(-L.pos.x, -L.pos.y).normalize();
      const pts = [];
      const start = id === 'station' ? new THREE.Vector2(16, -4) : toward.clone().multiplyScalar(-15.5);
      pts.push([start.x, start.y]);
      if (id === 'station') pts.push([42, -6], [60, -6]);
      else if (f.x * toward.x + f.z * toward.y < 0.2) { // 正面背对广场：从侧边绕过去
        const side = new THREE.Vector2(f.z, -f.x).multiplyScalar(Math.sign(-(L.pos.x * f.z - L.pos.y * f.x)) || 1);
        const sp = L.pos.clone().add(side.multiplyScalar(L.size * 0.75 + 3));
        pts.push([sp.x, sp.y], [front.x + (sp.x - L.pos.x) * 0.3, front.y + (sp.y - L.pos.y) * 0.3]);
      } else {
        const mid = start.clone().lerp(front, 0.5); pts.push([mid.x + toward.y * 2, mid.y - toward.x * 2]);
      }
      pts.push([front.x, front.y]);
      const r = this._ribbon(pts, 5.2, mat.clone(), 0.04, 40);
      r.mesh.material.map = cb.clone(); r.mesh.material.map.needsUpdate = true; r.mesh.material.map.repeat.set(1.2, 1.2);
      this.roadSamples.push(...r.points);
    }
  }

  // ---------------- 树、花、路灯 ----------------
  _nature() {
    const s = this.scene;
    const blocked = (x, z, pad = 3) => {
      if (Math.hypot(x, z) < 20) return true;
      if (x > 40 && x < 64) return true; // 河
      for (const L of Object.values(this.locs)) if (Math.hypot(x - L.pos.x, z - L.pos.y) < L.size * 0.9 + pad) return true;
      for (const p of this.roadSamples) if (Math.hypot(x - p.x, z - p.z) < 4.5) return true;
      return false;
    };
    const trees = []; let tries = 0;
    let sd = 42; const rnd = () => ((sd = (sd * 1103515245 + 12345) >>> 0) / 4294967296);
    while (trees.length < 70 && tries++ < 3000) {
      const x = (rnd() - 0.5) * 200, z = (rnd() - 0.5) * 150;
      if (blocked(x, z) || trees.some(t => Math.hypot(t[0] - x, t[1] - z) < 5)) continue;
      trees.push([x, z, 0.8 + rnd() * 0.6, rnd()]);
    }
    const n = trees.length;
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.4, 0.6, 4, 8), M('#8a6044'), n);
    const canG = new THREE.IcosahedronGeometry(2.6, 1);
    const can = [0, 1, 2].map(() => new THREE.InstancedMesh(canG, new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), n));
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    this.treeData = trees;
    const greens = ['#8fbf7f', '#9ccb8a', '#7fae74', '#a9cf8f', '#b5d39a'];
    trees.forEach(([x, z, k, r], i) => {
      m4.compose(v.set(x, 2 * k, z), q, sc.set(k, k, k)); trunk.setMatrixAt(i, m4);
      const offs = [[0, 5.2, 0, 1], [-1.4, 4.4, 0.8, 0.72], [1.3, 4.6, -0.6, 0.68]];
      offs.forEach(([ox, oy, oz, s2], j) => { m4.compose(v.set(x + ox * k, oy * k, z + oz * k), q.setFromEuler(new THREE.Euler(r * 3, r * 5 + j, 0)), sc.setScalar(k * s2)); can[j].setMatrixAt(i, m4); can[j].setColorAt(i, new THREE.Color(greens[(i + j) % greens.length])); });
    });
    for (const m of [trunk, ...can]) { m.castShadow = true; m.receiveShadow = true; s.add(m); }
    this.canopies = can;
    // 路灯（广场一圈 + 道路两侧）
    const lampPos = [];
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + 0.2; lampPos.push([Math.cos(a) * 18.6, Math.sin(a) * 18.6]); }
    const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15, 0.22, 5.5, 8), M('#2f3a3a', { metalness: 0.5, roughness: 0.4 }), lampPos.length);
    const head = new THREE.InstancedMesh(new THREE.SphereGeometry(0.55, 12, 10), this.bulbMat, lampPos.length);
    lampPos.forEach(([x, z], i) => { m4.compose(v.set(x, 2.75, z), q.identity(), sc.set(1, 1, 1)); post.setMatrixAt(i, m4); m4.compose(v.set(x, 5.8, z), q, sc); head.setMatrixAt(i, m4); });
    post.castShadow = true; s.add(post, head);
    for (let i = 0; i < 4; i++) { const [x, z] = lampPos[i * 2]; const l = new THREE.PointLight('#ffc977', 0, 26, 1.6); l.position.set(x, 5.6, z); s.add(l); this.lamps.push(l); }
    // 彩旗串（广场上空）
    this.flagLines = [];
    const flagG = new THREE.BufferGeometry(); const fp = [], fc = [];
    const pal = ['#f08cab', '#fff6dc', '#9a7cc8', '#a9dcc8', '#f2dc96'];
    for (let k = 0; k < 8; k++) {
      const [x1, z1] = lampPos[k], [x2, z2] = lampPos[(k + 1) % 8];
      for (let i = 0; i < 6; i++) {
        const t0 = i / 6 + 0.04, t1 = t0 + 0.1, sag = t => 5.6 - Math.sin(Math.PI * t) * 1.2;
        const ax = x1 + (x2 - x1) * t0, az = z1 + (z2 - z1) * t0, bx = x1 + (x2 - x1) * t1, bz = z1 + (z2 - z1) * t1;
        fp.push(ax, sag(t0), az, bx, sag(t1), bz, (ax + bx) / 2, sag((t0 + t1) / 2) - 1, (az + bz) / 2);
        const c = new THREE.Color(pal[(k + i) % pal.length]); for (let j = 0; j < 3; j++) fc.push(c.r, c.g, c.b);
      }
      this.flagLines.push([x1, z1, x2, z2]);
    }
    flagG.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); flagG.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3)); flagG.computeVertexNormals();
    this.flags = new THREE.Mesh(flagG, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 }));
    s.add(this.flags);
    this.lampPos = lampPos;
    // 花丛
    const fl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.32, 8, 6), new THREE.MeshStandardMaterial({ roughness: 0.8 }), 360);
    const bush = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), 60);
    let fi = 0, bi = 0; tries = 0;
    const fcols = ['#f08cab', '#fff6f0', '#f6d36b', '#c4587a', '#b9a8d6', '#ec8a72'];
    while ((fi < 360 || bi < 60) && tries++ < 6000) {
      const a = rnd() * Math.PI * 2, rr = 19.5 + rnd() * 26, x = Math.cos(a) * rr, z = Math.sin(a) * rr * 0.9;
      if (blocked(x, z, 0.5)) continue;
      if (bi < 60 && rnd() < 0.25) { m4.compose(v.set(x, 0.6, z), q.identity(), sc.setScalar(0.9 + rnd() * 0.8)); bush.setMatrixAt(bi, m4); bush.setColorAt(bi, new THREE.Color(greens[bi % 5]).offsetHSL(0, 0, -0.06)); bi++; }
      else if (fi < 352) { for (let k = 0; k < 8 && fi < 360; k++) { m4.compose(v.set(x + (rnd() - 0.5) * 2.4, 0.35, z + (rnd() - 0.5) * 2.4), q, sc.setScalar(0.8 + rnd() * 0.5)); fl.setMatrixAt(fi, m4); fl.setColorAt(fi, new THREE.Color(fcols[Math.floor(rnd() * 6)])); fi++; } }
    }
    fl.count = fi; bush.count = bi; bush.castShadow = true; s.add(fl, bush);
  }

  // ---------------- 行人 ----------------
  _people() {
    const body = new THREE.CapsuleGeometry(0.55, 1.1, 4, 10), head = new THREE.SphereGeometry(0.48, 12, 10), hair = new THREE.SphereGeometry(0.52, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const cols = ['#c4587a', '#7d63b8', '#3f8f83', '#e6b85c', '#4b79b5', '#f08cab', '#5a5560', '#ec8a72'];
    const skins = ['#f6d7c3', '#eec1a2', '#d9a27e', '#b97c56', '#8d5a3b'];
    const hairs = ['#2b1d18', '#5b3a29', '#a8693f', '#d9b36c', '#1f2b44'];
    const routes = Object.values(this.locs).filter((L, i) => i % 1 === 0);
    for (let i = 0; i < 12; i++) {
      const p = new THREE.Group();
      const b = mesh(body, M(cols[i % cols.length]), 0, 1.4, 0); p.add(b);
      p.add(mesh(head, M(skins[i % 5]), 0, 2.85, 0), mesh(hair, M(hairs[(i * 3) % 5]), 0, 2.95, 0));
      if (i % 3 === 0) p.add(box(0.8, 0.9, 0.3, M(['#f6d7e1', '#fff6dc', '#e8dcf6'][i % 3]), 0.75, 1.2, 0, 0.05));
      this.scene.add(p);
      const L = routes[i % routes.length], f = L.front;
      const a = new THREE.Vector3((-L.pos.x / Math.hypot(L.pos.x, L.pos.y)) * 15, 0, (-L.pos.y / Math.hypot(L.pos.x, L.pos.y)) * 15);
      const bpt = new THREE.Vector3(L.pos.x + f.x * (L.size * 0.55 + 3), 0, L.pos.y + f.z * (L.size * 0.55 + 3));
      if (L === this.locs.station || L === this.locs.kiosk) { a.set(Math.cos(i) * 12, 0, Math.sin(i) * 12); bpt.set(Math.cos(i + 2) * 12, 0, Math.sin(i + 2) * 12); }
      this.walkers.push({ p, a, b: bpt, sp: 0.05 + (i % 4) * 0.012, ph: i * 0.37 });
    }
    this.anim.push(t => {
      for (const w of this.walkers) {
        const k = (Math.sin(t * w.sp * 2 + w.ph * 6) + 1) / 2, dir = Math.cos(t * w.sp * 2 + w.ph * 6);
        w.p.position.lerpVectors(w.a, w.b, k); w.p.position.y = Math.abs(Math.sin(t * 7 + w.ph)) * 0.18;
        const dx = (w.b.x - w.a.x) * dir, dz = (w.b.z - w.a.z) * dir; w.p.rotation.y = Math.atan2(dx, dz);
      }
    });
  }
  _clouds() {
    this.clouds = [];
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, transparent: true, opacity: 0.92 });
    for (let i = 0; i < 7; i++) {
      const c = new THREE.Group();
      for (let k = 0; k < 5; k++) { const s = mesh(new THREE.SphereGeometry(3 + (k % 3), 12, 8), mat, k * 3.2 - 6, Math.sin(k) * 1.2, (k % 2) * 2, false); s.scale.y = 0.7; c.add(s); }
      c.position.set(-160 + i * 55, 62 + (i % 3) * 10, -150 - (i * 37) % 60); c.scale.setScalar(1.6); this.scene.add(c); this.clouds.push(c);
    }
    this.anim.push((t, dt) => this.clouds.forEach(c => { c.position.x += dt * 2.2; if (c.position.x > 170) c.position.x = -170; }));
  }

  // ---------------- 季节装饰 ----------------
  setSeason(deco) {
    if (this.decoGroup) { this.scene.remove(this.decoGroup); this.anim = this.anim.filter(f => !f.deco); }
    const g = this.decoGroup = new THREE.Group(); this.scene.add(g);
    this.deco = deco;
    const greens = deco === 'leaves' ? ['#e0a24a', '#d27a3c', '#c9b25e', '#b5532f', '#e6c46a'] : deco === 'blossom' ? ['#f6c6d4', '#f2b3c6', '#fbd9e2', '#efc1d0', '#f8e2ea'] : deco === 'snow' ? ['#7d9c8a', '#87a693', '#93ae9d', '#a8c0b0', '#7f9e86'] : ['#8fbf7f', '#9ccb8a', '#7fae74', '#a9cf8f', '#b5d39a'];
    if (this.canopies) this.canopies.forEach((m, j) => { for (let i = 0; i < m.count; i++) m.setColorAt(i, new THREE.Color(greens[(i + j) % 5])); m.instanceColor.needsUpdate = true; });
    this.groundMesh.material.map = deco === 'snow' ? snowGround() : grass();
    this.groundMesh.material.color.set(deco === 'leaves' ? '#f6e2bf' : '#ffffff'); this.groundMesh.material.needsUpdate = true;
    if (this.hillMat) this.hillMat.color.set(deco === 'snow' ? '#e9eef5' : deco === 'leaves' ? '#cdb77a' : '#a9c98e');
    if (deco === 'snow') {
      const sm = M('#fbfcff', { roughness: 0.9 });
      for (const r of this.roofSlabs) { const c = mesh(new THREE.BoxGeometry(r.w * 0.98, 0.35, r.L * 0.9), sm, 0, r.y + 0.38, r.z, false); c.rotation.x = r.rx; c.position.y += Math.cos(r.rx) * 0.05; r.g.add(c); c.userData.deco = true; this._snowCaps = (this._snowCaps || []).concat(c); }
      // 圣诞树
      const tr = new THREE.Group(); tr.position.set(-9, 0, -7);
      tr.add(mesh(new THREE.CylinderGeometry(0.5, 0.6, 2, 10), M('#6e4a3a'), 0, 1, 0));
      [[4.2, 4, 3.4], [3.4, 3.6, 5.6], [2.4, 3.2, 7.6]].forEach(([r, h, y]) => tr.add(mesh(new THREE.ConeGeometry(r, h, 18), M('#2f5c45'), 0, y, 0)));
      tr.add(mesh(new THREE.OctahedronGeometry(0.7), GOLD(), 0, 9.8, 0));
      const orn = new THREE.SphereGeometry(0.26, 10, 8); const oc = ['#c4334f', '#d6b06a', '#fff6f0', '#c4587a'];
      for (let i = 0; i < 40; i++) { const y = 2.4 + (i / 40) * 6.6, r = 4 * (1 - (y - 2) / 8.5) + 0.2, a = i * 2.4; tr.add(mesh(orn, i % 3 === 0 ? this.bulbMat : M(oc[i % 4], { metalness: 0.4, roughness: 0.3 }), Math.cos(a) * r, y, Math.sin(a) * r, false)); }
      g.add(tr);
      const n = 900, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) pos.set([(Math.random() - 0.5) * 220, Math.random() * 80, (Math.random() - 0.5) * 160], i * 3);
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const snow = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.55, color: '#ffffff', map: glowTex('255,255,255'), transparent: true, depthWrite: false }));
      g.add(snow);
      const f = (t, dt) => { for (let i = 0; i < n; i++) { pos[i * 3 + 1] -= dt * (3 + (i % 5)); pos[i * 3] += Math.sin(t + i) * dt * 0.6; if (pos[i * 3 + 1] < 0) pos[i * 3 + 1] = 80; } pg.attributes.position.needsUpdate = true; }; f.deco = true; this.anim.push(f);
    } else if (this._snowCaps) { this._snowCaps.forEach(c => c.parent && c.parent.remove(c)); this._snowCaps = null; }
    // 彩灯 / 灯笼 / 南瓜 / 花瓣
    if (['snow', 'lantern', 'hearts', 'pumpkin'].includes(deco)) {
      const bulbG = deco === 'lantern' ? new THREE.SphereGeometry(0.55, 12, 10) : deco === 'hearts' ? new THREE.SphereGeometry(0.3, 8, 6) : new THREE.SphereGeometry(0.16, 8, 6);
      const mats = deco === 'lantern' ? [M('#d1273f', { emissive: '#ff5a3a', emissiveIntensity: 0.6 })] : deco === 'hearts' ? [M('#f08cab', { emissive: '#f08cab', emissiveIntensity: 0.4 })] : deco === 'pumpkin' ? [M('#ff9a3a', { emissive: '#ff8a2a', emissiveIntensity: 1 }), M('#a97ae0', { emissive: '#8a5ad0', emissiveIntensity: 1 })] : [M('#ffe6a8', { emissive: '#ffd27a', emissiveIntensity: 1.5 }), M('#ff9fb8', { emissive: '#ff7fa0', emissiveIntensity: 1.5 }), M('#9fd8ff', { emissive: '#7fc8ff', emissiveIntensity: 1.5 })];
      const lights = [];
      for (const [x1, z1, x2, z2] of this.flagLines) for (let i = 1; i < (deco === 'lantern' ? 3 : 12); i++) {
        const t = i / (deco === 'lantern' ? 3 : 12); const y = 5.5 - Math.sin(Math.PI * t) * 1.25 - (deco === 'lantern' ? 0.8 : 0.1);
        const b = mesh(bulbG, mats[i % mats.length], x1 + (x2 - x1) * t, y, z1 + (z2 - z1) * t, false);
        if (deco === 'lantern') { b.scale.y = 1.25; b.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 10), GOLD(), 0, 0.6, 0, false)); b.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 6), M('#d6b06a'), 0, -0.9, 0, false)); }
        g.add(b); lights.push(b);
      }
      if (deco !== 'lantern') { const f = t => lights.forEach((b, i) => b.visible = Math.sin(t * 3 + i * 1.7) > -0.6); f.deco = true; this.anim.push(f); }
    }
    if (deco === 'pumpkin') {
      for (const L of Object.values(this.locs)) { if (L === this.locs.kiosk) continue; const p = new THREE.Group(); const f = L.front; p.position.set(L.pos.x + f.x * (L.size * 0.5 + 1.5) + f.z * 3, 0, L.pos.y + f.z * (L.size * 0.5 + 1.5) - f.x * 3); const pm = mesh(new THREE.SphereGeometry(0.9, 14, 10), M('#e07a2e'), 0, 0.75, 0); pm.scale.y = 0.75; p.add(pm, mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.5, 6), M('#5b7a3a'), 0, 1.4, 0)); g.add(p); }
    }
    if (deco === 'blossom' || deco === 'leaves') {
      const n = 300, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) pos.set([(Math.random() - 0.5) * 200, Math.random() * 30, (Math.random() - 0.5) * 140], i * 3);
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.add(new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.6, color: deco === 'blossom' ? '#f7c3d2' : '#e09a4a' })));
      const f = (t, dt) => { for (let i = 0; i < n; i++) { pos[i * 3 + 1] -= dt * 1.2; pos[i * 3] += Math.sin(t * 0.8 + i) * dt * 1.5; if (pos[i * 3 + 1] < 0) pos[i * 3 + 1] = 30; } pg.attributes.position.needsUpdate = true; }; f.deco = true; this.anim.push(f);
    }
    this.dirty = true;
  }
  setPoster(trend, ev) { this.posterMat.map = posterTex(trend, ev); this.posterMat.map.repeat.set(1, 1); this.posterMat.needsUpdate = true; }
  setBoutique(brand) {
    if (brand && brand.color) this.boutiqueForms.forEach((m, i) => m.children[1].material = M(i === 1 ? '#f4ede1' : brand.color, { side: THREE.DoubleSide, roughness: 0.5 }));
    const s = this.boutiqueSign.children[0];
    if (brand) s.material[4] = new THREE.MeshStandardMaterial({ map: signTex(brand.name.slice(0, 8), '✦', '#1d1d1f', '#f3cf6a'), roughness: 0.6 });
  }

  // ---------------- 交互 ----------------
  _pick() {
    const ray = new THREE.Raycaster(), v = new THREE.Vector2(), el = this.renderer.domElement;
    let down = null;
    const pickAt = e => {
      const r = el.getBoundingClientRect(); v.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(v, this.camera); const h = ray.intersectObjects(this.hits, false)[0];
      return h ? h.object.userData.loc : null;
    };
    el.addEventListener('pointermove', e => { const id = e.pointerType === 'mouse' ? pickAt(e) : null; this.setHover(id, e); });
    el.addEventListener('pointerleave', () => this.setHover(null));
    el.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
    el.addEventListener('pointerup', e => { if (!down) return; const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); if (moved < 8 && performance.now() - down.t < 600) { const id = pickAt(e); if (id) this.onEnter(id); } down = null; });
    this.controls.addEventListener('change', () => { this.dirty = true; });
  }
  setHover(id, e) {
    if (this.hoverId === id) { if (id && e) this.onHover(id, e); return; }
    this.hoverId = id; this.el.style.cursor = id ? 'pointer' : '';
    this.labelsEl.querySelectorAll('.tlabel').forEach(l => l.classList.toggle('hot', l.dataset.loc === id));
    this.onHover(id, e);
  }
  setBadges(badges) {
    this.labelsEl.innerHTML = Object.entries(LOCATIONS).map(([id, [zh, en]]) => `<button class="tlabel ${id === 'studio' ? 'home' : ''}" data-loc="${id}"><b>${zh}</b><small>${en}</small>${badges[id] ? `<em>${badges[id]}</em>` : ''}</button>`).join('');
    this.labelsEl.querySelectorAll('.tlabel').forEach(b => { b.onclick = () => this.onEnter(b.dataset.loc); b.onpointerenter = e => this.setHover(b.dataset.loc, e); b.onpointerleave = () => this.setHover(null); });
    this._labelPos();
  }
  _labelPos() {
    const w = this.el.clientWidth, h = this.el.clientHeight, v = new THREE.Vector3();
    const cam = this.camera.position;
    this.labelsEl.querySelectorAll('.tlabel').forEach(l => {
      const L = this.locs[l.dataset.loc]; if (!L) return;
      v.copy(L.anchor); v.y += L.g.position.y; v.project(this.camera);
      const vis = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      l.style.display = vis ? '' : 'none';
      if (vis) { l.style.transform = `translate(-50%,-100%) translate(${((v.x + 1) / 2 * w).toFixed(1)}px,${((1 - v.y) / 2 * h).toFixed(1)}px)`; l.style.zIndex = String(1000 - Math.round(cam.distanceTo(L.anchor))); }
    });
  }

  // ---------------- 相机 / 渲染循环 ----------------
  resize() {
    const w = this.el.clientWidth || 800, h = this.el.clientHeight || 600;
    this.renderer.setSize(w, h, false); this.renderer.domElement.style.width = '100%'; this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.dirty = true;
    const hm = this._homed; if (hm && !this._userMoved && (Math.abs(hm.w - w) > 40 || Math.abs(hm.h - h) > 40 || !hm.w)) this.home();
  }
  home() {
    const t = Math.tan(this.camera.fov * Math.PI / 360), a = this.camera.aspect || 1.6;
    const portrait = a < 0.9;
    let d = portrait ? Math.min(330, 105 / (2 * t * a)) : Math.min(250, Math.max(110, 150 / (2 * t * a), 82 / (2 * t)));
    const target = new THREE.Vector3(portrait ? 0 : 12, 0, portrait ? 4 : -6);
    const dir = portrait ? new THREE.Vector3(0.06, 0.8, 0.6).normalize() : new THREE.Vector3(0.1, 0.56, 0.82).normalize();
    const place = () => { this.controls.target.copy(target); this.camera.position.copy(target).addScaledVector(dir, d); this.camera.lookAt(target); this.camera.updateMatrixWorld(); };
    place(); d = this._fitHome(target, dir, d, place) || d; place();
    this.controls.maxDistance = Math.max(260, d * 1.3);
    this.scene.fog.near = d * 1.2; this.scene.fog.far = d * 2.8;
    this.controls.update(); this.dirty = true; this._homed = { aspect: a, w: this.el.clientWidth, h: this.el.clientHeight }; this._userMoved = false;
    if (this.labelsEl.children.length) this._labelPos();
  }
  // 默认视角自动取景：所有名牌都落在屏幕里、不被底部信息栏挡住（手机横屏 / iPad 竖屏也一样）
  _fitHome(target, dir, d, place) {
    const W = this.el.clientWidth, H = this.el.clientHeight; if (!W || !H || !Object.keys(this.locs).length) return d;
    const er = this.el.getBoundingClientRect(), barEl = this.el.parentElement && this.el.parentElement.querySelector('.mapbar');
    const br = barEl && barEl.offsetParent ? barEl.getBoundingClientRect() : null;
    const bar = br ? { l: br.left - er.left, r: br.right - er.left, t: br.top - er.top } : null;
    const ctl = this.el.parentElement && this.el.parentElement.querySelector('.mapctl'), cr = ctl && ctl.offsetParent ? ctl.getBoundingClientRect() : null;
    const ls = [...this.labelsEl.children].filter(l => l.offsetWidth);
    const LW = ls.length ? Math.max(...ls.map(l => l.offsetWidth)) / 2 + 6 : 64, LH = ls.length ? Math.max(...ls.map(l => l.offsetHeight)) + 16 : 62;
    const M = 8, topM = M + 16, v = new THREE.Vector3();
    const right = new THREE.Vector3(), fwd = new THREE.Vector3(dir.x, 0, dir.z).normalize(); right.crossVectors(new THREE.Vector3(0, 1, 0), fwd).normalize();
    const pitch = Math.max(0.3, Math.asin(Math.min(1, dir.y)));
    const d0 = d;
    for (let k = 0; k < 60; k++) {
      place();
      let dl = -1e9, dr = -1e9, dt = -1e9, db = -1e9;
      for (const L of Object.values(this.locs)) {
        v.copy(L.anchor); v.y += L.g.position.y; v.project(this.camera);
        const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H;
        dl = Math.max(dl, M - (x - LW)); dr = Math.max(dr, x + LW - (W - M));
        const tlim = cr && x + LW > cr.left - er.left ? cr.bottom - er.top + 4 : topM;
        dt = Math.max(dt, tlim - (y - LH));
        const blim = bar && x + LW > bar.l && x - LW < bar.r ? bar.t - 4 : H - M;
        db = Math.max(db, y - blim);
      }
      if (dl <= 0 && dr <= 0 && dt <= 0 && db <= 0) break;
      const wpp = 2 * d * Math.tan(this.camera.fov * Math.PI / 360) / H;
      // 两边都超出：先把超出量摊平（居中），再在允许范围内稍微拉远；只超出一边：往那边平移
      let zoom = 0;
      if (dl > 0 && dr > 0) { zoom = 1.6; target.addScaledVector(right, (dr - dl) / 2 * wpp * 0.9); } else if (dl > 0) target.addScaledVector(right, -dl * wpp * 0.9); else if (dr > 0) target.addScaledVector(right, dr * wpp * 0.9);
      if (dt > 0 && db > 0) { zoom = Math.max(zoom, 1.18); target.addScaledVector(fwd, (db - dt) / 2 * wpp * 0.9 / pitch); } else if (db > 0) target.addScaledVector(fwd, db * wpp * 0.9 / pitch); else if (dt > 0) target.addScaledVector(fwd, -dt * wpp * 0.9 / pitch);
      if (zoom && d < d0 * zoom) d = Math.min(d0 * zoom, d * 1.03);
    }
    return d;
  }
  start() {
    if (this.running) return; this.running = true; this.resize();
    let last = performance.now();
    const loop = now => {
      if (!this.running) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now; this.time += dt;
      this.step(dt);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
  step(dt = 1 / 60) {
    const t = this.time;
    this.controls.update();
    for (const f of this.anim) f(t, dt);
    if (this.waterMat.normalMap) this.waterMat.normalMap.offset.y = -t * 0.02;
    for (const [id, L] of Object.entries(this.locs)) {
      const target = this.hoverId === id ? 1 : 0; L.hover += (target - L.hover) * Math.min(1, dt * 10);
      L.g.position.y = L.hover * 0.6; L.glow.material.opacity = L.hover * 0.9;
    }
    this._labelPos();
    this.renderer.render(this.scene, this.camera);
  }
}
