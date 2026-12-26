/**
 * Ringtone & Notification Sound System
 * Uses Web Audio API to synthesize built-in tones.
 * Supports per-character overrides stored in localStorage/Dexie.
 * Supports custom uploaded ringtones stored in IndexedDB.
 */
import { dualSave } from "./dbStorage";
import { kvSet, kvGet } from "./db";

// ═══════════════════════════════════════════════════
// ─── Sound Definitions ──────────────────────────
// ═══════════════════════════════════════════════════

export type SoundCategory = "message" | "voiceCall" | "videoCall" | "outgoing";

export interface SoundPreset {
  id: string;
  name: string;
  nameEn: string;
  /** Synthesis function: returns a stop() handle */
  play: (ctx: AudioContext, dest: AudioNode) => { stop: () => void };
}

// Helper: create an oscillator note
function note(
  ctx: AudioContext, dest: AudioNode,
  freq: number, type: OscillatorType,
  startTime: number, duration: number,
  gainVal = 0.25, fadeOut = 0.05
): { osc: OscillatorNode; gain: GainNode } {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startTime);
  gain.gain.setValueAtTime(gainVal, startTime);
  gain.gain.linearRampToValueAtTime(0, startTime + duration - fadeOut);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(startTime);
  osc.stop(startTime + duration);
  return { osc, gain };
}

// ─── Message Notification Sounds ─────────────

const msgTriTone: SoundPreset = {
  id: "tri_tone",
  name: "三全音",
  nameEn: "Tri-Tone",
  play: (ctx, dest) => {
    const t = ctx.currentTime;
    const nodes = [
      note(ctx, dest, 1046.5, "sine", t, 0.12, 0.3),
      note(ctx, dest, 1318.5, "sine", t + 0.14, 0.12, 0.3),
      note(ctx, dest, 1568, "sine", t + 0.28, 0.18, 0.3),
    ];
    return { stop: () => nodes.forEach(n => { try { n.osc.stop(); } catch {} }) };
  }
};

const msgBamboo: SoundPreset = {
  id: "bamboo",
  name: "竹韵",
  nameEn: "Bamboo",
  play: (ctx, dest) => {
    const t = ctx.currentTime;
    const nodes = [
      note(ctx, dest, 880, "triangle", t, 0.08, 0.35),
      note(ctx, dest, 1100, "triangle", t + 0.1, 0.08, 0.25),
    ];
    return { stop: () => nodes.forEach(n => { try { n.osc.stop(); } catch {} }) };
  }
};

const msgChime: SoundPreset = {
  id: "chime",
  name: "风铃",
  nameEn: "Chime",
  play: (ctx, dest) => {
    const t = ctx.currentTime;
    const nodes = [
      note(ctx, dest, 2093, "sine", t, 0.25, 0.2),
      note(ctx, dest, 1568, "sine", t + 0.05, 0.3, 0.12),
    ];
    return { stop: () => nodes.forEach(n => { try { n.osc.stop(); } catch {} }) };
  }
};

const msgGlass: SoundPreset = {
  id: "glass",
  name: "水晶",
  nameEn: "Glass",
  play: (ctx, dest) => {
    const t = ctx.currentTime;
    const nodes = [
      note(ctx, dest, 3136, "sine", t, 0.15, 0.18),
      note(ctx, dest, 2637, "sine", t + 0.03, 0.2, 0.1),
      note(ctx, dest, 3520, "sine", t + 0.08, 0.12, 0.08),
    ];
    return { stop: () => nodes.forEach(n => { try { n.osc.stop(); } catch {} }) };
  }
};

const msgDrop: SoundPreset = {
  id: "drop",
  name: "水滴",
  nameEn: "Drop",
  play: (ctx, dest) => {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1800, t);
    osc.frequency.exponentialRampToValueAtTime(600, t + 0.15);
    gain.gain.setValueAtTime(0.3, t);
    gain.gain.linearRampToValueAtTime(0, t + 0.2);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(t);
    osc.stop(t + 0.2);
    return { stop: () => { try { osc.stop(); } catch {} } };
  }
};

const msgPulse: SoundPreset = {
  id: "pulse",
  name: "脉冲",
  nameEn: "Pulse",
  play: (ctx, dest) => {
    const t = ctx.currentTime;
    const nodes = [
      note(ctx, dest, 660, "square", t, 0.06, 0.2),
      note(ctx, dest, 880, "square", t + 0.08, 0.06, 0.2),
    ];
    return { stop: () => nodes.forEach(n => { try { n.osc.stop(); } catch {} }) };
  }
};

// ─── Call Ringtone Sounds (loop-able) ────────

