// 裁梦工坊 · 应用入口：把人台、制版、布料模拟、三维预览、2D 编辑器、面板和导出串起来
import { state, on, commit, undo, redo, resetHistory, projectJSON, loadProject, loadAutosave, loadWardrobe, saveWardrobe, pieceById, canUndo, canRedo } from './core/store.js';
import { setUnit } from './core/units.js';
import { uid, bbox } from './core/geom.js';
import { createBody } from './body/bodyModel.js';
import { getSize, DEFAULT_SIZE, systemOfSize, equivalentSize, defaultSizeFor, completeM } from './body/sizes.js';
import { GARMENTS, getGarment, draftGarment, defaultParams } from './patterns/blocks.js';
import { makePiece, clonePieces, edgeLength } from './patterns/piece.js';
import { buildGarment , applyFabricBody } from './sim/garment3d.js';
import { Viewer3D } from './render/viewer3d.js';
import { getFabric, makeFabricMaterial } from './render/fabrics.js';
import { TRIMS } from './render/trims.js';
import { Editor2D } from './editor/editor2d.js';
import { openImporter } from './import/importer.js';
import { openExport, download, getDownloads } from './ui/exportDialog.js';
import { addContentPrint } from './ui/printPages.js';
import { initPanels, render as renderPanel, showTab, setThumbs } from './ui/panels.js';
import { loadProfile, canUseFabric, canUseTrim, canUseGarment, profile } from './game/progress.js';
import { initHUD, renderTop, openShop, openMap, photoFromStudio, dlg, closeDlg, closeMap, endRunway, session } from './ui/hud.js';
import { leavePhoto, photoOpen } from './ui/photo.js';
import { isPhone, isTouch, sideIsDrawer } from './ui/device.js';
import * as sfx from './ui/sfx.js';
import { designSummary, designCtx } from './game/context.js';
import { SYSTEMS } from './patterns/systems.js';
const SYSTEM_NAMES = Object.fromEntries(SYSTEMS.map(s => [s.id, s.zh]));
import { visited } from './game/travel.js';
import { fitCheck, fixEdge, fixCap } from './sim/fitcheck.js';
import { initGlossary } from './ui/glossary.js';
import { initVault, openVault, storeDesign, putVault, setDrapeOpener } from './ui/vault.js';
import { openGrading } from './ui/grading.js';
import { openTechPack } from './ui/techpack.js';
import { openDrape } from './drape/workbench.js';
import { initPractice, openPractice, markLesson } from './ui/practice.js';
import { loadJsPDF } from './export/render.js';
import { openCity, openStation } from './ui/townui.js';

const $ = s => document.querySelector(s);
let body = null, G = null, paused = false, stepMs = 0, editor = null, viewer = null, mapOpen = false;

// ================= 提示 =================
let toastT = 0;
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 3200); }
function hint(t) { $('#hint2d').textContent = t || toolHints[state.tool]; }
const toolHints = {
  select: '点击选中衣片，拖动可移动排版位置 · 滚轮缩放 · 拖动空白处平移',
  point: '拖动点修改纸样（Shift 锁定水平/垂直）· 双击点：转为弧线/还原 · 双击边缘加点 · Delete 删除',
  draw: '依次点击加点，点回起点或按 Enter 闭合 · Backspace 撤回一点 · Esc 取消',
  dart: '点击衣片边缘加一个省道，再用「编辑点」拖动省尖',
  seam: '依次点击：第一条缝边起点 → 终点 → 第二条缝边起点 → 终点',
  trim: '点击衣片放置配件（在「配件」面板选择种类）· 拖动移动 · Delete 删除',
  measure: '点击两点测量距离（会吸附到纸样点）',
};

// ================= 人台与服装 =================
/** 人台要不要装手臂 / 换成带腿的裤装人台：看当前衣片里有没有袖子、裤腿 */
function formNeeds() {
  const z = new Set((state.pieces || []).map(p => p.zone && p.zone.type));
  return { arms: z.has('arm'), legs: z.has('leg') };
}
function rebuildBody() {
  body = createBody(state.M, state.gender);
  viewer.setBody(body, formNeeds());
}
function syncForm() {
  const n = formNeeds(), f = viewer.formOpts || {};
  if (viewer.body !== body || f.arms !== n.arms || f.legs !== n.legs) viewer.setBody(body, n);
}
function applyFabricPhysics(id) {
  const f = getFabric(id);
  // 重量由克重决定（不再用每种面料单独的“重力”系数）；重力滑杆保留为整体倍率
  Object.assign(state.physics, { bend: f.phys.bend, compress: f.phys.compress, damping: f.phys.damping, friction: f.phys.friction, gravity: 1, stretch: f.phys.stretch ?? 1, gsm: f.gsm, thick: f.thick });
}
function newGarment(id, keepParams = false) {
  const g = getGarment(id);
  if (!keepParams || state.garmentId !== id) state.params = defaultParams(g, body.lm, state.system);
  const out = draftGarment(id, state.M, body.lm, state.params, state.system);
  state.formulas = out.formulas;
  state.garmentId = id;
  state.pieces = out.pieces; state.seams = out.seams; state.trims = out.trims;
  state.sel = { piece: null, point: null, trim: null, seam: null };
}
function setGarmentFabricDefault(id) {
  const g = getGarment(id);
  const f = canUseFabric(g.fabric) ? g.fabric : (['jacket', 'suit', 'trousers'].includes(id) ? 'linen' : id === 'hoodie' ? 'jersey' : 'muslin');
  state.fabric = { id: f, color: null, print: 'solid', accent: '#ffffff', image: null };
  applyFabricPhysics(f);
}

const mats = new Map();
function matFor(I) {
  const f = I.piece.fabric || state.fabric;
  const key = `${f.id}|${f.color}|${f.print}|${f.accent}|${f === state.fabric && state.fabric.image ? state.fabric.image.src : ''}`;
  if (!mats.has(key)) {
    if (mats.size > 24) { mats.forEach(m => m.dispose()); mats.clear(); }
    mats.set(key, makeFabricMaterial(getFabric(f.id), { color: f.color || getFabric(f.id).color, print: f.print, accent: f.accent, image: f === state.fabric ? state.fabric.image : null }));
  }
  return mats.get(key);
}
const fabricColor = () => state.fabric.color || getFabric(state.fabric.id).color;

function applyPhysicsParams() {
  if (!G) return;
  const P = state.physics;
  applyFabricBody(G, fabricOf);
  Object.assign(G.sim.params, { gravity: P.gravity, air: Math.min(0.035, 0.9 / (P.gsm || 150)), bend: P.bend, stretch: P.stretch, compress: P.compress, damping: P.damping, friction: P.friction, substeps: P.substeps, iterations: P.iterations, sewSpeed: P.sewSpeed });
}

