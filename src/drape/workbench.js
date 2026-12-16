// 立裁工作台
// 在 3D 人台上披白坯布 → 别针、抚平、捏省、褶裥、抽褶 → 划粉、剪口 → 取下展平成纸样 → 存进纸样仓库
// 每个立裁项目自动保存（坯布在人台上的样子、针、省、划粉、已取下的布块和版本），随时可以接着做。
// 坯布一开始是平的，剪下来的形状在坯布原来的平面坐标里就是平面纸样（真实立裁也是这样取下来修顺的）。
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
import { maxPixelRatio } from '../ui/device.js';
import * as sfx from '../ui/sfx.js';
import { truePattern, detectSeams, patternMarks } from './flatten.js';
import { makeClothCollision } from './volume.js';
import { DEMOS, INTRO, wizardSteps, TEMPLATES } from './easy.js';
import { buildSupports, defaultSupports, hasSupports, PAD_TYPES, CRIN_TYPES, bodyKey } from '../sim/supports.js';
import { PLANS, ADDONS, panelSpec, DRAPE_LESSONS } from './panels.js';
import { listProjects, getProject, putProject, deleteProject, newId, f32ToB64, b64ToF32, projectFile, parseProjectFile } from './store.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SPACING = 1.8;
const TRY_FABRICS = [['muslin', '坯布'], ['satin', '缎面'], ['crepe', '双绉'], ['chiffon', '雪纺'], ['wool', '羊毛呢'], ['denim', '牛仔'], ['jersey', '针织']];
const TOOLS = [['drag', '✋ 拖布', '拖动坯布，把它绕到人台侧面、后面。拖别针头可以挪动别针。'], ['pin', '📍 别针', '点一下别针：靠近人台就别到人台上；布被拉开、悬在空中时就别在空中（橙色针）。点针头拔掉。'],
  ['tack', '🧷 布别布', '依次点两处布，把它们别在一起（不别到人台上）：捏出鼓包、固定翻折、做垂坠。离得远会慢慢拉过去。'], ['fold', '↩ 翻折', '依次点：折线的两端、要翻过去的那一边。端点点在布边附近 = 一直折到布边；点在布中间 = 折到那里为止（比如驳头的翻折止点）。'],
  ['twist', '🌀 扭转', '按住布左右拖动，把这一小块布扭转；松手后自动用针别住。'],
  ['smooth', '〰 抚平', '在布上来回抹，让坯布贴住人台（或垫棉、裙撑）'], ['dart', '◁ 捏省', '依次点：省道一边、另一边、省尖'],
  ['pleat', '▥ 褶裥', '依次点：褶的一边、另一边、压线止点'], ['gather', '≋ 抽褶', '依次点抽褶的两端，这一段会收拢起皱'], ['chalk', '✎ 划粉', '沿想要的轮廓一点一点点，回到起点就闭合'], ['notch', '▾ 剪口', '在划粉线上点对位记号'],
  ['tape', '▬ 标记带', '在人台上点出你自己的款式线，划粉可以吸附上去'], ['measure', '📏 软尺', '点两个点，量直线距离和布上的长度']];
const TOOLS_ZH = Object.fromEntries(TOOLS.map(([k, zh]) => [k, zh]));
const when = t => { const d = (Date.now() - t) / 1000; return d < 60 ? '刚刚' : d < 3600 ? Math.round(d / 60) + ' 分钟前' : d < 86400 ? Math.round(d / 3600) + ' 小时前' : new Date(t).toLocaleDateString('zh-CN'); };

