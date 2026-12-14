// 纸样导入：PNG/JPG 位图轮廓识别、SVG 路径解析；在对话框中手动修正后导入为衣片
import { simplifyClosed, bbox, closestEdge, polyArea } from '../core/geom.js';
import { toDisplay, fromDisplay, unitLabel } from '../core/units.js';

// ======================= 位图识别 =======================
/** Otsu 阈值 */
function otsu(gray) {
  const hist = new Array(256).fill(0);
  for (const v of gray) hist[v]++;
  const total = gray.length;
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = 0, th = 128;
  for (let i = 0; i < 256; i++) {
    wB += hist[i]; if (!wB) continue;
    const wF = total - wB; if (!wF) break;
    sumB += i * hist[i];
    const mB = sumB / wB, mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) { best = between; th = i; }
  }
  return th;
}

function dilate(mask, w, h, r) {
  if (r <= 0) return mask;
  let cur = mask;
  for (let k = 0; k < r; k++) {
    const out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      out[i] = cur[i] || (x > 0 && cur[i - 1]) || (x < w - 1 && cur[i + 1]) || (y > 0 && cur[i - w]) || (y < h - 1 && cur[i + w]) ? 1 : 0;
    }
    cur = out;
  }
  return cur;
}

/** 沿像素边界追踪外轮廓（区域在行进方向右侧） */
function traceOuter(lab, w, h, k, x0, y0) {
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h && lab[y * w + x] === k;
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  let vx = x0, vy = y0, d = 0;
  const pts = [];
  const sx = vx, sy = vy;
  for (let guard = 0; guard < w * h * 4; guard++) {
    let Lx, Ly, Rx, Ry;
    if (d === 0) { Lx = vx; Ly = vy - 1; Rx = vx; Ry = vy; }
    else if (d === 1) { Lx = vx; Ly = vy; Rx = vx - 1; Ry = vy; }
    else if (d === 2) { Lx = vx - 1; Ly = vy; Rx = vx - 1; Ry = vy - 1; }
    else { Lx = vx - 1; Ly = vy - 1; Rx = vx; Ry = vy - 1; }
    const nd = inside(Lx, Ly) ? (d + 3) % 4 : inside(Rx, Ry) ? d : (d + 1) % 4;
    if (nd !== d || !pts.length) pts.push({ x: vx, y: vy });
    d = nd;
    vx += DX[d]; vy += DY[d];
    if (vx === sx && vy === sy) break;
  }
  return pts;
}

/**
 * 识别位图中的衣片轮廓
 * @returns [{pts:[{x,y}] (像素坐标), area}]
 */
export function detectRaster(imgData, opts = {}) {
  const { width: w, height: h, data } = imgData;
  const n = w * h, gray = new Uint8Array(n);
  let transparent = 0;
  for (let i = 0; i < n; i++) {
    const a = data[i * 4 + 3];
    if (a < 128) transparent++;
    gray[i] = a < 128 ? 255 : Math.round(0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]);
  }
  const useAlpha = transparent > n * 0.05;
  // Otsu 与背景中位数取中：线稿中墨线占比很小时 Otsu 会偏低
  let th = opts.threshold;
  if (th === undefined) {
    const hist = new Uint32Array(256); for (const v of gray) hist[v]++;
    let acc = 0, med = 255; for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= n / 2) { med = i; break; } }
    th = Math.round((otsu(gray) + med) / 2);
  }
  let ink = new Uint8Array(n);
  for (let i = 0; i < n; i++) ink[i] = useAlpha ? (data[i * 4 + 3] >= 128 ? 1 : 0) : (gray[i] < th ? 1 : 0);
  const gap = opts.gap ?? 2;
  const inkD = dilate(ink, w, h, gap);
  // 从边界泛洪找“外部”
  const outside = new Uint8Array(n);
  const q = new Int32Array(n); let qh = 0, qt = 0;
  const push = i => { if (!outside[i] && !inkD[i]) { outside[i] = 1; q[qt++] = i; } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (qh < qt) {
    const i = q[qh++], x = i % w, y = (i / w) | 0;
    if (x > 0) push(i - 1); if (x < w - 1) push(i + 1); if (y > 0) push(i - w); if (y < h - 1) push(i + w);
  }
  // 外部区域回扩 gap，抵消膨胀
  const outD = dilate(outside, w, h, gap);
  // 连通域标记
  const lab = new Int32Array(n);
  let k = 0; const comps = [];
  for (let i = 0; i < n; i++) {
    if (outD[i] || lab[i]) continue;
    k++; let cnt = 0; qh = qt = 0; q[qt++] = i; lab[i] = k;
    let first = i;
    while (qh < qt) {
      const j = q[qh++]; cnt++; if (j < first) first = j;
      const x = j % w, y = (j / w) | 0;
      for (const nb of [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, y > 0 ? j - w : -1, y < h - 1 ? j + w : -1]) {
        if (nb >= 0 && !outD[nb] && !lab[nb]) { lab[nb] = k; q[qt++] = nb; }
      }
    }
    comps.push({ k, cnt, first });
  }
  const minArea = n * (opts.minArea ?? 0.004);
  const res = [];
  for (const c of comps) {
    if (c.cnt < minArea) continue;
    const x0 = c.first % w, y0 = (c.first / w) | 0;
    const raw = traceOuter(lab, w, h, c.k, x0, y0);
    const pts = simplifyClosed(raw, opts.eps ?? 1.5);
    if (pts.length >= 3) res.push({ pts, area: c.cnt });
  }
  res.sort((a, b) => b.area - a.area);
  return { contours: res, threshold: th, useAlpha };
}