/** 每片的厚度与克重：整件面料用物理面板里的数值（可调），单片面料用它自己的 */
function fabricOf(I) {
  const own = I.piece.fabric && I.piece.fabric.id !== state.fabric.id ? getFabric(I.piece.fabric.id) : null;
  return own ? { thick: own.thick, gsm: own.gsm } : { thick: state.physics.thick ?? getFabric(state.fabric.id).thick, gsm: state.physics.gsm ?? getFabric(state.fabric.id).gsm };
}
/** 重建布料模拟。transfer=true 时保留当前垂坠状态（实时修改用） */
function rebuild(transfer = true) {
  syncForm();
  const prev = transfer ? G : null;
  try {
    G = buildGarment({ pieces: state.pieces, seams: state.seams, trims: state.trims, body, spacing: state.physics.spacing, prev, fabricOf });
  } catch (e) { console.error(e); toast('衣片网格生成失败：' + e.message); return; }
  pinLoosePieces(G);
  applyPhysicsParams();
  if (prev && G.transferred === G.instances.length && G.instances.length) { G.sim.sewDone = true; G.sim.time = 1; }
  viewer.edgeOpts = edgeOpts();
  viewer.setHeadVisible(!!state.showHead || state.pieces.some(p => p.zone && p.zone.type === 'head'));
  viewer.thickFor = I => fabricOf(I).thick;
  viewer.setGarment(G, matFor, () => fabricColor());
  paused = false;
}
/** 没有任何缝合的衣片：顶部一行用“大头针”别在人台上，避免直接滑落 */
function pinLoosePieces(G) {
  const used = new Set();
  const all = state.seams;
  for (const s of all) { used.add(s.a.piece); used.add(s.b.piece); }
  for (const I of G.instances) {
    if (used.has(I.piece.id)) continue;
    let maxY = -Infinity;
    for (let v = 0; v < I.nV; v++) maxY = Math.max(maxY, I.xy[v * 2 + 1]);
    for (let v = 0; v < I.nV; v++) if (I.xy[v * 2 + 1] > maxY - 1.5) G.sim.w[I.v0 + v] = 0;
  }
}
const edgeOpts = () => ({ ...state.edgeTrims });

let geoTimer = 0, geoPending = false;
function scheduleRebuild() {
  if (geoTimer) { geoPending = true; return; }
  rebuild(true);
  geoTimer = setTimeout(() => { geoTimer = 0; if (geoPending) { geoPending = false; scheduleRebuild(); } }, 140);
}

function refreshAll() {
  if (/^整片缩放/.test($('#hint2d').textContent)) hint();
  editor.render(); renderPanel(); updateUndo();
}
function updateUndo() { $('#bUndo').disabled = !canUndo(); $('#bRedo').disabled = !canRedo(); }

