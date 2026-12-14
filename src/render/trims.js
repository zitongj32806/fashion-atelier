// 装饰配件：点状配件（纽扣、蝴蝶结、贴袋…）与沿边配件（蕾丝、珍珠链、腰带）
import * as THREE from 'three';

export const TRIMS = [
  // 纽扣 · 扣件
  { id: 'button', group: 'button', zh: '纽扣', color: '#3b2b26', size: 1.8 },
  { id: 'horn', group: 'button', zh: '牛角扣', color: '#4a3526', size: 6 },
  { id: 'snap', group: 'button', zh: '四合扣', color: '#b9bcc2', size: 1.4 },
  { id: 'jeanBtn', group: 'button', zh: '金属工字扣', color: '#b58a4c', size: 1.8 },
  { id: 'eyelet', group: 'button', zh: '抽绳气眼', color: '#c0c3c8', size: 12 },
  { id: 'buckle', group: 'button', zh: '腰带扣', color: '#d8b56d', size: 6 },
  // 中式
  { id: 'frog', group: 'cn', zh: '盘扣', color: '#8e2a3a', size: 6 },
  { id: 'knot', group: 'cn', zh: '一字扣', color: '#2f2a33', size: 5 },
  { id: 'covered', group: 'cn', zh: '包扣', color: null, size: 1.8 },
  { id: 'cnPatch', group: 'cn', zh: '中式绣片', color: '#b3263e', size: 8 },
  // 拉链
  { id: 'zipper', group: 'zip', zh: '金属拉链', color: '#c9a46a', size: 20 },
  { id: 'invisZip', group: 'zip', zh: '隐形拉链', color: null, size: 20 },
  { id: 'nylonZip', group: 'zip', zh: '尼龙拉链', color: '#2b2526', size: 20 },
  { id: 'resinZip', group: 'zip', zh: '树脂拉链', color: '#e7a9bf', size: 20 },
  { id: 'twoWayZip', group: 'zip', zh: '双头拉链', color: '#c0c3c8', size: 20 },
  { id: 'decoZip', group: 'zip', zh: '装饰大拉链', color: '#d8b56d', size: 20 },
  // 华丽装饰
  { id: 'pearl', group: 'deco', zh: '珍珠', color: '#fbf6ee', size: 1.0 },
  { id: 'crystal', group: 'deco', zh: '水钻', color: '#e9f2ff', size: 1.1 },
  { id: 'bow', group: 'deco', zh: '蝴蝶结', color: '#d26f8b', size: 9 },
  { id: 'flower', group: 'deco', zh: '立体花', color: '#f4b8c6', size: 5 },
  { id: 'rose', group: 'deco', zh: '缎面玫瑰', color: '#b8284a', size: 5 },
  { id: 'feather', group: 'deco', zh: '羽毛', color: '#f6f0e8', size: 9 },
  { id: 'beadPatch', group: 'deco', zh: '钉珠绣片', color: '#d9c08a', size: 6 },
  { id: 'crystalChain', group: 'deco', zh: '水晶链', color: '#eef4ff', size: 12 },
  { id: 'embroidery', group: 'deco', zh: '刺绣贴花', color: '#c84f6c', size: 7 },
  { id: 'stud', group: 'deco', zh: '铆钉', color: '#c0c3c8', size: 1.2 },
  { id: 'brooch', group: 'deco', zh: '珠宝胸针', color: '#8fb6e8', size: 4 },
  { id: 'tassel', group: 'deco', zh: '流苏坠', color: '#c9a46a', size: 7 },
  // 口袋
  { id: 'pocket', group: 'pocket', zh: '贴袋', color: null, size: 13 },
  { id: 'kangaroo', group: 'pocket', zh: '袋鼠兜', color: null, size: 34 },
];
export const TRIM_GROUPS = [['button', '纽扣 · 扣件'], ['cn', '中式'], ['zip', '拉链'], ['deco', '华丽装饰'], ['pocket', '口袋']];
// 沿边装饰：kind = strip（贴边带）/ beads（一串珠子）/ ruffle（荷叶边）；w 为向外（正）或向内（负）的宽度
export const EDGE_TRIMS = [
  { id: 'lace', zh: '下摆蕾丝', tag: 'hem', color: '#fbf7f0', kind: 'strip', w: 2.6, tex: 'lace' },
  { id: 'cuffLace', zh: '袖口蕾丝', tag: 'cuff', color: '#fbf7f0', kind: 'strip', w: 2.6, tex: 'lace' },
  { id: 'ruffle', zh: '荷叶边', tag: 'hem', color: '#f2d7df', kind: 'ruffle', w: 6 },
  { id: 'picot', zh: '狗牙边', tag: 'hem', color: '#fbf7f0', kind: 'strip', w: 1.1, tex: 'picot' },
  { id: 'fringe', zh: '下摆流苏边', tag: 'hem', color: '#e9d8b8', kind: 'strip', w: 7, tex: 'fringe' },
  { id: 'ribHem', zh: '罗纹下摆', tag: 'hem', color: '#d9cfc4', kind: 'strip', w: -5, tex: 'rib', push: 0.35 },
  { id: 'ribCuff', zh: '罗纹袖口', tag: 'cuff', color: '#d9cfc4', kind: 'strip', w: -4, tex: 'rib', push: 0.35 },
  { id: 'cnBinding', zh: '中式滚边', tag: 'hem', color: '#8e2a3a', kind: 'strip', w: -0.9, mat: 'sheen', push: 0.45 },
  { id: 'pearls', zh: '领口珍珠链', tag: 'neckline', color: '#fbf6ee', kind: 'beads', bead: 'pearl', r: 0.45 },
  { id: 'beadEdge', zh: '钉珠边', tag: 'neckline', color: '#eef4ff', kind: 'beads', bead: 'crystal', r: 0.3, sub: 3 },
  { id: 'piping', zh: '领口滚边', tag: 'neckline', color: '#2b2224', kind: 'strip', w: -0.7, mat: 'sheen', push: 0.5 },
  { id: 'belt', zh: '缎带腰带', tag: 'waist', color: '#8e5a7a', kind: 'strip', w: -3.2, mat: 'sheen', push: 0.5 },
  { id: 'grosgrain', zh: '罗缎织带', tag: 'waist', color: '#22355c', kind: 'strip', w: -2.5, tex: 'grosgrain', push: 0.5 },
];
// 商店价格（0 = 初始拥有）
export const TRIM_PRICE = {
  button: 0, pocket: 0, bow: 0, pearl: 0, flower: 60, crystal: 80, kangaroo: 0, zipper: 70, buckle: 90, embroidery: 110, stud: 50, brooch: 150, tassel: 90,
  horn: 80, snap: 30, jeanBtn: 40, eyelet: 60, frog: 120, knot: 90, covered: 40, cnPatch: 160,
  invisZip: 30, nylonZip: 30, resinZip: 50, twoWayZip: 80, decoZip: 120,
  rose: 120, feather: 180, beadPatch: 200, crystalChain: 220,
  lace: 0, cuffLace: 60, pearls: 120, belt: 60, fringe: 100, piping: 40,
  ruffle: 90, picot: 50, ribHem: 40, ribCuff: 40, cnBinding: 80, beadEdge: 180, grosgrain: 60,
};
export const getTrim = id => TRIMS.find(t => t.id === id);

