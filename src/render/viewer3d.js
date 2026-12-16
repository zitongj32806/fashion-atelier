// 三维预览：人台、服装网格、配件、2D 平铺视图、360° 旋转
import * as THREE from 'three';
import { OrbitControls } from '../../vendor/OrbitControls.js';
import { RoomEnvironment } from '../../vendor/RoomEnvironment.js';
import { makeTrimObject, laceTexture, fringeTexture, edgeTexture, EDGE_TRIMS } from './trims.js';
import { buildFormMesh, formTapes } from '../body/formMesh.js';
import { maxPixelRatio, isPhone, isTouch } from '../ui/device.js';
import { fabricTextures } from './textures.js';

const TEX_TILE = 10; // 贴图一格 = 10 cm

/** 支撑物的样子：垫棉是米色软垫，裙撑是半透明的纱 + 钢圈 */
const SUP_PAD = new THREE.MeshStandardMaterial({ color: '#efe4cf', roughness: 0.95 });
const SUP_TULLE = new THREE.MeshStandardMaterial({ color: '#fbf6ee', roughness: 0.9, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });
const SUP_HOOP = new THREE.LineBasicMaterial({ color: '#a8916b' });
function supportMesh(it) {
  if (it.type === 'ell') { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), SUP_PAD); m.position.set(...it.c); m.scale.set(...it.r); m.userData.sup = true; return m; }
  const g0 = new THREE.Group(), NY = 28, NA = 56, pos = [], idx = [];
  for (let i = 0; i <= NY; i++) { const y = it.yTop - (it.yTop - it.yBot) * i / NY, r = it.at(y); for (let a = 0; a <= NA; a++) { const th = a / NA * Math.PI * 2, c = Math.cos(th); pos.push(r.ax * Math.sin(th), y, c * (c >= 0 ? r.azF : r.azB)); } }
  for (let i = 0; i < NY; i++) for (let a = 0; a < NA; a++) { const k = i * (NA + 1) + a; idx.push(k, k + NA + 1, k + 1, k + 1, k + NA + 1, k + NA + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const tm = new THREE.Mesh(g, SUP_TULLE); tm.userData.sup = true; g0.add(tm);
  for (let i = 4; i <= NY; i += 6) { const pts = []; for (let a = 0; a <= NA; a++) { const k = (i * (NA + 1) + a) * 3; pts.push(new THREE.Vector3(pos[k], pos[k + 1], pos[k + 2])); } const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), SUP_HOOP); ln.userData.sup = true; g0.add(ln); }
  return g0;
}

export class Viewer3D {
  constructor(el) {
    this.el = el;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setPixelRatio(Math.min(maxPixelRatio, window.devicePixelRatio || 1));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.92;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(r.domElement);
    this.scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.75;
    this.camera = new THREE.PerspectiveCamera(28, 1, 1, 5000);
    this.camera.position.set(90, 150, 330);
    this.controls = new OrbitControls(this.camera, r.domElement);
    this.controls.target.set(0, 100, 0);
    this.controls.enableDamping = true;
    this.controls.minDistance = 60; this.controls.maxDistance = 900;
    this.controls.autoRotateSpeed = 2.2;
    this.controls.update();
    this.initClothDrag();
    this.controls.addEventListener('start', () => { this.userCam = true; });

    // 灯光：暖色主光 + 粉紫轮廓光（暖暖式梦幻感）
    this.scene.add(new THREE.HemisphereLight('#fff6ea', '#b89484', 0.45));
    const key = this.key = new THREE.DirectionalLight('#fff1e0', 2.3); key.position.set(110, 260, 190); this.scene.add(key);
    key.castShadow = true;
    key.shadow.mapSize.set(isPhone ? 1024 : 2048, isPhone ? 1024 : 2048);
    Object.assign(key.shadow.camera, { left: -95, right: 95, top: 120, bottom: -120, near: 50, far: 700 });
    key.shadow.bias = -0.0004; key.shadow.normalBias = 0.6; key.shadow.radius = 4;
    key.target.position.set(0, 90, 0); this.scene.add(key.target);
    const rim = new THREE.DirectionalLight('#e8b5ff', 1.1); rim.position.set(-200, 160, -180); this.scene.add(rim);
    const fill = new THREE.DirectionalLight('#ffd6e2', 0.5); fill.position.set(-150, 60, 160); this.scene.add(fill);

    this.world = new THREE.Group(); this.scene.add(this.world);
    this.bodyGroup = new THREE.Group(); this.world.add(this.bodyGroup);
    this.garmentGroup = new THREE.Group(); this.world.add(this.garmentGroup);
    this.flatGroup = new THREE.Group(); this.flatGroup.visible = false; this.scene.add(this.flatGroup);
    this._stage();
    this._sparkles();
    this.flat = false;
    this.meshes = [];
    this.trimObjs = [];
    this.edgeObjs = [];
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(el);
    this.resize();
  }