// ================= 面板 API =================
const api = {
  setGarment(id) {
    if (!canUseGarment(id)) { toast('这个服型还没解锁：升级后可用'); openShop('garment'); return; }
    const g = getGarment(id);
    if (g.gender !== state.gender) {
      state.gender = g.gender; state.sizeId = defaultSizeFor(g.gender, state.system); state.M = getSize(g.gender, state.sizeId);
      rebuildBody();
    }
    newGarment(id); setGarmentFabricDefault(id);
    rebuild(false); editor.fit(); commit('选择服型'); refreshAll(); viewer.frame();
  },
  setParam(key, v, done) {
    state.params[key] = typeof v === 'number' ? +v.toFixed(2) : v;
    const keepFabric = state.pieces.map(p => [p.id, p.fabric]);
    const out = draftGarment(state.garmentId, state.M, body.lm, state.params, state.system);
    state.formulas = out.formulas;
    // 保留排版位置与单片面料
    const lay = Object.fromEntries(state.pieces.map(p => [p.id, p.layout]));
    out.pieces.forEach(p => { if (lay[p.id]) p.layout = lay[p.id]; const f = keepFabric.find(k => k[0] === p.id); if (f) p.fabric = f[1]; });
    state.pieces = out.pieces; state.seams = out.seams;
    state.trims = state.trims.length ? state.trims : out.trims;
    scheduleRebuild(); editor.render();
    if (done) { commit('部位修改'); updateUndo(); }
  },
  setSystem(id, mode = null) {
    if (id === state.system) return;
    const name = SYSTEM_NAMES[id] || id, from = SYSTEM_NAMES[state.system] || state.system;
    if (!mode) {
      const b = dlg(`<h2>切换到「${name}」</h2>
        <p>当前纸样是按「${from}」做的${api.vaultCapture().edited ? '，而且<b>手动改过</b>' : ''}。要保留它吗？</p>
        <div class="vchoice">
          <button class="pri" id="sysKeep"><b>保留现有纸样</b><small>纸样不动，只把体系切换到「${name}」；公式表换成新体系的。之后再改部位参数时才会按新体系重新制版。</small></button>
          <button id="sysRedraft"><b>按「${name}」重新制版</b><small>用新体系的公式重画全部衣片（手动改动会被覆盖，可以撤销）。</small></button>
          <button id="sysVault"><b>先存进纸样仓库，再重新制版</b><small>当前纸样留一份在仓库里，随时能找回。</small></button>
        </div><div class="actions"><button id="sysCancel">取消</button></div>`, false);
      b.querySelector('#sysKeep').onclick = () => { closeDlg(); api.setSystem(id, 'keep'); };
      b.querySelector('#sysRedraft').onclick = () => { closeDlg(); api.setSystem(id, 'redraft'); };
      b.querySelector('#sysVault').onclick = async () => { closeDlg(); await storeDesign(); api.setSystem(id, 'redraft'); };
      b.querySelector('#sysCancel').onclick = () => { closeDlg(); renderPanel(); };
      return;
    }
    // 号型跟着换成新体系尺码表里最接近的码（当前号型属于旧体系的表、而且没有订单指定号型时）
    const oldSys = state.system;
    state.system = id;
    let sizeMoved = '';
    if (mode !== 'keep' && state.sizeId !== 'custom' && !session.order && systemOfSize(state.gender, state.sizeId) === oldSys && state.gender === 'female') {
      const nid = equivalentSize(state.gender, state.sizeId, id);
      if (nid && nid !== state.sizeId) { sizeMoved = `，号型换成 ${nid}`; state.sizeId = nid; state.M = getSize(state.gender, nid); rebuildBody(); }
    }
    if (mode === 'keep') {
      try { state.formulas = draftGarment(state.garmentId, state.M, body.lm, state.params, id).formulas; } catch (_) {}
      commit('制版体系'); refreshAll();
      toast('已切换到「' + name + '」，现有纸样保留不变');
      return;
    }
    newGarment(state.garmentId); rebuild(false); editor.fit(); commit('制版体系'); refreshAll(); viewer.frame();
    toast('已按「' + name + '」重新制版' + sizeMoved + '（可撤销）');
  },
  resetParams() { newGarment(state.garmentId); rebuild(true); editor.fit(); commit('恢复默认'); refreshAll(); },
  setFabric(patch, preview = false) {
    if (patch.id && !canUseFabric(patch.id)) { const fc = getFabric(patch.id).city; if (fc) { if (visited(fc)) openCity(fc); else openStation(); } else openShop('fabric', patch.id); return; }
    if (patch.id && patch.id !== state.fabric.id) { applyFabricPhysics(patch.id); state.fabric.id = patch.id; applyPhysicsParams(); viewer.refreshThickness(); G && G.sim.wake(); }
    Object.assign(state.fabric, patch);
    if (patch.image === undefined && patch.print && patch.print !== 'upload') state.fabric.image = null;
    viewer.meshes.forEach(m => m.material = matFor(m.userData.inst));
    if (viewer.flat) viewer.buildFlat();
    viewer.setEdgeTrims(edgeOpts());
    if (!preview) { commit('面料'); renderPanel(); updateUndo(); }
  },
  setPieceFabric(pid, f) { const pc = pieceById(pid); if (!pc) return; pc.fabric = f; viewer.meshes.forEach(m => m.material = matFor(m.userData.inst)); if (G) { applyPhysicsParams(); viewer.refreshThickness(); G.sim.wake(); } commit('单片面料'); refreshAll(); },
  setTool(t) { setTool(t); },
  deleteTrim(t) { state.trims = state.trims.filter(x => x !== t); if (state.sel.trim === t) state.sel.trim = null; rebuild(true); commit('删除配件'); refreshAll(); },
  trimsChanged(doCommit) { rebuild(true); if (doCommit) commit('配件'); refreshAll(); },
  edgeTrimsChanged() { viewer.setEdgeTrims(edgeOpts()); commit('沿边装饰'); updateUndo(); },
  redraw2d() { editor.render(); },
  structureChanged(label, resim = true, replace = false) { if (resim) rebuild(!replace); editor.render(); commit(label); updateUndo(); },
  duplicatePiece(pc) {
    const c = clonePieces([pc])[0];
    const map = new Map(); c.pts.forEach(p => { const n = uid('p'); map.set(p.id, n); p.id = n; });
    c.darts = (c.darts || []).map(d => ({ a: map.get(d.a), apex: map.get(d.apex), b: map.get(d.b) }));
    c.tags = (c.tags || []).map(t => ({ ...t, from: map.get(t.from), to: map.get(t.to) }));
    c.id = uid('pc'); c.zh = pc.zh + ' 副本'; c.layout = { x: pc.layout.x + bbox(pc.pts).w + 8, y: pc.layout.y };
    state.pieces.push(c); state.sel.piece = c.id; rebuild(true); commit('复制衣片'); refreshAll();
  },
  scalePiece(id, sx, sy) {
    const pc = pieceById(id); if (!pc) return;
    const b = bbox(pc.pts), ax = pc.symmetric ? 0 : b.minX, ay = b.maxY;
    for (const q of pc.pts) { q.x = ax + (q.x - ax) * sx; q.y = ay + (q.y - ay) * sy; }
    for (const t of state.trims) if (t.piece === id) { const dx = t.inst === 'mirror' ? -t.x : t.x, nx = ax + (dx - ax) * sx; t.x = t.inst === 'mirror' ? -nx : nx; t.y = ay + (t.y - ay) * sy; }
    rebuild(true); commit('缩放衣片'); refreshAll();
  },
  deletePiece(id) {
    state.pieces = state.pieces.filter(p => p.id !== id);
    state.seams = state.seams.filter(s => s.a.piece !== id && s.b.piece !== id);
    state.trims = state.trims.filter(t => t.piece !== id);
    state.sel.piece = null; rebuild(true); commit('删除衣片'); refreshAll();
  },
  getSoftR: () => editor.softR, setSoftR(v) { editor.softR = v; },
  physicsChanged() { applyPhysicsParams(); viewer.refreshThickness(); G && G.sim.wake(); },
  rebuild(transfer) { rebuild(transfer); renderPanel(); },
  togglePause() { paused = !paused; },
  wake() { if (!G) return; for (let i = 0; i < G.sim.n; i++) G.sim.prev[i * 3 + 2] -= (Math.random() - 0.3) * 0.3; G.sim.wake(); paused = false; },
  simStats: () => ({ n: G ? G.sim.n : 0, sew: G ? G.sim.sew.i.length / 2 : 0, status: statusText(), ms: stepMs.toFixed(1), paused }),
  setGender(g) {
    if (g === state.gender) return;
    state.gender = g; state.sizeId = defaultSizeFor(g, state.system); state.M = getSize(g, state.sizeId);
    rebuildBody();
    const id = getGarment(state.garmentId).gender === g ? state.garmentId : (g === 'female' ? 'dress' : 'shirt');
    newGarment(id, id === state.garmentId); if (id !== state.garmentId) setGarmentFabricDefault(id);
    rebuild(false); editor.fit(); viewer.frame(); commit('人台'); refreshAll();
  },
  setShowHead(on) { state.showHead = on; viewer.setHeadVisible(on || state.pieces.some(p => p.zone && p.zone.type === 'head')); },
  edgeLocked: id => !canUseTrim(id), openShop, openMap: () => openMap(),
  setSize(id) { state.sizeId = id; state.M = getSize(state.gender, id); remeasure(); },
  setMeasurements(M) { state.M = M; state.sizeId = 'custom'; remeasure(); },
  challengeCtx: () => ({ ...state, fabric: { ...state.fabric, color: state.fabric.color || getFabric(state.fabric.id).color } }),
  // ---------- 纸样仓库 ----------
  vaultCapture() {
    let edited = true;
    try {
      const fresh = draftGarment(state.garmentId, state.M, body.lm, state.params, state.system);
      const sig = ps => ps.map(p => p.id + ':' + p.pts.map(q => q.x.toFixed(1) + ',' + q.y.toFixed(1)).join(';') + ':' + (p.darts || []).length).join('|');
      edited = sig(fresh.pieces) !== sig(state.pieces) || fresh.seams.length !== state.seams.length;
    } catch (e) { /* 自定义衣片：视为手改 */ }
    const g = getGarment(state.garmentId);
    return {
      doc: projectJSON(), img: viewer.snapshot(200), edited,
      meta: designSummary(designCtx({ flags: { ...(state.flags || {}), settled: !!(G && G.sim.settled && G.sim.sewDone) } })),
      garmentId: state.garmentId, gender: state.gender, sizeId: state.sizeId, system: state.system, fabricId: state.fabric.id,
      name: `${getFabric(state.fabric.id).zh}${g ? g.zh : '作品'}`,
    };
  },
  vaultLoad(v, grade) {
    loadProject(v.doc); state.fabric.image = null; setUnit(state.unit);
    if (grade) {
      const oldM = state.M;
      state.gender = grade.gender; state.sizeId = grade.sizeId; state.M = getSize(grade.gender, grade.sizeId);
      rebuildBody();
      if (grade.mode === 'redraft') {
        const out = draftGarment(state.garmentId, state.M, body.lm, state.params, state.system);
        const keep = new Set(out.pieces.map(p => p.id));
        state.trims = state.trims.filter(t => keep.has(t.piece));
        const sx0 = state.M.B / oldM.B, sy0 = state.M.H / oldM.H; state.trims.forEach(t => { t.x *= sx0; t.y *= sy0; });
        state.pieces = out.pieces; state.seams = out.seams; state.formulas = out.formulas;
      } else {
        const sx = state.M.B / oldM.B, sy = state.M.H / oldM.H;
        for (const pc of state.pieces) { const fx = pc.zone?.type === 'arm' ? (state.M.A || state.M.B) / (oldM.A || oldM.B) : pc.zone?.type === 'leg' ? (state.M.Hp || state.M.B) / (oldM.Hp || oldM.B) : sx; for (const q of pc.pts) { q.x *= fx; q.y *= sy; } }
        state.trims.forEach(t => { t.x *= sx; t.y *= sy; });
      }
    } else rebuildBody();
    state.flags = { sewed: true };
    rebuild(false); commit(grade ? '仓库纸样放码' : '仓库纸样'); editor.fit(); viewer.frame(); refreshAll();
    if (state.view === 'flat') setView('3d');
  },
  afterSettle(cb) { afterSettleCb = cb; checkedG = null; },
  openVault: () => openVault(),
  saveToWardrobe(meta) {
    const img = viewer.snapshot(240);
    const summary = designSummary(designCtx({ flags: { ...(state.flags || {}), settled: !!(G && G.sim.settled && G.sim.sewDone) } }));
    state.wardrobe.push({ id: uid('w'), img, name: meta ? meta.name : `${getFabric(state.fabric.id).zh}${getGarment(state.garmentId).zh}`, stars: meta ? meta.stars : 0, date: Date.now(), meta: summary });
    saveWardrobe(); renderPanel();
    if (!meta) toast('已收进衣橱');
  },
};
function remeasure() {
  rebuildBody();
  const out = draftGarment(state.garmentId, state.M, body.lm, state.params, state.system);
  state.pieces = out.pieces; state.seams = out.seams; state.formulas = out.formulas;
  rebuild(false); editor.fit(); viewer.frame(); commit('号型'); refreshAll();
}
function statusText() {
  if (!G) return '—';
  if (paused) return '已暂停';
  if (!G.sim.sewDone) return '缝合中…';
  if (!G.sim.settled) return '垂坠中…';
  return '已静止';
}

