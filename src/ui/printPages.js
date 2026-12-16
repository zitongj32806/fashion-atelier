// 「只打印有纸样的页」：在生成打版图对话框里加一块。
// 打版图本身完全不改：仍然调用原来的 sheetToTiledPDF 生成每页内容（A1、A2…每个编号一页），
// 只是把没有任何纸样内容的空白页、以及（可选）拼接示意首页从文件里拿掉，再直接打印或下载。
import { state } from '../core/store.js';
import { buildSheet } from '../export/layout.js';
import { sheetToTiledPDF, PAPERS } from '../export/render.js';
import { getGarment } from '../patterns/blocks.js';
import { getFabric } from '../render/fabrics.js';

// 和生成打版图对话框完全相同的排料（同样的参数、同样挑「页数最少」的宽度）→ 得到同一张打版图
function sheetLikeDialog() {
  const E = state.exp, g = getGarment(state.garmentId), fab = getFabric(state.fabric.id);
  const opts = { fold: E.fold !== false, mode: E.mode, sa: E.sa, hem: E.hem, paper: E.paper, overlap: E.overlap, garmentName: g.zh, garmentEn: g.en, sizeId: state.sizeId === 'custom' ? '自定义' : state.sizeId, fabricName: fab.zh, fabricEn: fab.en };
  const pagesFor = sh => { const [pw, ph] = PAPERS[opts.paper]; const aw = pw - 2, ah = ph - 2; return Math.ceil((sh.W - opts.overlap) / (aw - opts.overlap)) * Math.ceil((sh.H - opts.overlap) / (ah - opts.overlap)); };
  let best = null;
  for (const w of [60, 80, 100, 120, 140, 160, 180, 200, 240]) {
    const sh = buildSheet(state.pieces, state.seams, { ...opts, sheetW: w }), n = pagesFor(sh);
    if (!best || n < best.n || (n === best.n && sh.W * sh.H < best.sh.W * best.sh.H)) best = { sh, n };
  }
  return { sheet: best.sh, paper: opts.paper, overlap: opts.overlap };
}

/** 分页网格：和 sheetToTiledPDF 里的算法一模一样 */
export function tileGrid(sheet, paper, overlap) {
  const [pw, ph] = PAPERS[paper] || PAPERS.A4, m = 1.0, aw = pw - 2 * m, ah = ph - 2 * m, sx = aw - overlap, sy = ah - overlap;
  const cols = Math.max(1, Math.ceil((sheet.W - overlap) / sx)), rows = Math.max(1, Math.ceil((sheet.H - overlap) / sy));
  return { cols, rows, sx, sy, aw, ah, label: (r, c) => String.fromCharCode(65 + (r % 26)) + (c + 1) };
}

