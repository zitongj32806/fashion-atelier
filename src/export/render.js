// 显示列表 → SVG 字符串 / PDF（jsPDF，A4/Letter 平铺 + 对位标记，或 1:1 整张）
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function sheetToSVG(sheet, lang = 'both') {
  const { W, H, items } = sheet;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W.toFixed(2)}cm" height="${H.toFixed(2)}cm" viewBox="0 0 ${W.toFixed(3)} ${H.toFixed(3)}">`,
    `<rect width="100%" height="100%" fill="#ffffff"/>`,
    `<g fill="none" stroke-linecap="round" stroke-linejoin="round" font-family="'PingFang SC','Noto Sans SC','Microsoft YaHei',Arial,sans-serif">`];
  for (const it of items) {
    const dash = it.dash ? ` stroke-dasharray="${it.dash.join(' ')}"` : '';
    if (it.t === 'line') out.push(`<line x1="${f(it.x1)}" y1="${f(it.y1)}" x2="${f(it.x2)}" y2="${f(it.y2)}" stroke="${it.stroke}" stroke-width="${it.w}"${dash}/>`);
    else if (it.t === 'poly') out.push(`<${it.closed ? 'polygon' : 'polyline'} points="${it.pts.map(p => f(p[0]) + ',' + f(p[1])).join(' ')}" stroke="${it.stroke}" stroke-width="${it.w}" fill="${it.fill || 'none'}"${dash}/>`);
    else if (it.t === 'circle') out.push(`<circle cx="${f(it.x)}" cy="${f(it.y)}" r="${it.r}" stroke="${it.stroke}" stroke-width="${it.w}" fill="${it.fill || 'none'}"/>`);
    else if (it.t === 'text') {
      const txt = lang === 'en' ? it.en : lang === 'zh' ? it.zh : (it.zh === it.en ? it.zh : `${it.zh}`);
      const tr = it.rot ? ` transform="rotate(${it.rot} ${f(it.x)} ${f(it.y)})"` : '';
      out.push(`<text x="${f(it.x)}" y="${f(it.y)}" font-size="${it.s}" text-anchor="${it.anchor}" fill="${it.fill}" stroke="none"${it.bold ? ' font-weight="700"' : ''}${tr}>${esc(txt)}</text>`);
    }
  }
  out.push('</g></svg>');
  return out.join('\n');
}
const f = v => (+v).toFixed(3);

let jsPDFp = null;
export function loadJsPDF() {
  if (window.jspdf) return Promise.resolve(window.jspdf.jsPDF);
  if (!jsPDFp) jsPDFp = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = new URL('../../vendor/jspdf.umd.min.js', import.meta.url).href;
    s.onload = () => res(window.jspdf.jsPDF); s.onerror = () => rej(new Error('jsPDF 加载失败'));
    document.head.appendChild(s);
  });
  return jsPDFp;
}

const PT = 28.3465; // 1 cm = 28.35 pt
function drawItems(doc, items, ox, oy) {
  for (const it of items) {
    if (it.t === 'text') {
      doc.setFontSize(it.s * PT * 0.95);
      doc.setTextColor(it.fill || '#222');
      doc.setFont('helvetica', it.bold ? 'bold' : 'normal');
      const txt = (it.en || '').replace(/[^\x20-\x7E]/g, c => (c === '″' ? '"' : c === '↔' ? '-' : c === '–' ? '-' : c === '·' ? '|' : c === '×' ? 'x' : ''));
      doc.text(txt, it.x - ox, it.y - oy, { align: it.anchor === 'start' ? 'left' : it.anchor === 'end' ? 'right' : 'center', angle: -it.rot || 0, baseline: 'alphabetic' });
      continue;
    }
    doc.setDrawColor(it.stroke || '#222');
    doc.setLineWidth(it.w || 0.03);
    doc.setLineDashPattern(it.dash || [], 0);
    if (it.t === 'line') doc.line(it.x1 - ox, it.y1 - oy, it.x2 - ox, it.y2 - oy);
    else if (it.t === 'circle') {
      if (it.fill) { doc.setFillColor(it.fill); doc.circle(it.x - ox, it.y - oy, it.r, 'FD'); } else doc.circle(it.x - ox, it.y - oy, it.r, 'S');
    } else if (it.t === 'poly') {
      const p = it.pts;
      if (p.length < 2) continue;
      const d = []; for (let i = 1; i < p.length; i++) d.push([p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]]);
      doc.lines(d, p[0][0] - ox, p[0][1] - oy, [1, 1], 'S', !!it.closed);
    }
  }
  doc.setLineDashPattern([], 0);
}

export const PAPERS = { A4: [21, 29.7], Letter: [21.59, 27.94] };

