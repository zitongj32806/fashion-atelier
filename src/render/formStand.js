// Wolf 立裁人台的金属件与支架：金属颈盖（带旋钮）、臂板、底板 / 脚踝板，
// 铸铁三脚底座 + 升降管 + 调高旋钮 + 镀铬立杆。工作室和立裁台共用。
import { tapeRibbon } from '../body/formMesh.js';

/**
 * @param THREE three.js
 * @param body createBody() 结果
 * @param fm buildFormMesh() 结果（含 plates / opts）
 * @param tapes formTapes() 结果（可选：做成扁平斜纹带）
 */
export function formHardware(THREE, body, fm, tapes = null) {
  const g = new THREE.Group();
  const nickel = new THREE.MeshPhysicalMaterial({ color: '#e2e5e8', metalness: 0.85, roughness: 0.24, clearcoat: 0.5, clearcoatRoughness: 0.2, envMapIntensity: 1.4 });
  // 拉丝金属盘（颈盖 / 臂板 / 底板）：同心拉丝纹 + 中心亮、边缘暗，看起来才像金属而不是灰色塑料
  const plateMat = nickel.clone(); plateMat.map = brushedTexture(THREE); plateMat.color.set('#ffffff'); plateMat.roughness = 0.32;
  const chrome = new THREE.MeshPhysicalMaterial({ color: '#e4e7ea', metalness: 1, roughness: 0.14, clearcoat: 0.6 });
  const iron = new THREE.MeshPhysicalMaterial({ color: '#232224', metalness: 0.55, roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.5 });
  const rubber = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.8 });

  // ---- 标记带：贴着人台的扁平黑色斜纹带 ----
  if (tapes) {
    const tapeMat = new THREE.MeshStandardMaterial({ color: '#b98a8e', roughness: 0.7, side: THREE.DoubleSide });   // 带子离人台 0.06 cm，不用强制前置——贴身的衣服能把它盖住
    for (const t of tapes) {
      const r = tapeRibbon(t, 0.62), geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(r.positions, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(r.normals, 3)); geo.setIndex(new THREE.BufferAttribute(r.indices, 1));
      const m = new THREE.Mesh(geo, tapeMat); m.receiveShadow = true; m.userData.tape = true; g.add(m);
    }
  }

  // ---- 金属板：椭圆盘，按法线摆放 ----
  const disc = (p, thick, mat) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, thick, 56), [nickel, mat === nickel ? plateMat : mat, mat === nickel ? plateMat : mat]);
    const n = new THREE.Vector3(...p.n);
    if (Math.abs(n.y) > 0.5) m.scale.set(p.rx, 1, p.rz);
    else { m.scale.set(p.ry ?? p.rx, 1, p.rz); m.rotation.z = -Math.sign(n.x) * Math.PI / 2; }   // 圆柱轴转到 x 方向
    m.position.set(p.c[0] + n.x * thick / 2, p.c[1] + n.y * thick / 2, p.c[2] + n.z * thick / 2);
    m.castShadow = true; m.receiveShadow = true; return m;
  };
  for (const p of fm.plates || []) {
    if (p.kind === 'neck') {
      const cap = disc({ ...p, rx: p.rx + 0.25, rz: p.rz + 0.25 }, 0.9, nickel); g.add(cap);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 10, 64), nickel);
      rim.rotation.x = Math.PI / 2; rim.scale.set(p.rx + 0.25, p.rz + 0.25, 1); rim.position.set(p.c[0], p.c[1] + 0.9, p.c[2]); g.add(rim);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(1.25, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), chrome);
      knob.position.set(p.c[0], p.c[1] + 0.9, p.c[2]); knob.castShadow = true;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 0.8, 16), chrome); stem.position.set(p.c[0], p.c[1] + 1.1, p.c[2]);
      g.add(stem, knob);
    } else if (p.kind === 'arm') {
      g.add(disc({ ...p, ry: p.ry + 0.2, rz: p.rz + 0.2 }, 0.45, nickel));
      const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 10, 64), chrome);   // 臂板外圈
      rim.rotation.y = Math.PI / 2; rim.scale.set(p.rz + 0.2, p.ry + 0.2, 1); rim.position.set(p.c[0] + p.n[0] * 0.45, p.c[1], p.c[2]); g.add(rim);
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.25, 16), chrome);
      screw.rotation.z = Math.PI / 2; screw.position.set(p.c[0] + p.n[0] * 0.55, p.c[1], p.c[2]); g.add(screw);
    } else g.add(disc({ ...p, rx: p.rx - 0.3, rz: p.rz - 0.3 }, 0.6, nickel));   // 底板 / 脚踝板
  }

  // ---- 支架 ----
  const lm = body.lm, legs = fm.opts && fm.opts.legs;
  const yTop = legs ? lm.yCrotch + 0.5 : (fm.plates.find(p => p.kind === 'bottom')?.c[1] ?? lm.yCrotch - 2);
  const R = 27;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.2, 3.2, 40), iron); hub.position.y = 4.4; g.add(hub);
  const hubTop = new THREE.Mesh(new THREE.SphereGeometry(4.2, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), iron); hubTop.scale.y = 0.35; hubTop.position.y = 6; g.add(hubTop);
  for (const a of [Math.PI, Math.PI / 3, -Math.PI / 3]) {
    const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
    const at = (r, y) => new THREE.Vector3(dir.x * r, y, dir.z * r);
    const curve = new THREE.CatmullRomCurve3([at(3, 4.6), at(10, 4.3), at(19, 3.1), at(R, 2.5)]);
    const leg = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 1.05, 12, false), iron); leg.scale.y = 0.95; leg.castShadow = true; g.add(leg);
    const end = new THREE.Mesh(new THREE.SphereGeometry(1.25, 18, 12), iron); end.position.copy(at(R, 2.5)); g.add(end);
    const yoke = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.4, 12), chrome); yoke.position.copy(at(R - 0.4, 1.6)); g.add(yoke);
    const wheel = new THREE.Mesh(new THREE.SphereGeometry(1.0, 18, 12), rubber); wheel.position.copy(at(R - 0.4, 1.0)); g.add(wheel);
  }
  const yCollar = Math.min(yTop - 12, Math.max(30, yTop * 0.48));
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.9, yCollar - 5.5, 28), iron); tube.position.y = 5.5 + (yCollar - 5.5) / 2; g.add(tube);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 3.2, 32), chrome); collar.position.y = yCollar; g.add(collar);
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 4.2, 12), chrome); knob.rotation.z = Math.PI / 2; knob.position.set(4.1, yCollar, 0); g.add(knob);
  const knobEnd = new THREE.Mesh(new THREE.SphereGeometry(0.95, 18, 12), iron); knobEnd.position.set(6.2, yCollar, 0); g.add(knobEnd);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, yTop - yCollar, 24), chrome); rod.position.y = yCollar + (yTop - yCollar) / 2; rod.castShadow = true; g.add(rod);
  const flange = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 1.6, 1.2, 28), nickel); flange.position.y = yTop - 0.6; g.add(flange);
  g.traverse(o => { if (o.isMesh && !o.userData.tape) o.castShadow = true; });
  return g;
}

