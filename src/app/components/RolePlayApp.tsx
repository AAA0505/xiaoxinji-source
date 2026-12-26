import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ChevronLeft, Shuffle, Eye, Check,
  Heart, Volume2, VolumeX,
  Send, BookOpen, Save, X,
  RotateCcw, Loader2, PenLine, Users,
  Compass, Sword, Shield, Sparkles, Star,
  CloudLightning, Wind, Flame, Moon, Sun,
  FolderOpen, Trash2, Archive, Clock, Zap, Target, Globe, Swords
} from "lucide-react";
import { Persona, WorldBookCategory, WorldBookEntry } from "./types";
import { getActiveConfig, apiChatCompletions, AppConfig } from "./safeStorage";
import { toast } from "sonner";

// ───── Types ─────
interface RoleCard {
  id: string; worldName: string; worldIcon: string; worldDesc: string;
  userRole: string; userRoleDesc: string; userMission?: string;
  charRoles: { charId: string; charName: string; role: string; roleDesc: string; mission?: string }[];
  hookLine: string; theme: string;
  statNames?: Record<string, string>;
}
type EndingCategory = "death" | "madness" | "victory" | "failure" | "rival" | "other";
const ENDING_LABELS: Record<EndingCategory, { label: string; color: string }> = {
  death: { label: "陨落", color: "#666" }, madness: { label: "崩溃", color: "#777" },
  victory: { label: "达成", color: "#444" }, failure: { label: "失败", color: "#888" },
  rival: { label: "被抢先", color: "#999" }, other: { label: "未知", color: "#aaa" },
};
interface CollectedEnding {
  endingName: string; completerName: string; mission: string; isUser: boolean;
  worldName: string; worldIcon: string; theme: string; turnCount: number; timestamp: number;
  endingCategory?: EndingCategory;
}
const ENDINGS_KEY = "roleplay_endings";
function getCollectedEndings(): CollectedEnding[] {
  try { return JSON.parse(localStorage.getItem(ENDINGS_KEY) || "[]"); } catch { return []; }
}
function addCollectedEnding(e: CollectedEnding) {
  const all = getCollectedEndings();
  all.unshift(e);
  if (all.length > 50) all.length = 50;
  localStorage.setItem(ENDINGS_KEY, JSON.stringify(all));
}
type DynStats = Record<string, number>;
const DEFAULT_STAT_KEYS = ["hp", "sanity", "charm", "luck", "strength", "agility"];
const DEFAULT_STAT_NAMES: Record<string, string> = { hp: "体质", sanity: "心智", charm: "魅力", luck: "运气", strength: "力量", agility: "敏捷" };
const WORLD_STAT_NAMES: Record<string, Record<string, string>> = {
  crimson: { hp: "生存力", sanity: "意志", charm: "威慑", luck: "嗅觉", strength: "蛮力", agility: "反应" },
  ocean:   { hp: "舰体", sanity: "系统", charm: "外交", luck: "概率", strength: "火力", agility: "机动" },
  emerald: { hp: "气血", sanity: "道心", charm: "仙姿", luck: "天命", strength: "灵力", agility: "身法" },
  violet:  { hp: "体力", sanity: "直觉", charm: "话术", luck: "运势", strength: "格斗", agility: "闪避" },
  amber:   { hp: "龙气", sanity: "心机", charm: "气度", luck: "国运", strength: "武力", agility: "权术" },
};
const ICON_PALETTE: React.FC<any>[] = [Heart, Eye, Sparkles, Star, Sword, Wind, Shield, Flame, Moon, Compass];
const COLOR_PALETTE = [
  { hi: "#555", mid: "#777", lo: "#333" }, { hi: "#666", mid: "#888", lo: "#444" },
  { hi: "#707070", mid: "#909090", lo: "#505050" }, { hi: "#7a7a7a", mid: "#999", lo: "#585858" },
  { hi: "#606060", mid: "#808080", lo: "#404040" }, { hi: "#6a6a6a", mid: "#8a8a8a", lo: "#4a4a4a" },
  { hi: "#5a5a5a", mid: "#7a7a7a", lo: "#3a3a3a" }, { hi: "#646464", mid: "#848484", lo: "#444444" },
];
function getActiveKeys(card?: RoleCard | null): string[] {
  if (card?.statNames && Object.keys(card.statNames).length > 0) return Object.keys(card.statNames);
  return DEFAULT_STAT_KEYS;
}
function buildDefaultStats(keys: string[]): DynStats {
  const s: DynStats = {};
  keys.forEach((k, i) => { s[k] = i < 2 ? 100 : 50; });
  return s;
}
function getStatNames(card?: RoleCard | null): Record<string, string> {
  if (card?.statNames && Object.keys(card.statNames).length > 0) return card.statNames;
  return (card?.theme && WORLD_STAT_NAMES[card.theme]) || DEFAULT_STAT_NAMES;
}
function getStatIcon(index: number): React.FC<any> { return ICON_PALETTE[index % ICON_PALETTE.length]; }
function getStatColor(index: number, val: number): string { const c = COLOR_PALETTE[index % COLOR_PALETTE.length]; return val > 60 ? c.hi : val > 25 ? c.mid : c.lo; }
function getStatDesc(val: number, name: string): string {
  if (val > 80) return `${name}充沛`;
  if (val > 50) return `${name}尚可`;
  if (val > 25) return `${name}低落`;
  return `${name}告急`;
}
function checkThresholdCrossings(prevStats: DynStats, newStats: DynStats, statNames: Record<string, string>): string[] {
  const msgs: string[] = [];
  for (const key of Object.keys(newStats)) {
    const name = statNames[key] || key;
    const prev = prevStats[key] ?? 50;
    const cur = newStats[key] ?? 50;
    if (prev > 20 && cur <= 20) msgs.push(`你的「${name}」已接近极限，每一步都变得愈发艰难…`);
    if (prev > 10 && cur <= 10) msgs.push(`「${name}」的微光即将熄灭，危机迫在眉睫…`);
    if (prev < 80 && cur >= 80) msgs.push(`你的「${name}」已臻化境，周围的一切都为之侧目。`);
  }
  return msgs;
}
interface EventCard { text: string; icon: string; }
interface ChoiceOption { id: string; icon: string; text: string; }
interface RelationshipMeter { charId: string; charName: string; charAvatar: string; value: number; label: string; }
interface StoryMessage {
  id: string; sender: "user" | "narrator" | string; senderName: string;
  senderAvatar?: string; text: string;
  type: "dialogue" | "narration" | "event" | "choice" | "system";
}
type Phase = "select" | "mode" | "customWorld" | "loading" | "cards" | "portal" | "play" | "ending";

// ───── Save System ─────
const MAX_SAVES = 12;
const SAVE_KEY = "roleplay_saves";
type PlayMode = "story" | "rpg";
interface SaveData {
  slot: number; card: RoleCard; messages: StoryMessage[];
  relationships: RelationshipMeter[]; currentChoices: ChoiceOption[];
  turnCount: number; selectedChars: string[]; timestamp: number;
  storySummary?: string;
  missionProgress?: { user: number; chars: { charName: string; progress: number }[] };
  playerStats?: DynStats;
  expPoints?: number;
  playMode?: PlayMode;
}

