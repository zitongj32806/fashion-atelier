// 纸样仓库：保存完整纸样（衣片、缝线、配件、参数、制版体系、号型、面料），
// 下次有同类订单可直接选用提交；号型不同时弹窗选择「放码到顾客号型」或「按原样提交」。
import { dlg, closeDlg, session, renderQuest, deliver, COIN } from './hud.js';
import { GARMENTS } from '../patterns/blocks.js';
import { getFabric } from '../render/fabrics.js';
import { SYSTEMS } from '../patterns/systems.js';
import { orderType } from '../game/customers.js';
import { kindOf, KINDS } from '../game/kinds.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let X = null, drapeOpener = null;
/** 「回到立裁继续改」由 main 注入 */
export function setDrapeOpener(fn) { drapeOpener = fn; }
export function initVault(api) { X = api; refresh(); }

// ---------- IndexedDB ----------
let dbP = null;
function db() {
  if (dbP) return dbP;
  dbP = new Promise((res, rej) => {
    const r = indexedDB.open('couture-atelier', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('vault', { keyPath: 'id' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return dbP;
}
const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('vault', mode), st = t.objectStore('vault'); const q = fn(st); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); };
export let vault = [];
async function refresh() { try { vault = (await tx('readonly', s => s.getAll())) || []; vault.sort((a, b) => b.date - a.date); } catch (e) { console.warn('仓库读取失败', e); vault = []; } }

const gz = id => GARMENTS.find(g => g.id === id);
const catOf = kindOf;
const catZh = k => KINDS[k] || '';

/** 存入仓库 */
export async function storeDesign(name) {
  const cap = X.vaultCapture();
  const rec = { id: 'v' + Date.now().toString(36), date: Date.now(), name: name || cap.name, ...cap };
  try { await tx('readwrite', s => s.put(rec)); await refresh(); X.toast(`已存入纸样仓库：${rec.name}`); return rec; }
  catch (e) { console.error(e); X.toast('存入失败：浏览器存储空间不足'); return null; }
}
/** 直接存一条记录（放码、立裁生成的纸样用） */
export async function putVault(rec) { await tx('readwrite', s => s.put(rec)); await refresh(); return rec; }
async function remove(id) { await tx('readwrite', s => s.delete(id)); await refresh(); }
async function rename(id, name) { const r = vault.find(v => v.id === id); if (!r) return; r.name = name; await tx('readwrite', s => s.put(r)); await refresh(); }

// ---------- 界面 ----------
let filter = 'match';
export async function openVault() {
  await refresh();
  const o = session.mode === 'studio' ? session.order : null;
  const ocat = o ? catOf(o.garment) : null;
  const list = vault.filter(v => !o || filter === 'all' || catOf(v.garmentId) === ocat);
  const card = v => {
    const g = gz(v.garmentId), f = getFabric(v.fabricId);
    const sizeOk = o && v.gender === o.gender && v.sizeId === o.sizeId;
    return `<div class="vc" data-v="${v.id}">
      <div class="vimg">${v.img ? `<img src="${v.img}" alt="">` : ''}${v.svg ? `<span class="vsvg">${v.svg}</span>` : ''}</div>
      <div class="vt"><b class="vn">${esc(v.name)}</b>
        <small>${esc(g ? g.zh : v.garmentId)} · ${esc(f.zh)} · ${v.gender === 'male' ? '男' : '女'} ${esc(v.sizeId)} · ${esc(SYSTEMS.find(s => s.id === v.system)?.short || '')}${v.graded ? ' · 放码' : v.draped ? ' · 立裁' : v.edited ? ' · 手改过' : ''}</small>
        <small>${new Date(v.date).toLocaleDateString('zh-CN')}${o ? (sizeOk ? ' · <span class="ok">号型一致</span>' : ' · <span class="bad">号型不同</span>') : ''}</small></div>
      <div class="va">${o ? `<button class="pri" data-vs="${v.id}">提交给 ${esc(o.name)}</button>` : ''}<button data-vo="${v.id}">打开编辑</button>${v.drapeId && drapeOpener ? `<button data-vdr="${v.drapeId}">回到立裁继续改</button>` : ''}<button data-vr="${v.id}">改名</button><button data-vd="${v.id}" class="del">删除</button></div></div>`;
  };
  const b = dlg(`<h2>纸样仓库</h2>
    <p class="note">保存的是完整纸样（衣片、缝线、配件、参数、制版体系、号型、面料）。${o ? `当前订单：<b>${esc(o.name)}</b> 要 ${esc(orderType(o).checks[0]?.zh || '')}，号型 ${esc(o.sizeId)}。` : ''}</p>
    <div class="vbar"><button class="pri" id="vSave">把当前作品存进仓库</button>${o ? `<span class="seg"><button data-vf="match" class="${filter === 'match' ? 'on' : ''}">只看同类（${esc(catZh(ocat))}）</button><button data-vf="all" class="${filter === 'all' ? 'on' : ''}">全部</button></span>` : ''}<small>${vault.length} 件</small></div>
    <div class="vlist">${list.map(card).join('') || `<p class="note">${vault.length ? '仓库里没有同类款式，切到「全部」看看。' : '仓库还是空的。做好一件之后点上面的按钮存进来，下次同类订单就能直接用。'}</p>`}</div>`, true);
  b.querySelector('#vSave').onclick = async () => { const n = prompt('给这份纸样起个名字', X.vaultCapture().name); if (n === null) return; await storeDesign(n.trim() || undefined); openVault(); };
  b.querySelectorAll('[data-vf]').forEach(x => x.onclick = () => { filter = x.dataset.vf; openVault(); });
  b.querySelectorAll('[data-vo]').forEach(x => x.onclick = () => { const v = vault.find(q => q.id === x.dataset.vo); closeDlg(); X.vaultLoad(v, null); X.toast(`已打开：${v.name}`); });
  b.querySelectorAll('[data-vdr]').forEach(x => x.onclick = () => { closeDlg(); drapeOpener(x.dataset.vdr); });
  b.querySelectorAll('[data-vr]').forEach(x => x.onclick = async () => { const v = vault.find(q => q.id === x.dataset.vr); const n = prompt('新名字', v.name); if (n && n.trim()) { await rename(v.id, n.trim()); openVault(); } });
  b.querySelectorAll('[data-vd]').forEach(x => x.onclick = async () => {
    if (x.dataset.sure) { await remove(x.dataset.vd); openVault(); return; }
    x.dataset.sure = '1'; x.textContent = '确定删除？'; x.classList.add('warn');
    setTimeout(() => { if (x.isConnected) { delete x.dataset.sure; x.textContent = '删除'; x.classList.remove('warn'); } }, 3000);
  });
  b.querySelectorAll('[data-vs]').forEach(x => x.onclick = () => submit(vault.find(q => q.id === x.dataset.vs)));
}

/** 从仓库提交到当前订单 */
function submit(v) {
  const o = session.order; if (!o || !v) return;
  const go = grade => {
    closeDlg();
    X.vaultLoad(v, grade);
    X.toast(grade ? '放码完成，正在缝合；衣服静止后自动交付…' : '正在缝合；衣服静止后自动交付…');
    X.afterSettle(() => { if (session.order === o) deliver(); });
  };
  if (v.gender === o.gender && v.sizeId === o.sizeId) { go(null); return; }
  const sameG = v.gender === o.gender;
  const b = dlg(`<h2>号型不一致</h2>
    <p>仓库里的「${esc(v.name)}」是 <b>${v.gender === 'male' ? '男' : '女'} ${esc(v.sizeId)}</b>，${esc(o.name)} 要的是 <b>${o.gender === 'male' ? '男' : '女'} ${esc(o.sizeId)}</b>。</p>
    <div class="vchoice">
      <button class="pri" id="vGrade" ${sameG ? '' : 'disabled'}><b>放码到顾客号型</b><small>${!sameG ? '男女装不能互相放码' : v.edited ? '这份纸样手改过：按胸围 / 身高比例整体放缩，保留你的修改' : '用保存的部位参数按新号型重新自动制版（最准确）'}</small></button>
      <button id="vAsis"><b>按原样提交</b><small>不改纸样直接交付；「号型与顾客一致」这一项不得分，可能少一颗星</small></button>
    </div><div class="actions"><button id="vBack">返回仓库</button></div>`, false);
  b.querySelector('#vGrade').onclick = () => go({ gender: o.gender, sizeId: o.sizeId, mode: v.edited ? 'scale' : 'redraft' });
  b.querySelector('#vAsis').onclick = () => go(null);
  b.querySelector('#vBack').onclick = openVault;
}