// ================= 编辑器 API =================
const edApi = {
  select() { renderPanel(); },
  geometry() { scheduleRebuild(); },
  commit(label) { state.editCount = (state.editCount || 0) + 1; commit(label); updateUndo(); renderPanel(); },
  hint, toast,
  createSeam(p) {
    const A = pieceById(p[0].pc), B = pieceById(p[2].pc);
    if (p[0].id === p[1].id || p[2].id === p[3].id) { toast('缝边的起点和终点不能是同一个点'); return; }
    const symOK = pc => pc.pair || pc.symmetric;
    const onCL = pc => ids => ids.every(id => Math.abs(pc.pts.find(q => q.id === id).x) < 0.05);
    const mirror = symOK(A) && symOK(B) && !(onCL(A)([p[0].id, p[1].id]) && onCL(B)([p[2].id, p[3].id]));
    state.seams.push({ id: uid('s'), kind: 'custom', a: { piece: A.id, inst: 'main', from: p[0].id, to: p[1].id }, b: { piece: B.id, inst: 'main', from: p[2].id, to: p[3].id }, mirror });
    rebuild(true); G.sim.wake(true); commit('缝合线'); refreshAll();
    toast(mirror ? '已建立缝合线（自动生成左右对称的另一条）' : '已建立缝合线');
  },
  addTrim(pc, l) {
    if (!canUseTrim(state.trimType)) { openShop('trim', state.trimType); return; }
    const t = { type: state.trimType, piece: pc.id, inst: 'main', x: +l.x.toFixed(2), y: +l.y.toFixed(2), scale: 1 };
    state.trims.push(t);
    if (state.trimSym !== false && Math.abs(l.x) > 1) {
      if (pc.pair) state.trims.push({ ...t, inst: 'mirror', x: -t.x });
      else if (pc.symmetric) state.trims.push({ ...t, x: -t.x });
    }
    state.sel.trim = t;
    rebuild(true); commit('放置配件'); refreshAll();
  },
  trimsChanged() { rebuild(true); },
  addPiece(pc) {
    state.pieces.push(pc); state.sel.piece = pc.id;
    rebuild(true); commit('新衣片'); refreshAll(); showTab('piece');
    toast('新衣片已创建：可在「衣片」面板设置 3D 位置；无缝合的衣片会先用大头针别在人台上');
  },
  deleteTrim(t) { api.deleteTrim(t); },
  deletePoint(pid, ptid) {
    const pc = pieceById(pid); if (!pc) return;
    if (pc.pts.length <= 3) { toast('衣片至少需要 3 个点'); return; }
    const d = (pc.darts || []).find(x => x.a === ptid || x.b === ptid || x.apex === ptid);
    const tp = pc.pts.find(p => p.id === ptid);
    if (d) { // 删除整个省道
      pc.pts = pc.pts.filter(p => p.id !== d.apex); pc.darts = pc.darts.filter(x => x !== d);
    } else if (tp && tp.arcC) { // 删除弧线控制点：连同整条弧线
      pc.pts = pc.pts.filter(p => p.id !== ptid && p.arc !== tp.arcC);
    } else pc.pts = pc.pts.filter(p => p.id !== ptid);
    const ok = id => pc.pts.some(p => p.id === id);
    state.seams = state.seams.filter(s => [s.a, s.b].every(side => side.piece !== pid || (ok(side.from) && ok(side.to))));
    pc.tags = (pc.tags || []).filter(t => ok(t.from) && ok(t.to));
    state.sel.point = null;
    rebuild(true); commit(d ? '删除省道' : '删除点'); refreshAll();
  },
};

