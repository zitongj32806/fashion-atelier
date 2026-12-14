// 设备判断：给 <html> 加上 touch / phone / tablet / desktop，供样式和性能设置使用
const mq = q => window.matchMedia && window.matchMedia(q).matches;
export const isTouch = mq('(pointer: coarse)') || (navigator.maxTouchPoints || 0) > 1;
const short = Math.min(screen.width, screen.height);
export const isPhone = isTouch && short < 600;
export const isTablet = isTouch && !isPhone;
export const kind = isPhone ? 'phone' : isTablet ? 'tablet' : 'desktop';
const root = document.documentElement;
root.classList.add(kind);
if (isTouch) root.classList.add('touch');
/** 手机 / 平板上渲染分辨率上限（省电、保持流畅） */
export const maxPixelRatio = isPhone ? 1.5 : isTablet ? 1.75 : 2;
/** 手机横屏：左侧面板是抽屉 */
export const sideIsDrawer = () => mq('(orientation: landscape) and (max-height: 500px)');