const pearlMat = c => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.18, clearcoat: 1, sheen: 1, sheenColor: new THREE.Color('#ffe9f4'), iridescence: 0.5 });

export function makeTrimObject(t, fabricColor = '#cccccc') {
  const def = getTrim(t.type) || TRIMS[0];
  const s = t.scale || 1;
  const color = t.color || def.color || (t.type === 'covered' || t.type === 'invisZip' ? fabricColor : shade(fabricColor, -0.08));
  const g = new THREE.Group();
  if (t.type === 'button') {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.1 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.9 * s, 0.9 * s, 0.3 * s, 24), m);
    body.rotation.x = Math.PI / 2; g.add(body);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.78 * s, 0.1 * s, 8, 24), m); rim.position.z = 0.15 * s; g.add(rim);
  } else if (t.type === 'pearl') {
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.5 * s, 18, 12), pearlMat(color)));
  } else if (t.type === 'crystal') {
    const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.02, metalness: 0.2, iridescence: 1, clearcoat: 1, emissive: '#9fb7ff', emissiveIntensity: 0.15 });
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.6 * s, 0), m); c.scale.z = 0.6; g.add(c);
  } else if (t.type === 'bow') {
    const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, sheen: 1, sheenRoughness: 0.3, side: THREE.DoubleSide });
    for (const sx of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(1.6 * s, 0.55 * s, 10, 20), m);
      loop.scale.set(1.1, 0.7, 0.45); loop.position.x = sx * 1.7 * s; g.add(loop);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.9 * s, 3.2 * s, 0.15 * s), m);
      tail.position.set(sx * 0.9 * s, -2.2 * s, 0); tail.rotation.z = sx * 0.35; g.add(tail);
    }
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.75 * s, 12, 10), m));
  } else if (t.type === 'flower') {
    const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, sheen: 1, side: THREE.DoubleSide });
    for (let k = 0; k < 6; k++) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(1 * s, 10, 8), m);
      const a = k / 6 * Math.PI * 2; p.scale.set(1, 0.6, 0.3); p.position.set(Math.cos(a) * 1.1 * s, Math.sin(a) * 1.1 * s, 0); p.rotation.z = a; g.add(p);
    }
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.55 * s, 10, 8), new THREE.MeshStandardMaterial({ color: '#f3cf6a', roughness: 0.6 })));
  } else if (t.type === 'pocket' || t.type === 'kangaroo') {
    const sh = new THREE.Shape();
    if (t.type === 'pocket') {
      const w = 6.5 * s, h = 7 * s, r = 1.2 * s;
      sh.moveTo(-w, h); sh.lineTo(w, h); sh.lineTo(w, -h + r); sh.quadraticCurveTo(w, -h, w - r, -h); sh.lineTo(-w + r, -h); sh.quadraticCurveTo(-w, -h, -w, -h + r); sh.closePath();
    } else {
      const w = 17 * s, h = 10 * s;
      sh.moveTo(-w + 5 * s, h); sh.lineTo(w - 5 * s, h); sh.lineTo(w, -h); sh.lineTo(-w, -h); sh.closePath();
    }
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: false });
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide });
    g.add(new THREE.Mesh(geo, m));
    // 明线
    const pts = sh.getPoints(40).map(p => new THREE.Vector3(p.x * 0.92, p.y * 0.92, 0.25));
    const stitch = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: shade(color, -0.3), dashSize: 0.5, gapSize: 0.35 }));
    stitch.computeLineDistances();
    g.add(stitch);
  }
  else if (t.type === 'zipper') {
    const metal = new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.9 });
    const tape = new THREE.Mesh(new THREE.BoxGeometry(1.6 * s, 18 * s, 0.12), new THREE.MeshStandardMaterial({ color: '#2b2526', roughness: 0.85 }));
    g.add(tape);
    const tooth = new THREE.BoxGeometry(0.45 * s, 0.22 * s, 0.25);
    for (let k = 0; k < 44; k++) { const m = new THREE.Mesh(tooth, metal); m.position.set((k % 2 ? 0.12 : -0.12) * s, (-8.8 + k * 0.4) * s, 0.12); g.add(m); }
    const pull = new THREE.Mesh(new THREE.BoxGeometry(0.9 * s, 2.2 * s, 0.25), metal); pull.position.set(0, 7.6 * s, 0.3); g.add(pull);
    const ringM = new THREE.Mesh(new THREE.TorusGeometry(0.45 * s, 0.12 * s, 8, 16), metal); ringM.position.set(0, 6.2 * s, 0.35); g.add(ringM);
  } else if (t.type === 'buckle') {
    const metal = new THREE.MeshStandardMaterial({ color, roughness: 0.22, metalness: 0.95 });
    const sh = new THREE.Shape(); const w = 3 * s, h = 2.2 * s, r = 0.6 * s;
    sh.moveTo(-w + r, -h); sh.lineTo(w - r, -h); sh.quadraticCurveTo(w, -h, w, -h + r); sh.lineTo(w, h - r); sh.quadraticCurveTo(w, h, w - r, h); sh.lineTo(-w + r, h); sh.quadraticCurveTo(-w, h, -w, h - r); sh.lineTo(-w, -h + r); sh.quadraticCurveTo(-w, -h, -w + r, -h);
    const inner = new THREE.Path(); const iw = w - 0.7 * s, ih = h - 0.7 * s; inner.moveTo(-iw, -ih); inner.lineTo(iw, -ih); inner.lineTo(iw, ih); inner.lineTo(-iw, ih); inner.closePath(); sh.holes.push(inner);
    g.add(new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.4, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2 }), metal));
    const prong = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * s, 0.12 * s, 2 * iw, 8), metal); prong.rotation.z = Math.PI / 2; prong.position.z = 0.3; g.add(prong);
  } else if (t.type === 'embroidery') {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    x.fillStyle = '#f7efe2'; x.beginPath(); x.arc(64, 64, 62, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#d2b48a'; x.lineWidth = 4; x.setLineDash([5, 4]); x.beginPath(); x.arc(64, 64, 57, 0, Math.PI * 2); x.stroke(); x.setLineDash([]);
    x.strokeStyle = '#6f9a6a'; x.lineWidth = 5; x.beginPath(); x.moveTo(64, 110); x.quadraticCurveTo(60, 80, 64, 60); x.stroke();
    x.fillStyle = '#7fa977'; for (const [lx, ly, a] of [[50, 88, -0.6], [78, 80, 0.6]]) { x.beginPath(); x.ellipse(lx, ly, 13, 6, a, 0, Math.PI * 2); x.fill(); }
    x.fillStyle = color; for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; x.beginPath(); x.ellipse(64 + Math.cos(a) * 16, 50 + Math.sin(a) * 16, 13, 8, a, 0, Math.PI * 2); x.fill(); }
    x.fillStyle = '#f3cf6a'; x.beginPath(); x.arc(64, 50, 8, 0, Math.PI * 2); x.fill();
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.CircleGeometry(3.4 * s, 40), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, side: THREE.DoubleSide }));
    m.position.z = 0.05; g.add(m);
  } else if (t.type === 'stud') {
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.6 * s, 0.7 * s, 6), new THREE.MeshStandardMaterial({ color, roughness: 0.2, metalness: 1 }));
    m.rotation.x = Math.PI / 2; m.position.z = 0.35 * s; g.add(m);
  } else if (t.type === 'brooch') {
    const gold = new THREE.MeshStandardMaterial({ color: '#d8b56d', roughness: 0.2, metalness: 1 });
    g.add(new THREE.Mesh(new THREE.TorusGeometry(1.7 * s, 0.28 * s, 10, 32), gold));
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1.25 * s, 1), new THREE.MeshPhysicalMaterial({ color, roughness: 0.02, metalness: 0.1, clearcoat: 1, iridescence: 0.6, emissive: color, emissiveIntensity: 0.12 }));
    gem.scale.z = 0.55; gem.position.z = 0.4 * s; g.add(gem);
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; const p = new THREE.Mesh(new THREE.SphereGeometry(0.3 * s, 10, 8), pearlMat('#fbf6ee')); p.position.set(Math.cos(a) * 2.25 * s, Math.sin(a) * 2.25 * s, 0.2); g.add(p); }
  } else if (t.type === 'horn') {
    const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 0.6 });
    const tog = new THREE.Mesh(new THREE.CapsuleGeometry(0.55 * s, 3.6 * s, 6, 12), m); tog.rotation.z = Math.PI / 2; tog.scale.z = 0.8; g.add(tog);
    const cord = new THREE.MeshStandardMaterial({ color: '#3a2e28', roughness: 0.9 });
    for (const sx of [-1, 1]) { const loop = new THREE.Mesh(new THREE.TorusGeometry(0.9 * s, 0.13 * s, 6, 16, Math.PI), cord); loop.position.set(sx * 0.6 * s, 0.2 * s, 0.1); loop.rotation.z = sx > 0 ? -Math.PI / 2 : Math.PI / 2; g.add(loop); }
  } else if (t.type === 'snap' || t.type === 'jeanBtn') {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.25, metalness: 1 });
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.85 * s, 0.9 * s, 0.35 * s, 28), m); cap.rotation.x = Math.PI / 2; g.add(cap);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(t.type === 'snap' ? 0.55 * s : 0.68 * s, 0.07 * s, 6, 24), m); ring.position.z = 0.2 * s; g.add(ring);
    if (t.type === 'jeanBtn') { const dot = new THREE.Mesh(new THREE.SphereGeometry(0.28 * s, 12, 8), m); dot.position.z = 0.22 * s; dot.scale.z = 0.4; g.add(dot); }
  } else if (t.type === 'eyelet') {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.25, metalness: 1 });
    const cordM = new THREE.MeshStandardMaterial({ color: '#efe7da', roughness: 0.85 });
    for (const sx of [-1, 1]) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.55 * s, 0.17 * s, 8, 20), m); r.position.x = sx * 3 * s; g.add(r);
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(sx * 3 * s, 0, 0.2), new THREE.Vector3(sx * 3.3 * s, -3 * s, 0.4), new THREE.Vector3(sx * 2.8 * s, -7 * s, 0.4)]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.22 * s, 6), cordM));
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * s, 0.28 * s, 1 * s, 8), m); tip.position.set(sx * 2.8 * s, -7.4 * s, 0.4); g.add(tip);
    }
  } else if (t.type === 'frog' || t.type === 'knot') {
    const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, sheen: 1, sheenRoughness: 0.35 });
    const tube = pts => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x * s, y * s, 0.15)), true), 48, 0.16 * s, 6, true), m);
    if (t.type === 'frog') {
      for (const sx of [-1, 1]) {
        // 每侧三瓣花形盘绕
        for (const [cx, cy, R] of [[sx * 2.4, 0.9, 0.9], [sx * 2.4, -0.9, 0.9], [sx * 3.6, 0, 0.8]]) {
          const pts = []; for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2; pts.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R * 0.8]); }
          g.add(tube(pts));
        }
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * s, 0.16 * s, 1.6 * s, 8), m); bar.rotation.z = Math.PI / 2; bar.position.set(sx * 0.9 * s, 0, 0.15); g.add(bar);
      }
      const knotB = new THREE.Mesh(new THREE.SphereGeometry(0.5 * s, 14, 10), m); knotB.position.set(-0.1 * s, 0, 0.3); g.add(knotB);
    } else {
      for (const sx of [-1, 1]) { const bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.2 * s, 3.4 * s, 4, 8), m); bar.rotation.z = Math.PI / 2; bar.position.set(sx * 2 * s, 0, 0.15); g.add(bar); }
      const knotB = new THREE.Mesh(new THREE.SphereGeometry(0.45 * s, 14, 10), m); knotB.position.z = 0.3; g.add(knotB);
    }
  } else if (t.type === 'covered') {
    const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.6, sheen: 0.8, sheenRoughness: 0.5 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.9 * s, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), m); dome.rotation.x = Math.PI / 2; dome.scale.y = 0.45; g.add(dome);
  } else if (t.type === 'cnPatch' || t.type === 'beadPatch') {
    const c = document.createElement('canvas'); c.width = c.height = 160; const x = c.getContext('2d');
    if (t.type === 'cnPatch') {
      // 牡丹 + 祥云
      x.fillStyle = '#f5ead8'; x.beginPath(); x.ellipse(80, 80, 78, 66, 0, 0, Math.PI * 2); x.fill();
      x.strokeStyle = '#c9a15e'; x.lineWidth = 3; x.beginPath(); x.ellipse(80, 80, 72, 60, 0, 0, Math.PI * 2); x.stroke();
      for (let ring = 3; ring >= 1; ring--) for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2 + ring; x.fillStyle = shade(color, (3 - ring) * 0.12); x.beginPath(); x.ellipse(80 + Math.cos(a) * ring * 7, 74 + Math.sin(a) * ring * 6, 9 + ring * 4, 6 + ring * 2.5, a, 0, Math.PI * 2); x.fill(); }
      x.fillStyle = '#f3cf6a'; x.beginPath(); x.arc(80, 74, 6, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#4f7a5c'; for (const [lx, ly, a] of [[44, 104, -0.5], [116, 104, 0.5], [60, 120, -0.2], [100, 120, 0.2]]) { x.beginPath(); x.ellipse(lx, ly, 15, 6, a, 0, Math.PI * 2); x.fill(); }
      x.strokeStyle = '#5b7fb0'; x.lineWidth = 3; for (const cx of [36, 124]) { x.beginPath(); x.arc(cx, 46, 8, Math.PI, Math.PI * 2.6); x.stroke(); }
    } else {
      x.fillStyle = 'rgba(0,0,0,0)'; x.clearRect(0, 0, 160, 160);
      for (let k = 0; k < 220; k++) { const a = k * 2.399, r = Math.sqrt(k / 220) * 74; const px = 80 + Math.cos(a) * r, py = 80 + Math.sin(a) * r; x.fillStyle = k % 5 === 0 ? '#ffffff' : k % 3 ? color : shade(color, 0.2); x.beginPath(); x.arc(px, py, k % 4 === 0 ? 5 : 3.2, 0, Math.PI * 2); x.fill(); x.fillStyle = 'rgba(255,255,255,.7)'; x.beginPath(); x.arc(px - 1, py - 1, 1, 0, Math.PI * 2); x.fill(); }
    }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const metal = t.type === 'beadPatch';
    const mm = new THREE.Mesh(new THREE.CircleGeometry(4 * s, 48), new THREE.MeshPhysicalMaterial({ map: tex, transparent: metal, alphaTest: metal ? 0.3 : 0, roughness: metal ? 0.2 : 0.8, metalness: metal ? 0.6 : 0, clearcoat: metal ? 1 : 0, side: THREE.DoubleSide }));
    mm.scale.y = t.type === 'cnPatch' ? 0.85 : 1; mm.position.z = 0.06; g.add(mm);
  } else if (t.type === 'rose') {
    const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.28, sheen: 1, sheenRoughness: 0.25, side: THREE.DoubleSide });
    for (let k = 0; k < 9; k++) {
      const r = (0.5 + k * 0.28) * s, a0 = k * 2.1;
      const petal = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.9, (1.3 - k * 0.05) * s, 18, 1, true, a0, Math.PI * 1.25), m);
      petal.rotation.x = Math.PI / 2; petal.position.z = (1 - k * 0.08) * s * 0.5; g.add(petal);
    }
    for (const sx of [-1, 1]) { const leaf = new THREE.Mesh(new THREE.SphereGeometry(1.2 * s, 10, 6), new THREE.MeshStandardMaterial({ color: '#4f7a5c', roughness: 0.6 })); leaf.scale.set(1, 0.45, 0.12); leaf.position.set(sx * 3 * s, -1.4 * s, 0); leaf.rotation.z = sx * 0.5; g.add(leaf); }
  } else if (t.type === 'feather') {
    const c = document.createElement('canvas'); c.width = 64; c.height = 192; const x = c.getContext('2d');
    x.strokeStyle = '#fff'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(32, 190); x.lineTo(32, 4); x.stroke();
    for (let y = 8; y < 186; y += 2.2) { const w = Math.sin(Math.PI * (y / 190)) * 30 * (0.85 + Math.random() * 0.3); x.lineWidth = 1; x.globalAlpha = 0.85; x.beginPath(); x.moveTo(32, y); x.quadraticCurveTo(32 - w * 0.6, y - 4, 32 - w, y - 14); x.moveTo(32, y); x.quadraticCurveTo(32 + w * 0.6, y - 4, 32 + w, y - 14); x.stroke(); }
    const tex = new THREE.CanvasTexture(c);
    const m = new THREE.MeshStandardMaterial({ color, map: tex, alphaMap: tex, transparent: true, alphaTest: 0.15, side: THREE.DoubleSide, roughness: 0.9 });
    for (let k = 0; k < 5; k++) { const f = new THREE.Mesh(new THREE.PlaneGeometry(3 * s, 9 * s), m); f.position.set((k - 2) * 0.9 * s, -3.5 * s, 0.1 + k * 0.05); f.rotation.z = (k - 2) * 0.32; f.geometry.translate(0, 0, 0); g.add(f); }
  } else if (t.type === 'crystalChain') {
    const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.02, metalness: 0.15, iridescence: 1, clearcoat: 1, emissive: '#b7c9ff', emissiveIntensity: 0.12 });
    const chain = new THREE.MeshStandardMaterial({ color: '#d9dde3', roughness: 0.2, metalness: 1 });
    for (let row = 0; row < 3; row++) {
      const sag = (2 + row * 1.8) * s, W = 6 * s;
      for (let k = 0; k <= 16; k++) { const tt = k / 16, xx = -W + tt * 2 * W, yy = -sag * Math.sin(Math.PI * tt); const c = new THREE.Mesh(new THREE.OctahedronGeometry((row === 1 && k === 8 ? 0.6 : 0.3) * s, 0), m); c.position.set(xx, yy, 0.2); g.add(c); if (k) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.8 * s, 4), chain); l.position.set(xx - W / 16, yy, 0.18); l.rotation.z = Math.PI / 2; g.add(l); } }
    }
  } else if (t.type === 'invisZip' || t.type === 'nylonZip' || t.type === 'resinZip' || t.type === 'twoWayZip' || t.type === 'decoZip') {
    const metal = new THREE.MeshStandardMaterial({ color: t.type === 'decoZip' ? '#d8b56d' : '#c0c3c8', roughness: 0.25, metalness: 0.95 });
    const big = t.type === 'decoZip' ? 1.6 : 1;
    const tapeCol = t.type === 'invisZip' ? color : t.type === 'resinZip' ? shade(color, -0.25) : '#2b2526';
    g.add(new THREE.Mesh(new THREE.BoxGeometry((t.type === 'invisZip' ? 0.6 : 1.6) * big * s, 18 * s, 0.12), new THREE.MeshStandardMaterial({ color: tapeCol, roughness: 0.85 })));
    if (t.type !== 'invisZip') {
      const toothM = t.type === 'resinZip' ? new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, clearcoat: 0.8 }) : t.type === 'nylonZip' ? new THREE.MeshStandardMaterial({ color: shade(color, 0.1), roughness: 0.5 }) : metal;
      const geo = t.type === 'nylonZip' ? new THREE.TorusGeometry(0.16 * s, 0.07 * s, 4, 8) : new THREE.BoxGeometry(0.5 * big * s, 0.26 * big * s, 0.3);
      const N = Math.round(44 / big);
      for (let k = 0; k < N; k++) { const mm = new THREE.Mesh(geo, toothM); mm.position.set((k % 2 ? 0.13 : -0.13) * big * s, (-8.8 + k * 17.6 / N) * s, 0.12); g.add(mm); }
    }
    const pull = (y, flip) => { const p = new THREE.Mesh(new THREE.BoxGeometry(0.8 * big * s, 2 * big * s, 0.25), metal); p.position.set(0, y, 0.3); g.add(p); const r = new THREE.Mesh(new THREE.TorusGeometry((t.type === 'decoZip' ? 0.9 : 0.4) * s, 0.12 * s, 8, 18), metal); r.position.set(0, y + (flip ? 1.4 : -1.4) * big * s, 0.35); g.add(r); };
    pull(7.4 * s, false);
    if (t.type === 'twoWayZip') pull(-7.4 * s, true);
    if (t.type === 'invisZip') { const tiny = g.children[g.children.length - 1]; tiny.scale.setScalar(0.6); }
  } else if (t.type === 'tassel') {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.3 });
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.8 * s, 14, 10), m); g.add(cap);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.5 * s, 6), m); cord.position.y = 1.3 * s; g.add(cord);
    for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; const th = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.5 * s, 4), m); th.position.set(Math.cos(a) * 0.45 * s, -2.6 * s, Math.sin(a) * 0.45 * s); th.rotation.z = Math.cos(a) * 0.08; g.add(th); }
  }
  g.userData.trim = t;
  return g;
}

