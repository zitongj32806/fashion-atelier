// 全局状态、事件总线、撤销/重做、本地自动保存
import { bumpUid } from './geom.js';

export const state = {
  unit: 'cm',
  gender: 'female',
  sizeId: '9AR',         // 默认体系是文化式，用它的尺码表（JIS 9AR）
  M: null,               // 当前人台尺寸
  garmentId: 'dress',
  system: 'bunka', formulas: [],
  params: {},
  pieces: [],
  seams: [],
  trims: [],
  edgeTrims: { lace: false, cuffLace: false, pearls: false, belt: false },
  fabric: { id: 'satin', color: null, print: 'solid', accent: '#ffffff', image: null },
  physics: { gravity: 1, gsm: 90, thick: 0.2, bend: 0.012, stretch: 1, compress: 0.12, damping: 0.015, friction: 0.25, spacing: 2.5, substeps: 12, iterations: 3, sewSpeed: 1 },
  exp: { mode: 'sa', sa: 1, hem: 1, paper: 'A4', overlap: 1.5 },
  sel: { piece: null, point: null, trim: null, seam: null },
  tool: 'select',
  trimType: 'button',
  showSA: true,
  symEdit: true,
  view: '3d',
  wardrobe: [],
};

// ---------- 事件 ----------
const subs = new Map();
export function on(ev, fn) { if (!subs.has(ev)) subs.set(ev, new Set()); subs.get(ev).add(fn); return () => subs.get(ev).delete(fn); }
export function emit(ev, data) { (subs.get(ev) || []).forEach(fn => { try { fn(data); } catch (e) { console.error(ev, e); } }); }

// ---------- 撤销 / 重做 ----------
const DOC_KEYS = ['system', 'garmentId', 'params', 'pieces', 'seams', 'trims', 'edgeTrims', 'fabric', 'gender', 'sizeId', 'M'];
const undoStack = [], redoStack = [];
const snap = () => JSON.stringify(Object.fromEntries(DOC_KEYS.map(k => [k, k === 'fabric' ? { ...state.fabric, image: null } : state[k]])));
let last = null;
export function commit(label = '') {
  const s = snap();
  if (s === last) return;
  if (last) undoStack.push(last);
  if (undoStack.length > 60) undoStack.shift();
  redoStack.length = 0;
  last = s;
  autosave();
  emit('history', label);
}
export function resetHistory() { undoStack.length = 0; redoStack.length = 0; last = snap(); emit('history'); }
function restore(s) {
  const o = JSON.parse(s);
  const img = state.fabric.image;
  Object.assign(state, o);
  state.fabric.image = img;
  last = s;
  bumpUid(state.pieces.flatMap(p => p.pts.map(q => q.id)));
  emit('doc', { restored: true });
}
export function undo() { if (!undoStack.length) return; redoStack.push(last); restore(undoStack.pop()); }
export function redo() { if (!redoStack.length) return; undoStack.push(last); restore(redoStack.pop()); }
export const canUndo = () => undoStack.length > 0, canRedo = () => redoStack.length > 0;

// ---------- 工程文件 ----------
export function projectJSON() {
  return JSON.stringify({
    app: 'couture-atelier', version: 1,
    gender: state.gender, sizeId: state.sizeId, M: state.M, unit: state.unit,
    physics: state.physics, exp: state.exp,
    ...JSON.parse(snap()),
  }, null, 1);
}
export function loadProject(text) {
  const o = JSON.parse(text);
  if (o.app !== 'couture-atelier') throw new Error('不是裁梦工坊的工程文件');
  for (const k of ['gender', 'sizeId', 'M', 'unit', 'physics', 'exp', ...DOC_KEYS]) if (o[k] !== undefined) state[k] = o[k];
  state.fabric.image = null;
  bumpUid(state.pieces.flatMap(p => p.pts.map(q => q.id)));
}

let saveTimer = 0;
function autosave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { localStorage.setItem('atelier.project', projectJSON()); } catch (e) { /* 存储不可用时忽略 */ } }, 600);
}
export function loadAutosave() {
  try { const t = localStorage.getItem('atelier.project'); if (t) { loadProject(t); return true; } } catch (e) { /* 忽略 */ }
  return false;
}
export function saveWardrobe() { try { localStorage.setItem('atelier.wardrobe', JSON.stringify(state.wardrobe.slice(-24))); } catch (e) { /* 忽略 */ } }
export function loadWardrobe() { try { state.wardrobe = JSON.parse(localStorage.getItem('atelier.wardrobe') || '[]'); } catch (e) { state.wardrobe = []; } state.wardrobe.forEach((w, i) => { if (!w.id) w.id = 'w' + (w.date || i).toString(36) + i; }); }

/** 从衣橱删除一件或多件作品 */
export function removeWardrobe(ids) { const set = new Set([].concat(ids)); state.wardrobe = state.wardrobe.filter(w => !set.has(w.id)); saveWardrobe(); }

export const pieceById = id => state.pieces.find(p => p.id === id);