function setTool(t) {
  state.tool = t;
  document.querySelectorAll('#tools [data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t));
  editor.drawPts = []; editor.seamPick = []; editor.measure = [];
  hint(); editor.render();
}

// ================= 导入纸样 =================
function addImported(list) {
  const lm = body.lm;
  let x0 = Math.max(0, ...state.pieces.map(p => p.layout.x + bbox(p.pts).maxX)) + 12;
  const made = list.map((pts, i) => {
    const b = bbox(pts);
    const pc = makePiece({ id: uid('pc'), zh: `导入衣片 ${i + 1}`, en: `Imported ${i + 1}`, pts: pts.map(p => ({ x: p.x - b.cx, y: p.y - b.maxY + lm.ySP + 3 })), zone: { type: 'body', angle: 0 } });
    pc.layout = { x: x0 + b.w / 2, y: 0 }; x0 += b.w + 10;
    return pc;
  });
  state.pieces.push(...made);
  state.sel.piece = made[0]?.id || null;
  state.flags = { ...(state.flags || {}), imported: true };
  rebuild(true); commit('导入纸样'); setTool('point'); editor.fit(); refreshAll(); showTab('piece');
  toast(`已导入 ${made.length} 片：进入打版编辑模式；在「衣片」面板设置 3D 位置，用「缝合线」工具连接后点「一键缝合成衣」`);
}

// ================= 服型缩略图 =================
const thumbsSvg = {};
function makeThumbs() {
  const t = {};
  for (const g of GARMENTS) {
    try {
      const M = getSize(g.gender, DEFAULT_SIZE[g.gender]), b = createBody(M, g.gender);
      const out = draftGarment(g.id, M, b.lm, defaultParams(g, b.lm, state.system), state.system);
      const pcs = out.pieces.filter(p => p.zone.type !== 'neck').slice(0, 3);
      let x = 0; const polys = [];
      for (const pc of pcs) { const bb = bbox(pc.pts); polys.push({ pts: pc.pts.map(p => [p.x - bb.minX + x, -p.y]), }); x += bb.w + 4; }
      const all = polys.flatMap(p => p.pts);
      const minX = Math.min(...all.map(p => p[0])), maxX = Math.max(...all.map(p => p[0])), minY = Math.min(...all.map(p => p[1])), maxY = Math.max(...all.map(p => p[1]));
      t[g.id] = thumbsSvg[g.id] = `<svg viewBox="${minX - 2} ${minY - 2} ${maxX - minX + 4} ${maxY - minY + 4}" preserveAspectRatio="xMidYMid meet">${polys.map((p, i) => `<polygon points="${p.pts.map(q => q.join(',')).join(' ')}" fill="${['#f6d7e1', '#e8dcf6', '#f3e3c9'][i % 3]}" stroke="#a24f6c" stroke-width="${(maxX - minX) / 60}" stroke-linejoin="round"/>`).join('')}</svg>`;
    } catch (e) { t[g.id] = '<svg></svg>'; }
  }
  setThumbs(t);
}

// ================= 启动 =================
function boot() {
  loadWardrobe(); loadProfile();
  state.flags = {};
  const restored = loadAutosave();
  // 尺码表数据更新过（背长、腰长、胸高等）：标准号型一律按最新的尺码表取；自定义尺寸只补全缺的量
  if (state.sizeId && state.sizeId !== 'custom') state.M = getSize(state.gender, state.sizeId);
  else if (state.M) state.M = completeM(state.M, state.gender);
  if (!state.M) state.M = getSize(state.gender, state.sizeId);
  setUnit(state.unit);
  if (window.innerWidth < 860 || isPhone) state.physics.spacing = Math.max(state.physics.spacing, 3.2);
  viewer = new Viewer3D($('#c3d'));
  editor = new Editor2D($('#c2d'), edApi);
  speedUpZoom(editor);
  fitTopbar();
  rebuildBody();
  if (!restored || !state.pieces.length) { newGarment(state.garmentId); setGarmentFabricDefault(state.garmentId); }
  makeThumbs();
  initPanels($('#panel'), $('#tabs'), api);
  rebuild(false);
  resetHistory();
  editor.fit(); viewer.frame(); viewer.setView(20);
  refreshAll();
  bindUI();
  requestAnimationFrame(tick);
  setTimeout(() => getDownloads(), 0);
  initHUD({
    setColor: hex => api.setFabric({ color: hex }),
    onEnterStudio: () => requestAnimationFrame(() => { viewer.resize(); editor.fit(); }),
    toast, refresh: () => { refreshAll(); renderTop(); }, isSettled: () => !!(G && G.sim.settled && G.sim.sewDone),
    setMapOpen: v => { mapOpen = v; },
    photo: o => viewer.photo(o), download: (name, blob) => download(name, blob, toast),
    saveToWardrobe: m => api.saveToWardrobe(m), openVault: () => openVault(), garmentThumb: id => thumbsSvg[id] || '',
    runway: on => { if (state.view === 'flat') setView('3d'); viewer.setRunway(on); viewer.frame(); viewer.setView(0); },
    applyGarment: id => { newGarment(id); setGarmentFabricDefault(id); state.edgeTrims = { lace: false, cuffLace: false, pearls: false, belt: false }; rebuild(false); editor.fit(); commit('关卡'); refreshAll(); },
    applyOrder: o => {
      state.gender = o.gender; state.sizeId = o.sizeId; state.M = getSize(o.gender, o.sizeId);
      rebuildBody(); newGarment(o.garment); setGarmentFabricDefault(o.garment);
      state.edgeTrims = { lace: false, cuffLace: false, pearls: false, belt: false };
      rebuild(false); editor.fit(); viewer.frame(); commit('接单'); refreshAll();
    },
  });
  window.__atelier = { state, get G() { return G; }, viewer, editor, api, rebuild };
}

// ================= 版型检查 =================
let checkedG = null, issues = [], lastWarn = 0, afterSettleCb = null;
/** 按当前纸样重新摆放、缝合（不改纸样） */
function redress(msg) {
  state.flags = { ...(state.flags || {}), sewed: true };
  rebuild(false); checkedG = null;
  if (msg) toast(msg);
}
/** 衣服是否从肩 / 腰上滑落：比较每片上沿一圈的高度与纸样上的穿着高度 */
function dropAmount(G) {
  let s = 0, n = 0; const P = G.sim.pos;
  for (const I of G.instances) {
    const z = I.piece.zone?.type; if (z !== 'body' && z !== 'leg') continue;
    let top = -1e9; for (let v = 0; v < I.nV; v++) top = Math.max(top, I.xy[v * 2 + 1]);
    for (let v = 0; v < I.nV; v++) { const py = I.xy[v * 2 + 1]; if (py < top - 8) continue; s += py + (I.piece.dy || 0) - P[(I.v0 + v) * 3 + 1]; n++; }
  }
  return n ? s / n : 0;
}
let autoRedressed = null;
function runFitCheck(manual = false) {
  if (!manual && G && !G.transferred && G.steamed !== true) { G.steamed = true; sfx.steam(); }
  // 改纸样后 3D 沿用旧状态时，衣服偶尔会滑下来：自动按新纸样重新穿一次
  if (G && G.transferred && autoRedressed !== G && dropAmount(G) > 6) {
    autoRedressed = G; redress('衣服滑下来了：已按当前纸样自动重新穿上'); return;
  }
  try { issues = fitCheck({ pieces: state.pieces, seams: state.seams, G, body, params: state.params, fabricId: state.fabric.id }); }
  catch (e) { console.error(e); issues = []; }
  if (G) {
    const drop = dropAmount(G);
    if (drop > 6) {
      const sh = state.seams.find(x => x.kind === 'shoulder');
      let strap = '';
      try { if (sh) { const pc = pieceById(sh.a.piece); const L = edgeLength(pc, sh.a.from, sh.a.to); if (L < 4) strap = `肩线只剩 ${L.toFixed(1)} cm，挂不住衣服；`; } } catch (_) {}
      issues.unshift({ id: 'drop', level: 'warn', title: `衣服往下滑了约 ${Math.round(drop)} cm`, detail: `${strap}可能是领口 / 肩宽改得太大、腰头太松，或者 3D 沿用了改纸样之前的状态。先点「重新穿上」；如果还会滑，用「✋ 拖布料」把它提回肩上，或者把领口改小一点。`, fix: { kind: 'resew', label: '重新穿上' } });
    }
  }
  const warn = issues.filter(i => i.level === 'warn').length;
  const b = $('#bCheck');
  b.textContent = issues.length ? `版型检查 · ${issues.length} 处` : '版型检查 ✓';
  b.className = 'fitbtn ' + (warn ? 'warn' : issues.length ? '' : 'ok');
  if (!manual && warn && warn > lastWarn && $('#fitPanel').hidden) toast(`版型检查发现 ${warn} 处需要注意，点 3D 窗口上方的「版型检查」查看`);
  lastWarn = warn;
  if (!$('#fitPanel').hidden) renderFitPanel();
}
function renderFitPanel() {
  const el = $('#fitPanel');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const settled = G && G.sim.settled;
  el.innerHTML = `<div class="fph"><b>版型检查</b><small>${settled ? '基于当前的 3D 垂坠结果' : '衣服还在垂坠，静止后会自动复查'}</small><button data-fx="close" aria-label="关闭">✕</button></div>
    ${issues.length ? issues.map((it, k) => `<div class="fi ${it.level}"><b>${esc(it.title)}</b><p>${esc(it.detail || '')}</p><div class="fa">${it.seamId || it.pieceId || it.verts ? `<button data-loc="${k}">定位</button>` : ''}${it.fix ? `<button class="pri" data-fix="${k}">${esc(it.fix.label)}</button>` : ''}</div></div>`).join('') : '<p class="fok">没有发现问题：缝线长度匹配、松量足够、没有穿模。</p>'}
    <div class="fa"><button data-fx="again">重新检查</button></div>`;
  el.querySelector('[data-fx=close]').onclick = () => { el.hidden = true; };
  el.querySelector('[data-fx=again]').onclick = () => runFitCheck(true);
  el.querySelectorAll('[data-loc]').forEach(b => b.onclick = () => {
    const it = issues[+b.dataset.loc];
    if (it.seamId) { state.sel.seam = it.seamId.replace(/~m$/, ''); const sm = state.seams.find(x => x.id === state.sel.seam); if (sm) state.sel.piece = sm.b.piece; }
    if (it.pieceId) state.sel.piece = it.pieceId;
    editor.render(); renderPanel();
    let verts = it.verts;
    if (!verts && it.seamId && G) { const si = G.seamInfo.find(x => x.seam.id === it.seamId); if (si) verts = [...si.A.verts, ...si.B.verts]; }
    if (!verts && it.pieceId && G) { const I = G.instances.find(x => x.piece.id === it.pieceId); if (I) verts = Array.from({ length: Math.min(I.nV, 400) }, (_, k) => I.v0 + Math.floor(k * I.nV / Math.min(I.nV, 400))); }
    viewer.highlight(verts);
    toast('已在 2D 纸样和 3D 上标出位置（红点）');
  });
  el.querySelectorAll('[data-fix]').forEach(b => b.onclick = () => applyFix(issues[+b.dataset.fix]));
}
function applyFix(it) {
  const f = it.fix; if (!f) return;
  if (f.kind === 'param') { api.setParam(f.key, (state.params[f.key] || 0) + f.delta, true); renderPanel(); }
  else if (f.kind === 'edge') { const pc = pieceById(f.piece); if (pc && fixEdge(pc, f.from, f.to, f.target)) { rebuild(true); commit('修正缝边'); refreshAll(); } }
  else if (f.kind === 'cap') { const pc = pieceById(f.piece); if (pc && fixCap(pc, state.seams, f.target)) { rebuild(true); commit('修正袖山'); refreshAll(); } }
  else if (f.kind === 'scale') api.scalePiece(f.piece, f.sx, 1);
  else if (f.kind === 'layer') { const pc = pieceById(f.piece); if (pc) { pc.layer = (pc.layer || 0) + 1; rebuild(false); commit('叠放层级'); refreshAll(); } }
  else if (f.kind === 'resew') { redress(); }
  checkedG = null;
  toast('已修正：重新垂坠后会自动复查');
  runFitCheck(true);
}

let last = performance.now(), idle = 0;
/** 2D 打版区放大更快、更跟手：只改缩放的操作手感，纸样显示和数据都不动 */
function speedUpZoom(ed) {
  let raf = 0;
  const flush = () => { raf = 0; ed.render(); };
  const apply = (X, Y, k) => {
    const v = ed.view, s0 = v.s, s1 = Math.max(0.4, Math.min(40, s0 * k));
    v.tx = X - (X - v.tx) * s1 / s0; v.ty = Y - (Y - v.ty) * s1 / s0; v.s = s1;
    if (!raf) raf = requestAnimationFrame(flush);   // 每帧最多重画一次，不会越缩越卡
  };
  // 双指捏合（手机 / iPad）：手指张开多少，放大得更多一些
  ed.zoomAt = (X, Y, k) => apply(X, Y, Math.pow(k, 1.8));
  // 滚轮 / 触控板：在编辑器自己的处理之前接管
  ed.svg.addEventListener('wheel', e => {
    e.preventDefault(); e.stopImmediatePropagation();
    ed.userView = true;
    const [X, Y] = ed.evXY(e);
    let dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
    // 触控板捏合会带 ctrlKey，数值很小，放大系数要大得多；鼠标滚轮一格约放大 35%
    const k = e.ctrlKey ? Math.exp(-dy * 0.03) : Math.exp(-Math.sign(dy) * Math.min(Math.abs(dy), 200) * 0.003);
    apply(X, Y, k);
  }, { passive: false, capture: true });
}
function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (document.getElementById('drapeWB')) { requestAnimationFrame(tick); return; } // 立裁工作台打开时，工作室暂停
  let moved = false;
  if (G && !paused && !document.hidden && !G.sim.settled) {
    const t0 = performance.now();
    if (G.sim.step(1 / 60)) { viewer.update(); moved = true; }
    stepMs = stepMs * 0.9 + (performance.now() - t0) * 0.1;
  }
  if (G && G.sim.settled && G.sim.sewDone && checkedG !== G) { checkedG = G; runFitCheck(); if (afterSettleCb) { const cb = afterSettleCb; afterSettleCb = null; setTimeout(cb, 400); } }
  const badge = $('#simBadge'), st = statusText();
  if (badge.textContent !== st) { badge.textContent = st; badge.className = 'badge ' + (st === '已静止' ? 'ok' : st.endsWith('…') ? 'run' : ''); }
  idle = moved || viewer.controls.autoRotate || viewer._interacting ? 0 : idle + 1;
  if (!document.hidden && !mapOpen && (idle < 120 || idle % 4 === 0)) viewer.render(dt);
  requestAnimationFrame(tick);
}