export function shade(hex, k) {
  const c = new THREE.Color(hex);
  const hsl = {}; c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + k)));
  return '#' + c.getHexString();
}

/** 流苏透明贴图 */
let fringeTex = null;
export function fringeTexture() {
  if (fringeTex) return fringeTex;
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 8);
  for (let x = 1; x < 128; x += 3) { g.fillRect(x, 6, 1.6, 54 + Math.sin(x) * 4); }
  fringeTex = new THREE.CanvasTexture(c); fringeTex.wrapS = THREE.RepeatWrapping;
  return fringeTex;
}

/** 蕾丝透明贴图 */
let laceTex = null;
export function laceTexture() {
  if (laceTex) return laceTex;
  const c = document.createElement('canvas'); c.width = 128; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 128, 10);
  for (let x = 0; x < 128; x += 32) {
    g.beginPath(); g.arc(x + 16, 30, 16, 0, Math.PI); g.lineTo(x, 10); g.lineTo(x + 32, 10); g.fill();
  }
  g.globalCompositeOperation = 'destination-out';
  for (let x = 0; x < 128; x += 32) {
    for (const [dx, dy, r] of [[16, 22, 5], [8, 16, 2.5], [24, 16, 2.5], [16, 38, 3]]) { g.beginPath(); g.arc(x + dx, dy, r, 0, Math.PI * 2); g.fill(); }
  }
  for (let x = 0; x < 128; x += 8) { g.beginPath(); g.arc(x + 4, 5, 1.8, 0, Math.PI * 2); g.fill(); }
  laceTex = new THREE.CanvasTexture(c);
  laceTex.wrapS = THREE.RepeatWrapping;
  return laceTex;
}