// ======================= SVG 解析 =======================
const UNIT_CM = { mm: 0.1, cm: 1, in: 2.54, pt: 2.54 / 72, pc: 2.54 / 6, px: 2.54 / 96, '': 2.54 / 96 };
export function parseSVG(text, host) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const root = doc.documentElement;
  if (root.nodeName.toLowerCase() !== 'svg') throw new Error('不是有效的 SVG 文件');
  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:absolute;left:-99999px;top:0;width:10px;height:10px;overflow:hidden';
  const svg = document.importNode(root, true);
  wrap.appendChild(svg); host.appendChild(wrap);
  // 物理尺寸 → cm/用户单位
  let cmPerUnit = UNIT_CM.px, physical = false;
  const wAttr = root.getAttribute('width'), vb = (root.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
  const m = wAttr && wAttr.match(/^([\d.]+)\s*(mm|cm|in|pt|pc|px)?$/);
  if (m && vb.length === 4 && vb[2] > 0) { cmPerUnit = parseFloat(m[1]) * (UNIT_CM[m[2] || ''] ?? UNIT_CM.px) / vb[2]; physical = !!m[2] && m[2] !== 'px'; }
  else if (m && m[2]) { cmPerUnit = UNIT_CM[m[2]]; physical = m[2] !== 'px'; }
  const shapes = svg.querySelectorAll('path,polygon,polyline,rect,circle,ellipse');
  const out = [];
  for (const el of shapes) {
    let len = 0;
    try { len = el.getTotalLength(); } catch (e) { continue; }
    if (!len || !isFinite(len)) continue;
    const ctm = el.getCTM(), rc = svg.getCTM();
    const toRoot = rc && ctm ? rc.inverse().multiply(ctm) : ctm;
    const N = Math.min(1500, Math.max(60, Math.ceil(len / 2)));
    let cur = [];
    const parts = [];
    let prev = null;
    for (let i = 0; i <= N; i++) {
      const p = el.getPointAtLength(len * i / N);
      const P = toRoot ? { x: toRoot.a * p.x + toRoot.c * p.y + toRoot.e, y: toRoot.b * p.x + toRoot.d * p.y + toRoot.f } : { x: p.x, y: p.y };
      if (prev && Math.hypot(P.x - prev.x, P.y - prev.y) > len / N * 6) { parts.push(cur); cur = []; } // 子路径跳跃
      cur.push(P); prev = P;
    }
    parts.push(cur);
    for (const pts of parts) {
      if (pts.length < 6) continue;
      const b = bbox(pts);
      if (b.w * b.h < 1e-6) continue;
      out.push({ pts, area: Math.abs(polyArea(pts)) });
    }
  }
  host.removeChild(wrap);
  out.sort((a, b) => b.area - a.area);
  // 去掉重复（描边+填充同一形状）与过小的形状
  const big = out.length ? out[0].area : 0;
  const filtered = out.filter((c, i) => c.area > big * 0.01 && !out.slice(0, i).some(o => Math.abs(o.area - c.area) < c.area * 0.01));
  return { contours: filtered.map(c => ({ pts: simplifyClosed(c.pts, 0.3 / cmPerUnit) })), cmPerUnit, physical, vb };
}