function bindUI() {
  viewer.controls.addEventListener('start', () => viewer._interacting = true);
  viewer.controls.addEventListener('end', () => viewer._interacting = false);
  $('#bUndo').onclick = () => undo();
  $('#bRedo').onclick = () => redo();
  on('doc', () => {
    const bodyChanged = JSON.stringify(body.M) !== JSON.stringify(state.M) || body.gender !== state.gender;
    if (bodyChanged) { rebuildBody(); viewer.frame(); }
    mats.forEach(m => m.dispose()); mats.clear();
    rebuild(!bodyChanged); refreshAll();
  });
  on('history', updateUndo);
  document.querySelectorAll('#unitSeg button').forEach(b => b.onclick = () => {
    state.unit = b.dataset.u; setUnit(b.dataset.u);
    document.querySelectorAll('#unitSeg button').forEach(x => x.classList.toggle('on', x === b));
    if (!state.exp.touched) { state.exp.sa = state.unit === 'in' ? 0.9525 : 1; state.exp.hem = state.exp.sa; }
    refreshAll();
  });
  document.querySelectorAll('#unitSeg button').forEach(x => x.classList.toggle('on', x.dataset.u === state.unit));
  document.querySelectorAll('#tools [data-tool]').forEach(b => b.onclick = () => setTool(b.dataset.tool));
  $('#optSA').onchange = e => { state.showSA = e.target.checked; editor.render(); };
  $('#optSym').onchange = e => { state.symEdit = e.target.checked; };
  $('#bFit2d').onclick = () => editor.fit();
  $('#bSew').onclick = () => { state.flags = { ...(state.flags || {}), sewed: true }; rebuild(false); toast('重新摆放衣片并缝合…'); if (state.view === 'flat') setView('3d'); };
  $('#bExport').onclick = () => { openExport($('#dlgExport'), { ...api, onExported: () => { state.flags = { ...(state.flags || {}), exported: true }; } }); addContentPrint($('#dlgExport'), { download }); };
  $('#bImport').onclick = () => openImporter($('#dlgImport'), { toast, addImported });
  $('#bMore').onclick = e => { e.stopPropagation(); $('#moreMenu').hidden = !$('#moreMenu').hidden; };
  document.addEventListener('click', () => $('#moreMenu').hidden = true);
  $('#bSave').onclick = () => download(`couture-atelier-${state.garmentId}.json`, new Blob([projectJSON()], { type: 'application/json' }), toast);
  $('#bLoad').onclick = () => $('#fileProj').click();
  $('#fileProj').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { loadProject(await f.text()); setUnit(state.unit); rebuildBody(); rebuild(false); resetHistory(); editor.fit(); viewer.frame(); refreshAll(); toast('工程已打开'); }
    catch (err) { toast('打开失败：' + err.message); }
    e.target.value = '';
  };
  $('#bNew').onclick = () => { newGarment(state.garmentId); setGarmentFabricDefault(state.garmentId); state.edgeTrims = { lace: false, cuffLace: false, pearls: false, belt: false }; rebuild(false); editor.fit(); commit('重置'); refreshAll(); };
  // 3D 视图控制
  $('#bRotate').onclick = () => { const on = !viewer.controls.autoRotate; viewer.setAutoRotate(on); $('#bRotate').classList.toggle('on', on); };
  document.querySelectorAll('[data-ang]').forEach(b => b.onclick = () => { viewer.setView(+b.dataset.ang); $('#rotRange').value = +b.dataset.ang > 180 ? +b.dataset.ang - 360 : +b.dataset.ang; });
  $('#rotRange').oninput = e => viewer.setView(+e.target.value);
  $('#bPhoto').onclick = () => photoFromStudio();
  // ---- 手机横屏：左侧面板是抽屉 ----
  const setDrawer = on => { $('#app').classList.toggle('drawer', on); };
  $('#bSide').onclick = () => setDrawer(!$('#app').classList.contains('drawer'));
  $('#sideBack').onclick = () => setDrawer(false);
  const openSideTab = t => { if (sideIsDrawer()) setDrawer(true); else if (document.querySelector('#app[data-m]') && getComputedStyle($('#mobnav')).display !== 'none') document.querySelector('#mobnav [data-m="side"]')?.click(); showTab(t); };
  window.__openSideTab = openSideTab;
  // ---- 手机竖屏：提示转成横屏，可以选择继续竖屏 ----
  try { if (sessionStorage.getItem('atelier.portraitOk')) document.documentElement.classList.add('portrait-ok'); } catch (_) {}
  $('#rotateOk').onclick = () => { document.documentElement.classList.add('portrait-ok'); try { sessionStorage.setItem('atelier.portraitOk', '1'); } catch (_) {} };
  // ---- 顶栏放不下的按钮也能从「⋯」菜单进入 ----
  $('#mVault').onclick = () => openVault();
  // 音效开关（⋯ 菜单）
  const sndBtn = $('#mSound'); const sndLabel = () => { sndBtn.textContent = sfx.soundOn() ? '音效：开' : '音效：关'; };
  sndLabel(); sndBtn.onclick = () => { sfx.setSound(!sfx.soundOn()); sndLabel(); if (sfx.soundOn()) sfx.pin(); };
  document.addEventListener('change', e => { if (e.target.matches && e.target.matches('input[type=checkbox]') && e.target.checked) sfx.pin(); }, true);
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('button.pri, .tabs button, .seg button'); if (b && !b.closest('.mg')) sfx.tap(); }, true);
  $('#bSew').addEventListener('click', () => sfx.sew(8, 0.08));
  $('#mImport').onclick = () => $('#bImport').click();
  $('#mExport').onclick = () => $('#bExport').click();
  $('#mShop').onclick = () => openShop();
  // ---- 立裁工作台 · 放码 · 工艺单 ----
  const extra = {
    dlg, closeDlg, toast, openVault: () => openVault(), putVault, getBody: () => body, loadJsPDF, download,
    snapshot: () => viewer.snapshot(200),
    vaultLoad: (v, g) => api.vaultLoad(v, g),
    async shots() { // 正面、背面各一张
      const cam = viewer.camera.position.clone(), tg = viewer.controls.target.clone(), out = [];
      try { viewer.frame(); for (const a of [0, 180]) { viewer.setView(a); out.push(viewer.snapshot(720)); } }
      finally { viewer.camera.position.copy(cam); viewer.controls.target.copy(tg); viewer.controls.update(); }
      return out;
    },
  };
  extra.studioPieces = () => state.pieces;
  extra.onLessonDone = id => markLesson(id);
  initPractice({ dlg, closeDlg, toast, openDrapeLesson: id => goDrape({ lesson: id }) });
  $('#mPractice').onclick = () => { if (mapOpen) closeMap(); openPractice(); };
  const goDrape = (o = {}) => { if (mapOpen) closeMap(); closeDlg(); return openDrape(extra, o); };
  window.__goDrape = goDrape;
  setDrapeOpener(id => goDrape({ projectId: id }));
  $('#bDrape').onclick = () => goDrape(); $('#mDrape').onclick = () => goDrape();
  $('#mGrade').onclick = () => { if (!state.pieces.length) { toast('还没有纸样可以放码'); return; } openGrading(extra); };
  $('#mTech').onclick = () => { if (!state.pieces.length) { toast('还没有纸样'); return; } openTechPack(extra); };
  // 触屏：首次提示长按抓布料
  if (isTouch) setTimeout(() => { try { if (!localStorage.getItem('atelier.touchHint')) { localStorage.setItem('atelier.touchHint', '1'); toast('3D 里单指旋转、双指缩放；在衣服上长按就能抓起布料拖动'); } } catch (_) {} }, 2500);
  initGlossary({ ...api, showTab: openSideTab, toast, openShop, openCity, openStation });
  initVault({ ...api, toast });
  $('#bVault').onclick = () => openVault();
  $('#bRedress').onclick = () => redress('已按当前纸样重新穿上（纸样没有改动）');
  { let on = true; try { on = localStorage.getItem('atelier.drag') !== '0'; } catch (_) {}
    viewer.setDragMode(on); $('#bDrag').classList.toggle('on', on); }
  $('#bDrag').onclick = () => { const on = !viewer.dragMode; viewer.setDragMode(on); $('#bDrag').classList.toggle('on', on); try { localStorage.setItem('atelier.drag', on ? '1' : '0'); } catch (_) {}
    toast(on ? '已开启：在衣服上按住左键拖动布料；空白处或右键拖动旋转，Ctrl + 左键平移' : '已关闭拖布料：左键在哪里拖都是旋转视角'); };
  viewer.onDragEnd = () => { checkedG = null; };
  viewer.onDragStart = () => { try { if (!localStorage.getItem('atelier.dragHint')) { localStorage.setItem('atelier.dragHint', '1'); toast('正在拖布料。想旋转视角：在空白处拖，或用右键拖'); } } catch (_) {} };
  $('#bCheck').onclick = () => { const p = $('#fitPanel'); p.hidden = !p.hidden; if (!p.hidden) runFitCheck(true); };
  $('#bResetView').onclick = () => { viewer.frame(); viewer.setView(20); $('#rotRange').value = 20; };
  // 移动端
  document.querySelectorAll('#mobnav button').forEach(b => b.onclick = () => {
    $('#app').dataset.m = b.dataset.m;
    document.querySelectorAll('#mobnav button').forEach(x => x.classList.toggle('on', x === b));
    requestAnimationFrame(() => { viewer.resize(); if (b.dataset.m === '2d') editor.fit(); });
  });
  $('#app').dataset.m = '3d';
  // 左右窗格拖动调宽
  const app = $('#app');
  let lay = {}; try { lay = JSON.parse(localStorage.getItem('atelier.layout') || '{}'); } catch (e) { /* 忽略 */ }
  const applyLay = () => { if (lay.side) app.style.setProperty('--wSide', lay.side + 'px'); else app.style.removeProperty('--wSide'); if (lay.w3d) app.style.setProperty('--w3d', lay.w3d + 'px'); else app.style.removeProperty('--w3d'); };
  applyLay();
  for (const [id, key] of [['#split1', 'side'], ['#split2', 'w3d']]) {
    const sp = $(id); let on = false;
    sp.addEventListener('pointerdown', e => { on = true; sp.setPointerCapture(e.pointerId); sp.classList.add('on'); });
    sp.addEventListener('pointermove', e => {
      if (!on) return; const r = app.getBoundingClientRect();
      if (key === 'side') lay.side = Math.round(Math.max(220, Math.min(560, e.clientX - r.left)));
      else { const side = $('#side').getBoundingClientRect().width; lay.w3d = Math.round(Math.max(260, Math.min(r.width - side - 240, r.right - e.clientX))); }
      applyLay();
    });
    sp.addEventListener('pointerup', () => { on = false; sp.classList.remove('on'); try { localStorage.setItem('atelier.layout', JSON.stringify(lay)); } catch (e) { /* 忽略 */ } editor.fit(); });
    sp.addEventListener('dblclick', () => { delete lay[key]; applyLay(); try { localStorage.setItem('atelier.layout', JSON.stringify(lay)); } catch (e) { /* 忽略 */ } editor.fit(); });
  }
  // Esc：从最上层开始，每按一次关掉一层（名词卡片 → 菜单 → 检查面板 → 导入/导出 → 弹窗 → 摄影棚 → 走秀结果 → 小镇）
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const vis = sel => { const x = document.querySelector(sel); return x && !x.hidden; };
    const done = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (vis('#gloss')) { document.getElementById('gloss').hidden = true; return done(); }
    if ($('#app').classList.contains('drawer')) { $('#app').classList.remove('drawer'); return done(); }
    if (vis('#moreMenu')) { $('#moreMenu').hidden = true; return done(); }
    if (vis('#dlgImport')) { $('#dlgImport .x')?.click(); return done(); }
    if (vis('#dlgExport')) { $('#dlgExport .x')?.click(); return done(); }
    if (vis('#dlgGame')) { closeDlg(); return done(); }
    if (vis('#fitPanel')) { $('#fitPanel').hidden = true; return done(); }
    if (photoOpen()) { leavePhoto(); return done(); }
    if (endRunway()) return done();
    if (vis('#map')) { closeMap(); return done(); }
  }, true);
  // 键盘
  const keyTools = { v: 'select', p: 'point', d: 'draw', s: 'dart', w: 'seam', t: 'trim', m: 'measure' };
  document.addEventListener('keydown', e => {
    const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || '') || !$('#dlgImport').hidden || !$('#dlgExport').hidden;
    if (typing) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
    if (editor.key(e)) { e.preventDefault(); return; }
    if (!e.ctrlKey && !e.metaKey && !e.altKey && keyTools[e.key.toLowerCase()]) setTool(keyTools[e.key.toLowerCase()]);
  });
  document.addEventListener('keyup', e => editor.key(e));
}
function setView(v) {
  if (v === 'flat') v = '3d'; // 2D 平铺已并入中间的纸样窗口
  state.view = v;
  viewer.setFlat(v === 'flat');
}

