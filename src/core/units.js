// 单位系统：内部一律使用厘米 (cm)，界面可在 cm / inch 之间切换
export const CM_PER_IN = 2.54;

let unit = 'cm';
const listeners = new Set();

export function getUnit() { return unit; }
export function setUnit(u) {
  unit = u === 'in' ? 'in' : 'cm';
  listeners.forEach(fn => fn(unit));
}
export function onUnitChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

/** cm → 当前显示单位的数值 */
export function toDisplay(cm, u = unit) { return u === 'in' ? cm / CM_PER_IN : cm; }
/** 当前显示单位的数值 → cm */
export function fromDisplay(v, u = unit) { return u === 'in' ? v * CM_PER_IN : v; }

/** 英寸转最接近的 1/8 分数，例如 0.375 → 3/8 */
export function inchFraction(inches, denom = 8) {
  const sign = inches < 0 ? '-' : '';
  let a = Math.abs(inches);
  let whole = Math.floor(a);
  let num = Math.round((a - whole) * denom);
  if (num === denom) { whole += 1; num = 0; }
  if (num === 0) return `${sign}${whole}`;
  let d = denom;
  while (num % 2 === 0 && d % 2 === 0) { num /= 2; d /= 2; }
  return whole ? `${sign}${whole} ${num}/${d}` : `${sign}${num}/${d}`;
}

/** 带单位的格式化文本 */
export function fmt(cm, digits = 1, u = unit) {
  if (u === 'in') {
    const v = cm / CM_PER_IN;
    return `${v.toFixed(digits + 1)}″`;
  }
  return `${cm.toFixed(digits)} cm`;
}
/** 纸样标注用：英寸显示为分数 */
export function fmtPattern(cm, u = unit) {
  if (u === 'in') return `${inchFraction(cm / CM_PER_IN)}″`;
  return `${(Math.round(cm * 10) / 10).toFixed(1)}cm`;
}
export function unitLabel(u = unit) { return u === 'in' ? 'in' : 'cm'; }
/** 滑杆步长 */
export function unitStep(u = unit) { return u === 'in' ? 0.125 : 0.5; }
