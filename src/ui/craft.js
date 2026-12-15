// 做工环节：小游戏清单、按订单出题、做工技能（裁剪 / 排料 / 缝纫 / 熨烫 / 立裁 / 质检）
import { state } from '../core/store.js';
import { profile, saveProfile } from '../game/progress.js';
import { getTrim } from '../render/trims.js';
import { playCut, playSew, playPin } from './minigames.js';
import { playPress, playMarker, playPlaid, playZip, playButtons, playQC } from './minigames2.js';
import { playDrape } from './drapegame.js';
import { playClip, playEase, playBlind, playButtonhole, playShape, playPleat, playMeasure } from './minigames3.js';

export const SKILLS = [
  { id: 'cut', zh: '裁剪' }, { id: 'marker', zh: '排料' }, { id: 'sew', zh: '缝纫' },
  { id: 'press', zh: '熨烫' }, { id: 'drape', zh: '立裁' }, { id: 'qc', zh: '质检' },
];
const hasGroup = (...gs) => (state.trims || []).some(t => gs.includes(getTrim(t.type)?.group));
const STRIPY = ['stripe', 'gingham', 'tartan', 'houndstooth'];
const hasZone = z => (state.pieces || []).some(p => p.zone && p.zone.type === z);

export const GAMES = [
  { id: 'cut', zh: '裁剪', desc: '拖着剪刀沿纸样净线剪下来', play: playCut, icon: '✂', skill: 'cut' },
  { id: 'sew', zh: '缝纫节奏', desc: '按节拍踩踏板，线迹才整齐', play: playSew, icon: '〰', skill: 'sew' },
  { id: 'pin', zh: '别针试穿', desc: '把衣片别到人台上，对上剪口', play: playPin, icon: '📍', skill: 'drape' },
  { id: 'press', zh: '熨烫分缝', desc: '沿缝线走熨斗把缝份压开，别烫坏', play: playPress, icon: '♨', skill: 'press' },
  { id: 'marker', zh: '排料', desc: '把衣片紧凑地排进幅宽里，越省料越好', play: playMarker, icon: '▦', skill: 'marker' },
  { id: 'qc', zh: '质检找茬', desc: '找出跳线、起皱、线头这些瑕疵', play: playQC, icon: '🔍', skill: 'qc' },
  { id: 'plaid', zh: '对格对条', desc: '让条纹在侧缝处对齐', play: playPlaid, icon: '▤', skill: 'cut', when: () => STRIPY.includes(state.fabric.print), need: '条纹或格子面料' },
  { id: 'zip', zh: '装拉链', desc: '压脚贴着拉链齿走直线', play: playZip, icon: '⫶', skill: 'sew', when: () => hasGroup('zip'), need: '用了拉链' },
  { id: 'buttons', zh: '钉扣', desc: '在门襟上点出扣位，扣距要均匀', play: playButtons, icon: '◉', skill: 'sew', when: () => hasGroup('button', 'cn'), need: '用了纽扣' },
  { id: 'drape', zh: '立裁练习', desc: '把白坯布别到人台上：布纹要正、要抚平', play: playDrape, icon: '⌂', skill: 'drape' },
  { id: 'clip', zh: '剪牙口', desc: '弧线缝份上按间距剪口，不能剪过线', play: playClip, icon: '⋎', skill: 'cut' },
  { id: 'blind', zh: '手缝暗缲', desc: '挑针要小、针距要匀，正面不露线', play: playBlind, icon: '⌇', skill: 'sew' },
  { id: 'pleat', zh: '打褶', desc: '把折线叠到放置线上，褶宽一致', play: playPleat, icon: '⫴', skill: 'press' },
  { id: 'measure', zh: '量体', desc: '软尺放对位置、放平，量准三围', play: playMeasure, icon: '📏', skill: 'qc' },
  { id: 'ease', zh: '绱袖吃势', desc: '把袖山吃量均匀分到肩点两侧', play: playEase, icon: '◠', skill: 'sew', when: () => hasZone('arm'), need: '有袖子' },
  { id: 'shape', zh: '归拔', desc: '用熨斗把边线归拢或拔开到目标弧线', play: playShape, icon: '♨', skill: 'press', when: () => hasZone('leg') || hasZone('arm'), need: '有裤腿或袖子' },
  { id: 'buttonhole', zh: '锁扣眼', desc: '沿扣眼一圈锁边，针密均匀', play: playButtonhole, icon: '⊂⊃', skill: 'sew', when: () => hasGroup('button', 'cn'), need: '用了纽扣' },
];
export const getGame = id => GAMES.find(g => g.id === id);

/** 按订单和当前作品出 3 题：满足条件的专项题（条纹 / 拉链 / 纽扣）优先，其余按订单随机 */
export function pickGames(order) {
  let s = ((order && order.seed) || 7) >>> 0;
  const r = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  const special = GAMES.filter(g => g.when && g.when());
  const base = GAMES.filter(g => !g.when);
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const out = shuffle(special).slice(0, 2);
  for (const g of shuffle(base)) { if (out.length >= 3) break; out.push(g); }
  return out;
}

// ---------- 技能 ----------
const NEED = n => 60 * n * (n + 1);   // 升到 n 级需要的累计经验：120, 360, 720…
export function skillXP(id) { return ((profile.skills || {})[id]) || 0; }
export function skillLv(id) { const x = skillXP(id); let n = 0; while (n < 10 && x >= NEED(n + 1)) n++; return n; }
export function skillProgress(id) { const n = skillLv(id), x = skillXP(id); if (n >= 10) return 1; return (x - NEED(n)) / (NEED(n + 1) - NEED(n)); }
export const totalSkill = () => SKILLS.reduce((a, s) => a + skillLv(s.id), 0);
/** 记一次小游戏成绩，返回是否升级 */
export function addSkill(gameId, score) {
  const g = getGame(gameId); if (!g) return null;
  profile.skills = profile.skills || {};
  const before = skillLv(g.skill);
  profile.skills[g.skill] = skillXP(g.skill) + Math.max(5, Math.round(score));
  saveProfile();
  const after = skillLv(g.skill);
  return after > before ? { skill: SKILLS.find(s => s.id === g.skill).zh, lv: after } : null;
}
/** 技能加成：玩过的小游戏对应技能等级，每级 +1%，最多 +10% */
export function skillBonus(gameIds) {
  const set = new Set(gameIds.map(id => getGame(id)?.skill).filter(Boolean));
  let lv = 0; for (const k of set) lv += skillLv(k);
  return Math.min(0.10, lv * 0.01);
}
/** 精工单：技能总等级 ≥ 5 后，订单看板上会出现精工单（做工平均 ≥ 70 分时报酬 ×1.35） */
export const fineUnlocked = () => totalSkill() >= 5;
export const FINE_MIN = 70;

export function skillsHTML() {
  return `<div class="skills">${SKILLS.map(s => { const n = skillLv(s.id); return `<div class="sk"><b>${s.zh}</b><span class="lv">Lv.${n}</span><span class="skbar"><i style="width:${Math.round(skillProgress(s.id) * 100)}%"></i></span></div>`; }).join('')}</div>`;
}
