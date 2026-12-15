// 立裁工作台：在 3D 人台上披白坯布 → 别针、抚平、捏省 → 划粉画轮廓 → 取下展平成纸样 → 存进纸样仓库
// 坯布一开始是平的，所以剪下来的形状在坯布原来的平面坐标里，就是平面纸样（真实立裁也是这样取下来修顺的）。
// 只读取人台和制版工具，不改动原来的打版、导出代码。
import * as THREE from 'three';
import { OrbitControls } from '../../vendor/OrbitControls.js';
import { RoomEnvironment } from '../../vendor/RoomEnvironment.js';
import { state, projectJSON } from '../core/store.js';
import { uid } from '../core/geom.js';
import { createBody } from '../body/bodyModel.js';
import { buildFormMesh, formTapes } from '../body/formMesh.js';
import { buildGarment } from '../sim/garment3d.js';
import { locate } from '../sim/mesher.js';
import { autoLayout } from '../patterns/blocks.js';
import { getFabric } from '../render/fabrics.js';
import { maxPixelRatio, isTouch } from '../ui/device.js';
import * as sfx from '../ui/sfx.js';
import { truePattern, detectSeams } from './flatten.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SPACING = 1.8;

/** 要做的款式 → 需要披的布块 */
const PLANS = {
  bodice: { zh: '上衣原型', garment: 'bodice', panels: ['front', 'back'] },
  skirt: { zh: '半裙', garment: 'skirt', panels: ['skirtF', 'skirtB'] },
  dress: { zh: '连衣裙', garment: 'dress', panels: ['front', 'back', 'skirtF', 'skirtB'] },
  free: { zh: '自由披挂', garment: 'bodice', panels: ['freeF', 'freeB'] },
};
function panelSpec(id, lm, M) {
  const top = lm.yNeck + 7, sk = lm.yWaist + 5;
  const S = {
    front: { zh: '前片', side: 'front', fold: true, u: [-5, M.B / 4 + 9], v: [lm.yWaist - 9, top], tip: '上衣前片：前中对折。在胸围线以上抚平、别肩线，腰部余量捏成腰省。' },
    back: { zh: '后片', side: 'back', fold: false, u: [-5, M.B / 4 + 7], v: [lm.yWaist - 9, top], tip: '上衣后片：后中开缝（左右两片）。肩胛骨下的余量可以捏成腰省。' },
    skirtF: { zh: '前裙片', side: 'front', fold: true, u: [-5, M.Hp / 4 + 11], v: [lm.yWaist - 62, sk], tip: '前裙片：前中对折。臀围线以上抚平，腰部余量捏成腰省；下摆可以放开做 A 字。' },
    skirtB: { zh: '后裙片', side: 'back', fold: false, u: [-5, M.Hp / 4 + 11], v: [lm.yWaist - 62, sk], tip: '后裙片：后中开缝，可以装拉链。' },
    freeF: { zh: '前片（自由）', side: 'front', fold: false, u: [-30, 30], v: [lm.yHip - 25, top], tip: '一大块坯布，随你披挂、打褶、做垂坠领。' },
    freeB: { zh: '后片（自由）', side: 'back', fold: false, u: [-30, 30], v: [lm.yHip - 25, top], tip: '一大块坯布，随你披挂。' },
  };
  return { id, ...S[id] };
}

