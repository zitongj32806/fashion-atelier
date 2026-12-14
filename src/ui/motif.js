// 「打版台」母题：纽扣货币、软尺经验条、珠针、印章、剪刀、划粉勾
// 面值：珍珠扣 = 100，牛角扣 = 10，贝壳扣 = 1（内部仍是一个整数，只是换一种方式显示）

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const DENOMS = [
  { id: 'pearl', zh: '珍珠扣', v: 100 },
  { id: 'horn', zh: '牛角扣', v: 10 },
  { id: 'shell', zh: '贝壳扣', v: 1 },
];
/** 单个纽扣图标 */
export const btnIcon = id => `<i class="bi ${id}" aria-hidden="true"></i>`;
/** 默认的“钱”图标：贝壳扣 */
export const COIN = btnIcon('shell');

/** 把一个金额拆成纽扣：1250 → 珍珠扣×12 牛角扣×5 */
export function split(n) {
  n = Math.max(0, Math.round(Math.abs(n)));
  const out = [];
  for (const d of DENOMS) { const k = Math.floor(n / d.v); n -= k * d.v; if (k) out.push([d, k]); }
  return out.length ? out : [[DENOMS[2], 0]];
}
/** 文本说法（给提示、读屏用） */
export function moneyText(n) {
  return split(n).map(([d, k]) => `${d.zh}×${k}`).join(' ');
}
/** 货币显示：一组纽扣 + 数量。sign = '+' 时用于奖励 */
export function money(n, sign = '') {
  const v = Math.round(+n || 0);
  return `<span class="money" title="价值 ${v}（${moneyText(v)}）" aria-label="${sign}${moneyText(v)}">${sign ? `<span class="msign">${sign}</span>` : ''}${split(v).map(([d, k]) => `<span class="mu">${btnIcon(d.id)}<b>${k}</b></span>`).join('')}</span>`;
}

/** 软尺经验条：本级进度换算成 0–150 cm */
export function tape(L) {
  const cm = Math.round((L.pct || 0) * 150);
  return `<span class="lvname">Lv.${L.n} ${esc(L.zh)}</span><span class="tape" style="--p:${(cm / 150 * 100).toFixed(1)}%"><i></i><b>${L.next ? `${cm} / 150 cm` : '满级'}</b></span>`;
}

/** 珠针（确认 / 完成） */
export const PIN = '<svg class="pin" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20 L15 9" stroke="#8f96a3" stroke-width="1.6" stroke-linecap="round"/><circle cx="16.5" cy="7.5" r="4.2" fill="#b2322e"/><circle cx="15.3" cy="6.2" r="1.3" fill="#fff" opacity=".7"/></svg>';

/** 划粉勾 */
export const CHALK_TICK = '<svg class="chalktick" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13 C6 14 8 16 9.5 19 C12 12 16 7 21 4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** 裁缝铺印章：圆章，文字可换（如“完成”“急”“优”） */
export function stamp(text, sub = '裁梦工坊', cls = '') {
  return `<span class="stamp ${cls}" aria-label="${esc(text)}"><svg viewBox="0 0 100 100" aria-hidden="true">
    <defs><path id="stArc" d="M18 50 A32 32 0 1 1 82 50"/></defs>
    <circle cx="50" cy="50" r="45" fill="none" stroke="currentColor" stroke-width="4"/>
    <circle cx="50" cy="50" r="38" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="3 3"/>
    <text font-size="11" letter-spacing="3" fill="currentColor"><textPath href="#stArc" startOffset="50%" text-anchor="middle">${esc(sub)}</textPath></text>
    <text x="50" y="${text.length > 2 ? 64 : 66}" text-anchor="middle" font-size="${text.length > 2 ? 22 : 30}" font-weight="700" fill="currentColor">${esc(text)}</text>
  </svg></span>`;
}

/** 剪刀 */
export const SCISSORS = '<svg class="scissors" viewBox="0 0 64 40" aria-hidden="true"><g fill="none" stroke="#26324a" stroke-width="3"><circle cx="10" cy="10" r="7"/><circle cx="10" cy="30" r="7"/></g><path d="M16 13 L60 22 L17 27 Z" fill="#c9ced6" stroke="#5d6577" stroke-width="1.2"/><path d="M16 13 L60 22" stroke="#fff" stroke-width="1"/><circle cx="24" cy="20" r="2" fill="#5d6577"/></svg>';