// 线段落在矩形里的长度（Liang–Barsky 裁剪）
function segIn(x1, y1, x2, y2, R) {
  let t0 = 0, t1 = 1; const dx = x2 - x1, dy = y2 - y1;
  for (const [p, q] of [[-dx, x1 - R.x0], [dx, R.x1 - x1], [-dy, y1 - R.y0], [dy, R.y1 - y1]]) {
    if (p === 0) { if (q < 0) return 0; continue; }
    const t = q / p; if (p < 0) { if (t > t1) return 0; if (t > t0) t0 = t; } else { if (t < t0) return 0; if (t < t1) t1 = t; }
  }
  return Math.max(0, t1 - t0) * Math.hypot(dx, dy);
}
// 浅灰色的尺寸引线、辅助线单独出现在一页上时不算纸样
const luma = c => { if (!c || c === 'none') return 255; let m = /^#([0-9a-f]{3})$/i.exec(c), r, g, b; if (m) [r, g, b] = [...m[1]].map(h => parseInt(h + h, 16)); else if ((m = /^#([0-9a-f]{6})/i.exec(c))) [r, g, b] = [0, 2, 4].map(i => parseInt(m[1].substr(i, 2), 16)); else if ((m = /rgba?\(([^)]+)\)/.exec(c))) [r, g, b] = m[1].split(',').map(Number); else return 0; return 0.299 * r + 0.587 * g + 0.114 * b; };
/** 尺寸引线（细的灰线，比如衣片外框的长宽标注线）和浅色线只是辅助，不算纸样本身 */
const guideOnly = it => it.t === 'text' ? luma(it.fill || '#222') > 165 : (luma(it.stroke || '#222') > 165 || (luma(it.stroke || '#222') > 120 && (it.w || 0.03) <= 0.025)) && luma(it.fill) > 165;
/**
 * R：本页「自己负责」的范围（去掉和左边 / 上边邻页共用的叠合条——那里的东西在邻页上已经印了）。
 * 纸样线条在 R 里出现就算这一页有纸样（哪怕只有一小截，也是别的页没有的），宁可多打一页也不能少一截线。
 */
function itemHits(it, R, D) {
  if (guideOnly(it)) return false;
  const lineOK = lenR => lenR >= 0.05;
  if (it.t === 'line') return lineOK(segIn(it.x1, it.y1, it.x2, it.y2, R));
  if (it.t === 'circle') return it.x + it.r > R.x0 && it.x - it.r < R.x1 && it.y + it.r > R.y0 && it.y - it.r < R.y1;
  if (it.t === 'text') {
    // PDF 里只印英文那一行（和原来的打版图一样，非 ASCII 字符会被去掉）；按字的实际范围（含旋转）算
    const txt = (it.en || '').replace(/[^\x20-\x7E]/g, c => (c === '″' ? '"' : c === '↔' || c === '–' ? '-' : c === '·' ? '|' : c === '×' ? 'x' : ''));
    if (!txt.trim()) return false;
    const w = txt.length * it.s * 0.46, a0 = it.anchor === 'end' ? -w : it.anchor === 'middle' ? -w / 2 : 0, th = (it.rot || 0) * Math.PI / 180, cs = Math.cos(th), sn = Math.sin(th);
    let bx0 = 1e9, bx1 = -1e9, by0 = 1e9, by1 = -1e9;
    for (const [x, y] of [[a0, -it.s * 0.75], [a0 + w, -it.s * 0.75], [a0, it.s * 0.2], [a0 + w, it.s * 0.2]]) { const X = it.x + x * cs - y * sn, Y = it.y + x * sn + y * cs; bx0 = Math.min(bx0, X); bx1 = Math.max(bx1, X); by0 = Math.min(by0, Y); by1 = Math.max(by1, Y); }
    const ox = Math.min(bx1, R.x1) - Math.max(bx0, R.x0), oy = Math.min(by1, R.y1) - Math.max(by0, R.y0);
    return ox > Math.max(0.25, (bx1 - bx0) * 0.12) && oy > 0.1;   // 字宽是估的，留 12% 余量
  }
  if (it.t === 'poly') {
    const p = it.pts; if (!p || !p.length) return false;
    let LR = 0; const n = p.length, segs = it.closed && n > 2 ? n : n - 1;
    for (let i = 0; i < segs && !lineOK(LR); i++) { const a = p[i], b = p[(i + 1) % n]; LR += segIn(a[0], a[1], b[0], b[1], R); }
    if (lineOK(LR)) return true;
    if (it.closed && it.fill && it.fill !== 'none' && luma(it.fill) < 235) { // 整页都在一个有颜色的填色图形里面（白色底板不算）
      const cx = (R.x0 + R.x1) / 2, cy = (R.y0 + R.y1) / 2; let c = false;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > cy) !== (p[j][1] > cy) && cx < (p[j][0] - p[i][0]) * (cy - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
      return c;
    }
  }
  return false;
}

/**
 * 每一页有没有纸样内容。页左边、上边的叠合条也印在左边 / 上边那一页上，
 * 所以只出现在叠合条里的东西不算——那一块在邻页上已经有了，不会丢。
 */
export function contentPages(sheet, paper, overlap) {
  const G = tileGrid(sheet, paper, overlap), pages = [];
  for (let r = 0; r < G.rows; r++) for (let c = 0; c < G.cols; c++) {
    const R = { x0: c * G.sx + (c > 0 ? overlap : 0) + 0.05, x1: c * G.sx + G.aw - 0.05, y0: r * G.sy + (r > 0 ? overlap : 0) + 0.05, y1: r * G.sy + G.ah - 0.05 };
    const has = sheet.items.some(it => itemHits(it, R));
    pages.push({ r, c, label: G.label(r, c), has, pdfPage: 2 + r * G.cols + c });
  }
  return { grid: G, pages };
}

/** 生成「只有纸样页」的 PDF：原样生成，再删掉空白页（和可选的示意首页） */
export async function buildContentPDF(sheet, paper, overlap, keepCover) {
  const doc = await sheetToTiledPDF(sheet, paper, overlap);
  const { pages } = contentPages(sheet, paper, overlap);
  const drop = pages.filter(p => !p.has).map(p => p.pdfPage);
  if (!keepCover) drop.push(1);
  drop.sort((a, b) => b - a).forEach(n => doc.deletePage(n));
  try { doc.viewerPreferences({ PrintScaling: 'None' }); } catch (e) { /* 旧版 jsPDF 没有这个也没关系 */ }
  return { doc, kept: pages.filter(p => p.has), total: pages.length };
}

const isSafari = () => /^((?!chrome|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent);

/** 直接打开打印：Chrome / Edge / Firefox 用隐藏的 iframe 弹出打印框；Safari 在新标签页打开 PDF（按 ⌘P）；在 Claude 页面里下载 */
async function printDoc(doc, name, download, msg) {
  if (window.claude && window.claude.use) { await download(name, doc.output('blob'), msg); msg('已下载。打开 PDF 后打印，记得选「实际大小 / 100%」。'); return; }
  if (isSafari()) {
    try { doc.autoPrint(); } catch (e) { /* 忽略 */ }
    const url = URL.createObjectURL(doc.output('blob')), w = window.open(url, '_blank');
    if (!w) { await download(name, doc.output('blob'), msg); msg('浏览器拦住了新窗口，已改为下载。打开后按 ⌘P 打印，选「实际大小 / 100%」。'); return; }
    msg('PDF 已在新标签页打开：按 ⌘P 打印，缩放选「100%」。');
    return;
  }
  const url = URL.createObjectURL(doc.output('blob'));
  const fr = document.createElement('iframe'); fr.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
  fr.onload = () => { setTimeout(() => { try { fr.contentWindow.focus(); fr.contentWindow.print(); msg('打印框已打开：缩放选「实际大小 / 100%」，不要选「适合页面」。'); } catch (e) { window.open(url, '_blank'); msg('PDF 已在新标签页打开，请从那里打印（选 100%）。'); } }, 300); };
  fr.src = url; document.body.appendChild(fr);
  setTimeout(() => { fr.remove(); URL.revokeObjectURL(url); }, 10 * 60 * 1000);
}

/** 在生成打版图对话框里加上「只打印有纸样的页」 */
export function addContentPrint(dlg, { download }) {
  const box = dlg.querySelector('.dlgBox'), list = box && box.querySelector('.list'); if (!list || box.querySelector('#exOnly')) return;
  const wrap = document.createElement('div'); wrap.className = 'exonly';
  wrap.innerHTML = `<h3>只打印有纸样的页</h3>
    <p class="note" id="exOnlyInfo">正在分页…</p>
    <label class="chk" style="padding:0"><input type="checkbox" id="exOnlyCover"> 第一页加上拼接示意图</label>
    <label class="chk" style="padding:0"><input type="checkbox" id="exOnlyGrid" checked> 在左边预览里显示分页</label>
    <div class="list"><button class="pri" id="exOnly">🖨 打印有纸样的页</button><button id="exOnlyDl">下载这几页的 PDF</button></div>
    <p class="note" id="exOnlyMsg"></p>`;
  list.insertAdjacentElement('afterend', wrap);
  const $ = s => box.querySelector(s), msg = t => { $('#exOnlyMsg').textContent = t; };
  let cur = null;
  const drawGrid = () => {
    const svg = box.querySelector('#exPrev svg'); if (!svg || !cur) return;
    svg.querySelectorAll('.pgGrid').forEach(n => n.remove());
    if (!$('#exOnlyGrid').checked) return;
    const { grid: G, pages } = cur.info, ns = 'http://www.w3.org/2000/svg', g = document.createElementNS(ns, 'g'); g.setAttribute('class', 'pgGrid');
    for (const p of pages) {
      const x = p.c * G.sx, y = p.r * G.sy;
      const rc = document.createElementNS(ns, 'rect'); rc.setAttribute('x', x); rc.setAttribute('y', y); rc.setAttribute('width', G.aw); rc.setAttribute('height', G.ah);
      rc.setAttribute('fill', p.has ? 'rgba(196,88,122,.06)' : 'rgba(120,120,120,.18)'); rc.setAttribute('stroke', p.has ? '#c4587a' : '#aaa'); rc.setAttribute('stroke-width', '0.12'); if (!p.has) rc.setAttribute('stroke-dasharray', '0.6 0.4');
      const tx = document.createElementNS(ns, 'text'); tx.setAttribute('x', x + 0.6); tx.setAttribute('y', y + 2.2); tx.setAttribute('font-size', '1.8'); tx.setAttribute('fill', p.has ? '#c4587a' : '#999'); tx.textContent = p.has ? p.label : p.label + ' 空白';
      g.append(rc, tx);
    }
    svg.appendChild(g);
  };
  const refresh = () => {
    try {
      const { sheet, paper, overlap } = sheetLikeDialog(), info = contentPages(sheet, paper, overlap);
      cur = { sheet, paper, overlap, info };
      // 自检：和对话框预览里的打版图应是同一张（尺寸一致）
      const vb = box.querySelector('#exPrev svg')?.getAttribute('viewBox'), same = !vb || vb === `0 0 ${sheet.W.toFixed(3)} ${sheet.H.toFixed(3)}`;
      const kept = info.pages.filter(p => p.has);
      $('#exOnlyInfo').innerHTML = same
        ? `${paper} 一共 ${info.pages.length} 页，其中 <b>${kept.length} 页有纸样</b>，${info.pages.length - kept.length} 页是空白、不打印。<br>要打印的页：${kept.map(p => p.label).join('、')}`
        : '分页和预览对不上，请关掉对话框再打开一次。';
      $('#exOnly').disabled = $('#exOnlyDl').disabled = !same || !kept.length;
      $('#exOnly').textContent = `🖨 打印有纸样的 ${kept.length} 页`;
      drawGrid();
    } catch (e) { $('#exOnlyInfo').textContent = '分页失败：' + e.message; console.error(e); }
  };
  let t = 0; const soon = () => { clearTimeout(t); t = setTimeout(refresh, 60); };
  box.addEventListener('change', soon); box.addEventListener('click', e => { if (e.target.closest('#exMode button')) soon(); });
  $('#exOnlyGrid').onchange = drawGrid;
  const make = async () => buildContentPDF(cur.sheet, cur.paper, cur.overlap, $('#exOnlyCover').checked);
  const fname = () => `${(getGarment(state.garmentId).en || 'pattern').replace(/[^A-Za-z0-9]+/g, '-')}_${(state.sizeId || 'custom').replace('/', '-')}_${state.exp.mode === 'sa' ? 'SA' : 'NET'}_${cur.paper}_${cur.info.pages.filter(p => p.has).length}pages.pdf`;
  $('#exOnly').onclick = async () => { msg('正在生成…'); try { const r = await make(); await printDoc(r.doc, fname(), download, msg); } catch (e) { msg('生成失败：' + e.message); console.error(e); } };
  $('#exOnlyDl').onclick = async () => { msg('正在生成…'); try { const r = await make(); if (await download(fname(), r.doc.output('blob'), msg)) msg(`已生成：${r.kept.length} 页（每页右上角是页号 ${r.kept.map(p => p.label).join('、')}）。打印时选「实际大小 / 100%」。`); } catch (e) { msg('生成失败：' + e.message); console.error(e); } };
  refresh();
}
