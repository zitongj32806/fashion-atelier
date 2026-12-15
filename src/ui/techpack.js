// 工艺单（Tech Pack）：款式图、面辅料清单、成衣尺寸表（含放码）、裁片表、缝制工序
// 画在 A4 画布上（中文正常显示），再导出 PDF / PNG。这是一种新的导出，原来的打版图导出完全不动。
import { state } from '../core/store.js';
import { getFabric, PRINTS } from '../render/fabrics.js';
import { getTrim } from '../render/trims.js';
import { getGarment } from '../patterns/blocks.js';
import { SYSTEMS } from '../patterns/systems.js';
import { SEAM_NAMES } from '../export/layout.js';
import { profile } from '../game/progress.js';
import { sizeRange, gradeTo, garmentMeasures, lmOf, sizeLetter } from './grading.js';

const PW = 1240, PH = 1754, M = 70;           // A4 @150dpi
const INK = '#26324a', RED = '#b2322e', LINE = 'rgba(38,50,74,.35)', KRAFT = '#efe3c9';
const SERIF = '"Atelier Serif","Playfair Display",serif', SANS = '"Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif', HAND = '"Atelier Hand",cursive';
const r1 = v => (Math.round(v * 10) / 10).toFixed(1);

function areaOf(P) { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p.x * q.y - q.x * p.y; } return Math.abs(a / 2); }
function styleNo() { const d = new Date(); return `CA-${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${(state.garmentId || 'X').slice(0, 3).toUpperCase()}`; }

/** 缝制工序：按缝线种类排好先后，再加上配件、下摆、整烫、质检 */
export function sewingSteps() {
  const kinds = new Set((state.seams || []).map(s => s.kind));
  if ((state.pieces || []).some(p => (p.darts || []).length)) kinds.add('dart');
  const order = ['dart', 'cf', 'cb', 'shoulder', 'side', 'crotch', 'inseam', 'waist', 'collar', 'hood', 'sleeve', 'armhole', 'custom'];
  const sa = state.exp?.sa ?? 1, hem = state.exp?.hem ?? 3;
  const tips = {
    dart: '省尖留 1 cm 不回针，打结后熨向中心', shoulder: '后肩略吃 0.5 cm', side: '对齐腰节、臀围对位记号', cf: '对齐领口与腰节记号', cb: '留出装拉链的位置',
    waist: '上下片对位记号对齐', collar: '领中对后中，先缝后翻再压线', armhole: '袖山吃势均匀分布在肩点两侧', sleeve: '袖底缝与侧缝对齐', crotch: '裆弯段缝两道加固', inseam: '前片在上，略拉后片', hood: '帽中缝先合，再与领口对后中', custom: '按对位记号缝合',
  };
  const steps = [];
  for (const k of order) if (kinds.has(k)) steps.push({ zh: (SEAM_NAMES[k] || SEAM_NAMES.custom)[0], note: tips[k] || '' });
  const groups = new Set((state.trims || []).map(t => getTrim(t.type)?.group));
  const zip = (state.trims || []).find(t => getTrim(t.type)?.group === 'zip');
  if (zip) steps.splice(Math.min(steps.length, 2), 0, { zh: '装' + getTrim(zip.type).zh, note: zip.type === 'invisZip' ? '用隐形压脚，贴齿缝到止口' : '压脚贴齿，明线 0.6 cm' });
  if ((state.pieces || []).some(p => (p.tags || []).some(t => t.tag === 'hem'))) steps.push({ zh: '下摆卷边', note: `折边 ${r1(hem)} cm，暗缲或机缝` });
  if (groups.has('button') || groups.has('cn')) steps.push({ zh: '锁扣眼、钉扣', note: '扣眼比扣子直径大 0.3 cm' });
  if (groups.has('deco')) steps.push({ zh: '手缝装饰', note: '珠片、花饰最后手缝，避开缝份' });
  if (groups.has('pocket')) steps.splice(1, 0, { zh: '做口袋并装袋', note: '袋口加牵条' });
  steps.push({ zh: '整烫', note: '分缝熨开，按面料调温，丝类垫布' }, { zh: '质检', note: '查线头、跳线、对位、尺寸' });
  return { steps, sa, hem };
}