export async function openDrape(X, opts = {}) {
  if (document.getElementById('drapeWB')) return document.getElementById('drapeWB');
  const root = document.createElement('div'); root.id = 'drapeWB'; root.className = 'dwb';
  root.innerHTML = `
    <div class="dwbar"><b>立裁工作台</b><small class="en">Draping</small><span class="dwproj" id="dwProjName"></span>
      <span class="dwsteps"><i data-s="0">① 选布块</i><i data-s="1">② 披布 · 别针</i><i data-s="2">③ 划粉</i><i data-s="3">④ 取下展平</i></span>
      <span class="dwsaved" id="dwSaved"></span>
      <span class="dwmode" title="新手模式：一步一步来，每步只有要用的工具，还能让系统帮你做；专业模式：全部工具"><button data-mode="easy">新手</button><button data-mode="pro">专业</button></span>
      <button class="dwq" id="dwIntroBtn" title="立裁怎么玩">？</button><button class="x" id="dwClose" aria-label="关闭">✕</button></div>
    <div class="dwmain"><div class="dwview" id="dwView"><div class="dwhint" id="dwHint" hidden></div><div class="dwlesson" id="dwLesson" hidden></div><div class="dwdemo" id="dwDemo" hidden></div></div><aside class="dwside" id="dwSide"></aside></div>
    <div class="dwintro" id="dwIntro" hidden></div>`;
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
  controls.enableDamping = true; controls.zoomSpeed = 1.6; controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());
  const resize = () => { const w = view.clientWidth || 600, h = view.clientHeight || 400; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  const ro = new ResizeObserver(resize); ro.observe(view); resize();

  // ---------- 人台 ----------
  const formGroup = new THREE.Group(), tapeGroup = new THREE.Group(), pinGroup = new THREE.Group(), fxGroup = new THREE.Group(), supGroup = new THREE.Group(), layerGroup = new THREE.Group(), tackGroup = new THREE.Group();
  scene.add(formGroup, tapeGroup, pinGroup, fxGroup, supGroup, layerGroup, tackGroup);
  let body = null, lm = null, fm = null, formMesh = null, M = null, gender = null, stdTapePts = [], tapePts = [];
  let fmA = null, fmN = null, meshA = null, meshN = null;   // 带手臂 / 不带手臂的人台
  function setForm(M2, g2) {
    if (body && M && JSON.stringify(M) === JSON.stringify(M2) && gender === g2) return;
    M = { ...M2 }; gender = g2;
    formGroup.clear();
    body = createBody(M, gender); lm = body.lm; fm = fmA = buildFormMesh(body, 0.9); fmN = null; meshN = null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(fm.positions, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(fm.normals, 3)); geo.setIndex(new THREE.BufferAttribute(fm.indices, 1));
    formMesh = meshA = new THREE.Mesh(geo, formMat); formGroup.add(formMesh); S.armsOn = true;
    const tapeMat = new THREE.MeshStandardMaterial({ color: '#2a2224', roughness: 0.75 });
    const tapes = formTapes(body, fm.sdf, fm.grad);
    for (const t of tapes) { const curve = new THREE.CatmullRomCurve3(t.pts.map(p => new THREE.Vector3(p[0], p[1], p[2])), t.closed, 'centripetal'); formGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, t.pts.length * 3, 0.16, 6, t.closed), tapeMat)); }
    stdTapePts = tapes.flatMap(t => t.pts);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, Math.max(10, body.y0), 16), new THREE.MeshStandardMaterial({ color: '#6d5a46', roughness: 0.5 })); pole.position.y = body.y0 / 2; formGroup.add(pole);
    camera.position.set(55, lm.yBust + 20, 170); controls.target.set(0, (lm.yWaist + lm.yNeck) / 2 - 4, 0); controls.update();
  }
  // 支撑物（垫棉、裙撑）：和人台合在一起算「表面」
  let SUP = buildSupports(null);
  const sdfAll = (x, y, z) => SUP.any ? Math.min(fm.sdf(x, y, z), SUP.sdf(x, y, z)) : fm.sdf(x, y, z);
  const gradAll = (x, y, z) => SUP.any && SUP.sdf(x, y, z) < fm.sdf(x, y, z) ? SUP.grad(x, y, z) : fm.grad(x, y, z);
  const formMat = new THREE.MeshStandardMaterial({ color: '#dccbb0', roughness: 0.9 });
  /** 不带手臂的人台：布直接碰人台的距离场（不会被手臂卡住、扯长） */
  function noArmCollide(p, i, margin, nn) {
    const x = p[i], y = p[i + 1], z = p[i + 2], d = fmN.sdf(x, y, z); if (d >= margin) return false;
    const g = fmN.grad(x, y, z), k = margin - d; p[i] += g[0] * k; p[i + 1] += g[1] * k; p[i + 2] += g[2] * k;
    nn[0] = g[0]; nn[1] = g[1]; nn[2] = g[2]; nn[3] = k; return true;
  }
  const baseCollide = () => S.armsOn ? body.collide : noArmCollide;
  /** 装上 / 取下手臂：真实的立裁人台没有手臂，披衣身时手臂会把布卡住；做袖子时再装上 */
  function useArms(on) {
    if (!on && !fmN) {
      fmN = buildFormMesh(body, 0.9, { arms: false });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(fmN.positions, 3)); g.setAttribute('normal', new THREE.BufferAttribute(fmN.normals, 3)); g.setIndex(new THREE.BufferAttribute(fmN.indices, 1));
      meshN = new THREE.Mesh(g, formMat); formGroup.add(meshN);
    }
    S.armsOn = !!on; fm = on ? fmA : fmN; formMesh = on ? meshA : meshN;
    meshA.visible = !!on; if (meshN) meshN.visible = !on;
    if (S.G) { S.G.sim.collider = SUP.collide(baseCollide()); S.G.sim.wake(); }
  }
  function surfaceAt(x, y, z, off) {
    for (let it = 0; it < 8; it++) { const d = sdfAll(x, y, z), g = gradAll(x, y, z); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; }
    const g = gradAll(x, y, z); return [x + g[0] * off, y + g[1] * off, z + g[2] * off, g];
  }
  const padMat = new THREE.MeshStandardMaterial({ color: '#efe4cf', roughness: 0.95 }), tulleMat = new THREE.MeshStandardMaterial({ color: '#fbf6ee', roughness: 0.9, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false }), hoopMat = new THREE.LineBasicMaterial({ color: '#a8916b' });
  function refreshSupports() {
    SUP = buildSupports(S.proj && S.proj.supports, body, fm.sdf);
    supGroup.clear();
    for (const it of SUP.items) {
      if (it.type === 'ell') { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), padMat); m.position.set(...it.c); m.scale.set(...it.r); supGroup.add(m); }
      else {
        const NY = 28, NA = 56, pos = [], idx = [];
        for (let i = 0; i <= NY; i++) { const y = it.yTop - (it.yTop - it.yBot) * i / NY, r = it.at(y); for (let a = 0; a <= NA; a++) { const th = a / NA * Math.PI * 2, c = Math.cos(th); pos.push(r.ax * Math.sin(th), y, c * (c >= 0 ? r.azF : r.azB)); } }
        for (let i = 0; i < NY; i++) for (let a = 0; a < NA; a++) { const k = i * (NA + 1) + a; idx.push(k, k + NA + 1, k + 1, k + 1, k + NA + 1, k + NA + 2); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
        supGroup.add(new THREE.Mesh(g, tulleMat));
        for (let i = 4; i <= NY; i += 6) { const pts = []; for (let a = 0; a <= NA; a++) { const k = (i * (NA + 1) + a) * 3; pts.push(new THREE.Vector3(pos[k], pos[k + 1], pos[k + 2])); } supGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), hoopMat)); }
      }
    }
    if (S.G) { S.G.sim.collider = SUP.collide(baseCollide()); S.G.sim.wake(); }
  }
  const userTapeMat = new THREE.MeshStandardMaterial({ color: '#b2322e', roughness: 0.6 });
  const densify = t => { const o = []; for (let i = 0; i + 1 < t.length; i++) { const a = t[i], b = t[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]))); for (let k = 0; k < n; k++) o.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, a[2] + (b[2] - a[2]) * k / n]); } if (t.length) o.push(t[t.length - 1]); return o; };
  function drawUserTapes() {
    tapeGroup.clear();
    const all = [...(S.proj?.tapes || []), ...(S.tapeDraft.length >= 2 ? [S.tapeDraft] : [])];
    for (const t of all) { if (t.length < 2) continue; const curve = new THREE.CatmullRomCurve3(t.map(p => new THREE.Vector3(p[0], p[1], p[2])), false, 'centripetal'); tapeGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, t.length * 6, 0.2, 6, false), userTapeMat)); }
    for (const p of S.tapeDraft) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), userTapeMat); m.position.set(p[0], p[1], p[2]); tapeGroup.add(m); }
    tapePts = [...stdTapePts, ...(S.proj?.tapes || []).flatMap(t => densify(t))];
  }

  // ---------- 状态 ----------
  const S = { proj: null, screen: 'projects', panel: null, ps: null, G: null, I: null, mesh: null, mirrorMesh: null, tex: null, texC: null,
    tool: 'drag', pins: new Map(), pend: null, history: [], snap: true, heat: false, mirror: false, tryFab: 'muslin', gatherRatio: 0.6, tapeDraft: [], measure: [], flat: null, snapped: 0, taken: false, dragPin: false, pull: false, autoTack: true, supOpen: false, tackAnim: [] };
  const side = root.querySelector('#dwSide'), hint = root.querySelector('#dwHint'), lessonEl = root.querySelector('#dwLesson');
  // 小屏默认收起课程清单，只显示当前这一步；点一下展开/收起
  if (innerWidth < 900 || innerHeight < 560) lessonEl.classList.add('mini');
  lessonEl.onclick = () => lessonEl.classList.toggle('mini');
  const setHint = t => { hint.innerHTML = t || ''; hint.hidden = !t; };
  const setStep = n => root.querySelectorAll('.dwsteps i').forEach(i => { i.classList.toggle('on', +i.dataset.s === n); i.classList.toggle('ok', n >= 0 && +i.dataset.s < n); });
  const savedEl = root.querySelector('#dwSaved');
  const showSaved = t => { savedEl.textContent = t; savedEl.classList.add('on'); clearTimeout(showSaved.t); showSaved.t = setTimeout(() => savedEl.classList.remove('on'), 1500); };
  const planOf = () => PLANS[S.proj.plan] || PLANS.bodice;
  const panelIds = () => [...planOf().panels, ...(S.proj.addons || [])];

  // ---------- 保存 ----------
  let saveT = 0, lastThumb = 0;
  function serializePanel() {
    if (!S.panel || !S.G || !S.ps) return;
    const ps = S.ps, sim = S.G.sim;
    ps.pos = f32ToB64(new Float32Array(sim.pos));
    ps.pins = [...S.pins.values()].map(r => ({ v: r.v, pos: r.pos, verts: r.verts.map(n => ({ k: n.k, off: n.off })) }));
    ps.started = true;
  }
  function saveSoon(immediate) {
    if (!S.proj) return Promise.resolve();
    clearTimeout(saveT);
    const go = async () => {
      serializePanel();
      if (Date.now() - lastThumb > 8000 && S.mesh) { lastThumb = Date.now(); S.proj.thumb = thumb(); }
      try { await putProject(S.proj); showSaved('已自动保存'); } catch (e) { console.error(e); showSaved('保存失败：浏览器存储空间不足'); }
    };
    if (immediate) return go();
    saveT = setTimeout(go, 700); return Promise.resolve();
  }
  function thumb() { const c = document.createElement('canvas'), src = renderer.domElement, h = 120, w = Math.max(1, Math.round(h * src.width / Math.max(1, src.height))); c.width = w; c.height = h; c.getContext('2d').drawImage(src, 0, 0, w, h); return c.toDataURL('image/jpeg', 0.7); }

  // ---------- 坯布 ----------
  const pinGeo = new THREE.SphereGeometry(0.55, 12, 8), pinMat = new THREE.MeshStandardMaterial({ color: '#b2322e', roughness: 0.3 });
  const shaftGeo = new THREE.CylinderGeometry(0.08, 0.08, 2.6, 6), shaftMat = new THREE.MeshStandardMaterial({ color: '#b9bec8', metalness: 0.9, roughness: 0.25 });
  const tackMat = new THREE.MeshStandardMaterial({ color: '#2f5d8a', roughness: 0.3 }), airMat = new THREE.MeshStandardMaterial({ color: '#d79a2b', roughness: 0.3 });
  function simParams() {
    const sim = S.G.sim, f = getFabric(S.tryFab || 'muslin'), bias = S.ps.bias;
    Object.assign(sim.params, { gravity: 1, stretch: bias ? 0.55 : 1, compress: f.phys.compress, bend: f.phys.bend, damping: 0.05, friction: f.phys.friction, iterations: 4, substeps: 10, maxStrain: bias ? 1.12 : 1.04 });
    const wf = Math.max(0.45, Math.min(1.6, Math.pow((f.gsm || 130) / 150, 0.38))); sim.gscale.fill(wf); sim.wake();
  }
  const blankPanel = bias => ({ bias: !!bias, darts: [], pleats: [], gathers: [], tacks: [], folds: [], chalk: [], notches: [], closed: false, versions: [], layer: false });
  function loadPanel(pid) {
    disposeMuslin();
    const P = panelSpec(pid, lm, M, M.H); S.panel = P;
    const ps = S.proj.panels[pid] = Object.assign(blankPanel(P.bias), S.proj.panels[pid] || {});
    S.ps = ps; S.proj.current = pid;
    const outline = ps.shape ? ps.shape.map(p => ({ x: p.x, y: p.y })) : [{ x: P.u[0], y: P.v[1] }, { x: P.u[1], y: P.v[1] }, { x: P.u[1], y: P.v[0] }, { x: P.u[0], y: P.v[0] }];
    const pts = outline.map(p => ({ ...p, id: uid('m') }));
    const piece = { id: 'muslin', zh: '坯布', pts, darts: [], tags: [], pair: false, symmetric: false, zone: { type: P.zone, angle: P.side === 'back' ? 180 : 0 }, grain: 0, layer: 0, layout: { x: 0, y: 0 }, dy: 0 };
    const G = buildGarment({ pieces: [piece], seams: [], trims: [], body, spacing: SPACING, fabricOf: () => ({ thick: 0.3, gsm: 130 }) });
    S.G = G; S.I = G.instances[0];
    const sim = G.sim, I = S.I;
    sim.sewDone = true; sim.time = 1;
    simParams();
    // 碰撞：人台 + 支撑物；布碰布（折叠、叠层不穿过去）。做衣身时人台默认不装手臂
    useArms(P.zone === 'arm' ? true : !!S.proj.armsOn);
    sim.collider = SUP.collide(baseCollide());
    S.nbr = Array.from({ length: I.nV }, () => []);
    { const st = sim.stretch.i; for (let k = 0; k < st.length; k += 2) { const a = st[k], b = st[k + 1]; if (a < I.nV && b < I.nV) { S.nbr[a].push(b); S.nbr[b].push(a); } } }
    S.coll = makeClothCollision({ xy: I.xy, tris: I.mesh.tris, nV: I.nV, h: 0.32, uvSkip: SPACING * 2 });
    let sub = 0; sim.post = (p, q, w) => { applyHandle(p, q); if ((sub++ & 1) === 0) S.coll.step(p, q, w); };   // 隔一个子步检测一次，手机上也流畅
    buildLayers(pid);
    S.pins = new Map(); S.pend = null; S.history = []; S.flat = null; S.trimmed = false; S.taken = false; S.snapped = 0; S.measure = []; fxGroup.clear();
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const p of outline) { u0 = Math.min(u0, p.x); u1 = Math.max(u1, p.x); v0 = Math.min(v0, p.y); v1 = Math.max(v1, p.y); }
    S.box = { u: [u0, u1], v: [v0, v1] };
    S.texC = document.createElement('canvas'); S.texC.width = 1024; S.texC.height = Math.max(64, Math.min(2048, Math.round(1024 * (v1 - v0) / (u1 - u0))));
    S.tex = new THREE.CanvasTexture(S.texC); S.tex.colorSpace = THREE.SRGBColorSpace; S.tex.anisotropy = 4;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sim.pos.subarray(0, I.nV * 3)), 3));
    const uv = new Float32Array(I.nV * 2); for (let v = 0; v < I.nV; v++) { uv[v * 2] = (I.xy[v * 2] - u0) / (u1 - u0); uv[v * 2 + 1] = (I.xy[v * 2 + 1] - v0) / (v1 - v0); }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(I.nV * 3).fill(1), 3));
    geo.setIndex(new THREE.BufferAttribute(I.mesh.tris, 1)); geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ map: S.tex, side: THREE.DoubleSide, roughness: 0.95, alphaTest: 0.5, vertexColors: true });
    S.mesh = new THREE.Mesh(geo, mat); scene.add(S.mesh);
    S.mirrorMesh = new THREE.Mesh(geo, mat); S.mirrorMesh.scale.x = -1; S.mirrorMesh.visible = S.mirror && P.zone === 'body' && !P.single; scene.add(S.mirrorMesh);
    // 位置：恢复保存的，或者新披上去
    const saved = ps.pos ? b64ToF32(ps.pos) : null;
    if (saved && saved.length === sim.pos.length) { sim.pos.set(saved); sim.prev.set(saved); for (const r of ps.pins || []) addPin(r.v, r.pos, r.verts, true); if ((ps.folds || []).length) pressFolds(); }
    else {
      ps.pins = [];
      if (P.zone === 'body') wrap(true);
      anchorPins();
      if (ps.chalkFromShape) { autoChalk(ps.chalkFromShape); delete ps.chalkFromShape; }
    }
    rebuildSew(); paintTex();
    view.classList.toggle('back', P.side === 'back');
    frameCam();
    S.wz = null; S.wzUsed = false; if (saved) S.anchorN = ps.anchorN ?? 3;
    S.screen = 'drape'; setStep(S.tool === 'chalk' || S.tool === 'notch' ? 2 : 1); renderSide();
    if (!saved && easy()) {
      if (S.proj.auto && ['front', 'back', 'skirtF', 'skirtB'].includes(pid)) autoPrepare(pid);
      else { setHint('跟着右边的步骤一步一步来。每一步都可以点「✨ 帮我…」，让系统先做一遍给你看。'); setTimeout(() => { if (S.panel && S.panel.id === pid) setHint(''); }, 9000); }
    } else if (!saved) {
      setHint(P.zone === 'body' ? '坯布已经沿中线别好、大致包在人台上了。<br>用<b>抚平</b>和<b>别针</b>让它贴住人台，余量用<b>捏省</b>、<b>褶裥</b>或<b>抽褶</b>处理；<br>然后换<b>划粉</b>沿轮廓点一圈，最后「剪下、取下展平」。' : esc(P.tip));
      setTimeout(() => { if (S.panel && S.panel.id === pid && !S.proj?.lesson) setHint(''); }, 9000);
    } else setHint('');
    saveSoon();
  }
  function frameCam() {
    const P = S.panel, back = P.side === 'back';
    if (P.zone === 'arm') { const A = body.arms[0], c = new THREE.Vector3(A.J.x + A.d.x * 18, A.J.y + A.d.y * 18, A.J.z); controls.target.copy(c); camera.position.set(c.x + 60, c.y + 25, c.z + 120); }
    else if (P.zone === 'neck') { controls.target.set(0, lm.yNeck + 2, 0); camera.position.set(45, lm.yNeck + 25, -95); }
    else { camera.position.set(back ? -55 : 55, (S.box.v[0] + S.box.v[1]) / 2 + 20, back ? -170 : 170); controls.target.set(0, (S.box.v[0] + S.box.v[1]) / 2, 0); }
    controls.update();
  }
  /** 叠层：别的布块（勾了「留在人台上当下层」的）按保存的样子摆在人台上，新披的布盖在外面 */
  const layerMat = new THREE.MeshStandardMaterial({ color: '#e4d8bd', roughness: 0.95, side: THREE.DoubleSide });
  function outlineOf(pid) { const P = panelSpec(pid, lm, M, M.H), ps = S.proj.panels[pid] || {}; return ps.shape ? ps.shape.map(p => ({ x: p.x, y: p.y })) : [{ x: P.u[0], y: P.v[1] }, { x: P.u[1], y: P.v[1] }, { x: P.u[1], y: P.v[0] }, { x: P.u[0], y: P.v[0] }]; }
  function buildLayers(cur) {
    layerGroup.clear();
    const list = [];
    for (const pid of panelIds()) {
      const ps = S.proj.panels[pid]; if (pid === cur || !ps || !ps.layer || !ps.pos) continue;
      const P = panelSpec(pid, lm, M, M.H);
      const piece = { id: 'L' + pid, zh: '', pts: outlineOf(pid).map(p => ({ ...p, id: uid('m') })), darts: [], tags: [], pair: false, zone: { type: P.zone, angle: P.side === 'back' ? 180 : 0 }, grain: 0, layer: 0, layout: { x: 0, y: 0 }, dy: 0 };
      let G2; try { G2 = buildGarment({ pieces: [piece], seams: [], trims: [], body, spacing: SPACING, fabricOf: () => ({ thick: 0.3, gsm: 130 }) }); } catch (e) { continue; }
      const I2 = G2.instances[0], pos = b64ToF32(ps.pos); if (!I2 || pos.length !== I2.nV * 3) continue;
      // 剪掉的部分不算
      let ok = null;
      if (ps.closed && ps.chalk && ps.chalk.length >= 3) {
        const poly = ps.chalk.map(c => { let x = 0, y = 0; for (let k = 0; k < 3; k++) { x += I2.xy[c.tri[k] * 2] * c.w[k]; y += I2.xy[c.tri[k] * 2 + 1] * c.w[k]; } return [x, y]; });
        const T = I2.mesh.tris; ok = new Uint8Array(T.length / 3);
        for (let t = 0; t < ok.length; t++) { let cx = 0, cy = 0; for (let k = 0; k < 3; k++) { cx += I2.xy[T[t * 3 + k] * 2] / 3; cy += I2.xy[T[t * 3 + k] * 2 + 1] / 3; } ok[t] = inPoly(cx, cy, poly) ? 1 : 0; }
      }
      const T = I2.mesh.tris, keep = []; for (let t = 0; t < T.length / 3; t++) if (!ok || ok[t]) keep.push(T[t * 3], T[t * 3 + 1], T[t * 3 + 2]);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(keep); g.computeVertexNormals();
      layerGroup.add(new THREE.Mesh(g, layerMat));
      list.push({ pos, tris: T, ok, name: P.zh });
    }
    S.layers = list.map(l => l.name);
    if (S.coll) S.coll.setStatics(list, (x, y, z) => gradAll(x, y, z));
  }
  /** 布别布的别针：画在两处布中间，跟着布动 */
  function drawTacks() {
    tackGroup.clear(); S.tackObjs = [];
    for (const t of S.ps ? S.ps.tacks : []) { const grp = new THREE.Group(), head = new THREE.Mesh(pinGeo, tackMat), shaft = new THREE.Mesh(shaftGeo, shaftMat); head.position.y = 1.3; grp.add(head, shaft); tackGroup.add(grp); S.tackObjs.push({ grp, a: nearV(t.A[0], t.A[1]), b: nearV(t.B[0], t.B[1]) }); }
    updateTacks();
  }
  const upV = new THREE.Vector3(0, 1, 0), tmpV = new THREE.Vector3();
  function updateTacks() {
    if (!S.G || !S.tackObjs) return; const p = S.G.sim.pos;
    for (const o of S.tackObjs) { const x = (p[o.a * 3] + p[o.b * 3]) / 2, y = (p[o.a * 3 + 1] + p[o.b * 3 + 1]) / 2, z = (p[o.a * 3 + 2] + p[o.b * 3 + 2]) / 2; o.grp.position.set(x, y, z); const g = gradAll(x, y, z); tmpV.set(g[0], g[1] + 0.6, g[2]).normalize(); o.grp.quaternion.setFromUnitVectors(upV, tmpV); }
  }
  function disposeMuslin() {
    if (S.mesh) { scene.remove(S.mesh, S.mirrorMesh); S.mesh.geometry.dispose(); S.mesh.material.dispose(); S.tex && S.tex.dispose(); }
    S.mesh = null; S.mirrorMesh = null; S.G = null; S.I = null; S.coll = null; pinGroup.clear(); fxGroup.clear(); tackGroup.clear(); layerGroup.clear(); S.tackObjs = [];
  }
  const nearV = (u, v) => { const I = S.I; let bi = -1, bd = 1e9; for (let k = 0; k < I.nV; k++) { const d = Math.hypot(I.xy[k * 2] - u, I.xy[k * 2 + 1] - v); if (d < bd) { bd = d; bi = k; } } return bi; };
  /** 沿中线（袖中线、领后中）别针 */
  function anchorPins() {
    const P = S.panel, sim = S.G.sim, a = P.anchor || 0;
    let ys = [];
    if (P.zone === 'arm') ys = [3, -10, -24];
    else if (P.zone === 'neck') ys = [0, 4];
    else {
      const yTop = Math.min(S.box.v[1] - 4, P.id.startsWith('skirt') ? lm.yWaist : (P.side === 'back' ? lm.yNeck - 1.5 : lm.yNeck - 5)), yBot = Math.max(S.box.v[0] + 3, lm.yCrotch + 8);
      for (let y = yTop; y >= yBot - 0.1; y -= 8) ys.push(y);
      if (P.id === 'cowl' || P.anchor) ys = ys.filter(y => y < lm.yBust + 2);
    }
    for (const y of ys) { const v = nearV(a, y); if (v < 0) continue; const p = [sim.pos[v * 3], sim.pos[v * 3 + 1], sim.pos[v * 3 + 2]]; addPin(v, surfaceAt(p[0], p[1], p[2], 0.6), null, true); }
    S.history = []; S.anchorN = S.pins.size; if (S.ps) S.ps.anchorN = S.anchorN;
  }
  const uvOf = c => { const I = S.I; let x = 0, y = 0; for (let k = 0; k < 3; k++) { x += I.xy[c.tri[k] * 2] * c.w[k]; y += I.xy[c.tri[k] * 2 + 1] * c.w[k]; } return [x, y]; };
  const posOf = c => { const p = S.G.sim.pos; const o = [0, 0, 0]; for (let k = 0; k < 3; k++) for (let d = 0; d < 3; d++) o[d] += p[c.tri[k] * 3 + d] * c.w[k]; return o; };
  const atUV = (u, v) => { const L = locate({ xy: S.I.xy, tris: S.I.mesh.tris }, u, v); return L ? { tri: [L.a, L.b, L.c], w: [L.u, L.v, L.w] } : null; };
  function autoChalk(poly) { S.ps.chalk = poly.map(([u, v]) => atUV(u, v)).filter(Boolean); S.ps.closed = S.ps.chalk.length >= 3; }

  function paintTex() {
    const P = S.panel, ps = S.ps, c = S.texC, g = c.getContext('2d'), W = c.width, H = c.height, B = S.box;
    const X = u => (u - B.u[0]) / (B.u[1] - B.u[0]) * W, Y = v => H - (v - B.v[0]) / (B.v[1] - B.v[0]) * H, s = W / (B.u[1] - B.u[0]);
    const f = getFabric(S.tryFab || 'muslin');
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = S.tryFab && S.tryFab !== 'muslin' ? f.color : '#f2e9d6'; g.fillRect(0, 0, W, H);
    g.globalAlpha = 0.07; for (let y = 0; y < H; y += 2) { g.fillStyle = y % 4 ? '#7a6a50' : '#fff'; g.fillRect(0, y, W, 1); } for (let x = 0; x < W; x += 3) { g.fillStyle = '#7a6a50'; g.fillRect(x, 0, 1, H); } g.globalAlpha = 1;
    g.strokeStyle = 'rgba(120,100,70,.12)'; g.lineWidth = 1;
    for (let u = Math.ceil(B.u[0] / 5) * 5; u < B.u[1]; u += 5) { g.beginPath(); g.moveTo(X(u), 0); g.lineTo(X(u), H); g.stroke(); }
    for (let v = Math.ceil(B.v[0] / 5) * 5; v < B.v[1]; v += 5) { g.beginPath(); g.moveTo(0, Y(v)); g.lineTo(W, Y(v)); g.stroke(); }
    // 经向 / 纬向线（斜裁时转 45°）
    const a0 = P.anchor || 0, cross = P.zone === 'arm' ? -12 : P.zone === 'neck' ? 2 : P.id.startsWith('skirt') ? lm.yHip : lm.yBust;
    g.lineWidth = Math.max(2, s * 0.18); g.setLineDash([s * 1.2, s * 0.4, s * 0.2, s * 0.4]);
    const L = 400;
    if (ps.bias) {
      g.strokeStyle = '#b2322e'; g.beginPath(); g.moveTo(X(a0 - L), Y(cross - L)); g.lineTo(X(a0 + L), Y(cross + L)); g.stroke();
      g.strokeStyle = '#2f5d8a'; g.beginPath(); g.moveTo(X(a0 - L), Y(cross + L)); g.lineTo(X(a0 + L), Y(cross - L)); g.stroke();
      g.setLineDash([]); g.lineWidth = 1.5; g.strokeStyle = 'rgba(178,50,46,.5)'; g.beginPath(); g.moveTo(X(a0), 0); g.lineTo(X(a0), H); g.stroke();
    } else {
      g.strokeStyle = '#b2322e'; g.beginPath(); g.moveTo(X(a0), 0); g.lineTo(X(a0), H); g.stroke();
      g.strokeStyle = '#2f5d8a'; g.beginPath(); g.moveTo(0, Y(cross)); g.lineTo(W, Y(cross)); g.stroke();
    }
    g.setLineDash([]);
    g.fillStyle = '#b2322e'; g.font = `${Math.round(Math.max(14, s * 1.3))}px sans-serif`;
    const ctr = P.zone === 'arm' ? '袖中' : P.zone === 'neck' ? '领后中' : P.side === 'back' ? '后中' : P.anchor ? '布纹' : '前中';
    g.fillText(ps.bias ? `${ctr} · 斜裁 45°` : `${ctr} · 经向`, X(a0) + 6, Math.max(20, s * 2.5));
    // 省、褶、抽褶
    g.lineWidth = 3; g.strokeStyle = '#2f5d8a';
    for (const d of ps.darts) { g.beginPath(); g.moveTo(X(d.A[0]), Y(d.A[1])); g.lineTo(X(d.P[0]), Y(d.P[1])); g.lineTo(X(d.B[0]), Y(d.B[1])); g.stroke(); }
    for (const d of ps.pleats) { const m = [(d.A[0] + d.B[0]) / 2, (d.A[1] + d.B[1]) / 2], o = [d.P[0] - m[0], d.P[1] - m[1]]; g.beginPath(); g.moveTo(X(d.A[0]), Y(d.A[1])); g.lineTo(X(d.A[0] + o[0]), Y(d.A[1] + o[1])); g.moveTo(X(d.B[0]), Y(d.B[1])); g.lineTo(X(d.B[0] + o[0]), Y(d.B[1] + o[1])); g.stroke(); }
    g.strokeStyle = '#c98a3d';
    for (const q of ps.gathers) { g.beginPath(); const n = 24; for (let k = 0; k <= n; k++) { const t = k / n, u = q.A[0] + (q.B[0] - q.A[0]) * t, v = q.A[1] + (q.B[1] - q.A[1]) * t; const yy = Y(v) + Math.sin(k * 1.7) * 5; k ? g.lineTo(X(u), yy) : g.moveTo(X(u), yy); } g.stroke(); }
    // 划粉线
    if (ps.chalk.length) {
      const pts = ps.chalk.map(uvOf);
      g.strokeStyle = '#2f5d8a'; g.lineWidth = Math.max(3, s * 0.3); g.lineJoin = 'round'; g.lineCap = 'round';
      g.beginPath(); pts.forEach(([u, v], i) => i ? g.lineTo(X(u), Y(v)) : g.moveTo(X(u), Y(v))); if (ps.closed) g.closePath(); g.stroke();
      g.fillStyle = '#2f5d8a'; for (const [u, v] of pts) { g.beginPath(); g.arc(X(u), Y(v), Math.max(4, s * 0.35), 0, 7); g.fill(); }
      if (S.trimmed && ps.closed) { g.globalCompositeOperation = 'destination-in'; g.beginPath(); pts.forEach(([u, v], i) => i ? g.lineTo(X(u), Y(v)) : g.moveTo(X(u), Y(v))); g.closePath(); g.fillStyle = '#000'; g.fill(); g.globalCompositeOperation = 'source-over'; }
    }
    g.fillStyle = '#b2322e'; for (const n of ps.notches) { const [u, v] = uvOf(n); g.beginPath(); g.moveTo(X(u) - 7, Y(v) - 10); g.lineTo(X(u) + 7, Y(v) - 10); g.lineTo(X(u), Y(v) + 2); g.closePath(); g.fill(); }
    S.tex.needsUpdate = true;
  }
  function addPin(v, q, verts, quiet) {
    const sim = S.G.sim, I = S.I;
    const rec = { v, pos: q ? [q[0], q[1], q[2]] : [sim.pos[v * 3], sim.pos[v * 3 + 1], sim.pos[v * 3 + 2]] };
    if (verts) rec.verts = verts.map(n => ({ k: n.k, off: n.off }));
    else {
      const P0 = sim.pos, near = [];
      for (let k = 0; k < I.nV; k++) if (Math.hypot(I.xy[k * 2] - I.xy[v * 2], I.xy[k * 2 + 1] - I.xy[v * 2 + 1]) < SPACING * 0.75) near.push(k);
      rec.verts = near.map(k => ({ k, off: [P0[k * 3] - P0[v * 3], P0[k * 3 + 1] - P0[v * 3 + 1], P0[k * 3 + 2] - P0[v * 3 + 2]] }));
    }
    for (const n of rec.verts) sim.w[n.k] = 0;
    rec.air = sdfAll(rec.pos[0], rec.pos[1], rec.pos[2]) > 2.2;   // 悬空别针（不贴人台）：橙色
    const grp = new THREE.Group(), head = new THREE.Mesh(pinGeo, rec.air ? airMat : pinMat), shaft = new THREE.Mesh(shaftGeo, shaftMat);
    head.position.y = 1.3; grp.add(head, shaft); grp.position.set(...rec.pos);
    const nrm = q && q[3] ? new THREE.Vector3(...q[3]) : new THREE.Vector3(...gradAll(rec.pos[0], rec.pos[1], rec.pos[2]));
    grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), nrm.normalize().add(new THREE.Vector3(0, 0.6, 0)).normalize());
    pinGroup.add(grp); rec.obj = grp;
    S.pins.set(v, rec);
    if (!quiet) { S.history.push({ t: 'pin', v }); sfx.pin(); }
    holdPins(); sim.wake();
  }
  function removePin(v) { const rec = S.pins.get(v); if (!rec) return; for (const n of rec.verts) S.G.sim.w[n.k] = 1; pinGroup.remove(rec.obj); S.pins.delete(v); S.G.sim.wake(); }
  function holdPins() {
    const p = S.G.sim.pos, q = S.G.sim.prev;
    for (const r of S.pins.values()) for (const n of r.verts) { const j = n.k * 3; p[j] = q[j] = r.pos[0] + n.off[0] * 0.85; p[j + 1] = q[j + 1] = r.pos[1] + n.off[1] * 0.85; p[j + 2] = q[j + 2] = r.pos[2] + n.off[2] * 0.85; }
  }
  /** 省道、褶裥、抽褶 → 缝合约束 */
  function rebuildSew() {
    const I = S.I, ps = S.ps, pairs = [], rest = [];
    const legs = (A, P, B, Q) => { const n = Math.max(3, Math.ceil(Math.hypot(A[0] - P[0], A[1] - P[1]) / SPACING)); for (let k = 0; k < n; k++) { const t = k / n; const a = nearV(A[0] + (P[0] - A[0]) * t, A[1] + (P[1] - A[1]) * t), b = nearV(B[0] + (Q[0] - B[0]) * t, B[1] + (Q[1] - B[1]) * t); if (a !== b && a >= 0 && b >= 0) { pairs.push(a, b); rest.push(0); } } };
    for (const d of ps.darts) legs(d.A, d.P, d.B, d.P);
    for (const d of ps.pleats) { const m = [(d.A[0] + d.B[0]) / 2, (d.A[1] + d.B[1]) / 2], o = [d.P[0] - m[0], d.P[1] - m[1]]; legs(d.A, [d.A[0] + o[0], d.A[1] + o[1]], d.B, [d.B[0] + o[0], d.B[1] + o[1]]); }
    for (const q of ps.gathers) { const n = Math.max(3, Math.ceil(Math.hypot(q.B[0] - q.A[0], q.B[1] - q.A[1]) / SPACING)); let prev = -1; for (let k = 0; k <= n; k++) { const t = k / n, v = nearV(q.A[0] + (q.B[0] - q.A[0]) * t, q.A[1] + (q.B[1] - q.A[1]) * t); if (prev >= 0 && v !== prev) { pairs.push(prev, v); rest.push(Math.hypot(I.xy[prev * 2] - I.xy[v * 2], I.xy[prev * 2 + 1] - I.xy[v * 2 + 1]) * q.ratio); } prev = v; } }
    // 布别布：两处布拉到一起（从当前距离慢慢收紧，不会一下子弹过去）
    const p3 = S.G.sim.pos, prevAnim = new Map((S.tackAnim || []).map(t => [t.key, t]));
    S.tackAnim = [];
    for (const t of ps.tacks || []) {
      const a = nearV(t.A[0], t.A[1]), b = nearV(t.B[0], t.B[1]); if (a < 0 || b < 0 || a === b) continue;
      const k2 = a + ':' + b, old = prevAnim.get(k2), cur = Math.hypot(p3[a * 3] - p3[b * 3], p3[a * 3 + 1] - p3[b * 3 + 1], p3[a * 3 + 2] - p3[b * 3 + 2]);
      const r0 = old ? old.r : (S.tackInstant ? 0.4 : Math.max(0.4, cur));
      S.tackAnim.push({ key: k2, idx: rest.length, r: r0 }); pairs.push(a, b); rest.push(r0);
    }
    S.G.sim.setSew(Uint32Array.from(pairs), Float32Array.from(rest)); S.G.sim.wake();
    if (S.coll) S.coll.setPartners(pairs, S.nbr || []);
    drawTacks();
  }
  /** 捏省 / 褶裥：两点别在一起 */
  function addFold(kind, A, B, P) {
    const ua = uvOf(A), ub = uvOf(B), up = uvOf(P);
    (kind === 'dart' ? S.ps.darts : S.ps.pleats).push({ A: ua, B: ub, P: up });
    const pa = posOf(A), pb = posOf(B), mid = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, (pa[2] + pb[2]) / 2];
    const q = surfaceAt(mid[0], mid[1], mid[2], 0.7);
    addPin(nearV(ua[0], ua[1]), q); addPin(nearV(ub[0], ub[1]), [q[0] + 0.01, q[1], q[2], q[3]]);
    S.history.push({ t: kind });
    rebuildSew(); paintTex(); renderSide(); saveSoon();
  }
  function addGather(A, B) { S.ps.gathers.push({ A: uvOf(A), B: uvOf(B), ratio: S.gatherRatio }); S.history.push({ t: 'gather' }); rebuildSew(); paintTex(); renderSide(); saveSoon(); }

  // ---------- 交互 ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), tri = new THREE.Triangle(), bc = new THREE.Vector3();
  const el = renderer.domElement;
  const setRay = e => { const r = el.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); };
  const inPoly = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const pick = e => {
    if (!S.mesh) return null; setRay(e);
    const hit = ray.intersectObject(S.mesh, false)[0]; if (!hit || !hit.face) return null;
    const P = S.mesh.geometry.attributes.position, A = new THREE.Vector3().fromBufferAttribute(P, hit.face.a), B = new THREE.Vector3().fromBufferAttribute(P, hit.face.b), C = new THREE.Vector3().fromBufferAttribute(P, hit.face.c);
    tri.set(A, B, C); tri.getBarycoord(hit.point, bc);
    const c = { tri: [hit.face.a, hit.face.b, hit.face.c], w: [bc.x, bc.y, bc.z], point: hit.point };
    if (S.trimmed) { const [u, v] = uvOf(c); if (!inPoly(u, v, S.ps.chalk.map(uvOf))) return null; }
    return c;
  };
  const pickForm = e => { setRay(e); const h = ray.intersectObject(formMesh, false)[0]; return h ? h.point : null; };
  const nearestV = c => { let bi = c.tri[0], bw = -1; c.tri.forEach((v, k) => { if (c.w[k] > bw) { bw = c.w[k]; bi = v; } }); return bi; };
  let drag = null, smoothing = null, twist = null;
  /** 和这些点相连的布边（拉伸约束的下标），用来看布被拉得多紧 */
  function edgesOf(set) { const st = S.G.sim.stretch.i, out = []; for (let k = 0, c = 0; k < st.length; k += 2, c++) if (set.has(st[k]) || set.has(st[k + 1])) out.push(c); return out; }
  function strainOf(edges) { const sim = S.G.sim, I = sim.stretch.i, R = sim.stretch.r, P = sim.pos; let m = 0; for (const c of edges) { const a = I[c * 2] * 3, b = I[c * 2 + 1] * 3; const d = Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]) / (R[c] || 1); if (d > m) m = d; } return m; }
  const strainLim = () => (S.ps && S.ps.bias ? 1.22 : 1.12);
  /** 每个子步：把捏住的布往手的位置拉（软的，不是硬拽） */
  function applyHandle(p, q) {
    const d = drag; if (!d || d.pin || !d.target || !d.gain) return;
    const t = d.target, w = S.G.sim.w;
    for (const g of d.grabbed) {
      if (!w[g.v]) continue; const j = g.v * 3, k = 0.32 * g.wt * d.gain;
      const mx = (t.x + g.ox - p[j]) * k, my = (t.y + g.oy - p[j + 1]) * k, mz = (t.z + g.oz - p[j + 2]) * k;
      p[j] += mx; p[j + 1] += my; p[j + 2] += mz; q[j] += mx * 0.7; q[j + 1] += my * 0.7; q[j + 2] += mz * 0.7;
    }
  }
  /** 每帧：布被拉得太紧就松手一点；拖别针时别针一点点跟过去，拉不动就停下 */
  function dragFrame() {
    const d = drag; if (!d) return;
    const lim = strainLim(), st = strainOf(d.edges);
    if (!d.pin) { d.gain = st > lim + 0.08 ? 0 : st > lim ? 0.35 : 1; return; }
    const r = d.pin, cur = r.pos, t = d.target, dx = t.x - cur[0], dy = t.y - cur[1], dz = t.z - cur[2], L = Math.hypot(dx, dy, dz); if (L < 0.01) return;
    const f = Math.min(1, 1.2 / L), nxt = [cur[0] + dx * f, cur[1] + dy * f, cur[2] + dz * f];
    r.pos = nxt; holdPins();
    if (strainOf(d.edges) > lim + 0.06 && st <= lim + 0.06) { r.pos = cur; holdPins(); }
    r.obj.position.set(...r.pos); S.G.sim.wake();
  }
  /** 屏幕上 1 像素在这个深度大约是多少 cm */
  const pxCm = p => { const r = el.getBoundingClientRect(); return 2 * camera.position.distanceTo(p) * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, r.height); };
  /** 别针：靠近人台（或垫棉、裙撑）就别到表面上；离得远就悬空别在布现在的位置 */
  function placePin(v, p) { const d = sdfAll(p.x, p.y, p.z); addPin(v, d < 3.5 ? surfaceAt(p.x, p.y, p.z, 0.6) : null); }
  function addTack(A, B, quiet) {
    S.ps.tacks.push({ A: uvOf(A), B: uvOf(B) }); if (!quiet) S.history.push({ t: 'tack' });
    rebuildSew(); paintTex(); renderSide(); saveSoon(); sfx.pin();
  }
  function drawFoldGuide() {
    fxGroup.clear(); if (!S.pend || S.pend.length < 2) return;
    const a = posOf(S.pend[0]), b = posOf(S.pend[1]);
    const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]), new THREE.LineDashedMaterial({ color: '#b2322e', dashSize: 1, gapSize: 0.5 }));
    ln.computeLineDistances(); fxGroup.add(ln);
  }
  /** 「烫」出折痕：跨过折线的弯曲约束按现在（折好）的样子算，布就不会弹开、卷成筒 */
  function pressFolds() {
    const sim = S.G.sim, I = S.I, P = sim.pos, B = sim.bend; if (!B || !B.i.length) return;
    for (const f of S.ps.folds || []) {
      const dx = f.B[0] - f.A[0], dy = f.B[1] - f.A[1], LL = dx * dx + dy * dy, tLo = f.tLo ?? -1e9, tHi = f.tHi ?? 1e9;
      const sd = v => { const x = I.xy[v * 2], y = I.xy[v * 2 + 1], t = ((x - f.A[0]) * dx + (y - f.A[1]) * dy) / LL; if (t < tLo - 0.1 || t > tHi + 0.1) return 0; const s2 = (dx * (y - f.A[1]) - dy * (x - f.A[0])) * f.side; return s2 > 0 ? 1 : -1; };
      for (let k = 0, c = 0; k < B.i.length; k += 2, c++) { const a = B.i[k], b = B.i[k + 1]; if (a >= I.nV || b >= I.nV) continue; const sa = sd(a), sb = sd(b); if (sa && sb && sa !== sb) B.r[c] = Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]); }
    }
  }
  /** 翻折：折线一侧的布绕折线翻过去，盖在另一层外面 */
  function doFold(A, B, C) {
    const ua = uvOf(A), ub = uvOf(B), uc = uvOf(C), I = S.I, sim = S.G.sim, P = sim.pos;
    const dx = ub[0] - ua[0], dy = ub[1] - ua[1], side = Math.sign(dx * (uc[1] - ua[1]) - dy * (uc[0] - ua[0])) || 1;
    // 折线两端：点在布边附近就一直折到布边；点在布中间就折到那里为止（比如驳头的翻折止点）
    const ol = outlineOf(S.panel.id).map(p => [p.x, p.y]), edgeD = ([x, y]) => { let m = 1e9; for (let i = 0; i < ol.length; i++) { const a = ol[i], b = ol[(i + 1) % ol.length], ex = b[0] - a[0], ey = b[1] - a[1], L = ex * ex + ey * ey || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / L)); m = Math.min(m, Math.hypot(a[0] + ex * t - x, a[1] + ey * t - y)); } return m; };
    const tLo = edgeD(ua) < 4 ? -1e9 : 0, tHi = edgeD(ub) < 4 ? 1e9 : 1, LL = dx * dx + dy * dy;
    const sideOf = (x, y) => { const t = ((x - ua[0]) * dx + (y - ua[1]) * dy) / LL; if (t < tLo || t > tHi) return 0; const s2 = dx * (y - ua[1]) - dy * (x - ua[0]); return s2 * side > 0.05 * Math.sqrt(LL) ? 1 : s2 * side < -0.05 * Math.sqrt(LL) ? -1 : 0; };
    const flap = []; for (let v = 0; v < I.nV; v++) if (sideOf(I.xy[v * 2], I.xy[v * 2 + 1]) > 0) flap.push(v);
    if (!flap.length || flap.length > I.nV - 3) { setHint('这条折线翻不了：请把折线点在布的中间，再点要翻的一边'); return; }
    const snap = new Float32Array(P), inFlap = new Uint8Array(I.nV); flap.forEach(v => inFlap[v] = 1);
    // 翻过去的那部分上的别针先拔掉（真实立裁也要先拔针再翻）
    const removed = []; for (const [pv, r] of [...S.pins]) if (r.verts.some(n => inFlap[n.k])) { removed.push({ v: r.v, pos: r.pos, verts: r.verts.map(n => ({ k: n.k, off: n.off })) }); removePin(pv); }
    const pa = new THREE.Vector3(...posOf(A)), pb = new THREE.Vector3(...posOf(B)), axis = pb.clone().sub(pa).normalize();
    let cx = 0, cy = 0, cz = 0; for (const v of flap) { cx += P[v * 3]; cy += P[v * 3 + 1]; cz += P[v * 3 + 2]; } const cen = new THREE.Vector3(cx / flap.length, cy / flap.length, cz / flap.length);
    const test = a => { const q = new THREE.Quaternion().setFromAxisAngle(axis, a), w = cen.clone().sub(pa).applyQuaternion(q).add(pa); return sdfAll(w.x, w.y, w.z); };
    const sgn = (test(Math.PI / 2) >= test(-Math.PI / 2) ? 1 : -1) * (S.foldIn ? -1 : 1);      // 往外翻（盖在外面）或往里折（折到布下面）
    const q = new THREE.Quaternion().setFromAxisAngle(axis, sgn * (Math.PI - 0.05)), w = new THREE.Vector3();
    // 像真的布一样贴着另一半翻过去：翻过去的每个点，落在折线另一侧对称位置那块布的上面（或下面）
    const T = I.mesh.tris, keepT = []; for (let t = 0; t < T.length / 3; t++) if (!inFlap[T[t * 3]] && !inFlap[T[t * 3 + 1]] && !inFlap[T[t * 3 + 2]]) keepT.push(T[t * 3], T[t * 3 + 1], T[t * 3 + 2]);
    const meshNF = { xy: I.xy, tris: Uint32Array.from(keepT) }, L2 = dx * dx + dy * dy, gap = S.foldIn ? -0.55 : 0.55;
    for (const v of flap) {
      const x = I.xy[v * 2], y = I.xy[v * 2 + 1], t = ((x - ua[0]) * dx + (y - ua[1]) * dy) / L2, fx = ua[0] + dx * t, fy = ua[1] + dy * t;
      const Lc = locate(meshNF, 2 * fx - x, 2 * fy - y), j = v * 3;
      if (Lc) {
        const b = [0, 0, 0]; for (const [vv, ww] of [[Lc.a, Lc.u], [Lc.b, Lc.v], [Lc.c, Lc.w]]) for (let d = 0; d < 3; d++) b[d] += snap[vv * 3 + d] * ww;
        const g = gradAll(b[0], b[1], b[2]); P[j] = b[0] + g[0] * gap; P[j + 1] = b[1] + g[1] * gap; P[j + 2] = b[2] + g[2] * gap;
      } else {
        w.set(P[j], P[j + 1], P[j + 2]).sub(pa).applyQuaternion(q).add(pa);
        const g = gradAll(w.x, w.y, w.z); P[j] = w.x + g[0] * gap; P[j + 1] = w.y + g[1] * gap; P[j + 2] = w.z + g[2] * gap;
      }
      sim.prev[j] = P[j]; sim.prev[j + 1] = P[j + 1]; sim.prev[j + 2] = P[j + 2];
    }
    S.ps.folds.push({ A: ua, B: ub, side, tLo, tHi });
    const h = { t: 'fold', snap, removed, tack: false, bend: new Float32Array(sim.bend.r) };
    pressFolds();
    // 自动别住：翻过来那片中间，和它下面那层布别在一起
    if (S.autoTack) {
      let far = -1, fd = -1; const L = Math.hypot(dx, dy);
      for (const v of flap) { const d2 = Math.abs(dx * (I.xy[v * 2 + 1] - ua[1]) - dy * (I.xy[v * 2] - ua[0])) / L, mx = ((I.xy[v * 2] - ua[0]) * dx + (I.xy[v * 2 + 1] - ua[1]) * dy) / (L * L); if (mx > 0.3 && mx < 0.7 && d2 > fd && d2 < 9) { fd = d2; far = v; } }
      if (far >= 0) {
        let best = -1, bd = 1e9; for (let v = 0; v < I.nV; v++) { if (inFlap[v]) continue; const d3 = Math.hypot(P[v * 3] - P[far * 3], P[v * 3 + 1] - P[far * 3 + 1], P[v * 3 + 2] - P[far * 3 + 2]); if (d3 < bd) { bd = d3; best = v; } }
        if (best >= 0 && bd < 6) { S.tackInstant = true; S.ps.tacks.push({ A: [I.xy[far * 2], I.xy[far * 2 + 1]], B: [I.xy[best * 2], I.xy[best * 2 + 1]] }); h.tack = true; }
      }
    }
    S.history.push(h);
    rebuildSew(); S.tackInstant = false; sim.wake(); paintTex(); renderSide(); saveSoon(); sfx.paper();
    setHint(`翻好了${h.tack ? '，翻过来的那片已经和下面那层别在一起' : '。记得用「布别布」或「别针」把它固定住'}。取下展平时，纸样上会标出这条折线。`);
  }
  el.addEventListener('pointerdown', e => {
    if (e.button !== 0 && e.pointerType !== 'touch') return;
    if (S.screen !== 'drape' || !S.G) return;
    const tool = S.tool;
    if (tool === 'tape' || tool === 'measure') {
      const c = pick(e), fp = pickForm(e);
      const p = c ? c.point : fp; if (!p) return;
      e.stopImmediatePropagation(); e.preventDefault();
      if (tool === 'tape') { if (!fp) return; const q = surfaceAt(fp.x, fp.y, fp.z, 0.05); S.tapeDraft.push([q[0], q[1], q[2]]); drawUserTapes(); renderSide(); sfx.tap(); }
      else { S.measure.push({ p: [p.x, p.y, p.z], uv: c ? uvOf(c) : null }); if (S.measure.length > 2) S.measure = S.measure.slice(-1); drawMeasure(); sfx.tap(); }
      return;
    }
    const c = pick(e); if (!c) return;
    e.stopImmediatePropagation(); e.preventDefault();
    const sim = S.G.sim;
    if (tool === 'drag') {
      // 先看是不是抓住了别针头：拖别针 = 把那一处布挪过去
      for (const [pv, r] of S.pins) if (Math.hypot(r.pos[0] - c.point.x, r.pos[1] - c.point.y, r.pos[2] - c.point.z) < 1.8) {
        const n = new THREE.Vector3(); camera.getWorldDirection(n);
        const cp0 = new THREE.Vector3(...r.pos);
        drag = { pin: r, pv, from: r.pos.slice(), target: cp0.clone(), edges: edgesOf(new Set(r.verts.map(n2 => n2.k))), plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, cp0), y0: e.clientY, cp: cp0, n: gradAll(...r.pos), k: pxCm(cp0) };
        controls.enabled = false; el.setPointerCapture(e.pointerId); return;
      }
      // 像用手捏住布：中间捏得紧，边上松；布被拉紧（别针那头拽着）时手就拉不动了，不会把布扯成一根长条
      const P = sim.pos, cp = c.point, R = 5, grabbed = [];
      for (let v = 0; v < sim.n; v++) { if (sim.w[v] === 0) continue; const dx = P[v * 3] - cp.x, dy = P[v * 3 + 1] - cp.y, dz = P[v * 3 + 2] - cp.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d < R) grabbed.push({ v, ox: dx * 0.6, oy: dy * 0.6, oz: dz * 0.6, wt: Math.pow(1 - d / R, 1.5) }); }
      if (!grabbed.length) return;
      const n = new THREE.Vector3(); camera.getWorldDirection(n);
      drag = { grabbed, edges: edgesOf(new Set(grabbed.map(g => g.v))), gain: 1, target: cp.clone(), plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, cp), cv: nearestV(c), y0: e.clientY, cp: cp.clone(), n: gradAll(cp.x, cp.y, cp.z), k: pxCm(cp) };
      controls.enabled = false; el.setPointerCapture(e.pointerId); sim.wake();
    } else if (tool === 'pin') {
      for (const [pv, r] of S.pins) if (Math.hypot(r.pos[0] - c.point.x, r.pos[1] - c.point.y, r.pos[2] - c.point.z) < 1.6) { removePin(pv); sfx.tap(); renderSide(); saveSoon(); return; }
      placePin(nearestV(c), c.point); renderSide(); saveSoon();
    } else if (tool === 'tack') {
      if (!S.pend) { S.pend = [c]; setHint('布别布：再点要和它别在一起的另一处布（可以是折过来的那一层，也可以离得远一点，会慢慢拉过去）'); }
      else { addTack(S.pend[0], c); S.pend = null; setHint('别好了：这两处布现在连在一起。离得远的话布会被拉过去，鼓出体积。'); }
      sfx.tap();
    } else if (tool === 'fold') {
      if (!S.pend) { S.pend = [c]; setHint('翻折：再点折线的另一端'); }
      else if (S.pend.length === 1) { if (Math.hypot(...uvOf(S.pend[0]).map((x, i) => x - uvOf(c)[i])) < 2) return; S.pend.push(c); drawFoldGuide(); setHint('翻折：最后点一下<b>要翻过去的那一边</b>的布'); }
      else { doFold(S.pend[0], S.pend[1], c); S.pend = null; fxGroup.clear(); }
      sfx.tap();
    } else if (tool === 'twist') {
      const P = sim.pos, cp = c.point, R = 4.2, grabbed = [];
      for (let v = 0; v < sim.n; v++) { if (sim.w[v] === 0) continue; const dx = P[v * 3] - cp.x, dy = P[v * 3 + 1] - cp.y, dz = P[v * 3 + 2] - cp.z; if (dx * dx + dy * dy + dz * dz < R * R) grabbed.push({ v, o: [dx, dy, dz] }); }
      if (!grabbed.length) return;
      for (const g of grabbed) sim.w[g.v] = 0;
      const ax = new THREE.Vector3(); camera.getWorldDirection(ax); ax.negate();
      twist = { grabbed, c: [cp.x, cp.y, cp.z], ax, x0: e.clientX, cv: nearestV(c), snap: new Float32Array(P), ang: 0 };
      controls.enabled = false; el.setPointerCapture(e.pointerId); sim.wake();
    } else if (tool === 'smooth') {
      smoothing = true; controls.enabled = false; el.setPointerCapture(e.pointerId); smoothAt(c.point);
    } else if (tool === 'dart' || tool === 'pleat') {
      const zh = tool === 'dart' ? '捏省' : '褶裥';
      if (!S.pend) { S.pend = [c]; setHint(`${zh}：再点另一边（${tool === 'dart' ? '要捏掉的量' : '褶的宽度'}就是两点之间的距离）`); }
      else if (S.pend.length === 1) { S.pend.push(c); setHint(tool === 'dart' ? '捏省：最后点一下省尖（一般在胸点或臀部最高处下方 2–3 cm）' : '褶裥：最后点一下压线的止点（褶要缝多长）'); }
      else { addFold(tool, S.pend[0], S.pend[1], c); S.pend = null; setHint(`${zh}别好了。可以继续，或换别的工具。`); }
      sfx.tap();
    } else if (tool === 'gather') {
      if (!S.pend) { S.pend = [c]; setHint('抽褶：再点这段抽褶的另一端'); }
      else { addGather(S.pend[0], c); S.pend = null; setHint(`抽褶好了（收到原来的 ${Math.round(S.gatherRatio * 100)}%）。`); }
      sfx.tap();
    } else if (tool === 'chalk') {
      if (S.ps.closed) return;
      let cc = c;
      if (S.snap) {
        const p = c.point; let bt = null, bd = 2.2;
        for (const t of tapePts) { const d = Math.hypot(t[0] - p.x, t[1] - p.y, t[2] - p.z); if (d < bd) { bd = d; bt = t; } }
        if (bt) { const sp = sim.pos; let bv = -1, bvd = 1e9; for (let v = 0; v < S.I.nV; v++) { const d = Math.hypot(sp[v * 3] - bt[0], sp[v * 3 + 1] - bt[1], sp[v * 3 + 2] - bt[2]); if (d < bvd) { bvd = d; bv = v; } } if (bv >= 0 && bvd < 3) { cc = { tri: [bv, bv, bv], w: [1, 0, 0] }; S.snapped++; } }
      }
      if (S.ps.chalk.length >= 3) { const a = uvOf(S.ps.chalk[0]), b = uvOf(cc); if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 2.2) { S.ps.closed = true; S.history.push({ t: 'close' }); paintTex(); renderSide(); sfx.snip(1); saveSoon(); return; } }
      S.ps.chalk.push({ tri: cc.tri, w: cc.w }); S.history.push({ t: 'chalk' }); paintTex(); renderSide(); sfx.tap(); saveSoon();
    } else if (tool === 'notch') {
      S.ps.notches.push({ tri: c.tri, w: c.w }); S.history.push({ t: 'notch' }); paintTex(); renderSide(); sfx.snip(1); saveSoon();
    }
  }, { capture: true });
  const smoothAt = p => {
    const sim = S.G.sim, P = sim.pos, R = 4.5;
    for (let v = 0; v < sim.n; v++) {
      if (sim.w[v] === 0) continue;
      const j = v * 3, dx = P[j] - p.x, dy = P[j + 1] - p.y, dz = P[j + 2] - p.z, dd = Math.sqrt(dx * dx + dy * dy + dz * dz); if (dd > R) continue;
      const d = sdfAll(P[j], P[j + 1], P[j + 2]); if (d < 0.9) continue;
      const g = gradAll(P[j], P[j + 1], P[j + 2]), k = Math.min(0.7, (d - 0.8) * 0.5) * (1 - dd / R);
      P[j] -= g[0] * k; P[j + 1] -= g[1] * k; P[j + 2] -= g[2] * k; sim.prev[j] = P[j]; sim.prev[j + 1] = P[j + 1]; sim.prev[j + 2] = P[j + 2];
    }
    sim.wake();
  };
  el.addEventListener('pointermove', e => {
    if (!drag && !smoothing && !twist) return;
    setRay(e);
    if (twist) {
      const sim = S.G.sim, P = sim.pos, Q = sim.prev, ang = (e.clientX - twist.x0) * 0.014; twist.ang = ang;
      const q = new THREE.Quaternion().setFromAxisAngle(twist.ax, ang), v = new THREE.Vector3();
      for (const g of twist.grabbed) { v.set(...g.o).applyQuaternion(q); const j = g.v * 3; P[j] = Q[j] = twist.c[0] + v.x; P[j + 1] = Q[j + 1] = twist.c[1] + v.y; P[j + 2] = Q[j + 2] = twist.c[2] + v.z; }
      setHint(`扭转 ${Math.round(ang * 180 / Math.PI)}°（左右拖动）`); sim.wake(); return;
    }
    if (drag) {
      // 往外拉：上下拖 = 沿人台表面法线拉远 / 推近；否则在屏幕平面里拖
      const hp = new THREE.Vector3();
      if (S.pull) { const d = Math.max(-2, (drag.y0 - e.clientY) * drag.k); hp.set(drag.cp.x + drag.n[0] * d, drag.cp.y + drag.n[1] * d, drag.cp.z + drag.n[2] * d); }
      else if (!ray.ray.intersectPlane(drag.plane, hp)) return;
      drag.target = hp; S.G.sim.wake();
    } else if (smoothing) { const hit = ray.intersectObject(S.mesh, false)[0]; if (hit) smoothAt(hit.point); }
  });
  const up = () => {
    if (twist) {
      const sim = S.G.sim, t = twist; twist = null;
      for (const g of t.grabbed) sim.w[g.v] = 1;
      if (Math.abs(t.ang) > 0.05) {
        // 扭好的那一小块用一根针别住，扭转就留下来了
        const P = sim.pos, cv = t.cv, c = [P[cv * 3], P[cv * 3 + 1], P[cv * 3 + 2]];
        addPin(cv, c, t.grabbed.map(g => ({ k: g.v, off: [(P[g.v * 3] - c[0]) / 0.85, (P[g.v * 3 + 1] - c[1]) / 0.85, (P[g.v * 3 + 2] - c[2]) / 0.85] })), true);
        S.history.push({ t: 'twist', v: cv, snap: t.snap }); sfx.pin();
        setHint(`扭了 ${Math.round(t.ang * 180 / Math.PI)}°，已经用针别住。想让扭出来的布缠到别处：换「拖布」把布拉过去再别针。`);
      } else setHint('');
      holdPins(); sim.wake(); renderSide(); saveSoon();
    }
    if (drag) {
      const sim = S.G.sim, d = drag; drag = null;
      if (d.pin) { S.history.push({ t: 'pinmove', v: d.pv, from: d.from }); d.pin.air = sdfAll(...d.pin.pos) > 2.2; d.pin.obj.children[0].material = d.pin.air ? airMat : pinMat; holdPins(); sim.wake(); saveSoon(); renderSide(); }
      else {
        if (S.dragPin) { const P = sim.pos, v = d.cv; placePin(v, { x: P[v * 3], y: P[v * 3 + 1], z: P[v * 3 + 2] }); renderSide(); }
        holdPins(); sim.wake(); saveSoon();
      }
    }
    if (smoothing) { smoothing = null; saveSoon(); }
    controls.enabled = true;
  };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);

  function drawMeasure() {
    fxGroup.clear();
    const m = S.measure; if (!m.length) return;
    const mat = new THREE.MeshBasicMaterial({ color: '#2f5d8a' });
    for (const q of m) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), mat); s.position.set(...q.p); fxGroup.add(s); }
    if (m.length === 2) {
      const geo = new THREE.BufferGeometry().setFromPoints(m.map(q => new THREE.Vector3(...q.p)));
      fxGroup.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: '#2f5d8a' })));
      const d3 = Math.hypot(m[0].p[0] - m[1].p[0], m[0].p[1] - m[1].p[1], m[0].p[2] - m[1].p[2]);
      const flat = m[0].uv && m[1].uv ? Math.hypot(m[0].uv[0] - m[1].uv[0], m[0].uv[1] - m[1].uv[1]) : null;
      setHint(`软尺：直线距离 <b>${d3.toFixed(1)} cm</b>${flat !== null ? ` · 布上（展平后）<b>${flat.toFixed(1)} cm</b>` : ''}`);
    } else setHint('软尺：再点第二个点');
  }

  function undo() {
    const h = S.history.pop(); if (!h) return;
    const ps = S.ps;
    if (h.t === 'pin') removePin(h.v);
    else if (h.t === 'chalk') ps.chalk.pop();
    else if (h.t === 'close') { ps.closed = false; S.trimmed = false; }
    else if (h.t === 'notch') ps.notches.pop();
    else if (h.t === 'gather') { ps.gathers.pop(); rebuildSew(); }
    else if (h.t === 'tack') { ps.tacks.pop(); rebuildSew(); }
    else if (h.t === 'fold') { ps.folds.pop(); if (h.tack) ps.tacks.pop(); const sim = S.G.sim; sim.pos.set(h.snap); sim.prev.set(h.snap); if (h.bend) sim.bend.r.set(h.bend); for (const r of h.removed) addPin(r.v, r.pos, r.verts, true); rebuildSew(); holdPins(); sim.wake(); }
    else if (h.t === 'twist') { removePin(h.v); const sim = S.G.sim; sim.pos.set(h.snap); sim.prev.set(h.snap); holdPins(); sim.wake(); }
    else if (h.t === 'pinmove') { const r = S.pins.get(h.v); if (r) { r.pos = h.from; r.obj.position.set(...h.from); holdPins(); S.G.sim.wake(); } }
    else if (h.t === 'dart' || h.t === 'pleat') { (h.t === 'dart' ? ps.darts : ps.pleats).pop(); for (let k = 0; k < 2; k++) { const x = S.history.pop(); if (x && x.t === 'pin') removePin(x.v); } rebuildSew(); }
    paintTex(); renderSide(); saveSoon();
  }

  // ---------- 取下 → 展平 ----------
  function takeOff() {
    const ps = S.ps; if (!ps.closed) return;
    const P = S.panel, poly = ps.chalk.map(uvOf);
    const res = truePattern(poly, ps.darts, { fold: P.fold, smooth: 2, notches: ps.notches.map(uvOf), gathers: ps.gathers, pleats: ps.pleats });
    const meshL = { xy: S.I.xy, tris: S.I.mesh.tris }, sp = S.G.sim.pos;
    const at = (x, y) => { const m = x < 0 && P.fold; const L = locate(meshL, m ? -x : x, y); if (!L) return null; const o = [0, 0, 0]; for (const [vv, ww] of [[L.a, L.u], [L.b, L.v], [L.c, L.w]]) for (let d = 0; d < 3; d++) o[d] += sp[vv * 3 + d] * ww; if (m) o[0] = -o[0];
      // 投到人台表面再记：两块布浮起的高度不同，也能按人台上的位置对上
      const q = surfaceAt(o[0], o[1], o[2], 0); return [q[0], q[1], q[2]]; };
    const p3 = res.pts.map(p => at(p.x, p.y));
    const e3 = res.pts.map((p, i) => { const q = res.pts[(i + 1) % res.pts.length], n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y))); const a = []; for (let k = 0; k <= n; k++) { const r = at(p.x + (q.x - p.x) * k / n, p.y + (q.y - p.y) * k / n); if (r) a.push(r); } return a; });
    const marks = patternMarks(res.pts, ps.folds || [], ps.tacks || [], P.fold);
    S.flat = { ...res, p3, e3, marks, drape3d: sampleDrape(res.pts, P.fold), name: P.zh, fold: P.fold, bias: !!ps.bias };
    S.trimmed = true; paintTex(); S.taken = true;
    S.screen = 'flat'; setStep(3); renderSide(); sfx.snip(3);
  }
  /** 记下布在人台上的样子（纸样坐标上每 2 cm 一个点）：存进仓库后，工作室 3D 直接按立裁的样子穿上，翻折和体积都还在 */
  function sampleDrape(pts, fold) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of pts) { const x = fold ? Math.abs(p.x) : p.x; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    if (fold) x0 = 0;
    const step = 2, nx = Math.ceil((x1 - x0) / step) + 2, ny = Math.ceil((y1 - y0) / step) + 2, meshL = { xy: S.I.xy, tris: S.I.mesh.tris }, sp = S.G.sim.pos, pos = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const L = locate(meshL, x0 + i * step, y0 + j * step); if (!L) { pos.push(null, null, null); continue; }
      for (let d = 0; d < 3; d++) pos.push(Math.round((sp[L.a * 3 + d] * L.u + sp[L.b * 3 + d] * L.v + sp[L.c * 3 + d] * L.w) * 10) / 10);
    }
    return { x0, y0, step, nx, ny, fold: !!fold, key: bodyKey(M, gender), pos };
  }
  function keepPiece() {
    const P = S.panel, F = S.flat, ps = S.ps; if (!F) return;
    const done = { pts: F.pts, darts: F.darts, notches: F.notches, gathers: F.gathers, marks: F.marks, drape3d: F.drape3d, p3: F.p3, e3: F.e3, name: F.name, fold: F.fold, bias: F.bias, single: !!P.single, zone: P.zone, side: P.side, img: thumb(), date: Date.now() };
    ps.done = done; ps.versions = [...(ps.versions || []), done].slice(-12);
    serializePanel(); saveSoon(true);
    disposeMuslin(); S.panel = null; S.ps = null; S.flat = null; S.trimmed = false; S.screen = 'panels'; renderSide(); sfx.thunk();
    lessonTick(true);
  }
  /** 用取下的纸样再披一次（检查，或者在 2D 改过之后穿回人台） */
  function redrapeFromDone(pid) {
    const ps = S.proj.panels[pid]; if (!ps || !ps.done) return;
    const P = panelSpec(pid, lm, M, M.H);
    let pts = ps.done.pts.map(p => [p.x, p.y]);
    if (P.fold) { // 对折的整片：只披右半边，留 4 cm 过中线
      const clip = [], lim = -4;
      for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], ina = a[0] >= lim, inb = b[0] >= lim; if (ina) clip.push(a); if (ina !== inb) { const t = (lim - a[0]) / (b[0] - a[0]); clip.push([lim, a[1] + (b[1] - a[1]) * t]); } }
      pts = clip;
    }
    let cx = 0, cy = 0; pts.forEach(p => { cx += p[0]; cy += p[1]; }); cx /= pts.length; cy /= pts.length;
    const grow = pts.map(([x, y]) => { const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1; return { x: x + dx / d * 3, y: y + dy / d * 3 }; });
    const chalk = P.fold ? pts.map(p => [Math.max(0, p[0]), p[1]]) : pts;
    Object.assign(ps, { shape: grow, pos: null, pins: [], darts: [], pleats: [], gathers: [], tacks: [], folds: [], notches: [], chalk: [], closed: false, started: false, chalkFromShape: chalk });
    loadPanel(pid);
  }
  /** 把工作室里改过的纸样同步回来（在 2D 编辑器里修过版之后） */
  function syncFromStudio() {
    const map = S.proj.pieceMap || {}, studio = (X.studioPieces && X.studioPieces()) || [];
    let n = 0;
    for (const [pid, pieceId] of Object.entries(map)) {
      const pc = studio.find(p => p.id === pieceId), ps = S.proj.panels[pid]; if (!pc || !ps || !ps.done) continue;
      const old = ps.done, idx = id => pc.pts.findIndex(q => q.id === id);
      const pts = pc.pts.map(q => ({ x: q.x, y: q.y }));
      const nearOld = p => { let bi = 0, bd = 1e9; old.pts.forEach((q, i) => { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; bi = i; } }); return bi; };
      const p3 = pts.map(p => old.p3[nearOld(p)]);
      const e3 = pts.map((p, i) => { const a = p3[i], b = p3[(i + 1) % pts.length]; if (!a || !b) return []; const q = pts[(i + 1) % pts.length], k = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y))); const o = []; for (let j = 0; j <= k; j++) o.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k, a[2] + (b[2] - a[2]) * j / k]); return o; });
      ps.done = { ...old, pts, p3, e3, darts: (pc.darts || []).map(d => [idx(d.a), idx(d.apex), idx(d.b)]).filter(t => t.every(i => i >= 0)), notches: (pc.notches || []).map(idx).filter(i => i >= 0), gathers: (pc.gathers || []).map(g => [idx(g.from), idx(g.to), g.ratio]).filter(t => t[0] >= 0 && t[1] >= 0), synced: Date.now(), date: Date.now() };
      ps.versions = [...(ps.versions || []), ps.done].slice(-12); n++;
    }
    saveSoon(true); renderSide();
    X.toast && X.toast(n ? `已同步 ${n} 片在工作室里改过的纸样。点「用纸样再披」可以穿回人台检查。` : '工作室里没有这个项目的纸样（先从纸样仓库打开它，再回来同步）');
    return n;
  }

  /** 收下的布块 → 纸样 + 自动缝合线 → 纸样仓库 */
  async function save(open) {
    const proj = S.proj, list = panelIds().map(pid => [pid, proj.panels[pid]]).filter(([, ps]) => ps && ps.done);
    if (!list.length) return null;
    proj.pieceMap = proj.pieceMap || {};
    const pieces = list.map(([pid, ps]) => {
      const d = ps.done, spec = panelSpec(pid, lm, M, M.H);
      const pts = d.pts.map((p, i) => ({ id: uid('p'), x: +p.x.toFixed(2), y: +p.y.toFixed(2), ...((d.notches || []).includes(i) ? { name: '剪口' } : {}) }));
      const darts = (d.darts || []).map(k => ({ a: pts[k[0]].id, apex: pts[k[1]].id, b: pts[k[2]].id }));
      const id = proj.pieceMap[pid] || uid('dr'); proj.pieceMap[pid] = id;
      const zt = d.zone || spec.zone;
      return { id, zh: '立裁' + d.name, en: 'Draped ' + pid, pts, darts, tags: [], pair: !d.fold && !d.single, symmetric: !!d.fold, single: !!d.single,
        zone: { type: zt, angle: zt === 'body' && (d.side || spec.side) === 'back' ? 180 : 0 }, grain: d.bias ? 45 : 0, layer: 0, layout: { x: 0, y: 0 }, dy: 0, fabric: null,
        notches: (d.notches || []).map(i => pts[i].id), gathers: (d.gathers || []).map(([a, b, r]) => ({ from: pts[a].id, to: pts[b].id, ratio: r })),
        ...(d.marks ? { marks: d.marks, tacks: d.marks.tacks.map(t => ({ a: { x: t.a[0], y: t.a[1] }, b: { x: t.b[0], y: t.b[1] } })) } : {}),
        ...(d.drape3d ? { drape3d: d.drape3d } : {}), ...(hasSupports(proj.supports) ? { supports: proj.supports } : {}),
        _p3: d.p3, _e3: d.e3, _fold: d.fold };
    });
    const seams = detectSeams(pieces, lm, 3.0, y => { const s = body.torsoAt(Math.min(body.y1 - 0.5, Math.max(body.y0 + 1, y))); return s ? s.rx : 15; });
    pieces.forEach(p => { delete p._p3; delete p._e3; delete p._fold; });
    try { autoLayout(pieces, lm); } catch (e) { let x = 0; for (const p of pieces) { p.layout = { x, y: 0 }; x += 60; } }
    const plan = planOf();
    const doc = JSON.parse(projectJSON());
    Object.assign(doc, { pieces, seams, trims: [], garmentId: plan.garment, params: {}, edgeTrims: { lace: false, cuffLace: false, pearls: false, belt: false }, M, sizeId: proj.sizeId, gender, fabric: { ...state.fabric, image: null } });
    const rec = { id: 'v' + Date.now().toString(36), date: Date.now(), name: `${proj.name} · ${list.map(([, ps]) => ps.done.name).join('、')}`, doc: JSON.stringify(doc), img: list[0][1].done.img, edited: true, draped: true, drapeId: proj.id,
      garmentId: plan.garment, gender, sizeId: proj.sizeId, system: state.system, fabricId: state.fabric.id };
    // 已经存过：每次问覆盖还是另存
    if (proj.vaultId) {
      const choice = opts.saveChoice || await new Promise(res => {
        const b = X.dlg(`<h2>存回纸样仓库</h2><p>这个立裁项目之前存过一份纸样。这次要怎么存？</p>
          <div class="vchoice"><button class="pri" id="dvOver"><b>覆盖原来那份</b><small>仓库里那份纸样换成现在的</small></button><button id="dvNew"><b>另存成新版本</b><small>原来那份保留，再存一份新的</small></button></div>
          <div class="actions"><button id="dvCancel">取消</button></div>`, false);
        b.querySelector('#dvOver').onclick = () => { X.closeDlg(); res('over'); }; b.querySelector('#dvNew').onclick = () => { X.closeDlg(); res('new'); }; b.querySelector('#dvCancel').onclick = () => { X.closeDlg(); res(null); };
      });
      if (!choice) return null;
      if (choice === 'over') rec.id = proj.vaultId; else rec.name += ' · 新版本';
    }
    await X.putVault(rec);
    proj.vaultId = rec.id; await putProject(proj);
    X.toast(`已存进纸样仓库：${rec.name}（自动配了 ${seams.length} 条缝合线）`);
    if (open) { await close(); X.vaultLoad(rec, null); }
    else renderSide();
    return { rec, seams };
  }

  // ---------- 立裁课程 ----------
  function lessonMetrics() {
    const m = { pins: S.pins.size, cfPins: 0, shoulderPins: 0, sidePins: 0, darts: 0, closed: false, taken: false, fitTop: 0, snapped: S.snapped, cowlDrop: 0, folds: 0, tacks: 0, airPins: 0 };
    const L = lessonOf();
    if (!S.G) { const ps = L && S.proj?.panels[L.panel]; m.taken = !!(ps && ps.done); m.closed = m.taken; if (m.taken) { m.pins = 99; m.cfPins = 99; m.shoulderPins = 99; m.sidePins = 99; m.darts = 99; m.fitTop = 1; m.snapped = 99; m.cowlDrop = 99; m.folds = 99; m.tacks = 99; m.airPins = 99; } return m; }
    const ps = S.ps, P = S.panel, I = S.I, sim = S.G.sim;
    m.darts = ps.darts.length + ps.pleats.length; m.folds = (ps.folds || []).length; m.tacks = (ps.tacks || []).length; m.airPins = [...S.pins.values()].filter(r => r.air).length; m.closed = ps.closed; m.taken = !!ps.done || S.taken;
    for (const r of S.pins.values()) {
      const u = I.xy[r.v * 2]; if (Math.abs(u - (P.anchor || 0)) < 2) m.cfPins++;
      const [x, y, z] = r.pos;
      if (y > lm.ySP - 3 && Math.abs(z) < 6 && Math.abs(x) > 4) m.shoulderPins++;
      const s = y > body.y0 && y < body.y1 ? body.torsoAt(y) : null; if (s && Math.abs(x) > s.rx * 0.8 && Math.abs(z) < 6 && y < lm.yArmpit) m.sidePins++;
    }
    const yRef = P.id.startsWith('skirt') ? lm.yHip : lm.yBust; let n = 0, ok = 0;
    for (let v = 0; v < I.nV; v++) { if (I.xy[v * 2 + 1] < yRef) continue; n++; if (fm.sdf(sim.pos[v * 3], sim.pos[v * 3 + 1], sim.pos[v * 3 + 2]) < 1.3) ok++; }
    m.fitTop = n ? ok / n : 0;
    if (P.id === 'cowl') { const v = nearV(0, S.box.v[1] - 1); let top = 0; for (const r of S.pins.values()) top = Math.max(top, r.pos[1]); m.cowlDrop = top - sim.pos[v * 3 + 1]; }
    return m;
  }
  const lessonOf = () => DRAPE_LESSONS.find(l => l.id === S.proj?.lesson);
  function lessonTick(force) {
    const L = lessonOf(); if (!L || (S.panel && S.panel.id !== L.panel)) { lessonEl.hidden = true; return; }
    const m = lessonMetrics(); const st = L.steps.map(([, zh, f]) => ({ zh, ok: !!f(m) }));
    lessonEl.hidden = false;
    const cur = st.findIndex(s => !s.ok), nOk = st.filter(s => s.ok).length;
    lessonEl.innerHTML = `<b>立裁课 · ${esc(L.zh)}</b> <span class="dwlcnt">${nOk}/${st.length} ▾</span><ul class="chk">${st.map((s, i) => `<li class="${s.ok ? 'ok' : ''}${i === cur ? ' cur' : ''}">${esc(s.zh)}</li>`).join('')}</ul>`;
    if (st.every(s => s.ok) && !S.proj.lessonDone) { S.proj.lessonDone = true; saveSoon(); sfx.thunk(); X.toast && X.toast(`立裁课「${L.zh}」完成！作品已经是一个立裁项目，可以继续做成衣服。`); X.onLessonDone && X.onLessonDone(L.id); }
  }


  // ---------- 新手模式：分步向导、帮我做、示范动画、第一次的图示 ----------
  const LS = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } return null; };
  S.mode = LS('atelier.drapeMode') || 'easy';
  const easy = () => S.mode === 'easy' && !(S.proj && S.proj.lesson);
  const markMode = () => root.querySelectorAll('.dwmode button').forEach(b => b.classList.toggle('on', b.dataset.mode === S.mode));
  root.querySelectorAll('.dwmode button').forEach(b => b.onclick = () => { S.mode = b.dataset.mode; LS('atelier.drapeMode', S.mode); markMode(); demoEl.hidden = true; renderSide(); });
  markMode();
  const sleepF = n => new Promise(r => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });

  const introEl = root.querySelector('#dwIntro');
  function showIntro(i = 0) {
    const c = INTRO[i]; introEl.hidden = false;
    introEl.innerHTML = `<div class="dwintroc"><div class="dwintroimg">${c.svg}</div><h2>${c.title}</h2><p>${c.text}</p>
      <div class="dwintrod">${INTRO.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
      <div class="actions">${i ? '<button id="inPrev">上一张</button>' : '<button id="inSkip">跳过</button>'}<button class="pri" id="inNext">${i < INTRO.length - 1 ? '下一张' : '开始立裁'}</button></div></div>`;
    const done = () => { introEl.hidden = true; LS('atelier.drapeIntro', '1'); };
    introEl.querySelector('#inNext').onclick = () => { if (i < INTRO.length - 1) showIntro(i + 1); else done(); };
    const pv = introEl.querySelector('#inPrev'); if (pv) pv.onclick = () => showIntro(i - 1);
    const sk = introEl.querySelector('#inSkip'); if (sk) sk.onclick = done;
  }
  root.querySelector('#dwIntroBtn').onclick = () => showIntro(0);

  const demoEl = root.querySelector('#dwDemo'); let demoT = 0;
  /** 第一次用某个工具时放几秒示范动画；点「?」随时再看 */
  function showDemo(tool, force) {
    const d = DEMOS[tool]; if (!d) return;
    let seen = []; try { seen = JSON.parse(LS('atelier.drapeDemos') || '[]'); } catch (e) { /* 忽略 */ }
    if (!force && (seen.includes(tool) || !easy())) return;
    if (!seen.includes(tool)) { seen.push(tool); LS('atelier.drapeDemos', JSON.stringify(seen)); }
    demoEl.hidden = false;
    demoEl.innerHTML = `<div class="dwdemoimg">${d.svg}</div><div class="dwdemot"><b>${d.zh} · 怎么用</b><p>${d.text}</p><button id="dmOk">知道了</button></div>`;
    demoEl.querySelector('#dmOk').onclick = () => { demoEl.hidden = true; };
    clearTimeout(demoT); demoT = setTimeout(() => { demoEl.hidden = true; }, 10000);
  }

  function wzMetrics() {
    const m = lessonMetrics(); m.extraPins = S.pins.size - (S.anchorN || 0);
    // 「贴合」只看真正穿在身上的那一块（中线到侧缝、肩线到胸围 / 腰到臀），外面多出来的布不算
    const P = S.panel; m.fitW = m.fitTop;
    if (S.G && P.zone === 'body') {
      const I = S.I, p3 = S.G.sim.pos, skirt = P.id.startsWith('skirt'), uMax = skirt ? (M.Hp || M.B) / 4 : M.B / 4, y0 = skirt ? lm.yHip : lm.yBust - 3, y1 = skirt ? lm.yWaist - 1 : lm.ySP - 2, a = P.anchor || 0;
      let n = 0, ok = 0; for (let v = 0; v < I.nV; v++) { const u = Math.abs(I.xy[v * 2] - a), y = I.xy[v * 2 + 1]; if (u < 0.5 || u > uMax || y < y0 || y > y1) continue; n++; if (sdfAll(p3[v * 3], p3[v * 3 + 1], p3[v * 3 + 2]) < 1.6) ok++; }
      m.fitW = n ? ok / n : 1;
    }
    return m;
  }
  function renderWizard() {
    const P = S.panel, ps = S.ps, W = wizardSteps(P);
    const m = wzMetrics(), done = W.map(w => !!w.done(m));
    if (S.wz == null) { const f = done.findIndex((d, i) => !d && !W[i].optional); S.wz = f < 0 ? W.length - 1 : f; }
    if (S.wz >= W.length || S.wz < 0) S.wz = 0;
    const st = W[S.wz], last = st.key === 'take';
    if (st.tools.length && !st.tools.includes(S.tool)) { S.tool = st.tools[0]; S.pend = null; }
    setStep(st.key === 'chalk' ? 2 : last ? 3 : 1);
    side.innerHTML = `<div class="dwrow"><button id="dwList">← 布块</button></div><h3>${esc(P.zh)}${ps.bias ? ' <small>斜裁</small>' : ''}</h3>
      <ol class="wzsteps">${W.map((w, i) => `<li data-wz="${i}" class="${i === S.wz ? 'on' : ''} ${done[i] ? 'ok' : ''}">${done[i] ? '✓ ' : ''}${w.short}</li>`).join('')}</ol>
      <div class="wzcard"><h4>${st.zh}</h4><p>${st.tip}</p>
        ${st.tools.length ? `<div class="wztools">${st.tools.map((k, i) => `<span class="wzt"><button data-tool="${k}" class="${S.tool === k ? 'on' : ''} ${i === 0 && !done[S.wz] && !S.wzUsed ? 'glow' : ''}">${TOOLS_ZH[k]}</button><button class="wzq" data-demo="${k}" title="看示范动画">?</button></span>`).join('')}</div>` : ''}
        ${st.key === 'chalk' && ps.chalk.length ? `<p class="note">已点 ${ps.chalk.length} 个点${ps.closed ? ' · <b>已闭合</b>' : ''} <button id="dwClearChalk" class="mini">清空重画</button></p>` : ''}
        ${st.help ? `<button id="wzHelp" class="wzhelp">✨ ${st.help}</button>` : ''}
        <p class="wzstate ${done[S.wz] ? 'ok' : ''}" id="wzState">${done[S.wz] ? (last ? '✓ 已经取下' : '✓ 这一步可以了，点「下一步」') : st.need}</p>
      </div>
      <div class="wznav"><button id="wzPrev" ${S.wz ? '' : 'disabled'}>← 上一步</button><button id="wzNext" class="pri ${done[S.wz] || (last && ps.closed) ? 'glow' : ''}" ${last && !ps.closed ? 'disabled' : ''}>${last ? '✂ 剪下、取下展平' : '下一步 →'}</button></div>
      <div class="dwrow"><button id="dwUndo" ${S.history.length ? '' : 'disabled'}>撤销</button><button id="dwReset">重新披</button></div>
      <p class="note">想用翻折、布别布、垫棉裙撑等更多工具，点右上角切到「专业」。</p>`;
    const q = id => side.querySelector(id);
    side.querySelectorAll('[data-wz]').forEach(b => b.onclick = () => { S.wz = +b.dataset.wz; S.wzUsed = false; S.pend = null; renderSide(); });
    side.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => { S.tool = b.dataset.tool; S.pend = null; S.wzUsed = true; setHint(''); showDemo(S.tool); renderSide(); });
    side.querySelectorAll('[data-demo]').forEach(b => b.onclick = () => showDemo(b.dataset.demo, true));
    if (q('#dwClearChalk')) q('#dwClearChalk').onclick = () => { ps.chalk = []; ps.closed = false; S.trimmed = false; paintTex(); renderSide(); saveSoon(); };
    if (q('#wzHelp')) q('#wzHelp').onclick = async e => { e.target.disabled = true; e.target.textContent = '正在帮你做…'; try { await HELP[st.key](); } finally { renderSide(); } };
    q('#wzPrev').onclick = () => { S.wz--; S.wzUsed = false; S.pend = null; renderSide(); };
    q('#wzNext').onclick = () => { if (last) return takeOff(); S.wz++; S.wzUsed = false; S.pend = null; setHint(''); renderSide(); const n = wizardSteps(P)[S.wz]; if (n && n.tools[0]) showDemo(n.tools[0]); };
    q('#dwUndo').onclick = undo;
    q('#dwReset').onclick = () => { Object.assign(ps, { pos: null, pins: [], darts: [], pleats: [], gathers: [], tacks: [], folds: [], notches: [], chalk: [], closed: false, started: false }); S.wz = 0; loadPanel(P.id); };
    q('#dwList').onclick = () => { saveSoon(true); disposeMuslin(); S.panel = null; S.ps = null; S.screen = 'panels'; renderSide(); };
  }
  /** 每隔一会儿刷新向导里「这一步做好了没有」（不整页重画） */
  function wizardTick() {
    if (!easy() || S.screen !== 'drape' || !S.G || !side.querySelector('.wzcard')) return;
    const W = wizardSteps(S.panel), m = wzMetrics(), st = W[S.wz] || W[0], ok = !!st.done(m), last = st.key === 'take';
    const el = side.querySelector('#wzState'); if (el) { el.textContent = ok ? (last ? '✓ 已经取下' : '✓ 这一步可以了，点「下一步」') : st.need; el.classList.toggle('ok', ok); }
    const nx = side.querySelector('#wzNext'); if (nx) { nx.classList.toggle('glow', ok || (last && S.ps.closed)); if (last) nx.disabled = !S.ps.closed; }
    side.querySelectorAll('.wzsteps li').forEach((li, i) => { const d = !!W[i].done(m); li.classList.toggle('ok', d); li.textContent = (d ? '✓ ' : '') + W[i].short; });
    const ud = side.querySelector('#dwUndo'); if (ud) ud.disabled = !S.history.length;
  }

  // 「帮我做」：按人台上的标志点自动别针、抚平、捏省、划粉（像老师示范一遍）
  const rxAt = y => body.torsoAt(Math.min(body.y1 - 0.5, Math.max(body.y0 + 0.5, y))).rx;
  /** 腰部要捏掉的量（一个省最多这么多，多的留给侧缝） */
  function excessOf(P) {
    const B4 = M.B / 4, W4 = M.W / 4, H4 = (M.Hp || M.B) / 4;
    if (P.id.startsWith('skirt')) return Math.min(P.side === 'back' ? 3.5 : 3, Math.max(1, H4 - W4 - 1));
    return Math.min(P.side === 'back' ? 3 : 4.5, Math.max(1.5, B4 - W4 - 0.5));
  }
  function pinAt(u, v, tgt) { const k = nearV(u, v); if (k < 0 || S.pins.has(k)) return; addPin(k, surfaceAt(tgt[0], tgt[1], tgt[2], 0.6)); }
  function helpPins() {
    const P = S.panel, ex = excessOf(P), W4 = M.W / 4;
    if (P.id.startsWith('skirt')) {
      const H4 = (M.Hp || M.B) / 4;
      pinAt(H4 + 1, lm.yHip, [rxAt(lm.yHip) + 0.7, lm.yHip, 0]);
      pinAt(W4 + 1 + ex, lm.yWaist - 0.5, [rxAt(lm.yWaist) + 0.7, lm.yWaist - 0.5, 0]);
    } else {
      const B4 = M.B / 4, S2 = M.S / 2, N6 = M.N / 6;
      pinAt(N6 + 0.8, lm.yNeck + 1.5, [M.N / 6.3 + 0.6, lm.yNeck + 2.6, 0]);
      pinAt(S2 - 0.5, lm.ySP + 0.6, [S2 - 0.8, lm.ySP + 0.9, 0]);
      pinAt(B4 + 1.5, lm.yArmpit - 3, [rxAt(lm.yArmpit - 4) + 0.7, lm.yArmpit - 3, 0]);
      pinAt(W4 + 1 + ex, lm.yWaist + 1, [rxAt(lm.yWaist) + 0.7, lm.yWaist + 1, 0]);
    }
    S.G.sim.wake(); saveSoon(); sfx.pin();
  }
  async function helpSmooth() {
    const sim = S.G.sim, I = S.I, yRef = S.panel.id.startsWith('skirt') ? lm.yHip : S.panel.zone === 'body' ? lm.yBust - 3 : -1e9;
    for (let r = 0; r < 5; r++) {
      for (let k = 0; k < 10; k++) for (let v = r % 5; v < sim.n; v += 5) { if (I.xy[v * 2 + 1] < yRef) continue; smoothAt({ x: sim.pos[v * 3], y: sim.pos[v * 3 + 1], z: sim.pos[v * 3 + 2] }); }
      sim.wake(); await sleepF(12);
    }
    saveSoon();
  }
  function helpDart() {
    const P = S.panel, ex = excessOf(P), skirt = P.id.startsWith('skirt'), back = P.side === 'back';
    const xc = skirt ? (M.W / 4) * (back ? 0.5 : 0.45) : back ? lm.bpX - 0.5 : lm.bpX, y = lm.yWaist;
    const apex = skirt ? lm.yWaist - (back ? 13 : 9) : back ? lm.yBust + 1 : lm.yBust - 2.5;
    const A = atUV(xc - ex / 2, y), B = atUV(xc + ex / 2, y), C = atUV(xc, apex); if (!A || !B || !C) return;
    addFold('dart', A, B, C); sfx.pin();
  }
  /** 布上离 3D 点最近的位置（重心坐标） */
  function fabricAt(p, exp) {
    // 3D 上离这个点近（4 cm 内），并且在布上的位置接近预期的那一处——避免选到皱起来、折过来的多余布
    const P = S.G.sim.pos, T = S.I.mesh.tris, xy = S.I.xy; let best = null, bd = 1e9;
    for (let t = 0; t < T.length; t += 3) {
      const a = T[t], b = T[t + 1], c = T[t + 2];
      const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
      if (Math.abs(ax - p[0]) > 6 || Math.abs(ay - p[1]) > 6 || Math.abs(az - p[2]) > 6) continue;
      const w = closestBary(p, P, a, b, c), x = ax * w[0] + P[b * 3] * w[1] + P[c * 3] * w[2], y = ay * w[0] + P[b * 3 + 1] * w[1] + P[c * 3 + 1] * w[2], z = az * w[0] + P[b * 3 + 2] * w[1] + P[c * 3 + 2] * w[2];
      const d = Math.hypot(x - p[0], y - p[1], z - p[2]); if (d > 4.5) continue;
      let sc = d;
      if (exp) { const u = xy[a * 2] * w[0] + xy[b * 2] * w[1] + xy[c * 2] * w[2], v = xy[a * 2 + 1] * w[0] + xy[b * 2 + 1] * w[1] + xy[c * 2 + 1] * w[2]; sc += 0.6 * Math.hypot(u - exp[0], v - exp[1]); }
      if (sc < bd) { bd = sc; best = { tri: [a, b, c], w }; }
    }
    return best;
  }
  function closestBary(p, P, a, b, c) { // 点到三角形最近点（Ericson）
    const A = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2]], B = [P[b * 3], P[b * 3 + 1], P[b * 3 + 2]], C = [P[c * 3], P[c * 3 + 1], P[c * 3 + 2]];
    const sub = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]], dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    const ab = sub(B, A), ac = sub(C, A), ap = sub(p, A), d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return [1, 0, 0];
    const bp = sub(p, B), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return [0, 1, 0];
    const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return [1 - v, v, 0]; }
    const cp = sub(p, C), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return [0, 0, 1];
    const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [1 - w, 0, w]; }
    const va = d3 * d6 - d5 * d4; if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return [0, 1 - w, w]; }
    const den = 1 / (va + vb + vc), v = vb * den, w = vc * den; return [1 - v - w, v, w];
  }
  /** 沿人台标记带的位置画轮廓：领口 → 肩线 → 袖窿 → 侧缝 → 腰线（裙子：腰线 → 侧缝 → 下摆） */
  function helpChalk() {
    const P = S.panel, back = P.side === 'back', sz = back ? -1 : 1, skirt = P.id.startsWith('skirt');
    const T = y => body.torsoAt(Math.min(body.y1 - 0.5, Math.max(body.y0 + 0.5, y)));
    const rz = s => back ? s.rzB : s.rzF, on = (x, y, z) => surfaceAt(x, y, z, 0);
    const pts = [], exp = [], W4 = M.W / 4, B4 = M.B / 4, ex = excessOf(P), lerp = (a, b, t) => a + (b - a) * t;
    // 每个点：人台上的位置 + 它在坯布上大概的位置（坯布是按「离中线多远、多高」铺的，和「帮我别针」用的是同一套）
    if (skirt) {
      const uW = W4 + 1 + ex, H4 = (M.Hp || M.B) / 4 + 1;
      for (let k = 0; k <= 6; k++) { const t = k / 6, th = t * Math.PI / 2, s = T(lm.yWaist); pts.push(on(s.rx * Math.sin(th), lm.yWaist, sz * rz(s) * Math.cos(th))); exp.push([uW * t, lm.yWaist]); }
      for (let k = 1; k <= 4; k++) { const t = k / 4, y = lm.yWaist - (lm.yWaist - lm.yHip) * t; pts.push(on(rxAt(y), y, 0)); exp.push([lerp(uW, H4, t), y]); }
    } else {
      const yCN = back ? lm.yNeck - 1.5 : lm.yNeck - 6.5, nx = M.N / 6.3 + 0.3, yNS = lm.yNeck + 2, uN = M.N / 6 + 0.8, uS = M.S / 2 - 0.5, uA = B4 + 1.5, uW = W4 + 1 + ex;
      for (let k = 0; k <= 6; k++) { const a = k / 6 * Math.PI / 2, x = nx * Math.sin(a), y = yCN + (yNS - yCN) * (1 - Math.cos(a)), s = T(y); pts.push(on(x, y, sz * rz(s) * Math.cos(a) * 1.2)); exp.push([uN * Math.sin(a), lerp(yCN, lm.yNeck + 1.5, 1 - Math.cos(a))]); }
      const S2 = M.S / 2 - 1; for (let k = 1; k <= 4; k++) { const t = k / 4; pts.push(on(nx + (S2 - nx) * t, yNS + (lm.ySP + 0.5 - yNS) * t + 1.5, 0)); exp.push([lerp(uN, uS, t), lerp(lm.yNeck + 1.5, lm.ySP + 0.6, t)]); }
      const yAp = lm.yArmpit - 2, rxA = rxAt(yAp), bow = back ? 2 : 3.5;
      for (let k = 1; k <= 6; k++) { const t = k / 6, y = lm.ySP - (lm.ySP - yAp) * Math.pow(t, 1.2), x = S2 + (rxA - S2) * t - bow * Math.sin(Math.PI * t), s = T(y); pts.push(on(x, y, sz * rz(s) * 0.6 * Math.sin(Math.PI * t))); exp.push([lerp(uS, uA, t) - bow * Math.sin(Math.PI * t), y]); }
      for (let k = 1; k <= 4; k++) { const t = k / 4, y = yAp - (yAp - lm.yWaist) * t; pts.push(on(rxAt(y), y, 0)); exp.push([lerp(uA, uW, t), y]); }
      for (let k = 1; k <= 6; k++) { const t = k / 6, th = (1 - t) * Math.PI / 2, s = T(lm.yWaist); pts.push(on(s.rx * Math.sin(th), lm.yWaist, sz * rz(s) * Math.cos(th))); exp.push([uW * (1 - t), lm.yWaist]); }
    }
    // 选到的位置离预期太远（多半是皱起来的布）就用预期位置；再去掉来回折返的尖角
    let chalk = pts.map((p, i) => { const c = fabricAt(p, exp[i]); if (c) { const u = uvOf(c); if (Math.hypot(u[0] - exp[i][0], u[1] - exp[i][1]) < 2.5) return c; } return atUV(exp[i][0], exp[i][1]); }).filter(Boolean);
    // 把这些点在布上顺一顺（领口、肩点、腋下、腰侧这些转角不动），线条就不会一抖一抖
    { const corner = new Set(skirt ? [0, 6, 10] : [0, 6, 10, 16, 20, 26]); let U = chalk.map(uvOf);
      for (let pass = 0; pass < 3; pass++) U = U.map((u, i) => corner.has(i) || i === 0 || i === U.length - 1 ? u : [(U[i - 1][0] + 2 * u[0] + U[i + 1][0]) / 4, (U[i - 1][1] + 2 * u[1] + U[i + 1][1]) / 4]);
      if (U.length === pts.length) chalk = U.map(u => atUV(u[0], u[1])).filter(Boolean); }
    for (let pass = 0; pass < 2; pass++) chalk = chalk.filter((c, i, arr) => { if (i === 0 || i === arr.length - 1) return true; const a = uvOf(arr[i - 1]), b = uvOf(c), d = uvOf(arr[i + 1]); const v1 = [b[0] - a[0], b[1] - a[1]], v2 = [d[0] - b[0], d[1] - b[1]], l1 = Math.hypot(...v1), l2 = Math.hypot(...v2); if (l1 < 0.3 || l2 < 0.3) return l1 >= 0.3; return (v1[0] * v2[0] + v1[1] * v2[1]) / (l1 * l2) > -0.6; });
    if (skirt && chalk.length) { // 臀围以下：布自然垂下，按布上的位置画侧缝和下摆（A 字微微放开）
      const last = uvOf(chalk[chalk.length - 1]), yHem = S.box.v[0] + 4;
      for (const [u, v] of [[last[0] + 2, (last[1] + yHem) / 2], [last[0] + 4, yHem], [last[0] / 2, yHem], [0, yHem]]) { const c = atUV(u, v); if (c) chalk.push(c); }
    }
    if (chalk.length < 3) { setHint('布还没盖到要划粉的地方：先把布别好、抚平，再点「帮我划粉」。'); return; }
    S.ps.chalk = chalk; S.ps.closed = true; S.trimmed = false; S.snapped = Math.max(S.snapped || 0, 3);
    paintTex(); saveSoon(); sfx.paper();
  }
  const HELP = { pin: async () => helpPins(), smooth: helpSmooth, dart: async () => helpDart(), chalk: async () => helpChalk(), take: async () => {} };
  /** 「从现成款式开始」：第一次打开一块布时，先帮你别针、抚平、捏省，你从划粉开始调整 */
  async function autoPrepare(pid) {
    setHint('正在帮你把坯布披好、别好…'); await sleepF(30); if (!S.panel || S.panel.id !== pid) return;
    helpPins(); await sleepF(45); if (!S.panel || S.panel.id !== pid) return;
    await helpSmooth(); if (!S.panel || S.panel.id !== pid) return;
    if (S.panel.zone === 'body') helpDart();
    await sleepF(20); if (!S.panel || S.panel.id !== pid) return;
    S.history = []; S.wz = wizardSteps(S.panel).findIndex(w => w.key === 'chalk');
    setHint('前面几步已经帮你做好了（点右边上面的步骤可以回去调整，拖一拖、补一针都行）。<br>现在<b>划粉</b>：沿黑色标记带点一圈，或者点「✨ 帮我划粉」。');
    renderSide();
  }

  // ---------- 侧栏 ----------
  function renderSide() {
    root.querySelector('#dwProjName').textContent = S.proj ? '· ' + S.proj.name : '';
    if (S.screen === 'projects' || !S.proj) return renderProjects();
    if (S.screen === 'panels' || !S.panel) return renderPanels();
    if (S.screen === 'flat' && S.flat) return renderFlat();
    return easy() ? renderWizard() : renderTools();
  }
  async function renderProjects() {
    setStep(-1); setHint(''); lessonEl.hidden = true;
    const list = await listProjects();
    if (easy()) {
      side.innerHTML = `<h3>开始立裁</h3><p class="note">选一个款式：系统先帮你把坯布披好、别好、捏好省，你跟着步骤调整、划粉、取下就行。</p>
        <div class="dwtpl">${TEMPLATES.map(t => `<button class="dwtplc" data-tpl="${t.plan}">${t.svg}<b>${t.zh}</b><small>${t.sub}</small></button>`).join('')}</div>
        ${list.length ? `<h3>接着做</h3><div class="dwprojs">${list.map(p => { const pl = PLANS[p.plan] || PLANS.bodice, ids = [...pl.panels, ...(p.addons || [])], done = ids.filter(id => p.panels?.[id]?.done).length; return `<div class="dwpj">${p.thumb ? `<img src="${p.thumb}" alt="">` : '<span class="ic">▭</span>'}<div class="dwpi"><b>${esc(p.name)}</b><small>${esc(pl.zh)} · 已取下 ${done}/${ids.length} 片</small><small>${when(p.updated)}</small></div><span class="dwpa"><button class="pri" data-open="${p.id}">继续</button><button data-del="${p.id}" class="del">删除</button></span></div>`; }).join('')}</div>` : ''}
        <p class="note">公主线、垂坠领、不对称、自由披挂等更多款式，以及导入、导出、复制项目，在右上角「专业」模式里。</p>`;
      side.querySelectorAll('[data-tpl]').forEach(b => b.onclick = () => newProject(b.dataset.tpl, { auto: true }));
      side.querySelectorAll('[data-open]').forEach(b => b.onclick = () => openProject(b.dataset.open));
      side.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
        if (b.dataset.sure) { await deleteProject(b.dataset.del); renderProjects(); return; }
        b.dataset.sure = '1'; b.textContent = '确定删除？'; b.classList.add('warn'); setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = '删除'; b.classList.remove('warn'); } }, 3000);
      });
      return;
    }
    side.innerHTML = `<h3>我的立裁项目</h3>
      <div class="dwnew"><select id="dwPlan">${Object.entries(PLANS).map(([k, p]) => `<option value="${k}">${p.zh}</option>`).join('')}</select><button class="pri" id="dwNewBtn">新建项目</button></div>
      <p class="note">每一步都会自动保存，关掉再来可以接着做。新项目的人台用工作室当前的号型 ${esc(state.sizeId)}。</p>
      <div class="dwprojs">${list.map(p => { const pl = PLANS[p.plan] || PLANS.bodice, ids = [...pl.panels, ...(p.addons || [])], done = ids.filter(id => p.panels?.[id]?.done).length; return `<div class="dwpj">${p.thumb ? `<img src="${p.thumb}" alt="">` : '<span class="ic">▭</span>'}<div class="dwpi"><b>${esc(p.name)}</b><small>${esc(pl.zh)} · ${esc(p.sizeId)} · 已取下 ${done}/${ids.length} 片${p.lesson ? ' · 立裁课' : ''}${p.vaultId ? ' · 已存仓库' : ''}</small><small>${when(p.updated)}</small></div>
        <span class="dwpa"><button class="pri" data-open="${p.id}">继续</button><button data-ren="${p.id}">改名</button><button data-dup="${p.id}">复制</button><button data-exp="${p.id}">导出</button><button data-del="${p.id}" class="del">删除</button></span></div>`; }).join('') || '<p class="note">还没有项目。选一个款式，点「新建项目」开始。</p>'}</div>
      <div class="dwrow"><button id="dwImport">导入项目文件…</button></div><input type="file" id="dwFile" accept=".json,application/json" hidden>`;
    side.querySelector('#dwNewBtn').onclick = () => newProject(side.querySelector('#dwPlan').value);
    side.querySelectorAll('[data-open]').forEach(b => b.onclick = () => openProject(b.dataset.open));
    side.querySelectorAll('[data-ren]').forEach(b => b.onclick = async () => { const p = await getProject(b.dataset.ren); const n = prompt('新名字', p.name); if (n && n.trim()) { p.name = n.trim(); await putProject(p); renderProjects(); } });
    side.querySelectorAll('[data-dup]').forEach(b => b.onclick = async () => { const p = JSON.parse(JSON.stringify(await getProject(b.dataset.dup))); p.id = newId(); p.name += '（副本）'; p.vaultId = null; p.pieceMap = null; p.created = Date.now(); await putProject(p); renderProjects(); });
    side.querySelectorAll('[data-exp]').forEach(b => b.onclick = async () => { const p = await getProject(b.dataset.exp); await X.download(`立裁项目_${p.name}.json`, new Blob([projectFile(p)], { type: 'application/json' }), t => X.toast(t)); });
    side.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      if (b.dataset.sure) { await deleteProject(b.dataset.del); renderProjects(); return; }
      b.dataset.sure = '1'; b.textContent = '确定删除？'; b.classList.add('warn'); setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = '删除'; b.classList.remove('warn'); } }, 3000);
    });
    side.querySelector('#dwImport').onclick = () => side.querySelector('#dwFile').click();
    side.querySelector('#dwFile').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const p = parseProjectFile(await f.text()); await putProject(p); X.toast('项目已导入'); renderProjects(); } catch (err) { X.toast('导入失败：' + err.message); } };
  }
  async function newProject(plan, extra = {}) {
    const n = (await listProjects()).filter(p => p.plan === plan).length + 1;
    const p = { id: newId(), name: `${PLANS[plan].zh} ${n}`, plan, created: Date.now(), updated: Date.now(), gender: state.gender, M: { ...state.M }, sizeId: state.sizeId, panels: {}, addons: [], tapes: [], ...extra };
    await putProject(p); await openProject(p.id, true);
    if (extra.auto && easy()) loadPanel(PLANS[plan].panels[0]);   // 现成款式：直接从第一块布开始
    return p;
  }
  async function openProject(id, fresh) {
    const p = await getProject(id); if (!p) return;
    S.proj = p; p.panels = p.panels || {}; p.tapes = p.tapes || []; p.addons = p.addons || [];
    setForm(p.M, p.gender); S.tapeDraft = []; drawUserTapes();
    p.supports = p.supports || defaultSupports(); refreshSupports();
    const cur = p.current && p.panels[p.current];
    if (!fresh && cur && cur.started && !cur.done) loadPanel(p.current);
    else { S.screen = 'panels'; renderSide(); }
    lessonTick(true);
  }
  function renderPanels() {
    setStep(0); lessonTick(true);
    const p = S.proj, plan = planOf(), ids = panelIds();
    const ez = easy(), nextId = ids.find(id => !(p.panels[id] && p.panels[id].done));
    const card = id => { const P = panelSpec(id, lm, M, M.H), ps = p.panels[id], d = ps && ps.done;
      const st = d ? `已取下${ps.versions && ps.versions.length > 1 ? ` · ${ps.versions.length} 个版本` : ''}${d.synced ? ' · 已同步工作室修改' : ''}` : ps && ps.started ? '披到一半，点继续' : `${Math.round(P.u[1] - P.u[0])} × ${Math.round(P.v[1] - P.v[0])} cm 坯布${P.fold ? ' · 对折' : ''}${(ps ? ps.bias : P.bias) ? ' · 斜裁' : ''}`;
      return `<div class="dwpanel ${d ? 'done' : ''}">${d && d.img ? `<img src="${d.img}" alt="">` : '<span class="ic">▭</span>'}<b>${P.zh}</b><small>${st}</small>
        <span class="dwpa"><button class="pri ${ez && id === nextId ? 'glow' : ''}" data-panel="${id}">${d ? '重新披' : ps && ps.started ? '继续披' : '开始披'}</button>${ez ? '' : d ? `<button data-redrape="${id}">用纸样再披</button><button data-vers="${id}">版本</button>` : ''}${!ez && !d && !(ps && ps.started) && P.zone === 'body' ? `<label class="dwbias"><input type="checkbox" data-bias="${id}" ${(ps ? ps.bias : P.bias) ? 'checked' : ''}> 斜裁</label>` : ''}${!ez && ps && ps.pos ? `<label class="dwbias" title="披别的布块时，这块布留在人台上，新布会盖在它外面"><input type="checkbox" data-layer="${id}" ${ps.layer ? 'checked' : ''}> 留在人台上当下层</label>` : ''}</span></div>`; };
    const nDone = ids.filter(id => p.panels[id] && p.panels[id].done).length;
    side.innerHTML = `<div class="dwrow"><button id="dwBackList">← 项目列表</button></div>
      <h3>${esc(p.name)} <small>${esc(plan.zh)}</small></h3>
      ${ez ? `<p class="note">按顺序把每块布披好、取下（${nDone}/${ids.length}）；全部取下后点「存进并打开缝合」，就能在工作室看到缝好的衣服。</p>` : ''}
      <div class="dwpanels">${ids.map(card).join('')}</div>
      ${ez ? '' : `<div class="dwrow">${ADDONS.filter(a => !p.addons.includes(a)).map(a => `<button data-add="${a}">＋ ${a === 'sleeve' ? '袖子' : '领子'}</button>`).join('')}${p.addons.map(a => `<button data-rm="${a}" class="del">－ ${a === 'sleeve' ? '袖子' : '领子'}</button>`).join('')}</div>
      ${p.pieceMap ? `<div class="dwrow"><button id="dwSync" title="在工作室 2D 里改过版之后，把改动拿回来">从工作室同步改过的纸样</button></div>` : ''}
      ${supHTML()}`}
      <div class="dwsave"><button id="dwSave" ${nDone ? '' : 'disabled'}>存进纸样仓库</button><button id="dwSaveOpen" class="pri ${ez && nDone === ids.length ? 'glow' : ''}" ${nDone ? '' : 'disabled'}>存进并打开缝合</button></div>
      <p class="note">存进去时会按布块在人台上贴合的位置，自动找出肩缝、侧缝、腰缝、后中缝、袖窿、袖底缝、领口。${p.vaultId ? '这个项目已经存过一份，再存时会问你覆盖还是另存。' : ''}</p>`;
    side.querySelector('#dwBackList').onclick = () => { S.screen = 'projects'; S.proj = null; refreshSupports(); layerGroup.clear(); renderSide(); };
    side.querySelectorAll('[data-panel]').forEach(b => b.onclick = () => { const id = b.dataset.panel, ps = p.panels[id]; if (ps && ps.done) Object.assign(ps, { pos: null, pins: [], darts: [], pleats: [], gathers: [], tacks: [], folds: [], notches: [], chalk: [], closed: false, shape: null, started: false }); loadPanel(id); });
    side.querySelectorAll('[data-redrape]').forEach(b => b.onclick = () => redrapeFromDone(b.dataset.redrape));
    side.querySelectorAll('[data-vers]').forEach(b => b.onclick = () => showVersions(b.dataset.vers));
    side.querySelectorAll('[data-layer]').forEach(b => b.onchange = () => { p.panels[b.dataset.layer].layer = b.checked; saveSoon(); });
    side.querySelectorAll('[data-bias]').forEach(b => b.onchange = () => { const id = b.dataset.bias; p.panels[id] = Object.assign(blankPanel(false), p.panels[id] || {}); p.panels[id].bias = b.checked; saveSoon(); });
    side.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { p.addons.push(b.dataset.add); saveSoon(); renderPanels(); });
    side.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { p.addons = p.addons.filter(a => a !== b.dataset.rm); saveSoon(); renderPanels(); });
    const sy = side.querySelector('#dwSync'); if (sy) sy.onclick = syncFromStudio;
    bindSup(side);
    side.querySelector('#dwSave').onclick = () => save(false);
    side.querySelector('#dwSaveOpen').onclick = () => save(true);
  }
  function showVersions(pid) {
    const ps = S.proj.panels[pid], vs = (ps.versions || []).slice().reverse();
    const b = X.dlg(`<h2>${esc(panelSpec(pid, lm, M, M.H).zh)} · 版本</h2><p class="note">每次「收下这片」或从工作室同步都会留一个版本（最多 12 个）。</p>
      <div class="dwvers">${vs.map((v, i) => `<div class="dwver">${flatSVG(v)}<small>${new Date(v.date).toLocaleString('zh-CN')}${v.synced ? ' · 从工作室同步' : ''}${v === ps.done || v.date === ps.done.date ? ' · <b>当前</b>' : ''}</small>${v === ps.done || v.date === ps.done.date ? '' : `<button data-v="${i}">退回这个版本</button>`}</div>`).join('')}</div>`, true);
    b.querySelectorAll('[data-v]').forEach(x => x.onclick = () => { ps.done = vs[+x.dataset.v]; saveSoon(true); X.closeDlg(); renderPanels(); X.toast('已退回这个版本'); });
  }
  function renderFlat() {
    const F = S.flat;
    side.innerHTML = `<h3>${esc(S.panel.zh)} · 展平</h3>${flatSVG(F)}
      <p class="note">已修顺轮廓${F.darts.length ? `、处理了 ${F.darts.length} 个省道 / 褶裥（两边等长）` : ''}${F.notches.length ? `、${F.notches.length} 个剪口` : ''}${F.gathers.length ? `、${F.gathers.length} 段抽褶` : ''}${F.fold ? '，并对折展开成整片' : S.panel.single ? '' : '，会裁左右两片'}。净样 ${F.w.toFixed(1)} × ${F.h.toFixed(1)} cm，缝份在导出打版图时加。</p>
      ${F.marks && (F.marks.folds.length || F.marks.tacks.length) ? `<p class="note">纸样上标了${F.marks.folds.length ? ` <b style="color:#8a5a2b">${F.marks.folds.length} 条翻折线</b>` : ''}${F.marks.tacks.length ? ` <b style="color:#2f5d8a">${F.marks.tacks.length} 组对位点</b>（编号相同的两点缝 / 别在一起）` : ''}。工作室打印的打版图不变；带记号的展开图可以在这里下载。</p>` : ''}
      <div class="dwrow"><button id="dwDlFlat">下载立裁展开图（SVG，1:1）</button></div>
      <div class="actions"><button id="dwBack">回去再改</button><button id="dwKeep" class="pri">收下这片</button></div>`;
    side.querySelector('#dwDlFlat').onclick = () => X.download(`立裁展开图_${S.proj.name}_${S.panel.zh}.svg`, new Blob([flatSVG(F, true)], { type: 'image/svg+xml' }), t => X.toast(t));
    side.querySelector('#dwBack').onclick = () => { S.trimmed = false; S.flat = null; S.taken = false; paintTex(); S.screen = 'drape'; setStep(2); renderSide(); };
    side.querySelector('#dwKeep').onclick = keepPiece;
  }
  function supHTML() {
    const sup = S.proj.supports || (S.proj.supports = defaultSupports()), cr = sup.crin || {};
    return `<details class="dwsup" ${S.supOpen ? 'open' : ''}><summary>支撑物：垫棉 · 裙撑${hasSupports(sup) ? ' <b>使用中</b>' : ''}</summary>
      <div class="dwsupg">${PAD_TYPES.map(([k, zh]) => `<label><input type="checkbox" data-pad="${k}" ${sup.pads[k] ? 'checked' : ''}> ${zh}</label>`).join('')}</div>
      <label class="dwsl">垫子厚度 <input type="range" id="dwPadT" min="0.8" max="4" step="0.2" value="${sup.padT}"> <span>${(+sup.padT).toFixed(1)} cm</span></label>
      <label class="dwsl">裙撑 <select id="dwCrin">${CRIN_TYPES.map(([k, zh]) => `<option value="${k}" ${cr.shape === k ? 'selected' : ''}>${zh}</option>`).join('')}</select></label>
      ${cr.shape && cr.shape !== 'none' ? `<label class="dwsl">长度 <input type="range" id="dwCrLen" min="20" max="100" step="2" value="${cr.len}"> <span>${cr.len} cm</span></label><label class="dwsl">撑开 <input type="range" id="dwCrFl" min="4" max="60" step="1" value="${cr.flare}"> <span>${cr.flare} cm</span></label>` : ''}
      <p class="note">支撑物整个项目共用。布会被撑在它外面；存进纸样仓库后，工作室 3D 里也会穿着它。</p></details>`;
  }
  function bindSup(box) {
    const sup = S.proj.supports, q = id => box.querySelector(id), d = box.querySelector('.dwsup'); if (!d) return;
    d.ontoggle = () => { S.supOpen = d.open; };
    const apply = re => { refreshSupports(); saveSoon(); if (re) renderSide(); };
    box.querySelectorAll('[data-pad]').forEach(b => b.onchange = () => { sup.pads[b.dataset.pad] = b.checked; apply(true); });
    q('#dwPadT').oninput = e => { sup.padT = +e.target.value; e.target.nextElementSibling.textContent = sup.padT.toFixed(1) + ' cm'; apply(); };
    q('#dwCrin').onchange = e => { sup.crin.shape = e.target.value; apply(true); };
    if (q('#dwCrLen')) q('#dwCrLen').oninput = e => { sup.crin.len = +e.target.value; e.target.nextElementSibling.textContent = sup.crin.len + ' cm'; apply(); };
    if (q('#dwCrFl')) q('#dwCrFl').oninput = e => { sup.crin.flare = +e.target.value; e.target.nextElementSibling.textContent = sup.crin.flare + ' cm'; apply(); };
  }
  function renderTools() {
    const T = TOOLS;
    const ps = S.ps, P = S.panel;
    if (!T.some(t => t[0] === S.tool)) S.tool = 'drag';
    side.innerHTML = `<div class="dwrow"><button id="dwList">← 布块</button></div><h3>${esc(P.zh)}${ps.bias ? ' <small>斜裁</small>' : ''}</h3><p class="note">${esc(P.tip)}</p>
      <div class="dwtools">${T.map(([k, zh, t]) => `<button data-tool="${k}" class="${S.tool === k ? 'on' : ''}" title="${t}">${zh}</button>`).join('')}</div>
      <p class="dwtip">${T.find(t => t[0] === S.tool)[2]}</p>
      ${S.tool === 'chalk' ? `<label class="dwsnap"><input type="checkbox" id="dwSnap" ${S.snap ? 'checked' : ''}> 靠近标记带时吸附过去</label><p class="note">已点 ${ps.chalk.length} 个点${ps.closed ? ' · <b>轮廓已闭合</b>' : '（至少 3 个，点回起点闭合）'}</p>${ps.chalk.length ? '<button id="dwClearChalk">清空划粉</button>' : ''}` : ''}
      ${S.tool === 'drag' ? `<label class="dwsnap"><input type="checkbox" id="dwPull" ${S.pull ? 'checked' : ''}> 往外拉：上下拖，把布拉离人台做体积</label><label class="dwsnap"><input type="checkbox" id="dwDragPin" ${S.dragPin ? 'checked' : ''}> 松手时在原地别住</label>` : ''}
      ${S.tool === 'fold' ? `<label class="dwsnap"><input type="checkbox" id="dwAutoTack" ${S.autoTack ? 'checked' : ''}> 翻好后自动和下面那层别住</label><label class="dwsnap"><input type="checkbox" id="dwFoldIn" ${S.foldIn ? 'checked' : ''}> 往里折（折到布下面，比如折边、贴边）</label>` : ''}
      ${S.tool === 'gather' ? `<label class="dwsnap">收拢到 <input type="range" id="dwGR" min="0.35" max="0.9" step="0.05" value="${S.gatherRatio}"> <span>${Math.round(S.gatherRatio * 100)}%</span></label>` : ''}
      ${S.tool === 'tape' ? `<p class="note">已点 ${S.tapeDraft.length} 个点 · 我的标记带 ${S.proj.tapes.length} 条</p><div class="dwrow"><button id="dwTapeDone" ${S.tapeDraft.length >= 2 ? '' : 'disabled'}>完成这条</button><button id="dwTapeClear" ${S.proj.tapes.length || S.tapeDraft.length ? '' : 'disabled'}>清除我的标记带</button></div>` : ''}
      <div class="dwrow"><button id="dwWrap" ${P.zone === 'body' ? '' : 'disabled'}>重新包到人台上</button><button id="dwUndo" ${S.history.length ? '' : 'disabled'}>撤销</button><button id="dwReset">重新披</button></div>
      <div class="dwopts"><label title="真实的立裁人台没有手臂；做袖子时会自动装上"><input type="checkbox" id="dwArms" ${S.armsOn ? 'checked' : ''} ${P.zone === 'arm' ? 'disabled' : ''}> 装上手臂</label><label><input type="checkbox" id="dwHeat" ${S.heat ? 'checked' : ''}> 松紧颜色</label><label><input type="checkbox" id="dwMirror" ${S.mirror ? 'checked' : ''} ${P.zone === 'body' && !P.single ? '' : 'disabled'}> 镜像预览</label>
        <label>试披 <select id="dwTry">${TRY_FABRICS.map(([id, zh]) => `<option value="${id}" ${S.tryFab === id ? 'selected' : ''}>${zh}</option>`).join('')}</select></label></div>
      ${S.heat ? '<p class="note"><span style="color:#c0392b">红</span> = 拉得太紧，<span style="color:#2f5d8a">蓝</span> = 余量太多（还要抚平、捏省）</p>' : ''}
      ${supHTML()}
      ${S.layers && S.layers.length ? `<p class="note">下层：${esc(S.layers.join('、'))}（新披的布会盖在外面）</p>` : ''}
      <p class="note">别针 ${S.pins.size}${[...S.pins.values()].filter(r => r.air).length ? `（悬空 ${[...S.pins.values()].filter(r => r.air).length}）` : ''} · 布别布 ${ps.tacks.length} · 翻折 ${ps.folds.length} · 省 ${ps.darts.length} · 褶 ${ps.pleats.length} · 抽褶 ${ps.gathers.length} · 剪口 ${ps.notches.length}</p>
      <div class="actions"><button id="dwTake" class="pri" ${ps.closed ? '' : 'disabled'}>✂ 剪下、取下展平</button></div>`;
    side.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => { S.tool = b.dataset.tool; S.pend = null; if (S.tool !== 'measure') { S.measure = []; fxGroup.clear(); } setHint(''); setStep(['chalk', 'notch'].includes(S.tool) ? 2 : 1); renderSide(); });
    const q = id => side.querySelector(id);
    if (q('#dwSnap')) q('#dwSnap').onchange = e => { S.snap = e.target.checked; };
    if (q('#dwClearChalk')) q('#dwClearChalk').onclick = () => { ps.chalk = []; ps.closed = false; S.trimmed = false; paintTex(); renderSide(); saveSoon(); };
    if (q('#dwPull')) q('#dwPull').onchange = e => { S.pull = e.target.checked; };
    if (q('#dwDragPin')) q('#dwDragPin').onchange = e => { S.dragPin = e.target.checked; };
    if (q('#dwAutoTack')) q('#dwAutoTack').onchange = e => { S.autoTack = e.target.checked; };
    if (q('#dwFoldIn')) q('#dwFoldIn').onchange = e => { S.foldIn = e.target.checked; };
    bindSup(side);
    if (q('#dwGR')) q('#dwGR').oninput = e => { S.gatherRatio = +e.target.value; e.target.nextElementSibling.textContent = Math.round(S.gatherRatio * 100) + '%'; };
    if (q('#dwTapeDone')) q('#dwTapeDone').onclick = () => { S.proj.tapes.push(S.tapeDraft); S.tapeDraft = []; drawUserTapes(); renderSide(); saveSoon(); };
    if (q('#dwTapeClear')) q('#dwTapeClear').onclick = () => { S.proj.tapes = []; S.tapeDraft = []; drawUserTapes(); renderSide(); saveSoon(); };
    q('#dwUndo').onclick = undo;
    q('#dwReset').onclick = () => { Object.assign(ps, { pos: null, pins: [], darts: [], pleats: [], gathers: [], tacks: [], folds: [], notches: [], chalk: [], closed: false, started: false }); loadPanel(P.id); };
    q('#dwList').onclick = () => { saveSoon(true); disposeMuslin(); S.panel = null; S.ps = null; S.screen = 'panels'; renderSide(); };
    q('#dwTake').onclick = takeOff;
    q('#dwWrap').onclick = () => { wrap(); saveSoon(); };
    q('#dwArms').onchange = e => { S.proj.armsOn = e.target.checked; useArms(e.target.checked); saveSoon(); };
    q('#dwHeat').onchange = e => { S.heat = e.target.checked; if (!S.heat) resetColors(); renderSide(); };
    q('#dwMirror').onchange = e => { S.mirror = e.target.checked; S.mirrorMesh.visible = S.mirror; };
    q('#dwTry').onchange = e => { S.tryFab = e.target.value; simParams(); paintTex(); };
    lessonTick();
  }
  /** 快速包到人台上：没别针的部分按人台的弧度绕过去 */
  function wrap(fresh) {
    const sim = S.G.sim, I = S.I, back = S.panel.side === 'back';
    for (let v = 0; v < I.nV; v++) {
      if (sim.w[v] === 0 && !fresh) continue;
      const x = I.xy[v * 2], y = I.xy[v * 2 + 1];
      const yc = Math.min(body.y1 - 0.5, Math.max(lm.yCrotch + 6, y)), s = body.torsoAt(yc);
      const rx = s.rx + 1.5, rz = (back ? s.rzB : s.rzF) + 1.5, R = (rx + rz) / 2;
      const th = x / R; const j = v * 3; sim.pos[j] = rx * Math.sin(th); sim.pos[j + 1] = y; sim.pos[j + 2] = Math.cos(th) * rz * (back ? -1 : 1);
    }
    sim.prev.set(sim.pos); holdPins(); sim.wake(); if (!fresh) sfx.paper();
  }
  function resetColors() { if (!S.mesh) return; const c = S.mesh.geometry.attributes.color; c.array.fill(1); c.needsUpdate = true; }
  function heatColors() {
    const sim = S.G.sim, n = S.I.nV, acc = new Float32Array(n), cnt = new Float32Array(n), { i: Ix, r: R } = sim.stretch, p = sim.pos;
    for (let k = 0, c = 0; k < Ix.length; k += 2, c++) { const a = Ix[k], b = Ix[k + 1]; const d = Math.hypot(p[b * 3] - p[a * 3], p[b * 3 + 1] - p[a * 3 + 1], p[b * 3 + 2] - p[a * 3 + 2]) / (R[c] || 1); acc[a] += d; acc[b] += d; cnt[a]++; cnt[b]++; }
    const col = S.mesh.geometry.attributes.color, A = col.array;
    for (let v = 0; v < n; v++) {
      const r = cnt[v] ? acc[v] / cnt[v] : 1;
      if (r > 1.008) { const t = Math.min(1, (r - 1.008) / 0.03); A[v * 3] = 1; A[v * 3 + 1] = 1 - 0.7 * t; A[v * 3 + 2] = 1 - 0.75 * t; }
      else if (r < 0.985) { const t = Math.min(1, (0.985 - r) / 0.08); A[v * 3] = 1 - 0.7 * t; A[v * 3 + 1] = 1 - 0.45 * t; A[v * 3 + 2] = 1; }
      else { A[v * 3] = A[v * 3 + 1] = A[v * 3 + 2] = 1; }
    }
    col.needsUpdate = true;
  }
  function flatSVG(F, file) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of F.pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const pad = 4, w = x1 - x0 + pad * 2, h = y1 - y0 + pad * 2;
    const T = p => `${(p.x - x0 + pad).toFixed(2)} ${(y1 - p.y + pad).toFixed(2)}`;
    const grid = []; for (let x = Math.ceil(x0 / 5) * 5; x < x1; x += 5) grid.push(`<line x1="${x - x0 + pad}" y1="0" x2="${x - x0 + pad}" y2="${h}"/>`); for (let y = Math.ceil(y0 / 5) * 5; y < y1; y += 5) grid.push(`<line x1="0" y1="${y1 - y + pad}" x2="${w}" y2="${y1 - y + pad}"/>`);
    const cx = (x0 + x1) / 2 - x0 + pad, L = h * 0.2, gx = F.bias ? L * 0.7071 : 0, gy = F.bias ? L * 0.7071 : L;
    return `<svg ${file ? `xmlns="http://www.w3.org/2000/svg" width="${w.toFixed(1)}cm" height="${h.toFixed(1)}cm" font-family="sans-serif"` : 'class="dwflat"'} viewBox="0 0 ${w.toFixed(1)} ${h.toFixed(1)}">${file ? `<rect width="100%" height="100%" fill="#fff"/>` : ''}<g stroke="rgba(38,50,74,.12)" stroke-width="0.15">${grid.join('')}</g>
      <path d="M${F.pts.map(T).join('L')}Z" fill="rgba(239,227,201,.85)" stroke="#26324a" stroke-width="0.4"/>
      ${F.fold ? `<line x1="${-x0 + pad}" y1="0" x2="${-x0 + pad}" y2="${h}" stroke="#b2322e" stroke-width="0.3" stroke-dasharray="1.5 0.6 0.3 0.6"/>` : ''}
      ${(F.darts || []).map(k => { const [a, p, b] = k.map(i => F.pts[i]); return a && p && b ? `<path d="M${T(a)}L${T(p)}L${T(b)}" fill="none" stroke="#2f5d8a" stroke-width="0.35"/>` : ''; }).join('')}
      ${(F.notches || []).map(i => { const p = F.pts[i]; if (!p) return ''; const X = p.x - x0 + pad, Y = y1 - p.y + pad; return `<path d="M${X - 0.8} ${Y - 0.9}L${X + 0.8} ${Y - 0.9}L${X} ${Y + 0.3}Z" fill="#b2322e"/>`; }).join('')}
      ${(F.gathers || []).map(([a, b]) => { const p = F.pts[a], q = F.pts[b]; if (!p || !q) return ''; return `<path d="M${T(p)}L${T(q)}" fill="none" stroke="#c98a3d" stroke-width="0.8" stroke-dasharray="0.6 0.5"/>`; }).join('')}
      ${((F.marks && F.marks.folds) || []).map(([a, b]) => { const A = { x: a[0], y: a[1] }, B = { x: b[0], y: b[1] }; return `<path d="M${T(A)}L${T(B)}" fill="none" stroke="#8a5a2b" stroke-width="0.35" stroke-dasharray="1.6 0.5 0.3 0.5"/><text x="${((a[0] + b[0]) / 2 - x0 + pad).toFixed(2)}" y="${(y1 - (a[1] + b[1]) / 2 + pad - 0.6).toFixed(2)}" font-size="1.8" fill="#8a5a2b" text-anchor="middle">折</text>`; }).join('')}
      ${((F.marks && F.marks.tacks) || []).map(t => { const A = { x: t.a[0], y: t.a[1] }, B = { x: t.b[0], y: t.b[1] }; return `<path d="M${T(A)}L${T(B)}" stroke="#2f5d8a" stroke-width="0.15" stroke-dasharray="0.4 0.4" fill="none"/>${[A, B].map(p => `<circle cx="${(p.x - x0 + pad).toFixed(2)}" cy="${(y1 - p.y + pad).toFixed(2)}" r="0.55" fill="none" stroke="#2f5d8a" stroke-width="0.25"/><text x="${(p.x - x0 + pad + 0.8).toFixed(2)}" y="${(y1 - p.y + pad - 0.6).toFixed(2)}" font-size="1.6" fill="#2f5d8a">${t.n}</text>`).join('')}`; }).join('')}
      <line x1="${cx - gx}" y1="${h / 2 + gy}" x2="${cx + gx}" y2="${h / 2 - gy}" stroke="#b2322e" stroke-width="0.3" marker-end="url(#dwArr)"/>
      <defs><marker id="dwArr" viewBox="0 0 6 6" refX="3" refY="3" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0L6 3L0 6z" fill="#b2322e"/></marker></defs></svg>`;
  }

  // ---------- 循环 ----------
  let raf = 0, alive = true, lastSave = 0, lastLesson = 0, lastWz = 0;
  const loop = () => {
    if (!alive) return;
    if (S.G) {
      const sim = S.G.sim, moving = sim.settled === false;
      // 拖布、扭转的时候布照样在模拟：整块布会跟着手走，不是只有捏住的那一小块被拉长
      if (drag || twist) { dragFrame(); sim.wake(); }
      if (moving || drag || twist) { sim.step(1 / 60); holdPins(); }
      if (S.tackAnim && S.tackAnim.length) { const r = sim.sew.r; let any = false; for (const t of S.tackAnim) if (t.r > 0.4 && r[t.idx] !== undefined) { t.r = Math.max(0.4, t.r - 0.5); r[t.idx] = t.r; any = true; } if (any) sim.wake(); }
      updateTacks();
      const pos = S.mesh.geometry.attributes.position; pos.array.set(sim.pos.subarray(0, S.I.nV * 3)); pos.needsUpdate = true; S.mesh.geometry.computeVertexNormals();
      if (S.heat) heatColors();
      const t = performance.now();
      if (moving && t - lastSave > 4000) { lastSave = t; saveSoon(); }
      if (t - lastLesson > 1000) { lastLesson = t; lessonTick(); }
      if (t - lastWz > 600) { lastWz = t; wizardTick(); }
    }
    controls.update(); renderer.render(scene, camera);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  async function close() {
    if (!alive) return;
    if (S.proj) { try { await saveSoon(true); } catch (e) { /* 忽略 */ } }
    alive = false; cancelAnimationFrame(raf); ro.disconnect(); disposeMuslin(); renderer.dispose(); root.remove(); document.removeEventListener('keydown', escKey, true); X.onDrapeClose && X.onDrapeClose();
  }
  root.querySelector('#dwClose').onclick = () => close();
  const escKey = e => { if (e.key === 'Escape' && document.getElementById('drapeWB') && document.getElementById('dlgGame').hidden) { e.stopImmediatePropagation(); close(); } };
  document.addEventListener('keydown', escKey, true);

  // ---------- 入口 ----------
  setForm(state.M, state.gender);
  if (opts.projectId) await openProject(opts.projectId);
  else if (opts.lesson) {
    const L = DRAPE_LESSONS.find(l => l.id === opts.lesson);
    await newProject(L.plan, { name: `立裁课 · ${L.zh}`, lesson: L.id, addons: L.addon ? [L.panel] : [] });
    loadPanel(L.panel); setHint(esc(L.intro)); lessonTick(true);
  } else { S.screen = 'projects'; renderSide(); }
  if (!opts.lesson && !LS('atelier.drapeIntro')) showIntro(0);   // 第一次打开：3 张图讲清楚立裁是什么

  // 测试与调试用
  root._dbg = { S, loadPanel, addPin, addFold, addGather, takeOff, keepPiece, save, wrap, newProject, openProject, redrapeFromDone, syncFromStudio, lessonMetrics, saveNow: () => saveSoon(true),
    pickUV: atUV, chalkUV: (u, v) => { const c = atUV(u, v); S.ps.chalk.push(c); paintTex(); renderSide(); }, close: () => { S.ps.closed = true; paintTex(); renderSide(); },
    smoothAll: () => { const sim = S.G.sim; for (let k = 0; k < 40; k++) for (let v = 0; v < sim.n; v += 7) smoothAt({ x: sim.pos[v * 3], y: sim.pos[v * 3 + 1], z: sim.pos[v * 3 + 2] }); },
    exit: close, setTool: t => { S.tool = t; renderSide(); }, helpPins, helpSmooth, helpDart, helpChalk, renderWizard, showDemo, showIntro, setMode: m => { S.mode = m; markMode(); renderSide(); }, wzMetrics, addTack, doFold, placePin, refreshSupports, buildLayers, sdfAll, gradAll, undo, posOf, uvOf, get fm() { return fm; }, get coll() { return S.coll; }, get body() { return body; }, get lm() { return lm; }, get M() { return M; }, camera, renderer };
  return root;
}