  resize() {
    const w = this.el.clientWidth || 300, h = this.el.clientHeight || 300;
    // 窗口尺寸 / 屏幕方向变了，而用户没手动转过视角：重新取景，保证人台完整
    const a = w / h;
    if (!this.userCam && this._lastAspect && Math.abs(a / this._lastAspect - 1) > 0.08 && !this._framing) { this._lastAspect = a; this._framing = true; this.renderer.setSize(w, h, false); this.camera.aspect = a; this.camera.updateProjectionMatrix(); this.frame(); this._framing = false; return; }
    this._lastAspect = a;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  _stage() {
    // 胡桃木车削底座 + 黄铜包边 + 接触阴影
    const c = document.createElement('canvas'); c.width = 512; c.height = 64;
    const g = c.getContext('2d');
    for (let x = 0; x < 512; x++) { const v = 0.5 + 0.5 * Math.sin(x * 0.09 + Math.sin(x * 0.013) * 6) ; g.fillStyle = `rgb(${92 + v * 40},${58 + v * 26},${38 + v * 16})`; g.fillRect(x, 0, 1, 64); }
    const woodTex = new THREE.CanvasTexture(c); woodTex.colorSpace = THREE.SRGBColorSpace; woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;
    const wood = new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: woodTex, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.25 });
    const prof = [[0, -6], [44, -6], [46, -4.5], [46, -2.5], [44.5, -1.2], [42, -0.6], [0, -0.6]].map(([x, y]) => new THREE.Vector2(x, y));
    const base = new THREE.Mesh(new THREE.LatheGeometry(prof, 96), wood);
    base.receiveShadow = true; this.world.add(base);
    const brass = new THREE.MeshStandardMaterial({ color: '#c9a46a', roughness: 0.28, metalness: 0.9 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(46.1, 0.55, 12, 120), brass);
    ring.rotation.x = Math.PI / 2; ring.position.y = -3.5; this.world.add(ring);
    const top = new THREE.Mesh(new THREE.CircleGeometry(42, 96), new THREE.MeshStandardMaterial({ color: '#efe6da', roughness: 0.9, map: fabricTextures('linen', { color: '#e6d9c3', size: 256 }).map }));
    top.material.map = top.material.map.clone(); top.material.map.needsUpdate = true; top.material.map.repeat.set(10, 10);
    top.rotation.x = -Math.PI / 2; top.position.y = -0.55; top.receiveShadow = true; this.world.add(top);
  }