/** 面辅料清单 */
export function bom() {
  const f = getFabric(state.fabric.id), pr = PRINTS.find(p => p.id === state.fabric.print);
  let area = 0; for (const pc of state.pieces || []) area += areaOf(pc.pts) * (pc.pair ? 2 : 1);
  const width = 140, sa = state.exp?.sa ?? 1;
  const meters = area * 1.15 / 0.72 / width / 100; // 缝份约 +15%，排料利用率按 72%
  const rows = [{ cat: '面料', name: `${f.zh}${pr && pr.id !== 'solid' ? ' · ' + pr.zh : ''}`, spec: `${f.gsm || '—'} g/m² · 厚 ${f.thick ?? '—'} mm · 幅宽 ${width} cm`, color: state.fabric.color || f.color, qty: `${meters.toFixed(2)} m` }];
  const count = new Map();
  for (const t of state.trims || []) { if (t.inst === 'mirror') continue; count.set(t.type, (count.get(t.type) || 0) + 1); }
  for (const [type, n] of count) { const tr = getTrim(type); if (!tr) continue; rows.push({ cat: { button: '扣件', cn: '中式扣', zip: '拉链', deco: '装饰', pocket: '口袋' }[tr.group] || '辅料', name: tr.zh, spec: tr.group === 'zip' ? `长约 ${Math.round(tr.size)} cm` : tr.group === 'button' ? `直径约 ${(tr.size * 10).toFixed(0)} mm` : '', color: tr.color || state.fabric.color || f.color, qty: `${n} ${tr.group === 'zip' ? '条' : tr.group === 'pocket' ? '个' : '粒'}` }); }
  const ed = state.edgeTrims || {};
  if (ed.lace) rows.push({ cat: '花边', name: '下摆蕾丝', spec: '宽 3 cm', color: '#ffffff', qty: '按下摆围 +10%' });
  if (ed.pearls) rows.push({ cat: '装饰', name: '珍珠链', spec: '', color: '#fbf6ee', qty: '按领口长' });
  if (ed.belt) rows.push({ cat: '腰带', name: '同料腰带', spec: '', color: state.fabric.color || f.color, qty: '1 条' });
  rows.push({ cat: '缝线', name: '配色涤纶线', spec: '402 / 40s', color: state.fabric.color || f.color, qty: '1 轴' });
  if ((state.seams || []).some(s => s.kind === 'collar' || s.kind === 'waist')) rows.push({ cat: '衬', name: '有纺粘合衬', spec: '领 / 腰头 / 门襟', color: '#f6f2ea', qty: '0.3 m' });
  return { rows, meters, width, sa };
}

/** 尺寸表：当前码 + 放码 */
export function pomTable(sizeIds) {
  const cols = sizeIds.map(id => {
    const pcs = id === state.sizeId ? state.pieces : gradeTo(id).pieces;
    let lm; try { lm = lmOf(state.gender, id === 'custom' ? state.sizeId : id); } catch (e) { lm = null; }
    if (id === state.sizeId && X && X.getBody) lm = X.getBody().lm;
    return { id, m: garmentMeasures(pcs, lm) };
  });
  const keys = []; for (const c of cols) for (const r of c.m) if (!keys.some(k => k.k === r.k)) keys.push({ k: r.k, zh: r.zh });
  return { cols, keys };
}