let _brushed = null;
function brushedTexture(THREE) {
  if (_brushed) return _brushed;
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  const gr = g.createRadialGradient(N * 0.42, N * 0.38, 4, N / 2, N / 2, N / 2);
  gr.addColorStop(0, '#f4f6f8'); gr.addColorStop(0.55, '#c9ced3'); gr.addColorStop(0.92, '#9aa1a8'); gr.addColorStop(1, '#7d848b');
  g.fillStyle = gr; g.fillRect(0, 0, N, N);
  for (let r = 3; r < N / 2; r += 1.3) { g.strokeStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '60,66,72'},${0.04 + Math.random() * 0.06})`; g.lineWidth = 0.8; g.beginPath(); g.arc(N / 2, N / 2, r, 0, Math.PI * 2); g.stroke(); }
  _brushed = new THREE.CanvasTexture(c); _brushed.colorSpace = THREE.SRGBColorSpace; return _brushed;
}

/** 人台包布材质：奶白带一点浅粉的亚麻（清新） */
export function linenMaterial(THREE, tex) {
  return new THREE.MeshPhysicalMaterial({
    color: '#f5e7e3', normalMap: tex ? tex.normalMap : null, normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.9, sheen: 0.5, sheenRoughness: 0.55, sheenColor: new THREE.Color('#fff3f1'), side: THREE.DoubleSide,
  });
}
