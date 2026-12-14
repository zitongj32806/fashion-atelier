// 生成打版图对话框：净版/含缝份、缝份与折边、纸张、预览与下载
import { state } from '../core/store.js';
import { toDisplay, fromDisplay, unitLabel, fmtPattern } from '../core/units.js';
import { buildSheet } from '../export/layout.js';
import { sheetToSVG, sheetToTiledPDF, sheetToFullPDF, PAPERS } from '../export/render.js';
import { getGarment } from '../patterns/blocks.js';
import { getFabric } from '../render/fabrics.js';

// 托管在 Claude 页面里时用平台的 downloads 能力；本地运行时用普通 <a download>
let dlNS;
export async function getDownloads() {
  if (dlNS !== undefined) return dlNS;
  if (!window.claude || !window.claude.use) return (dlNS = null);
  dlNS = await Promise.race([window.claude.use('downloads').catch(() => null), new Promise(r => setTimeout(() => r(null), 4000))]);
  return dlNS;
}
export async function download(name, blob, onMsg) {
  const d = await getDownloads();
  if (d) {
    try { await d.save({ filename: name, data: blob }); return true; }
    catch (e) { onMsg && onMsg(e && e.code === 'declined' ? '已取消保存' : '无法保存：' + (e && (e.message || e.code))); return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  return true;
}

function pagesFor(sheet, paper, ov) {
  const [pw, ph] = PAPERS[paper]; const aw = pw - 2, ah = ph - 2;
  return Math.ceil((sheet.W - ov) / (aw - ov)) * Math.ceil((sheet.H - ov) / (ah - ov));
}
/** 尝试不同排料宽度，选纸张最少的方案 */
function bestSheet(opts) {
  let best = null;
  for (const w of [60, 80, 100, 120, 140, 160, 180, 200, 240]) {
    const sh = buildSheet(state.pieces, state.seams, { ...opts, sheetW: w });
    const n = pagesFor(sh, opts.paper, opts.overlap);
    if (!best || n < best.n || (n === best.n && sh.W * sh.H < best.sh.W * best.sh.H)) best = { sh, n };
  }
  return best;
}

export function openExport(dlg, api) {
  const box = dlg.querySelector('.dlgBox');
  const E = state.exp, U = unitLabel();
  if (!E.touched) { E.sa = state.unit === 'in' ? 0.9525 : 1; E.hem = E.sa; }
  const g = getGarment(state.garmentId), fab = getFabric(state.fabric.id);
  const dp = v => toDisplay(v).toFixed(state.unit === 'in' ? 3 : 1);
  box.innerHTML = `<h2>生成打版图</h2>
    <p class="note">包含全部衣片的 1:1 纸样：尺寸标注、缝合顺序编号、对位刀眼、布纹方向。SVG 可在 Illustrator / Inkscape / CLO 中继续编辑；PDF 可直接打印。</p>
    <div class="dlgGrid">
      <div class="preview" id="exPrev"></div>
      <div>
        <h3 style="font:17px 'ZCOOL XiaoWei',serif;margin:0 0 6px">纸样模式</h3>
        <div class="seg" id="exMode"><button data-m="sa" class="${E.mode === 'sa' ? 'on' : ''}">含缝份</button><button data-m="net" class="${E.mode === 'net' ? 'on' : ''}">净版</button></div>
        <div class="row"><span>缝份</span><input type="number" id="exSA" step="${state.unit === 'in' ? 0.125 : 0.1}" value="${dp(E.sa)}"><output>${U}${state.unit === 'in' ? '' : ''}</output></div>
        <div class="row"><span>下摆/袖口折边</span><input type="number" id="exHem" step="${state.unit === 'in' ? 0.125 : 0.1}" value="${dp(E.hem)}"><output>${U}</output></div>
        <label class="chk" style="padding:0"><input type="checkbox" id="exFold" ${E.fold !== false ? 'checked' : ''}> 左右对称的衣片按“对折线”输出半片（省纸）</label>
        <p class="note">默认缝份 1 cm（英寸模式为 3/8″）。对折边不加缝份。</p>
        <h3 style="font:17px 'ZCOOL XiaoWei',serif;margin:12px 0 6px">打印</h3>
        <div class="row"><span>纸张</span><select id="exPaper" style="grid-column:span 2"><option value="A4" ${E.paper === 'A4' ? 'selected' : ''}>A4 (21 × 29.7 cm)</option><option value="Letter" ${E.paper === 'Letter' ? 'selected' : ''}>US Letter (8.5 × 11 in)</option></select></div>
        <div class="row"><span>拼接叠合</span><input type="number" id="exOv" step="0.5" min="0.5" max="3" value="${E.overlap}"><output>cm</output></div>
        <div class="kv" id="exInfo" style="margin:8px 0"></div>
        <div class="list">
          <button class="pri" id="exSVG">下载 SVG（矢量，1:1）</button>
          <button class="pri2" id="exPDFt">下载 PDF · 平铺打印（带对位标记）</button>
          <button id="exPDFf">下载 PDF · 1:1 整张（打印店/绘图仪）</button>
        </div>
        <p class="note" id="exMsg"></p>
      </div>
    </div>
    <div class="actions"><button id="exClose">关闭</button></div>`;
  dlg.hidden = false;
  const $ = s => box.querySelector(s);
  let cur = null;
  const opts = () => ({ fold: E.fold !== false, mode: E.mode, sa: E.sa, hem: E.hem, paper: E.paper, overlap: E.overlap, garmentName: g.zh, garmentEn: g.en, sizeId: state.sizeId === 'custom' ? '自定义' : state.sizeId, fabricName: fab.zh, fabricEn: fab.en });
  const refresh = () => {
    try {
      cur = bestSheet(opts());
      $('#exPrev').innerHTML = sheetToSVG(cur.sh);
      const svg = $('#exPrev svg'); svg.removeAttribute('width'); svg.removeAttribute('height'); svg.style.width = '100%';
      $('#exInfo').innerHTML = `<span>衣片</span><b>${state.pieces.length} 片</b><span>整张尺寸</span><b>${fmtPattern(cur.sh.W)} × ${fmtPattern(cur.sh.H)}</b><span>${E.paper} 平铺</span><b>${cur.n} 页 + 拼接示意页</b><span>缝合步骤</span><b>${state.seams.length} 条缝合线</b>`;
    } catch (e) { $('#exPrev').textContent = '生成失败：' + e.message; console.error(e); }
  };
  refresh();
  box.querySelectorAll('#exMode button').forEach(b => b.onclick = () => { E.mode = b.dataset.m; box.querySelectorAll('#exMode button').forEach(x => x.classList.toggle('on', x === b)); refresh(); });
  $('#exSA').onchange = e => { E.sa = Math.max(0, fromDisplay(+e.target.value)); E.touched = true; refresh(); };
  $('#exHem').onchange = e => { E.hem = Math.max(0, fromDisplay(+e.target.value)); E.touched = true; refresh(); };
  $('#exFold').onchange = e => { E.fold = e.target.checked; refresh(); };
  $('#exPaper').onchange = e => { E.paper = e.target.value; refresh(); };
  $('#exOv').onchange = e => { E.overlap = Math.min(3, Math.max(0.5, +e.target.value)); refresh(); };
  const base = `${g.en.replace(/[^A-Za-z0-9]+/g, '-')}_${(state.sizeId || 'custom').replace('/', '-')}_${E.mode === 'sa' ? 'SA' : 'NET'}`;
  const msg = t => { $('#exMsg').textContent = t; };
  $('#exSVG').onclick = async () => { if (await download(base + '.svg', new Blob([sheetToSVG(cur.sh)], { type: 'image/svg+xml' }), msg)) { msg('SVG 已生成。'); api.onExported && api.onExported(); } };
  $('#exPDFt').onclick = async () => { msg('正在生成 PDF…'); try { const d = await sheetToTiledPDF(cur.sh, E.paper, E.overlap); if (await download(`${base}_${E.paper}_tiled.pdf`, d.output('blob'), msg)) { api.onExported && api.onExported(); msg(`PDF 已生成：打印时选择“实际大小 / 100%”，先量首页的 10 cm 方块。`); } } catch (e) { msg('PDF 生成失败：' + e.message); } };
  $('#exPDFf').onclick = async () => { msg('正在生成 PDF…'); try { const d = await sheetToFullPDF(cur.sh); if (await download(`${base}_full.pdf`, d.output('blob'), msg)) { api.onExported && api.onExported(); msg('1:1 整张 PDF 已生成，可交给打印店或绘图仪输出。'); } } catch (e) { msg('PDF 生成失败：' + e.message); } };
  const close = () => { dlg.hidden = true; box.innerHTML = ''; };
  box.insertAdjacentHTML('afterbegin', '<button class="x" aria-label="关闭" title="关闭（Esc）">✕</button>');
  box.querySelector('.x').onclick = close;
  $('#exClose').onclick = close;
  dlg.onclick = e => { if (e.target === dlg) close(); };
}