boot();
// 作为独立网站打开时启用离线缓存（在 Claude 预览或本地文件中不启用）
if ('serviceWorker' in navigator && location.protocol === 'https:' && window.top === window && !/claude\.ai|claudeusercontent/.test(location.hostname)) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
  // 网站更新后，开着的页面还是旧版：隔一会儿看一下 version.json，有新版就在左下角提示刷新
  const BUILD = '2026-12-17d';
  let shown = false;
  const check = () => {
    if (shown || document.hidden) return;
    fetch('./version.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(v => {
      if (!v || !v.build || v.build === BUILD || shown) return;
      shown = true;
      const b = document.createElement('button'); b.className = 'updbar'; b.innerHTML = '裁梦工坊有新版本 · <b>点这里刷新</b>';
      b.onclick = () => location.reload(); document.body.appendChild(b);
    }).catch(() => {});
  };
  setInterval(check, 10 * 60 * 1000); document.addEventListener('visibilitychange', check); setTimeout(check, 15000);
}

// 顶栏自适应：纽扣数变多、等级名变长、窗口变窄时，次要按钮依次收进「⋯」菜单，按钮文字永不折行
function fitTopbar() {
  const top = document.querySelector('header.top'); if (!top) return;
  const LV = ['fit1', 'fit2', 'fit3', 'fit4', 'fit5'];
  let busy = false;
  const fit = () => {
    if (busy) return; busy = true;
    top.classList.remove(...LV);
    for (let i = 0; i <= LV.length && top.scrollWidth > top.clientWidth + 1; i++) if (i < LV.length) top.classList.add(LV[i]);
    busy = false;
  };
  let raf = 0; const soon = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(fit); };
  new ResizeObserver(soon).observe(top);
  const hud = top.querySelector('.hud'); if (hud) new MutationObserver(soon).observe(hud, { childList: true, subtree: true, characterData: true });
  addEventListener('resize', soon); if (document.fonts) document.fonts.ready.then(soon);
  fit();
}
