// 立裁「新手模式」：分步向导、工具小动画示范、第一次打开时的 3 步图示
// 只放数据和小图（SVG 动画），具体的操作在 workbench.js 里。

const FORM = `<path d="M78 18 q-4 10 -22 16 q-12 4 -14 20 l4 40 q2 20 -6 40 h140 q-8 -20 -6 -40 l4 -40 q-2 -16 -14 -20 q-18 -6 -22 -16 z" fill="#e6d8bf" stroke="#b9a37f" stroke-width="1.2"/><path d="M110 34 v100 M58 70 h104 M62 96 h96" stroke="#2c2a28" stroke-width="1" opacity=".55" fill="none"/>`;
const svg = (body, w = 220, h = 140) => `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-hidden="true">${body}</svg>`;
const MUSLIN = `<rect x="104" y="30" width="62" height="84" fill="#fffdf8" stroke="#c9bda6" stroke-width="1" opacity=".95"/>`;
const PIN = (x, y, c = '#c0392b') => `<g transform="translate(${x} ${y})"><line x1="0" y1="0" x2="6" y2="-9" stroke="#8a8f99" stroke-width="1.2"/><circle cx="6.5" cy="-9.5" r="3" fill="${c}"/></g>`;
const HAND = `<path d="M0 0 c-2 -6 2 -9 5 -6 v-8 c0 -4 5 -4 5 0 v6 c1 -3 5 -3 5 0 v2 c1 -3 5 -2 5 1 c0 6 -2 12 -8 14 h-6 c-4 -2 -6 -6 -6 -9 z" fill="#f4d7b8" stroke="#8a6a4f" stroke-width="1"/>`;