// ---------- 画页面 ----------
function page() { const c = document.createElement('canvas'); c.width = PW; c.height = PH; const g = c.getContext('2d'); g.fillStyle = '#fffdf8'; g.fillRect(0, 0, PW, PH); return { c, g }; }
function header(g, n, total, title) {
  g.fillStyle = INK; g.font = `700 40px ${SERIF}`; g.fillText('工艺单', M, M + 30);
  g.font = `italic 20px "Playfair Display",serif`; g.fillText('Tech Pack', M + 140, M + 28);
  g.font = `16px ${SANS}`; g.textAlign = 'right';
  g.fillText(`${(profile.brand && profile.brand.name) || '裁梦工坊 Couture Atelier'}`, PW - M, M + 12);
  g.fillText(`第 ${n} / ${total} 页 · ${title}`, PW - M, M + 36); g.textAlign = 'left';
  g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(M, M + 52); g.lineTo(PW - M, M + 52); g.stroke();
}
function infoGrid(g, y, items) {
  const cw = (PW - 2 * M) / 4;
  items.forEach(([k, v], i) => {
    const x = M + (i % 4) * cw, yy = y + Math.floor(i / 4) * 56;
    g.strokeStyle = LINE; g.lineWidth = 1; g.strokeRect(x, yy, cw, 56);
    g.fillStyle = 'rgba(38,50,74,.6)'; g.font = `13px ${SANS}`; g.fillText(k, x + 10, yy + 20);
    g.fillStyle = INK; g.font = `600 18px ${SANS}`; fitText(g, v, x + 10, yy + 44, cw - 20);
  });
  return y + Math.ceil(items.length / 4) * 56;
}
function fitText(g, t, x, y, w) { t = String(t); while (g.measureText(t).width > w && t.length > 2) t = t.slice(0, -2) + '…'; g.fillText(t, x, y); }
function table(g, x, y, cols, rows, opt = {}) {
  const rh = opt.rh || 40, W = cols.reduce((a, c) => a + c.w, 0);
  g.fillStyle = KRAFT; g.fillRect(x, y, W, rh);
  g.fillStyle = INK; g.font = `600 15px ${SANS}`; let cx = x; for (const c of cols) { g.textAlign = c.align || 'left'; g.fillText(c.zh, c.align === 'right' ? cx + c.w - 10 : c.align === 'center' ? cx + c.w / 2 : cx + 10, y + rh * 0.64); cx += c.w; }
  g.textAlign = 'left';
  rows.forEach((r, i) => {
    const yy = y + rh * (i + 1);
    if (i % 2) { g.fillStyle = 'rgba(239,227,201,.35)'; g.fillRect(x, yy, W, rh); }
    let cx = x;
    for (const c of cols) {
      const v = r[c.k];
      if (c.k === 'color') { g.fillStyle = v || '#ccc'; g.fillRect(cx + 10, yy + 9, rh - 18, rh - 18); g.strokeStyle = LINE; g.strokeRect(cx + 10, yy + 9, rh - 18, rh - 18); g.fillStyle = INK; g.font = `12px ${SANS}`; g.fillText(String(v || '').toUpperCase(), cx + rh - 2, yy + rh * 0.62); }
      else { g.fillStyle = r.hl && c.hl ? RED : INK; g.font = `${r.bold || c.bold ? '600 ' : ''}15px ${SANS}`; g.textAlign = c.align || 'left'; fitText(g, v ?? '', c.align === 'right' ? cx + c.w - 10 : c.align === 'center' ? cx + c.w / 2 : cx + 10, yy + rh * 0.64, c.w - 16); g.textAlign = 'left'; }
      cx += c.w;
    }
  });
  g.strokeStyle = LINE; g.lineWidth = 1; g.strokeRect(x, y, W, rh * (rows.length + 1));
  let cx2 = x; for (const c of cols.slice(0, -1)) { cx2 += c.w; g.beginPath(); g.moveTo(cx2, y); g.lineTo(cx2, y + rh * (rows.length + 1)); g.stroke(); }
  return y + rh * (rows.length + 1);
}
function sectionTitle(g, y, zh, en) {
  g.fillStyle = INK; g.font = `700 24px ${SERIF}`; g.fillText(zh, M, y);
  const w = g.measureText(zh).width; g.font = `italic 16px "Playfair Display",serif`; g.fillStyle = 'rgba(38,50,74,.6)'; g.fillText(en, M + w + 12, y);
  return y + 16;
}
async function loadImg(src) { return new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }); }
function drawPiece(g, pc, x, y, w, h) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of pc.pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  const s = Math.min(w / (x1 - x0 || 1), h / (y1 - y0 || 1)), ox = x + (w - (x1 - x0) * s) / 2, oy = y + (h - (y1 - y0) * s) / 2;
  g.beginPath(); pc.pts.forEach((p, i) => { const X = ox + (p.x - x0) * s, Y = oy + (y1 - p.y) * s; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath();
  g.fillStyle = 'rgba(239,227,201,.6)'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke();
  // 布纹线
  const cx = ox + ((x0 + x1) / 2 - x0) * s, L = (y1 - y0) * s * 0.28; g.strokeStyle = RED; g.lineWidth = 1.2; g.beginPath(); g.moveTo(cx, oy + (y1 - y0) * s / 2 - L); g.lineTo(cx, oy + (y1 - y0) * s / 2 + L); g.stroke();
  g.beginPath(); g.moveTo(cx - 4, oy + (y1 - y0) * s / 2 - L + 7); g.lineTo(cx, oy + (y1 - y0) * s / 2 - L); g.lineTo(cx + 4, oy + (y1 - y0) * s / 2 - L + 7); g.stroke();
}

let X = null;
export async function buildPages(api, sizeIds) {
  X = api;
  const garment = getGarment(state.garmentId), fab = getFabric(state.fabric.id);
  const sys = SYSTEMS.find(s => s.id === state.system);
  const shots = api.shots ? await api.shots() : [];
  const pages = [];
  // ---- 第 1 页：款式图 + 基本信息 + 面辅料 ----
  {
    const { c, g } = page(); header(g, 1, 2, '款式与面辅料');
    let y = infoGrid(g, M + 72, [
      ['款号', styleNo()], ['款式', garment ? garment.zh : '自定义'], ['号型', `${state.gender === 'male' ? '男' : '女'} ${state.sizeId}${sizeLetter(state.gender, state.sizeId) ? ' · ' + sizeLetter(state.gender, state.sizeId) : ''}`], ['日期', new Date().toLocaleDateString('zh-CN')],
      ['制版体系', sys ? sys.zh || sys.short : '—'], ['面料', fab.zh], ['缝份 / 折边', `${r1(state.exp?.sa ?? 1)} / ${r1(state.exp?.hem ?? 3)} cm`], ['裁片数', String((state.pieces || []).reduce((a, p) => a + (p.pair ? 2 : 1), 0))],
    ]);
    y = sectionTitle(g, y + 48, '款式图', 'Front & Back');
    const bw = (PW - 2 * M - 30) / 2, bh = 640;
    for (let i = 0; i < 2; i++) {
      const x = M + i * (bw + 30);
      g.fillStyle = '#f6efe0'; g.fillRect(x, y, bw, bh); g.strokeStyle = LINE; g.strokeRect(x, y, bw, bh);
      const im = shots[i] ? await loadImg(shots[i]) : null;
      if (im) { const s = Math.min(bw / im.width, bh / im.height); g.drawImage(im, x + (bw - im.width * s) / 2, y + (bh - im.height * s) / 2, im.width * s, im.height * s); }
      g.fillStyle = INK; g.font = `600 16px ${SANS}`; g.fillText(i ? '背面 Back' : '正面 Front', x + 12, y + 26);
    }
    y += bh + 50;
    y = sectionTitle(g, y, '面辅料清单', 'Bill of Materials');
    const B = bom();
    const cw = PW - 2 * M;
    y = table(g, M, y + 6, [{ k: 'cat', zh: '类别', w: cw * 0.12 }, { k: 'name', zh: '名称', w: cw * 0.24 }, { k: 'spec', zh: '规格', w: cw * 0.30 }, { k: 'color', zh: '颜色', w: cw * 0.18 }, { k: 'qty', zh: '用量', w: cw * 0.16, align: 'right' }], B.rows.slice(0, 11));
    g.fillStyle = 'rgba(38,50,74,.6)'; g.font = `13px ${SANS}`; g.fillText(`面料用量按净样面积 +15% 缝份、排料利用率 72% 估算（幅宽 ${B.width} cm），以实际排料为准。`, M, y + 24);
    pages.push(c);
  }
  // ---- 第 2 页：尺寸表 + 裁片表 + 工序 ----
  {
    const { c, g } = page(); header(g, 2, 2, '尺寸、裁片与工序');
    let y = sectionTitle(g, M + 100, '成衣尺寸表', 'Points of Measure · cm');
    const ids = sizeIds && sizeIds.length ? sizeIds : [state.sizeId];
    const T = pomTable(ids);
    const cw = PW - 2 * M, fw = 220, tol = 110, sw = (cw - fw - tol) / ids.length;
    const cols = [{ k: 'zh', zh: '部位', w: fw, bold: true }, ...ids.map(id => ({ k: id, zh: `${sizeLetter(state.gender, id) || ''} ${id}${id === state.sizeId ? ' ★' : ''}`, w: sw, align: 'center', hl: id === state.sizeId })), { k: 'tol', zh: '公差 ±', w: tol, align: 'center' }];
    const rows = T.keys.map(k => { const r = { zh: k.zh, tol: ['bust', 'waist', 'hip', 'hem'].includes(k.k) ? '1.0' : '0.5' }; for (const col of T.cols) { const m = col.m.find(x => x.k === k.k); r[col.id] = m ? r1(m.v) : '—'; } return r; });
    y = table(g, M, y + 6, cols, rows, { rh: 38 });
    g.fillStyle = 'rgba(38,50,74,.6)'; g.font = `13px ${SANS}`; g.fillText(`★ 为当前码。尺寸由净样计算（胸围 / 腰围 / 臀围在人台对应高度量取），${ids.length > 1 ? '其余尺码来自放码。' : '在「放码」里推出其他尺码后，这里会列出整套尺寸。'}`, M, y + 22);
    y = sectionTitle(g, y + 70, '裁片表', 'Cutting List');
    const pcs = state.pieces || [];
    const n = Math.min(pcs.length, 10), cellW = (PW - 2 * M) / 5, cellH = 190;
    pcs.slice(0, 10).forEach((pc, i) => {
      const x = M + (i % 5) * cellW, yy = y + 10 + Math.floor(i / 5) * (cellH + 10);
      g.strokeStyle = LINE; g.strokeRect(x + 4, yy, cellW - 8, cellH);
      drawPiece(g, pc, x + 20, yy + 12, cellW - 40, cellH - 62);
      g.fillStyle = INK; g.font = `600 15px ${SANS}`; fitText(g, pc.zh || pc.id, x + 14, yy + cellH - 30, cellW - 28);
      g.font = `13px ${SANS}`; g.fillStyle = 'rgba(38,50,74,.7)'; fitText(g, `裁 ${pc.pair ? 2 : 1} 片${pc.symmetric && !pc.pair ? ' · 可对折' : ''} · ${fab.zh}`, x + 14, yy + cellH - 10, cellW - 28);
    });
    y += 10 + Math.ceil(n / 5) * (cellH + 10) + 30;
    y = sectionTitle(g, y + 20, '缝制工序', 'Construction');
    const S = sewingSteps();
    const steps = S.steps.slice(0, 14);
    g.font = `15px ${SANS}`;
    steps.forEach((s, i) => {
      const col = i < 7 ? 0 : 1, row = i % 7, x = M + col * (PW - 2 * M) / 2, yy = y + 22 + row * 44;
      g.fillStyle = RED; g.beginPath(); g.arc(x + 14, yy - 5, 13, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.font = `600 14px ${SANS}`; g.textAlign = 'center'; g.fillText(String(i + 1), x + 14, yy); g.textAlign = 'left';
      g.fillStyle = INK; g.font = `600 16px ${SANS}`; g.fillText(s.zh, x + 36, yy);
      const w = g.measureText(s.zh).width; g.font = `14px ${SANS}`; g.fillStyle = 'rgba(38,50,74,.75)'; fitText(g, s.note, x + 46 + w, yy, (PW - 2 * M) / 2 - w - 60);
    });
    g.fillStyle = 'rgba(38,50,74,.6)'; g.font = `13px ${SANS}`; g.fillText(`缝份 ${r1(S.sa)} cm，下摆折边 ${r1(S.hem)} cm；针距 12 针 / 3 cm。`, M, PH - M);
    pages.push(c);
  }
  return pages;
}

export async function openTechPack(api) {
  const all = sizeRange(state.gender).map(s => s.id);
  let sizes = all.filter(id => !sizeRange(state.gender).find(s => s.id === id).ext);
  if (!sizes.includes(state.sizeId)) sizes = [state.sizeId, ...sizes];
  let withGrade = true;
  const show = async () => {
    const b = api.dlg(`<h2>工艺单 <small class="en">Tech Pack</small></h2><p class="note">正在生成…</p>`, true);
    let pages;
    try { pages = await buildPages(api, withGrade ? sizes : [state.sizeId]); }
    catch (e) { console.error(e); b.querySelector('.note').textContent = '生成失败：' + e.message; return; }
    const urls = pages.map(c => c.toDataURL('image/png'));
    const b2 = api.dlg(`<h2>工艺单 <small class="en">Tech Pack</small></h2>
      <p class="note">两页 A4：款式图、面辅料、成衣尺寸表、裁片表、缝制工序。下载后可以直接打印或发给工厂。</p>
      <label class="tpopt"><input type="checkbox" id="tpGrade" ${withGrade ? 'checked' : ''}> 尺寸表里列出整套尺码（用放码推算）</label>
      <div class="tppages">${urls.map((u, i) => `<img src="${u}" alt="工艺单第 ${i + 1} 页">`).join('')}</div>
      <div class="actions"><button id="tpPNG">下载图片（PNG）</button><button id="tpPDF" class="pri">下载 PDF</button></div><p class="note" id="tpMsg"></p>`, true);
    const msg = t => { const m = b2.querySelector('#tpMsg'); if (m) m.textContent = t; };
    b2.querySelector('#tpGrade').onchange = e => { withGrade = e.target.checked; show(); };
    const base = `工艺单_${styleNo()}`;
    b2.querySelector('#tpPDF').onclick = async () => {
      msg('正在生成 PDF…');
      try {
        const jsPDF = await api.loadJsPDF();
        const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
        pages.forEach((c, i) => { if (i) doc.addPage(); doc.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, 297); });
        if (await api.download(base + '.pdf', doc.output('blob'), msg)) msg('PDF 已生成。');
      } catch (e) { msg('PDF 生成失败：' + e.message); }
    };
    b2.querySelector('#tpPNG').onclick = async () => {
      for (let i = 0; i < pages.length; i++) { const blob = await new Promise(r => pages[i].toBlob(r, 'image/png')); await api.download(`${base}_p${i + 1}.png`, blob, msg); }
      msg('图片已生成。');
    };
  };
  show();
}