  _sparkles() {
    const n = 90, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 260; pos[i * 3 + 1] = Math.random() * 220; pos[i * 3 + 2] = (Math.random() - 0.5) * 200 - 40; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
    const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,220,240,0.6)'); gr.addColorStop(1, 'rgba(255,220,240,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    this.sparkle = new THREE.Points(geo, new THREE.PointsMaterial({ size: 3.2, map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffd9ec' }));
    this.scene.add(this.sparkle);
  }

  // ---------------- 人台 ----------------
  setBody(body) {
    this.body = body;
    this.bodyGroup.clear();
    // 一体无缝人台（亚麻包覆）
    const fm = buildFormMesh(body, 0.9);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(fm.positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(fm.normals, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(fm.uvs, 2));
    geo.setIndex(new THREE.BufferAttribute(fm.indices, 1));
    const lt = fabricTextures('linen', { color: '#e9dcc4', size: 512, normalStrength: 1.6, seed: 3 });
    const rep = t => { const c = t.clone(); c.needsUpdate = true; c.repeat.set(1, 1); return c; };
    const mat = this.bodyMat = new THREE.MeshPhysicalMaterial({
      color: '#dccbb0', normalMap: rep(lt.normalMap), normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.92, sheen: 0.45, sheenRoughness: 0.6, sheenColor: new THREE.Color('#fff1dc'),
    });
    const form = new THREE.Mesh(geo, mat);
    form.castShadow = true; form.receiveShadow = true;
    this.bodyGroup.add(form);
    // 黑色斜纹标记带
    const tapeMat = new THREE.MeshStandardMaterial({ color: '#2a2224', roughness: 0.75 });
    for (const t of formTapes(body, fm.sdf, fm.grad)) {
      const curve = new THREE.CatmullRomCurve3(t.pts.map(p => new THREE.Vector3(p[0], p[1], p[2])), t.closed, 'centripetal');
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, t.pts.length * 3, 0.13, 6, t.closed), tapeMat);
      tube.scale.set(1, 1, 1); tube.castShadow = false; tube.receiveShadow = true;
      this.bodyGroup.add(tube);
    }
    // 胡桃木颈盖（立裁人台的标志）
    const s = body.torsoAt(body.y1 - 0.2);
    const walnut = new THREE.MeshPhysicalMaterial({ color: '#5b3a28', roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.2 });
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(s.rx + 0.35, s.rx + 0.5, 1.6, 48), walnut);
    cap.scale.z = (s.rzF + s.rzB) / 2 / s.rx; cap.position.set(0, body.y1 + 0.5, (s.rzF - s.rzB) / 4);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(1.6, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#c9a46a', roughness: 0.25, metalness: 0.9 }));
    knob.position.set(0, body.y1 + 1.3, 0);
    cap.castShadow = true; this.bodyGroup.add(cap, knob);
    // 可选头部（连帽款需要）：抽象雕塑头 + 黄铜颈杆
    const hg = this.headGroup = new THREE.Group();
    const E = body.head;
    const head = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat);
    head.scale.set(E.rx, E.ry, E.rz); head.position.set(E.x, E.y, E.z); head.castShadow = true;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 6, 16), new THREE.MeshStandardMaterial({ color: '#c9a46a', roughness: 0.25, metalness: 0.9 }));
    rod.position.set(0, body.y1 + 3, 0);
    hg.add(head, rod); hg.visible = !!this.showHead; this.bodyGroup.add(hg);
    this.controls.target.set(0, body.H * 0.56, 0);
    this.controls.update();
  }

  setHeadVisible(on) { this.showHead = on; if (this.headGroup) this.headGroup.visible = on; }

  // ---------------- 服装 ----------------
  /**
   * @param G buildGarment 结果
   * @param matFor (instance) => THREE.Material
   */
  setGarment(G, matFor, trimColorFor) {
    this.G = G;
    for (const m of this.meshes) { m.geometry.dispose(); }
    this.garmentGroup.traverse(o => { if (o.userData.sup && o.geometry) o.geometry.dispose(); });
    this.garmentGroup.clear();
    this.meshes = [];
    for (const I of G.instances) {
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(I.nV * 3);
      pos.set(G.sim.pos.subarray(I.v0 * 3, (I.v0 + I.nV) * 3));
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const g = (I.piece.grain || 0) * Math.PI / 180, cg = Math.cos(g), sg = Math.sin(g);
      const uv = new Float32Array(I.nV * 2);
      for (let v = 0; v < I.nV; v++) {
        const x = I.mesh.xy[v * 2], y = I.mesh.xy[v * 2 + 1];
        uv[v * 2] = (x * cg + y * sg) / TEX_TILE; uv[v * 2 + 1] = (-x * sg + y * cg) / TEX_TILE;
      }
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setIndex(new THREE.BufferAttribute(I.mesh.tris, 1));
      geo.computeVertexNormals();
      const mat = matFor(I);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true; mesh.receiveShadow = false; // 薄布双面：不接收自阴影，避免暗斑
      const layer = (I.piece.layer || 0) + (I.piece.overInst === I.inst ? 1 : 0);
      if (layer) { mesh.renderOrder = layer; }
      mesh.userData.inst = I;
      this.garmentGroup.add(mesh);
      this.meshes.push(mesh);
    }
    // 点状配件
    this.trimObjs = G.anchors.map(A => {
      const o = makeTrimObject(A.trim, trimColorFor ? trimColorFor(A.trim) : undefined);
      o.userData.anchor = A; o.traverse(c => { if (c.isMesh) { c.castShadow = true; } }); this.garmentGroup.add(o); return o;
    });
    // 立裁里加的支撑物（垫棉、裙撑）也穿在人台上
    for (const it of G.supports || []) this.garmentGroup.add(supportMesh(it));
    this.buildRims();
    this.setEdgeTrims(this.edgeOpts || {});
    this.update();
    if (this.flat) this.buildFlat();
  }

  // ---------------- 面料厚度：沿衣片边界画一圈有厚度的“布边” ----------------
  buildRims() {
    for (const r of this.rims || []) { this.garmentGroup.remove(r); r.geometry.dispose(); }
    this.rims = [];
    if (!this.G) return;
    for (const m of this.meshes) {
      const I = m.userData.inst, T = I.mesh.tris, cnt = new Map();
      for (let t = 0; t < T.length; t += 3) for (const [a, b] of [[T[t], T[t + 1]], [T[t + 1], T[t + 2]], [T[t + 2], T[t]]]) { const k = a < b ? a * 65536 + b : b * 65536 + a; cnt.set(k, (cnt.get(k) || 0) + 1); }
      const E = []; cnt.forEach((c, k) => { if (c === 1) E.push(Math.floor(k / 65536), k % 65536); });
      const ne = E.length / 2;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ne * 4 * 3), 3));
      const suv = m.geometry.attributes.uv.array, uv = new Float32Array(ne * 4 * 2);
      const idx = new Uint32Array(ne * 6);
      for (let e = 0; e < ne; e++) {
        const a = E[e * 2], b = E[e * 2 + 1], o = e * 8;
        uv[o] = suv[a * 2]; uv[o + 1] = suv[a * 2 + 1]; uv[o + 2] = suv[b * 2]; uv[o + 3] = suv[b * 2 + 1];
        uv[o + 4] = suv[b * 2]; uv[o + 5] = suv[b * 2 + 1] + 0.02; uv[o + 6] = suv[a * 2]; uv[o + 7] = suv[a * 2 + 1] + 0.02;
        const v = e * 4; idx.set([v, v + 1, v + 2, v, v + 2, v + 3], e * 6);
      }
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      const rim = new THREE.Mesh(geo, m.material);
      rim.userData = { E, src: m, t: (this.thickFor ? this.thickFor(I) : 0.4) / 10 };
      rim.castShadow = false; rim.renderOrder = m.renderOrder;
      this.garmentGroup.add(rim); this.rims.push(rim);
    }
  }
  refreshThickness() { for (const r of this.rims || []) r.userData.t = (this.thickFor ? this.thickFor(r.userData.src.userData.inst) : 0.4) / 10; this.updateRims(); }
  updateRims() {
    for (const r of this.rims || []) {
      const { E, src, t } = r.userData;
      r.material = src.material;
      const P = src.geometry.attributes.position.array, N = src.geometry.attributes.normal.array, A = r.geometry.attributes.position.array;
      const h = Math.max(0.012, t / 2);
      for (let e = 0, ne = E.length / 2; e < ne; e++) {
        const a = E[e * 2] * 3, b = E[e * 2 + 1] * 3, o = e * 12;
        A[o] = P[a] + N[a] * h; A[o + 1] = P[a + 1] + N[a + 1] * h; A[o + 2] = P[a + 2] + N[a + 2] * h;
        A[o + 3] = P[b] + N[b] * h; A[o + 4] = P[b + 1] + N[b + 1] * h; A[o + 5] = P[b + 2] + N[b + 2] * h;
        A[o + 6] = P[b] - N[b] * h; A[o + 7] = P[b + 1] - N[b + 1] * h; A[o + 8] = P[b + 2] - N[b + 2] * h;
        A[o + 9] = P[a] - N[a] * h; A[o + 10] = P[a + 1] - N[a + 1] * h; A[o + 11] = P[a + 2] - N[a + 2] * h;
      }
      r.geometry.attributes.position.needsUpdate = true;
      r.geometry.computeVertexNormals(); r.geometry.computeBoundingSphere();
    }
  }

  setEdgeTrims(opts) {
    this.edgeOpts = opts;
    for (const o of this.edgeObjs) { this.garmentGroup.remove(o.obj); o.obj.geometry?.dispose(); }
    this.edgeObjs = [];
    if (!this.G) return;
    for (const def of EDGE_TRIMS) {
      if (!opts[def.id]) continue;
      for (const E of this.G.edges.filter(e => e.tag === def.tag)) {
        const color = opts[def.id + 'Color'] || def.color;
        const sub = def.kind === 'ruffle' ? 5 : def.sub || 1;
        const n = (E.verts.length - 1) * sub + 1;
        if (def.kind === 'beads') {
          const geo = def.bead === 'crystal' ? new THREE.OctahedronGeometry(def.r * 1.3, 0) : new THREE.SphereGeometry(def.r, 12, 10);
          const mat = def.bead === 'crystal'
            ? new THREE.MeshPhysicalMaterial({ color, roughness: 0.02, metalness: 0.15, iridescence: 1, clearcoat: 1, emissive: '#b7c9ff', emissiveIntensity: 0.1 })
            : new THREE.MeshPhysicalMaterial({ color, roughness: 0.15, clearcoat: 1, iridescence: 0.4 });
          const inst = new THREE.InstancedMesh(geo, mat, n);
          this.garmentGroup.add(inst);
          this.edgeObjs.push({ def, obj: inst, E, sub, n });
          continue;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3));
        const uv = new Float32Array(n * 2 * 2);
        const P = this.G.sim.pos; let acc = 0;
        const rep = def.tex === 'picot' ? 3 : def.tex === 'rib' || def.tex === 'grosgrain' ? 4 : 6;
        for (let k = 0; k < n; k++) {
          if (k) { const e = Math.min(E.verts.length - 1, Math.floor(k / sub)), e0 = Math.max(0, Math.floor((k - 1) / sub)); const a = E.verts[e0] * 3, b = E.verts[e] * 3; acc += Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]) / sub; }
          uv[k * 4] = acc / rep; uv[k * 4 + 1] = 1; uv[k * 4 + 2] = acc / rep; uv[k * 4 + 3] = 0;
        }
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        const idx = []; for (let k = 0; k < n - 1; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        geo.setIndex(idx);
        let mat;
        if (def.mat === 'sheen' || def.kind === 'ruffle') mat = new THREE.MeshPhysicalMaterial({ color, roughness: def.kind === 'ruffle' ? 0.55 : 0.3, sheen: 1, sheenRoughness: 0.35, side: THREE.DoubleSide });
        else if (def.tex === 'lace' || def.tex === 'fringe') mat = new THREE.MeshStandardMaterial({ color, map: def.tex === 'fringe' ? fringeTexture() : laceTexture(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.7 });
        else if (def.tex === 'picot') mat = new THREE.MeshStandardMaterial({ color, map: edgeTexture('picot'), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.7 });
        else mat = new THREE.MeshPhysicalMaterial({ color, map: edgeTexture(def.tex), roughness: def.tex === 'grosgrain' ? 0.45 : 0.9, sheen: def.tex === 'grosgrain' ? 0.6 : 0.2, side: THREE.DoubleSide });
        const mesh = new THREE.Mesh(geo, mat);
        this.garmentGroup.add(mesh);
        this.edgeObjs.push({ def, obj: mesh, E, sub, n });
      }
    }
    this.updateEdgeTrims();
  }

  update() {
    const G = this.G; if (!G) return;
    const P = G.sim.pos;
    for (const m of this.meshes) {
      const I = m.userData.inst;
      const a = m.geometry.attributes.position;
      a.array.set(P.subarray(I.v0 * 3, (I.v0 + I.nV) * 3));
      a.needsUpdate = true;
      m.geometry.computeVertexNormals();
      m.geometry.computeBoundingSphere();
    }
    this.updateRims();
    const v = new THREE.Vector3(), n = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    for (const o of this.trimObjs) {
      const A = o.userData.anchor;
      const pa = A.a * 3, pb = A.b * 3, pc = A.c * 3;
      v.set(P[pa] * A.u + P[pb] * A.v + P[pc] * A.w, P[pa + 1] * A.u + P[pb + 1] * A.v + P[pc + 1] * A.w, P[pa + 2] * A.u + P[pb + 2] * A.v + P[pc + 2] * A.w);
      e1.set(P[pb] - P[pa], P[pb + 1] - P[pa + 1], P[pb + 2] - P[pa + 2]);
      e2.set(P[pc] - P[pa], P[pc + 1] - P[pa + 1], P[pc + 2] - P[pa + 2]);
      n.crossVectors(e1, e2).normalize();
      // 朝外：与人体中心方向比较
      const out = new THREE.Vector3(v.x, 0, v.z);
      if (n.dot(out) < 0) n.negate();
      o.position.copy(v).addScaledVector(n, 0.35);
      o.lookAt(v.clone().addScaledVector(n, 10));
    }
    this.updateEdgeTrims();
  }

  updateEdgeTrims() {
    if (!this.G) return;
    const P = this.G.sim.pos;
    const m4 = new THREE.Matrix4();
    for (const o of this.edgeObjs) {
      const E = o.E, def = o.def, sub = o.sub, nv = E.verts.length;
      const dir = k => {
        const v = E.verts[k] * 3, I = E.inner[k];
        if (!I) return [0, -1, 0];
        const ix = P[I.a * 3] * I.u + P[I.b * 3] * I.v + P[I.c * 3] * I.w;
        const iy = P[I.a * 3 + 1] * I.u + P[I.b * 3 + 1] * I.v + P[I.c * 3 + 1] * I.w;
        const iz = P[I.a * 3 + 2] * I.u + P[I.b * 3 + 2] * I.v + P[I.c * 3 + 2] * I.w;
        const dx = P[v] - ix, dy = P[v + 1] - iy, dz = P[v + 2] - iz, L = Math.hypot(dx, dy, dz) || 1;
        return [dx / L, dy / L, dz / L];
      };
      const D = E.verts.map((_, k) => dir(k));
      // 细分采样：第 k 个样点 = 第 e 个边点与下一个之间按 t 插值
      const sample = k => {
        const e = Math.min(nv - 2, Math.floor(k / sub)), t = Math.min(1, k / sub - e);
        const a = E.verts[e] * 3, b = E.verts[e + 1] * 3, da = D[e], db = D[e + 1];
        return [P[a] + (P[b] - P[a]) * t, P[a + 1] + (P[b + 1] - P[a + 1]) * t, P[a + 2] + (P[b + 2] - P[a + 2]) * t, da[0] + (db[0] - da[0]) * t, da[1] + (db[1] - da[1]) * t, da[2] + (db[2] - da[2]) * t];
      };
      if (def.kind === 'beads') {
        const off = def.r + 0.15;
        for (let k = 0; k < o.n; k++) { const q = sample(k); m4.makeTranslation(q[0] - q[3] * off, q[1] - q[4] * off, q[2] - q[5] * off); o.obj.setMatrixAt(k, m4); }
        o.obj.instanceMatrix.needsUpdate = true;
        continue;
      }
      const arr = o.obj.geometry.attributes.position.array;
      const w = def.w, push = def.push ?? 0.15;
      for (let k = 0; k < o.n; k++) {
        const q = sample(k), nl = Math.hypot(q[0], q[2]) || 1, rx = q[0] / nl, rz = q[2] / nl;
        let ox = rx * push, oz = rz * push, wx = 0, wz = 0;
        if (def.kind === 'ruffle') { const ph = Math.sin(k / sub * Math.PI * 0.95); ox = rx * (0.3 + 0.25 * ph); oz = rz * (0.3 + 0.25 * ph); wx = rx * 2.2 * ph; wz = rz * 2.2 * ph; }
        arr[k * 6] = q[0] + ox; arr[k * 6 + 1] = q[1]; arr[k * 6 + 2] = q[2] + oz;
        arr[k * 6 + 3] = q[0] + q[3] * w + ox + wx; arr[k * 6 + 4] = q[1] + q[4] * w; arr[k * 6 + 5] = q[2] + q[5] * w + oz + wz;
      }
      o.obj.geometry.attributes.position.needsUpdate = true;
      o.obj.geometry.computeVertexNormals();
      o.obj.geometry.computeBoundingSphere();
    }
  }


  // ---------------- 2D 平铺视角 ----------------
  setFlat(on) {
    this.flat = on;
    this.world.visible = !on;
    this.flatGroup.visible = on;
    if (on) this.buildFlat();
    this.frame();
  }
  buildFlat() {
    this.flatGroup.clear();
    if (!this.G) return;
    const box = new THREE.Box3();
    for (const m of this.meshes) {
      const I = m.userData.inst;
      const geo = m.geometry.clone();
      const pos = geo.attributes.position.array;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let v = 0; v < I.nV; v++) { const x = I.mesh.xy[v * 2], y = I.mesh.xy[v * 2 + 1]; minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
      // 与 2D 排版一致；成对裁片的另一片（镜像）放在正下方
      const L = I.piece.layout || { x: 0, y: 0 };
      const mir = I.inst === 'mirror';
      const sx = mir ? minX + maxX : 0, sy = mir ? -(maxY - minY) - 6 : 0;
      for (let v = 0; v < I.nV; v++) { pos[v * 3] = I.xy[v * 2] + L.x + sx; pos[v * 3 + 1] = I.xy[v * 2 + 1] + L.y + sy; pos[v * 3 + 2] = 0; }
      geo.attributes.position.needsUpdate = true;
      geo.computeVertexNormals(); geo.computeBoundingBox();
      const fm = new THREE.Mesh(geo, m.material);
      this.flatGroup.add(fm);
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 1), new THREE.LineBasicMaterial({ color: '#7a4b5c', transparent: true, opacity: 0.12 }));
      this.flatGroup.add(edge);
      box.union(geo.boundingBox);
    }
    const c = box.getCenter(new THREE.Vector3());
    this.flatGroup.position.set(-c.x, 0, 0);
    this.flatBox = box;
  }

  frame() {
    if (this.flat && this.flatBox) {
      const h = this.flatBox.max.y - this.flatBox.min.y, w = this.flatBox.max.x - this.flatBox.min.x;
      const cy = (this.flatBox.max.y + this.flatBox.min.y) / 2;
      const d = Math.max(h, w / this.camera.aspect) / (2 * Math.tan(this.camera.fov * Math.PI / 360)) * 1.15;
      this.controls.target.set(0, cy, 0);
      this.camera.position.set(0, cy, d);
    } else {
      const H = this.body ? this.body.H : 165;
      this._framing = true; this.resize(); this._framing = false;
      this.controls.target.set(0, H * 0.5, 0);
      const t = Math.tan(this.camera.fov * Math.PI / 360);
      const d = Math.max(H * 0.6 / t, H * 0.45 / (t * Math.max(0.3, this.camera.aspect))) * 1.12;
      this.camera.position.set(0, H * 0.58, d);
    }
    this.controls.update();
    this.userCam = false;
  }

  // ---------------- 拖动布料 ----------------
  // 开启「拖动布料」或按住 Shift：在衣服上按下左键并拖动 = 抓住那一小块布料移动（像在人台上提一下衣服）；
  // 在空白处拖动仍然是旋转视角。
  initClothDrag() {
    const el = this.renderer.domElement, ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hitP = new THREE.Vector3();
    // 默认：在衣服上左键拖动 = 拖布料；空白处左键 / 任意位置右键 = 旋转；Ctrl + 左键 = 平移
    this.dragMode = true; this.drag = null;
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    el.addEventListener('contextmenu', e => e.preventDefault());
    const pick = e => {
      const r = el.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, this.camera);
      return ray.intersectObjects(this.meshes, false)[0];
    };
    // 触屏：单指 = 旋转；在衣服上长按 0.35 秒 = 抓起布料（之后拖动就是拉布料）
    let press = null;
    const cancelPress = () => { if (press) { clearTimeout(press.t); press = null; } };
    el.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') {
        cancelPress();
        if (!this.G || this.runwayOn || !this.dragMode || e.isPrimary === false) return;
        const hit = pick(e); if (!hit) return;
        const x0 = e.clientX, y0 = e.clientY, id = e.pointerId;
        press = { x0, y0, t: setTimeout(() => { press = null; if (navigator.vibrate) navigator.vibrate(12); grab(hit, id); }, 350) };
        return;
      }
      if (e.button !== 0 || e.ctrlKey || e.metaKey || !this.G || this.runwayOn || !(this.dragMode || e.shiftKey)) return;
      const hit = pick(e); if (!hit) return;
      e.stopImmediatePropagation(); e.preventDefault();
      grab(hit, e.pointerId);
    }, { capture: true });
    el.addEventListener('pointermove', e => { if (press && Math.hypot(e.clientX - press.x0, e.clientY - press.y0) > 9) cancelPress(); }, { capture: true });
    el.addEventListener('pointerup', cancelPress, { capture: true });
    el.addEventListener('pointercancel', cancelPress, { capture: true });
    const grab = (hit, pointerId) => {
      const sim = this.G.sim, P = sim.pos, R = 3.2, R2 = R * R, c = hit.point;
      const grabbed = [];
      for (let v = 0; v < sim.n; v++) {
        const dx = P[v * 3] - c.x, dy = P[v * 3 + 1] - c.y, dz = P[v * 3 + 2] - c.z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < R2) grabbed.push({ v, ox: dx, oy: dy, oz: dz, w: sim.w[v] });
      }
      if (!grabbed.length) return;
      for (const g of grabbed) sim.w[g.v] = 0;
      const n = new THREE.Vector3(); this.camera.getWorldDirection(n);
      this.drag = { grabbed, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, c), id: pointerId };
      sim.settled = false; sim.calmFrames = 0; sim.sewDone = true;
      try { el.setPointerCapture(pointerId); } catch (_) {}
      el.style.cursor = 'grabbing';
      this.controls.enabled = false;
      this.onDragStart && this.onDragStart();
    };
    let lastHover = 0;
    el.addEventListener('pointermove', e => {
      if (this.drag) {
        const r = el.getBoundingClientRect();
        ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ndc, this.camera);
        if (!ray.ray.intersectPlane(this.drag.plane, hitP)) return;
        const sim = this.G.sim, P = sim.pos, Q = sim.prev;
        for (const g of this.drag.grabbed) { const j = g.v * 3; P[j] = Q[j] = hitP.x + g.ox; P[j + 1] = Q[j + 1] = hitP.y + g.oy; P[j + 2] = Q[j + 2] = hitP.z + g.oz; }
        sim.settled = false; sim.calmFrames = 0; sim.afterSew = 0; sim.time = Math.min(sim.time, 1);
        return;
      }
      if (!(this.dragMode || e.shiftKey) || !this.G || e.buttons) { if (el.style.cursor === 'grab') el.style.cursor = ''; return; }
      const t = performance.now(); if (t - lastHover < 70) return; lastHover = t;
      el.style.cursor = pick(e) ? 'grab' : '';
    });
    const end = e => {
      if (!this.drag) return;
      const sim = this.G.sim;
      for (const g of this.drag.grabbed) sim.w[g.v] = g.w;
      sim.settled = false; sim.calmFrames = 0; sim.afterSew = 0;
      this.drag = null; el.style.cursor = ''; this.controls.enabled = true;
      try { el.releasePointerCapture(e.pointerId); } catch (_) {}
      this.onDragEnd && this.onDragEnd();
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }
  setDragMode(on) { this.dragMode = on; }

  /** 版型检查：在 3D 上用红点标出问题位置（8 秒后消失） */
  highlight(verts) {
    if (this.hl) { this.hl.parent && this.hl.parent.remove(this.hl); this.hl.geometry.dispose(); this.hl = null; }
    if (!verts || !verts.length || !this.G) return;
    const P = this.G.sim.pos, arr = new Float32Array(verts.length * 3);
    verts.forEach((v, i) => { arr[i * 3] = P[v * 3]; arr[i * 3 + 1] = P[v * 3 + 1]; arr[i * 3 + 2] = P[v * 3 + 2]; });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    this.hl = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ff2d55', size: 6, sizeAttenuation: false, depthTest: false, transparent: true }));
    this.hl.renderOrder = 999; this.garmentGroup.add(this.hl); this._hlT = performance.now();
  }
  setAutoRotate(on) { this.controls.autoRotate = on; }
  /** 走秀模式：暗场 + 顶光追光 + 自动旋转 */
  setRunway(on) {
    this.runwayOn = on;
    if (!this.spot) {
      this.spot = new THREE.SpotLight('#fff4e6', 0, 0, 0.36, 0.6, 2);
      this.spot.position.set(0, 330, 120); this.spot.target.position.set(0, 90, 0);
      this.spot.castShadow = true; this.spot.shadow.mapSize.set(1024, 1024);
      this.scene.add(this.spot, this.spot.target);
      this._lights = this.scene.children.filter(c => c.isLight && c !== this.spot).map(l => [l, l.intensity]);
    }
    this.spot.intensity = on ? 1.3e5 : 0;
    for (const [l, i] of this._lights) l.intensity = on ? i * 0.28 : i;
    this.scene.environmentIntensity = on ? 0.35 : 0.75;
    this.controls.autoRotate = on; this.controls.autoRotateSpeed = on ? 1.6 : 2.2;
    if (this.sparkle) this.sparkle.material.size = on ? 5 : 3.2;
    this.el.parentElement.classList.toggle('show', on);
  }
  setView(angleDeg) {
    const t = this.controls.target, off = this.camera.position.clone().sub(t);
    const r = Math.hypot(off.x, off.z), a = angleDeg * Math.PI / 180;
    this.camera.position.set(t.x + r * Math.sin(a), this.camera.position.y, t.z + r * Math.cos(a));
    this.controls.update();
  }

  render(dt = 1 / 60) {
    this.controls.update();
    if (this.hl) { const age = (performance.now() - this._hlT) / 1000; this.hl.material.opacity = age > 8 ? 0 : 0.6 + 0.4 * Math.sin(age * 6); if (age > 8) this.highlight(null); }
    if (this.sparkle) { this.sparkle.rotation.y += dt * 0.03; this.sparkle.material.opacity = 0.7 + Math.sin(performance.now() / 900) * 0.25; }
    this.renderer.render(this.scene, this.camera);
  }

  // ---------------- 摄影棚 ----------------
  _photoBackdrop(bgCanvas, floorColor) {
    if (!this.photoGroup) {
      // 无缝背景纸：地面 → 圆弧 → 背墙
      const R = 70, segs = 24, prof = [[0, 260], [0, -40]];
      for (let i = 1; i <= segs; i++) { const a = i / segs * Math.PI / 2; prof.push([R - Math.cos(a) * R, -40 - Math.sin(a) * R]); }
      prof.push([420, -40 - R]);
      // 路径长度参数化 → v
      const P = prof.map(([y, z]) => ({ y, z })); let L = 0; const acc = [0];
      for (let i = 1; i < P.length; i++) { L += Math.hypot(P[i].y - P[i - 1].y, P[i].z - P[i - 1].z); acc.push(L); }
      const W = 900, nx = 12, pos = [], uv = [], idx = [];
      for (let i = 0; i < P.length; i++) for (let j = 0; j <= nx; j++) { const x = -W / 2 + j * W / nx; pos.push(x, P[i].y - 6.1, P[i].z); uv.push(0.5 + x / 210, acc[i] / L); }
      for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < nx; j++) { const a = i * (nx + 1) + j, b = a + nx + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      this.photoMat = new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide });
      const m = new THREE.Mesh(geo, this.photoMat); m.receiveShadow = true;
      this.photoGroup = new THREE.Group(); this.photoGroup.add(m); this.photoGroup.visible = false; this.scene.add(this.photoGroup);
      this.photoUVL = L;
    }
    if (this.photoMat.map) this.photoMat.map.dispose();
    const t = new THREE.CanvasTexture(bgCanvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    this.photoMat.map = t; this.photoMat.color.set('#ffffff'); this.photoMat.needsUpdate = true;
  }
  /** 渲染一张作品照 → canvas。opts: { w, h, shot, angle, light, bg(canvas) } */
  photo(o) {
    const r = this.renderer, cam = this.camera;
    const saved = { pos: cam.position.clone(), tgt: this.controls.target.clone(), fov: cam.fov, flat: this.flat, exp: r.toneMappingExposure, env: this.scene.environmentIntensity, auto: this.controls.autoRotate, world: this.world.rotation.y };
    const lights = this.scene.children.filter(c => c.isLight); const lsaved = lights.map(l => [l, l.intensity, l.color.clone(), l.position.clone()]);
    if (this.flat) this.setFlat(false);
    this._photoBackdrop(o.bg);
    this.photoGroup.visible = true; this.sparkle.visible = o.light === 'dream' || o.light === 'spot';
    // 灯光预设
    const key = this.key, hemi = lights.find(l => l.isHemisphereLight), rim = lights.find(l => l.isDirectionalLight && l !== key && l.position.x < -100), fill = lights.find(l => l.isDirectionalLight && l !== key && l !== rim);
    if (!this.spot) this.setRunway(false);
    const L = o.light;
    const set = (l, i, c, p) => { if (!l) return; l.intensity = i; if (c) l.color.set(c); if (p) l.position.set(...p); };
    this.spot.intensity = 0;
    if (L === 'soft') { set(key, 2.4, '#fff4e8', [110, 260, 220]); set(hemi, 0.8); set(rim, 0.9, '#f6d9ff'); set(fill, 0.9, '#ffe8ef'); r.toneMappingExposure = 0.95; this.scene.environmentIntensity = 0.9; }
    if (L === 'golden') { set(key, 2.8, '#ffb06a', [240, 90, 120]); set(hemi, 0.45, '#ffd9b0'); set(rim, 1.6, '#ff8a6a'); set(fill, 0.35, '#ffd0a0'); r.toneMappingExposure = 0.95; this.scene.environmentIntensity = 0.6; }
    if (L === 'spot') { set(key, 0.5); set(hemi, 0.12); set(rim, 0.6); set(fill, 0.1); this.spot.intensity = 1.5e5; r.toneMappingExposure = 0.95; this.scene.environmentIntensity = 0.25; }
    if (L === 'neon') { set(key, 0.6, '#ffffff'); set(hemi, 0.2, '#b9a8ff'); set(rim, 3.2, '#ff4fa3', [-220, 140, -60]); set(fill, 2.4, '#4fc3ff', [220, 90, 120]); r.toneMappingExposure = 1.0; this.scene.environmentIntensity = 0.3; }
    if (L === 'moon') { set(key, 1.4, '#9fb8ff', [-120, 260, 160]); set(hemi, 0.3, '#7d8fd0'); set(rim, 1.4, '#c9d6ff'); set(fill, 0.25, '#9fb8ff'); r.toneMappingExposure = 0.95; this.scene.environmentIntensity = 0.35; }
    if (L === 'dream') { set(key, 2.0, '#fff0f6', [80, 240, 220]); set(hemi, 0.7, '#ffe3f0'); set(rim, 2.2, '#d9b5ff'); set(fill, 1.1, '#ffd6e2'); r.toneMappingExposure = 1.0; this.scene.environmentIntensity = 0.85; }
    // 机位
    const H = this.body ? this.body.H : 165;
    const shots = { full: [0.5, 1.0, 0.52, 25], three: [0.5, 1.0, 0.54, 25], back: [0.5, 1.0, 0.52, 25], low: [0.52, 1.02, 0.18, 30], upper: [0.74, 0.46, 0.76, 24], detail: [0.36, 0.5, 0.42, 24] }[o.shot] || [0.5, 1, 0.52, 25];
    const baseAng = { three: 35, back: 180, low: 18, detail: 25 }[o.shot] || 0;
    const ang = (baseAng + (o.angle || 0)) * Math.PI / 180;
    this.photoGroup.rotation.y = ang;
    cam.fov = shots[3];
    const aspect = o.w / o.h, t = Math.tan(cam.fov * Math.PI / 360);
    const span = H * shots[1];
    const d = Math.max(span * 0.56 / t, span * 0.4 / (t * aspect)) * 1.08;
    const ty = H * shots[0];
    this.controls.target.set(0, ty, 0);
    cam.position.set(Math.sin(ang) * d, H * shots[2] + (o.shot === 'low' ? 0 : (ty - H * shots[2]) * 0.4), Math.cos(ang) * d);
    r.setPixelRatio(1); r.setSize(o.w, o.h, false);
    cam.aspect = aspect; cam.updateProjectionMatrix(); cam.lookAt(this.controls.target);
    r.render(this.scene, cam);
    const out = document.createElement('canvas'); out.width = o.w; out.height = o.h;
    out.getContext('2d').drawImage(r.domElement, 0, 0, o.w, o.h);
    // 还原
    this.photoGroup.visible = false; this.sparkle.visible = true; this.spot.intensity = 0;
    for (const [l, i, c, p] of lsaved) { l.intensity = i; l.color.copy(c); l.position.copy(p); }
    r.toneMappingExposure = saved.exp; this.scene.environmentIntensity = saved.env;
    cam.fov = saved.fov; cam.position.copy(saved.pos); this.controls.target.copy(saved.tgt);
    r.setPixelRatio(Math.min(maxPixelRatio, window.devicePixelRatio || 1));
    this.resize(); if (saved.flat) this.setFlat(true);
    this.controls.update();
    return out;
  }

  snapshot(w = 360) {
    this.render();
    const src = this.renderer.domElement;
    const c = document.createElement('canvas');
    const h = Math.round(w * src.height / src.width);
    c.width = w; c.height = h;
    const g = c.getContext('2d'), bg = g.createRadialGradient(w / 2, h * 0.1, 0, w / 2, h * 0.4, h * 0.9);
    const dark = this.el.parentElement.classList.contains('show');
    bg.addColorStop(0, dark ? '#4a2e52' : '#fff8f1'); bg.addColorStop(0.55, dark ? '#1a1220' : '#f5e3ea'); bg.addColorStop(1, dark ? '#0d0910' : '#e9d9f1');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.drawImage(src, 0, 0, w, h);
    return c.toDataURL('image/jpeg', 0.85);
  }
}

