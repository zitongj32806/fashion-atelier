// 订单 / 主题检查用的服装大类（按服型类别判断，新增款式自动算进去）
import { GARMENTS } from '../patterns/blocks.js';
const cat = id => GARMENTS.find(g => g.id === id)?.cat;
export const OUTER = ['jacket', 'blazer', 'trench', 'coat', 'suit'];
export const isDress = c => cat(c.garmentId) === 'dress';
export const isSkirt = c => cat(c.garmentId) === 'skirt';
export const isSkirtish = c => isDress(c) || isSkirt(c);
export const isPants = c => cat(c.garmentId) === 'pants' || c.garmentId === 'trousers';
export const isOuter = c => OUTER.includes(c.garmentId);
export const isShirt = c => ['shirt', 'blouse'].includes(c.garmentId);
/** 款式类型（仓库筛选、订单匹配用） */
export const KINDS = { dress: '连衣裙', skirt: '半裙', pants: '裤装', outer: '外套 / 西装', shirt: '衬衫', hoodie: '卫衣', block: '原型' };
export function kindOf(id) {
  const c = { garmentId: id };
  if (isDress(c)) return 'dress'; if (isSkirt(c)) return 'skirt'; if (isPants(c)) return 'pants';
  if (isOuter(c)) return 'outer'; if (isShirt(c)) return 'shirt'; if (id === 'hoodie') return 'hoodie';
  return cat(id) || 'block';
}