function createLoopingRingtone(
  playOnce: (ctx: AudioContext, dest: AudioNode, startTime: number) => void,
  cycleDuration: number
): SoundPreset["play"] {
  return (ctx, dest) => {
    let stopped = false;
    let timeoutId: ReturnType<typeof setTimeout>;
    const playLoop = () => {
      if (stopped) return;
      playOnce(ctx, dest, ctx.currentTime);
      timeoutId = setTimeout(playLoop, cycleDuration * 1000);
    };
    playLoop();
    return {
      stop: () => {
        stopped = true;
        clearTimeout(timeoutId);
      }
    };
  };
}

const callClassic: SoundPreset = {
  id: "classic_ring",
  name: "经典",
  nameEn: "Classic",
  play: createLoopingRingtone((ctx, dest, t) => {
    // Two-tone ring pattern
    [0, 0.15, 0.3, 0.45].forEach((offset, i) => {
      const freq = i % 2 === 0 ? 880 : 698;
      note(ctx, dest, freq, "sine", t + offset, 0.12, 0.25);
    });
  }, 1.5),
};

const callRipple: SoundPreset = {
  id: "ripple",
  name: "涟漪",
  nameEn: "Ripple",
  play: createLoopingRingtone((ctx, dest, t) => {
    [0, 0.12, 0.24, 0.36, 0.48].forEach((offset, i) => {
      const freq = 600 + i * 150;
      note(ctx, dest, freq, "sine", t + offset, 0.1, 0.2);
    });
  }, 1.8),
};

const callStarlight: SoundPreset = {
  id: "starlight",
  name: "星光",
  nameEn: "Starlight",
  play: createLoopingRingtone((ctx, dest, t) => {
    [0, 0.2, 0.4].forEach((offset, i) => {
      const freqs = [1047, 1319, 1568];
      note(ctx, dest, freqs[i], "sine", t + offset, 0.18, 0.22);
    });
  }, 1.6),
};

const callGentle: SoundPreset = {
  id: "gentle",
  name: "轻柔",
  nameEn: "Gentle",
  play: createLoopingRingtone((ctx, dest, t) => {
    note(ctx, dest, 523, "sine", t, 0.4, 0.2);
    note(ctx, dest, 659, "sine", t + 0.15, 0.35, 0.15);
    note(ctx, dest, 784, "sine", t + 0.3, 0.3, 0.12);
  }, 2.0),
};

const callUrgent: SoundPreset = {
  id: "urgent",
  name: "急促",
  nameEn: "Urgent",
  play: createLoopingRingtone((ctx, dest, t) => {
    [0, 0.08, 0.16, 0.24, 0.5, 0.58, 0.66, 0.74].forEach((offset) => {
      note(ctx, dest, 1000, "square", t + offset, 0.06, 0.2);
    });
  }, 1.4),
};

// ─── Outgoing Call Tones ─────────────────────

const outClassicDial: SoundPreset = {
  id: "classic_dial",
  name: "经典拨号",
  nameEn: "Classic Dial",
  play: createLoopingRingtone((ctx, dest, t) => {
    note(ctx, dest, 440, "sine", t, 0.8, 0.15);
  }, 3.0),
};

const outDigital: SoundPreset = {
  id: "digital",
  name: "数字",
  nameEn: "Digital",
  play: createLoopingRingtone((ctx, dest, t) => {
    note(ctx, dest, 480, "sine", t, 0.4, 0.12);
    note(ctx, dest, 620, "sine", t, 0.4, 0.12);
  }, 2.5),
};

const outSoft: SoundPreset = {
  id: "soft_dial",
  name: "柔和",
  nameEn: "Soft",
  play: createLoopingRingtone((ctx, dest, t) => {
    note(ctx, dest, 392, "sine", t, 0.6, 0.12);
    note(ctx, dest, 523, "sine", t + 0.02, 0.55, 0.08);
  }, 2.8),
};

// ─── Silent ──────────────────────────────────

const silent: SoundPreset = {
  id: "silent",
  name: "无",
  nameEn: "Silent",
  play: () => ({ stop: () => {} }),
};

// ═══════════════════════════════════════════════════
// ─── Preset Collections ─────────────────────────
// ═══════════════════════════════════════════════════

export const MESSAGE_SOUNDS: SoundPreset[] = [
  msgTriTone, msgBamboo, msgChime, msgGlass, msgDrop, msgPulse, silent,
];

export const VOICE_CALL_RINGTONES: SoundPreset[] = [
  callClassic, callRipple, callStarlight, callGentle, callUrgent, silent,
];