export function openDrape(X) {
  if (document.getElementById('drapeWB')) return;
  const M = { ...state.M }, gender = state.gender;
  const root = document.createElement('div'); root.id = 'drapeWB'; root.className = 'dwb';
  root.innerHTML = `
    <div class="dwbar"><b>立裁工作台</b><small class="en">Draping</small>
      <span class="dwsteps"><i data-s="0">① 选布块</i><i data-s="1">② 披布 · 别针</i><i data-s="2">③ 划粉</i><i data-s="3">④ 取下展平</i></span>
      <button class="x" id="dwClose" aria-label="关闭">✕</button></div>
    <div class="dwmain"><div class="dwview" id="dwView"><div class="dwhint" id="dwHint"></div></div><aside class="dwside" id="dwSide"></aside></div>`;
  document.body.appendChild(root);
  sfx.paper();

  // ---------- 3D ----------
  const view = root.querySelector('#dwView');
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(maxPixelRatio, window.devicePixelRatio || 1));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95; renderer.outputColorSpace = THREE.SRGBColorSpace;
  view.prepend(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#e9dcc0');
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.7;
  scene.add(new THREE.HemisphereLight('#fff6ea', '#b89484', 0.6));
  const key = new THREE.DirectionalLight('#fff1e0', 2.0); key.position.set(110, 240, 190); scene.add(key);
  const fill = new THREE.DirectionalLight('#dfe6f5', 0.6); fill.position.set(-150, 80, 120); scene.add(fill);
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 3000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());

  const body = createBody(M, gender), lm = body.lm;
  const fm = buildFormMesh(body, 0.9);
  {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(fm.positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(fm.normals, 3));
    geo.setIndex(new THREE.BufferAttribute(fm.indices, 1));
    scene.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#dccbb0', roughness: 0.9 })));
    const tapeMat = new THREE.MeshStandardMaterial({ color: '#2a2224', roughness: 0.75 });
    for (const t of formTapes(body, fm.sdf, fm.grad)) {
      const curve = new THREE.CatmullRomCurve3(t.pts.map(p => new THREE.Vector3(p[0], p[1], p[2])), t.closed, 'centripetal');
      scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, t.pts.length * 3, 0.16, 6, t.closed), tapeMat));
    }
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, Math.max(10, body.y0), 16), new THREE.MeshStandardMaterial({ color: '#6d5a46', roughness: 0.5 }));
    pole.position.y = body.y0 / 2; scene.add(pole);
  }
  const tapePts = formTapes(body, fm.sdf, fm.grad).flatMap(t => t.pts);
  controls.target.set(0, (lm.yWaist + lm.yNeck) / 2 - 4, 0);
  camera.position.set(55, lm.yBust + 20, 170);
  controls.update();
  const resize = () => { const w = view.clientWidth || 600, h = view.clientHeight || 400; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  const ro = new ResizeObserver(resize); ro.observe(view); resize();

  // ---------- 状态 ----------
  const planKey = { bodice: 'bodice', skirt: 'skirt', dress: 'dress' }[({ bodice: 'bodice', dress: 'dress', skirt: 'skirt', pencil: 'skirt', circle: 'skirt', pleated: 'skirt' })[state.garmentId]] || 'bodice';
  const S = { plan: planKey, done: {}, panel: null, G: null, mesh: null, tex: null, tool: 'drag', pins: new Map(), chalk: [], closed: false, darts: [], pend: null, history: [], snap: true, flat: null, step: 0 };
  const side = root.querySelector('#dwSide'), hint = root.querySelector('#dwHint');
  const setHint = t => { hint.innerHTML = t; hint.hidden = !t; };
  const setStep = n => { S.step = n; root.querySelectorAll('.dwsteps i').forEach(i => i.classList.toggle('on', +i.dataset.s === n)); root.querySelectorAll('.dwsteps i').forEach(i => i.classList.toggle('ok', +i.dataset.s < n)); };

  // ---------- 坯布 ----------
  const pinGroup = new THREE.Group(); scene.add(pinGroup);
  const pinGeo = new THREE.SphereGeometry(0.55, 12, 8), pinMat = new THREE.MeshStandardMaterial({ color: '#b2322e', roughness: 0.3 });
  const shaftGeo = new THREE.CylinderGeometry(0.08, 0.08, 2.6, 6), shaftMat = new THREE.MeshStandardMaterial({ color: '#b9bec8', metalness: 0.9, roughness: 0.25 });
  function surfaceAt(x, y, z, off) {
    for (let it = 0; it < 6; it++) { const d = fm.sdf(x, y, z), g = fm.grad(x, y, z); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; }
    const g = fm.grad(x, y, z); return [x + g[0] * off, y + g[1] * off, z + g[2] * off, g];
  }
  function loadPanel(pid) {
    disposeMuslin();
    const P = panelSpec(pid, lm, M); S.panel = P;
    const pts = [{ x: P.u[0], y: P.v[1] }, { x: P.u[1], y: P.v[1] }, { x: P.u[1], y: P.v[0] }, { x: P.u[0], y: P.v[0] }].map(p => ({ ...p, id: uid('m') }));
    const piece = { id: 'muslin', zh: '坯布', pts, darts: [], tags: [], pair: false, symmetric: false, zone: { type: 'body', angle: P.side === 'back' ? 180 : 0 }, grain: 0, layer: 0, layout: { x: 0, y: 0 }, dy: 0 };
    const G = buildGarment({ pieces: [piece], seams: [], trims: [], body, spacing: SPACING, fabricOf: () => ({ thick: 0.3, gsm: 130 }) });
    const sim = G.sim, I = G.instances[0], f = getFabric('muslin');
    Object.assign(sim.params, { gravity: 1, stretch: 1, compress: f.phys.compress, bend: f.phys.bend, damping: 0.05, friction: f.phys.friction, iterations: 4, substeps: 10, maxStrain: 1.04 });
    // 平铺在人台前（或后）面
    let zmax = 0; for (let y = P.v[0]; y <= P.v[1]; y += 2) { const s = body.torsoAt(Math.min(body.y1 - 0.5, Math.max(body.y0 + 1, y))); zmax = Math.max(zmax, P.side === 'back' ? s.rzB : s.rzF); }
    const zp = (zmax + 5) * (P.side === 'back' ? -1 : 1);
    for (let v = 0; v < I.nV; v++) { const x = I.xy[v * 2], y = I.xy[v * 2 + 1]; sim.pos[v * 3] = x; sim.pos[v * 3 + 1] = y; sim.pos[v * 3 + 2] = zp; }
    sim.prev.set(sim.pos); sim.sewDone = true; sim.time = 1;
    S.G = G; S.I = I; S.pins = new Map(); S.chalk = []; S.closed = false; S.darts = []; S.pend = null; S.history = []; S.flat = null; S.trimmed = false;
    // 贴图：坯布 + 经纬线 + 划粉
    S.texC = document.createElement('canvas'); S.texC.width = 1024; S.texC.height = Math.round(1024 * (P.v[1] - P.v[0]) / (P.u[1] - P.u[0]));
    S.tex = new THREE.CanvasTexture(S.texC); S.tex.colorSpace = THREE.SRGBColorSpace; S.tex.anisotropy = 4;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sim.pos.subarray(0, I.nV * 3)), 3));
    const uv = new Float32Array(I.nV * 2); for (let v = 0; v < I.nV; v++) { uv[v * 2] = (I.xy[v * 2] - P.u[0]) / (P.u[1] - P.u[0]); uv[v * 2 + 1] = (I.xy[v * 2 + 1] - P.v[0]) / (P.v[1] - P.v[0]); }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(I.mesh.tris, 1)); geo.computeVertexNormals();
    S.mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: S.tex, side: THREE.DoubleSide, roughness: 0.95, alphaTest: 0.5, transparent: false }));
    scene.add(S.mesh);
    paintTex();
    // 先在前中（后中）别两根针：领口下和胸围线
    const pinAt = (u, y) => { let bi = -1, bd = 1e9; for (let v = 0; v < I.nV; v++) { const d = Math.hypot(I.xy[v * 2] - u, I.xy[v * 2 + 1] - y); if (d < bd) { bd = d; bi = v; } } if (bi >= 0) { const s = body.torsoAt(Math.min(body.y1 - 0.5, Math.max(lm.yCrotch + 6, y))); const z = (P.side === 'back' ? -s.rzB : s.rzF) * 1.02; const q = surfaceAt(0, y, z, 0.6); addPin(bi, q); } };
    // 沿前中（后中）经向线从上往下每 8 cm 别一针，坯布就像真的立裁那样先挂在中线上
    { const yTop = Math.min(P.v[1] - 4, pid.startsWith('skirt') ? lm.yWaist : (P.side === 'back' ? lm.yNeck - 1.5 : lm.yNeck - 5)), yBot = Math.max(P.v[0] + 3, lm.yCrotch + 8);
      for (let y = yTop; y >= yBot - 0.1; y -= 8) pinAt(0, y); }
    S.history = [];
    view.classList.toggle('back', P.side === 'back');
    camera.position.set(P.side === 'back' ? -55 : 55, (P.v[0] + P.v[1]) / 2 + 20, P.side === 'back' ? -170 : 170);
    controls.target.set(0, (P.v[0] + P.v[1]) / 2, 0); controls.update();
    wrap();
    setStep(1); renderSide();
    setHint('坯布已经沿中线别好、大致包在人台上了。<br>用<b>抚平</b>和<b>别针</b>让它贴住人台，余量用<b>捏省</b>收掉；<br>然后换<b>划粉</b>沿轮廓点一圈，最后「剪下、取下展平」。');
    setTimeout(() => { if (S.panel && S.panel.id === pid && S.step === 1) setHint(''); }, 9000);
  }
  function disposeMuslin() {
    if (S.mesh) { scene.remove(S.mesh); S.mesh.geometry.dispose(); S.mesh.material.dispose(); S.tex && S.tex.dispose(); }
    S.mesh = null; S.G = null; pinGroup.clear();
  }
  const uvOf = c => { const I = S.I; let x = 0, y = 0; for (let k = 0; k < 3; k++) { x += I.xy[c.tri[k] * 2] * c.w[k]; y += I.xy[c.tri[k] * 2 + 1] * c.w[k]; } return [x, y]; };
  const posOf = c => { const p = S.G.sim.pos; const o = [0, 0, 0]; for (let k = 0; k < 3; k++) for (let d = 0; d < 3; d++) o[d] += p[c.tri[k] * 3 + d] * c.w[k]; return o; };
  function paintTex() {
    const P = S.panel, c = S.texC, g = c.getContext('2d'), W = c.width, H = c.height;
    const X = u => (u - P.u[0]) / (P.u[1] - P.u[0]) * W, Y = v => H - (v - P.v[0]) / (P.v[1] - P.v[0]) * H, s = W / (P.u[1] - P.u[0]);
    g.fillStyle = '#f2e9d6'; g.fillRect(0, 0, W, H);
    g.globalAlpha = 0.07; for (let y = 0; y < H; y += 2) { g.fillStyle = y % 4 ? '#7a6a50' : '#fff'; g.fillRect(0, y, W, 1); } for (let x = 0; x < W; x += 3) { g.fillStyle = '#7a6a50'; g.fillRect(x, 0, 1, H); } g.globalAlpha = 1;
    // 5 cm 格（很淡）
    g.strokeStyle = 'rgba(120,100,70,.12)'; g.lineWidth = 1;
    for (let u = Math.ceil(P.u[0] / 5) * 5; u < P.u[1]; u += 5) { g.beginPath(); g.moveTo(X(u), 0); g.lineTo(X(u), H); g.stroke(); }
    for (let v = Math.ceil(P.v[0] / 5) * 5; v < P.v[1]; v += 5) { g.beginPath(); g.moveTo(0, Y(v)); g.lineTo(W, Y(v)); g.stroke(); }
    // 经向线（前中 / 后中）与纬向线（胸围 / 臀围）
    g.strokeStyle = '#b2322e'; g.lineWidth = Math.max(2, s * 0.18); g.setLineDash([s * 1.2, s * 0.4, s * 0.2, s * 0.4]);
    g.beginPath(); g.moveTo(X(0), 0); g.lineTo(X(0), H); g.stroke();
    const cross = P.id.startsWith('skirt') ? lm.yHip : lm.yBust;
    g.strokeStyle = '#2f5d8a'; g.beginPath(); g.moveTo(0, Y(cross)); g.lineTo(W, Y(cross)); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#b2322e'; g.font = `${Math.round(s * 1.4)}px sans-serif`; g.fillText(P.side === 'back' ? '后中 · 经向' : '前中 · 经向', X(0) + 6, s * 2.5);
    g.fillStyle = '#2f5d8a'; g.fillText(P.id.startsWith('skirt') ? '臀围线 · 纬向' : '胸围线 · 纬向', X(P.u[1]) - s * 12, Y(cross) - 6);
    // 省道标记
    for (const d of S.darts) { const [a, b, p] = [d.A, d.B, d.P]; g.strokeStyle = '#2f5d8a'; g.lineWidth = 3; g.beginPath(); g.moveTo(X(a[0]), Y(a[1])); g.lineTo(X(p[0]), Y(p[1])); g.lineTo(X(b[0]), Y(b[1])); g.stroke(); }
    // 划粉线
    if (S.chalk.length) {
      const pts = S.chalk.map(uvOf);
      g.strokeStyle = '#2f5d8a'; g.lineWidth = Math.max(3, s * 0.3); g.lineJoin = 'round'; g.lineCap = 'round';
      g.beginPath(); pts.forEach(([u, v], i) => i ? g.lineTo(X(u), Y(v)) : g.moveTo(X(u), Y(v))); if (S.closed) g.closePath(); g.stroke();
      g.fillStyle = '#2f5d8a'; for (const [u, v] of pts) { g.beginPath(); g.arc(X(u), Y(v), Math.max(4, s * 0.35), 0, 7); g.fill(); }
      // 剪掉外面
      if (S.trimmed && S.closed) { g.globalCompositeOperation = 'destination-in'; g.beginPath(); pts.forEach(([u, v], i) => i ? g.lineTo(X(u), Y(v)) : g.moveTo(X(u), Y(v))); g.closePath(); g.fillStyle = '#000'; g.fill(); g.globalCompositeOperation = 'source-over'; }
    }
    S.tex.needsUpdate = true;
  }
  function addPin(v, q) {
    const sim = S.G.sim;
    const rec = { v, w: sim.w[v], pos: q ? [q[0], q[1], q[2]] : [sim.pos[v * 3], sim.pos[v * 3 + 1], sim.pos[v * 3 + 2]] };
    // 一根针固定一小片（半径 1 格），这样不会被拉成尖角
    const I = S.I, near = [];
    for (let k = 0; k < I.nV; k++) if (Math.hypot(I.xy[k * 2] - I.xy[v * 2], I.xy[k * 2 + 1] - I.xy[v * 2 + 1]) < SPACING * 0.75) near.push(k);
    const P0 = sim.pos;
    rec.verts = near.map(k => ({ k, w: sim.w[k], off: [P0[k * 3] - P0[v * 3], P0[k * 3 + 1] - P0[v * 3 + 1], P0[k * 3 + 2] - P0[v * 3 + 2]] }));
    for (const n of rec.verts) { sim.w[n.k] = 0; }
    const g = q && q[3];
    const head = new THREE.Mesh(pinGeo, pinMat), shaft = new THREE.Mesh(shaftGeo, shaftMat);
    const grp = new THREE.Group(); grp.add(head, shaft); head.position.y = 1.3;
    grp.position.set(...rec.pos);
    const nrm = new THREE.Vector3(...(g || [0, 0, 1])).normalize();
    grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), nrm.clone().add(new THREE.Vector3(0, 0.6, 0)).normalize());
    pinGroup.add(grp); rec.obj = grp;
    S.pins.set(v, rec); S.history.push({ t: 'pin', v });
    holdPins(); sim.wake(); sfx.pin();
  }
  function removePin(v) {
    const rec = S.pins.get(v); if (!rec) return;
    for (const n of rec.verts) S.G.sim.w[n.k] = 1;
    pinGroup.remove(rec.obj); S.pins.delete(v); S.G.sim.wake();
  }
  function holdPins() {
    const p = S.G.sim.pos, q = S.G.sim.prev;
    for (const r of S.pins.values()) for (const n of r.verts) { const j = n.k * 3; p[j] = q[j] = r.pos[0] + n.off[0] * 0.85; p[j + 1] = q[j + 1] = r.pos[1] + n.off[1] * 0.85; p[j + 2] = q[j + 2] = r.pos[2] + n.off[2] * 0.85; }
  }
  /** 捏省：A、B 两点别在一起，省尖 P 固定；两条省边缝合 */
  function addDart(A, B, P) {
    const I = S.I, sim = S.G.sim;
    const ua = uvOf(A), ub = uvOf(B), up = uvOf(P);
    S.darts.push({ A: ua, B: ub, P: up });
    const near = (x, y) => { let bi = 0, bd = 1e9; for (let v = 0; v < I.nV; v++) { const d = Math.hypot(I.xy[v * 2] - x, I.xy[v * 2 + 1] - y); if (d < bd) { bd = d; bi = v; } } return bi; };
    const pairs = [], rest = [];
    const n = Math.max(3, Math.ceil(Math.hypot(ua[0] - up[0], ua[1] - up[1]) / SPACING));
    for (let k = 0; k < n; k++) { const t = k / n; const a = near(ua[0] + (up[0] - ua[0]) * t, ua[1] + (up[1] - ua[1]) * t), b = near(ub[0] + (up[0] - ub[0]) * t, ub[1] + (up[1] - ub[1]) * t); if (a !== b) { pairs.push(a, b); rest.push(0); } }
    const old = sim.sew;
    sim.setSew(Uint32Array.from([...old.i, ...pairs]), Float32Array.from([...old.r, ...rest]));
    // 把两点拉到一起：中点贴到人台表面
    const pa = posOf(A), pb = posOf(B), mid = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, (pa[2] + pb[2]) / 2];
    const q = surfaceAt(mid[0], mid[1], mid[2], 0.7);
    addPin(near(ua[0], ua[1]), q); addPin(near(ub[0], ub[1]), [q[0] + 0.01, q[1], q[2], q[3]]);
    S.history.push({ t: 'dart' });
    paintTex(); sim.wake();
  }

  // ---------- 交互 ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), tri = new THREE.Triangle(), bc = new THREE.Vector3();
  const el = renderer.domElement;
  const pick = e => {
    if (!S.mesh) return null;
    const r = el.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObject(S.mesh, false)[0]; if (!hit || !hit.face) return null;
    const P = S.mesh.geometry.attributes.position, A = new THREE.Vector3().fromBufferAttribute(P, hit.face.a), B = new THREE.Vector3().fromBufferAttribute(P, hit.face.b), C = new THREE.Vector3().fromBufferAttribute(P, hit.face.c);
    tri.set(A, B, C); tri.getBarycoord(hit.point, bc);
    // 剪掉的部分不能点
    const c = { tri: [hit.face.a, hit.face.b, hit.face.c], w: [bc.x, bc.y, bc.z], point: hit.point };
    if (S.trimmed) { const [u, v] = uvOf(c); if (!inPoly(u, v, S.chalk.map(uvOf))) return null; }
    return c;
  };
  const inPoly = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const nearestV = c => { let bi = c.tri[0], bw = -1; c.tri.forEach((v, k) => { if (c.w[k] > bw) { bw = c.w[k]; bi = v; } }); return bi; };
  let drag = null, smoothing = null;
  el.addEventListener('pointerdown', e => {
    if (e.button !== 0 && e.pointerType !== 'touch') return;
    if (S.step !== 1 && S.step !== 2) return;
    const c = pick(e); if (!c) return;
    e.stopImmediatePropagation(); e.preventDefault();
    const tool = S.tool, sim = S.G.sim;
    if (tool === 'drag') {
      const P = sim.pos, cp = c.point, R = 3.4, grabbed = [];
      for (let v = 0; v < sim.n; v++) { if (sim.w[v] === 0) continue; const dx = P[v * 3] - cp.x, dy = P[v * 3 + 1] - cp.y, dz = P[v * 3 + 2] - cp.z; if (dx * dx + dy * dy + dz * dz < R * R) grabbed.push({ v, ox: dx, oy: dy, oz: dz }); }
      if (!grabbed.length) return;
      for (const g of grabbed) sim.w[g.v] = 0;
      const n = new THREE.Vector3(); camera.getWorldDirection(n);
      drag = { grabbed, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, cp) };
      controls.enabled = false; el.setPointerCapture(e.pointerId); sim.wake();
    } else if (tool === 'pin') {
      const v = nearestV(c);
      for (const [pv, r] of S.pins) if (Math.hypot(r.pos[0] - c.point.x, r.pos[1] - c.point.y, r.pos[2] - c.point.z) < 1.6) { removePin(pv); sfx.tap(); return; }
      const p = c.point, d = fm.sdf(p.x, p.y, p.z);
      addPin(v, d < 3.5 ? surfaceAt(p.x, p.y, p.z, 0.6) : null);
    } else if (tool === 'smooth') {
      smoothing = { last: c.point.clone() }; controls.enabled = false; el.setPointerCapture(e.pointerId); smoothAt(c.point);
    } else if (tool === 'dart') {
      if (!S.pend) { S.pend = [c]; setHint('捏省：再点省道的另一边（要捏掉的量就是两点之间的距离）'); }
      else if (S.pend.length === 1) { S.pend.push(c); setHint('捏省：最后点一下省尖（一般在胸点或臀部最高处下方 2–3 cm）'); }
      else { addDart(S.pend[0], S.pend[1], c); S.pend = null; setHint('省道别好了。可以继续捏下一个，或换别的工具。'); }
      sfx.tap();
    } else if (tool === 'chalk') {
      if (S.closed) return;
      let cc = c;
      if (S.snap) { // 吸附到标记带
        const p = c.point; let bt = null, bd = 2.2;
        for (const t of tapePts) { const d = Math.hypot(t[0] - p.x, t[1] - p.y, t[2] - p.z); if (d < bd) { bd = d; bt = t; } }
        if (bt) { const sp = S.G.sim.pos; let bv = -1, bvd = 1e9; for (let v = 0; v < S.I.nV; v++) { const d = Math.hypot(sp[v * 3] - bt[0], sp[v * 3 + 1] - bt[1], sp[v * 3 + 2] - bt[2]); if (d < bvd) { bvd = d; bv = v; } } if (bv >= 0 && bvd < 3) cc = { tri: [bv, bv, bv], w: [1, 0, 0] }; }
      }
      if (S.chalk.length >= 3) { const a = uvOf(S.chalk[0]), b = uvOf(cc); if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 2.2) { S.closed = true; S.history.push({ t: 'close' }); paintTex(); renderSide(); sfx.snip(1); return; } }
      S.chalk.push({ tri: cc.tri, w: cc.w }); S.history.push({ t: 'chalk' }); paintTex(); renderSide(); sfx.tap();
    }
  }, { capture: true });
  const smoothAt = p => {
    const sim = S.G.sim, P = sim.pos, R = 4.5;
    for (let v = 0; v < sim.n; v++) {
      if (sim.w[v] === 0) continue;
      const j = v * 3, dx = P[j] - p.x, dy = P[j + 1] - p.y, dz = P[j + 2] - p.z, dd = Math.sqrt(dx * dx + dy * dy + dz * dz); if (dd > R) continue;
      const d = fm.sdf(P[j], P[j + 1], P[j + 2]); if (d < 0.9) continue;
      const g = fm.grad(P[j], P[j + 1], P[j + 2]), k = Math.min(0.7, (d - 0.8) * 0.5) * (1 - dd / R);
      P[j] -= g[0] * k; P[j + 1] -= g[1] * k; P[j + 2] -= g[2] * k; sim.prev[j] = P[j]; sim.prev[j + 1] = P[j + 1]; sim.prev[j + 2] = P[j + 2];
    }
    sim.wake();
  };
  el.addEventListener('pointermove', e => {
    if (!drag && !smoothing) return;
    const r = el.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (drag) {
      const hp = new THREE.Vector3(); if (!ray.ray.intersectPlane(drag.plane, hp)) return;
      const sim = S.G.sim, P = sim.pos, Q = sim.prev;
      for (const g of drag.grabbed) { const j = g.v * 3; P[j] = Q[j] = hp.x + g.ox; P[j + 1] = Q[j + 1] = hp.y + g.oy; P[j + 2] = Q[j + 2] = hp.z + g.oz; }
      sim.wake();
    } else if (smoothing) { const hit = ray.intersectObject(S.mesh, false)[0]; if (hit) smoothAt(hit.point); }
  });
  const up = () => {
    if (drag) { const sim = S.G.sim; for (const g of drag.grabbed) sim.w[g.v] = 1; holdPins(); drag = null; sim.wake(); }
    if (smoothing) smoothing = null;
    controls.enabled = true;
  };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);

  function undo() {
    const h = S.history.pop(); if (!h) return;
    if (h.t === 'pin') removePin(h.v);
    else if (h.t === 'chalk') S.chalk.pop();
    else if (h.t === 'close') { S.closed = false; S.trimmed = false; }
    else if (h.t === 'dart') { S.darts.pop(); const a = S.history.pop(), b = S.history.pop(); [a, b].forEach(x => x && x.t === 'pin' && removePin(x.v)); }
    paintTex(); renderSide();
  }

  // ---------- 取下 → 展平 ----------
  function takeOff() {
    if (!S.closed) return;
    const poly = S.chalk.map(uvOf);
    const P = S.panel;
    const res = truePattern(poly, S.darts, { fold: P.fold, smooth: 2 });
    // 每个点、每条边（每 1 cm 一个采样）在人台上的位置（用于自动找缝合线）
    const meshL = { xy: S.I.xy, tris: S.I.mesh.tris }, sp = S.G.sim.pos;
    const at = (x, y) => { const m = x < 0 && P.fold; const L = locate(meshL, m ? -x : x, y); if (!L) return null; const o = [0, 0, 0]; for (const [vv, ww] of [[L.a, L.u], [L.b, L.v], [L.c, L.w]]) for (let d = 0; d < 3; d++) o[d] += sp[vv * 3 + d] * ww; if (m) o[0] = -o[0]; return o; };
    const p3 = res.pts.map(p => at(p.x, p.y));
    const e3 = res.pts.map((p, i) => { const q = res.pts[(i + 1) % res.pts.length], n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y))); const a = []; for (let k = 0; k <= n; k++) { const r = at(p.x + (q.x - p.x) * k / n, p.y + (q.y - p.y) * k / n); if (r) a.push(r); } return a; });
    S.flat = { ...res, p3, e3, name: P.zh, fold: P.fold };
    S.trimmed = true; paintTex();
    setStep(3); renderSide(); sfx.snip(3);
  }
  function keepPiece() {
    const P = S.panel, F = S.flat; if (!F) return;
    S.done[P.id] = { spec: P, pts: F.pts, darts: F.darts, p3: F.p3, e3: F.e3, name: F.name, fold: F.fold, img: renderer.domElement.toDataURL('image/jpeg', 0.8) };
    disposeMuslin(); S.panel = null; S.flat = null; setStep(0); renderSide(); sfx.thunk();
  }

  /** 把收下的布块做成纸样 + 自动找缝合线，存进仓库 */
  async function save(open) {
    const list = Object.values(S.done); if (!list.length) return;
    const pieces = list.map(d => {
      const pts = d.pts.map(p => ({ id: uid('p'), x: +p.x.toFixed(2), y: +p.y.toFixed(2) }));
      const darts = (d.darts || []).map(k => ({ a: pts[k[0]].id, apex: pts[k[1]].id, b: pts[k[2]].id }));
      return { id: uid('dr'), zh: '立裁' + d.name, en: 'Draped ' + d.spec.id, pts, darts, tags: [], pair: !d.fold, symmetric: !!d.fold, zone: { type: 'body', angle: d.spec.side === 'back' ? 180 : 0 }, grain: 0, layer: 0, layout: { x: 0, y: 0 }, dy: 0, fabric: null, _p3: d.p3, _e3: d.e3, _fold: d.fold };
    });
    const seams = detectSeams(pieces, lm);
    pieces.forEach(p => { delete p._p3; delete p._e3; delete p._fold; });
    try { autoLayout(pieces, lm); } catch (e) { let x = 0; for (const p of pieces) { p.layout = { x, y: 0 }; x += 60; } }
    const plan = PLANS[S.plan];
    const doc = JSON.parse(projectJSON());
    Object.assign(doc, { pieces, seams, trims: [], garmentId: plan.garment, params: {}, edgeTrims: { lace: false, cuffLace: false, pearls: false, belt: false }, M, sizeId: state.sizeId, gender, fabric: { ...state.fabric, image: null } });
    const rec = { id: 'v' + Date.now().toString(36), date: Date.now(), name: `立裁${plan.zh} · ${list.map(d => d.name).join('、')}`, doc: JSON.stringify(doc), img: list[0].img, edited: true, draped: true,
      garmentId: plan.garment, gender, sizeId: state.sizeId, system: state.system, fabricId: state.fabric.id };
    await X.putVault(rec);
    X.toast(`已存进纸样仓库：${rec.name}（自动配了 ${seams.length} 条缝合线）`);
    if (open) { close(); X.vaultLoad(rec, null); }
    else renderSide();
    return { rec, seams };
  }

  // ---------- 侧栏 ----------
  function renderSide() {
    const plan = PLANS[S.plan];
    if (S.step === 0 || !S.panel) {
      setStep(0);
      setHint('');
      side.innerHTML = `<h3>做什么</h3><div class="seg dwplan">${Object.entries(PLANS).map(([k, p]) => `<button data-plan="${k}" class="${S.plan === k ? 'on' : ''}">${p.zh}</button>`).join('')}</div>
        <p class="note">人台是当前号型 ${esc(state.sizeId)}。只披右半身：前中、后中对着标记带，取下后自动对称或成对。</p>
        <h3>布块</h3><div class="dwpanels">${plan.panels.map(id => { const P = panelSpec(id, lm, M), d = S.done[id]; return `<button class="dwpanel ${d ? 'done' : ''}" data-panel="${id}">${d ? `<img src="${d.img}" alt="">` : '<span class="ic">▭</span>'}<b>${P.zh}</b><small>${d ? '已取下 · 点一下重新披' : `${Math.round(P.u[1] - P.u[0])} × ${Math.round(P.v[1] - P.v[0])} cm 坯布${P.fold ? ' · 前中对折' : ''}`}</small></button>`; }).join('')}</div>
        <div class="dwsave"><button id="dwSave" ${Object.keys(S.done).length ? '' : 'disabled'}>存进纸样仓库</button><button id="dwSaveOpen" class="pri" ${Object.keys(S.done).length ? '' : 'disabled'}>存进并打开缝合</button></div>
        <p class="note">存进去时会按布块在人台上的位置，自动找出肩缝、侧缝、腰缝、后中缝。</p>`;
      side.querySelectorAll('[data-plan]').forEach(b => b.onclick = () => { S.plan = b.dataset.plan; renderSide(); });
      side.querySelectorAll('[data-panel]').forEach(b => b.onclick = () => loadPanel(b.dataset.panel));
      side.querySelector('#dwSave').onclick = () => save(false);
      side.querySelector('#dwSaveOpen').onclick = () => save(true);
      return;
    }
    if (S.step === 3 && S.flat) {
      side.innerHTML = `<h3>${esc(S.panel.zh)} · 展平</h3>${flatSVG(S.flat)}
        <p class="note">已修顺轮廓${S.flat.darts.length ? `、修正了 ${S.flat.darts.length} 个省道（两条省边等长）` : ''}${S.flat.fold ? '，并按前中对折展开成整片' : '，会裁左右两片'}。净样 ${S.flat.w.toFixed(1)} × ${S.flat.h.toFixed(1)} cm，缝份在导出打版图时加。</p>
        <div class="actions"><button id="dwBack">回去再改</button><button id="dwKeep" class="pri">收下这片</button></div>`;
      side.querySelector('#dwBack').onclick = () => { S.trimmed = false; S.flat = null; paintTex(); setStep(2); renderSide(); };
      side.querySelector('#dwKeep').onclick = keepPiece;
      return;
    }
    const T = [['drag', '✋ 拖布', '拖动坯布，把它绕到人台侧面、后面'], ['pin', '📍 别针', '点一下别针，点针头可以拔掉'], ['smooth', '〰 抚平', '在布上来回抹，让坯布贴住人台'], ['dart', '◁ 捏省', '依次点：省道一边、另一边、省尖'], ['chalk', '✎ 划粉', '沿想要的轮廓一点一点点，回到起点就闭合']];
    side.innerHTML = `<h3>${esc(S.panel.zh)}</h3><p class="note">${esc(S.panel.tip)}</p>
      <div class="dwtools">${T.map(([k, zh, t]) => `<button data-tool="${k}" class="${S.tool === k ? 'on' : ''}" title="${t}">${zh}</button>`).join('')}</div>
      <p class="dwtip">${T.find(t => t[0] === S.tool)[2]}</p>
      ${S.tool === 'chalk' ? `<label class="dwsnap"><input type="checkbox" id="dwSnap" ${S.snap ? 'checked' : ''}> 靠近标记带时吸附过去</label>
        <p class="note">已点 ${S.chalk.length} 个点${S.closed ? ' · <b>轮廓已闭合</b>' : '（至少 3 个，点回起点闭合）'}</p>` : ''}
      <div class="dwrow"><button id="dwWrap">重新包到人台上</button><button id="dwUndo" ${S.history.length ? '' : 'disabled'}>撤销</button><button id="dwReset">重新披</button></div>
      <p class="note">别针 ${S.pins.size} · 省道 ${S.darts.length}</p>
      <div class="actions"><button id="dwList">返回布块</button><button id="dwTake" class="pri" ${S.closed ? '' : 'disabled'}>✂ 剪下、取下展平</button></div>`;
    side.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => { S.tool = b.dataset.tool; S.pend = null; setHint(''); if (S.tool === 'chalk') setStep(2); else setStep(1); renderSide(); });
    const sn = side.querySelector('#dwSnap'); if (sn) sn.onchange = e => { S.snap = e.target.checked; };
    side.querySelector('#dwUndo').onclick = undo;
    side.querySelector('#dwReset').onclick = () => loadPanel(S.panel.id);
    side.querySelector('#dwList').onclick = () => { disposeMuslin(); S.panel = null; renderSide(); };
    side.querySelector('#dwTake').onclick = takeOff;
    side.querySelector('#dwWrap').onclick = wrap;
  }
  /** 快速包到人台上：没别针的部分按人台的弧度绕过去（之后还要抚平、别针） */
  function wrap() {
    const sim = S.G.sim, I = S.I, back = S.panel.side === 'back';
    for (let v = 0; v < I.nV; v++) {
      if (sim.w[v] === 0) continue;
      const x = I.xy[v * 2], y = I.xy[v * 2 + 1];
      const yc = Math.min(body.y1 - 0.5, Math.max(lm.yCrotch + 6, y)), s = body.torsoAt(yc);
      const rx = s.rx + 1.5, rz = (back ? s.rzB : s.rzF) + 1.5, R = (rx + rz) / 2;
      const th = x / R; const X = rx * Math.sin(th), Z = Math.cos(th) * rz * (back ? -1 : 1);
      const j = v * 3; sim.pos[j] = X; sim.pos[j + 1] = y; sim.pos[j + 2] = Z;
    }
    sim.prev.set(sim.pos); holdPins(); sim.wake(); sfx.paper();
  }
  function flatSVG(F) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of F.pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const pad = 4, w = x1 - x0 + pad * 2, h = y1 - y0 + pad * 2;
    const T = p => `${(p.x - x0 + pad).toFixed(2)} ${(y1 - p.y + pad).toFixed(2)}`;
    const grid = []; for (let x = Math.ceil(x0 / 5) * 5; x < x1; x += 5) grid.push(`<line x1="${x - x0 + pad}" y1="0" x2="${x - x0 + pad}" y2="${h}"/>`); for (let y = Math.ceil(y0 / 5) * 5; y < y1; y += 5) grid.push(`<line x1="0" y1="${y1 - y + pad}" x2="${w}" y2="${y1 - y + pad}"/>`);
    return `<svg class="dwflat" viewBox="0 0 ${w.toFixed(1)} ${h.toFixed(1)}"><g stroke="rgba(38,50,74,.12)" stroke-width="0.15">${grid.join('')}</g>
      <path d="M${F.pts.map(T).join('L')}Z" fill="rgba(239,227,201,.85)" stroke="#26324a" stroke-width="0.4"/>
      ${F.fold ? `<line x1="${-x0 + pad}" y1="0" x2="${-x0 + pad}" y2="${h}" stroke="#b2322e" stroke-width="0.3" stroke-dasharray="1.5 0.6 0.3 0.6"/>` : ''}
      ${F.darts.map(k => { const [a, p, b] = k.map(i => F.pts[i]); return `<path d="M${T(a)}L${T(p)}L${T(b)}" fill="none" stroke="#2f5d8a" stroke-width="0.35"/>`; }).join('')}
      <line x1="${(x0 + x1) / 2 - x0 + pad}" y1="${h * 0.3}" x2="${(x0 + x1) / 2 - x0 + pad}" y2="${h * 0.7}" stroke="#b2322e" stroke-width="0.3" marker-end="url(#dwArr)"/>
      <defs><marker id="dwArr" viewBox="0 0 6 6" refX="3" refY="3" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0L6 3L0 6z" fill="#b2322e"/></marker></defs></svg>`;
  }

  // ---------- 循环 ----------
  let raf = 0, alive = true, last = performance.now();
  const loop = () => {
    if (!alive) return;
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (S.G) {
      const sim = S.G.sim;
      if (!drag && sim.settled === false) { sim.step(1 / 60); holdPins(); }
      const pos = S.mesh.geometry.attributes.position; pos.array.set(sim.pos.subarray(0, S.I.nV * 3)); pos.needsUpdate = true; S.mesh.geometry.computeVertexNormals();
    }
    controls.update(); renderer.render(scene, camera);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  function close() {
    alive = false; cancelAnimationFrame(raf); ro.disconnect(); disposeMuslin(); renderer.dispose(); root.remove(); X.onDrapeClose && X.onDrapeClose();
  }
  root.querySelector('#dwClose').onclick = close;
  const esc2 = e => { if (e.key === 'Escape' && document.getElementById('drapeWB')) { e.stopImmediatePropagation(); close(); document.removeEventListener('keydown', esc2, true); } };
  document.addEventListener('keydown', esc2, true);
  renderSide(); setStep(0);
  // 测试与调试用
  root._dbg = { S, loadPanel, addPin, addDart, takeOff, keepPiece, save, wrap, pickUV: (u, v) => { const L = locate({ xy: S.I.xy, tris: S.I.mesh.tris }, u, v); return L ? { tri: [L.a, L.b, L.c], w: [L.u, L.v, L.w] } : null; }, chalkUV: (u, v) => { const c = root._dbg.pickUV(u, v); S.chalk.push(c); paintTex(); renderSide(); }, close: () => { S.closed = true; paintTex(); renderSide(); }, smoothAll: () => { const sim = S.G.sim; for (let k = 0; k < 40; k++) for (let v = 0; v < sim.n; v += 7) smoothAt({ x: sim.pos[v * 3], y: sim.pos[v * 3 + 1], z: sim.pos[v * 3 + 2] }); }, camera, renderer, body, lm, M };
  return root;
}