/** 每个工具的小动画（几秒钟一循环） */
export const DEMOS = {
  pin: { zh: '别针', text: '点一下布，别针就把这一处固定在人台上。点针头可以拔掉。', svg: svg(`${FORM}${MUSLIN}
    <g>${PIN(110, 48)}<animateTransform attributeName="transform" type="translate" values="0 -30;0 0;0 0" keyTimes="0;.25;1" dur="3s" repeatCount="indefinite"/></g>
    <g opacity="0">${PIN(150, 52)}<animate attributeName="opacity" values="0;0;1;1" keyTimes="0;.45;.5;1" dur="3s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="translate" values="0 -30;0 -30;0 0;0 0" keyTimes="0;.45;.7;1" dur="3s" repeatCount="indefinite"/></g>`) },
  drag: { zh: '拖布', text: '按住布拖动，整块布会跟着手走；被别针拽紧时就拉不动了。', svg: svg(`${FORM}
    <path fill="#fffdf8" stroke="#c9bda6"><animate attributeName="d" values="M104 30 h62 v84 h-62 z;M104 30 h62 l18 50 l-18 34 h-62 z;M104 30 h62 v84 h-62 z" dur="3s" repeatCount="indefinite"/></path>${PIN(108, 40)}${PIN(108, 100)}
    <g><g transform="translate(-10 -6)">${HAND}</g><animateTransform attributeName="transform" type="translate" values="166 80;184 80;166 80" dur="3s" repeatCount="indefinite"/></g>`) },
  smooth: { zh: '抚平', text: '按住在布上来回抹，坯布就会贴住人台，皱褶消失。', svg: svg(`${FORM}${MUSLIN}
    <g stroke="#c9bda6" stroke-width="1.2" fill="none"><path d="M118 50 q6 -4 12 0 M140 62 q6 -4 12 0 M122 76 q6 -4 12 0"/><animate attributeName="opacity" values="1;1;0;0;1" keyTimes="0;.2;.7;.95;1" dur="3.2s" repeatCount="indefinite"/></g>
    <g><g transform="translate(-6 -4)">${HAND}</g><animateTransform attributeName="transform" type="translate" values="112 56;156 62;114 74;158 80;112 56" dur="3.2s" repeatCount="indefinite"/></g>`) },
  dart: { zh: '捏省', text: '依次点：省道的一边、另一边、省尖。多出来的布就被捏成一个省。', svg: svg(`${FORM}<rect x="96" y="30" width="78" height="84" fill="#fffdf8" stroke="#c9bda6"/>
    <path fill="none" stroke="#b2322e" stroke-width="1.4" stroke-dasharray="3 2"><animate attributeName="d" values="M128 114 L136 74 L144 114;M128 114 L136 74 L144 114;M135 114 L136 74 L137 114" keyTimes="0;.5;1" dur="3s" repeatCount="indefinite"/></path>
    <circle r="3" fill="#2f5d8a" cy="114"><animate attributeName="cx" values="128;128;135" keyTimes="0;.5;1" dur="3s" repeatCount="indefinite"/></circle><circle r="3" fill="#2f5d8a" cy="114"><animate attributeName="cx" values="144;144;137" keyTimes="0;.5;1" dur="3s" repeatCount="indefinite"/></circle><circle cx="136" cy="74" r="3" fill="#b2322e"/>
    <text x="150" y="70" font-size="9" fill="#b2322e">省尖</text>`) },
  chalk: { zh: '划粉', text: '沿人台上的黑色标记带一点一点点出轮廓，点回起点就闭合。', svg: svg(`${FORM}${MUSLIN}
    <path d="M110 36 L134 34 L160 46 L156 74 L162 110 L110 110 Z" fill="none" stroke="#b2322e" stroke-width="1.6" stroke-dasharray="190" stroke-dashoffset="190"><animate attributeName="stroke-dashoffset" values="190;0;0" keyTimes="0;.75;1" dur="3.4s" repeatCount="indefinite"/></path>
    ${[[110, 36], [134, 34], [160, 46], [156, 74], [162, 110], [110, 110]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="2.6" fill="#b2322e" opacity="0"><animate attributeName="opacity" values="0;0;1;1" keyTimes="0;${(i * 0.12).toFixed(2)};${(i * 0.12 + 0.02).toFixed(2)};1" dur="3.4s" repeatCount="indefinite"/></circle>`).join('')}`) },
  tack: { zh: '布别布', text: '依次点两处布，把它们别在一起：中间的布会鼓起来，做出体积。', svg: svg(`${FORM}${MUSLIN}
    <ellipse cx="135" cy="70" rx="12" fill="#fffaf0" stroke="#c9bda6"><animate attributeName="ry" values="1;1;12" keyTimes="0;.4;1" dur="3s" repeatCount="indefinite"/></ellipse>
    <circle r="3" fill="#2f5d8a" cy="70"><animate attributeName="cx" values="116;116;131" keyTimes="0;.4;1" dur="3s" repeatCount="indefinite"/></circle><circle r="3" fill="#2f5d8a" cy="70"><animate attributeName="cx" values="154;154;139" keyTimes="0;.4;1" dur="3s" repeatCount="indefinite"/></circle>`) },
  fold: { zh: '翻折', text: '点折线的两端，再点要翻过去的那一边：那一边的布翻过来盖在外面。', svg: svg(`${FORM}<rect x="104" y="30" width="62" height="66" fill="#fffdf8" stroke="#c9bda6"/>
    <g><rect x="104" y="96" width="62" height="18" fill="#f3ead8" stroke="#c9bda6"/><animateTransform attributeName="transform" type="matrix" values="1 0 0 1 0 0;1 0 0 1 0 0;1 0 0 -1 0 192;1 0 0 -1 0 192" keyTimes="0;.3;.7;1" dur="3.2s" repeatCount="indefinite"/></g>
    <line x1="100" y1="96" x2="170" y2="96" stroke="#8a5a2b" stroke-dasharray="4 2"/>`) },
  twist: { zh: '扭转', text: '按住布左右拖动，把这一小块布扭转，松手自动别住。', svg: svg(`${FORM}${MUSLIN}
    <g><path d="M135 58 a14 14 0 1 1 -12 7" fill="none" stroke="#2f5d8a" stroke-width="2"/><path d="M119 61 l4 4 l3 -6" fill="none" stroke="#2f5d8a" stroke-width="2"/><animateTransform attributeName="transform" type="rotate" values="0 135 72;300 135 72" dur="2.4s" repeatCount="indefinite"/></g>`) },
  pleat: { zh: '褶裥', text: '依次点：褶的一边、另一边、压线止点。布被折成一道褶。', svg: svg(`${FORM}<path fill="#fffdf8" stroke="#c9bda6"><animate attributeName="d" values="M96 30 h78 v84 h-78 z;M104 30 h62 v84 h-62 z" dur="2.6s" repeatCount="indefinite"/></path><path d="M126 30 v40 M134 30 v40" stroke="#b2322e" stroke-dasharray="3 2"/>`) },
  gather: { zh: '抽褶', text: '依次点抽褶的两端，这一段布会收拢起皱。', svg: svg(`${FORM}${MUSLIN}<path fill="none" stroke="#8a6a4f" stroke-width="1.4"><animate attributeName="d" values="M106 40 L164 40;M114 40 q3 -5 6 0 q3 5 6 0 q3 -5 6 0 q3 5 6 0 q3 -5 6 0 q3 5 6 0 L156 40" dur="2.6s" repeatCount="indefinite"/></path>`) },
  notch: { zh: '剪口', text: '在划粉线上点一下，做对位记号，缝的时候对齐。', svg: svg(`${FORM}${MUSLIN}<path d="M110 36 L160 46 L162 110" fill="none" stroke="#b2322e" stroke-width="1.4"/><path d="M158 74 l8 -3 l-1 7 z" fill="#b2322e"><animate attributeName="opacity" values="0;1;1" keyTimes="0;.4;1" dur="2.4s" repeatCount="indefinite"/></path>`) },
  tape: { zh: '标记带', text: '在人台上点出你自己的款式线（黑色胶带），划粉可以吸附上去。', svg: svg(`${FORM}<path d="M84 46 Q110 70 136 116" fill="none" stroke="#111" stroke-width="2.4" stroke-dasharray="110" stroke-dashoffset="110"><animate attributeName="stroke-dashoffset" values="110;0;0" keyTimes="0;.7;1" dur="2.8s" repeatCount="indefinite"/></path>`) },
  measure: { zh: '软尺', text: '点两个点，量直线距离和布上的长度。', svg: svg(`${FORM}${MUSLIN}<circle cx="112" cy="60" r="3" fill="#2f5d8a"/><circle cx="160" cy="60" r="3" fill="#2f5d8a"/><path d="M112 60 H160" stroke="#d4a017" stroke-width="5" opacity=".8"/><text x="124" y="54" font-size="10" fill="#2f5d8a">18.5 cm</text>`) },
};

/** 第一次打开立裁时的 3 张图 */
export const INTRO = [
  { title: '立裁 = 把布直接披在人台上', text: '不用先画图：把一块坯布（白色的练习用布）披到人台上，边看边调，做出衣服的形状。', svg: svg(`${FORM}${MUSLIN}<text x="20" y="130" font-size="10" fill="#5a6275">人台</text><text x="172" y="40" font-size="10" fill="#5a6275">坯布</text>`) },
  { title: '别针固定，抚平，多余的捏成省', text: '用别针把布固定在人台上，用手抚平让它贴合；腰部多出来的布捏成省。每一步都有「✨ 帮我做」。', svg: svg(`${FORM}${MUSLIN}${PIN(110, 48)}${PIN(110, 80)}${PIN(156, 50)}<path d="M132 114 L138 80 L144 114" fill="none" stroke="#b2322e" stroke-dasharray="3 2"/>`) },
  { title: '划粉画轮廓，取下就是纸样', text: '沿人台上的黑色标记带画出领口、肩、袖窿、侧缝；剪下展平，就得到一张纸样，可以拿去工作室缝成衣服。', svg: svg(`<rect x="20" y="20" width="80" height="100" fill="#e6d8bf" opacity=".5"/>${MUSLIN.replace('x="104"', 'x="30"').replace('opacity=".95"', '')}<path d="M36 36 L60 34 L86 46 L82 74 L88 110 L36 110 Z" fill="none" stroke="#b2322e" stroke-width="1.6"/><path d="M110 70 h20 m-6 -5 l6 5 l-6 5" stroke="#5a6275" fill="none" stroke-width="1.5"/><path d="M146 36 L170 34 L196 46 L192 74 L198 110 L146 110 Z" fill="#fffdf8" stroke="#2c2a28" stroke-width="1.4"/><text x="150" y="128" font-size="10" fill="#5a6275">纸样</text>`) },
];

/** 一块布的向导步骤 */
export function wizardSteps(P) {
  const skirt = P.id.startsWith('skirt'), body = P.zone === 'body';
  const helpable = ['front', 'back', 'skirtF', 'skirtB'].includes(P.id);
  const pin = skirt
    ? { key: 'pin', short: '别针', zh: '① 别好关键点', tip: '前中已经别好了。再在<b>腰侧</b>和<b>臀侧</b>各别一针，让布挂稳。', tools: ['pin', 'drag'], need: '还需要在侧边别针', done: m => m.extraPins >= 2 }
    : body ? { key: 'pin', short: '别针', zh: '① 别好关键点', tip: `${P.side === 'back' ? '后中' : '前中'}已经别好了。再在<b>领口旁</b>、<b>肩头</b>、<b>侧缝</b>（腋下和腰）各别一针，把坯布固定住。`, tools: ['pin', 'drag'], need: '还需要在肩和侧缝别针', done: m => m.shoulderPins >= 1 && m.sidePins >= 1 }
      : { key: 'pin', short: '别针', zh: '① 别好位置', tip: '把布拖到位置上，用别针固定几处。', tools: ['drag', 'pin'], need: '再别几针', done: m => m.extraPins >= 2 };
  const steps = [
    { ...pin, help: helpable ? '帮我别针' : null },
    { key: 'smooth', short: '抚平', zh: '② 抚平贴合', tip: skirt ? '在<b>臀围线以上</b>来回抹，让布贴住人台；臀围以下让它自然垂下。' : '在<b>胸围线以上</b>来回抹，让坯布贴住人台。腰部多出来的布先不用管。', tools: ['smooth', 'drag'], need: '还有地方没贴住（可以先继续）', done: m => (m.fitW ?? m.fitTop) >= 0.7, help: '帮我抚平' },
  ];
  if (body) steps.push({ key: 'dart', short: '收省', zh: '③ 收掉余量', tip: '腰部多出来的布捏成<b>省</b>：依次点省道的一边、另一边、再点省尖。不需要的话可以直接下一步。', tools: ['dart', 'pin'], need: '可以捏一个腰省（也可以跳过）', done: m => m.darts >= 1, help: helpable ? '帮我捏省' : null, optional: true });
  steps.push({ key: 'chalk', short: '划粉', zh: `${body ? '④' : '③'} 划粉画轮廓`, tip: skirt ? '沿人台上的黑色标记带点一圈：<b>腰线、侧缝、下摆</b>，最后点回起点闭合。' : body ? '沿人台上的黑色标记带点一圈：<b>领口、肩线、袖窿、侧缝、腰线</b>，最后点回起点闭合。' : '沿你想要的轮廓点一圈，点回起点闭合。', tools: ['chalk'], need: '轮廓还没闭合（点回第一个点）', done: m => m.closed, help: helpable ? '帮我划粉' : null });
  steps.push({ key: 'take', short: '取下', zh: `${body ? '⑤' : '④'} 剪下、取下展平`, tip: '把多余的布剪掉、取下来摊平，就得到这一块的纸样。', tools: [], need: '先把轮廓画好、闭合', done: m => m.taken });
  return steps;
}

/** 新手模式的现成款式 */
export const TEMPLATES = [
  { plan: 'bodice', zh: '基础上衣', sub: '前片 + 后片，腰省', svg: svg(`<path d="M80 20 l-30 14 l6 30 l12 -4 v66 h84 v-66 l12 4 l6 -30 l-30 -14 q-30 16 -60 0 z" fill="#fffdf8" stroke="#2c2a28" stroke-width="2"/><path d="M96 130 l6 -36 l6 36 M124 130 l6 -36 l6 36" fill="none" stroke="#b2322e" stroke-dasharray="3 2"/>`) },
  { plan: 'skirt', zh: '半裙', sub: '前裙片 + 后裙片，A 字', svg: svg(`<path d="M80 20 h60 l28 110 h-116 z" fill="#fffdf8" stroke="#2c2a28" stroke-width="2"/><path d="M98 20 l4 26 l4 -26 M114 20 l4 26 l4 -26" fill="none" stroke="#b2322e" stroke-dasharray="3 2"/>`) },
  { plan: 'dress', zh: '连衣裙', sub: '上衣 + 半裙，腰线分割', svg: svg(`<path d="M84 10 l-22 10 l4 22 l10 -3 v34 l-22 62 h112 l-22 -62 v-34 l10 3 l4 -22 l-22 -10 q-26 12 -52 0 z" fill="#fffdf8" stroke="#2c2a28" stroke-width="2"/><path d="M76 73 h68" stroke="#2c2a28"/>`) },
];