export const VIDEO_CALL_RINGTONES: SoundPreset[] = [
  callClassic, callRipple, callStarlight, callGentle, callUrgent, silent,
];

export const OUTGOING_CALL_TONES: SoundPreset[] = [
  outClassicDial, outDigital, outSoft, silent,
];

export function getPresetsForCategory(cat: SoundCategory): SoundPreset[] {
  switch (cat) {
    case "message": return MESSAGE_SOUNDS;
    case "voiceCall": return VOICE_CALL_RINGTONES;
    case "videoCall": return VIDEO_CALL_RINGTONES;
    case "outgoing": return OUTGOING_CALL_TONES;
  }
}

// ═══════════════════════════════════════════════════
// ─── Settings Storage ───────────────────────────
// ═══════════════════════════════════════════════════

export interface RingtoneSettings {
  /** Global defaults */
  messageSoundId: string;
  voiceCallRingtoneId: string;
  videoCallRingtoneId: string;
  outgoingCallToneId: string;
  /** Per-character overrides: { [personaId]: { message?: soundId, voiceCall?: soundId, ... } } */
  perCharacter: Record<string, Partial<Record<SoundCategory, string>>>;
}

const DEFAULT_SETTINGS: RingtoneSettings = {
  messageSoundId: "tri_tone",
  voiceCallRingtoneId: "classic_ring",
  videoCallRingtoneId: "starlight",
  outgoingCallToneId: "classic_dial",
  perCharacter: {},
};

let cachedSettings: RingtoneSettings | null = null;

export function loadRingtoneSettings(): RingtoneSettings {
  if (cachedSettings) return cachedSettings;
  try {
    const raw = localStorage.getItem("app_ringtone_settings");
    if (raw) {
      cachedSettings = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
      return cachedSettings;
    }
  } catch {}
  cachedSettings = { ...DEFAULT_SETTINGS };
  return cachedSettings;
}

export function saveRingtoneSettings(settings: RingtoneSettings) {
  cachedSettings = settings;
  try {
    localStorage.setItem("app_ringtone_settings", JSON.stringify(settings));
  } catch {}
  dualSave("app_ringtone_settings", settings);
}

/** Get the effective sound ID for a persona + category */
export function getEffectiveSoundId(personaId: string | null, category: SoundCategory): string {
  const s = loadRingtoneSettings();
  // Check per-character override
  if (personaId && s.perCharacter[personaId]?.[category]) {
    return s.perCharacter[personaId][category]!;
  }
  // Fall back to global
  switch (category) {
    case "message": return s.messageSoundId;
    case "voiceCall": return s.voiceCallRingtoneId;
    case "videoCall": return s.videoCallRingtoneId;
    case "outgoing": return s.outgoingCallToneId;
  }
}

// ─── In-Chat Sound Toggle ────────────────────────
// When enabled, plays a message sound for EVERY incoming AI reply
// even when the user is viewing that exact conversation.

const IN_CHAT_SOUND_KEY = "chat_in_chat_sound_enabled";

export function isInChatSoundEnabled(): boolean {
  try {
    return localStorage.getItem(IN_CHAT_SOUND_KEY) === "true";
  } catch {
    return false;
  }
}

export function setInChatSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(IN_CHAT_SOUND_KEY, String(enabled));
  } catch {}
}

// ═══════════════════════════════════════════════════
// ─── Playback Engine ────────────────────────────
// ═══════════════════════════════════════════════════

let audioCtx: AudioContext | null = null;
let currentHandle: { stop: () => void } | null = null;

