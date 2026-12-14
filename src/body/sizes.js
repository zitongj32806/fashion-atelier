// 号型数据：参照 GB/T 1335 (5·4 系列, A 体型) 的常用档位，单位 cm
// H 身高, B 胸围, W 腰围, Hp 臀围, S 肩宽, N 颈围, A 上臂围
function series(base, step, labels) {
  return labels.map((lab, i) => {
    const k = i - labels.indexOf(base.id);
    const o = { id: lab };
    for (const key of Object.keys(step)) o[key] = +(base[key] + step[key] * k).toFixed(1);
    return o;
  });
}

const F_BASE = { id: '160/84A', H: 160, B: 84, W: 68, Hp: 90, S: 39.4, N: 33.4, A: 26 };
const F_STEP = { H: 5, B: 4, W: 4, Hp: 3.6, S: 1, N: 0.8, A: 1.2 };
const M_BASE = { id: '170/88A', H: 170, B: 88, W: 74, Hp: 90, S: 43.6, N: 36.4, A: 28 };
const M_STEP = { H: 5, B: 4, W: 4, Hp: 3.2, S: 1.2, N: 1, A: 1.2 };

export const SIZES = {
  female: series(F_BASE, F_STEP, ['155/80A', '160/84A', '165/88A', '170/92A']),
  male: series(M_BASE, M_STEP, ['165/84A', '170/88A', '175/92A', '180/96A']),
};
export const DEFAULT_SIZE = { female: '160/84A', male: '170/88A' };

export const MEASURE_FIELDS = [
  { key: 'H', zh: '身高' }, { key: 'B', zh: '胸围' }, { key: 'W', zh: '腰围' },
  { key: 'Hp', zh: '臀围' }, { key: 'S', zh: '肩宽' }, { key: 'N', zh: '颈围' }, { key: 'A', zh: '上臂围' },
];

export function getSize(gender, id) {
  return { ...(SIZES[gender].find(s => s.id === id) || SIZES[gender][1]) };
}