// ======================= 导入对话框 =======================
export function openImporter(dlg, api) {
  const box = dlg.querySelector('.dlgBox');
  const U = unitLabel();
  box.innerHTML = `
    <h2>导入纸样</h2>
    <p class="note">支持 PNG / JPG / SVG。白底深色线条或剪影效果最佳；识别后可拖动点修正，双击边加点，选中点后按 Delete 或右键删除。</p>
    <div class="dlgGrid">
      <div class="stage" id="impStage">
        <canvas id="impCanvas"></canvas><svg id="impSvg"></svg>
        <div class="drop" id="impDrop"><div><b>拖入纸样图片或 SVG</b><br>或<br><label><input type="file" id="impFile" accept=".png,.jpg,.jpeg,.svg,image/png,image/jpeg,image/svg+xml" hidden><span class="pri" style="display:inline-block;margin-top:8px;padding:8px 14px;border-radius:9px;background:linear-gradient(135deg,#e07d9b,#a98be0);color:#fff;cursor:pointer">选择文件</span></label></div></div>
      </div>
      <div>
        <h3 style="font:17px 'ZCOOL XiaoWei',serif;margin:0 0 6px">识别参数</h3>
        <div class="row"><span>阈值</span><input type="range" id="impTh" min="10" max="245" value="128"><output id="oTh">自动</output></div>
        <div class="row"><span>闭合断线</span><input type="range" id="impGap" min="0" max="8" value="2"><output id="oGap">2 px</output></div>
        <div class="row"><span>简化程度</span><input type="range" id="impEps" min="0.5" max="6" step="0.5" value="1.5"><output id="oEps">1.5</output></div>
        <h3 style="font:17px 'ZCOOL XiaoWei',serif;margin:12px 0 6px">尺寸标定</h3>
        <div class="row2"><label><input type="radio" name="impScale" value="h" checked> 按已知高度</label><label><input type="radio" name="impScale" value="dpi"> 按分辨率 DPI</label></div>
        <div class="row" id="rowH"><span>最大衣片高</span><input type="number" id="impH" step="0.5" value="${toDisplay(60).toFixed(1)}"><output>${U}</output></div>
        <div class="row" id="rowD" hidden><span>DPI</span><input type="number" id="impDpi" step="1" value="150"><output>dpi</output></div>
        <p class="note" id="impScaleNote"></p>
        <h3 style="font:17px 'ZCOOL XiaoWei',serif;margin:12px 0 6px">识别结果</h3>
        <div class="list" id="impList"><p class="note">尚未载入文件</p></div>
      </div>
    </div>
    <div class="actions"><button id="impCancel">取消</button><button id="impRedo">重新识别</button><button class="pri" id="impOk" disabled>导入到打版</button></div>`;
  dlg.hidden = false;
  const $ = s => box.querySelector(s);
  const stage = $('#impStage'), cv = $('#impCanvas'), ov = $('#impSvg');
  let img = null, imgData = null, scaleDown = 1, kind = null, svgInfo = null;
  let contours = [], include = [], selPt = null, drag = null, view = { k: 1, ox: 0, oy: 0 }, srcW = 0, srcH = 0;

  const close = () => { dlg.hidden = true; box.innerHTML = ''; };
  box.insertAdjacentHTML('afterbegin', '<button class="x" aria-label="关闭" title="关闭（Esc）">✕</button>');
  box.querySelector('.x').onclick = close;
  $('#impCancel').onclick = close;
  dlg.onclick = e => { if (e.target === dlg) close(); };

  const cmPerPx = () => {
    if (kind === 'svg' && svgInfo && $('input[name=impScale]:checked').value === 'dpi') return svgInfo.cmPerUnit;
    if ($('input[name=impScale]:checked').value === 'dpi') return 2.54 / (+$('#impDpi').value || 150) * scaleDown;
    const big = contours.filter((c, i) => include[i]).map(c => bbox(c.pts).h);
    const hPx = Math.max(1, ...big);
    return fromDisplay(+$('#impH').value || 60) / hPx;
  };
  const updNote = () => {
    if (!contours.length) return;
    const k = cmPerPx();
    const b = bbox(contours[0].pts);
    $('#impScaleNote').textContent = `最大衣片：${toDisplay(b.w * k).toFixed(1)} × ${toDisplay(b.h * k).toFixed(1)} ${U}`;
  };
  box.querySelectorAll('input[name=impScale]').forEach(r => r.onchange = () => {
    const dpi = $('input[name=impScale]:checked').value === 'dpi';
    $('#rowH').hidden = dpi; $('#rowD').hidden = !dpi || kind === 'svg'; updNote();
  });
  $('#impH').oninput = updNote; $('#impDpi').oninput = updNote;

  const layout = () => {
    if (dlg.hidden || !box.isConnected || !$('#impList')) return;
    const W = stage.clientWidth, H = stage.clientHeight;
    cv.width = W * devicePixelRatio; cv.height = H * devicePixelRatio;
    view.k = Math.min((W - 30) / srcW, (H - 30) / srcH);
    view.ox = (W - srcW * view.k) / 2; view.oy = (H - srcH * view.k) / 2;
    const g = cv.getContext('2d'); g.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    g.clearRect(0, 0, W, H);
    g.globalAlpha = 0.55;
    if (img) g.drawImage(img, view.ox, view.oy, srcW * view.k, srcH * view.k);
    g.globalAlpha = 1;
    drawOverlay();
  };
  const SX = p => [view.ox + p.x * view.k, view.oy + p.y * view.k];
  const colors = ['#c4587a', '#7d63b8', '#3f8f83', '#c98a3a', '#4b79b5', '#a04f9c'];
  function drawOverlay() {
    const parts = [];
    contours.forEach((c, ci) => {
      const col = colors[ci % colors.length];
      parts.push(`<polygon data-c="${ci}" points="${c.pts.map(p => SX(p).join(',')).join(' ')}" fill="${include[ci] ? col + '22' : 'none'}" stroke="${col}" stroke-width="2" ${include[ci] ? '' : 'stroke-dasharray="5 4" opacity=".5"'}/>`);
      if (include[ci]) c.pts.forEach((p, pi) => { const [x, y] = SX(p); const on = selPt && selPt.c === ci && selPt.i === pi; parts.push(`<circle data-c="${ci}" data-i="${pi}" cx="${x}" cy="${y}" r="${on ? 6 : 4}" fill="${on ? col : '#fff'}" stroke="${col}" stroke-width="1.5" style="cursor:move"/>`); });
    });
    ov.innerHTML = parts.join('');
    $('#impList').innerHTML = contours.length ? contours.map((c, i) => `<label class="li"><input type="checkbox" data-inc="${i}" ${include[i] ? 'checked' : ''}><span class="dot" style="background:${colors[i % colors.length]}"></span><span class="grow">衣片 ${i + 1}</span><small>${c.pts.length} 点</small></label>`).join('') : '<p class="note">没有识别到闭合轮廓：试试调低阈值、加大“闭合断线”。</p>';
    box.querySelectorAll('[data-inc]').forEach(cb => cb.onchange = () => { include[+cb.dataset.inc] = cb.checked; drawOverlay(); updNote(); });
    $('#impOk').disabled = !include.some(Boolean);
  }
  const toSrc = e => { const r = ov.getBoundingClientRect(); return { x: (e.clientX - r.left - view.ox) / view.k, y: (e.clientY - r.top - view.oy) / view.k }; };
  ov.addEventListener('pointerdown', e => {
    const t = e.target;
    if (t.dataset.i !== undefined) { selPt = { c: +t.dataset.c, i: +t.dataset.i }; drag = selPt; ov.setPointerCapture(e.pointerId); if (e.button === 2) { delPt(); } drawOverlay(); }
  });
  ov.addEventListener('pointermove', e => { if (!drag) return; const p = toSrc(e); contours[drag.c].pts[drag.i] = p; drawOverlay(); });
  ov.addEventListener('pointerup', () => { drag = null; updNote(); });
  ov.addEventListener('contextmenu', e => e.preventDefault());
  ov.addEventListener('dblclick', e => {
    const p = toSrc(e);
    let best = null;
    contours.forEach((c, ci) => { if (!include[ci]) return; const h = closestEdge(p.x, p.y, c.pts); if (!best || h.d < best.h.d) best = { ci, h }; });
    if (best && best.h.d * view.k < 12) { contours[best.ci].pts.splice(best.h.i + 1, 0, { x: best.h.x, y: best.h.y }); drawOverlay(); }
  });
  const delPt = () => { if (!selPt) return; const c = contours[selPt.c]; if (c.pts.length > 3) c.pts.splice(selPt.i, 1); selPt = null; drawOverlay(); };
  const onKey = e => { if (dlg.hidden) { document.removeEventListener('keydown', onKey); return; } if (e.key === 'Delete' || e.key === 'Backspace') { if (document.activeElement && /INPUT/.test(document.activeElement.tagName)) return; delPt(); e.preventDefault(); } if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);

  function runDetect(auto = true) {
    if (kind === 'raster' && imgData) {
      const th = auto ? undefined : +$('#impTh').value;
      const r = detectRaster(imgData, { threshold: th, gap: +$('#impGap').value, eps: +$('#impEps').value });
      if (auto) { $('#impTh').value = r.threshold; }
      $('#oTh').textContent = r.useAlpha ? '透明度' : String(r.threshold);
      contours = r.contours.map(c => ({ pts: c.pts }));
    } else if (kind === 'svg' && svgInfo) {
      contours = svgInfo.contours.map(c => ({ pts: c.pts.map(p => ({ x: p.x - svgInfo.minX, y: p.y - svgInfo.minY })) }));
    }
    include = contours.map((c, i) => i < 8);
    selPt = null; layout(); updNote();
  }
  $('#impTh').oninput = () => { $('#oTh').textContent = $('#impTh').value; runDetect(false); };
  $('#impGap').oninput = () => { $('#oGap').textContent = $('#impGap').value + ' px'; runDetect(false); };
  $('#impEps').oninput = () => { $('#oEps').textContent = $('#impEps').value; runDetect(false); };
  $('#impRedo').onclick = () => runDetect(true);

  async function loadFile(file) {
    if (!file) return;
    $('#impDrop').hidden = true;
    try {
      if (/svg/i.test(file.type) || /\.svg$/i.test(file.name)) {
        const text = await file.text();
        const info = parseSVG(text, document.body);
        const all = info.contours.flatMap(c => c.pts);
        if (!all.length) throw new Error('SVG 中没有找到闭合形状');
        const b = bbox(all);
        info.minX = b.minX - 5; info.minY = b.minY - 5;
        srcW = b.w + 10; srcH = b.h + 10;
        svgInfo = info; kind = 'svg'; img = null;
        if (info.physical) { box.querySelector('input[value=dpi]').checked = true; $('#rowH').hidden = true; $('#rowD').hidden = true; }
        runDetect(true); // SVG 轮廓精确，无需底图
      } else {
        const url = URL.createObjectURL(file);
        const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('图片无法读取')); i.src = url; });
        const MAX = 1000;
        scaleDown = Math.max(1, Math.max(im.width, im.height) / MAX);
        srcW = Math.round(im.width / scaleDown); srcH = Math.round(im.height / scaleDown);
        const c = document.createElement('canvas'); c.width = srcW; c.height = srcH;
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, srcW, srcH); g.drawImage(im, 0, 0, srcW, srcH);
        imgData = g.getImageData(0, 0, srcW, srcH);
        // 保留透明度信息
        const c2 = document.createElement('canvas'); c2.width = srcW; c2.height = srcH; c2.getContext('2d').drawImage(im, 0, 0, srcW, srcH);
        const withAlpha = c2.getContext('2d').getImageData(0, 0, srcW, srcH);
        let tr = 0; for (let i = 3; i < withAlpha.data.length; i += 4) if (withAlpha.data[i] < 128) tr++;
        if (tr > srcW * srcH * 0.05) imgData = withAlpha;
        img = im; kind = 'raster';
        runDetect(true);
      }
    } catch (e) { api.toast('导入失败：' + e.message); $('#impDrop').hidden = false; }
  }
  $('#impFile').onchange = e => loadFile(e.target.files[0]);
  stage.addEventListener('dragover', e => { e.preventDefault(); });
  stage.addEventListener('drop', e => { e.preventDefault(); loadFile(e.dataTransfer.files[0]); });
  new ResizeObserver(() => { if (srcW) layout(); }).observe(stage);

  $('#impOk').onclick = () => {
    const k = kind === 'svg' && svgInfo && $('input[name=impScale]:checked').value === 'dpi' ? svgInfo.cmPerUnit : cmPerPx();
    const sel = contours.filter((c, i) => include[i]);
    const pieces = sel.map(c => c.pts.map(p => ({ x: p.x * k, y: -p.y * k })));
    api.addImported(pieces);
    close();
  };
  return { loadFile };
}