function getAudioContext(): AudioContext {
  if (!audioCtx || audioCtx.state === "closed") {
    audioCtx = new AudioContext();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/** Play a sound once (for message notifications or previewing) */
export function playSound(soundId: string, category: SoundCategory): { stop: () => void } {
  stopCurrentSound();
  const presets = getPresetsForCategory(category);
  const preset = presets.find(p => p.id === soundId) || presets[0];
  if (preset.id === "silent") return { stop: () => {} };

  const ctx = getAudioContext();
  const handle = preset.play(ctx, ctx.destination);
  currentHandle = handle;
  return handle;
}

/** Play the correct sound for a persona + category (supports custom ringtones) */
export function playSoundForPersona(personaId: string | null, category: SoundCategory): { stop: () => void } {
  const soundId = getEffectiveSoundId(personaId, category);
  if (soundId.startsWith("custom_")) {
    const handleRef: { current: { stop: () => void } | null } = { current: null };
    playCustomRingtone(soundId, category).then(h => { handleRef.current = h; });
    return { stop: () => { handleRef.current?.stop(); stopCurrentSound(); } };
  }
  return playSound(soundId, category);
}

/** Stop any currently playing sound */
export function stopCurrentSound() {
  if (currentHandle) {
    currentHandle.stop();
    currentHandle = null;
  }
}

/** Preview a sound (play once briefly) — for settings UI */
export function previewSound(soundId: string, category: SoundCategory) {
  stopCurrentSound();
  // Check custom ringtone first
  const customId = soundId;
  if (customId.startsWith("custom_")) {
    playCustomRingtone(customId, category);
    return { stop: () => stopCurrentSound() };
  }
  const handle = playSound(soundId, category);
  // Auto-stop after 3 seconds for ringtones
  if (category !== "message") {
    setTimeout(() => {
      try { handle.stop(); } catch {}
      if (currentHandle === handle) currentHandle = null;
    }, 3000);
  }
  return handle;
}

// ═══════════════════════════════════════════════════
// ─── Custom Ringtone System ─────────────────────
// ═══════════════════════════════════════════════════

/** Max file size: 1 MB */
export const CUSTOM_RINGTONE_MAX_SIZE = 1 * 1024 * 1024;
/** Max total custom ringtones */
export const CUSTOM_RINGTONE_MAX_COUNT = 20;
/** Accepted MIME types */
export const CUSTOM_RINGTONE_ACCEPT = "audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/aac,audio/x-m4a,.mp3,.wav,.ogg,.m4a,.aac";

export interface CustomRingtone {
  id: string;           // "custom_xxx"
  name: string;         // User-visible name (file name or user input)
  category: SoundCategory;
  dataUrl: string;      // base64 data URL
  fileSize: number;     // bytes
  mimeType: string;
  createdAt: number;
}

const CUSTOM_RT_STORAGE_KEY = "app_custom_ringtones";

/** In-memory cache for custom ringtones metadata (without heavy dataUrl) */
let customRingtonesCache: CustomRingtone[] | null = null;

/** Load all custom ringtones metadata from Dexie */
export async function loadCustomRingtones(): Promise<CustomRingtone[]> {
  if (customRingtonesCache) return customRingtonesCache;
  try {
    const data = await kvGet<CustomRingtone[]>(CUSTOM_RT_STORAGE_KEY, []);
    customRingtonesCache = data || [];
    return customRingtonesCache;
  } catch {
    return [];
  }
}

/** Save all custom ringtones to Dexie */
async function saveCustomRingtones(list: CustomRingtone[]): Promise<void> {
  customRingtonesCache = list;
  await kvSet(CUSTOM_RT_STORAGE_KEY, list);
}

/** Format file size for display */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Upload a custom ringtone from a File object.
 * Returns the new CustomRingtone on success, or an error string.
 */
export async function uploadCustomRingtone(
  file: File,
  category: SoundCategory,
  customName?: string,
): Promise<CustomRingtone | string> {
  // Validate size
  if (file.size > CUSTOM_RINGTONE_MAX_SIZE) {
    return `文件过大（${formatFileSize(file.size)}）。单个铃声文件不能超过 ${formatFileSize(CUSTOM_RINGTONE_MAX_SIZE)}。`;
  }

  // Validate type
  const validTypes = ["audio/mpeg", "audio/wav", "audio/ogg", "audio/mp4", "audio/aac", "audio/x-m4a", "audio/mp3"];
  if (!validTypes.includes(file.type) && !file.name.match(/\.(mp3|wav|ogg|m4a|aac)$/i)) {
    return `不支持的文件格式。请上传 MP3、WAV、OGG、M4A 或 AAC 文件。`;
  }

  // Check count limit
  const existing = await loadCustomRingtones();
  if (existing.length >= CUSTOM_RINGTONE_MAX_COUNT) {
    return `自定义铃声数量已达上限（${CUSTOM_RINGTONE_MAX_COUNT} 个）。请先删除一些再上传。`;
  }

  // Read as data URL
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject("读取文件失败");
    reader.readAsDataURL(file);
  });

  const displayName = customName || file.name.replace(/\.[^.]+$/, "");
  const id = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  const entry: CustomRingtone = {
    id,
    name: displayName.slice(0, 30), // truncate name
    category,
    dataUrl,
    fileSize: file.size,
    mimeType: file.type || "audio/mpeg",
    createdAt: Date.now(),
  };

  const next = [...existing, entry];
  await saveCustomRingtones(next);
  return entry;
}

/** Max ringtone duration in seconds (for voice-to-ringtone trimming) */
export const MAX_RINGTONE_SECONDS = 30;

/**
 * Save a voice message directly as a custom ringtone from a data URL.
 * Skips the File size/type validation — used for voice-to-ringtone after optional trimming.
 * Returns the new CustomRingtone on success, or an error string.
 */