/** 沿边装饰贴图：狗牙边 / 罗缎织带 / 罗纹 */
const etex = {};
export function edgeTexture(kind) {
  if (etex[kind]) return etex[kind];
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#fff';
  if (kind === 'picot') {
    g.fillRect(0, 0, 128, 24);
    for (let x = 0; x < 128; x += 8) { g.beginPath(); g.arc(x + 4, 28, 5, 0, Math.PI * 2); g.fill(); }
    g.globalCompositeOperation = 'destination-out';
    for (let x = 0; x < 128; x += 8) { g.beginPath(); g.arc(x + 4, 28, 2, 0, Math.PI * 2); g.fill(); }
  } else if (kind === 'grosgrain') {
    for (let x = 0; x < 128; x += 3) { g.fillStyle = x % 6 ? '#e8e8e8' : '#ffffff'; g.fillRect(x, 0, 3, 64); }
    g.fillStyle = '#d6d6d6'; g.fillRect(0, 0, 128, 4); g.fillRect(0, 60, 128, 4);
  } else if (kind === 'rib') {
    for (let x = 0; x < 128; x += 8) { const gr = g.createLinearGradient(x, 0, x + 8, 0); gr.addColorStop(0, '#bdbdbd'); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(1, '#bdbdbd'); g.fillStyle = gr; g.fillRect(x, 0, 8, 64); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return (etex[kind] = t);
}