/** 平铺打印：每页带页码、拼接对位十字、叠合区；首页为拼接示意图 */
export async function sheetToTiledPDF(sheet, paper = 'A4', overlap = 1.5) {
  const JsPDF = await loadJsPDF();
  const [pw, ph] = PAPERS[paper] || PAPERS.A4;
  const m = 1.0, aw = pw - 2 * m, ah = ph - 2 * m;
  const sx = aw - overlap, sy = ah - overlap;
  const cols = Math.max(1, Math.ceil((sheet.W - overlap) / sx)), rows = Math.max(1, Math.ceil((sheet.H - overlap) / sy));
  const doc = new JsPDF({ unit: 'cm', format: paper === 'Letter' ? 'letter' : 'a4', orientation: 'portrait', compress: true });
  const label = (r, c) => String.fromCharCode(65 + (r % 26)) + (c + 1);

  // ---- 封面：拼接示意 ----
  doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.setTextColor('#3a2631');
  doc.text('Couture Atelier - Tiled pattern', m, m + 1);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor('#444');
  const lines = [
    `Paper: ${paper}, print at 100% / "Actual size" (no fit-to-page).`,
    `Pattern sheet: ${sheet.W.toFixed(1)} x ${sheet.H.toFixed(1)} cm = ${rows} rows x ${cols} columns = ${rows * cols} pages.`,
    `Overlap: ${overlap} cm. Trim each page along the grey frame on the LEFT and TOP edges,`,
    `then overlap it on its neighbour so the pink registration crosses (+) line up exactly. Tape.`,
    'Check the 10 cm and 4 in squares on page A1 with a ruler before cutting.',
  ];
  lines.forEach((t, i) => doc.text(t, m, m + 2 + i * 0.55));
  const mapW = aw, k = Math.min(mapW / sheet.W, (ah - 6) / sheet.H), my = m + 5.2;
  doc.setDrawColor('#999'); doc.setLineWidth(0.01);
  // 缩略纸样
  const tiny = sheet.items.filter(it => it.t === 'poly' && it.w >= 0.05).map(it => ({ ...it, pts: it.pts.map(p => [m + p[0] * k, my + p[1] * k]), w: 0.015 }));
  drawItems(doc, tiny, 0, 0);
  doc.setDrawColor('#c4587a'); doc.setLineWidth(0.02); doc.setTextColor('#c4587a'); doc.setFontSize(8);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    doc.rect(m + c * sx * k, my + r * sy * k, aw * k, ah * k, 'S');
    doc.text(label(r, c), m + c * sx * k + 0.15, my + r * sy * k + 0.4);
  }

  // ---- 每一页 ----
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    doc.addPage(paper === 'Letter' ? 'letter' : 'a4', 'portrait');
    const ox = c * sx - m, oy = r * sy - m; // 页面坐标 = 纸样坐标 − o
    doc.saveGraphicsState();
    doc.rect(m, m, aw, ah, null); doc.clip(); doc.discardPath();
    drawItems(doc, sheet.items, ox, oy);
    // 对位十字：位于叠合区中线，相邻两页在同一纸样坐标处都会出现
    doc.setDrawColor('#c4587a'); doc.setLineWidth(0.03); doc.setLineDashPattern([], 0);
    const xs = [], ys = [];
    for (let cc = 1; cc < cols; cc++) xs.push(cc * sx + overlap / 2);
    for (let rr = 1; rr < rows; rr++) ys.push(rr * sy + overlap / 2);
    const cross = (X, Y) => {
      const px = X - ox, py = Y - oy;
      if (px < m - 1 || px > m + aw + 1 || py < m - 1 || py > m + ah + 1) return;
      doc.circle(px, py, 0.35, 'S'); doc.line(px - 0.6, py, px + 0.6, py); doc.line(px, py - 0.6, px, py + 0.6);
    };
    const xLines = [0, ...xs, sheet.W], yLines = [0, ...ys, sheet.H];
    for (const X of xs) for (let q = 0; q < yLines.length - 1; q++) cross(X, (yLines[q] + yLines[q + 1]) / 2);
    for (const Y of ys) for (let q = 0; q < xLines.length - 1; q++) cross((xLines[q] + xLines[q + 1]) / 2, Y);
    for (const X of xs) for (const Y of ys) cross(X, Y);
    doc.restoreGraphicsState();
    // 页框、叠合区、页码
    doc.setDrawColor('#bbbbbb'); doc.setLineWidth(0.015); doc.setLineDashPattern([0.15, 0.15], 0);
    doc.rect(m, m, aw, ah, 'S');
    if (c > 0) doc.line(m + overlap, m, m + overlap, m + ah);
    if (r > 0) doc.line(m, m + overlap, m + aw, m + overlap);
    doc.setLineDashPattern([], 0);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor('#c4587a');
    doc.text(label(r, c), pw - m, m - 0.3, { align: 'right' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor('#888');
    const nb = [];
    if (r > 0) nb.push('up ' + label(r - 1, c)); if (c < cols - 1) nb.push('right ' + label(r, c + 1));
    if (r < rows - 1) nb.push('down ' + label(r + 1, c)); if (c > 0) nb.push('left ' + label(r, c - 1));
    doc.text(`Couture Atelier | page ${label(r, c)} (${r * cols + c + 2}/${rows * cols + 1}) | neighbours: ${nb.join(', ')}`, m, ph - m + 0.55);
  }
  return doc;
}

/** 1:1 整张（给打印店/绘图仪） */
export async function sheetToFullPDF(sheet) {
  const JsPDF = await loadJsPDF();
  const m = 1, w = sheet.W + 2 * m, h = sheet.H + 2 * m;
  const doc = new JsPDF({ unit: 'cm', format: [w, h], orientation: w > h ? 'landscape' : 'portrait', compress: true });
  drawItems(doc, sheet.items, -m, -m);
  return doc;
}