export async function saveVoiceAsRingtone(
  dataUrl: string,
  category: SoundCategory,
  displayName: string,
  mimeType: string = "audio/wav",
): Promise<CustomRingtone | string> {
  const existing = await loadCustomRingtones();
  if (existing.length >= CUSTOM_RINGTONE_MAX_COUNT) {
    return `自定义铃声数量已达上限（${CUSTOM_RINGTONE_MAX_COUNT} 个）。请先删除一些再上传。`;
  }

  // Estimate size from data URL (base64 → ~75% of string length)
  const estimatedSize = Math.ceil(dataUrl.length * 0.75);
  const id = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  const entry: CustomRingtone = {
    id,
    name: displayName.slice(0, 30),
    category,
    dataUrl,
    fileSize: estimatedSize,
    mimeType,
    createdAt: Date.now(),
  };

  const next = [...existing, entry];
  await saveCustomRingtones(next);
  return entry;
}

/** Delete a custom ringtone by id */
export async function deleteCustomRingtone(id: string): Promise<void> {
  const existing = await loadCustomRingtones();
  const next = existing.filter(r => r.id !== id);
  await saveCustomRingtones(next);

  // Also clean up any references in ringtone settings
  const settings = loadRingtoneSettings();
  let changed = false;
  if (settings.messageSoundId === id) { settings.messageSoundId = DEFAULT_SETTINGS.messageSoundId; changed = true; }
  if (settings.voiceCallRingtoneId === id) { settings.voiceCallRingtoneId = DEFAULT_SETTINGS.voiceCallRingtoneId; changed = true; }
  if (settings.videoCallRingtoneId === id) { settings.videoCallRingtoneId = DEFAULT_SETTINGS.videoCallRingtoneId; changed = true; }
  if (settings.outgoingCallToneId === id) { settings.outgoingCallToneId = DEFAULT_SETTINGS.outgoingCallToneId; changed = true; }
  for (const pid of Object.keys(settings.perCharacter)) {
    const pc = settings.perCharacter[pid];
    for (const cat of Object.keys(pc) as SoundCategory[]) {
      if (pc[cat] === id) { delete pc[cat]; changed = true; }
    }
    if (Object.keys(pc).length === 0) { delete settings.perCharacter[pid]; }
  }
  if (changed) saveRingtoneSettings(settings);
}

/** Get custom ringtones for a specific category */
export async function getCustomRingtonesForCategory(category: SoundCategory): Promise<CustomRingtone[]> {
  const all = await loadCustomRingtones();
  return all.filter(r => r.category === category);
}

/** Play a custom ringtone by id */
export async function playCustomRingtone(id: string, category: SoundCategory): Promise<{ stop: () => void }> {
  stopCurrentSound();
  const all = await loadCustomRingtones();
  const entry = all.find(r => r.id === id);
  if (!entry) return { stop: () => {} };

  const isLoop = category !== "message";
  let audio: HTMLAudioElement | null = null;
  let stopped = false;

  try {
    audio = new Audio(entry.dataUrl);
    audio.loop = isLoop;
    audio.volume = 1.0;
    await audio.play();
  } catch {
    return { stop: () => {} };
  }

  const handle = {
    stop: () => {
      stopped = true;
      if (audio) {
        audio.pause();
        audio.currentTime = 0;
        audio.src = "";
        audio = null;
      }
    }
  };

  currentHandle = handle;

  // Auto-stop preview after 3 seconds for ringtones
  if (isLoop) {
    setTimeout(() => {
      if (!stopped) handle.stop();
      if (currentHandle === handle) currentHandle = null;
    }, 3000);
  }

  return handle;
}

/**
 * Enhanced playSound that also handles custom ringtones.
 * Falls back to built-in if not a custom_ id.
 */
export function playSoundEnhanced(soundId: string, category: SoundCategory): { stop: () => void } {
  if (soundId.startsWith("custom_")) {
    // Async but we return an immediate handle
    const handleRef: { current: { stop: () => void } | null } = { current: null };
    playCustomRingtone(soundId, category).then(h => { handleRef.current = h; });
    return { stop: () => { handleRef.current?.stop(); stopCurrentSound(); } };
  }
  return playSound(soundId, category);
}

/**
 * Enhanced playSoundForPersona that handles custom ringtones.
 */
export function playSoundForPersonaEnhanced(personaId: string | null, category: SoundCategory): { stop: () => void } {
  const soundId = getEffectiveSoundId(personaId, category);
  return playSoundEnhanced(soundId, category);
}