function getAllSaves(): (SaveData | null)[] {
  try {
    const oldSave = localStorage.getItem("roleplay_save");
    if (oldSave && !localStorage.getItem(SAVE_KEY)) {
      try {
        const old = JSON.parse(oldSave);
        const migrated: (SaveData | null)[] = Array(MAX_SAVES).fill(null);
        migrated[0] = { slot: 0, ...old, currentChoices: old.currentChoices || [] };
        localStorage.setItem(SAVE_KEY, JSON.stringify(migrated));
        localStorage.removeItem("roleplay_save");
      } catch {}
    }
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return Array(MAX_SAVES).fill(null);
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return Array(MAX_SAVES).fill(null);
    while (arr.length < MAX_SAVES) arr.push(null);
    return arr.slice(0, MAX_SAVES);
  } catch { return Array(MAX_SAVES).fill(null); }
}
function writeSave(slot: number, data: SaveData | null) { const s = getAllSaves(); s[slot] = data; localStorage.setItem(SAVE_KEY, JSON.stringify(s)); }
function formatSaveTime(ts: number): string { const d = new Date(ts); const p = (n: number) => String(n).padStart(2, "0"); return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`; }

// ───── WeChat-style Palette ─────
const C = {
  bg1: "#f5f5f5", bg2: "#ededed", bg3: "#ffffff",
  surface: "#ffffff", surfaceHover: "#f8f8f8",
  border: "#e5e5e5", borderLight: "#f0f0f0",
  text1: "#111111", text2: "#333333", text3: "#888888", text4: "#b2b2b2",
  gold: "#1a1a1a", goldRgb: "26,26,26", goldDim: "rgba(26,26,26,0.05)",
  goldGlow: "rgba(26,26,26,0.08)",
};

const THEME_COLORS: Record<string, { accent: string; rgb: string; glow: string; grad: string }> = {
  crimson: { accent: "#c4908b", rgb: "196,144,139",   glow: "rgba(196,144,139,0.08)", grad: "from-[#faf6f5] to-[#f7f2f1]" },
  ocean:   { accent: "#8da8c8", rgb: "141,168,200",   glow: "rgba(141,168,200,0.08)", grad: "from-[#f4f6f9] to-[#eff2f7]" },
  emerald: { accent: "#8fb5a3", rgb: "143,181,163",   glow: "rgba(143,181,163,0.08)", grad: "from-[#f3f8f6] to-[#eef4f0]" },
  violet:  { accent: "#b0a0c4", rgb: "176,160,196",   glow: "rgba(176,160,196,0.08)", grad: "from-[#f6f4f9] to-[#f1eef6]" },
  amber:   { accent: "#c8b490", rgb: "200,180,144",   glow: "rgba(200,180,144,0.08)", grad: "from-[#f9f7f3] to-[#f5f2ec]" },
};

// ───── Ambient Music Engine ─────
class AmbientMusic {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private oscillators: OscillatorNode[] = [];
  private lfo: OscillatorNode | null = null;
  private isPlaying = false;
  private currentTheme = "";
  private themes: Record<string, { freqs: number[]; detune: number[]; filterFreq: number; lfoRate: number; vol: number }> = {
    crimson:  { freqs: [73.42, 110, 146.83, 174.61], detune: [-5, 3, -2, 5],  filterFreq: 400,  lfoRate: 0.15, vol: 0.12 },
    ocean:    { freqs: [130.81, 164.81, 196, 246.94], detune: [0, 7, -3, 4],   filterFreq: 1200, lfoRate: 0.08, vol: 0.10 },
    emerald:  { freqs: [110, 130.81, 164.81, 220],    detune: [-3, 2, -1, 3],  filterFreq: 800,  lfoRate: 0.12, vol: 0.10 },
    violet:   { freqs: [123.47, 146.83, 174.61, 207.65], detune: [-8, 5, -4, 8], filterFreq: 600, lfoRate: 0.2, vol: 0.09 },
    amber:    { freqs: [87.31, 130.81, 174.61, 220],  detune: [0, -2, 3, -1],  filterFreq: 900,  lfoRate: 0.1, vol: 0.11 },
  };

  async start(theme: string) {
    if (this.currentTheme === theme && this.isPlaying) return;
    this.stop(); this.currentTheme = theme;
    const t = this.themes[theme] || this.themes.crimson;
    try {
      this.ctx = new AudioContext();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0, this.ctx.currentTime);
      this.masterGain.gain.linearRampToValueAtTime(t.vol, this.ctx.currentTime + 3);
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass"; filter.frequency.value = t.filterFreq; filter.Q.value = 0.7;
      const reverbLen = 2 * this.ctx.sampleRate;
      const convolver = this.ctx.createConvolver();
      const buf = this.ctx.createBuffer(2, reverbLen, this.ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < reverbLen; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / reverbLen, 2.5); }
      convolver.buffer = buf;
      this.lfo = this.ctx.createOscillator(); this.lfo.type = "sine"; this.lfo.frequency.value = t.lfoRate;
      const lfoG = this.ctx.createGain(); lfoG.gain.value = t.vol * 0.3;
      this.lfo.connect(lfoG); lfoG.connect(this.masterGain.gain); this.lfo.start();
      t.freqs.forEach((freq, i) => {
        const osc = this.ctx!.createOscillator(); osc.type = i % 2 === 0 ? "sine" : "triangle";
        osc.frequency.value = freq; osc.detune.value = t.detune[i];
        const g = this.ctx!.createGain(); g.gain.value = i === 0 ? 0.5 : 0.3;
        osc.connect(g); g.connect(filter); osc.start(); this.oscillators.push(osc);
      });
      const dry = this.ctx.createGain(); dry.gain.value = 0.6;
      const wet = this.ctx.createGain(); wet.gain.value = 0.4;
      filter.connect(dry); filter.connect(convolver); convolver.connect(wet);
      dry.connect(this.masterGain); wet.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination); this.isPlaying = true;
    } catch (e) { console.warn("[AmbientMusic]", e); }
  }

  stop() {
    if (!this.isPlaying || !this.ctx) return;
    try {
      this.masterGain?.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 1.5);
      setTimeout(() => {
        this.oscillators.forEach(o => { try { o.stop(); } catch {} });
        if (this.lfo) try { this.lfo.stop(); } catch {}
        if (this.ctx) try { this.ctx.close(); } catch {}
        this.oscillators = []; this.lfo = null; this.ctx = null; this.masterGain = null;
      }, 1600);
    } catch {}
    this.isPlaying = false; this.currentTheme = "";
  }
}
const ambientMusic = new AmbientMusic();

const CHOICE_ICONS = [Compass, Sword, Shield, Wind, Flame, Moon, Star, Sun];

const WorldIcon: React.FC<{ name: string; size?: number; className?: string; style?: React.CSSProperties }> = ({ name, size = 18, className, style }) => {
  const props = { size, className, style };
  switch (name) {
    case "flame": return <Flame {...props} />;
    case "compass": return <Compass {...props} />;
    case "wind": return <Wind {...props} />;
    case "moon": return <Moon {...props} />;
    case "crown": return <Sparkles {...props} />;
    case "sword": return <Sword {...props} />;
    case "shield": return <Shield {...props} />;
    default: return <Star {...props} />;
  }
};

// ───── Demo Cards ─────
const DEMO_CARDS: RoleCard[] = [
  { id: "1", worldName: "末日废土", worldIcon: "flame", worldDesc: "核战后的荒芜世界，稀缺的资源引发无尽的争夺", userRole: "流浪赏金猎人", userRoleDesc: "背负神秘过去的独行者", userMission: "找到传说中的净土避难所并活着抵达", charRoles: [], hookLine: "你在废墟酒馆的角落发现了一张泛黄的藏宝图…", theme: "crimson", statNames: { survival: "生存", willpower: "意志", intimidation: "威慑", instinct: "嗅觉", brute: "蛮力" } },
  { id: "2", worldName: "星际航行", worldIcon: "compass", worldDesc: "人类已殖民银河系，但未知的威胁正在逼近", userRole: "星舰副官", userRoleDesc: "刚被调任到神秘的幽灵号战舰", userMission: "调查幽灵号上一任副官失踪的真相", charRoles: [], hookLine: "舰长室的门缓缓打开，里面传来一声叹息…", theme: "ocean", statNames: { hull: "舰体", system: "系统", diplomacy: "外交", firepower: "火力", mobility: "机动", scan: "探测", morale: "士气" } },
  { id: "3", worldName: "仙侠修真", worldIcon: "wind", worldDesc: "灵气复苏的古老世界，各大宗门暗流涌动", userRole: "废柴弟子", userRoleDesc: "灵根被封印的天才，无人知晓你的真实身份", userMission: "在不暴露真实身份的前提下赢得宗门大比", charRoles: [], hookLine: "师门大比前夜，一只漆黑的乌鸦停在你窗前…", theme: "emerald", statNames: { qi: "气血", dao: "道心", grace: "仙姿", destiny: "天命", spirit: "灵力", agility: "身法", alchemy: "丹术", formation: "阵法" } },
  { id: "4", worldName: "校园悬疑", worldIcon: "moon", worldDesc: "名校连续发生离奇事件，真相隐藏在日常之下", userRole: "转学生", userRoleDesc: "带着秘密使命转入这所学校", userMission: "在期末前找出校园怪事的幕后黑手", charRoles: [], hookLine: "课桌抽屉里，你发现了一封不属于你的匿名信…", theme: "violet", statNames: { stamina: "体力", mood: "心态", social: "人缘", luck: "运气" } },
  { id: "5", worldName: "古代宫廷", worldIcon: "crown", worldDesc: "权谋交织的皇城，每个微笑背后都藏着刀锋", userRole: "落魄皇子", userRoleDesc: "被放逐边疆十年，今日奉诏还朝", userMission: "在登基大典前争取到至少两位重臣的支持", charRoles: [], hookLine: "午夜的御花园，有人在暗处低声唤你的名字…", theme: "amber", statNames: { dragonQi: "龙气", cunning: "心机", bearing: "气度", fortune: "国运", martial: "武力", politics: "权术" } },
];

// ───── AI Helpers ─────
async function generateCardsViaAI(selectedChars: Persona[], config: AppConfig, customWorldContext?: string, userGender?: string): Promise<RoleCard[]> {
  const charNames = selectedChars.map(c => c.name).join("、");
  const charProfiles = selectedChars.map(c => {
    const desc = (c.desc || "").slice(0, 200);
    const scenario = (c.scenario || "").slice(0, 100);
    return `{charId:"${c.id}", charName:"${c.name}", personality:"${desc}"${scenario ? `, scenario:"${scenario}"` : ""}}`;
  }).join(",\n");
  const genderHint = userGender && userGender !== "unknown"
    ? `\n\n【玩家性别】玩家是${userGender === "male" ? "男性" : userGender === "female" ? "女性" : userGender}，请确保 userRole（玩家身份）符合玩家的性别。`
    : "";
  const worldConstraint = customWorldContext
    ? `\n\n【核心世界观约束】以下是用户指定的世界观设定，5张卡牌必须全部基于这个世界观展开（可以是同一世界的不同时代/地区/阵营/视角，但不能脱离这个世界）：\n${customWorldContext}\n\n要求：5张卡牌的worldName都必须与此世界观相关；worldDesc、角色身份、任务等都要贴合这个世界观的设定。`
    : "\n\n要求：5张世界观完全不同；";
  const prompt = `你是一个创意游戏设计师。请为角色扮演游戏生成5张命运卡牌。\n参与角色：${charNames}${genderHint}\n\n【角色详细人设（穿越后需保留其核心性格特征）】\n${charProfiles}\n\n每张卡牌需包含：worldName(2-4字), worldIcon(从flame/compass/wind/moon/crown/sword/shield/star选), worldDesc(15-25字), userRole(2-5字), userRoleDesc(8-15字), userMission(10-20字，玩家的秘密任务/目标), charRoles数组[{charId, charName, role(2-5字，根据角色人设合理分配穿越后身份), roleDesc(8-15字，保留角色性格特点), mission(10-20字，该角色的隐藏任务/目标，可能与玩家任务冲突或互补)}], hookLine(15-30字开场悬念), theme(从crimson/violet/emerald/amber/ocean选一个不重复), statNames(对象，属性数量4-8个，key为英文标识符，value为2-3字中文属性名。数量和内容必须贴合世界观——复杂世界多一些，简单世界少一些。前两个属性必须是核心生存属性(类似生命值和精神值)，归零触发结局。例如宫斗：{dragonQi:"龙气",cunning:"心机",bearing:"气度",fortune:"国运",martial:"武力",politics:"权术"}；末世：{survival:"生存",willpower:"意志",intimidation:"威慑",instinct:"嗅觉",brute:"蛮力"}；仙侠：{qi:"气血",dao:"道心",grace:"仙姿",destiny:"天命",spirit:"灵力",agility:"身法",alchemy:"丹术",formation:"阵法"}；校园：{stamina:"体力",mood:"心态",social:"人缘",luck:"运气"})${worldConstraint}角色穿越后的身份要与其原始人设呼应；每个角色（包括玩家）都有自己的秘密任务，任务之间要有张力（冲突、互补或暗藏玄机）；hookLine引人入胜；statNames数量和内容必须与世界观高度契合。直接返回JSON数组。`;
  const body = { model: config.model, messages: [{ role: "system", content: "你是创意写作专家。只返回JSON，不要markdown代码块。" }, { role: "user", content: prompt }], temperature: 1.0, max_tokens: 3000 };
  const data = await apiChatCompletions(config, body, 30000);
  const content = data.choices?.[0]?.message?.content || "";
  const m = content.match(/\[[\s\S]*\]/);
  if (!m) throw new Error("AI未返回有效JSON");
  return JSON.parse(m[0]).map((c: any, i: number) => ({ ...c, id: String(i + 1) }));
}

const SUMMARY_THRESHOLD = 20; // summarize when messages exceed this
const RECENT_KEEP = 10; // keep this many recent messages unsummarized

async function summarizeHistory(
  config: AppConfig, history: StoryMessage[], existingSummary: string, userRole: string
): Promise<{ summary: string; trimmedHistory: StoryMessage[] }> {
  if (history.length <= SUMMARY_THRESHOLD) return { summary: existingSummary, trimmedHistory: history };
  const toSummarize = history.slice(0, history.length - RECENT_KEEP);
  const keep = history.slice(history.length - RECENT_KEEP);
  const oldText = toSummarize.map(m => m.type === "narration" ? `[旁白] ${m.text}` : m.type === "event" ? `[事件] ${m.text}` : m.sender === "user" ? `[${userRole}(你)] ${m.text}` : `[${m.senderName}] ${m.text}`).join("\n");
  const prompt = existingSummary
    ? `已有前情摘要：\n${existingSummary}\n\n新增剧情段落：\n${oldText}\n\n请将以上内容合并为一段简洁的剧情摘要（150-250字），包含关键事件、重要对话、角色关系变化和当前剧情走向。只返回摘要文字，不要JSON。`
    : `以下是互动小说的剧情记录：\n${oldText}\n\n请将其总结为一段简洁的剧情摘要（150-250字），包含关键事件、重要对话、角色关系变化和当前剧情走向。只返回摘要文字，不要JSON。`;
  try {
    const body = { model: config.model, messages: [{ role: "system", content: "你是剧情总结专家。" }, { role: "user", content: prompt }], temperature: 0.3, max_tokens: 500 };
    const data = await apiChatCompletions(config, body, 15000);
    const summary = data.choices?.[0]?.message?.content?.trim() || existingSummary;
    return { summary, trimmedHistory: keep };
  } catch {
    return { summary: existingSummary, trimmedHistory: history };
  }
}

async function continueStory(
  config: AppConfig, worldContext: string, history: StoryMessage[],
  action: string, chars: { name: string; role: string; roleDesc: string; personality?: string; mission?: string }[],
  userRole: string, rels: RelationshipMeter[], storySummary?: string, userMission?: string,
  currentProgress?: { user: number; chars: { charName: string; progress: number }[] },
  currentStats?: DynStats,
  storyOnly?: boolean,
  statKeys?: string[],
  statNames?: Record<string, string>
): Promise<{ narration: string; charDialogues: { charName: string; text: string }[]; event?: EventCard; choices: ChoiceOption[]; relationChanges: { charName: string; delta: number }[]; missionProgress?: { user: number; chars: { charName: string; progress: number }[] }; statChanges?: Record<string, number>; expGained?: number; isEnding?: boolean; endingName?: string; missionComplete?: { name: string; mission: string; isUser: boolean } }> {
  const recentMsgs = history.slice(-15).map(m => m.type === "narration" ? `[旁白] ${m.text}` : m.type === "event" ? `[事件] ${m.text}` : m.sender === "user" ? `[${userRole}(你)] ${m.text}` : `[${m.senderName}] ${m.text}`).join("\n");
  const hText = storySummary ? `[前情提要] ${storySummary}\n---\n${recentMsgs}` : recentMsgs;
  const rText = rels.map(r => `${r.charName}: ${r.value}%`).join(", ");
  const cDescs = chars.map(c => `${c.name}(${c.role}: ${c.roleDesc}${c.personality ? `; 性格：${c.personality}` : ""}${c.mission ? `; 隐藏任务：${c.mission}` : ""})`).join(", ");
  const iconList = "compass/sword/shield/wind/flame/moon/star/sun";
  let prompt: string;
  let maxTokens: number;
  if (storyOnly) {
    // ─── Story-only mode: missions but no stats ───
    {
      const sp: string[] = [
        `你是沉浸式互动小说的AI导演。`,
        `【世界设定】${worldContext}`,
        `【角色】用户扮演"${userRole}"；同行角色：${cDescs}`,
      ];
      if (userMission) sp.push(`【玩家秘密任务】${userMission}`);
      if (currentProgress) sp.push(`【当前任务进度】玩家：${currentProgress.user}%${currentProgress.chars.length ? "；" + currentProgress.chars.map(c => `${c.charName}：${c.progress}%`).join("；") : ""}`);
      sp.push(`【关系值】${rText}`, `【历史】`, hText, `【用户行动】${action}`, ``);
      sp.push(`推进剧情，返回JSON：{"narration":"场景描写50-120字，注重氛围和细节","charDialogues":[{"charName":"名","text":"对话"}],"event":null或{"text":"事件","icon":"从${iconList}选一个"},"choices":[{"id":"1","icon":"从${iconList}选","text":"选项8-15字"},共4个],"relationChanges":[{"charName":"名","delta":数值}],"missionProgress":{"user":数值0-100,"chars":[{"charName":"名","progress":数值0-100}]},"isEnding":false,"endingName":null,"missionComplete":null}`);
      sp.push(`要求：`);
      sp.push(`1. 每个角色的对话必须严格符合其性格特征和说话习惯，有个性、有情绪`);
      sp.push(`2. 每个角色都有自己的隐藏任务，行为和对话应围绕任务展开（通过行为暗示而非直说）`);
      sp.push(`3. charDialogues可包含NPC台词；4个风格各异选项（至少1个与玩家任务相关），引导不同的故事走向`);
      sp.push(`4. 叙述要有文学感，注重画面感和人物内心刻画`);
      sp.push(`5. 每3-5轮一次event（意外转折或气氛事件）；关系-10到+10`);
      sp.push(`6. 【missionProgress】每回合必须返回所有参与者的任务进度（0-100）。进度根据行动合理增减`);
      sp.push(`7. 剧情要有起承转合，冲突不断升级，不要流水账`);
      sp.push(`8. 【任务结局触发】当任意一方进度达到100或玩家进度降到0时触发结局`);
      sp.push(`9. 【endingName】触发结局时设endingName为诗意的结局名称（2-6字），不要用HE/BE/SE`);
      sp.push(`10. 不要返回statChanges、expGained等属性字段`);
      prompt = sp.join("\n");
    }
    maxTokens = 1500;
  } else {
    // ─── RPG mode: full stats + missions ───
    const missionBlock = userMission ? `\n【玩家秘密任务】${userMission}` : "";
    const progressBlock = currentProgress ? `\n【当前任务进度】玩家：${currentProgress.user}%${currentProgress.chars.length ? "；" + currentProgress.chars.map(c => `${c.charName}：${c.progress}%`).join("；") : ""}` : "";
    const sn = statNames || DEFAULT_STAT_NAMES;
    const sk = statKeys || DEFAULT_STAT_KEYS;
    const statsBlock = currentStats ? `\n【玩家属性(${sk.length}项)】${sk.map(k => `${sn[k] || k}(${k}):${currentStats[k] ?? 50}`).join(" ")}（各项0-100）` : "";
    prompt = `你是沉浸式互动小说的AI导演。\n【世界设定】${worldContext}\n【角色】用户扮演"${userRole}"；同行角色：${cDescs}${missionBlock}${progressBlock}${statsBlock}\n【关系值】${rText}\n【历史】\n${hText}\n【用户行动】${action}\n\n推进剧情，返回JSON：{"narration":"场景描写30-80字","charDialogues":[{"charName":"名","text":"对话"}],"event":null或{"text":"事件","icon":"从${iconList}选一个"},"choices":[{"id":"1","icon":"从${iconList}选","text":"选项8-15字"},共4个],"relationChanges":[{"charName":"名","delta":数值}],"missionProgress":{"user":数值0-100,"chars":[{"charName":"名","progress":数值0-100}]},"statChanges":{${sk.map(k => `"${k}":增减值`).join(",")}},"expGained":阅历点数1-3,"isEnding":false,"endingName":null,"missionComplete":null}\n要求：\n1. 每个角色的对话必须严格符合其性格特征和说话习惯\n2. 每个角色都有自己的隐藏任务，行为和对话应围绕任务展开（通过行为暗示而非直说）\n3. charDialogues可包含NPC台词；4个风格各异选项（至少1个与玩家任务相关，至少1个可能导致玩家进度倒退）\n4. 每3-5轮一次event；关系-10到+10\n5. 【missionProgress】每回合必须返回所有参与者的任务进度（0-100）。进度根据行动合理增减\n6. 【statChanges属性变化】每回合返回各属性增减值（key用${sk.join("/")}）。第1项(${sn[sk[0]] || sk[0]}):核心生存属性，受创-5~-20/恢复+5~+15; 第2项(${sn[sk[1]] || sk[1]}):精神类属性，动摇-5~-20/稳固+5~+10; 其余属性:合理增减±2~±8。正常情况大部分属性±0，只变动与行动相关的1-3项\n7. 【expGained】每回合给予1-3点阅历点（危险行动/关键抉择给更多）\n8. 【任务结局触发】当任意一方任务进度达到100、玩家进度降到0、玩家${sn[sk[0]] || "第1属性"}降到0、或玩家${sn[sk[1]] || "第2属性"}降到0时触发结局\n9. 【endingName】触发结局时设endingName为诗意的结局名称（2-6字），不要用HE/BE/SE\n10. 属性变化要合理渐进，不要一回合暴涨暴跌。一般至少6-8轮后才可能触发结局`;
    maxTokens = 2000;
  }
  const body = { model: config.model, messages: [{ role: "system", content: "你是顶级互动小说AI。只返回JSON。" }, { role: "user", content: prompt }], temperature: 0.9, max_tokens: maxTokens };
  const data = await apiChatCompletions(config, body, 30000);
  const content = data.choices?.[0]?.message?.content || "";
  const m = content.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("AI未返回有效JSON");
  return JSON.parse(m[0]);
}

// ───── Generate Opening Choices via AI ─────
async function generateOpeningChoices(
  config: AppConfig, card: RoleCard,
  chars: { name: string; role: string; roleDesc: string }[]
): Promise<ChoiceOption[]> {
  const iconList = "compass/sword/shield/wind/flame/moon/star/sun";
  const cDescs = chars.map(c => `${c.name}(${c.role})`).join(", ");
  const prompt = `你是沉浸式互动小说的AI导演。\n【世界】${card.worldName}：${card.worldDesc}\n【玩家角色】${card.userRole}：${card.userRoleDesc}\n【同行角色】${cDescs}\n【开场】${card.hookLine}\n\n为这个故事的开场生成4个风格各异的初始行动选项。\n返回JSON数组：[{"id":"1","icon":"从${iconList}选","text":"选项8-15字"},共4个]\n要求：\n1. 选项必须紧密贴合当前世界观和角色身份\n2. 4个选项风格差异大：一个谨慎/一个大胆/一个社交/一个独行\n3. 至少一个涉及与同行角色互动\n4. 语言生动，避免泛泛而谈`;
  const body = { model: config.model, messages: [{ role: "system", content: "只返回JSON数组。" }, { role: "user", content: prompt }], temperature: 0.9, max_tokens: 500 };
  const data = await apiChatCompletions(config, body, 8000);
  const content = data.choices?.[0]?.message?.content || "";
  const ma = content.match(/\[[\s\S]*\]/);
  if (!ma) throw new Error("no JSON");
  const arr = JSON.parse(ma[0]);
  if (!Array.isArray(arr) || arr.length < 2) throw new Error("bad array");
  return arr.slice(0, 4).map((c: any, i: number) => ({ id: String(i + 1), icon: c.icon || "compass", text: String(c.text || "继续") }));
}

// ───── Fallback: Template-based opening choices ─────
function templateOpeningChoices(card: RoleCard): ChoiceOption[] {
  const firstChar = card.charRoles[0];
  const TEMPLATES: Record<string, ChoiceOption[]> = {
    crimson: [
      { id: "1", icon: "shield", text: `以${card.userRole}的直觉警惕地扫视四周` },
      { id: "2", icon: "sword",  text: firstChar ? `径直走向${firstChar.charName}，质问来意` : `拔出武器，喝问暗处的人` },
      { id: "3", icon: "moon",   text: `按捺住不安，在阴影中寻找线索` },
      { id: "4", icon: "wind",   text: `假装毫不在意，暗中观察所有人` },
    ],
    violet: [
      { id: "1", icon: "compass", text: `感受空气中的魔力波动，尝试解读` },
      { id: "2", icon: "star",   text: firstChar ? `向${firstChar.charName}询问这里的秘密` : `大声念出一段古老的咒文` },
      { id: "3", icon: "shield", text: `谨慎地施展一个探测法术` },
      { id: "4", icon: "moon",   text: `闭目冥想，试图感知隐藏的存在` },
    ],
    emerald: [
      { id: "1", icon: "compass", text: `仔细观察周围的地形和植被` },
      { id: "2", icon: "wind",   text: firstChar ? `向${firstChar.charName}挥手示意同行` : `沿着小径大步向前走去` },
      { id: "3", icon: "sun",    text: `登上高处，俯瞰整片区域` },
      { id: "4", icon: "shield", text: `原地不动，倾听自然的声音` },
    ],
    amber: [
      { id: "1", icon: "compass", text: `翻看手中的地图，确认方位` },
      { id: "2", icon: "flame",  text: firstChar ? `拉住${firstChar.charName}，低声交换情报` : `点燃火把，照亮前方的通道` },
      { id: "3", icon: "star",   text: `检查随身携带的物资和装备` },
      { id: "4", icon: "wind",   text: `悄无声息地向前方摸去` },
    ],
    ocean: [
      { id: "1", icon: "compass", text: `凝视远方的水面，寻找异常` },
      { id: "2", icon: "star",   text: firstChar ? `向${firstChar.charName}打听最近发生的事` : `向附近的人打听消息` },
      { id: "3", icon: "shield", text: `深吸一口气，让自己冷静下来` },
      { id: "4", icon: "wind",   text: `沿着水边小心翼翼地前行` },
    ],
  };
  return TEMPLATES[card.theme] || TEMPLATES.crimson;
}

// ───── Floating Motes ─────
const FloatingMotes: React.FC<{ count?: number; color?: string }> = ({ count = 20, color }) => {
  const motes = useMemo(() => Array.from({ length: count }, (_, i) => ({
    id: i, x: Math.random() * 100, y: Math.random() * 100,
    s: 0.8 + Math.random() * 1.5, dur: 6 + Math.random() * 8, delay: Math.random() * 5,
    drift: -20 + Math.random() * 40,
  })), [count]);
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {motes.map(m => (
        <motion.div key={m.id} className="absolute rounded-full"
          style={{ left: `${m.x}%`, top: `${m.y}%`, width: m.s, height: m.s,
            backgroundColor: color || `rgba(${C.goldRgb},0.15)` }}
          animate={{ y: [0, m.drift, 0], opacity: [0, 0.5, 0] }}
          transition={{ duration: m.dur, delay: m.delay, repeat: Infinity, ease: "easeInOut" }}
        />
      ))}
    </div>
  );
};

// ───── Loading: Sigil Animation ─────
const LoadingAnimation: React.FC = () => {
  const [step, setStep] = useState(0);
  const labels = ["聆听命运的低语", "星辰排列成新的图案", "五条命运线逐渐清晰", "故事的种子正在萌芽"];
  useEffect(() => { const t = setInterval(() => setStep(s => (s + 1) % labels.length), 2600); return () => clearInterval(t); }, []);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
      className="flex-1 flex flex-col items-center justify-center relative"
      style={{ background: C.bg1 }}>
      <FloatingMotes count={8} />

      {/* Central sigil */}
      <div className="relative w-44 h-44 mb-12">
        <div className="absolute inset-0 rounded-full" style={{ border: `1px solid rgba(${C.goldRgb},0.15)` }} />
        {[42, 56, 72].map((r, i) => (
          <motion.div key={i} className="absolute rounded-full"
            style={{ width: r * 2, height: r * 2, left: `calc(50% - ${r}px)`, top: `calc(50% - ${r}px)`,
              border: `1px solid rgba(${C.goldRgb},${0.1 + i * 0.05})` }}
            animate={{ rotate: i % 2 === 0 ? 360 : -360 }}
            transition={{ duration: 18 - i * 4, repeat: Infinity, ease: "linear" }} />
        ))}
        {Array.from({ length: 4 }).map((_, i) => (
          <motion.div key={`orb-${i}`} className="absolute left-1/2 top-1/2"
            style={{ width: 0, height: 0 }}
            animate={{ rotate: [90 * i, 90 * i + 360] }}
            transition={{ duration: 8, repeat: Infinity, ease: "linear" }}>
            <motion.div className="rounded-full"
              style={{ width: 3, height: 3, backgroundColor: C.gold, transform: "translate(-1.5px, -56px)",
                boxShadow: `0 0 8px rgba(${C.goldRgb},0.3)` }}
              animate={{ opacity: [0.3, 0.9, 0.3] }}
              transition={{ duration: 2, delay: i * 0.5, repeat: Infinity }} />
          </motion.div>
        ))}
        <div className="absolute inset-0 flex items-center justify-center">
          <motion.div className="rounded-full"
            style={{ width: 44, height: 44, background: `radial-gradient(circle, rgba(${C.goldRgb},0.12) 0%, transparent 70%)` }}
            animate={{ scale: [1, 1.5, 1], opacity: [0.5, 0.2, 0.5] }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }} />
          <motion.div className="absolute" animate={{ rotate: [0, 360] }}
            transition={{ duration: 20, repeat: Infinity, ease: "linear" }}>
            <Sparkles size={18} style={{ color: C.gold, opacity: 0.5 }} />
          </motion.div>
        </div>
        <motion.div className="absolute inset-0 rounded-full"
          style={{ border: `1px solid rgba(${C.goldRgb},0.15)` }}
          animate={{ scale: [1, 1.4], opacity: [0.3, 0] }}
          transition={{ duration: 2.5, repeat: Infinity, ease: "easeOut" }} />
      </div>

      <motion.p className="text-[13px] tracking-[0.15em] relative z-10" style={{ color: C.text2 }}
        key={step} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
        {labels[step]}
      </motion.p>
      <div className="flex items-center gap-1.5 mt-3 relative z-10">
        {[0, 1, 2].map(i => (
          <motion.div key={i} className="w-1 h-1 rounded-full"
            style={{ backgroundColor: C.gold }}
            animate={{ opacity: [0.15, 0.6, 0.15] }}
            transition={{ duration: 1.2, delay: i * 0.3, repeat: Infinity }} />
        ))}
      </div>
    </motion.div>
  );
};

// ───── Card Face (Tarot-style) ─────
const CardFace: React.FC<{ card: RoleCard; expanded?: boolean }> = ({ card, expanded }) => {
  const t = THEME_COLORS[card.theme] || THEME_COLORS.crimson;
  const r = expanded ? 18 : 12;
  return (
    <div className="w-full h-full relative overflow-hidden flex flex-col"
      style={{
        borderRadius: r,
        background: `linear-gradient(170deg, #ffffff 0%, #fafafa 40%, rgba(${t.rgb},0.06) 100%)`,
        boxShadow: `0 4px 20px rgba(0,0,0,0.08), 0 0 0 1px rgba(${t.rgb},0.15)`,
      }}>
      {/* Decorative frame */}
      <div className="absolute inset-0 pointer-events-none" style={{ borderRadius: r }}>
        <div className="absolute top-0 left-0 right-0 h-[1px]"
          style={{ background: `linear-gradient(to right, transparent 5%, rgba(${t.rgb},0.3) 50%, transparent 95%)` }} />
        <div className="absolute" style={{ inset: expanded ? 6 : 4, borderRadius: r - 3, border: `1px solid rgba(${t.rgb},0.08)` }} />
        {!expanded && [0, 1, 2, 3].map(ci => (
          <div key={ci} className="absolute w-3 h-3" style={{
            [ci < 2 ? "top" : "bottom"]: 6,
            [ci % 2 === 0 ? "left" : "right"]: 6,
            borderTop: ci < 2 ? `1px solid rgba(${t.rgb},0.2)` : "none",
            borderBottom: ci >= 2 ? `1px solid rgba(${t.rgb},0.2)` : "none",
            borderLeft: ci % 2 === 0 ? `1px solid rgba(${t.rgb},0.2)` : "none",
            borderRight: ci % 2 !== 0 ? `1px solid rgba(${t.rgb},0.2)` : "none",
          }} />
        ))}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3/4 h-1/3"
          style={{ background: `radial-gradient(ellipse, rgba(${t.rgb},0.05) 0%, transparent 70%)` }} />
      </div>

      {expanded ? (
        <div className="flex-1 flex flex-col relative z-10">
          <div className="flex flex-col items-center pt-5 pb-3 px-4">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-2.5"
              style={{ background: `rgba(${t.rgb},0.08)`, border: `1px solid rgba(${t.rgb},0.1)`, boxShadow: `0 0 16px rgba(${t.rgb},0.06)` }}>
              <WorldIcon name={card.worldIcon} size={18} style={{ color: t.accent }} />
            </div>
            <h3 className="text-[16px] tracking-[0.1em] mb-0.5" style={{ color: C.text1, fontWeight: 700 }}>{card.worldName}</h3>
            <div className="w-16 h-[1px] my-1.5" style={{ background: `linear-gradient(to right, transparent, rgba(${t.rgb},0.3), transparent)` }} />
            <p className="text-[11px] leading-relaxed text-center max-w-[85%]" style={{ color: C.text3 }}>{card.worldDesc}</p>
          </div>
          <div className="flex-1 overflow-y-auto px-5 pb-4" style={{ WebkitOverflowScrolling: "touch" }} onPointerDown={e => e.stopPropagation()}>
            <div className="rounded-xl p-3.5 mb-3" style={{ background: `rgba(${t.rgb},0.03)`, border: `1px solid rgba(${t.rgb},0.06)` }}>
              <span className="text-[8px] tracking-[0.25em] uppercase block mb-1" style={{ color: t.accent, opacity: 0.6 }}>YOUR ROLE</span>
              <h4 className="text-[14px]" style={{ color: C.text1, fontWeight: 600 }}>{card.userRole}</h4>
              <p className="text-[11px] mt-0.5 leading-relaxed" style={{ color: C.text3 }}>{card.userRoleDesc}</p>
              {card.userMission && (
                <div className="mt-2 flex items-start gap-1.5 px-2.5 py-2 rounded-lg" style={{ background: `rgba(${t.rgb},0.06)`, border: `1px dashed rgba(${t.rgb},0.15)` }}>
                  <Target size={11} className="mt-0.5 shrink-0" style={{ color: t.accent, opacity: 0.7 }} />
                  <div>
                    <span className="text-[8px] tracking-[0.15em] uppercase block mb-0.5" style={{ color: t.accent, opacity: 0.5 }}>SECRET MISSION</span>
                    <p className="text-[10px] leading-relaxed" style={{ color: C.text2 }}>{card.userMission}</p>
                  </div>
                </div>
              )}
            </div>
            {card.charRoles.length > 0 && (
              <div className="mb-3">
                <span className="text-[8px] tracking-[0.25em] uppercase block mb-2 px-1" style={{ color: t.accent, opacity: 0.5 }}>COMPANIONS</span>
                <div className="space-y-1.5">
                  {card.charRoles.map((cr, i) => (
                    <div key={i} className="px-1">
                      <div className="flex items-center gap-2.5">
                        <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: t.accent, opacity: 0.35 }} />
                        <span className="text-[12px]" style={{ color: C.text2, fontWeight: 500 }}>{cr.charName}</span>
                        <span className="text-[10px]" style={{ color: C.text4 }}>{cr.role}</span>
                      </div>
                      {cr.mission && (
                        <div className="ml-4 mt-0.5 flex items-center gap-1 opacity-70">
                          <Eye size={9} style={{ color: C.text4 }} />
                          <span className="text-[9px]" style={{ color: C.text4 }}>{cr.mission}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="rounded-xl px-3.5 py-3 relative"
              style={{ background: `linear-gradient(135deg, rgba(${t.rgb},0.04), rgba(${t.rgb},0.01))`, border: `1px solid rgba(${t.rgb},0.06)` }}>
              <div className="text-[14px] absolute -top-1 left-3 leading-none" style={{ color: `rgba(${t.rgb},0.2)` }}>"</div>
              <p className="text-[11px] italic leading-[1.8]" style={{ color: C.text2 }}>{card.hookLine}</p>
            </div>
            {card.statNames && (
              <div className="flex flex-wrap gap-1.5 mt-2.5">
                {getActiveKeys(card).map((k, i) => { const Icon = getStatIcon(i); return (
                  <span key={k} className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[8px]"
                    style={{ background: `rgba(${t.rgb},0.05)`, color: C.text3, border: `1px solid rgba(${t.rgb},0.08)` }}>
                    <Icon size={8} /> {card.statNames?.[k] || k}
                  </span>
                ); })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center relative z-10 px-2 py-3">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center mb-1.5"
            style={{ background: `rgba(${t.rgb},0.08)`, border: `1px solid rgba(${t.rgb},0.08)` }}>
            <WorldIcon name={card.worldIcon} size={13} style={{ color: t.accent }} />
          </div>
          <span className="text-[11px] tracking-wide text-center mb-0.5" style={{ color: C.text1, fontWeight: 700 }}>{card.worldName}</span>
          <div className="w-8 h-[1px] my-1" style={{ background: `linear-gradient(to right, transparent, rgba(${t.rgb},0.25), transparent)` }} />
          <span className="text-[9px] text-center" style={{ color: C.text3, fontWeight: 500 }}>{card.userRole}</span>
        </div>
      )}
      <FloatingMotes count={expanded ? 3 : 0} color={`rgba(${t.rgb},0.12)`} />
    </div>
  );
};

// ───── Mist Card (sealed back face) ─────
const MistCard: React.FC<{ index: number; compact?: boolean }> = ({ index, compact }) => {
  const r = compact ? 12 : 18;
  const mistColors = [
    { base: "180,170,210", accent: "140,120,190" },
    { base: "170,185,210", accent: "110,140,190" },
    { base: "175,195,170", accent: "120,165,110" },
    { base: "210,180,160", accent: "190,140,100" },
    { base: "160,185,210", accent: "100,150,200" },
  ];
  const mc = mistColors[index % 5];

  const fogLayers = useMemo(() => Array.from({ length: 3 }, (_, i) => ({
    id: i, x: 20 + Math.random() * 60, y: 25 + Math.random() * 50,
    w: 70 + Math.random() * 60, h: 35 + Math.random() * 40,
    dur: 6 + Math.random() * 5, delay: Math.random() * 2, drift: -12 + Math.random() * 24,
  })), []);

  return (
    <div className="w-full h-full relative overflow-hidden flex items-center justify-center"
      style={{
        borderRadius: r,
        background: `radial-gradient(ellipse at 50% 40%, rgba(${mc.base},0.3) 0%, #e8e8e8 70%)`,
        boxShadow: `0 4px 16px rgba(0,0,0,0.06), 0 0 0 1px rgba(${mc.accent},0.12)`,
      }}>
      <div className="absolute" style={{ inset: compact ? 4 : 6, borderRadius: r - 3, border: `1px solid rgba(${mc.accent},0.08)` }} />
      {fogLayers.map(f => (
        <motion.div key={f.id} className="absolute rounded-full pointer-events-none"
          style={{
            left: `${f.x}%`, top: `${f.y}%`, width: f.w, height: f.h,
            background: `radial-gradient(ellipse, rgba(${mc.accent},0.12) 0%, transparent 70%)`,
            filter: "blur(8px)", transform: "translate(-50%, -50%)",
          }}
          animate={{ x: [0, f.drift, 0], y: [0, -f.drift * 0.5, 0], opacity: [0.3, 0.7, 0.3] }}
          transition={{ duration: f.dur, delay: f.delay, repeat: Infinity, ease: "easeInOut" }}
        />
      ))}
      {Array.from({ length: 3 }).map((_, i) => (
        <motion.div key={`p-${i}`} className="absolute rounded-full"
          style={{
            width: 1.5, height: 1.5,
            left: `${25 + i * 25}%`, top: `${30 + i * 15}%`,
            backgroundColor: `rgba(${mc.accent},0.3)`,
          }}
          animate={{ y: [0, -15, 0], opacity: [0, 0.6, 0] }}
          transition={{ duration: 4, delay: i * 1.2, repeat: Infinity }}
        />
      ))}
      <div className="relative z-10 flex flex-col items-center gap-2">
        <motion.div animate={{ opacity: [0.3, 0.6, 0.3], scale: [0.95, 1.05, 0.95] }}
          transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}>
          <div className="w-10 h-10 rounded-full flex items-center justify-center"
            style={{ background: `rgba(${mc.accent},0.1)`, border: `1px solid rgba(${mc.accent},0.15)` }}>
            <span className="text-[16px]" style={{ color: `rgba(${mc.accent},0.5)` }}>?</span>
          </div>
        </motion.div>
        {!compact && (
          <motion.span className="text-[8px] tracking-[0.3em] uppercase"
            style={{ color: `rgba(${mc.accent},0.3)` }}
            animate={{ opacity: [0.2, 0.5, 0.2] }} transition={{ duration: 3, repeat: Infinity }}>
            sealed
          </motion.span>
        )}
      </div>
      <div className="absolute inset-0 pointer-events-none" style={{
        borderRadius: r, background: "radial-gradient(ellipse at center, transparent 40%, rgba(255,255,255,0.3) 100%)",
      }} />
    </div>
  );
};

// ───── Fan Card Layout ─────
const FanCards: React.FC<{
  cards: RoleCard[]; mode: "blind" | "open";
  onSelect: (i: number) => void;
}> = ({ cards, mode, onSelect }) => {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  // Blind mode: track which card has been revealed (mist dissolved)
  const [revealedIndex, setRevealedIndex] = useState<number | null>(null);
  // Dissolving animation in progress
  const [dissolving, setDissolving] = useState(false);
  const count = cards.length;

  // Fan geometry
  const fanAngles = useMemo(() => {
    const spread = Math.min(count * 9, 40);
    return cards.map((_, i) => {
      const norm = count > 1 ? (i / (count - 1) - 0.5) * 2 : 0;
      return {
        rotate: norm * spread,
        x: norm * (count > 3 ? 32 : 22),
        y: Math.abs(norm) * 22,
      };
    });
  }, [count, cards]);

  const handleTap = (i: number) => {
    if (expandedIndex !== null) return;
    setExpandedIndex(i);
  };

  // Blind mode: "揭示命运" — dissolve mist, then lock
  const handleReveal = () => {
    if (expandedIndex === null || dissolving) return;
    setDissolving(true);
    const idx = expandedIndex;
    setTimeout(() => {
      setRevealedIndex(idx);
      setDissolving(false);
    }, 1000);
  };

  // Final confirm — enter portal
  const handleConfirm = () => {
    if (expandedIndex === null) return;
    onSelect(expandedIndex);
  };

  const tc = expandedIndex !== null ? THEME_COLORS[cards[expandedIndex]?.theme] || THEME_COLORS.crimson : null;
  // Determine expanded card state
  const isBlindSealed = mode === "blind" && expandedIndex !== null && revealedIndex !== expandedIndex && !dissolving;
  const isBlindRevealed = mode === "blind" && expandedIndex !== null && revealedIndex === expandedIndex;

  return (
    <div className="flex-1 flex flex-col relative overflow-hidden">
      {/* Fan view */}
      <div className="flex-1 flex items-center justify-center relative">
        {cards.map((card, i) => {
          const a = fanAngles[i];
          const isExpanded = expandedIndex === i;
          const isHidden = expandedIndex !== null && expandedIndex !== i;

          // Determine what to render in the card slot
          const showCardFace = isExpanded && (mode === "open" || revealedIndex === i);
          const showDissolve = isExpanded && dissolving && expandedIndex === i;

          return (
            <motion.div key={card.id}
              className="absolute cursor-pointer"
              style={{
                width: 130, height: 190, maxWidth: 320,
                zIndex: isExpanded ? 50 : 10 + i,
                transformOrigin: "bottom center",
              }}
              animate={isExpanded ? {
                x: 0, y: -20, rotate: 0,
                width: "85vw", height: "70vh",
                scale: 1, opacity: 1,
              } : {
                x: a.x, y: a.y, rotate: a.rotate,
                width: 130, height: 190,
                scale: isHidden ? 0.7 : 1,
                opacity: isHidden ? 0 : 1,
              }}
              transition={{ type: "spring", stiffness: 220, damping: 26 }}
              onClick={() => handleTap(i)}>
              <div className="w-full h-full relative">
                {showDissolve ? (
                  /* Dissolving: mist fades out, card face fades in */
                  <div className="w-full h-full relative">
                    <div className="absolute inset-0">
                      <CardFace card={card} expanded />
                    </div>
                    <motion.div className="absolute inset-0"
                      initial={{ opacity: 1 }}
                      animate={{ opacity: 0 }}
                      transition={{ duration: 0.9, ease: "easeOut" }}>
                      <MistCard index={i} compact={false} />
                    </motion.div>
                  </div>
                ) : showCardFace ? (
                  <CardFace card={card} expanded={isExpanded} />
                ) : (
                  /* Compact fan or blind-sealed expanded: always mist */
                  <MistCard index={i} compact={!isExpanded} />
                )}
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Expanded overlay */}
      <AnimatePresence>
        {expandedIndex !== null && !dissolving && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="absolute inset-0 z-40 pointer-events-none"
            style={{ background: "rgba(0,0,0,0.4)" }}>
            {/* Backdrop: open mode can dismiss; blind revealed cannot; blind sealed cannot */}
            <div className="absolute inset-0 pointer-events-auto"
              onClick={() => { if (mode === "open") setExpandedIndex(null); }} />
            <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.12 }}
              className="absolute bottom-6 left-0 right-0 flex justify-center gap-3 pointer-events-auto px-6 z-50">

              {/* Open mode: 收起 + 踏入此命运 */}
              {mode === "open" && (
                <>
                  <button onClick={() => setExpandedIndex(null)}
                    className="flex-1 py-3 rounded-xl text-[13px] active:opacity-80"
                    style={{ background: "#fff", color: C.text2, fontWeight: 600, border: `1px solid ${C.border}` }}>
                    收起
                  </button>
                  <button onClick={handleConfirm}
                    className="flex-1 py-3 rounded-xl text-[13px] active:opacity-80"
                    style={{ background: tc?.accent || C.gold, color: "#fff", fontWeight: 600 }}>
                    踏入此命运
                  </button>
                </>
              )}

              {/* Blind sealed: only 揭示命运 */}
              {isBlindSealed && (
                <button onClick={handleReveal}
                  className="flex-1 py-3 rounded-xl text-[13px] active:opacity-80"
                  style={{ background: C.gold, color: "#fff", fontWeight: 600 }}>
                  揭示命运
                </button>
              )}

              {/* Blind revealed: only 踏入命运 (no going back) */}
              {isBlindRevealed && (
                <button onClick={handleConfirm}
                  className="flex-1 py-3 rounded-xl text-[13px] active:opacity-80"
                  style={{ background: tc?.accent || C.gold, color: "#fff", fontWeight: 600 }}>
                  踏入此命运
                </button>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

// ───── Portal ─────
const PortalAnimation: React.FC<{ card: RoleCard; onComplete: () => void }> = ({ card, onComplete }) => {
  const t = THEME_COLORS[card.theme] || THEME_COLORS.crimson;
  useEffect(() => { const tmr = setTimeout(onComplete, 2800); return () => clearTimeout(tmr); }, [onComplete]);
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="absolute inset-0 z-50 flex items-center justify-center overflow-hidden"
      style={{ background: C.bg1 }}>
      {[0, 1, 2].map(i => (
        <motion.div key={i} className="absolute rounded-full"
          style={{ border: `1px solid rgba(${t.rgb},0.2)` }}
          initial={{ width: 10, height: 10, opacity: 0 }}
          animate={{ width: [10, 300], height: [10, 300], opacity: [0.5, 0] }}
          transition={{ duration: 2.5, delay: i * 0.5, repeat: Infinity, ease: "easeOut" }} />
      ))}
      <motion.div className="z-10 text-center"
        initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: [0.7, 1.04, 1], opacity: 1 }}
        transition={{ duration: 1.5 }}>
        <motion.div className="mb-5 flex justify-center"
          animate={{ y: [0, -6, 0] }} transition={{ duration: 3, repeat: Infinity }}>
          <WorldIcon name={card.worldIcon} size={32} style={{ color: t.accent, opacity: 0.6 }} />
        </motion.div>
        <h2 className="text-[18px] tracking-[0.15em] mb-1.5" style={{ color: C.text1, fontWeight: 700 }}>{card.worldName}</h2>
        <motion.p className="text-[11px] tracking-[0.2em]"
          style={{ color: C.text3 }}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }}>
          命运之门已开启
        </motion.p>
      </motion.div>
      <FloatingMotes count={6} color={`rgba(${t.rgb},0.18)`} />
    </motion.div>
  );
};

// ───── Relationship Bar ─────
const RelationBar: React.FC<{ meter: RelationshipMeter }> = ({ meter }) => (
  <div className="flex items-center gap-2 text-[11px]">
    <img src={meter.charAvatar} className="w-5 h-5 rounded-full object-cover shrink-0" style={{ border: `1px solid ${C.border}` }} alt="" />
    <span className="w-12 truncate" style={{ color: C.text3 }}>{meter.charName}</span>
    <div className="flex-1 h-1 rounded-full overflow-hidden" style={{ background: "#e8e8e8" }}>
      <motion.div className="h-full rounded-full"
        style={{ background: meter.value >= 60 ? `linear-gradient(to right, #555, #1a1a1a)` : meter.value >= 30 ? `linear-gradient(to right, #aaa, #777)` : `linear-gradient(to right, #ccc, #aaa)` }}
        animate={{ width: `${meter.value}%` }} transition={{ duration: 0.5 }} />
    </div>
    <span className="w-6 text-right" style={{ color: C.text4 }}>{meter.value}</span>
  </div>
);

// ───── Event Card ─────
const EventCardPopup: React.FC<{ event: EventCard; onDismiss: () => void }> = ({ event, onDismiss }) => (
  <motion.div initial={{ y: 20, opacity: 0, scale: 0.97 }} animate={{ y: 0, opacity: 1, scale: 1 }}
    exit={{ y: -10, opacity: 0 }} transition={{ type: "spring", damping: 22 }} className="mx-2 mb-2">
    <div className="rounded-2xl p-3.5 cursor-pointer relative overflow-hidden"
      style={{ background: "#f5f5f5", border: `1px solid ${C.border}` }}
      onClick={onDismiss}>
      <div className="flex items-start gap-2.5">
        <motion.div animate={{ scale: [1, 1.12, 1] }} transition={{ duration: 1, repeat: 2 }}>
          <Zap size={16} style={{ color: C.text3 }} className="mt-0.5" />
        </motion.div>
        <div className="flex-1">
          <span className="text-[9px] tracking-[0.15em] uppercase block mb-0.5" style={{ color: C.text3, fontWeight: 600 }}>突发事件</span>
          <p className="text-[12px] leading-relaxed" style={{ color: C.text2 }}>{event.text}</p>
        </div>
      </div>
    </div>
  </motion.div>
);

// ───── Save/Load Panel ─────
const SaveLoadPanel: React.FC<{
  mode: "save" | "load"; onClose: () => void;
  onSave: (slot: number) => void; onLoad: (save: SaveData) => void; onDelete: (slot: number) => void;
}> = ({ mode, onClose, onSave, onLoad, onDelete }) => {
  const saves = getAllSaves();
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="absolute inset-0 z-50 flex flex-col"
      style={{ background: C.bg1 }}>
      <div className="shrink-0 h-14 px-4 flex items-center justify-between bg-white/70 backdrop-blur-xl">
        <div className="flex items-center gap-1">
          <button onClick={onClose} className="p-2 -ml-2 rounded-full hover:bg-black/5 active:scale-95 transition-all text-gray-900">
            <X size={24} />
          </button>
          <span className="ml-1">
            <span className="text-[10px] uppercase tracking-[2px] text-gray-400 block" style={{ lineHeight: 1 }}>
              {mode === "save" ? "SAVE PROGRESS" : "LOAD GAME"}
            </span>
            <span className="text-[#0a0a0a] tracking-tight" style={{ fontFamily: "'Playfair Display', serif", fontSize: 28, fontWeight: 500, letterSpacing: "-0.5px", lineHeight: 1 }}>
              {mode === "save" ? "Save." : "Load."}
            </span>
          </span>
        </div>
        <div className="w-6" />
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2.5" style={{ WebkitOverflowScrolling: "touch" }}>
        {saves.map((save, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
            className="rounded-2xl overflow-hidden"
            style={{ background: save ? C.surfaceHover : C.surface, border: `1px solid ${save ? C.borderLight : C.border}` }}>
            {save ? (
              <div className="p-3.5">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg flex items-center justify-center"
                      style={{ background: `rgba(${THEME_COLORS[save.card.theme]?.rgb || C.goldRgb},0.08)` }}>
                      <WorldIcon name={save.card.worldIcon} size={13} style={{ color: THEME_COLORS[save.card.theme]?.accent || C.gold }} />
                    </div>
                    <div>
                      <h4 className="text-[13px]" style={{ color: C.text1, fontWeight: 600 }}>{save.card.worldName}</h4>
                      <span className="text-[10px]" style={{ color: C.text4 }}>{save.card.userRole}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[8px] px-1 py-0.5 rounded" style={{ background: save.playMode === "story" ? "#f0f0f0" : `rgba(${C.goldRgb},0.08)`, color: save.playMode === "story" ? C.text4 : C.gold, fontWeight: 500 }}>
                      {save.playMode === "story" ? "剧情" : "养成"}
                    </span>
                    <span className="text-[9px]" style={{ color: C.text4 }}>#{i + 1}</span>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-[10px] mb-2" style={{ color: C.text4 }}>
                  <span className="flex items-center gap-1"><Clock size={9} />{formatSaveTime(save.timestamp)}</span>
                  <span>第 {save.turnCount} 回合</span>
                </div>
                {(() => {
                  const ln = [...save.messages].reverse().find(m => m.type === "narration");
                  return ln ? <p className="text-[10px] leading-relaxed line-clamp-2 mb-3 italic" style={{ color: C.text4 }}>{ln.text.slice(0, 80)}{ln.text.length > 80 ? "..." : ""}</p> : null;
                })()}
                <div className="flex gap-2">
                  {mode === "load" ? (
                    <button onClick={() => onLoad(save)} className="flex-1 py-2 rounded-lg text-[11px] active:opacity-80"
                      style={{ background: C.gold, color: "#fff", fontWeight: 600 }}>
                      继续冒险
                    </button>
                  ) : (
                    <button onClick={() => { if (confirm("覆盖此存档？")) onSave(i); }} className="flex-1 py-2 rounded-lg text-[11px] active:opacity-80"
                      style={{ background: "#f5f5f5", color: C.text1, fontWeight: 600, border: `1px solid ${C.border}` }}>
                      覆盖保存
                    </button>
                  )}
                  <button onClick={() => { if (confirm("删除此存档？")) onDelete(i); }} className="px-3 py-2 rounded-lg active:opacity-80"
                    style={{ background: "rgba(200,60,60,0.05)", border: "1px solid rgba(200,60,60,0.08)" }}>
                    <Trash2 size={12} style={{ color: "rgba(200,80,80,0.4)" }} />
                  </button>
                </div>
              </div>
            ) : mode === "save" ? (
              <button onClick={() => onSave(i)} className="w-full p-3.5 flex items-center gap-3 active:opacity-80">
                <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ border: `1px dashed ${C.border}` }}>
                  <Archive size={12} style={{ color: C.text4 }} />
                </div>
                <div className="text-left">
                  <span className="text-[12px]" style={{ color: C.text3 }}>空档位 #{i + 1}</span>
                  <p className="text-[10px]" style={{ color: C.text4 }}>点击保存</p>
                </div>
              </button>
            ) : (
              <div className="p-3.5 flex items-center gap-3 opacity-30">
                <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ border: `1px dashed ${C.border}` }}>
                  <Archive size={12} style={{ color: C.text4 }} />
                </div>
                <span className="text-[12px]" style={{ color: C.text4 }}>空档位 #{i + 1}</span>
              </div>
            )}
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
};

// ───── Main Component ─────
interface RolePlayAppProps {
  personas: Persona[];
  onBack: () => void;
  worldBookCategories?: WorldBookCategory[];
  worldBookEntries?: WorldBookEntry[];
  userGender?: string;
}

export const RolePlayApp: React.FC<RolePlayAppProps> = ({ personas, onBack, worldBookCategories = [], worldBookEntries = [], userGender }) => {
  const [phase, setPhase] = useState<Phase>("select");
  const [selectedChars, setSelectedChars] = useState<string[]>([]);
  const [mode, setMode] = useState<"blind" | "open">("open");
  const [playMode, setPlayMode] = useState<PlayMode>("rpg");
  const [customWorldText, setCustomWorldText] = useState("");
  const [selectedWBCategoryId, setSelectedWBCategoryId] = useState<string | null>(null);
  const [cards, setCards] = useState<RoleCard[]>([]);
  const [selectedCardIndex, setSelectedCardIndex] = useState<number | null>(null);
  const [storyMessages, setStoryMessages] = useState<StoryMessage[]>([]);
  const [relationships, setRelationships] = useState<RelationshipMeter[]>([]);
  const [currentChoices, setCurrentChoices] = useState<ChoiceOption[]>([]);
  const [currentEvent, setCurrentEvent] = useState<EventCard | null>(null);
  const [customInput, setCustomInput] = useState("");
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [turnCount, setTurnCount] = useState(0);
  const [endingType, setEndingType] = useState<string | null>(null);
  const [missionCompleter, setMissionCompleter] = useState<{ name: string; mission: string; isUser: boolean } | null>(null);
  const [missionProgress, setMissionProgress] = useState<{ user: number; chars: { charName: string; progress: number }[] }>({ user: 50, chars: [] });
  const [playerStats, setPlayerStats] = useState<DynStats>(buildDefaultStats(DEFAULT_STAT_KEYS));
  const [expPoints, setExpPoints] = useState(0);
  const [showStatsPanel, setShowStatsPanel] = useState(false);
  const [showTrainingPanel, setShowTrainingPanel] = useState(false);
  const [showMissionPanel, setShowMissionPanel] = useState(false);
  const [showEndingGallery, setShowEndingGallery] = useState(false);
  const [showRelationships, setShowRelationships] = useState(false);
  const [musicOn, setMusicOn] = useState(true);
  const [showSavePanel, setShowSavePanel] = useState(false);
  const [savePanelMode, setSavePanelMode] = useState<"save" | "load">("save");
  const [storySummary, setStorySummary] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const prefetchedChoicesRef = useRef<ChoiceOption[] | null>(null);

  const activeCard = selectedCardIndex !== null ? cards[selectedCardIndex] : null;
  const hasSaves = getAllSaves().some(s => s !== null);

  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [storyMessages, currentChoices, currentEvent]);

  useEffect(() => {
    if ((phase === "play" || phase === "portal") && activeCard && musicOn) ambientMusic.start(activeCard.theme);
    else if (phase !== "play" && phase !== "portal") ambientMusic.stop();
  }, [phase, activeCard, musicOn]);

  useEffect(() => () => { ambientMusic.stop(); }, []);

  const toggleMusic = () => {
    if (musicOn) { ambientMusic.stop(); setMusicOn(false); }
    else { if (activeCard) ambientMusic.start(activeCard.theme); setMusicOn(true); }
  };

  const openSavePanel = (m: "save" | "load") => { setSavePanelMode(m); setShowSavePanel(true); };

  const handleSaveToSlot = (slot: number) => {
    if (!activeCard) return;
    writeSave(slot, { slot, card: activeCard, messages: storyMessages, relationships, currentChoices, turnCount, selectedChars, timestamp: Date.now(), storySummary, missionProgress, playerStats, expPoints, playMode });
    toast.success(`已保存到档位 #${slot + 1}`);
    setShowSavePanel(false);
  };

  const handleLoadSave = (save: SaveData) => {
    ambientMusic.stop();
    setCards([save.card]); setSelectedCardIndex(0); setStoryMessages(save.messages);
    setRelationships(save.relationships); setCurrentChoices(save.currentChoices);
    setTurnCount(save.turnCount); setSelectedChars(save.selectedChars);
    setStorySummary(save.storySummary || "");
    setCurrentEvent(null); setShowCustomInput(false); setCustomInput(""); setEndingType(null); setMissionCompleter(null);
    setMissionProgress(save.missionProgress || { user: 50, chars: [] }); setPlayerStats({ ...buildDefaultStats(getActiveKeys(save.card)), ...(save.playerStats || {}) }); setExpPoints(save.expPoints || 0); setShowStatsPanel(false); setShowTrainingPanel(false); setShowMissionPanel(false);
    setPlayMode(save.playMode || "rpg");
    setShowSavePanel(false); setPhase("play");
    toast.success("已读取存档");
  };

  const handleDeleteSave = (slot: number) => {
    writeSave(slot, null); toast.success("已删除");
    setShowSavePanel(false);
    setTimeout(() => { setSavePanelMode(savePanelMode); setShowSavePanel(true); }, 50);
  };

  const availablePersonas = personas.filter(p => !p.isGroup && !p.isStub && !p.isStranger);
  const toggleChar = (id: string) => setSelectedChars(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);

  const resetAll = () => {
    ambientMusic.stop();
    setPhase("select"); setCards([]); setSelectedCardIndex(null); setStoryMessages([]);
    setCurrentChoices([]); setRelationships([]);
    setTurnCount(0); setEndingType(null); setMissionCompleter(null); setCurrentEvent(null);
    setMissionProgress({ user: 50, chars: [] }); setPlayerStats(buildDefaultStats(DEFAULT_STAT_KEYS)); setExpPoints(0); setShowStatsPanel(false); setShowTrainingPanel(false); setShowMissionPanel(false); setShowEndingGallery(false);
    setShowCustomInput(false); setCustomInput(""); setStorySummary("");
    setCustomWorldText(""); setSelectedWBCategoryId(null);
    setPlayMode("rpg");
    prefetchedChoicesRef.current = null;
  };

  // Build worldview context text for custom mode
  const getCustomWorldContext = (): string | undefined => {
    if (!selectedWBCategoryId) return customWorldText.trim() || undefined;
    const entries = worldBookEntries.filter(e => e.categoryId === selectedWBCategoryId && e.enabled !== false);
    if (!entries.length) return customWorldText.trim() || undefined;
    const catName = worldBookCategories.find(c => c.id === selectedWBCategoryId)?.name || "";
    const combined = entries.map(e => `【${e.title}】${e.content}`).join("\n");
    const extra = customWorldText.trim() ? `\n\n【附加设定】${customWorldText.trim()}` : "";
    return `[世界书：${catName}]\n${combined}${extra}`;
  };

  const handleGenerateCards = async (worldCtx?: string) => {
    setPhase("loading");
    const config = getActiveConfig();
    const sel = personas.filter(p => selectedChars.includes(p.id));
    if (!config) {
      await new Promise(r => setTimeout(r, 2500));
      setCards(DEMO_CARDS.map(c => ({ ...c, charRoles: sel.map(p => ({ charId: p.id, charName: p.name, role: "神秘角色", roleDesc: "身份成谜" })) })));
      setPhase("cards"); return;
    }
    try {
      const ai = await generateCardsViaAI(sel, config, worldCtx, userGender);
      setCards(ai.map((c, i) => ({ ...c, id: String(i + 1), theme: c.theme || ["crimson", "violet", "emerald", "amber", "ocean"][i], charRoles: c.charRoles?.length ? c.charRoles : sel.map(p => ({ charId: p.id, charName: p.name, role: "神秘角色", roleDesc: "身份未知" })) })));
      setPhase("cards");
    } catch (e: any) {
      toast.error("生成失败：" + (e.message || "请重试"));
      setCards(DEMO_CARDS.map(c => ({ ...c, charRoles: sel.map(p => ({ charId: p.id, charName: p.name, role: "神秘角色", roleDesc: "身份未知" })) })));
      setPhase("cards");
    }
  };

  const handleCardSelect = (index: number) => {
    setSelectedCardIndex(index);
    setPhase("portal");
    // Pre-fetch opening choices during portal animation (2.8s)
    prefetchedChoicesRef.current = null;
    const card = cards[index];
    if (card) {
      const config = getActiveConfig();
      if (config) {
        const sel = personas.filter(p => selectedChars.includes(p.id));
        const chars = (card.charRoles || []).map(cr => {
          const persona = sel.find(p => p.id === cr.charId);
          return { name: cr.charName, role: cr.role, roleDesc: cr.roleDesc };
        });
        generateOpeningChoices(config, card, chars)
          .then(choices => { prefetchedChoicesRef.current = choices; })
          .catch(() => { /* fall back to template in handlePortalComplete */ });
      }
    }
  };

  const handlePortalComplete = useCallback(() => {
    if (!activeCard) return;
    const sel = personas.filter(p => selectedChars.includes(p.id));
    setRelationships(sel.map(p => {
      const cr = activeCard.charRoles.find(c => c.charId === p.id);
      return { charId: p.id, charName: cr?.charName || p.name, charAvatar: p.avatar, value: 50, label: "好感" };
    }));
    setStoryMessages([{
      id: "opening", sender: "narrator", senderName: "旁白",
      text: `【${activeCard.worldName}】${activeCard.worldDesc}\n\n你是「${activeCard.userRole}」—— ${activeCard.userRoleDesc}。${activeCard.userMission ? `\n\n🎯 你的秘密任务：${activeCard.userMission}` : ""}\n\n${activeCard.hookLine}`,
      type: "narration"
    }]);
    setMissionProgress({
      user: 50,
      chars: activeCard.charRoles.filter(cr => cr.mission).map(cr => ({ charName: cr.charName, progress: 50 }))
    });
    if (playMode === "rpg") {
      setPlayerStats(buildDefaultStats(getActiveKeys(activeCard)));
    }
    // Use AI-generated choices if ready, otherwise use theme-aware templates
    const openingChoices = prefetchedChoicesRef.current || templateOpeningChoices(activeCard);
    prefetchedChoicesRef.current = null;
    setCurrentChoices(openingChoices);
    setPhase("play");
  }, [activeCard, selectedChars, personas, playMode]);

  const handleChoice = async (choiceText: string) => {
    if (isAiThinking) return;
    const userMsg: StoryMessage = { id: `user-${Date.now()}`, sender: "user", senderName: activeCard?.userRole || "你", text: choiceText, type: "choice" };
    setStoryMessages(prev => [...prev, userMsg]);
    setCurrentChoices([]); setCurrentEvent(null); setShowCustomInput(false); setCustomInput("");
    setIsAiThinking(true); setTurnCount(t => t + 1);

    const config = getActiveConfig();
    if (!config) {
      await new Promise(r => setTimeout(r, 1500));
      setStoryMessages(prev => [...prev, { id: `narr-${Date.now()}`, sender: "narrator", senderName: "旁白", text: "空气中弥漫着紧张的气息。你的选择引发了一连串意想不到的反应…", type: "narration" }]);
      const sel = personas.filter(p => selectedChars.includes(p.id));
      if (sel.length > 0) { const sp = sel[0]; const cr = activeCard?.charRoles.find(c => c.charId === sp.id); setStoryMessages(prev => [...prev, { id: `ch-${Date.now()}`, sender: sp.id, senderName: cr?.charName || sp.name, senderAvatar: sp.avatar, text: "「有意思…没想到你会这么做。」", type: "dialogue" }]); }
      if (Math.random() > 0.6) setCurrentEvent({ text: "远处传来一声沉闷的爆炸，大地微微颤抖…", icon: "flame" });
      setCurrentChoices([{ id: "1", icon: "sword", text: "做好战斗准备" }, { id: "2", icon: "wind", text: "趁乱赶紧撤离" }, { id: "3", icon: "shield", text: "向对方伸出援手" }, { id: "4", icon: "compass", text: "仔细调查异常" }]);
      setIsAiThinking(false); return;
    }
    try {
      const sel = personas.filter(p => selectedChars.includes(p.id));
      const chars = (activeCard?.charRoles || []).map(cr => {
        const persona = sel.find(p => p.id === cr.charId);
        return { name: cr.charName, role: cr.role, roleDesc: cr.roleDesc, personality: persona?.desc?.slice(0, 150) || "", mission: cr.mission };
      });
      // Auto-summarize if history is long
      const allMsgs = [...storyMessages, userMsg];
      let currentSummary = storySummary;
      let msgsForAI = allMsgs;
      if (allMsgs.length > SUMMARY_THRESHOLD) {
        try {
          const sumResult = await summarizeHistory(config, allMsgs, storySummary, activeCard?.userRole || "你");
          currentSummary = sumResult.summary;
          msgsForAI = sumResult.trimmedHistory;
          setStorySummary(sumResult.summary);
          setStoryMessages(sumResult.trimmedHistory);
        } catch { /* keep original if summarize fails */ }
      }
      const isStoryOnly = playMode === "story";
      const aKeys = getActiveKeys(activeCard);
      const aNames = getStatNames(activeCard);
      const result = await continueStory(config, `${activeCard?.worldName}：${activeCard?.worldDesc}`, msgsForAI, choiceText, chars, activeCard?.userRole || "你", relationships, currentSummary, activeCard?.userMission, missionProgress, isStoryOnly ? undefined : playerStats, isStoryOnly, isStoryOnly ? undefined : aKeys, isStoryOnly ? undefined : aNames);
      if (result.narration) setStoryMessages(prev => [...prev, { id: `n-${Date.now()}`, sender: "narrator", senderName: "旁白", text: result.narration, type: "narration" }]);
      if (result.charDialogues?.length) {
        const sel = personas.filter(p => selectedChars.includes(p.id));
        for (const cd of result.charDialogues) {
          const persona = sel.find(p => { const cr = activeCard?.charRoles.find(c => c.charId === p.id); return cr?.charName === cd.charName || p.name === cd.charName; });
          setStoryMessages(prev => [...prev, { id: `c-${Date.now()}-${Math.random()}`, sender: persona?.id || "unknown", senderName: cd.charName, senderAvatar: persona?.avatar, text: cd.text, type: "dialogue" }]);
        }
      }
      if (result.relationChanges?.length) setRelationships(prev => prev.map(r => { const ch = result.relationChanges.find(rc => rc.charName === r.charName); return ch ? { ...r, value: Math.max(0, Math.min(100, r.value + ch.delta)) } : r; }));
      // RPG-only: mission progress, stats, threshold events
      let newStats = { ...playerStats };
      // Compute new mission progress locally to avoid stale state in ending check
      const newUserProgress = result.missionProgress ? Math.max(0, Math.min(100, result.missionProgress.user ?? missionProgress.user)) : missionProgress.user;
      if (result.missionProgress) {
        setMissionProgress({
          user: newUserProgress,
          chars: result.missionProgress.chars?.length ? result.missionProgress.chars.map(c => ({
            charName: c.charName, progress: Math.max(0, Math.min(100, c.progress))
          })) : missionProgress.chars
        });
      }
      if (!isStoryOnly) {
        if (result.statChanges) {
          for (const k of aKeys) {
            if (result.statChanges[k]) newStats[k] = Math.max(0, Math.min(100, (playerStats[k] ?? 50) + (result.statChanges[k] || 0)));
          }
          setPlayerStats(newStats);
        }
        if (result.expGained) setExpPoints(prev => prev + Math.max(0, Math.min(5, result.expGained!)));
        const thresholdMsgs = checkThresholdCrossings(playerStats, newStats, aNames);
        for (const msg of thresholdMsgs) {
          setStoryMessages(prev => [...prev, { id: `threshold-${Date.now()}-${Math.random()}`, sender: "narrator", senderName: "旁白", text: msg, type: "event" }]);
        }
      }
      if (result.event) setCurrentEvent(result.event);
      setCurrentChoices(result.choices?.length ? result.choices : [{ id: "1", icon: "compass", text: "继续观察" }, { id: "2", icon: "sword", text: "说点什么" }, { id: "3", icon: "wind", text: "采取行动" }, { id: "4", icon: "moon", text: "思考对策" }]);
      // Check ending triggers
      const k0 = aKeys[0], k1 = aKeys[1];
      const statEnding = !isStoryOnly && !result.isEnding && ((newStats[k0] ?? 50) <= 0 || (newStats[k1] ?? 50) <= 0);
      if (result.isEnding || statEnding) {
        const endingSn = aNames;
        const statEndingName = (newStats[k0] ?? 50) <= 0 ? `${endingSn[k0] || k0}殆尽` : (newStats[k1] ?? 50) <= 0 ? `${endingSn[k1] || k1}崩塌` : null;
        const eName = statEnding ? (statEndingName || "未知结局") : (result.endingName || "未知结局");
        setEndingType(eName);
        const endCat: EndingCategory = (!isStoryOnly && (newStats[k0] ?? 50) <= 0) ? "death"
          : (!isStoryOnly && (newStats[k1] ?? 50) <= 0) ? "madness"
          : (result.missionComplete?.isUser && newUserProgress >= 100) ? "victory"
          : (result.missionComplete?.isUser && newUserProgress <= 0) ? "failure"
          : (result.missionComplete && !result.missionComplete.isUser) ? "rival" : "other";
        if (statEnding && !result.missionComplete) {
          const reason = (newStats[k0] ?? 50) <= 0 ? `「${endingSn[k0] || k0}」耗尽，倒在了命运的旅途中` : `「${endingSn[k1] || k1}」崩溃，迷失在无尽的深渊`;
          setMissionCompleter({ name: activeCard?.userRole || "你", mission: reason, isUser: true });
        } else if (result.missionComplete) {
          setMissionCompleter(result.missionComplete);
        }
        if (activeCard) {
          addCollectedEnding({
            endingName: eName,
            completerName: statEnding ? (activeCard.userRole || "你") : (result.missionComplete?.name || "未知"),
            mission: statEnding ? ((newStats[k0] ?? 50) <= 0 ? `${endingSn[k0] || k0}耗尽` : `${endingSn[k1] || k1}归零`) : (result.missionComplete?.mission || ""),
            isUser: statEnding ? true : (result.missionComplete?.isUser ?? false),
            worldName: activeCard.worldName, worldIcon: activeCard.worldIcon,
            theme: activeCard.theme, turnCount, timestamp: Date.now(),
            endingCategory: endCat,
          });
        }
        setPhase("ending");
      }
    } catch {
      toast.error("剧情推进失败，请重试");
      setCurrentChoices([{ id: "r", icon: "star", text: "重新选择" }, { id: "1", icon: "compass", text: "继续观察" }, { id: "2", icon: "sword", text: "说点什么" }, { id: "3", icon: "wind", text: "采取行动" }]);
    }
    setIsAiThinking(false);
  };

  const tp = activeCard ? THEME_COLORS[activeCard.theme] || THEME_COLORS.crimson : THEME_COLORS.violet;

  return (
    <div className="w-full h-full flex flex-col overflow-hidden relative"
      style={{ background: C.bg1 }}>
      {/* Header */}
      <div className="shrink-0 h-14 px-4 flex items-center justify-between relative z-20 bg-white/70 backdrop-blur-xl">
        <div className="flex items-center gap-1">
          <button onClick={phase === "play" ? () => { if (confirm("退出将丢失未保存剧情，确定？")) resetAll(); } : phase === "cards" || phase === "mode" ? () => setPhase(phase === "cards" ? "mode" : "select") : onBack}
            className="p-2 -ml-2 rounded-full hover:bg-black/5 active:scale-95 transition-all text-gray-900">
            <ChevronLeft size={28} />
          </button>
          <span className="ml-1">
            <span className="text-[10px] uppercase tracking-[2px] text-gray-400 block" style={{ lineHeight: 1 }}>
              {phase === "select" ? "STORY & ADVENTURE" : phase === "mode" ? "GAME MODE" : phase === "loading" ? "LOADING" : phase === "cards" ? "FATE CARDS" : phase === "play" ? (activeCard?.worldName || "NOW PLAYING") : phase === "ending" ? "THE END" : "STORY"}
            </span>
            <span className="text-[#0a0a0a] tracking-tight" style={{ fontFamily: "'Playfair Display', serif", fontSize: 28, fontWeight: 500, letterSpacing: "-0.5px", lineHeight: 1 }}>
              {phase === "select" ? "Fate." : phase === "mode" ? "Mode." : phase === "loading" ? "Weaving." : phase === "cards" ? "Cards." : phase === "play" ? "Story." : phase === "ending" ? "End." : "Fate."}
            </span>
          </span>
          {phase === "play" && (
            <span className="ml-2 px-1.5 py-0.5 rounded text-[8px] tracking-wider uppercase self-end mb-0.5"
              style={{ background: playMode === "story" ? "#f0f0f0" : `rgba(${C.goldRgb},0.1)`, color: playMode === "story" ? C.text3 : C.gold, fontWeight: 600 }}>
              {playMode === "story" ? "剧情" : "养成"}
            </span>
          )}
        </div>
        <div className="flex gap-3 items-center">
          {(phase === "play" || phase === "portal") ? (
            <button onClick={toggleMusic} className="p-2 bg-white rounded-full shadow-sm active:scale-95 transition-transform">
              {musicOn ? <Volume2 size={20} className="text-gray-900" /> : <VolumeX size={20} className="text-gray-900" />}
            </button>
          ) : <div className="w-6" />}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {/* ═══ SELECT ═══ */}
        {phase === "select" && (
          <motion.div key="select" initial={{ opacity: 0, x: -15 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 15 }}
            className="flex-1 flex flex-col overflow-hidden relative">
            <FloatingMotes count={5} />
            <div className="px-5 pt-4 pb-2 relative z-10 flex items-start justify-between">
              <div>
                <h2 className="text-[16px] tracking-wide" style={{ color: C.text1, fontWeight: 700 }}>选择同行者</h2>
                <p className="text-[11px] mt-1" style={{ color: C.text3 }}>选择将与你共赴命运的角色</p>
              </div>
              {getCollectedEndings().length > 0 && (
                <button onClick={() => setShowEndingGallery(true)}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg active:scale-95 transition-transform shrink-0 mt-0.5"
                  style={{ background: `rgba(${C.goldRgb},0.06)`, border: `1px solid rgba(${C.goldRgb},0.15)` }}>
                  <BookOpen size={12} style={{ color: C.gold }} />
                  <span className="text-[10px]" style={{ color: C.gold, fontWeight: 600 }}>{getCollectedEndings().length}</span>
                </button>
              )}
            </div>
            <div className="flex-1 overflow-y-auto px-4 pb-4 relative z-10" style={{ WebkitOverflowScrolling: "touch" }}>
              {availablePersonas.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20">
                  <Users size={28} style={{ color: C.text3 }} className="mb-3 opacity-40" />
                  <p className="text-[13px]" style={{ color: C.text3 }}>还没有可用角色</p>
                  <p className="text-[10px] mt-1" style={{ color: C.text4 }}>先去创建角色吧</p>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2.5 justify-center">
                  {availablePersonas.map((p, idx) => {
                    const isSel = selectedChars.includes(p.id);
                    // Staggered sizes: alternate between larger and smaller cards
                    const isLarge = idx % 3 === 0;
                    const w = isLarge ? "w-[calc(55%-5px)]" : "w-[calc(45%-5px)]";
                    const h = isLarge ? "h-36" : "h-28";
                    return (
                      <motion.button key={p.id} whileTap={{ scale: 0.96 }} onClick={() => toggleChar(p.id)}
                        className={`${w} ${h} relative rounded-2xl overflow-hidden shrink-0`}
                        style={{
                          border: isSel ? `2px solid rgba(${C.goldRgb},0.5)` : `1px solid ${C.border}`,
                          boxShadow: isSel ? `0 4px 12px rgba(0,0,0,0.1)` : "none",
                        }}>
                        {/* Avatar background */}
                        <img src={p.avatar} className="absolute inset-0 w-full h-full object-cover" alt="" />
                        {/* Gradient overlay for text */}
                        <div className="absolute inset-0" style={{
                          background: isSel
                            ? "linear-gradient(to top, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0.25) 40%, transparent 70%)"
                            : "linear-gradient(to top, rgba(0,0,0,0.65) 0%, rgba(0,0,0,0.15) 50%, transparent 80%)",
                        }} />
                        {/* Name at bottom */}
                        <div className="absolute bottom-0 left-0 right-0 px-2.5 pb-2">
                          <span className="text-[13px] drop-shadow-lg" style={{ color: "#fff", fontWeight: 600 }}>{p.name}</span>
                          {p.desc && <p className="text-[9px] line-clamp-1 drop-shadow-md" style={{ color: "rgba(255,255,255,0.7)" }}>{p.desc}</p>}
                        </div>
                        {/* Selection indicator */}
                        {isSel && (
                          <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }}
                            className="absolute top-2 right-2 w-6 h-6 rounded-full flex items-center justify-center"
                            style={{ background: C.gold, boxShadow: "0 2px 8px rgba(0,0,0,0.2)" }}>
                            <Check size={13} className="text-white" />
                          </motion.div>
                        )}
                      </motion.button>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="shrink-0 px-5 pb-5 pt-2 relative z-10 space-y-2">
              {hasSaves && (
                <motion.button whileTap={{ scale: 0.97 }} onClick={() => openSavePanel("load")}
                  className="w-full py-2.5 rounded-xl text-[13px] tracking-wide flex items-center justify-center gap-2"
                  style={{ background: C.surface, color: C.text2, fontWeight: 600, border: `1px solid ${C.borderLight}` }}>
                  <FolderOpen size={14} />
                  继续冒险
                </motion.button>
              )}
              <motion.button whileTap={{ scale: 0.97 }}
                onClick={() => selectedChars.length > 0 ? setPhase("mode") : toast("请至少选择一个角色")}
                className="w-full py-3 rounded-xl text-[14px] tracking-wide transition-all"
                style={selectedChars.length > 0
                  ? { background: C.gold, color: "#fff", fontWeight: 600 }
                  : { background: "#f0f0f0", color: C.text4, fontWeight: 600 }}>
                选定  {selectedChars.length} 位同行者
              </motion.button>
            </div>
          </motion.div>
        )}

        {/* ═══ MODE ═══ */}
        {phase === "mode" && (
          <motion.div key="mode" initial={{ opacity: 0, x: -15 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 15 }}
            className="flex-1 flex flex-col px-5 pt-6 relative">
            <FloatingMotes count={4} />
            <div className="text-center mb-4 relative z-10">
              <h2 className="text-[16px] tracking-wide" style={{ color: C.text1, fontWeight: 700 }}>冒险设定</h2>
              <p className="text-[11px] mt-1" style={{ color: C.text3 }}>选择游戏风格与抽牌方式</p>
            </div>

            {/* Play Mode Toggle */}
            <div className="relative z-10 mb-4">
              <span className="text-[10px] tracking-wider uppercase block mb-2" style={{ color: C.text4, fontWeight: 600 }}>游戏风格</span>
              <div className="flex gap-2">
                {([
                  { key: "story" as PlayMode, icon: BookOpen, title: "纯剧情", desc: "任务竞争 · 无数值养成 · 专注剧情" },
                  { key: "rpg" as PlayMode, icon: Swords, title: "养成冒险", desc: "六维属性 · 任务系统 · 修炼养成" },
                ] as const).map(opt => {
                  const isActive = playMode === opt.key;
                  return (
                    <button key={opt.key} onClick={() => setPlayMode(opt.key)}
                      className="flex-1 rounded-xl p-3 text-left transition-all active:scale-[0.97]"
                      style={{
                        background: isActive ? "#1a1a1a" : C.surface,
                        border: `1.5px solid ${isActive ? "#1a1a1a" : C.border}`,
                      }}>
                      <div className="flex items-center gap-2 mb-1">
                        <opt.icon size={14} style={{ color: isActive ? "#fff" : C.text2 }} />
                        <span className="text-[12px]" style={{ color: isActive ? "#fff" : C.text1, fontWeight: 700 }}>{opt.title}</span>
                      </div>
                      <p className="text-[9px] leading-relaxed" style={{ color: isActive ? "rgba(255,255,255,0.55)" : C.text4 }}>{opt.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Card Selection Mode */}
            <div className="relative z-10 mb-2">
              <span className="text-[10px] tracking-wider uppercase block mb-2" style={{ color: C.text4, fontWeight: 600 }}>抽牌方式</span>
            </div>
            <div className="space-y-3 relative z-10">
              {[
                { key: "blind" as const, icon: Shuffle, title: "盲选命运", sub: "Blind Fate", desc: "五张迷雾牌面，选中揭开后即刻锁定，无法反悔" },
                { key: "open" as const, icon: Eye, title: "预见命运", sub: "Foresight", desc: "逐一揭开牌面，自由浏览后从容选择你的道路" },
                { key: "custom" as const, icon: Globe, title: "自定世界", sub: "Custom World", desc: "绑定世界书或自定义世界观，围绕你的设定生成命运线" },
              ].map(opt => (
                <motion.button key={opt.key} whileTap={{ scale: 0.98 }} onClick={() => {
                  if (opt.key === "custom") { setPhase("customWorld"); }
                  else { setMode(opt.key); handleGenerateCards(); }
                }}
                  className="w-full rounded-2xl p-5 text-left relative overflow-hidden"
                  style={{ background: C.surface, border: `1px solid ${C.border}` }}>
                  <div className="flex items-center gap-3.5 mb-2">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center"
                      style={{ background: "#f5f5f5" }}>
                      <opt.icon size={17} style={{ color: C.text1 }} />
                    </div>
                    <div>
                      <h3 className="text-[14px]" style={{ color: C.text1, fontWeight: 700 }}>{opt.title}</h3>
                      <span className="text-[9px] tracking-[0.15em] uppercase" style={{ color: C.text4 }}>{opt.sub}</span>
                    </div>
                  </div>
                  <p className="text-[11px] leading-relaxed pl-[54px]" style={{ color: C.text3 }}>{opt.desc}</p>
                </motion.button>
              ))}
            </div>
          </motion.div>
        )}

        {/* ═══ CUSTOM WORLD ═══ */}
        {phase === "customWorld" && (
          <motion.div key="customWorld" initial={{ opacity: 0, x: -15 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 15 }}
            className="flex-1 flex flex-col relative overflow-hidden">
            <FloatingMotes count={3} />
            <div className="shrink-0 px-5 pt-5 pb-3 relative z-10">
              <button onClick={() => setPhase("mode")} className="flex items-center gap-1.5 mb-4 active:opacity-60">
                <ChevronLeft size={16} style={{ color: C.text3 }} />
                <span className="text-[12px]" style={{ color: C.text3 }}>返回</span>
              </button>
              <h2 className="text-[16px] tracking-wide mb-1" style={{ color: C.text1, fontWeight: 700 }}>自定义世界观</h2>
              <p className="text-[11px]" style={{ color: C.text3 }}>选择世界书分类或手动输入世界设定</p>
            </div>

            <div className="flex-1 overflow-y-auto px-5 pb-4 space-y-4 relative z-10" style={{ WebkitOverflowScrolling: "touch" }}>
              {/* World book category selector */}
              {worldBookCategories.length > 0 && (
                <div>
                  <span className="text-[10px] tracking-wider uppercase block mb-2" style={{ color: C.text4, fontWeight: 600 }}>绑定世界书</span>
                  <div className="flex flex-wrap gap-2">
                    {worldBookCategories.map(cat => {
                      const isActive = selectedWBCategoryId === cat.id;
                      const entryCount = worldBookEntries.filter(e => e.categoryId === cat.id && e.enabled !== false).length;
                      return (
                        <button key={cat.id}
                          onClick={() => setSelectedWBCategoryId(isActive ? null : cat.id)}
                          className="px-3 py-2 rounded-xl text-[11px] transition-all active:scale-95"
                          style={{
                            background: isActive ? "#333" : "#f5f5f5",
                            color: isActive ? "#fff" : C.text2,
                            fontWeight: 600,
                            border: `1px solid ${isActive ? "#333" : C.border}`,
                          }}>
                          <Globe size={11} className="inline mr-1.5" style={{ verticalAlign: "-1px" }} />
                          {cat.name}
                          <span className="ml-1 opacity-60">({entryCount})</span>
                        </button>
                      );
                    })}
                  </div>
                  {selectedWBCategoryId && (() => {
                    const entries = worldBookEntries.filter(e => e.categoryId === selectedWBCategoryId && e.enabled !== false);
                    return entries.length > 0 ? (
                      <div className="mt-2 rounded-xl p-3 space-y-1.5" style={{ background: "#f9f9f9", border: `1px solid ${C.borderLight}` }}>
                        <span className="text-[9px] uppercase tracking-wider" style={{ color: C.text4 }}>已选条目 ({entries.length})</span>
                        {entries.slice(0, 5).map(e => (
                          <div key={e.id} className="flex items-start gap-1.5">
                            <span className="text-[9px] mt-0.5 shrink-0" style={{ color: C.text4 }}>·</span>
                            <div>
                              <span className="text-[10px]" style={{ color: C.text2, fontWeight: 600 }}>{e.title}</span>
                              <p className="text-[9px]" style={{ color: C.text4 }}>{e.content.slice(0, 60)}…</p>
                            </div>
                          </div>
                        ))}
                        {entries.length > 5 && <span className="text-[9px]" style={{ color: C.text4 }}>…还有 {entries.length - 5} 条</span>}
                      </div>
                    ) : null;
                  })()}
                </div>
              )}

              {/* Divider */}
              {worldBookCategories.length > 0 && (
                <div className="flex items-center gap-3">
                  <div className="flex-1 h-[1px]" style={{ background: C.borderLight }} />
                  <span className="text-[9px] tracking-wider" style={{ color: C.text4 }}>或</span>
                  <div className="flex-1 h-[1px]" style={{ background: C.borderLight }} />
                </div>
              )}

              {/* Custom text input */}
              <div>
                <span className="text-[10px] tracking-wider uppercase block mb-2" style={{ color: C.text4, fontWeight: 600 }}>
                  {selectedWBCategoryId ? "附加世界观描述（可选）" : "手动输入世界观"}
                </span>
                <textarea
                  value={customWorldText}
                  onChange={e => setCustomWorldText(e.target.value)}
                  placeholder="例如：「末日后的赛博朋克世界，AI统治人类，地下组织密谋反抗…」"
                  className="w-full rounded-xl p-3.5 text-[12px] resize-none outline-none leading-relaxed"
                  style={{ background: "#f5f5f5", color: C.text1, border: `1px solid ${C.border}`, minHeight: 120 }}
                  onPointerDown={e => e.stopPropagation()}
                />
                <p className="text-[9px] mt-1 text-right" style={{ color: C.text4 }}>{customWorldText.length}/500</p>
              </div>
            </div>

            {/* Mode sub-select & generate */}
            <div className="shrink-0 px-5 pb-5 pt-2 space-y-3 relative z-10">
              <div className="flex gap-2">
                {[
                  { key: "blind" as const, label: "盲选", icon: Shuffle },
                  { key: "open" as const, label: "明牌", icon: Eye },
                ].map(m => (
                  <button key={m.key}
                    onClick={() => setMode(m.key)}
                    className="flex-1 py-2.5 rounded-xl text-[12px] flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                    style={{
                      background: mode === m.key ? "#333" : "#f5f5f5",
                      color: mode === m.key ? "#fff" : C.text2,
                      fontWeight: 600, border: `1px solid ${mode === m.key ? "#333" : C.border}`,
                    }}>
                    <m.icon size={13} />
                    {m.label}
                  </button>
                ))}
              </div>
              <motion.button whileTap={{ scale: 0.97 }}
                onClick={() => {
                  if (!selectedWBCategoryId && !customWorldText.trim()) { toast("请选择世界书或输入世界观描述"); return; }
                  handleGenerateCards(getCustomWorldContext());
                }}
                className="w-full py-3 rounded-xl text-[14px] tracking-wide"
                style={{ background: C.gold, color: "#fff", fontWeight: 600 }}>
                开启命运之书
              </motion.button>
            </div>
          </motion.div>
        )}

        {/* ═══ LOADING ═══ */}
        {phase === "loading" && (
          <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex-1 flex">
            <LoadingAnimation />
          </motion.div>
        )}

        {/* ═══ CARDS ═══ */}
        {phase === "cards" && (
          <motion.div key="cards" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="flex-1 flex flex-col overflow-hidden">
            <div className="text-center mt-3 mb-1">
              <p className="text-[11px]" style={{ color: C.text3 }}>
                {mode === "blind" ? "点击揭开迷雾，揭示后即锁定命运" : "点击揭开卡牌，自由浏览后选择"}
              </p>
            </div>
            <FanCards cards={cards} mode={mode} onSelect={handleCardSelect} />
          </motion.div>
        )}

        {/* ═══ PORTAL ═══ */}
        {phase === "portal" && activeCard && <PortalAnimation key="portal" card={activeCard} onComplete={handlePortalComplete} />}

        {/* ═══ PLAY ═══ */}
        {phase === "play" && activeCard && (
          <motion.div key="play" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            className="flex-1 flex flex-col overflow-hidden relative">
            <FloatingMotes count={3} color={`rgba(${tp.rgb},0.08)`} />

            {/* Player Stats Bar — dynamic attributes (RPG only) */}
            {playMode === "rpg" && (() => { const sn = getStatNames(activeCard); const sk = getActiveKeys(activeCard); return (
            <div className="shrink-0 px-4 relative z-10 bg-white/80 backdrop-blur-sm" style={{ borderBottom: `1px solid ${C.borderLight}` }}>
              <button onClick={() => setShowStatsPanel(!showStatsPanel)} className="w-full flex items-center justify-between py-2">
                <div className="flex items-center gap-2 flex-wrap">
                  {sk.map((k, i) => {
                    const Icon = getStatIcon(i); const v = playerStats[k] ?? 50;
                    return (
                      <div key={k} className="flex items-center gap-0.5">
                        <Icon size={9} style={{ color: getStatColor(i, v) }} />
                        <div className="w-8 h-1 rounded-full overflow-hidden" style={{ background: "#e0e0e0" }}>
                          <motion.div className="h-full rounded-full" animate={{ width: `${v}%` }} transition={{ duration: 0.5 }}
                            style={{ background: getStatColor(i, v) }} />
                        </div>
                        <span className="text-[8px] w-4 text-right" style={{ color: v <= 25 ? "#333" : C.text4, fontWeight: v <= 25 ? 700 : 400 }}>{v}</span>
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center gap-1.5 shrink-0 ml-1">
                  {expPoints > 0 && <span className="text-[8px] px-1.5 py-0.5 rounded" style={{ background: "#f0f0f0", color: "#555" }}>+{expPoints}</span>}
                  <motion.span animate={{ rotate: showStatsPanel ? 180 : 0 }} className="text-[10px]" style={{ color: C.text4 }}>&#9662;</motion.span>
                </div>
              </button>
              <AnimatePresence>
                {showStatsPanel && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden pb-3">
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                      {sk.map((k, i) => {
                        const Icon = getStatIcon(i); const v = playerStats[k] ?? 50; const c = getStatColor(i, v);
                        return (
                          <div key={k}>
                            <div className="flex items-center justify-between mb-0.5">
                              <div className="flex items-center gap-1">
                                <Icon size={11} style={{ color: c }} />
                                <span className="text-[10px]" style={{ color: C.text2, fontWeight: 600 }}>{sn[k] || k}</span>
                              </div>
                              <span className="text-[10px]" style={{ color: c, fontWeight: 600 }}>{v}/100</span>
                            </div>
                            <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "#e8e8e8" }}>
                              <motion.div className="h-full rounded-full" animate={{ width: `${v}%` }} transition={{ duration: 0.6 }}
                                style={{ background: c }} />
                            </div>
                            <p className="text-[8px] mt-0.5" style={{ color: C.text4 }}>{getStatDesc(v, sn[k] || k)}</p>
                          </div>
                        );
                      })}
                    </div>
                    {/* Training button */}
                    <button onClick={() => { setShowStatsPanel(false); setShowTrainingPanel(true); }}
                      className="w-full mt-2.5 py-2 rounded-lg text-[10px] tracking-wider active:opacity-70 flex items-center justify-center gap-1.5"
                      style={{ background: "#f5f5f5", color: expPoints > 0 ? "#333" : C.text4, fontWeight: 600, border: `1px solid ${C.borderLight}` }}>
                      <Zap size={11} />
                      <span>修炼 / 养成</span>
                      {expPoints > 0 && <span className="px-1 py-0.5 rounded text-[8px]" style={{ background: "#e8e8e8" }}>{expPoints}点可用</span>}
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            ); })()}

            {/* Relationship toggle */}
            <div className="shrink-0 px-4 relative z-10 bg-white/80 backdrop-blur-sm" style={{ borderBottom: `1px solid ${C.borderLight}` }}>
              <button onClick={() => setShowRelationships(!showRelationships)} className="w-full flex items-center justify-between py-2">
                <div className="flex items-center gap-1.5">
                  <Heart size={11} style={{ color: `rgba(${C.goldRgb},0.6)` }} />
                  <span className="text-[10px] tracking-wider" style={{ color: C.text3 }}>关系</span>
                </div>
                <motion.span animate={{ rotate: showRelationships ? 180 : 0 }} className="text-[10px]" style={{ color: C.text4 }}>▾</motion.span>
              </button>
              <AnimatePresence>
                {showRelationships && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden space-y-1.5 pb-2.5">
                    {relationships.map(r => <RelationBar key={r.charId} meter={r} />)}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Mission Progress Panel */}
            {(activeCard.userMission || activeCard.charRoles.some(cr => cr.mission)) && (
              <div className="shrink-0 px-4 relative z-10 bg-white/80 backdrop-blur-sm" style={{ borderBottom: `1px solid ${C.borderLight}` }}>
                <button onClick={() => setShowMissionPanel(!showMissionPanel)} className="w-full flex items-center justify-between py-2">
                  <div className="flex items-center gap-1.5">
                    <Target size={11} style={{ color: `rgba(${tp.rgb},0.6)` }} />
                    <span className="text-[10px] tracking-wider" style={{ color: C.text3 }}>任务</span>
                    {activeCard.userMission && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded-full ml-1" style={{ background: missionProgress.user >= 80 ? `rgba(${C.goldRgb},0.15)` : missionProgress.user <= 20 ? "rgba(200,60,60,0.1)" : `rgba(${tp.rgb},0.08)`, color: missionProgress.user >= 80 ? C.gold : missionProgress.user <= 20 ? "#c44" : C.text3 }}>{missionProgress.user}%</span>
                    )}
                  </div>
                  <motion.span animate={{ rotate: showMissionPanel ? 180 : 0 }} className="text-[10px]" style={{ color: C.text4 }}>▾</motion.span>
                </button>
                <AnimatePresence>
                  {showMissionPanel && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden space-y-2 pb-2.5">
                      {activeCard.userMission && (
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[10px]" style={{ color: C.text2, fontWeight: 500 }}>🎯 {activeCard.userRole}（你）</span>
                            <span className="text-[10px]" style={{ color: missionProgress.user >= 80 ? C.gold : missionProgress.user <= 20 ? "#c44" : C.text4 }}>{missionProgress.user}%</span>
                          </div>
                          <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "#e8e8e8" }}>
                            <motion.div className="h-full rounded-full" animate={{ width: `${missionProgress.user}%` }} transition={{ duration: 0.5 }}
                              style={{ background: missionProgress.user >= 80 ? `linear-gradient(to right, ${C.gold}88, ${C.gold})` : missionProgress.user <= 20 ? "linear-gradient(to right, #e88, #c44)" : `linear-gradient(to right, rgba(${tp.rgb},0.4), rgba(${tp.rgb},0.8))` }} />
                          </div>
                          <p className="text-[9px] mt-0.5 leading-relaxed" style={{ color: C.text4 }}>{activeCard.userMission}</p>
                        </div>
                      )}
                      {missionProgress.chars.map((cp, i) => {
                        const cr = activeCard.charRoles.find(c => c.charName === cp.charName);
                        return cr?.mission ? (
                          <div key={i}>
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-[10px]" style={{ color: C.text2, fontWeight: 500 }}>{cp.charName}</span>
                              <span className="text-[10px]" style={{ color: cp.progress >= 80 ? "#c44" : C.text4 }}>{cp.progress}%</span>
                            </div>
                            <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "#e8e8e8" }}>
                              <motion.div className="h-full rounded-full" animate={{ width: `${cp.progress}%` }} transition={{ duration: 0.5 }}
                                style={{ background: cp.progress >= 80 ? "linear-gradient(to right, #e88, #c44)" : "linear-gradient(to right, #ccc, #999)" }} />
                            </div>
                            <p className="text-[9px] mt-0.5 leading-relaxed" style={{ color: C.text4 }}>{cr.mission}</p>
                          </div>
                        ) : null;
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2.5 relative z-10" style={{ WebkitOverflowScrolling: "touch" }}>
              {storyMessages.map(msg => (
                <motion.div key={msg.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                  className={msg.type === "narration" ? "flex justify-center px-2" : msg.type === "choice" ? "flex justify-end" : msg.type === "dialogue" && msg.senderAvatar ? "flex items-start gap-2" : msg.type === "dialogue" ? "flex items-start pl-1" : "flex"}>
                  {msg.type === "narration" ? (
                    <div className="rounded-2xl px-4 py-3 max-w-[90%]"
                      style={{ background: "#fff", border: `1px solid ${C.border}` }}>
                      <p className="text-[12px] leading-[1.9] whitespace-pre-line" style={{ color: C.text2 }}>{msg.text}</p>
                    </div>
                  ) : msg.type === "choice" ? (
                    <div className="rounded-2xl rounded-tr-sm px-3.5 py-2.5 max-w-[75%]"
                      style={{ background: "#1a1a1a" }}>
                      <p className="text-[13px]" style={{ color: "#fff" }}>{msg.text}</p>
                    </div>
                  ) : msg.type === "dialogue" && msg.senderAvatar ? (
                    <>
                      <img src={msg.senderAvatar} className="w-9 h-9 rounded-lg object-cover shrink-0 mt-0.5" style={{ border: `1px solid ${C.border}` }} alt="" />
                      <div className="max-w-[75%]">
                        <span className="text-[10px] mb-0.5 block" style={{ color: C.text3 }}>{msg.senderName}</span>
                        <div className="rounded-2xl rounded-tl-sm px-3.5 py-2.5"
                          style={{ background: C.surfaceHover, border: `1px solid ${C.borderLight}` }}>
                          <p className="text-[13px] leading-relaxed" style={{ color: C.text2 }}>{msg.text}</p>
                        </div>
                      </div>
                    </>
                  ) : msg.type === "dialogue" ? (
                    <div className="max-w-[75%]">
                      <span className="text-[10px] mb-0.5 block" style={{ color: C.text3 }}>{msg.senderName}</span>
                      <div className="rounded-2xl rounded-tl-sm px-3.5 py-2.5"
                        style={{ background: "#e8e8e8" }}>
                        <p className="text-[13px] leading-relaxed" style={{ color: C.text1 }}>{msg.text}</p>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-2xl px-3.5 py-2.5" style={{ background: C.surface }}>
                      <p className="text-[12px]" style={{ color: C.text3 }}>{msg.text}</p>
                    </div>
                  )}
                </motion.div>
              ))}

              {isAiThinking && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center justify-center gap-2 py-3">
                  <Loader2 size={13} className="animate-spin" style={{ color: C.text3 }} />
                  <span className="text-[11px] tracking-wide" style={{ color: C.text3 }}>命运之轮转动中…</span>
                </motion.div>
              )}

              <AnimatePresence>{currentEvent && !isAiThinking && <EventCardPopup event={currentEvent} onDismiss={() => setCurrentEvent(null)} />}</AnimatePresence>

              {!isAiThinking && currentChoices.length > 0 && (
                <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-1.5 pt-2">
                  <div className="flex items-center gap-1.5 px-1 mb-1">
                    <BookOpen size={10} style={{ color: C.text3 }} />
                    <span className="text-[10px] tracking-wider" style={{ color: C.text3 }}>选择你的行动</span>
                  </div>
                  {currentChoices.map((ch, ci) => {
                    const Icon = CHOICE_ICONS[ci % CHOICE_ICONS.length];
                    return (
                      <motion.button key={ch.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: ci * 0.05 }} whileTap={{ scale: 0.98 }}
                        onClick={() => handleChoice(ch.text)}
                        className="w-full flex items-center gap-2.5 p-3 rounded-xl text-left active:opacity-80"
                        style={{ background: C.surface, border: `1px solid ${C.border}` }}>
                        <Icon size={14} style={{ color: C.text3 }} className="shrink-0" />
                        <span className="text-[12px]" style={{ color: C.text2 }}>{ch.text}</span>
                      </motion.button>
                    );
                  })}
                  {!showCustomInput ? (
                    <motion.button initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }}
                      whileTap={{ scale: 0.98 }} onClick={() => setShowCustomInput(true)}
                      className="w-full flex items-center justify-center gap-1.5 p-2.5 rounded-xl border border-dashed"
                      style={{ borderColor: C.border }}>
                      <PenLine size={12} style={{ color: C.text3 }} />
                      <span className="text-[11px]" style={{ color: C.text3 }}>自由行动…</span>
                    </motion.button>
                  ) : (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="overflow-hidden">
                      <div className="flex gap-2 items-end">
                        <div className="flex-1 rounded-xl px-3 py-2.5" style={{ background: C.surface, border: `1px solid ${C.borderLight}` }}>
                          <textarea value={customInput} onChange={e => setCustomInput(e.target.value)} placeholder="描述你想做的事…"
                            className="w-full bg-transparent text-[12px] resize-none outline-none" style={{ color: C.text2 }} rows={2} autoFocus />
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <button onClick={() => { if (customInput.trim()) handleChoice(customInput.trim()); }}
                            className="p-2.5 rounded-xl active:opacity-80"
                            style={{ background: C.gold, color: "#fff" }}>
                            <Send size={13} />
                          </button>
                          <button onClick={() => { setShowCustomInput(false); setCustomInput(""); }}
                            className="p-2.5 rounded-xl" style={{ background: C.surface }}>
                            <X size={13} style={{ color: C.text3 }} />
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </motion.div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Bottom bar */}
            <div className="shrink-0 px-4 py-2.5 flex items-center justify-between relative z-10 bg-white/70 backdrop-blur-xl">
              <span className="text-[10px]" style={{ color: C.text3 }}>第 {turnCount} 回合{storySummary ? " · 已摘要" : ""}</span>
              <div className="flex gap-3">
                <button onClick={() => openSavePanel("save")} className="flex items-center gap-1 active:opacity-70" style={{ color: C.text3 }}>
                  <Save size={12} /><span className="text-[10px]">存档</span>
                </button>
                <button onClick={() => openSavePanel("load")} className="flex items-center gap-1 active:opacity-70" style={{ color: C.text3 }}>
                  <FolderOpen size={12} /><span className="text-[10px]">读档</span>
                </button>
                <button onClick={() => { if (confirm("退出丢失未保存剧情？")) resetAll(); }}
                  className="flex items-center gap-1 active:opacity-70" style={{ color: C.text3 }}>
                  <RotateCcw size={12} /><span className="text-[10px]">重来</span>
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {/* ═══ ENDING ═══ */}
        {phase === "ending" && activeCard && (() => {
          const isUserWin = missionCompleter?.isUser === true && missionProgress.user >= 100;
          const isCharWin = missionCompleter && !missionCompleter.isUser;
          const isUserFail = missionCompleter?.isUser === true && missionProgress.user <= 0;
          const ek = getActiveKeys(activeCard);
          const esn = getStatNames(activeCard);
          const isHpDeath = (playerStats[ek[0]] ?? 50) <= 0;
          const isSanityBreak = (playerStats[ek[1]] ?? 50) <= 0;
          const endSubtitle = isHpDeath ? `你的「${esn[ek[0]] || ek[0]}」之火，在此熄灭…`
            : isSanityBreak ? `你的「${esn[ek[1]] || ek[1]}」沉入了无尽的黑暗…`
            : isUserWin ? "你完成了自己的使命"
            : isUserFail ? "你的任务彻底失败了…"
            : isCharWin ? `${missionCompleter!.name} 率先达成了目标`
            : "命运的齿轮转向了意想不到的方向";
          const mood = isHpDeath ? "dark" : isSanityBreak ? "dark" : isUserWin ? "gold" : isUserFail ? "dark" : isCharWin ? "silver" : "mystic";
          const moteColor = mood === "gold" ? `rgba(${C.goldRgb},0.25)` : mood === "dark" ? "rgba(100,100,130,0.2)" : mood === "silver" ? "rgba(160,160,180,0.2)" : "rgba(200,160,80,0.2)";
          const EndIcon = mood === "gold" ? Sparkles : mood === "dark" ? Moon : mood === "silver" ? Shield : Star;
          const iconColor = mood === "gold" ? `${C.gold}88` : mood === "dark" ? "rgba(140,140,170,0.5)" : mood === "silver" ? "rgba(160,165,180,0.6)" : `${C.gold}88`;
          return (
          <motion.div key="ending" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            className="flex-1 flex flex-col items-center overflow-y-auto px-8 pt-6 pb-8 relative" style={{ WebkitOverflowScrolling: "touch" }}>
            <FloatingMotes count={6} color={moteColor} />
            <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", damping: 18 }} className="text-center z-10 w-full max-w-xs">
              <motion.div className="mb-4 flex justify-center"
                animate={{ y: [0, -8, 0] }} transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}>
                <EndIcon size={36} style={{ color: iconColor }} />
              </motion.div>

              {/* Poetic ending name */}
              <h2 className="text-[22px] tracking-[0.2em] mb-1.5" style={{ color: C.text1, fontWeight: 700, fontFamily: "'Playfair Display', serif" }}>
                「{endingType || "未知结局"}」
              </h2>
              <p className="text-[12px] mb-1" style={{ color: C.text2 }}>
                {endSubtitle}
              </p>
              <p className="text-[10px] mb-4" style={{ color: C.text4 }}>{activeCard.worldName}  ·  第 {turnCount} 回合</p>

              {/* Mission Result Card */}
              {missionCompleter && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
                  className="rounded-2xl p-4 mb-3 text-left"
                  style={{ background: mood === "gold" ? `rgba(${C.goldRgb},0.06)` : mood === "dark" ? "rgba(200,60,60,0.04)" : "rgba(100,100,130,0.06)", border: `1px dashed ${mood === "gold" ? `rgba(${C.goldRgb},0.25)` : mood === "dark" ? "rgba(200,60,60,0.15)" : "rgba(100,100,130,0.2)"}` }}>
                  <div className="flex items-center gap-2 mb-2">
                    <Target size={13} style={{ color: mood === "gold" ? C.gold : mood === "dark" ? "#c44" : C.text3 }} />
                    <span className="text-[10px] tracking-[0.15em] uppercase" style={{ color: mood === "gold" ? C.gold : mood === "dark" ? "#c44" : C.text3, fontWeight: 600 }}>
                      {isHpDeath ? "FALLEN" : isSanityBreak ? "LOST MIND" : isUserWin ? "MISSION COMPLETE" : isUserFail ? "MISSION FAILED" : "MISSION HIJACKED"}
                    </span>
                  </div>
                  <p className="text-[12px] mb-1" style={{ color: C.text1, fontWeight: 600 }}>{missionCompleter.name}</p>
                  <p className="text-[11px] leading-relaxed" style={{ color: C.text3 }}>{missionCompleter.mission}</p>
                </motion.div>
              )}

              {/* Final player stats — dynamic attributes (RPG only) */}
              {playMode === "rpg" && (() => { const sn = getStatNames(activeCard); const sk = getActiveKeys(activeCard); return (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}
                className="rounded-2xl p-3.5 mb-3 text-left"
                style={{ background: C.surface, border: `1px solid ${C.border}` }}>
                <span className="text-[9px] tracking-[0.15em] uppercase block mb-2" style={{ color: C.text4, fontWeight: 600 }}>FINAL STATUS</span>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                  {sk.map((k, i) => {
                    const Icon = getStatIcon(i); const v = playerStats[k] ?? 50; const c = getStatColor(i, v);
                    return (
                      <div key={k}>
                        <div className="flex items-center justify-between mb-0.5">
                          <div className="flex items-center gap-1">
                            <Icon size={10} style={{ color: c }} />
                            <span className="text-[9px]" style={{ color: C.text2, fontWeight: 500 }}>{sn[k] || k}</span>
                          </div>
                          <span className="text-[9px]" style={{ color: c, fontWeight: 600 }}>{v}</span>
                        </div>
                        <div className="h-1 rounded-full overflow-hidden" style={{ background: "#e8e8e8" }}>
                          <div className="h-full rounded-full transition-all" style={{ width: `${v}%`, background: c }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
              ); })()}

              {/* Final progress summary */}
              {(activeCard.userMission || activeCard.charRoles.some(cr => cr.mission)) && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}
                  className="rounded-2xl p-3.5 mb-3 text-left"
                  style={{ background: C.surface, border: `1px solid ${C.border}` }}>
                  <span className="text-[9px] tracking-[0.15em] uppercase block mb-2" style={{ color: C.text4, fontWeight: 600 }}>FINAL PROGRESS</span>
                  {activeCard.userMission && (
                    <div className="mb-2">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px]" style={{ color: C.text2, fontWeight: 500 }}>{activeCard.userRole}（你）</span>
                        <span className="text-[10px]" style={{ color: missionProgress.user >= 100 ? C.gold : missionProgress.user <= 0 ? "#c44" : C.text4 }}>{missionProgress.user}%</span>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden mb-0.5" style={{ background: "#e8e8e8" }}>
                        <div className="h-full rounded-full transition-all" style={{ width: `${missionProgress.user}%`, background: missionProgress.user >= 100 ? C.gold : missionProgress.user <= 0 ? "#c44" : `rgba(${C.goldRgb},0.5)` }} />
                      </div>
                      <p className="text-[9px]" style={{ color: C.text4 }}>{activeCard.userMission}</p>
                    </div>
                  )}
                  {missionProgress.chars.map((cp, i) => {
                    const cr = activeCard.charRoles.find(c => c.charName === cp.charName);
                    return cr?.mission ? (
                      <div key={i} className="mb-2">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px]" style={{ color: C.text2, fontWeight: 500 }}>{cp.charName}</span>
                          <span className="text-[10px]" style={{ color: cp.progress >= 100 ? "#c44" : C.text4 }}>{cp.progress}%</span>
                        </div>
                        <div className="h-1.5 rounded-full overflow-hidden mb-0.5" style={{ background: "#e8e8e8" }}>
                          <div className="h-full rounded-full transition-all" style={{ width: `${cp.progress}%`, background: cp.progress >= 100 ? "#c44" : "#bbb" }} />
                        </div>
                        <p className="text-[9px]" style={{ color: C.text4 }}>{cr.mission}</p>
                      </div>
                    ) : null;
                  })}
                </motion.div>
              )}

              <div className="rounded-2xl p-4 space-y-2 mb-4"
                style={{ background: C.surface, border: `1px solid ${C.border}` }}>
                {relationships.map(r => <RelationBar key={r.charId} meter={r} />)}
              </div>

              {/* Ending collection button */}
              <motion.button whileTap={{ scale: 0.95 }} onClick={() => setShowEndingGallery(true)}
                className="w-full py-2.5 rounded-xl text-[11px] mb-4 flex items-center justify-center gap-1.5"
                style={{ background: `rgba(${C.goldRgb},0.06)`, color: C.gold, fontWeight: 600, border: `1px solid rgba(${C.goldRgb},0.15)` }}>
                <BookOpen size={13} />
                查看结局图鉴（{getCollectedEndings().length}）
              </motion.button>

              <div className="flex gap-3 justify-center">
                <motion.button whileTap={{ scale: 0.95 }} onClick={resetAll}
                  className="px-5 py-2.5 rounded-xl text-[12px]"
                  style={{ background: C.surface, color: C.text2, fontWeight: 600, border: `1px solid ${C.borderLight}` }}>
                  再来一局
                </motion.button>
                <motion.button whileTap={{ scale: 0.95 }} onClick={() => { resetAll(); onBack(); }}
                  className="px-5 py-2.5 rounded-xl text-[12px]"
                  style={{ background: C.gold, color: "#fff", fontWeight: 600 }}>
                  合上书页
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Save/Load Panel */}
      <AnimatePresence>
        {showSavePanel && (
          <SaveLoadPanel mode={savePanelMode} onClose={() => setShowSavePanel(false)}
            onSave={handleSaveToSlot} onLoad={handleLoadSave} onDelete={handleDeleteSave} />
        )}
      </AnimatePresence>

      {/* Training / Cultivation Panel (RPG only) */}
      <AnimatePresence>
        {playMode === "rpg" && showTrainingPanel && (() => { const sn = getStatNames(activeCard); const sk = getActiveKeys(activeCard); const costPerPoint = 1; return (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="absolute inset-0 z-[60] flex flex-col" style={{ background: C.bg1 }}>
            <div className="shrink-0 h-14 px-4 flex items-center justify-between" style={{ borderBottom: `1px solid ${C.border}` }}>
              <div className="flex items-center gap-2">
                <Zap size={16} style={{ color: "#555" }} />
                <span className="text-[14px]" style={{ color: C.text1, fontWeight: 700 }}>修炼</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded" style={{ background: "#f0f0f0", color: "#555" }}>阅历 {expPoints}</span>
              </div>
              <button onClick={() => setShowTrainingPanel(false)} className="p-2 rounded-full hover:bg-black/5 active:scale-95">
                <X size={20} style={{ color: C.text2 }} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3" style={{ WebkitOverflowScrolling: "touch" }}>
              <div className="text-center mb-2">
                <p className="text-[11px]" style={{ color: C.text3 }}>消耗阅历点提升属性，每次 +5</p>
                <p className="text-[9px] mt-0.5" style={{ color: C.text4 }}>阅历点通过剧情行动获取，每回合 1-3 点</p>
              </div>
              {sk.map((k, i) => {
                const Icon = getStatIcon(i); const v = playerStats[k] ?? 50; const c = getStatColor(i, v);
                const canTrain = expPoints >= costPerPoint && v < 100;
                return (
                  <div key={k} className="rounded-xl p-3.5" style={{ background: "#fff", border: `1px solid ${C.border}` }}>
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: "#f5f5f5" }}>
                          <Icon size={14} style={{ color: c }} />
                        </div>
                        <div>
                          <span className="text-[12px] block" style={{ color: C.text1, fontWeight: 600 }}>{sn[k] || k}</span>
                          <span className="text-[8px] tracking-wider uppercase" style={{ color: C.text4 }}>{k}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[14px]" style={{ color: c, fontWeight: 700 }}>{v}</span>
                        <span className="text-[9px]" style={{ color: C.text4 }}>/100</span>
                      </div>
                    </div>
                    <div className="h-2 rounded-full overflow-hidden mb-2" style={{ background: "#e8e8e8" }}>
                      <motion.div className="h-full rounded-full" animate={{ width: `${v}%` }} transition={{ duration: 0.5 }}
                        style={{ background: c }} />
                    </div>
                    <div className="flex items-center justify-between">
                      <p className="text-[9px]" style={{ color: C.text4 }}>{getStatDesc(v, sn[k] || k)}</p>
                      <button
                        disabled={!canTrain}
                        onClick={() => { if (!canTrain) return; setPlayerStats(prev => ({ ...prev, [k]: Math.min(100, (prev[k] ?? 50) + 5) })); setExpPoints(prev => prev - costPerPoint); }}
                        className="px-3 py-1.5 rounded-lg text-[10px] active:scale-95 transition-transform"
                        style={{
                          background: canTrain ? "#333" : "#e8e8e8",
                          color: canTrain ? "#fff" : C.text4,
                          fontWeight: 600, opacity: canTrain ? 1 : 0.5,
                        }}>
                        修炼 +5
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        ); })()}
      </AnimatePresence>

      {/* Ending Gallery */}
      <AnimatePresence>
        {showEndingGallery && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="absolute inset-0 z-[60] flex flex-col" style={{ background: C.bg1 }}>
            <div className="shrink-0 h-14 px-4 flex items-center justify-between" style={{ borderBottom: `1px solid ${C.border}` }}>
              <div className="flex items-center gap-2">
                <BookOpen size={16} style={{ color: C.gold }} />
                <span className="text-[14px]" style={{ color: C.text1, fontWeight: 700 }}>结局图鉴</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full" style={{ background: `rgba(${C.goldRgb},0.1)`, color: C.gold }}>{getCollectedEndings().length}</span>
              </div>
              <button onClick={() => setShowEndingGallery(false)} className="p-2 rounded-full hover:bg-black/5 active:scale-95">
                <X size={20} style={{ color: C.text2 }} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3" style={{ WebkitOverflowScrolling: "touch" }}>
              {getCollectedEndings().length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20">
                  <Star size={28} style={{ color: C.text4 }} className="mb-3 opacity-40" />
                  <p className="text-[13px]" style={{ color: C.text3 }}>还没有收集到结局</p>
                  <p className="text-[10px] mt-1" style={{ color: C.text4 }}>完成一局角色扮演即可解锁</p>
                </div>
              ) : getCollectedEndings().map((e, i) => {
                const et = THEME_COLORS[e.theme] || THEME_COLORS.crimson;
                return (
                  <motion.div key={`${e.timestamp}-${i}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.05 }}
                    className="rounded-2xl p-4 relative overflow-hidden"
                    style={{ background: "#fff", border: `1px solid ${C.border}` }}>
                    <div className="absolute top-0 left-0 right-0 h-[2px]" style={{ background: `linear-gradient(to right, transparent, rgba(${et.rgb},0.4), transparent)` }} />
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: `rgba(${et.rgb},0.08)` }}>
                          <WorldIcon name={e.worldIcon} size={14} style={{ color: et.accent }} />
                        </div>
                        <div>
                          <h4 className="text-[13px]" style={{ color: C.text1, fontWeight: 700 }}>「{e.endingName}」</h4>
                          <span className="text-[9px]" style={{ color: C.text4 }}>{e.worldName}  ·  第 {e.turnCount} 回合</span>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        {e.endingCategory && (() => { const el = ENDING_LABELS[e.endingCategory]; return (
                          <span className="text-[8px] px-1.5 py-0.5 rounded tracking-wider" style={{ background: "#f0f0f0", color: el.color, fontWeight: 600 }}>{el.label}</span>
                        ); })()}
                        <span className="text-[9px]" style={{ color: C.text4 }}>{new Date(e.timestamp).toLocaleDateString()}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg" style={{ background: e.isUser ? `rgba(${C.goldRgb},0.04)` : "rgba(100,100,130,0.04)" }}>
                      <Target size={10} style={{ color: e.isUser ? C.gold : C.text4 }} />
                      <span className="text-[10px]" style={{ color: C.text2, fontWeight: 500 }}>{e.completerName}</span>
                      {e.mission && <span className="text-[9px]" style={{ color: C.text4 }}>— {e.mission}</span>}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
