import React, { useState, useEffect, useRef } from "react";
import { ChevronLeft, RefreshCw, Trash2, Check, Plus, Monitor, Download, Upload, FileJson, Edit2, Power, X, ChevronRight, ChevronDown, Palette, Type, Link as LinkIcon, UploadCloud, MessageCircle, Mail, MapPin, Search, Image as ImageIcon, RotateCcw, Smartphone, Camera, Book, Settings as SettingsIcon, Gift, Phone, Newspaper, CreditCard, Volume2, Bell, Video, PhoneOutgoing } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { cn } from "@/lib/utils";
import { Preset, PresetProfile, MiniMaxTTSPreset } from "./types";
import { safeJsonParse, safeLoadFromStorage, safeSaveToStorage, normalizeBaseUrl, getModelListUrls, apiFetch } from "./safeStorage";
import { compressImageFile } from "./imageUtils";
import { loadNovelAIConfig, saveNovelAIConfig, DEFAULT_NOVELAI_CONFIG, NOVELAI_MODELS, NOVELAI_RESOLUTIONS, NOVELAI_SAMPLERS, generateImage, isV4Model, type NovelAIConfig } from "./novelaiService";
import { db, kvSet, kvGet, setAllMessages, setAllMessagesFallback, setAllPersonas, setAllSessions, setAllMoments, setAllStickers, setAllUserMasks, setAllWorldBookEntries, setAllWorldBookCategories, setAllWalletTransactions, setAllFriendRequests, clearDB } from "./db";
import { DEXIE_TABLE_KEYS, dualSave, dualRemove, dualLoad } from "./dbStorage";
import { loadMiniMaxConfig, saveMiniMaxConfig, testMiniMaxTTS, resetRouteCache, getLastProbeLogs, MINIMAX_VOICE_PRESETS, DEFAULT_MINIMAX_CONFIG, type MiniMaxTTSConfig } from "./minimaxTTS";
import { loadRingtoneSettings, saveRingtoneSettings, MESSAGE_SOUNDS, VOICE_CALL_RINGTONES, VIDEO_CALL_RINGTONES, OUTGOING_CALL_TONES, previewSound, stopCurrentSound, type RingtoneSettings, type SoundCategory, loadCustomRingtones, uploadCustomRingtone, deleteCustomRingtone, type CustomRingtone, CUSTOM_RINGTONE_MAX_SIZE, CUSTOM_RINGTONE_ACCEPT, formatFileSize, playCustomRingtone, isInChatSoundEnabled, setInChatSoundEnabled } from "./ringtones";
import { isNotificationSupported, getNotificationPermission, requestNotificationPermission, isSystemNotifEnabled, setSystemNotifEnabled, sendTestNotification, sendDelayedBackgroundTest } from "./systemNotification";
import { performBackupExport } from "./exportBackup";
import { loadMcpServers, saveMcpServers, newMcpServerId, mcpListTools, resetMcpSession, type McpServer } from './mcpClient';

// Types
interface AppConfig {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
}

const DEFAULT_CONFIG: AppConfig = {
  id: "default",
  name: "默认配置",
  baseUrl: "https://api.openai.com/v1",
  apiKey: "",
  model: "gpt-3.5-turbo",
  temperature: 0.7,
};

const DEFAULT_PRESETS: Preset[] = [
    {
        id: "chain_of_thought",
        name: "DeepSeek思维链 (隐藏)",
        content: "You are a deep thinking AI. You MUST first think about the user's request in a <think> block, analyzing the intent, tone, and potential nuances. Then, output your final response outside the block. The thinking process should be detailed.",
        enabled: false
    }
];

const DEFAULT_PROFILES: PresetProfile[] = [
    {
        id: "default_profile",
        name: "默认预设",
        items: DEFAULT_PRESETS
    }
];

const CSS_TEMPLATE = `/* =========================================
   小心机 - 全局样式覆盖模板 (完整版)
   =========================================
   提示: 取消注释 (删除 /* 和 */) 即可启用
   所有属性均使用 !important 确保覆盖
   ========================================= */

:root {
  /* 基础变量 */
  --primary-color: #030213;
  --bg-color: #F2F2F7;
}

/* ==========================================
   1. 顶部导航栏 (Chat Header)
   ========================================== */

/* 导航栏整体容器 */
/* .chat-header-content {
    background-color: rgba(255,255,255,0.8) !important;
    border-bottom-color: rgba(0,0,0,0.05) !important;
} */

/* 标题文字 */
/* .chat-header-title {
    color: #000000 !important;
} */

/* 一键隐藏所有状态文字 (在线、刚刚活跃、正在输入…、见面中 等全部) */
/* .chat-header-status { display: none !important; } */

/* 只隐藏默认"在线"文字，保留其他状态 */
/* .chat-header-status-online { display: none !important; } */

/* 自定义状态文字样式 (每种状态可单独控制) */
/* .chat-header-status-online { color: #22c55e !important; } */
/* .chat-header-status-custom { color: #999 !important; } */
/* .chat-header-status-typing { color: #6b7280 !important; } */
/* .chat-header-status-offline { color: #9333ea !important; } */

/* 头像右下角在线小圆点 */
/* .chat-header-avatar-badge { display: none !important; } */
/* .chat-header-avatar-badge-dot {
    background-color: #22c55e !important;
    width: 8px !important;
    height: 8px !important;
} */

/* 右侧操作按钮 */
/* .chat-header-action-btn {
    color: #111827 !important;
} */

/* 下拉菜单 */
/* .chat-header-menu {
    background-color: #ffffff !important;
    border-color: rgba(0,0,0,0.05) !important;
} */

/* ==========================================
   2. 消息列表区域 (Message List)
   ========================================== */

/* 消息列表背景 (普通模式) */
/* .chat-message-list {
    background-color: #F2F2F7 !important;
} */

/* 时间戳胶囊 */
/* .chat-timestamp-text {
    color: #999 !important;
    background-color: transparent !important;
} */

/* 系统消息 (居中灰色胶囊) */
/* .chat-system-message-text {
    background-color: rgba(0,0,0,0.05) !important;
    color: #999 !important;
    border-radius: 9999px !important;
} */

/* 撤回提示文字 */
/* .chat-recalled-message-text {
    color: #999 !important;
} */

/* ==========================================
   3. 消息气泡 (Chat Bubbles)
   ==========================================
   仅影响文字消息和图片消息。
   红包和通话有独立的 class，互不干扰。
   ========================================== */

/* .chat-bubble-me {
  background-color: #000000 !important;
  color: #ffffff !important;
  border-radius: 16px !important;
  border-top-right-radius: 2px !important;
} */

/* .chat-bubble-other {
  background-color: #ffffff !important;
  color: #000000 !important;
  border-radius: 16px !important;
  border-top-left-radius: 2px !important;
  border: 1px solid rgba(0,0,0,0.05) !important;
} */

/* 气泡容器 (包裹气泡+发送者名等) */
/* .chat-bubble-container { } */

/* 对方头像 */
/* .chat-avatar-other {
    border-radius: 9999px !important;
    ring-color: white !important;
} */

/* 自己头像 */
/* .chat-avatar-me {
    border-radius: 9999px !important;
} */

/* 群聊发送者昵称 */
/* .chat-sender-name {
    color: #9ca3af !important;
} */

/* ==========================================
   4. 红包卡片 (Red Packet)
   ==========================================
   红包有独立 class，不受 chat-bubble 影响。
   .red-packet-bubble     = 红包通用
   .red-packet-bubble-me  = 我发的红包
   .red-packet-bubble-other = 对方的红包
   ========================================== */

/* 红包整体气泡 */
/* .red-packet-bubble-me {
    background-color: #c9372c !important;
    border-color: #c9372c !important;
} */
/* .red-packet-bubble-other {
    background-color: #c9372c !important;
    border-color: #c9372c !important;
    color: #ffffff !important;
} */

/* 红包图标容器 & 图标 */
/* .red-packet-icon-container {
    background-color: rgba(255,255,255,0.2) !important;
} */
/* .red-packet-icon {
    color: #ffffff !important;
} */

/* 红包祝福语文字 */
/* .red-packet-text {
    color: #ffffff !important;
} */

/* 红包副标题 (微信红包 / 已领取) */
/* .red-packet-subtext {
    color: rgba(255,255,255,0.7) !important;
} */

/* ==========================================
   5. 通话卡片 (Call Message)
   ==========================================
   通话有独立 class，不受 chat-bubble 影响。
   .call-message-bubble     = 通话通用
   .call-message-bubble-me  = 我发起的通话
   .call-message-bubble-other = 对方发起的通话
   ========================================== */

/* 通话气泡整体 */
/* .call-message-bubble-me {
    background-color: #1a1a1a !important;
} */
/* .call-message-bubble-other {
    background-color: #f3f4f6 !important;
    border-color: #e5e7eb !important;
} */

/* 通话图标容器 & 图标 */
/* .call-icon-container {
    background-color: rgba(255,255,255,0.15) !important;
} */
/* .call-icon {
    color: inherit !important;
} */

/* 通话类型文字 (语音通话 / 视频通话) */
/* .call-message-text {
    color: inherit !important;
} */

/* 通话状态 (已拒绝 / 未接听 / 通话时长) */
/* .call-message-status {
    color: inherit !important;
} */

/* ==========================================
   6. 语音消息 (Voice Message)
   ========================================== */

/* 语音消息容器 */
/* .voice-message-bubble { } */

/* 播放图标容器 */
/* .voice-message-icon-container {
    background-color: rgba(0,0,0,0.05) !important;
} */

/* 波形条 */
/* .voice-message-bar {
    background-color: rgba(0,0,0,0.3) !important;
} */

/* ==========================================
   7. 图片消息 & 贴纸 (Image & Sticker)
   ========================================== */

/* 图片消息容器 */
/* .image-message-bubble {
    border-radius: 12px !important;
} */

/* 图片本身 */
/* .image-message-img {
    border-radius: 12px !important;
} */

/* 贴纸消息 */
/* .sticker-message-bubble { } */
/* .sticker-message-img {
    width: 128px !important;
} */

/* ==========================================
   8. 气泡内部高级元素 (Inside Bubble)
   ========================================== */

/* 消息文字容器 */
/* .chat-message-text-container { } */
/* .chat-message-text { } */

/* 引用消息容器 */
/* .chat-quote-container {
    border-left: 2px solid #ccc !important;
    padding-left: 8px !important;
} */

/* 引用消息正文 */
/* .chat-quote-body {
    color: #666 !important;
    font-style: italic !important;
} */

/* 引用出处/标题 */
/* .chat-quote-reference {
    background-color: rgba(0,0,0,0.05) !important;
    color: #888 !important;
} */

/* 心理活动/旁白 */
/* .chat-inner-thought {
    color: #8E8E93 !important;
    font-style: italic !important;
    border-bottom: 1px solid rgba(0,0,0,0.1) !important;
} */

/* 翻译按钮 */
/* .chat-translation-btn {
    opacity: 0.7 !important;
} */

/* ==========================================
   9. 线下模式 (Offline Mode)
   ==========================================
   线下模式时消息列表背景自动变为 #1a1a1a
   ========================================== */

/* 线下模式消息列表背景 (需要覆盖内联class) */
/* .chat-message-list {
    background-color: #0d0d0d !important;
} */

/* 顶部图标+标签区 */
/* .offline-mode-container { opacity: 0.5 !important; } */
/* .offline-mode-icon { color: rgba(255,255,255,0.5) !important; } */
/* .offline-mode-label { color: rgba(255,255,255,0.4) !important; } */

/* 线下消息卡片 (统一) */
/* .offline-message-card {
    border-radius: 16px !important;
    border-color: rgba(255,255,255,0.08) !important;
} */

/* 自己的线下卡片 */
/* .offline-card-me {
    background-color: #2c2c2e !important;
} */

/* 对方的线下卡片 */
/* .offline-card-other {
    background-color: #1c1c1e !important;
} */

/* 线下模式文字内容 */
/* .offline-text-content {
    font-family: 'Times New Roman', serif !important;
    line-height: 1.8 !important;
    color: rgba(255,255,255,0.9) !important;
    font-size: 16px !important;
} */

/* ==========================================
   10. 底部输入栏 (Input Area)
   ========================================== */

/* 输入栏整体容器 */
/* .chat-input-area {
    background-color: rgba(255,255,255,0.9) !important;
    border-top-color: rgba(0,0,0,0.05) !important;
} */

/* 输入框外壳 (圆角pill) */
/* .chat-input-box-container {
    background-color: #f3f4f6 !important;
    border-radius: 20px !important;
} */

/* 输入框文字 */
/* .chat-input-textarea {
    color: #111827 !important;
} */

/* 发送按钮 */
/* .chat-send-btn {
    background-color: #000000 !important;
    color: #ffffff !important;
} */

/* 加号按钮 / 语音按钮 / 表情按钮 */
/* .chat-plus-btn { color: #6b7280 !important; } */
/* .chat-voice-btn { color: #6b7280 !important; } */
/* .chat-sticker-btn { color: #9ca3af !important; } */

/* ==========================================
   11. 工具面板 (More Menu / Tool Panel)
   ========================================== */

/* 工具面板背景 */
/* .chat-more-menu {
    background-color: #F7F7F7 !important;
    border-top-color: rgba(0,0,0,0.05) !important;
} */

/* 工具面板网格 */
/* .chat-more-menu-grid { } */

/* ==========================================
   12. 打字指示器 & 其他状态
   ========================================== */

/* 正在输入指示器气泡 */
/* .chat-typing-indicator {
    background-color: #ffffff !important;
    border-color: #f3f4f6 !important;
} */

/* 已被拉黑提示栏 */
/* .chat-blocked-bar {
    background-color: #f9fafb !important;
    color: #9ca3af !important;
} */

/* 陌生人添加好友横幅 */
/* .chat-stranger-banner {
    background-color: rgba(255,255,255,0.8) !important;
} */

/* 多选模式工具栏 */
/* .chat-selection-toolbar {
    background-color: rgba(255,255,255,0.9) !important;
} */
`;

interface Theme {
    id: string;
    name: string;
    css: string;
}

const DEFAULT_THEMES: Theme[] = [
    { id: "default", name: "默认主题", css: "" }
];

export const SettingsApp: React.FC<{ 
    onBack?: () => void;
    isFullScreen?: boolean;
    onToggleFullScreen?: () => void;
    onUpdateCustomCss?: (css: string) => void;
    wallpaper?: string | null;
    onUpdateWallpaper?: (url: string | null) => void;
    backHandlerRef?: React.MutableRefObject<(() => boolean) | null>;
}> = ({ onBack, isFullScreen, onToggleFullScreen, onUpdateCustomCss, wallpaper, onUpdateWallpaper, backHandlerRef }) => {
  const [view, setView] = useState<'main' | 'presets' | 'preset_edit' | 'ui' | 'theme_edit' | 'novelai' | 'minimax' | 'ringtones' | 'mcp'>('main');

  // --- Swipe-back handler registration ---
  const settingsNavRef = useRef({ view: 'main' as string });
  useEffect(() => { settingsNavRef.current.view = view; });
  useEffect(() => {
    if (!backHandlerRef) return;
    backHandlerRef.current = () => {
      const v = settingsNavRef.current.view;
      if (v === 'preset_edit') { setView('presets'); return true; }
      if (v === 'theme_edit') { setView('ui'); return true; }
      if (v !== 'main') { setView('main'); return true; }
      return false; // At main — let parent handle (go home)
    };
    return () => { backHandlerRef.current = null; };
  }, [backHandlerRef]);
  
  // Custom CSS State — sync load from localStorage to avoid preview flash
  const [customCss, setCustomCss] = useState(() => {
      if (typeof window !== 'undefined') {
          return localStorage.getItem("app_custom_css") || "";
      }
      return "";
  });

  // Inline Cards toggle
  const [inlineCardsEnabled, setInlineCardsEnabled] = useState<boolean>(() => {
      return safeJsonParse(localStorage.getItem("chat_inline_cards_enabled"), false);
  });

  // Theme Management
  const [themes, setThemes] = useState<Theme[]>(() => {
      return safeJsonParse(localStorage.getItem("chat_themes"), DEFAULT_THEMES);
  });
  const [activeThemeId, setActiveThemeId] = useState<string>("default");

  // Bubble Config State (Helper to generate CSS)
  const [bubbleConfig, setBubbleConfig] = useState({
      meColor: "#000000",
      meTextColor: "#ffffff",
      otherColor: "#ffffff",
      otherTextColor: "#000000",
      radius: 16,
      affectCards: false,
  });
  
  // Custom Font State
  const [fontName, setFontName] = useState(() => localStorage.getItem("app_custom_font_name") || "");
  const [fontUrl, setFontUrl] = useState(() => localStorage.getItem("app_custom_font_url") || "");
  const [fontInputUrl, setFontInputUrl] = useState("");
  const [fontStatus, setFontStatus] = useState<"idle" | "loading" | "applied" | "error">("idle");
  const fontFileRef = useRef<HTMLInputElement>(null);

  // Font Size State
  const FONT_SIZE_STEPS = [85, 90, 100, 110, 120, 130] as const;
  const FONT_SIZE_LABELS: Record<number, string> = { 85: "小", 90: "较小", 100: "标准", 110: "较大", 120: "大", 130: "特大" };
  const [fontSizeScale, setFontSizeScale] = useState<number>(() => {
      const saved = localStorage.getItem("app_font_size_scale");
      return saved ? Number(saved) : 100;
  });

  useEffect(() => {
      document.documentElement.style.fontSize = `${fontSizeScale}%`;
      dualSave("app_font_size_scale", String(fontSizeScale));
  }, [fontSizeScale]);
  const wallpaperFileRef = useRef<HTMLInputElement>(null);
  const [wallpaperUrlInput, setWallpaperUrlInput] = useState("");

  const handleWallpaperUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
          const compressed = await compressImageFile(file, { maxWidth: 1080, maxHeight: 1920, quality: 0.65, maxSizeKB: 600 });
          onUpdateWallpaper?.(compressed);
      } catch (err) {
          console.error("Wallpaper compress failed", err);
      }
      e.target.value = "";
  };

  const handleWallpaperUrlApply = () => {
      const url = wallpaperUrlInput.trim();
      if (!url) return;
      onUpdateWallpaper?.(url);
      setWallpaperUrlInput("");
  };

  // --- NovelAI Image Generation ---
  const [naiConfig, setNaiConfig] = useState<NovelAIConfig>(() => loadNovelAIConfig());
  const [naiTestStatus, setNaiTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  const [naiTestResult, setNaiTestResult] = useState<string>('');
  const [naiPreviewImage, setNaiPreviewImage] = useState<string>('');
  const [naiShowKey, setNaiShowKey] = useState(false);

  // --- MiniMax TTS ---
  const [mmConfig, setMmConfig] = useState<MiniMaxTTSConfig>(() => loadMiniMaxConfig());
  const [mmTestStatus, setMmTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  const [mmTestResult, setMmTestResult] = useState('');
  const [mmTestAudio, setMmTestAudio] = useState<string | null>(null);
  const [mmShowKey, setMmShowKey] = useState(false);
  const [mmAdvancedOpen, setMmAdvancedOpen] = useState(false);

  // --- MiniMax TTS Presets ---
  const [mmPresets, setMmPresets] = useState<MiniMaxTTSPreset[]>(() => {
    return safeJsonParse(localStorage.getItem('minimax_tts_presets'), []);
  });
  const [mmPresetsHydrated, setMmPresetsHydrated] = useState(false);
  const [mmEditingPresetId, setMmEditingPresetId] = useState<string | null>(null);
  const [mmPresetDraft, setMmPresetDraft] = useState<Partial<MiniMaxTTSPreset>>({});
  const [mmPresetsOpen, setMmPresetsOpen] = useState(false);

  // Hydrate MiniMax presets from Dexie
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const dexiePresets = await dualLoad<MiniMaxTTSPreset[]>('minimax_tts_presets', []);
        if (cancelled) return;
        setMmPresets(current => {
          if (dexiePresets.length > current.length) return dexiePresets;
          if (dexiePresets.length > 0 && dexiePresets.length === current.length) {
            const dIds = new Set(dexiePresets.map(p => p.id));
            const cIds = new Set(current.map(p => p.id));
            const hasNewIds = [...dIds].some(id => !cIds.has(id));
            if (hasNewIds) return dexiePresets;
          }
          return current;
        });
      } catch (e) {
        console.warn('[SettingsApp] Dexie hydration for minimax_tts_presets failed:', e);
      } finally {
        if (!cancelled) setMmPresetsHydrated(true);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Persist MiniMax presets
  useEffect(() => {
    if (!mmPresetsHydrated) return;
    dualSave('minimax_tts_presets', mmPresets);
  }, [mmPresets, mmPresetsHydrated]);

  const handleSaveMmConfig = () => {
      saveMiniMaxConfig(mmConfig);
      resetRouteCache(); // re-probe on next TTS call after config change
      setMmTestResult('已保存');
      setTimeout(() => setMmTestResult(''), 2000);
  };

  const handleTestMm = async () => {
      if (!mmConfig.apiKey || !mmConfig.groupId) {
          setMmTestResult('请先填写 API Key 和 Group ID');
          setMmTestStatus('error');
          return;
      }
      setMmTestStatus('testing');
      setMmTestResult('正在测试...');
      setMmTestAudio(null);
      // Save first so test uses latest config
      saveMiniMaxConfig(mmConfig);
      resetRouteCache(); // force re-probe with new config
      const result = await testMiniMaxTTS(mmConfig.defaultVoiceId, mmConfig);
      // Append diagnostic probe logs on failure
      const probeLogs = getLastProbeLogs();
      const diagSuffix = probeLogs.length > 0 ? '\n\n--- 路由探测日志 ---\n' + probeLogs.join('\n') : '';
      setMmTestStatus(result.success ? 'success' : 'error');
      setMmTestResult(result.message + (result.success ? '' : diagSuffix));
      if (result.audioUrl) setMmTestAudio(result.audioUrl);
  };

  // --- NAI Prompt Presets ---
  type NaiPromptPreset = {
    id: string;
    name: string;
    positivePrompt: string;
    negativePrompt: string;
    model?: string;
    resolution?: string;
    sampler?: string;
    steps?: number;
    cfgScale?: number;
    smea?: boolean;
  };
  const [naiPromptPresets, setNaiPromptPresets] = useState<NaiPromptPreset[]>(() => {
    return safeJsonParse(localStorage.getItem('nai_prompt_presets'), []);
  });
  const [naiPresetsHydrated, setNaiPresetsHydrated] = useState(false);
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [presetDraft, setPresetDraft] = useState<Partial<NaiPromptPreset>>({});

  // Hydrate presets from Dexie (authoritative when localStorage quota exceeded)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const dexiePresets = await dualLoad<NaiPromptPreset[]>('nai_prompt_presets', []);
        if (cancelled) return;
        setNaiPromptPresets(current => {
          // Prefer Dexie if it has more presets (localStorage may have been truncated/failed)
          if (dexiePresets.length > current.length) return dexiePresets;
          // Same count but different content — Dexie is more recent
          if (dexiePresets.length > 0 && dexiePresets.length === current.length) {
            const dIds = new Set(dexiePresets.map(p => p.id));
            const cIds = new Set(current.map(p => p.id));
            const hasNewIds = [...dIds].some(id => !cIds.has(id));
            if (hasNewIds) return dexiePresets;
          }
          return current;
        });
      } catch (e) {
        console.warn('[SettingsApp] Dexie hydration for nai_prompt_presets failed:', e);
      } finally {
        if (!cancelled) setNaiPresetsHydrated(true);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Persist presets — only after hydration to avoid overwriting Dexie with stale localStorage
  useEffect(() => {
    if (!naiPresetsHydrated) return;
    dualSave('nai_prompt_presets', naiPromptPresets);
  }, [naiPromptPresets, naiPresetsHydrated]);

  const handleSaveNaiConfig = () => {
    saveNovelAIConfig(naiConfig);
    setNaiTestResult('已保存');
    setTimeout(() => setNaiTestResult(''), 2000);
  };

  const handleTestNai = async () => {
    if (!naiConfig.apiKey) {
      setNaiTestResult('请先填写 API Key');
      setNaiTestStatus('error');
      return;
    }
    setNaiTestStatus('testing');
    setNaiTestResult('正在生成测试图片...');
    setNaiPreviewImage('');
    try {
      const result = await generateImage("1boy, upper body, smile, simple background", undefined, naiConfig);
      if (result.imageUrl) {
        setNaiTestStatus('success');
        setNaiTestResult('测试成功！图片已生成');
        setNaiPreviewImage(result.imageUrl);
      } else {
        setNaiTestStatus('error');
        setNaiTestResult(result.error || '测试失败');
      }
    } catch (err: any) {
      console.error('[NovelAI Test] Uncaught error:', err);
      setNaiTestStatus('error');
      setNaiTestResult(`生图出错: ${err?.message || '未知错误'}`);
    }
  };

  // --- App Icon Customization ---
  const WIDGET_APPS = [
      { key: "camera", label: "相机", icon: <Camera size={18} />, group: "widget" as const },
      { key: "forum", label: "论坛", icon: <Newspaper size={18} />, group: "widget" as const },
      { key: "notes", label: "笔记", icon: <Book size={18} />, group: "widget" as const },
      { key: "settings", label: "设置", icon: <SettingsIcon size={18} />, group: "widget" as const },
  ];
  const DOCK_APPS = [
      { key: "chat", label: "聊天", icon: <MessageCircle size={18} />, group: "dock" as const },
      { key: "sms", label: "短信", icon: <Mail size={18} />, group: "dock" as const },
      { key: "map", label: "地图", icon: <MapPin size={18} />, group: "dock" as const },
      { key: "search", label: "搜索", icon: <Search size={18} />, group: "dock" as const },
  ];
  const [dockIcons, setDockIcons] = useState<Record<string, string>>(() => {
      return safeJsonParse(localStorage.getItem("dock_icons"), {});
  });
  const dockFileRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const handleDockIconUpload = async (key: string, e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
          const compressed = await compressImageFile(file, { maxWidth: 200, maxHeight: 200, quality: 0.7, maxSizeKB: 100 });
          const updated = { ...dockIcons, [key]: compressed };
          setDockIcons(updated);
          dualSave("dock_icons", updated);
      } catch (err) {
          console.error("Icon compress failed", err);
      }
      e.target.value = "";
  };

  const handleDockIconUrlPaste = (key: string) => {
      const url = prompt("请粘贴图标图片链接 (URL)：");
      if (!url || !url.trim()) return;
      const updated = { ...dockIcons, [key]: url.trim() };
      setDockIcons(updated);
      dualSave("dock_icons", updated);
  };

  const handleDockIconReset = (key: string) => {
      const updated = { ...dockIcons };
      delete updated[key];
      setDockIcons(updated);
      dualSave("dock_icons", updated);
  };

  const handleResetDockPosition = () => {
      dualRemove("dock_position");
      alert("Dock 位置已重置，返回主屏即可看到效果");
  };

  // Apply saved font on mount
  useEffect(() => {
      const savedName = localStorage.getItem("app_custom_font_name");
      const savedUrl = localStorage.getItem("app_custom_font_url");
      if (savedName && savedUrl) {
          applyFontFace(savedName, savedUrl, true);
      }
  }, []);

  const applyFontFace = (name: string, url: string, silent = false) => {
      // Remove old style tag if exists
      const oldStyle = document.getElementById("custom-font-style");
      if (oldStyle) oldStyle.remove();

      const style = document.createElement("style");
      style.id = "custom-font-style";
      const isDataUrl = url.startsWith("data:");
      const format = url.includes(".woff2") ? "woff2" : url.includes(".woff") ? "woff" : url.includes(".otf") ? "opentype" : "truetype";
      style.textContent = `
@font-face {
  font-family: '${name}';
  src: url('${url}') format('${isDataUrl ? "truetype" : format}');
  font-display: swap;
}
* {
  font-family: '${name}', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif !important;
}
`;
      document.head.appendChild(style);
      setFontName(name);
      setFontUrl(url);
      dualSave("app_custom_font_name", name);
      dualSave("app_custom_font_url", url);
      setFontStatus("applied");
      if (!silent) {
          setTimeout(() => setFontStatus("idle"), 2000);
      }
  };

  const handleFontFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const validExts = [".ttf", ".otf", ".woff", ".woff2"];
      const ext = "." + file.name.split(".").pop()?.toLowerCase();
      if (!validExts.includes(ext)) {
          alert("请上传 TTF / OTF / WOFF / WOFF2 格式的字体文件");
          return;
      }
      setFontStatus("loading");
      const reader = new FileReader();
      reader.onload = (ev) => {
          const dataUrl = ev.target?.result as string;
          const name = file.name.replace(/\.[^/.]+$/, "").replace(/[^a-zA-Z0-9_\u4e00-\u9fff-]/g, "_");
          applyFontFace(name, dataUrl);
      };
      reader.onerror = () => {
          setFontStatus("error");
          setTimeout(() => setFontStatus("idle"), 2000);
      };
      reader.readAsDataURL(file);
      e.target.value = "";
  };

  const handleFontUrlApply = () => {
      const url = fontInputUrl.trim();
      if (!url) return;
      if (!url.match(/^https?:\/\/.+\.(ttf|otf|woff2?)([\?#].*)?$/i) && !url.match(/^https?:\/\//i)) {
          alert("请输入有效的字体文件链接 (ttf/otf/woff/woff2)");
          return;
      }
      setFontStatus("loading");
      const name = "CustomUrlFont_" + Date.now().toString(36);
      applyFontFace(name, url);
      setFontInputUrl("");
  };

  const handleResetFont = () => {
      const oldStyle = document.getElementById("custom-font-style");
      if (oldStyle) oldStyle.remove();
      setFontName("");
      setFontUrl("");
      dualRemove("app_custom_font_name");
      dualRemove("app_custom_font_url");
      setFontStatus("idle");
  };

  useEffect(() => {
      // customCss already loaded synchronously via useState initializer.
      // Here we only need to match the active theme.
      const saved = localStorage.getItem("app_custom_css");
      if (saved) {
          const match = themes.find(t => t.css === saved);
          if (match) setActiveThemeId(match.id);
          else setActiveThemeId("custom");
      }
  }, []);

  const handleSaveCss = () => {
      dualSave("app_custom_css", customCss);
      onUpdateCustomCss?.(customCss);
      
      // Update current theme if it exists and is not default
      if (activeThemeId && activeThemeId !== "custom" && activeThemeId !== "default") {
          const updatedThemes = themes.map(t => t.id === activeThemeId ? { ...t, css: customCss } : t);
          setThemes(updatedThemes);
          dualSave("chat_themes", updatedThemes);
      }
      
      alert("全局样式已应用并保存");
  };

  const handleSaveAsTheme = () => {
      const name = prompt("请输入新主题名称", "我的自定义主题");
      if (!name) return;
      
      const newTheme: Theme = {
          id: Date.now().toString(),
          name,
          css: customCss
      };
      
      const updatedThemes = [...themes, newTheme];
      setThemes(updatedThemes);
      dualSave("chat_themes", updatedThemes);
      setActiveThemeId(newTheme.id);
      
      dualSave("app_custom_css", customCss);
      onUpdateCustomCss?.(customCss);
  };

  const handleDeleteTheme = () => {
      if (activeThemeId === "default" || activeThemeId === "custom") {
          alert("无法删除默认主题或未保存状态");
          return;
      }
      if (!confirm("确定删除当前主题吗？")) return;
      
      const updatedThemes = themes.filter(t => t.id !== activeThemeId);
      setThemes(updatedThemes);
      dualSave("chat_themes", updatedThemes);
      
      // Revert to default
      setActiveThemeId("default");
      const defaultCss = updatedThemes.find(t => t.id === "default")?.css || "";
      setCustomCss(defaultCss);
      dualSave("app_custom_css", defaultCss);
      onUpdateCustomCss?.(defaultCss);
  };

  const handleSwitchTheme = (e: React.ChangeEvent<HTMLSelectElement>) => {
      const id = e.target.value;
      setActiveThemeId(id);
      const theme = themes.find(t => t.id === id);
      if (theme) {
          setCustomCss(theme.css);
          // Auto apply when switching? Maybe better to let user click apply, 
          // but for themes it's usually instant. Let's auto apply.
          dualSave("app_custom_css", theme.css);
          onUpdateCustomCss?.(theme.css);
      }
  };

  const handleApplyBubbleConfig = () => {
      let newCss = `
/* Generated Bubble Styles */
.chat-bubble-me {
  background-color: ${bubbleConfig.meColor} !important;
  color: ${bubbleConfig.meTextColor} !important;
  border-radius: ${bubbleConfig.radius}px !important;
  border-top-right-radius: 2px !important;
}
.chat-bubble-other {
  background-color: ${bubbleConfig.otherColor} !important;
  color: ${bubbleConfig.otherTextColor} !important;
  border-radius: ${bubbleConfig.radius}px !important;
  border-top-left-radius: 2px !important;
}
`;
      if (bubbleConfig.affectCards) {
          newCss += `
/* Card Styles (synced with bubble) */
.red-packet-bubble-me,
.call-message-bubble-me {
  background-color: ${bubbleConfig.meColor} !important;
  border-radius: ${bubbleConfig.radius}px !important;
  border-top-right-radius: 2px !important;
}
.red-packet-bubble-me .red-packet-text,
.red-packet-bubble-me .red-packet-subtext,
.call-message-bubble-me .call-message-text,
.call-message-bubble-me .call-message-status,
.red-packet-bubble-me .red-packet-icon,
.call-message-bubble-me .call-icon {
  color: ${bubbleConfig.meTextColor} !important;
}
.call-message-bubble-me .call-waveform-bar {
  background-color: ${bubbleConfig.meTextColor} !important;
  opacity: 0.9;
}
.red-packet-bubble-me .red-packet-icon-container,
.call-message-bubble-me .call-icon-container {
  background-color: color-mix(in srgb, ${bubbleConfig.meTextColor} 15%, transparent) !important;
}
.red-packet-bubble-other,
.call-message-bubble-other {
  background-color: ${bubbleConfig.otherColor} !important;
  border-radius: ${bubbleConfig.radius}px !important;
  border-top-left-radius: 2px !important;
  border-color: transparent !important;
}
.red-packet-bubble-other .red-packet-text,
.red-packet-bubble-other .red-packet-subtext,
.call-message-bubble-other .call-message-text,
.call-message-bubble-other .call-message-status,
.red-packet-bubble-other .red-packet-icon,
.call-message-bubble-other .call-icon {
  color: ${bubbleConfig.otherTextColor} !important;
}
.call-message-bubble-other .call-waveform-bar {
  background-color: ${bubbleConfig.otherTextColor} !important;
  opacity: 0.9;
}
.red-packet-bubble-other .red-packet-icon-container,
.call-message-bubble-other .call-icon-container {
  background-color: color-mix(in srgb, ${bubbleConfig.otherTextColor} 8%, transparent) !important;
}
`;
      }
      const current = customCss.includes("/* Generated Bubble Styles */") 
          ? customCss.split("/* Generated Bubble Styles */")[0]
          : customCss;
          
      setCustomCss((current + "\n" + newCss).trim());
  };

  // Config State
  const [configs, setConfigs] = useState<AppConfig[]>([]);
  const [activeConfigId, setActiveConfigId] = useState<string | null>(null);
  const [autoFeatureConfigId, setAutoFeatureConfigId] = useState<string | null>(() => {
      try { return localStorage.getItem('auto_feature_config_id'); } catch { return null; }
  });
  const [name, setName] = useState(DEFAULT_CONFIG.name);
  const [baseUrl, setBaseUrl] = useState(DEFAULT_CONFIG.baseUrl);
  const [apiKey, setApiKey] = useState(DEFAULT_CONFIG.apiKey);
  const [model, setModel] = useState(DEFAULT_CONFIG.model);
  const [temperature, setTemperature] = useState(DEFAULT_CONFIG.temperature);
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [isLoadingModels, setIsLoadingModels] = useState(false);

  // Preset State
  const [profiles, setProfiles] = useState<PresetProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [editingPreset, setEditingPreset] = useState<Preset | null>(null); // For the item edit form

  // Load Data
  useEffect(() => {
    // Configs
    const savedConfigs = localStorage.getItem("app_configs");
    const savedActiveId = localStorage.getItem("active_config_id");
    if (savedConfigs) {
      const parsed = safeJsonParse(savedConfigs, [DEFAULT_CONFIG]);
      setConfigs(parsed);
      if (savedActiveId) {
        const active = parsed.find((c: AppConfig) => c.id === savedActiveId);
        if (active) loadConfig(active);
      } else if (parsed.length > 0) {
        loadConfig(parsed[0]);
      }
    } else {
      const initial = [DEFAULT_CONFIG];
      setConfigs(initial);
      loadConfig(initial[0]);
    }

    // Presets Profiles
    const savedProfiles = localStorage.getItem("chat_preset_profiles");
    const savedActiveProfileId = localStorage.getItem("active_preset_profile_id");
    
    if (savedProfiles) {
        const parsed = safeJsonParse(savedProfiles, DEFAULT_PROFILES);
        setProfiles(parsed);
        if (savedActiveProfileId && parsed.find((p: PresetProfile) => p.id === savedActiveProfileId)) {
            setActiveProfileId(savedActiveProfileId);
        } else if (parsed.length > 0) {
            setActiveProfileId(parsed[0].id);
        }
    } else {
        // Migration from old simple preset list to profile system
        const oldPresets = localStorage.getItem("chat_presets");
        let initialProfiles = DEFAULT_PROFILES;
        
        if (oldPresets) {
            try {
                const parsedOld = safeJsonParse(oldPresets, []);
                if (Array.isArray(parsedOld) && parsedOld.length > 0) {
                     initialProfiles = [{
                         id: "migrated_profile",
                         name: "我的预设 (已迁移)",
                         items: parsedOld
                     }];
                }
            } catch (e) {}
        }
        
        setProfiles(initialProfiles);
        setActiveProfileId(initialProfiles[0].id);
        dualSave("chat_preset_profiles", initialProfiles);
        dualSave("active_preset_profile_id", initialProfiles[0].id);
    }
  }, []);

  // --- Config Logic ---
  const loadConfig = (config: AppConfig) => {
    setActiveConfigId(config.id);
    setName(config.name);
    setBaseUrl(config.baseUrl);
    setApiKey(config.apiKey);
    setModel(config.model || "gpt-3.5-turbo");
    setTemperature(config.temperature);
    dualSave("active_config_id", config.id);
  };

  const saveCurrentConfig = () => {
    if (!activeConfigId) return;
    const updatedConfigs = configs.map(c => 
      c.id === activeConfigId 
        ? { ...c, name, baseUrl, apiKey, model, temperature }
        : c
    );
    setConfigs(updatedConfigs);
    dualSave("app_configs", updatedConfigs);
    alert("配置已保存");
  };

  const createNewConfig = () => {
    const newConfig: AppConfig = {
      id: Date.now().toString(),
      name: `配置 ${configs.length + 1}`,
      baseUrl: "https://api.openai.com/v1",
      apiKey: "",
      model: "gpt-3.5-turbo",
      temperature: 0.7,
    };
    const updatedConfigs = [...configs, newConfig];
    setConfigs(updatedConfigs);
    loadConfig(newConfig);
    dualSave("app_configs", updatedConfigs);
  };

  const deleteConfig = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (configs.length <= 1) return;
    const updatedConfigs = configs.filter(c => c.id !== id);
    setConfigs(updatedConfigs);
    dualSave("app_configs", updatedConfigs);
    if (activeConfigId === id) loadConfig(updatedConfigs[0]);
  };

  const fetchModels = async () => {
    if (!baseUrl || !apiKey) {
      alert("请先填写接口地址和 API 密钥");
      return;
    }
    setIsLoadingModels(true);
    
    const nBase = normalizeBaseUrl(baseUrl);
    const endpointsToTry = getModelListUrls(nBase);
    
    let lastError = "";
    
    for (const url of endpointsToTry) {
      try {
        console.log(`[fetchModels] Trying: ${url}`);
        const response = await apiFetch(url, {
          headers: { 'Authorization': `Bearer ${apiKey}` }
        }, 15000);
        
        if (!response.ok) {
          lastError = `${url} -> HTTP ${response.status}`;
          console.warn(`[fetchModels] ${lastError}`);
          continue; // Try next endpoint
        }
        
        const data = await response.json();
        let models: string[] = [];
        if (Array.isArray(data.data)) {
          models = data.data.map((m: any) => m.id).filter(Boolean);
        } else if (Array.isArray(data)) {
          models = data.map((m: any) => m.id || m.name || String(m)).filter(Boolean);
        }
        
        if (models.length > 0) {
          setAvailableModels(models.sort());
          if (!models.includes(model)) setModel(models[0]);
          alert(`成功获取 ${models.length} 个模型 (${url})`);
          setIsLoadingModels(false);
          return; // Success!
        } else {
          lastError = `${url} -> 返回了空的模型列表`;
          console.warn(`[fetchModels] ${lastError}`);
          continue;
        }
      } catch (error: any) {
        lastError = `${url} -> ${error.message || "Unknown error"}`;
        console.warn(`[fetchModels] ${lastError}`);
        continue; // Try next endpoint
      }
    }
    
    // All endpoints failed
    console.error(`[fetchModels] All endpoints failed. Last error: ${lastError}`);
    const mockModels = ["gpt-3.5-turbo", "gpt-4", "gpt-4o", "claude-3-opus", "gemini-pro", "deepseek-chat", "deepseek-reasoner"];
    setAvailableModels(mockModels);
    alert(`模型列表获取失败，已加载模拟列表。\n\n诊断信息:\n已规范化的 Base URL: ${nBase}\n尝试的端点: ${endpointsToTry.join('\n')}\n最后错误: ${lastError}\n\n请检查:\n1. API 地址是否正确\n2. API Key 是否有效\n3. 网是否通畅`);
    setIsLoadingModels(false);
  };

  // --- Preset Profile Logic ---
  const saveProfiles = (newProfiles: PresetProfile[]) => {
      setProfiles(newProfiles);
      dualSave("chat_preset_profiles", newProfiles);
  };
  
  const getActiveProfile = () => profiles.find(p => p.id === activeProfileId) || profiles[0];
  
  const handleCreateProfile = () => {
      const name = prompt("请输入新预设配置名称：", "新配置");
      if (!name) return;
      
      const newProfile: PresetProfile = {
          id: Date.now().toString(),
          name,
          items: []
      };
      
      const updated = [...profiles, newProfile];
      saveProfiles(updated);
      setActiveProfileId(newProfile.id);
      dualSave("active_preset_profile_id", newProfile.id);
  };
  
  const handleDeleteProfile = () => {
      if (profiles.length <= 1) {
          alert("至少保留一个配置");
          return;
      }
      if (!confirm("确定删除当前配置吗？")) return;
      
      const updated = profiles.filter(p => p.id !== activeProfileId);
      saveProfiles(updated);
      setActiveProfileId(updated[0].id);
      dualSave("active_preset_profile_id", updated[0].id);
  };
  
  const handleSwitchProfile = (e: React.ChangeEvent<HTMLSelectElement>) => {
      const id = e.target.value;
      setActiveProfileId(id);
      dualSave("active_preset_profile_id", id);
  };

  // --- Preset Item Logic ---
  const handleTogglePresetItem = (itemId: string, e: React.MouseEvent) => {
      e.stopPropagation();
      const profile = getActiveProfile();
      if (!profile) return;
      
      const newItems = profile.items.map(p => p.id === itemId ? { ...p, enabled: !p.enabled } : p);
      const newProfile = { ...profile, items: newItems };
      
      const newProfiles = profiles.map(p => p.id === profile.id ? newProfile : p);
      saveProfiles(newProfiles);
  };

  const handleDeletePresetItem = (itemId: string, e: React.MouseEvent) => {
      e.stopPropagation();
      const profile = getActiveProfile();
      if (!profile) return;
      if (!confirm("确定删除此条目吗？")) return;
      
      const newItems = profile.items.filter(p => p.id !== itemId);
      const newProfile = { ...profile, items: newItems };
      const newProfiles = profiles.map(p => p.id === profile.id ? newProfile : p);
      saveProfiles(newProfiles);
  };

  const handleCreatePresetItem = () => {
      setEditingPreset({
          id: Date.now().toString(),
          name: "新规则",
          content: "",
          enabled: true
      });
      setView('preset_edit');
  };

  const handleEditPresetItem = (preset: Preset) => {
      setEditingPreset({ ...preset });
      setView('preset_edit');
  };

  const saveEditingPresetItem = () => {
      if (!editingPreset) return;
      const profile = getActiveProfile();
      if (!profile) return;
      
      const exists = profile.items.find(p => p.id === editingPreset.id);
      let newItems;
      if (exists) {
          newItems = profile.items.map(p => p.id === editingPreset.id ? editingPreset : p);
      } else {
          newItems = [...profile.items, editingPreset];
      }
      
      const newProfile = { ...profile, items: newItems };
      const newProfiles = profiles.map(p => p.id === profile.id ? newProfile : p);
      saveProfiles(newProfiles);
      
      setView('presets');
      setEditingPreset(null);
  };

  // --- Import / Export ---
  const exportCurrentProfile = () => {
      const profile = getActiveProfile();
      if (!profile) return;
      const blob = new Blob([JSON.stringify(profile, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${profile.name}_presets.json`;
      document.body.appendChild(a); // Required for iOS Safari
      a.click();
      setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 200);
  };

  const importProfileRef = useRef<HTMLInputElement>(null);
  const importProfile = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
          try {
              const json = JSON.parse(ev.target?.result as string);
              // Validation: check if it looks like a profile (has items array)
              if (json.items && Array.isArray(json.items)) {
                  // It's a profile
                  const newProfile: PresetProfile = {
                      ...json,
                      id: Date.now().toString(), // Generate new ID to avoid conflict
                      name: json.name + " (导入)"
                  };
                  const updated = [...profiles, newProfile];
                  saveProfiles(updated);
                  setActiveProfileId(newProfile.id);
                  dualSave("active_preset_profile_id", newProfile.id);
                  alert("导入成功");
              } else {
                  alert("格式错误：不是有效的预设文件");
              }
          } catch (err) {
              alert("文件解析失败");
          }
      };
      reader.readAsText(file);
      e.target.value = "";
  };

  // --- Data Logic ---
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  const handleExportData = async () => {
    setIsExporting(true);
    try {
      const result = await performBackupExport();
      if (!result.success) {
        alert("导出失败: " + result.error);
      }
    } catch (e) {
      console.error("[Export] Error:", e);
      alert("导出失败: " + e);
    } finally {
      setIsExporting(false);
    }
  };

  const handleImportData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const inputEl = e.target; // Capture for reset

    const reader = new FileReader();
    reader.onerror = () => {
        alert("文件读取失败，请重试");
        inputEl.value = "";
    };
    reader.onload = async (event) => {
        try {
            const text = event.target?.result as string;
            if (!text) { alert("文件内容为空"); inputEl.value = ""; return; }

            let json = JSON.parse(text);
            // Support flat-format backups (very old versions without backupData wrapper)
            if (!json.backupData || typeof json.backupData !== 'object') {
                // Check if this IS the backup data itself (flat format: {chat_personas: [...], ...})
                if (json.chat_personas || json.chat_messages || json.chat_sessions) {
                    console.log('[Import] Detected flat-format backup, wrapping into v0 structure');
                    json = { backupData: json, version: 0 };
                } else {
                    alert("格式错误：不是有效的备份文件");
                    inputEl.value = "";
                    return;
                }
            }

            const keyCount = Object.keys(json.backupData).length;
            const hasDexie = !!json.dexieData;
            const versionLabel = json.version >= 2 ? "v2 (含数据库)" : json.version === 0 ? "v0 (超早期)" : "v1 (仅本地存储)";
            // (garbled line removed)

            // Diagnostic: peek into backup structure for user
            const _bd = json.backupData;
            const _dd = json.dexieData;
            const peekPersonas = (() => { try {
                const raw = _dd?.personas || (typeof _bd.chat_personas === 'string' ? JSON.parse(_bd.chat_personas || '[]') : _bd.chat_personas);
                return Array.isArray(raw) ? raw.length : 0;
            } catch { return 0; } })();
            const peekSessions = (() => { try {
                const raw = _dd?.sessions || (typeof _bd.chat_sessions === 'string' ? JSON.parse(_bd.chat_sessions || '[]') : _bd.chat_sessions);
                return Array.isArray(raw) ? raw.length : 0;
            } catch { return 0; } })();
            const peekMessages = (() => { try {
                const raw = _dd?.messages || (typeof _bd.chat_messages === 'string' ? JSON.parse(_bd.chat_messages || 'null') : _bd.chat_messages);
                if (!raw) return '无';
                if (Array.isArray(raw)) return `${raw.length} 条 (旧格式数组)`;
                if (typeof raw === 'object') {
                    const keys = Object.keys(raw);
                    const total = keys.reduce((sum: number, k: string) => sum + (Array.isArray(raw[k]) ? raw[k].length : 0), 0);
                    return `${keys.length} 个会话, ${total} 条`;
                }
                return '未知格式';
            } catch { return '解析失败'; } })();

            const diagLines = [
                `格式: ${versionLabel}`,
                `数据条目: ${keyCount}`,
                hasDexie ? "✓ 包含 IndexedDB 数据库" : "",
                `通讯录: ${peekPersonas} 人`,
                `会话: ${peekSessions} 个${peekSessions === 0 && peekMessages !== '无' ? ' (将自动修复)' : ''}`,
                `聊天记录: ${peekMessages}`,
            ].filter(Boolean).join('\n');

            if (!confirm(`确定恢复备份？\n\n${diagLines}\n\n将覆盖当前所有数据。`)) {
                inputEl.value = "";
                return;
            }

            setIsImporting(true);

            // Track import warnings to surface to the user in the final alert
            const importWarnings: string[] = [];
            let expectedMsgCount = 0; // from backup source, for verification

            // Helper: count total messages in a Record<string, Message[]>
            const countMsgs = (rec: Record<string, any[]> | null | undefined): number => {
                if (!rec || typeof rec !== 'object') return 0;
                return Object.values(rec).reduce((sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0), 0);
            };

            // Helper: write messages with automatic fallback on bulk failure
            const safeWriteMessages = async (msgs: Record<string, any[]>, label: string): Promise<void> => {
                expectedMsgCount = countMsgs(msgs);
                try {
                    await setAllMessages(msgs);
                    // Verify count actually written
                    const actual = await db.messages.count();
                    if (actual === 0 && expectedMsgCount > 0) {
                        console.warn(`[Import ${label}] setAllMessages reported success but count is 0! Trying fallback...`);
                        const written = await setAllMessagesFallback(msgs);
                        console.log(`[Import ${label}] Fallback wrote ${written} messages`);
                        if (written === 0) {
                            importWarnings.push(`聊天记录写入失败 (预期 ${expectedMsgCount} 条，实际 0 条)`);
                        } else if (written < expectedMsgCount) {
                            importWarnings.push(`部分聊天记录写入失败 (预期 ${expectedMsgCount} 条，实际 ${written} 条)`);
                        }
                    }
                } catch (e) {
                    console.error(`[Import ${label}] setAllMessages failed, trying fallback:`, e);
                    // Fallback: write one session at a time (more resilient)
                    const written = await setAllMessagesFallback(msgs);
                    console.log(`[Import ${label}] Fallback wrote ${written}/${expectedMsgCount} messages`);
                    if (written === 0 && expectedMsgCount > 0) {
                        importWarnings.push(`聊天记录写入完全失败 (预期 ${expectedMsgCount} 条)`);
                    } else if (written < expectedMsgCount) {
                        importWarnings.push(`部分聊天记录写入失败 (预期 ${expectedMsgCount} 条，实际 ${written} 条)`);
                    }
                }
            };

            // Diagnostic: log backup structure to help debug import issues
            const bdKeys = Object.keys(json.backupData);
            const hasCriticalKeys = ['chat_personas', 'chat_sessions', 'chat_messages'].filter(k => json.backupData[k] !== undefined);
            console.log(`[Import] Backup version: ${json.version || 'none'}, hasDexie: ${hasDexie}, backupData keys: ${bdKeys.length}, critical keys found: [${hasCriticalKeys.join(', ')}]`);
            if (hasCriticalKeys.length === 0) {
                console.warn('[Import] WARNING: No critical data keys (chat_personas, chat_sessions, chat_messages) found in backup! Available keys:', bdKeys.slice(0, 30));
            }

            // ========== Phase 1: Restore to Dexie IndexedDB (large capacity, reliable) ==========
            let dexieOk = false;
            try {
                await clearDB(); // Clear existing Dexie data

                if (hasDexie) {
                    // v2 backup: restore from dedicated dexieData
                    // IMPORTANT: Dexie tables may be empty in the export if the exporting
                    // device had IndexedDB issues (common on iOS). Fall back to backupData.
                    const dd = json.dexieData;
                    const bd = json.backupData;
                    const parseKey2 = (k: string) => {
                        const raw = bd[k];
                        if (raw === undefined || raw === null) return null;
                        if (typeof raw === 'string') return safeJsonParse(raw, null);
                        return raw;
                    };
                    // Helper: restore table from dexieData, fall back to backupData
                    const restoreTable = async (ddKey: string, lsKey: string, setter: (d: any) => Promise<void>) => {
                        const ddVal = dd[ddKey];
                        if (Array.isArray(ddVal) && ddVal.length > 0) { await setter(ddVal); return; }
                        const lsVal = parseKey2(lsKey);
                        if (Array.isArray(lsVal) && lsVal.length > 0) await setter(lsVal);
                    };
                    await restoreTable('personas', 'chat_personas', setAllPersonas);
                    // Sessions: normalize maskId before writing
                    const backupMaskIdV2 = (() => {
                        try {
                            const kv = dd.kvStore?.find((e: any) => e.key === 'currentMaskId');
                            if (kv?.value) return kv.value as string;
                        } catch {}
                        return (parseKey2('chat_current_mask_id') as string) || 'main';
                    })();
                    await restoreTable('sessions', 'chat_sessions', async (data: any[]) => {
                        const normalized = data.map((s: any) => ({ ...s, maskId: s.maskId || backupMaskIdV2 }));
                        const missing = data.filter((s: any) => !s.maskId).length;
                        if (missing > 0) console.warn(`[Import v2] ${missing}/${data.length} sessions had no maskId — assigned "${backupMaskIdV2}"`);
                        await setAllSessions(normalized);
                    });
                    // Messages: Record<string, Message[]> — handle flat-array edge case too
                    const normalizeMessages = (raw: any): Record<string, any[]> | null => {
                        if (!raw) return null;
                        if (Array.isArray(raw)) {
                            console.log(`[Import] Messages is flat array (${raw.length} items), grouping...`);
                            const grouped: Record<string, any[]> = {};
                            for (const msg of raw) {
                                const k = msg.sessionKey || msg.sessionId || msg.personaId || 'unknown';
                                if (!grouped[k]) grouped[k] = [];
                                grouped[k].push(msg);
                            }
                            return Object.keys(grouped).length > 0 ? grouped : null;
                        }
                        if (typeof raw === 'object' && Object.keys(raw).length > 0) return raw;
                        return null;
                    };
                    const ddMsgs = normalizeMessages(dd.messages);
                    if (ddMsgs) {
                        await safeWriteMessages(ddMsgs, 'v2-dexie');
                    } else {
                        const lsMsgs = normalizeMessages(parseKey2('chat_messages'));
                        if (lsMsgs) await safeWriteMessages(lsMsgs, 'v2-ls');
                    }
                    // Moments: Record<string, Moment[]> in localStorage, flat Moment[] in Dexie
                    if (dd.moments?.length) {
                        await setAllMoments(dd.moments);
                    } else {
                        const lsMom = parseKey2('chat_moments_v2');
                        if (lsMom) {
                            if (Array.isArray(lsMom) && lsMom.length > 0) {
                                await setAllMoments(lsMom);
                            } else if (typeof lsMom === 'object' && Object.keys(lsMom).length > 0) {
                                // Record format — flatten and also save to KV for dualLoad
                                const flat: any[] = [];
                                for (const [maskId, arr] of Object.entries(lsMom)) {
                                    if (Array.isArray(arr)) for (const m of arr) flat.push({ ...m, _maskId: maskId });
                                }
                                if (flat.length > 0) await setAllMoments(flat);
                                await kvSet('momentsV2', lsMom); // Must match dbKey in KEY_MAP
                            }
                        }
                    }
                    await restoreTable('stickers', 'chat_stickers', setAllStickers);
                    await restoreTable('userMasks', 'chat_user_masks', setAllUserMasks);
                    await restoreTable('worldBookEntries', 'chat_worldbook_entries', setAllWorldBookEntries);
                    await restoreTable('worldBookCategories', 'chat_worldbook_categories', setAllWorldBookCategories);
                    await restoreTable('walletTransactions', 'chat_wallet_transactions', setAllWalletTransactions);
                    await restoreTable('friendRequests', 'chat_friend_requests', setAllFriendRequests);
                    if (dd.offlineSessions?.length)      await db.transaction('rw', db.offlineSessions, () => db.offlineSessions.bulkPut(dd.offlineSessions));
                    if (dd.callSessions?.length)         await db.transaction('rw', db.callSessions, () => db.callSessions.bulkPut(dd.callSessions));
                    if (dd.kvStore?.length) {
                        await db.transaction('rw', db.kvStore, async () => {
                            for (const entry of dd.kvStore) {
                                await db.kvStore.put(entry);
                            }
                        });
                    }
                    // Backfill KV entries from backupData not already in kvStore
                    // Comprehensive list — covers ALL KV-backed state
                    const kvFills: [string, string][] = [
                        ['chat_mask_contacts', 'chat_mask_contacts'],
                        ['chat_forum_posts', 'chat_forum_posts'],
                        ['chat_moments_v2', 'momentsV2'],
                        ['chat_moments_covers_v2', 'momentCovers'],
                        ['chat_selected_persona_id', 'selectedPersonaId'],
                        ['chat_current_session_id', 'currentSessionId'],
                        ['chat_current_mask_id', 'currentMaskId'],
                        ['chat_active_chats', 'activeChats'],
                        ['chat_unread_counts', 'unreadCounts'],
                        ['chat_contexts', 'chatContexts'],
                        ['chat_backgrounds', 'chatBackgrounds'],
                        ['chat_favorited_messages', 'favoritedMessages'],
                        ['chat_auto_message_settings', 'autoMessageSettings'],
                        ['chat_auto_moments_settings', 'autoMomentsSettings'],
                        ['chat_auto_summary_settings', 'autoSummarySettings'],
                        ['chat_summary_status', 'summaryStatus'],
                        ['chat_remarks', 'remarks'],
                        ['chat_wallet_balances', 'walletBalances'],
                        ['chat_schedules', 'schedules'],
                        ['chat_is_app_locked', 'isAppLocked'],
                        ['chat_lock_password', 'lockPassword'],
                        ['chat_last_viewed_moments_time', 'lastViewedMomentsTime'],
                        ['chat_last_moment_time', 'lastMomentTime'],
                        ['chat_mind_reader_cache', 'mindReaderCache'],
                        ['chat_mind_read_history', 'mindReadHistory'],
                        ['chat_last_user_message_time', 'lastUserMessageTime'],
                        ['chat_offline_sessions', 'offlineSessions'],
                        ['chat_suspended_offline_session', 'suspendedOfflineSession'],
                        ['chat_call_sessions', 'callSessions'],
                        ['chat_anon_qa_settings', 'anonQASettings'],
                        ['chat_anon_qa', 'chatAnonQA'],
                        ['chat_anon_qa_last_gen', 'chatAnonQALastGen'],
                        ['chat_auto_offline_settings', 'autoOfflineSettings'],
                        ['chat_online_image_gen_settings', 'onlineImageGenSettings'],
                        ['chat_char_moments_visibility', 'charMomentsVisibility'],
                        ['nearby_bound_worldbook_ids', 'nearbyBoundWorldbookIds'],
                        ['forum_bound_worldbook_ids', 'forumBoundWorldbookIds'],
                        ['offline_writing_settings', 'offlineWritingSettings'],
                        ['offline_writing_styles', 'offlineWritingStyles'],
                        ['sms_messages_v2', 'smsMessagesV2'],
                        ['open_sms_target_session', 'openSmsTargetSession'],
                        ['app_configs', 'appConfigs'],
                        ['active_config_id', 'activeConfigId'],
                        ['auto_feature_config_id', 'autoFeatureConfigId'],
                        ['music_chat_messages', 'musicChatMessages'],
                        ['app_custom_css', 'appCustomCss'],
                        // --- Entries synced from KEY_MAP (previously missing) ---
                        ['heroBg', 'heroBg'],
                        ['saved_summary_prompt', 'savedSummaryPrompt'],
                        ['offline_mode_theme', 'offlineModeTheme'],
                        ['bg_sim_last_run', 'bgSimLastRun'],
                        ['app_fullscreen', 'appFullscreen'],
                        ['app_wallpaper', 'appWallpaper'],
                        ['app_custom_font_name', 'appCustomFontName'],
                        ['app_custom_font_url', 'appCustomFontUrl'],
                        ['dock_position', 'dockPosition'],
                        ['chat_widget_config', 'chatWidgetConfig'],
                        ['nai_prompt_presets', 'naiPromptPresets'],
                        ['chat_inline_cards_enabled', 'inlineCardsEnabled'],
                        ['chat_preset_profiles', 'chatPresetProfiles'],
                        ['active_preset_profile_id', 'activePresetProfileId'],
                        ['dock_icons', 'dockIcons'],
                        ['chat_themes', 'chatThemes'],
                        ['app_font_size_scale', 'appFontSizeScale'],
                        // --- Service config & feature flags ---
                        ['novelai_config', 'novelaiConfig'],
                        ['feature_tavern_import_unlocked', 'featureTavernImportUnlocked'],
                        ['minimax_tts_presets', 'minimaxTtsPresets'],
                        ['minimax_tts_config', 'minimaxTtsConfig'],
                        ['chat_diary_entries', 'chat_diary_entries'],
                        ['chat_last_diary_date', 'chat_last_diary_date'],
                        ['app_ringtone_settings', 'app_ringtone_settings'],
                        ['system_notifications_enabled', 'system_notifications_enabled'],
                        ['chat_in_chat_sound_enabled', 'chat_in_chat_sound_enabled'],
                        ['chat_snoop_enabled', 'snoopEnabled'],
                        ['chat_snoop_memories', 'snoopMemories'],
                    ];
                    for (const [lsKey, dbKey] of kvFills) {
                        const existing = await db.kvStore.get(dbKey);
                        if (!existing) {
                            const val = parseKey2(lsKey) ?? bd[lsKey];
                            if (val !== undefined && val !== null) await kvSet(dbKey, val);
                        }
                    }
                    // ---- Orphan reconciliation (v2): same logic for v2 backups that may lack sessions ----
                    try {
                        const allDbSessions = await db.sessions.toArray();
                        const allDbMessages = await db.messages.toArray();
                        const allDbPersonas = await db.personas.toArray();
                        const sessionIdSet = new Set(allDbSessions.map(s => s.id));
                        const personaByIdV2 = new Map(allDbPersonas.map(p => [p.id, p]));
                        // Collect unique sessionKeys from messages
                        const msgSessionKeys = new Set(allDbMessages.map((m: any) => m.sessionKey).filter(Boolean));
                        const orphanKeysV2 = [...msgSessionKeys].filter(k => !sessionIdSet.has(k));

                        if (orphanKeysV2.length > 0) {
                            console.log(`[Import v2] Found ${orphanKeysV2.length} orphan message sessionKeys without sessions:`, orphanKeysV2);
                            const newSessionsV2: any[] = [];
                            const acPatch: Record<string, string[]> = {};

                            for (const key of orphanKeysV2) {
                                let maskId = 'main';
                                let personaId = key;
                                const uIdx = key.indexOf('_');
                                if (uIdx > 0) {
                                    maskId = key.substring(0, uIdx);
                                    personaId = key.substring(uIdx + 1);
                                }
                                const matched = personaByIdV2.get(personaId) || personaByIdV2.get(key);
                                if (matched) personaId = matched.id;

                                const keyMsgs = allDbMessages.filter((m: any) => m.sessionKey === key);
                                const firstId = keyMsgs[0]?.id || '';
                                const createdTs = parseInt(firstId.substring(0, 13)) || Date.now();

                                newSessionsV2.push({
                                    id: key,
                                    personaId,
                                    maskId,
                                    relationship: '朋友',
                                    backstory: '',
                                    createdAt: createdTs,
                                    updatedAt: Date.now(),
                                });
                                if (!acPatch[maskId]) acPatch[maskId] = [];
                                if (!acPatch[maskId].includes(personaId)) acPatch[maskId].push(personaId);
                            }

                            if (newSessionsV2.length > 0) {
                                await db.transaction('rw', db.sessions, async () => {
                                    for (const s of newSessionsV2) await db.sessions.put(s);
                                });
                                console.log(`[Import v2] Auto-generated ${newSessionsV2.length} sessions for orphan messages`);

                                const existACv2: Record<string, string[]> = (await kvGet('activeChats', {})) || {};
                                for (const [mId, pIds] of Object.entries(acPatch)) {
                                    if (!existACv2[mId]) existACv2[mId] = [];
                                    for (const pId of pIds) {
                                        if (!existACv2[mId].includes(pId)) existACv2[mId].push(pId);
                                    }
                                }
                                await kvSet('activeChats', existACv2);
                                console.log('[Import v2] Patched activeChats:', existACv2);
                            }
                        }
                    } catch (orphanErrV2) {
                        console.warn('[Import v2] Orphan reconciliation error (non-fatal):', orphanErrV2);
                    }

                    // Verify critical data in Dexie (v2 path)
                    try {
                        const pCount = await db.personas.count();
                        const sCount = await db.sessions.count();
                        const mCount = await db.messages.count();
                        const kvCount = await db.kvStore.count();
                        console.log(`[Import v2] Dexie verification: ${pCount} personas, ${sCount} sessions, ${mCount} messages, ${kvCount} kv entries`);
                        if (pCount === 0 && sCount === 0 && mCount === 0 && kvCount === 0) {
                            console.error('[Import v2] WARNING: Dexie appears completely empty after restore!');
                            importWarnings.push('数据库恢复后为空，可能所有数据写入均失败');
                        }
                        if (expectedMsgCount > 0 && mCount === 0) {
                            importWarnings.push(`聊天记录丢失：备份含 ${expectedMsgCount} 条消息，但数据库为 0 条`);
                        }
                    } catch (verifyErr) {
                        console.warn('[Import v2] Dexie verification failed:', verifyErr);
                    }
                    dexieOk = true;
                } else {
                    // v1 backup: parse from backupData (localStorage format) into Dexie tables
                    const bd = json.backupData;
                    const parseKey = (k: string) => {
                        const raw = bd[k];
                        if (raw === undefined || raw === null) return null;
                        if (typeof raw === 'string') return safeJsonParse(raw, null);
                        return raw; // Already parsed object
                    };

                    const personas = parseKey('chat_personas');
                    if (Array.isArray(personas) && personas.length > 0) {
                        await setAllPersonas(personas);
                        console.log(`[Import v1] Wrote ${personas.length} personas to Dexie`);
                    } else {
                        console.warn(`[Import v1] No personas found in backup (raw type: ${typeof bd['chat_personas']}, parsed type: ${typeof personas})`);
                    }

                    const sessions = parseKey('chat_sessions');
                    if (Array.isArray(sessions) && sessions.length > 0) {
                        // Determine the maskId to use for sessions missing maskId
                        const backupMaskId = (parseKey('chat_current_mask_id') as string) || 'main';
                        // Normalize: ensure every session has a maskId (old backups may not have it)
                        const normalizedSessions = sessions.map((s: any) => ({
                            ...s,
                            maskId: s.maskId || backupMaskId,
                        }));
                        const missingCount = sessions.filter((s: any) => !s.maskId).length;
                        if (missingCount > 0) {
                            console.warn(`[Import v1] ${missingCount}/${sessions.length} sessions had no maskId — assigned "${backupMaskId}"`);
                        }
                        await setAllSessions(normalizedSessions);
                        console.log(`[Import v1] Wrote ${normalizedSessions.length} sessions to Dexie (maskIds: ${[...new Set(normalizedSessions.map((s: any) => s.maskId))].join(', ')})`);
                    } else {
                        console.warn(`[Import v1] No sessions found in backup`);
                    }

                    let messages = parseKey('chat_messages');
                    if (Array.isArray(messages)) {
                        // Very old format: flat array of messages instead of Record<sessionKey, Message[]>
                        // Try to group by any session-like field, otherwise use a default key
                        console.log(`[Import v1] chat_messages is a flat array (${messages.length} items), attempting to group...`);
                        const grouped: Record<string, any[]> = {};
                        for (const msg of messages) {
                            const key = msg.sessionKey || msg.sessionId || msg.personaId || 'unknown';
                            if (!grouped[key]) grouped[key] = [];
                            grouped[key].push(msg);
                        }
                        messages = grouped;
                        console.log(`[Import v1] Grouped flat messages into ${Object.keys(grouped).length} sessions`);
                    }
                    if (messages && typeof messages === 'object' && Object.keys(messages).length > 0) {
                        await safeWriteMessages(messages, 'v1');
                        console.log(`[Import v1] Wrote ${Object.keys(messages).length} message groups to Dexie`);
                    } else {
                        console.warn(`[Import v1] No messages found in backup (raw type: ${typeof bd['chat_messages']})`);
                    }

                    // Moments: could be flat array OR Record<maskId, Moment[]>
                    const momentsRaw = parseKey('chat_moments_v2');
                    if (Array.isArray(momentsRaw) && momentsRaw.length > 0) {
                        await setAllMoments(momentsRaw);
                    } else if (momentsRaw && typeof momentsRaw === 'object' && Object.keys(momentsRaw).length > 0) {
                        // Record format — flatten for Dexie table and also save to KV
                        const flat: any[] = [];
                        for (const [maskId, arr] of Object.entries(momentsRaw)) {
                            if (Array.isArray(arr)) for (const m of arr) flat.push({ ...m, _maskId: maskId });
                        }
                        if (flat.length > 0) await setAllMoments(flat);
                        await kvSet('momentsV2', momentsRaw); // KV stores the original Record format
                    }

                    const stickers = parseKey('chat_stickers');
                    if (Array.isArray(stickers) && stickers.length > 0) await setAllStickers(stickers);

                    const masks = parseKey('chat_user_masks');
                    if (Array.isArray(masks) && masks.length > 0) await setAllUserMasks(masks);

                    const wbEntries = parseKey('chat_worldbook_entries');
                    if (Array.isArray(wbEntries) && wbEntries.length > 0) await setAllWorldBookEntries(wbEntries);

                    const wbCats = parseKey('chat_worldbook_categories');
                    if (Array.isArray(wbCats) && wbCats.length > 0) await setAllWorldBookCategories(wbCats);

                    const txns = parseKey('chat_wallet_transactions');
                    if (Array.isArray(txns) && txns.length > 0) await setAllWalletTransactions(txns);

                    const friendReqs = parseKey('chat_friend_requests');
                    if (Array.isArray(friendReqs) && friendReqs.length > 0) await setAllFriendRequests(friendReqs);

                    // KV entries from backupData
                    // Comprehensive list — covers ALL KV-backed state (must match KEY_MAP dbKeys)
                    const kvMappings: [string, string][] = [
                        ['chat_mask_contacts', 'chat_mask_contacts'],
                        ['chat_forum_posts', 'chat_forum_posts'],
                        ['chat_selected_persona_id', 'selectedPersonaId'],
                        ['chat_current_session_id', 'currentSessionId'],
                        ['chat_current_mask_id', 'currentMaskId'],
                        ['chat_is_app_locked', 'isAppLocked'],
                        ['chat_lock_password', 'lockPassword'],
                        ['chat_last_viewed_moments_time', 'lastViewedMomentsTime'],
                        ['chat_last_moment_time', 'lastMomentTime'],
                        ['chat_mind_reader_cache', 'mindReaderCache'],
                        ['chat_mind_read_history', 'mindReadHistory'],
                        ['chat_remarks', 'remarks'],
                        ['chat_moments_covers_v2', 'momentCovers'],
                        ['chat_active_chats', 'activeChats'],
                        ['chat_unread_counts', 'unreadCounts'],
                        ['chat_wallet_balances', 'walletBalances'],
                        ['chat_favorited_messages', 'favoritedMessages'],
                        ['chat_auto_message_settings', 'autoMessageSettings'],
                        ['chat_auto_moments_settings', 'autoMomentsSettings'],
                        ['chat_auto_summary_settings', 'autoSummarySettings'],
                        ['chat_summary_status', 'summaryStatus'],
                        ['chat_contexts', 'chatContexts'],
                        ['chat_backgrounds', 'chatBackgrounds'],
                        ['chat_last_user_message_time', 'lastUserMessageTime'],
                        ['chat_offline_sessions', 'offlineSessions'],
                        ['chat_suspended_offline_session', 'suspendedOfflineSession'],
                        ['chat_schedules', 'schedules'],
                        ['chat_call_sessions', 'callSessions'],
                        ['chat_anon_qa_settings', 'anonQASettings'],
                        ['chat_anon_qa', 'chatAnonQA'],
                        ['chat_anon_qa_last_gen', 'chatAnonQALastGen'],
                        ['chat_auto_offline_settings', 'autoOfflineSettings'],
                        ['chat_online_image_gen_settings', 'onlineImageGenSettings'],
                        ['chat_char_moments_visibility', 'charMomentsVisibility'],
                        ['nearby_bound_worldbook_ids', 'nearbyBoundWorldbookIds'],
                        ['forum_bound_worldbook_ids', 'forumBoundWorldbookIds'],
                        ['offline_writing_settings', 'offlineWritingSettings'],
                        ['offline_writing_styles', 'offlineWritingStyles'],
                        ['sms_messages_v2', 'smsMessagesV2'],
                        ['open_sms_target_session', 'openSmsTargetSession'],
                        ['music_chat_messages', 'musicChatMessages'],
                        ['app_custom_css', 'appCustomCss'],
                        ['app_configs', 'appConfigs'],
                        ['active_config_id', 'activeConfigId'],
                        ['auto_feature_config_id', 'autoFeatureConfigId'],
                        // --- Entries synced from KEY_MAP (previously missing) ---
                        ['heroBg', 'heroBg'],
                        ['saved_summary_prompt', 'savedSummaryPrompt'],
                        ['offline_mode_theme', 'offlineModeTheme'],
                        ['bg_sim_last_run', 'bgSimLastRun'],
                        ['app_fullscreen', 'appFullscreen'],
                        ['app_wallpaper', 'appWallpaper'],
                        ['app_custom_font_name', 'appCustomFontName'],
                        ['app_custom_font_url', 'appCustomFontUrl'],
                        ['dock_position', 'dockPosition'],
                        ['chat_widget_config', 'chatWidgetConfig'],
                        ['nai_prompt_presets', 'naiPromptPresets'],
                        ['chat_inline_cards_enabled', 'inlineCardsEnabled'],
                        ['chat_preset_profiles', 'chatPresetProfiles'],
                        ['active_preset_profile_id', 'activePresetProfileId'],
                        ['dock_icons', 'dockIcons'],
                        ['chat_themes', 'chatThemes'],
                        ['app_font_size_scale', 'appFontSizeScale'],
                        // --- Service config & feature flags ---
                        ['novelai_config', 'novelaiConfig'],
                        ['feature_tavern_import_unlocked', 'featureTavernImportUnlocked'],
                        ['minimax_tts_presets', 'minimaxTtsPresets'],
                        ['minimax_tts_config', 'minimaxTtsConfig'],
                        ['chat_diary_entries', 'chat_diary_entries'],
                        ['chat_last_diary_date', 'chat_last_diary_date'],
                        ['app_ringtone_settings', 'app_ringtone_settings'],
                        ['system_notifications_enabled', 'system_notifications_enabled'],
                        ['chat_in_chat_sound_enabled', 'chat_in_chat_sound_enabled'],
                        ['chat_snoop_enabled', 'snoopEnabled'],
                        ['chat_snoop_memories', 'snoopMemories'],
                    ];
                    for (const [lsKey, dbKey] of kvMappings) {
                        const val = parseKey(lsKey) ?? bd[lsKey];
                        if (val !== undefined && val !== null) {
                            await kvSet(dbKey, val);
                        }
                    }
                    // ---- Orphan reconciliation: auto-generate sessions & activeChats for old backups ----
                    // Old backups may have messages keyed by `${maskId}_${personaId}` or just `personaId`
                    // but no `chat_sessions` or `chat_active_chats`. Without these, the chat list is empty.
                    try {
                        const importedSessions = (Array.isArray(sessions) ? sessions : []) as any[];
                        const importedMessages = (messages && typeof messages === 'object' && !Array.isArray(messages)) ? messages as Record<string, any[]> : {};
                        const importedPersonas = (Array.isArray(personas) ? personas : []) as any[];
                        const sessionIds = new Set(importedSessions.map((s: any) => s.id));
                        const personaById = new Map(importedPersonas.map((p: any) => [p.id, p]));
                        const orphanKeys = Object.keys(importedMessages).filter(k => !sessionIds.has(k));

                        if (orphanKeys.length > 0) {
                            console.log(`[Import v1] Found ${orphanKeys.length} orphan message keys without sessions:`, orphanKeys);
                            const newSessions: any[] = [];
                            const activeChatsPatched: Record<string, string[]> = {};

                            for (const key of orphanKeys) {
                                const msgs = importedMessages[key];
                                if (!Array.isArray(msgs) || msgs.length === 0) continue;

                                // Try to parse the key: could be `maskId_personaId` or just `personaId`
                                let maskId = 'main';
                                let personaId = key;
                                const underscoreIdx = key.indexOf('_');
                                if (underscoreIdx > 0) {
                                    maskId = key.substring(0, underscoreIdx);
                                    personaId = key.substring(underscoreIdx + 1);
                                }

                                // Verify persona exists (try both parsed personaId and full key as personaId)
                                const matchedPersona = personaById.get(personaId) || personaById.get(key);
                                if (matchedPersona) {
                                    personaId = matchedPersona.id;
                                }

                                // Extract timestamp from earliest message for createdAt
                                const firstMsgId = msgs[0]?.id || '';
                                const createdTs = parseInt(firstMsgId.substring(0, 13)) || Date.now();

                                newSessions.push({
                                    id: key, // Keep original key so messages match
                                    personaId,
                                    maskId,
                                    relationship: '朋友',
                                    backstory: '',
                                    createdAt: createdTs,
                                    updatedAt: Date.now(),
                                });

                                // Build activeChats entry
                                if (!activeChatsPatched[maskId]) activeChatsPatched[maskId] = [];
                                if (!activeChatsPatched[maskId].includes(personaId)) {
                                    activeChatsPatched[maskId].push(personaId);
                                }
                            }

                            if (newSessions.length > 0) {
                                // Append to existing sessions in Dexie
                                await db.transaction('rw', db.sessions, async () => {
                                    for (const s of newSessions) {
                                        await db.sessions.put(s);
                                    }
                                });
                                console.log(`[Import v1] Auto-generated ${newSessions.length} sessions for orphan messages`);

                                // Merge with existing activeChats
                                const existingAC = parseKey('chat_active_chats') || {};
                                for (const [mId, pIds] of Object.entries(activeChatsPatched)) {
                                    if (!existingAC[mId]) existingAC[mId] = [];
                                    for (const pId of pIds) {
                                        if (!existingAC[mId].includes(pId)) existingAC[mId].push(pId);
                                    }
                                }
                                await kvSet('activeChats', existingAC);
                                console.log('[Import v1] Patched activeChats:', existingAC);
                            }
                        }
                    } catch (orphanErr) {
                        console.warn('[Import v1] Orphan reconciliation error (non-fatal):', orphanErr);
                    }

                    // Verify critical data was actually written to Dexie
                    try {
                        const pCount = await db.personas.count();
                        const sCount = await db.sessions.count();
                        const mCount = await db.messages.count();
                        const kvCount = await db.kvStore.count();
                        console.log(`[Import v1] Dexie verification: ${pCount} personas, ${sCount} sessions, ${mCount} messages, ${kvCount} kv entries`);
                        if (pCount === 0 && sCount === 0 && mCount === 0 && kvCount === 0) {
                            console.warn('[Import v1] WARNING: Dexie appears empty after write — localStorage will be the only data source');
                            importWarnings.push('数据库恢复后为空，数据仅存于浏览器本地存储');
                        }
                        if (expectedMsgCount > 0 && mCount === 0) {
                            importWarnings.push(`聊天记录丢失：备份含 ${expectedMsgCount} 条消息，但数据库为 0 条`);
                        }
                    } catch (verifyErr) {
                        console.warn('[Import v1] Dexie verification failed:', verifyErr);
                    }
                    dexieOk = true;
                }
            } catch (e) {
                console.error("[Import] Dexie restore error:", e);
            }

            // ========== Phase 1.5: Ensure activeChats covers all sessions ==========
            // Old backups might have sessions but no `chat_active_chats`, causing empty chat lists.
            if (dexieOk) {
                try {
                    const allSess = await db.sessions.toArray();
                    if (allSess.length > 0) {
                        const currentAC: Record<string, string[]> = (await kvGet('activeChats', {})) || {};
                        let patched = false;
                        for (const s of allSess) {
                            const mId = s.maskId || 'main';
                            const pId = s.personaId;
                            if (!pId) continue;
                            if (!currentAC[mId]) currentAC[mId] = [];
                            if (!currentAC[mId].includes(pId)) {
                                currentAC[mId].push(pId);
                                patched = true;
                            }
                        }
                        if (patched) {
                            await kvSet('activeChats', currentAC);
                            console.log('[Import] Backfilled activeChats from sessions:', currentAC);
                        }
                    }
                } catch (acErr) {
                    console.warn('[Import] activeChats backfill error (non-fatal):', acErr);
                }
            }

            // ========== Phase 2: Restore to localStorage (best-effort, quota-limited) ==========
            // Clear first to maximize available quota
            const keysToPreserve = ['app_data_version'];
            const preserved: Record<string, string | null> = {};
            keysToPreserve.forEach(k => { preserved[k] = localStorage.getItem(k); });
            localStorage.clear();
            keysToPreserve.forEach(k => { if (preserved[k]) localStorage.setItem(k, preserved[k]!); });

            // CRITICAL: Set migration flag IMMEDIATELY after clear, BEFORE writing big items.
            // If this flag is missing after reload, dbMigration.ts will re-run and may
            // overwrite Dexie KV entries with stale/missing localStorage values.
            try { localStorage.setItem('dexie_migration_v1_done', 'true'); } catch {}
            if (dexieOk) {
                try { localStorage.setItem('_dexie_hydration_needed', 'true'); } catch {}
            }

            // Sort keys by size (smallest first) so essential settings get in before quota fills up
            const entries = Object.entries(json.backupData)
                .map(([k, v]) => {
                    const serialized = typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v);
                    return { key: k, value: serialized, size: serialized.length };
                })
                .sort((a, b) => a.size - b.size);

            // Write ALL keys to localStorage (best-effort, quota-limited).
            // Previously we skipped DEXIE_TABLE_KEYS when Dexie succeeded, but this caused
            // data loss when Dexie reads failed on reload (e.g., iOS clearing IndexedDB).
            // Now we always TRY to write everything — quota errors are handled gracefully.
            let lsSuccess = 0, lsFail = 0, lsSkippedDexie = 0;
            const failedKeys: string[] = [];
            for (const { key, value } of entries) {
                try {
                    localStorage.setItem(key, value);
                    lsSuccess++;
                } catch {
                    lsFail++;
                    if (dexieOk && DEXIE_TABLE_KEYS.has(key)) {
                        lsSkippedDexie++;
                        console.log(`[Import] localStorage quota exceeded for "${key}" (${(value.length / 1024).toFixed(1)}KB) — data safe in Dexie`);
                    }
                    failedKeys.push(`${key} (${(value.length / 1024).toFixed(1)}KB)`);
                }
            }

            if (failedKeys.length > 0) {
                console.warn('[Import] localStorage quota exceeded — skipped keys:', failedKeys);
            }

            // ========== Phase 3: Final message and reload ==========
            // Re-ensure critical flags survive (they were set before Phase 2 writes,
            // but re-set in case a quota error somehow cleared them)
            try { localStorage.setItem('dexie_migration_v1_done', 'true'); } catch {}
            if (dexieOk) {
                try { localStorage.setItem('_dexie_hydration_needed', 'true'); } catch {}
            }

            // ========== Phase 3.5: Final Dexie counts for user-facing alert ==========
            let finalPCount = 0, finalSCount = 0, finalMCount = 0;
            if (dexieOk) {
                // Dexie has ALL data — localStorage failures don't matter at all.
                // Don't alarm the user with quota warnings — Dexie is the authoritative source.
                if (lsFail > 0) {
                    console.log(`[Import] ${lsFail} localStorage items skipped (quota ~5MB), all data safe in IndexedDB`);
                }
                // Final diagnostic: log session maskIds to help debug chat list issues
                try {
                    const finalSess = await db.sessions.toArray();
                    finalSCount = finalSess.length;
                    finalPCount = await db.personas.count();
                    finalMCount = await db.messages.count();
                    const uniqueMasks = [...new Set(finalSess.map(s => s.maskId))];
                    const savedMaskId = await kvGet('currentMaskId', null);
                    const acData = await kvGet('activeChats', null);
                    console.log(`[Import] Final state: ${finalSess.length} sessions, maskIds: [${uniqueMasks.join(', ')}], currentMaskId: "${savedMaskId}", activeChats:`, acData);
                } catch {}

                const warningBlock = importWarnings.length > 0
                    ? `\n\n⚠️ 警告:\n${importWarnings.map(w => `• ${w}`).join('\n')}`
                    : '';
                alert(`导入完成！\n\n通讯录: ${finalPCount} 人\n会话: ${finalSCount} 个\n聊天记录: ${finalMCount} 条${warningBlock}`);
            } else if (lsFail > 0) {
                // Dexie failed AND localStorage has quota issues — this is a real problem
                const preview = failedKeys.slice(0, 5).join('\n  ');
                alert(`导入部分完成：\n✓ ${lsSuccess} 条写入成功\n✗ ${lsFail} 条因浏览器存储空间不足失败\n\n失败的 key:\n  ${preview}${failedKeys.length > 5 ? '\n  ...' : ''}`);
            } else {
                alert(`导入完成！\n\n✓ 所有数据: ${lsSuccess} 条写入成功`);
            }

            inputEl.value = "";
            window.location.reload();
        } catch (err) {
            console.error("[Import] Parse error:", err);
            alert("导入失败：文件解析出错，请确认是有效的 JSON 备份文件。");
            inputEl.value = "";
            setIsImporting(false);
        }
    };
    reader.readAsText(file);
  };

  // --- Renders ---

  const renderPresetList = () => {
      const activeProfile = getActiveProfile();
      
      return (
      <div className="flex flex-col h-full bg-[#f5f5f5]">
          {/* Header */}
          <div className="h-14 px-4 flex items-center justify-between sticky top-0 z-10 bg-white/70 backdrop-blur-xl" style={{ borderBottom: "1px solid rgba(0,0,0,0.06)" }}>
              <button onClick={() => setView('main')} className="p-2 -ml-2 rounded-full hover:bg-black/5 text-[#1a1a1a] flex items-center gap-1">
                  <ChevronLeft size={24} />
                  <span className="text-[17px]">设置</span>
              </button>
              <span className="text-[18px] text-[#1a1a1a]" style={{ fontWeight: 700 }}>预设管理</span>
              <button onClick={handleCreatePresetItem} className="p-2 -mr-2 text-[#1a1a1a]">
                  <Plus size={24} />
              </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
              
              {/* Profile Selector */}
              <div className="bg-white rounded-xl p-3 flex items-center gap-3" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                  <div className="flex-1">
                      <div className="text-[10px] text-[#999] uppercase tracking-wider mb-1" style={{ fontWeight: 700 }}>当前配置</div>
                      <div className="relative">
                          <select 
                            value={activeProfileId || ""}
                            onChange={handleSwitchProfile}
                            className="w-full text-[15px] font-medium text-gray-900 bg-transparent appearance-none outline-none pr-6"
                          >
                              {profiles.map(p => (
                                  <option key={p.id} value={p.id}>{p.name}</option>
                              ))}
                          </select>
                          <ChevronDown size={14} className="absolute right-0 top-1.5 text-gray-400 pointer-events-none" />
                      </div>
                  </div>
                  <div className="flex items-center border-l border-gray-100 pl-2 gap-1">
                      <button onClick={handleCreateProfile} className="p-2 text-[#1a1a1a] hover:bg-[#f5f5f5] rounded-lg" title="新建配置">
                          <Plus size={18} />
                      </button>
                      <button onClick={handleDeleteProfile} className="p-2 text-[#999] hover:text-red-500 hover:bg-red-50 rounded-lg" title="删除当前配置">
                          <Trash2 size={18} />
                      </button>
                  </div>
              </div>

              {/* Items List */}
              <div className="bg-white rounded-xl overflow-hidden" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                  {(!activeProfile || activeProfile.items.length === 0) ? (
                      <div className="p-8 text-center text-[#999] text-sm">此配置下暂无规则，点击右上角添加</div>
                  ) : (
                      activeProfile.items.map((preset, i) => (
                          <div key={preset.id} className={cn("flex items-center p-4 border-b border-gray-50 last:border-0", !preset.enabled && "opacity-60")}>
                              <div className="flex-1 cursor-pointer" onClick={() => handleEditPresetItem(preset)}>
                                  <div className="text-[#1a1a1a]" style={{ fontWeight: 500 }}>{preset.name}</div>
                                  <div className="text-xs text-[#999] line-clamp-1 mt-0.5">{preset.content}</div>
                              </div>
                              <div className="flex items-center gap-4">
                                  <button 
                                      onClick={(e) => handleTogglePresetItem(preset.id, e)}
                                      className={cn("w-12 h-7 rounded-full transition-colors relative", preset.enabled ? "bg-[#1a1a1a]" : "bg-gray-200")}
                                  >
                                      <div className={cn("absolute top-0.5 w-6 h-6 bg-white rounded-full shadow-sm transition-all", preset.enabled ? "left-[22px]" : "left-0.5")} />
                                  </button>
                                  <button onClick={(e) => handleDeletePresetItem(preset.id, e)} className="text-gray-300 hover:text-red-500">
                                      <Trash2 size={20} />
                                  </button>
                              </div>
                          </div>
                      ))
                  )}
              </div>

              {/* Import/Export */}
              <div className="grid grid-cols-2 gap-3">
                  <button onClick={exportCurrentProfile} className="bg-white p-3 rounded-xl text-[#1a1a1a] text-sm flex items-center justify-center gap-2" style={{ border: "1px solid rgba(0,0,0,0.05)", fontWeight: 500 }}>
                      <Download size={16} /> 导出当前配置
                  </button>
                  <button onClick={() => importProfileRef.current?.click()} className="bg-white p-3 rounded-xl text-[#1a1a1a] text-sm flex items-center justify-center gap-2" style={{ border: "1px solid rgba(0,0,0,0.05)", fontWeight: 500 }}>
                      <Upload size={16} /> 导入配置
                  </button>
                  <input type="file" ref={importProfileRef} className="hidden" accept=".json" onChange={importProfile} />
              </div>
              
              <div className="text-xs text-gray-400 px-2 leading-relaxed">
                  提示：
                  1. 上方“当前配置”即为一个完整的预设包 (Preset Profile)。
                  2. 包含在内的所有“开启”规则都会被合并发送。
                  3. 支持随机宏 &#123;&#123;random:A,B,C&#125;&#125; 和 &lt;think&gt; 自动隐藏。
              </div>
          </div>
      </div>
  )};

  const renderPresetEdit = () => (
      <div className="flex flex-col h-full bg-[#f5f5f5]">
          <div className="h-14 px-4 flex items-center justify-between sticky top-0 z-10 bg-white/70 backdrop-blur-xl" style={{ borderBottom: "1px solid rgba(0,0,0,0.06)" }}>
              <button onClick={() => setView('presets')} className="p-2 -ml-2 rounded-full hover:bg-black/5 text-[#1a1a1a] flex items-center gap-1">
                  <ChevronLeft size={24} />
                  <span className="text-[17px]">取消</span>
              </button>
              <span className="text-[18px] text-[#1a1a1a]" style={{ fontWeight: 700 }}>{editingPreset?.id ? "编辑规则" : "新建规则"}</span>
              <button onClick={saveEditingPresetItem} className="text-[#1a1a1a] text-[17px]" style={{ fontWeight: 700 }}>
                  保存
              </button>
          </div>
          <div className="p-4 space-y-4 flex-1 overflow-y-auto">
              <div className="bg-white rounded-xl p-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                  <label className="block text-xs text-[#999] uppercase tracking-wider mb-2" style={{ fontWeight: 700 }}>规则名称</label>
                  <input 
                      className="w-full text-lg font-medium outline-none placeholder:text-gray-300" 
                      placeholder="例如：思维链模式"
                      value={editingPreset?.name || ""}
                      onChange={e => setEditingPreset(prev => prev ? { ...prev, name: e.target.value } : null)}
                  />
              </div>
              <div className="bg-white rounded-xl p-4 flex-1 min-h-[300px] flex flex-col" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                  <label className="block text-xs text-[#999] uppercase tracking-wider mb-2" style={{ fontWeight: 700 }}>规则内容 (Prompt)</label>
                  <textarea 
                      className="w-full flex-1 text-base outline-none resize-none placeholder:text-gray-300 font-mono text-gray-600 leading-relaxed" 
                      placeholder="在此输入系统指令..."
                      value={editingPreset?.content || ""}
                      onChange={e => setEditingPreset(prev => prev ? { ...prev, content: e.target.value } : null)}
                  />
              </div>
          </div>
      </div>
  );

  const renderUiSettings = () => (
      <div className="flex flex-col h-full bg-[#f5f5f5]">
          <div className="h-14 px-4 flex items-center justify-between sticky top-0 z-10 bg-white/70 backdrop-blur-xl" style={{ borderBottom: "1px solid rgba(0,0,0,0.06)" }}>
              <button onClick={() => setView('main')} className="p-2 -ml-2 rounded-full hover:bg-black/5 text-[#1a1a1a] flex items-center gap-1">
                  <ChevronLeft size={24} />
                  <span className="text-[17px]">返回</span>
              </button>
              <span className="text-[18px] text-[#1a1a1a]" style={{ fontWeight: 700 }}>界面与外观</span>
              <button onClick={handleSaveCss} className="text-[#1a1a1a] text-[17px]" style={{ fontWeight: 700 }}>
                  应用
              </button>
          </div>
          <div className="p-4 space-y-6 flex-1 overflow-y-auto pb-24">

              {/* Theme Management Section */}
              <div className="bg-white rounded-xl p-4 space-y-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                  <div className="flex items-center justify-between">
                      <h3 className="text-sm text-[#1a1a1a]" style={{ fontWeight: 700 }}>主题管理</h3>
                      <div className="flex gap-2">
                          <button onClick={handleSaveAsTheme} className="text-xs bg-black text-white px-3 py-1.5 rounded-lg font-medium active:scale-95 transition-transform">
                              另存为新主题
                          </button>
                          {activeThemeId !== "default" && activeThemeId !== "custom" && (
                              <button onClick={handleDeleteTheme} className="text-xs bg-red-50 text-red-500 px-3 py-1.5 rounded-lg font-medium active:scale-95 transition-transform">
                                  删除
                              </button>
                          )}
                      </div>
                  </div>
                  
                  <div className="relative">
                      <select 
                          value={activeThemeId} 
                          onChange={handleSwitchTheme}
                          className="w-full bg-gray-50 border border-gray-200 text-gray-900 text-sm rounded-lg focus:ring-black focus:border-black block p-2.5 appearance-none"
                      >
                          <option value="custom" disabled>未保存的自定义</option>
                          {themes.map(t => (
                              <option key={t.id} value={t.id}>{t.name}</option>
                          ))}
                      </select>
                      <ChevronDown size={16} className="absolute right-3 top-3 text-gray-400 pointer-events-none" />
                  </div>
              </div>

              {/* Preview Section */}
              <div className="bg-[#E5E5EA] rounded-xl overflow-hidden border border-gray-200/50 shadow-inner p-4 min-h-[160px] relative mb-2">
                  <div className="absolute top-2 left-0 right-0 text-center text-[10px] text-gray-400 font-bold uppercase tracking-widest pointer-events-none select-none">实时预览</div>
                  
                  <style>{customCss}</style>

                  <div className="space-y-3 mt-6">
                      {/* Timestamp */}
                      <div className="flex justify-center">
                          <span className="chat-timestamp-text text-xs font-medium px-2 py-0.5 rounded text-gray-400">下午 3:42</span>
                      </div>

                      {/* Other Bubble */}
                      <div className="flex w-full justify-start items-start gap-2">
                          <div className="w-8 h-8 rounded-lg bg-gray-300 flex-shrink-0 chat-avatar-other" />
                          <div className="chat-msg-other chat-bubble-other bg-white text-gray-900 px-3.5 py-2.5 rounded-2xl rounded-tl-sm border border-gray-100/50 text-[15px] max-w-[80%] shadow-sm leading-relaxed">
                              你好，这是对方发送的消息气泡。
                          </div>
                      </div>

                      {/* Me Bubble */}
                      <div className="flex w-full justify-end items-start gap-2">
                          <div className="chat-msg-me chat-bubble-me bg-white text-gray-900 px-3.5 py-2.5 rounded-2xl rounded-tr-sm border border-gray-100/50 text-[15px] max-w-[80%] shadow-sm leading-relaxed">
                              这是我发送的消息，可以自定义颜色和圆角。
                          </div>
                          <div className="w-8 h-8 rounded-lg bg-gray-800 flex-shrink-0 chat-avatar-me" />
                      </div>

                      {/* Red Packet (Other) */}
                      <div className="flex w-full justify-start items-start gap-2">
                          <div className="w-8 h-8 rounded-lg bg-gray-300 flex-shrink-0" />
                          <div className="chat-bubble-other red-packet-bubble bg-white border-2 border-gray-200 rounded-2xl rounded-tl-sm flex items-center gap-3 px-3 py-3 min-w-[180px]">
                              <div className="red-packet-icon-container w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
                                  <Gift size={18} className="text-gray-700 red-packet-icon" />
                              </div>
                              <div className="flex-1 min-w-0">
                                  <p className="red-packet-text text-[13px] font-medium mb-0.5 text-gray-900 truncate">恭喜发财</p>
                                  <p className="red-packet-subtext text-[11px] text-gray-400">微信红包</p>
                              </div>
                          </div>
                      </div>

                      {/* Call Message (Me) */}
                      <div className="flex w-full justify-end items-start gap-2">
                          <div className="chat-bubble-me call-message-bubble bg-black text-white rounded-2xl rounded-tr-sm flex items-center gap-3 px-4 py-3 min-w-[130px] shadow-sm">
                              <div className="call-icon-container w-7 h-7 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                                  <Phone size={14} className="text-white call-icon" />
                              </div>
                              <div className="flex flex-col">
                                  <span className="call-message-text text-[13px] font-medium">语音通话</span>
                                  <span className="call-message-status text-[10px] text-white/60">02:34</span>
                              </div>
                          </div>
                          <div className="w-8 h-8 rounded-lg bg-gray-800 flex-shrink-0" />
                      </div>

                      {/* System Message */}
                      <div className="flex w-full justify-center">
                          <div className="chat-system-message-text text-gray-400 text-[12px] px-3 py-1 bg-gray-100/60 rounded-full text-center">
                              你已添加了对方为好友
                          </div>
                      </div>

                      {/* Offline Mode Preview Card */}
                      <div className="bg-[#1a1a1a] rounded-xl p-3 mt-1">
                          <div className="text-center mb-2">
                              <span className="offline-mode-label text-[9px] font-medium text-white/40 tracking-widest uppercase">Offline Mode</span>
                          </div>
                          <div className="offline-message-card offline-card-other bg-[#1c1c1e] rounded-xl p-3 border border-white/5">
                              <p className="offline-text-content text-[13px] leading-relaxed text-white/90">这是线下模式的消息卡片样式。</p>
                          </div>
                      </div>
                  </div>
              </div>

              {/* Bubble Configurator */}
              <div className="bg-white rounded-xl p-5 space-y-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                  <div className="flex items-center gap-2 mb-2">
                      <div className="p-1.5 bg-[#1a1a1a] rounded-lg">
                          <Palette size={18} className="text-white" />
                      </div>
                      <span className="text-[#1a1a1a]" style={{ fontWeight: 700 }}>气泡样式生成器</span>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4">
                      <div>
                          <label className="text-[11px] text-[#999] uppercase tracking-wider block mb-1.5" style={{ fontWeight: 700 }}>自己气泡颜色</label>
                          <div className="flex items-center gap-2">
                              <input type="color" value={bubbleConfig.meColor} onChange={e => setBubbleConfig(prev => ({...prev, meColor: e.target.value}))} className="w-8 h-8 rounded-full overflow-hidden border border-gray-200 p-0" />
                              <span className="text-xs font-mono text-gray-500">{bubbleConfig.meColor}</span>
                          </div>
                      </div>
                      <div>
                          <label className="text-[11px] text-[#999] uppercase tracking-wider block mb-1.5" style={{ fontWeight: 700 }}>自己文字颜色</label>
                          <div className="flex items-center gap-2">
                              <input type="color" value={bubbleConfig.meTextColor} onChange={e => setBubbleConfig(prev => ({...prev, meTextColor: e.target.value}))} className="w-8 h-8 rounded-full overflow-hidden border border-gray-200 p-0" />
                              <span className="text-xs font-mono text-gray-500">{bubbleConfig.meTextColor}</span>
                          </div>
                      </div>
                      <div>
                          <label className="text-[11px] text-[#999] uppercase tracking-wider block mb-1.5" style={{ fontWeight: 700 }}>对方气泡颜色</label>
                          <div className="flex items-center gap-2">
                              <input type="color" value={bubbleConfig.otherColor} onChange={e => setBubbleConfig(prev => ({...prev, otherColor: e.target.value}))} className="w-8 h-8 rounded-full overflow-hidden border border-gray-200 p-0" />
                              <span className="text-xs font-mono text-gray-500">{bubbleConfig.otherColor}</span>
                          </div>
                      </div>
                      <div>
                          <label className="text-[11px] text-[#999] uppercase tracking-wider block mb-1.5" style={{ fontWeight: 700 }}>对方文字颜色</label>
                          <div className="flex items-center gap-2">
                              <input type="color" value={bubbleConfig.otherTextColor} onChange={e => setBubbleConfig(prev => ({...prev, otherTextColor: e.target.value}))} className="w-8 h-8 rounded-full overflow-hidden border border-gray-200 p-0" />
                              <span className="text-xs font-mono text-gray-500">{bubbleConfig.otherTextColor}</span>
                          </div>
                      </div>
                  </div>
                  
                  <div>
                      <label className="text-[11px] text-[#999] uppercase tracking-wider block mb-1.5" style={{ fontWeight: 700 }}>圆角大小 ({bubbleConfig.radius}px)</label>
                      <input 
                          type="range" 
                          min="0" 
                          max="24" 
                          value={bubbleConfig.radius} 
                          onChange={e => setBubbleConfig(prev => ({...prev, radius: parseInt(e.target.value)}))}
                          className="w-full accent-black"
                      />
                  </div>

                  {/* Card inherit toggle */}
                  <div className="flex items-center justify-between py-2">
                      <div>
                          <span className="text-[13px] text-gray-700">同步影响卡片样式</span>
                          <p className="text-[11px] text-gray-400 mt-0.5">红包、通话等卡片也跟随气泡配色和圆角</p>
                      </div>
                      <button
                          onClick={() => setBubbleConfig(prev => ({...prev, affectCards: !prev.affectCards}))}
                          className={cn(
                              "w-11 h-[26px] rounded-full transition-colors duration-200 relative shrink-0",
                              bubbleConfig.affectCards ? "bg-[#1a1a1a]" : "bg-gray-300"
                          )}
                      >
                          <div className={cn(
                              "w-[22px] h-[22px] bg-white rounded-full shadow-sm absolute top-[2px] transition-transform duration-200",
                              bubbleConfig.affectCards ? "translate-x-[22px]" : "translate-x-[2px]"
                          )} />
                      </button>
                  </div>

                  <div className="pt-2">
                      <button 
                          onClick={handleApplyBubbleConfig}
                          className="w-full py-2.5 bg-gray-900 text-white rounded-xl text-sm font-bold active:scale-[0.98] transition-transform"
                      >
                          生成并追加到下方CSS
                      </button>
                      <p className="text-[10px] text-gray-400 mt-2 text-center">生成后请点击右上角“应用”保存生效</p>
                  </div>
              </div>

              {/* CSS Editor */}
              <div className="bg-white rounded-xl p-4 flex-1 flex flex-col min-h-[400px]" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                  <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                           <FileJson size={16} className="text-[#1a1a1a]" />
                           <label className="text-xs text-[#999] uppercase tracking-wider" style={{ fontWeight: 700 }}>全局 CSS (Global CSS)</label>
                      </div>
                      <button 
                          onClick={() => {
                              if(window.confirm("确定要重置为默认模板吗？\n\n这会将编辑器内容替换为默认模板（所有样式均已注释），并自动应用。")) {
                                  setCustomCss(CSS_TEMPLATE);
                                  dualSave("app_custom_css", CSS_TEMPLATE);
                                  onUpdateCustomCss?.(CSS_TEMPLATE);
                                  setActiveThemeId("default");
                                  // Update default theme's css
                                  const updatedThemes = themes.map(t => t.id === "default" ? { ...t, css: CSS_TEMPLATE } : t);
                                  setThemes(updatedThemes);
                                  dualSave("chat_themes", updatedThemes);
                              }
                          }}
                          className="text-[10px] text-blue-500 font-medium hover:bg-blue-50 px-2 py-1 rounded"
                      >
                          加载默认模板
                      </button>
                  </div>
                  <p className="text-[11px] text-gray-400 mb-2 leading-relaxed">
                      在此处编写 CSS 可全局覆盖应用样式。使用 !important 覆盖默认样式。
                      <br/>• 气泡: <b>.chat-bubble-me</b> / <b>.chat-bubble-other</b>
                      <br/>• 红包: <b>.red-packet-bubble</b> / <b>.red-packet-text</b>
                      <br/>• 通话: <b>.call-message-bubble</b> / <b>.call-message-text</b>
                      <br/>• 语音: <b>.voice-message-bubble</b> / <b>.voice-message-bar</b>
                      <br/>• 导航栏: <b>.chat-header-content</b> / <b>.chat-header-title</b>
                      <br/>• 输入栏: <b>.chat-input-area</b> / <b>.chat-send-btn</b>
                      <br/>• 消息列表: <b>.chat-message-list</b>
                      <br/>• 线下模式: <b>.offline-message-card</b> / <b>.offline-text-content</b>
                      <br/>• 系统消息: <b>.chat-system-message-text</b> / <b>.chat-timestamp-text</b>
                      <br/>点击"加载默认模板"查看全部可用 class。
                  </p>
                  <textarea 
                      className="w-full flex-1 text-xs outline-none resize-none placeholder:text-gray-300 font-mono text-gray-600 bg-gray-50 p-3 rounded-lg leading-relaxed border border-transparent focus:border-blue-500 focus:bg-white transition-colors" 
                      placeholder="/* 在此输入 CSS */"
                      value={customCss}
                      onChange={e => setCustomCss(e.target.value)}
                      spellCheck={false}
                  />
              </div>

              {/* Font Management */}
              <div className="bg-white rounded-xl p-5 space-y-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                  <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                          <div className="p-1.5 bg-[#1a1a1a] rounded-lg">
                              <Type size={18} className="text-white" />
                          </div>
                          <span className="text-[#1a1a1a]" style={{ fontWeight: 700 }}>自定义字体</span>
                      </div>
                      {fontName && (
                          <button onClick={handleResetFont} className="text-xs text-red-500 font-medium hover:bg-red-50 px-2.5 py-1 rounded-lg transition-colors">
                              恢复默认
                          </button>
                      )}
                  </div>

                  {fontName ? (
                      <div className="bg-purple-50 rounded-lg p-3 flex items-center gap-3">
                          <div className="w-8 h-8 bg-purple-200 rounded-lg flex items-center justify-center">
                              <Check size={16} className="text-purple-600" />
                          </div>
                          <div className="flex-1 min-w-0">
                              <div className="text-[13px] font-medium text-purple-900 truncate">{fontName}</div>
                              <div className="text-[11px] text-purple-500">已应用</div>
                          </div>
                      </div>
                  ) : (
                      <div className="bg-gray-50 rounded-lg p-3 text-center">
                          <p className="text-[12px] text-gray-400">当前使用系统默认字体</p>
                      </div>
                  )}

                  <div>
                      <label className="text-[11px] text-[#999] uppercase tracking-wider block mb-2" style={{ fontWeight: 700 }}>本地上传</label>
                      <input type="file" ref={fontFileRef} onChange={handleFontFileUpload} accept=".ttf,.otf,.woff,.woff2" className="hidden" />
                      <button
                          onClick={() => fontFileRef.current?.click()}
                          className="w-full border-2 border-dashed border-gray-200 rounded-xl py-5 flex flex-col items-center gap-2 hover:border-purple-300 hover:bg-purple-50/30 active:scale-[0.99] transition-all"
                      >
                          <UploadCloud size={24} className="text-gray-300" />
                          <span className="text-[13px] text-gray-500">点击选择字体文件</span>
                          <span className="text-[10px] text-gray-300">支持 TTF / OTF / WOFF / WOFF2</span>
                      </button>
                  </div>

                  <div>
                      <label className="text-[11px] text-[#999] uppercase tracking-wider block mb-2" style={{ fontWeight: 700 }}>链接导入</label>
                      <div className="flex gap-2">
                          <div className="flex-1 relative">
                              <LinkIcon size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-300" />
                              <input
                                  type="text"
                                  value={fontInputUrl}
                                  onChange={e => setFontInputUrl(e.target.value)}
                                  onKeyDown={e => e.key === "Enter" && handleFontUrlApply()}
                                  placeholder="https://example.com/font.ttf"
                                  className="w-full text-[13px] py-2.5 pl-9 pr-3 bg-gray-50 rounded-lg border border-gray-200 outline-none focus:border-purple-400 focus:bg-white transition-colors font-mono text-gray-600 placeholder:text-gray-300"
                              />
                          </div>
                          <button
                              onClick={handleFontUrlApply}
                              disabled={!fontInputUrl.trim()}
                              className={cn(
                                  "px-4 py-2 rounded-lg text-[13px] font-medium transition-all shrink-0",
                                  fontInputUrl.trim()
                                      ? "bg-gray-900 text-white active:scale-95"
                                      : "bg-gray-100 text-gray-300"
                              )}
                          >
                              应用
                          </button>
                      </div>
                  </div>

                  {fontStatus === "loading" && (
                      <div className="text-center py-2">
                          <RefreshCw size={16} className="animate-spin text-purple-500 mx-auto" />
                          <p className="text-[11px] text-gray-400 mt-1">加载字体中...</p>
                      </div>
                  )}

                  <p className="text-[10px] text-gray-400 text-center leading-relaxed">
                      字体将应用于整个应用界面，刷新后依然生效
                  </p>
              </div>

              {/* Font Size Adjustment */}
              <div className="bg-white rounded-xl p-5 space-y-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                  <div className="flex items-center gap-2">
                      <div className="p-1.5 bg-[#1a1a1a] rounded-lg">
                          <Type size={18} className="text-white" />
                      </div>
                      <span className="text-[#1a1a1a]" style={{ fontWeight: 700 }}>字体大小</span>
                  </div>

                  {/* Preview */}
                  <div className="bg-gray-50 rounded-xl p-4">
                      <p className="text-gray-700 leading-relaxed" style={{ fontSize: `${fontSizeScale * 0.14 + 1}px` }}>
                          拖动下方滑块，可调整字体大小。设置后，会改变聊天、菜单等页面的字体。
                      </p>
                  </div>

                  {/* Slider */}
                  <div className="px-1">
                      {/* Step labels */}
                      <div className="flex justify-between mb-2">
                          {FONT_SIZE_STEPS.map(step => (
                              <button
                                  key={step}
                                  onClick={() => setFontSizeScale(step)}
                                  className={cn(
                                      "text-[11px] px-1.5 py-0.5 rounded-md transition-all",
                                      fontSizeScale === step
                                          ? "text-black font-bold"
                                          : "text-black/40"
                                  )}
                              >
                                  {FONT_SIZE_LABELS[step]}
                              </button>
                          ))}
                      </div>

                      {/* Custom range slider */}
                      <div className="relative py-2">
                          {/* Track background */}
                          <div className="h-1 bg-gray-200 rounded-full relative">
                              <div
                                  className="absolute h-full bg-purple-400 rounded-full transition-all"
                                  style={{ width: `${((fontSizeScale - 85) / (130 - 85)) * 100}%` }}
                              />
                          </div>
                          {/* Dot markers */}
                          <div className="absolute top-1/2 left-0 right-0 flex justify-between -translate-y-1/2 pointer-events-none">
                              {FONT_SIZE_STEPS.map(step => (
                                  <div
                                      key={step}
                                      className={cn(
                                          "w-3 h-3 rounded-full border-2 transition-all",
                                          fontSizeScale >= step
                                              ? "bg-purple-400 border-purple-400"
                                              : "bg-white border-gray-300"
                                      )}
                                  />
                              ))}
                          </div>
                          {/* Invisible range input */}
                          <input
                              type="range"
                              min={85}
                              max={130}
                              step={1}
                              value={fontSizeScale}
                              onChange={e => {
                                  const val = Number(e.target.value);
                                  // Snap to nearest step
                                  let closest = FONT_SIZE_STEPS[0];
                                  let minDist = Math.abs(val - closest);
                                  for (const s of FONT_SIZE_STEPS) {
                                      const dist = Math.abs(val - s);
                                      if (dist < minDist) { closest = s; minDist = dist; }
                                  }
                                  setFontSizeScale(closest);
                              }}
                              className="absolute inset-0 w-full opacity-0 cursor-pointer"
                              style={{ height: "24px", top: "50%", transform: "translateY(-50%)" }}
                          />
                      </div>

                      <div className="flex justify-between items-center mt-1">
                          <span className="text-[10px] text-gray-300">A</span>
                          <span className="text-[11px] text-gray-400">{fontSizeScale}%</span>
                          <span className="text-[16px] text-gray-300 leading-none">A</span>
                      </div>
                  </div>
              </div>

              {/* App Icon Customization */}
              <div className="bg-white rounded-xl p-5 space-y-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                  <div className="flex items-center gap-2">
                      <div className="p-1.5 bg-[#1a1a1a] rounded-lg">
                          <Smartphone size={18} className="text-white" />
                      </div>
                      <span className="text-[#1a1a1a]" style={{ fontWeight: 700 }}>App 图标定制</span>
                  </div>

                  {/* Widget Apps Group */}
                  <div>
                      <div className="text-[10px] text-[#999] uppercase tracking-wider mb-2 px-1" style={{ fontWeight: 700 }}>主屏小组件</div>
                      <div className="space-y-2">
                          {WIDGET_APPS.map(app => (
                              <div key={app.key} className="flex items-center gap-3 p-2 bg-gray-50 rounded-xl">
                                  <div className="w-11 h-11 rounded-xl bg-white border border-gray-200 flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
                                      {dockIcons[app.key] ? (
                                          <img src={dockIcons[app.key]} className="w-full h-full object-cover" alt="" />
                                      ) : (
                                          <span className="text-gray-400">{app.icon}</span>
                                      )}
                                  </div>
                                  <div className="flex-1 min-w-0">
                                      <div className="text-[13px] font-medium text-gray-800">{app.label}</div>
                                      <div className="text-[10px] text-gray-400 truncate">
                                          {dockIcons[app.key] ? (dockIcons[app.key].startsWith("data:") ? "已上传本地图片" : dockIcons[app.key].slice(0, 30) + "...") : "默认图标"}
                                      </div>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                      <button onClick={() => dockFileRefs.current[app.key]?.click()} className="p-1.5 rounded-lg bg-white border border-gray-200 text-gray-500 hover:text-black hover:border-gray-300 transition-colors" title="上传图片"><Upload size={14} /></button>
                                      <input type="file" accept="image/*" className="hidden" ref={el => { dockFileRefs.current[app.key] = el; }} onChange={(e) => handleDockIconUpload(app.key, e)} />
                                      <button onClick={() => handleDockIconUrlPaste(app.key)} className="p-1.5 rounded-lg bg-white border border-gray-200 text-gray-500 hover:text-black hover:border-gray-300 transition-colors" title="粘贴链接"><LinkIcon size={14} /></button>
                                      {dockIcons[app.key] && (
                                          <button onClick={() => handleDockIconReset(app.key)} className="p-1.5 rounded-lg bg-white border border-gray-200 text-red-400 hover:text-red-600 hover:border-red-200 transition-colors" title="重置"><RotateCcw size={14} /></button>
                                      )}
                                  </div>
                              </div>
                          ))}
                      </div>
                  </div>

                  {/* Dock Apps Group */}
                  <div>
                      <div className="text-[10px] text-[#999] uppercase tracking-wider mb-2 px-1" style={{ fontWeight: 700 }}>Dock 快捷栏</div>
                      <div className="space-y-2">
                          {DOCK_APPS.map(app => (
                              <div key={app.key} className="flex items-center gap-3 p-2 bg-gray-50 rounded-xl">
                                  <div className="w-11 h-11 rounded-xl bg-white border border-gray-200 flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
                                      {dockIcons[app.key] ? (
                                          <img src={dockIcons[app.key]} className="w-full h-full object-cover" alt="" />
                                      ) : (
                                          <span className="text-gray-400">{app.icon}</span>
                                      )}
                                  </div>
                                  <div className="flex-1 min-w-0">
                                      <div className="text-[13px] font-medium text-gray-800">{app.label}</div>
                                      <div className="text-[10px] text-gray-400 truncate">
                                          {dockIcons[app.key] ? (dockIcons[app.key].startsWith("data:") ? "已上传本地图片" : dockIcons[app.key].slice(0, 30) + "...") : "默认图标"}
                                      </div>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                      <button onClick={() => dockFileRefs.current[app.key]?.click()} className="p-1.5 rounded-lg bg-white border border-gray-200 text-gray-500 hover:text-black hover:border-gray-300 transition-colors" title="上传图片"><Upload size={14} /></button>
                                      <input type="file" accept="image/*" className="hidden" ref={el => { dockFileRefs.current[app.key] = el; }} onChange={(e) => handleDockIconUpload(app.key, e)} />
                                      <button onClick={() => handleDockIconUrlPaste(app.key)} className="p-1.5 rounded-lg bg-white border border-gray-200 text-gray-500 hover:text-black hover:border-gray-300 transition-colors" title="粘贴链接"><LinkIcon size={14} /></button>
                                      {dockIcons[app.key] && (
                                          <button onClick={() => handleDockIconReset(app.key)} className="p-1.5 rounded-lg bg-white border border-gray-200 text-red-400 hover:text-red-600 hover:border-red-200 transition-colors" title="重置"><RotateCcw size={14} /></button>
                                      )}
                                  </div>
                              </div>
                          ))}
                      </div>
                  </div>

                  {/* Reset Dock Position */}
                  <button
                      onClick={handleResetDockPosition}
                      className="w-full py-2 text-[12px] text-gray-400 hover:text-gray-600 transition-colors border border-dashed border-gray-200 rounded-xl"
                  >
                      重置 Dock 位置到默认
                  </button>
              </div>

              {/* __WALLPAPER_START__ */}
              <div className="bg-white rounded-xl p-5 space-y-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                  <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                          <div className="p-1.5 bg-[#1a1a1a] rounded-lg">
                              <ImageIcon size={18} className="text-white" />
                          </div>
                          <span className="text-[#1a1a1a]" style={{ fontWeight: 700 }}>桌面壁纸</span>
                      </div>
                      {wallpaper && (
                          <button
                              onClick={() => onUpdateWallpaper?.(null)}
                              className="text-xs text-red-500 font-medium hover:bg-red-50 px-2.5 py-1 rounded-lg transition-colors"
                          >
                              恢复默认
                          </button>
                      )}
                  </div>

                  {/* Preview */}
                  <div className="w-full aspect-[9/16] max-h-[200px] rounded-2xl overflow-hidden border border-gray-200 bg-[#F3F4F6] relative">
                      {wallpaper ? (
                          <img src={wallpaper} className="w-full h-full object-cover" alt="wallpaper preview" />
                      ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-gray-300">
                              <ImageIcon size={32} />
                              <span className="text-xs mt-2 text-gray-400">未设置壁纸</span>
                          </div>
                      )}
                      {wallpaper && (
                          <div className="absolute inset-0 bg-gradient-to-t from-black/30 to-transparent" />
                      )}
                  </div>

                  {/* Upload */}
                  <div>
                      <label className="text-[11px] text-[#999] uppercase tracking-wider block mb-2" style={{ fontWeight: 700 }}>本地上传</label>
                      <input type="file" ref={wallpaperFileRef} onChange={handleWallpaperUpload} accept="image/*" className="hidden" />
                      <button
                          onClick={() => wallpaperFileRef.current?.click()}
                          className="w-full border-2 border-dashed border-gray-200 rounded-xl py-4 flex flex-col items-center gap-1.5 hover:border-sky-300 hover:bg-sky-50/30 active:scale-[0.99] transition-all"
                      >
                          <Upload size={20} className="text-gray-300" />
                          <span className="text-[12px] text-gray-500">选择图片 (自动压缩)</span>
                      </button>
                  </div>

                  {/* URL */}
                  <div>
                      <label className="text-[11px] text-[#999] uppercase tracking-wider block mb-2" style={{ fontWeight: 700 }}>链接导入</label>
                      <div className="flex gap-2">
                          <div className="flex-1 relative">
                              <LinkIcon size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-300" />
                              <input
                                  type="text"
                                  value={wallpaperUrlInput}
                                  onChange={e => setWallpaperUrlInput(e.target.value)}
                                  onKeyDown={e => e.key === "Enter" && handleWallpaperUrlApply()}
                                  placeholder="https://example.com/bg.jpg"
                                  className="w-full text-[13px] py-2.5 pl-9 pr-3 bg-gray-50 rounded-lg border border-gray-200 outline-none focus:border-sky-400 focus:bg-white transition-colors font-mono text-gray-600 placeholder:text-gray-300"
                              />
                          </div>
                          <button
                              onClick={handleWallpaperUrlApply}
                              disabled={!wallpaperUrlInput.trim()}
                              className={cn(
                                  "px-4 py-2 rounded-lg text-[13px] font-medium transition-all shrink-0",
                                  wallpaperUrlInput.trim()
                                      ? "bg-gray-900 text-white active:scale-95"
                                      : "bg-gray-100 text-gray-300"
                              )}
                          >
                              应用
                          </button>
                      </div>
                  </div>

                  <p className="text-[10px] text-gray-400 text-center leading-relaxed">
                      壁纸将作为主屏幕和应用背景显示，建议使用竖版图片
                  </p>
              </div>
          </div>
      </div>
  );

  // --- MiniMax TTS Settings View ---
  // --- 远程 MCP 工具（支持多个 MCP 服务器）---
  const [mcpServers, setMcpServers] = useState<McpServer[]>(() => loadMcpServers());
  const [mcpTestMap, setMcpTestMap] = useState<Record<string, { status: 'idle' | 'testing' | 'success' | 'error'; result: string }>>({});

  const updateMcpServer = (id: string, patch: Partial<McpServer>) => {
    setMcpServers(list => list.map(s => (s.id === id ? { ...s, ...patch } : s)));
  };

  const addMcpServer = () => {
    setMcpServers(list => [...list, { id: newMcpServerId(), name: `MCP 服务器 ${list.length + 1}`, enabled: false, url: '', headers: '' }]);
  };

  const removeMcpServer = (id: string) => {
    setMcpServers(list => list.filter(s => s.id !== id));
  };

  const handleTestMcpServer = async (srv: McpServer) => {
    if (!srv.url.trim()) {
      setMcpTestMap(m => ({ ...m, [srv.id]: { status: 'error', result: '请先填写 MCP 地址' } }));
      return;
    }
    setMcpTestMap(m => ({ ...m, [srv.id]: { status: 'testing', result: '' } }));
    try {
      resetMcpSession(srv.url);
      const tools = await mcpListTools(srv.url, srv.headers, true);
      setMcpTestMap(m => ({ ...m, [srv.id]: { status: 'success', result: `连接成功，共 ${tools.length} 个工具：` + tools.map(t => t.name).join('、') } }));
    } catch (e: any) {
      setMcpTestMap(m => ({ ...m, [srv.id]: { status: 'error', result: e?.message || String(e) } }));
    }
  };

  const renderMcpSettings = () => (
    <div className="flex flex-col h-full bg-[#f5f5f5]">
        <div className="h-14 px-4 flex items-center justify-between sticky top-0 z-10 bg-white/70 backdrop-blur-xl" style={{ borderBottom: "1px solid rgba(0,0,0,0.06)" }}>
            <button onClick={() => setView('main')} className="p-2 -ml-2 rounded-full hover:bg-black/5 text-[#1a1a1a] flex items-center gap-1">
                <ChevronLeft size={24} />
                <span className="text-[17px]">设置</span>
            </button>
            <button
                onClick={() => { saveMcpServers(mcpServers); resetMcpSession(); alert('已保存'); }}
                className="px-4 py-1.5 bg-[#1a1a1a] text-white rounded-full text-[13px] active:scale-95 transition-transform"
                style={{ fontWeight: 600 }}
            >
                保存
            </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
            <p className="text-[12px] text-[#999] leading-relaxed px-1">可以添加多个 MCP 服务器（比如 fish-ncm 听歌、映屿看电影），每个单独开关。角色在聊天中会按需调用它们的工具（需要模型支持工具调用）。</p>

            {mcpServers.map((srv) => {
                const test = mcpTestMap[srv.id] || { status: 'idle' as const, result: '' };
                return (
                <div key={srv.id} className="bg-white rounded-2xl p-4 space-y-3" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                    <div className="flex items-center justify-between gap-2">
                        <input
                            type="text"
                            value={srv.name}
                            onChange={e => updateMcpServer(srv.id, { name: e.target.value })}
                            placeholder="服务器名称，如 听歌 / 电影"
                            className="flex-1 min-w-0 px-3 py-1.5 border rounded-xl text-[14px] bg-[#fafafa] focus:outline-none focus:ring-1 focus:ring-[#1a1a1a]"
                            style={{ fontWeight: 600 }}
                        />
                        <button
                            onClick={() => updateMcpServer(srv.id, { enabled: !srv.enabled })}
                            className={cn(
                                "w-[44px] h-[26px] rounded-full transition-all relative shrink-0",
                                srv.enabled ? "bg-[#1a1a1a]" : "bg-gray-300"
                            )}
                        >
                            <div className={cn(
                                "w-[22px] h-[22px] bg-white rounded-full shadow-sm absolute top-[2px] transition-all",
                                srv.enabled ? "left-[20px]" : "left-[2px]"
                            )} />
                        </button>
                        <button
                            onClick={() => removeMcpServer(srv.id)}
                            className="p-2 rounded-full hover:bg-red-50 text-red-400 shrink-0"
                            title="删除该服务器"
                        >
                            <Trash2 size={16} />
                        </button>
                    </div>
                    <div>
                        <label className="text-[13px] text-[#666] mb-1 block">远程 MCP 地址</label>
                        <input
                            type="text"
                            value={srv.url}
                            onChange={e => updateMcpServer(srv.id, { url: e.target.value })}
                            placeholder="https://xxx/mcp?token=..."
                            className="w-full px-3 py-2 border rounded-xl text-[13px] bg-[#fafafa] focus:outline-none focus:ring-1 focus:ring-[#1a1a1a]"
                        />
                    </div>
                    <div>
                        <label className="text-[13px] text-[#666] mb-1 block">额外请求头（可选，每行一个 Name: Value）</label>
                        <textarea
                            value={srv.headers || ''}
                            onChange={e => updateMcpServer(srv.id, { headers: e.target.value })}
                            placeholder="Authorization: Bearer xxxxx"
                            rows={2}
                            className="w-full px-3 py-2 border rounded-xl text-[13px] bg-[#fafafa] focus:outline-none focus:ring-1 focus:ring-[#1a1a1a]"
                        />
                    </div>
                    <button
                        onClick={() => handleTestMcpServer(srv)}
                        disabled={test.status === 'testing'}
                        className="w-full py-2.5 rounded-xl text-[14px] bg-[#1a1a1a] text-white active:scale-[0.98] transition-transform disabled:opacity-50"
                    >
                        {test.status === 'testing' ? '连接中…' : '测试连接 / 拉取工具列表'}
                    </button>
                    {test.result && (
                        <div className={cn(
                            "text-[12px] leading-relaxed p-3 rounded-xl break-all",
                            test.status === 'success' ? "bg-green-50 text-green-700" : "bg-red-50 text-red-600"
                        )}>
                            {test.result}
                        </div>
                    )}
                </div>
                );
            })}

            {mcpServers.length === 0 && (
                <div className="bg-white rounded-2xl p-4 text-[12px] text-[#999] text-center" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                    还没有 MCP 服务器，点下面按钮添加
                </div>
            )}

            <button
                onClick={addMcpServer}
                className="w-full py-2.5 rounded-xl text-[14px] bg-white border border-dashed border-gray-300 text-[#1a1a1a] active:scale-[0.98] transition-transform"
            >
                ＋ 添加 MCP 服务器
            </button>

            <p className="text-[11px] text-[#bbb] leading-relaxed">若提示 CORS / 无法连接：浏览器直连被跨域拦住了，需要给 MCP 服务加 CORS 头或走反代。</p>
        </div>
    </div>
  );

  const renderMiniMaxSettings = () => (
    <div className="flex flex-col h-full bg-[#f5f5f5]">
        <div className="h-14 px-4 flex items-center justify-between sticky top-0 z-10 bg-white/70 backdrop-blur-xl" style={{ borderBottom: "1px solid rgba(0,0,0,0.06)" }}>
            <button onClick={() => setView('main')} className="p-2 -ml-2 rounded-full hover:bg-black/5 text-[#1a1a1a] flex items-center gap-1">
                <ChevronLeft size={24} />
                <span className="text-[17px]">设置</span>
            </button>
            <button
                onClick={handleSaveMmConfig}
                className="px-4 py-1.5 bg-[#1a1a1a] text-white rounded-full text-[13px] active:scale-95 transition-transform"
                style={{ fontWeight: 600 }}
            >
                保存
            </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {/* Enable Toggle */}
            <div className="bg-white rounded-2xl p-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                <div className="flex items-center justify-between">
                    <div>
                        <div className="text-[15px] text-[#1a1a1a]" style={{ fontWeight: 500 }}>启用 MiniMax 语音</div>
                        <div className="text-[11px] text-[#999] mt-0.5">开启后，语音消息和通话将使用 MiniMax 合成真实语音</div>
                    </div>
                    <button
                        onClick={() => {
                            const updated = { ...mmConfig, enabled: !mmConfig.enabled };
                            setMmConfig(updated);
                            saveMiniMaxConfig(updated);
                        }}
                        className={cn(
                            "w-[44px] h-[26px] rounded-full transition-all relative shrink-0",
                            mmConfig.enabled ? "bg-[#1a1a1a]" : "bg-gray-300"
                        )}
                    >
                        <div className={cn(
                            "w-[22px] h-[22px] bg-white rounded-full shadow-sm absolute top-[2px] transition-all",
                            mmConfig.enabled ? "left-[20px]" : "left-[2px]"
                        )} />
                    </button>
                </div>
            </div>

            {/* Basic: API Key + Group ID */}
            <div className="bg-white rounded-2xl p-4 space-y-3" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                <div className="text-[11px] text-[#999] uppercase tracking-wider" style={{ fontWeight: 500 }}>基础配置</div>

                <div>
                    <label className="text-[13px] text-[#666] mb-1 block">API Key</label>
                    <div className="flex gap-2">
                        <input
                            type={mmShowKey ? "text" : "password"}
                            value={mmConfig.apiKey}
                            onChange={e => setMmConfig({ ...mmConfig, apiKey: e.target.value })}
                            placeholder="输入 MiniMax API Key"
                            className="flex-1 px-3 py-2 border rounded-xl text-[13px] bg-[#fafafa] focus:outline-none focus:ring-1 focus:ring-[#1a1a1a]"
                        />
                        <button
                            onClick={() => setMmShowKey(!mmShowKey)}
                            className="px-3 py-2 bg-[#f5f5f5] rounded-xl text-[12px] text-[#666] active:bg-gray-200 transition-colors shrink-0"
                        >
                            {mmShowKey ? "隐藏" : "显示"}
                        </button>
                    </div>
                </div>

                <div>
                    <label className="text-[13px] text-[#666] mb-1 block">Group ID</label>
                    <input
                        type="text"
                        value={mmConfig.groupId}
                        onChange={e => setMmConfig({ ...mmConfig, groupId: e.target.value })}
                        placeholder="输入 MiniMax Group ID"
                        className="w-full px-3 py-2 border rounded-xl text-[13px] bg-[#fafafa] focus:outline-none focus:ring-1 focus:ring-[#1a1a1a]"
                    />
                </div>

                <p className="text-[11px] text-[#bbb] leading-relaxed">前往 <a href="https://platform.minimaxi.com" target="_blank" rel="noopener noreferrer" className="text-[#1a1a1a] underline">MiniMax 开放平台</a> 注册并创建应用，获取以上两项</p>
            </div>

            {/* Test Connection — always visible */}
            <div className="bg-white rounded-2xl p-4 space-y-3" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                <button
                    onClick={handleTestMm}
                    disabled={mmTestStatus === 'testing'}
                    className={cn(
                        "w-full py-2.5 rounded-xl text-[14px] transition-all active:scale-[0.98]",
                        mmTestStatus === 'testing'
                            ? "bg-gray-200 text-gray-500"
                            : "bg-[#1a1a1a] text-white"
                    )}
                    style={{ fontWeight: 600 }}
                >
                    {mmTestStatus === 'testing' ? "测试中..." : "测试语音合成"}
                </button>
                {mmTestResult && (
                    <div className={cn(
                        "text-[12px] px-3 py-2 rounded-lg whitespace-pre-wrap",
                        mmTestStatus === 'success' ? "bg-green-50 text-green-700" : mmTestStatus === 'error' ? "bg-red-50 text-red-600" : "bg-gray-50 text-gray-600"
                    )}>
                        {mmTestResult}
                    </div>
                )}
                {mmTestAudio && (
                    <div className="flex items-center gap-2 mt-1">
                        <audio controls src={mmTestAudio} className="w-full h-8" style={{ borderRadius: 8 }} />
                    </div>
                )}
            </div>

            {/* Advanced Settings — collapsible */}
            <div className="bg-white rounded-2xl overflow-hidden" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                <button
                    onClick={() => setMmAdvancedOpen(!mmAdvancedOpen)}
                    className="w-full px-4 py-3.5 flex items-center justify-between active:bg-gray-50 transition-colors"
                >
                    <div className="flex items-center gap-2">
                        <SettingsIcon size={16} className="text-[#999]" />
                        <span className="text-[14px] text-[#1a1a1a]" style={{ fontWeight: 500 }}>高级设置</span>
                        <span className="text-[11px] text-[#bbb]">模型 · 音色 · 参数 · 代理</span>
                    </div>
                    <ChevronDown size={18} className={cn("text-[#999] transition-transform", mmAdvancedOpen && "rotate-180")} />
                </button>

                {mmAdvancedOpen && (
                    <div className="px-4 pb-4 space-y-4 border-t border-gray-100 pt-3">
                        {/* Model */}
                        <div>
                            <label className="text-[13px] text-[#666] mb-1 block">模型</label>
                            <select
                                value={mmConfig.model}
                                onChange={e => setMmConfig({ ...mmConfig, model: e.target.value })}
                                className="w-full px-3 py-2 border rounded-xl text-[13px] bg-[#fafafa] focus:outline-none focus:ring-1 focus:ring-[#1a1a1a]"
                            >
                                <option value="speech-02-hd">speech-02-hd (高清)</option>
                                <option value="speech-02">speech-02 (标准)</option>
                                <option value="speech-01-hd">speech-01-hd (V1高清)</option>
                                <option value="speech-01">speech-01 (V1标准)</option>
                            </select>
                        </div>

                        {/* Default Voice */}
                        <div>
                            <div className="text-[11px] text-[#999] uppercase tracking-wider mb-2" style={{ fontWeight: 500 }}>默认音色</div>
                            <div className="text-[11px] text-[#bbb] mb-2">每个角色可在「角色设置」中指定专属音色，未指定则使用此默认</div>

                            {["通用", "专业", "有声书", "特殊"].map(cat => {
                                const voices = MINIMAX_VOICE_PRESETS.filter(v => v.category === cat);
                                if (voices.length === 0) return null;
                                return (
                                    <div key={cat} className="mb-2">
                                        <div className="text-[11px] text-[#bbb] mb-1" style={{ fontWeight: 500 }}>{cat}</div>
                                        <div className="flex flex-wrap gap-1.5">
                                            {voices.map(v => (
                                                <button
                                                    key={v.id}
                                                    onClick={() => setMmConfig({ ...mmConfig, defaultVoiceId: v.id })}
                                                    className={cn(
                                                        "px-2.5 py-1.5 rounded-lg text-[12px] transition-all border",
                                                        mmConfig.defaultVoiceId === v.id
                                                            ? "bg-[#1a1a1a] text-white border-[#1a1a1a]"
                                                            : "bg-[#fafafa] text-[#666] border-transparent hover:border-[#ddd] active:bg-[#eee]"
                                                    )}
                                                >
                                                    {v.gender === "female" ? "♀ " : v.gender === "male" ? "♂ " : ""}{v.name}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                );
                            })}

                            {/* Custom Voice ID */}
                            <div className="pt-2 border-t border-gray-100">
                                <div className="text-[11px] text-[#bbb] mb-1" style={{ fontWeight: 500 }}>自定义音色 ID</div>
                                <input
                                    type="text"
                                    value={MINIMAX_VOICE_PRESETS.some(v => v.id === mmConfig.defaultVoiceId) ? "" : mmConfig.defaultVoiceId}
                                    onChange={e => {
                                        const val = e.target.value.trim();
                                        setMmConfig({ ...mmConfig, defaultVoiceId: val || "female-shaonv" });
                                    }}
                                    placeholder="粘贴 voice_id（语音复刻 / 调制音色）"
                                    className={cn(
                                        "w-full px-3 py-2 border rounded-xl text-[13px] bg-[#fafafa] focus:outline-none focus:ring-1 focus:ring-[#1a1a1a] font-mono",
                                        !MINIMAX_VOICE_PRESETS.some(v => v.id === mmConfig.defaultVoiceId) && mmConfig.defaultVoiceId !== "female-shaonv"
                                            ? "border-[#1a1a1a]" : ""
                                    )}
                                />
                            </div>
                        </div>

                        {/* Voice Params */}
                        <div>
                            <div className="text-[11px] text-[#999] uppercase tracking-wider mb-2" style={{ fontWeight: 500 }}>语音参数</div>
                            <div className="space-y-2">
                                <div>
                                    <div className="flex justify-between items-center mb-1">
                                        <label className="text-[13px] text-[#666]">语速</label>
                                        <span className="text-[12px] text-[#999]">{mmConfig.speed.toFixed(1)}x</span>
                                    </div>
                                    <input type="range" min="0.5" max="2.0" step="0.1" value={mmConfig.speed}
                                        onChange={e => setMmConfig({ ...mmConfig, speed: parseFloat(e.target.value) })}
                                        className="w-full accent-[#1a1a1a]"
                                    />
                                </div>
                                <div>
                                    <div className="flex justify-between items-center mb-1">
                                        <label className="text-[13px] text-[#666]">音量</label>
                                        <span className="text-[12px] text-[#999]">{mmConfig.vol.toFixed(1)}</span>
                                    </div>
                                    <input type="range" min="0.1" max="2.0" step="0.1" value={mmConfig.vol}
                                        onChange={e => setMmConfig({ ...mmConfig, vol: parseFloat(e.target.value) })}
                                        className="w-full accent-[#1a1a1a]"
                                    />
                                </div>
                                <div>
                                    <div className="flex justify-between items-center mb-1">
                                        <label className="text-[13px] text-[#666]">音调</label>
                                        <span className="text-[12px] text-[#999]">{mmConfig.pitch}</span>
                                    </div>
                                    <input type="range" min="-12" max="12" step="1" value={mmConfig.pitch}
                                        onChange={e => setMmConfig({ ...mmConfig, pitch: parseInt(e.target.value) })}
                                        className="w-full accent-[#1a1a1a]"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Custom Proxy */}
                        <div>
                            <div className="text-[11px] text-[#999] uppercase tracking-wider mb-2" style={{ fontWeight: 500 }}>中转代理</div>
                            <input
                                type="text"
                                value={mmConfig.proxyUrl}
                                onChange={e => setMmConfig({ ...mmConfig, proxyUrl: e.target.value })}
                                placeholder="留空即可（默认直连 MiniMax）"
                                className="w-full px-3 py-2 border rounded-xl text-[13px] bg-[#fafafa] focus:outline-none focus:ring-1 focus:ring-[#1a1a1a] font-mono"
                            />
                            <p className="text-[10px] text-[#bbb] mt-1">留空时优先直连 api.minimax.chat（国内可用），失败后自动回退 Vercel 代理。如需自建反代可填入地址</p>
                            {mmConfig.proxyUrl && (
                                <button
                                    type="button"
                                    className="text-[10px] mt-1.5 px-2 py-0.5 rounded-full bg-red-50 text-red-500 hover:bg-red-100 transition-colors"
                                    onClick={() => setMmConfig({ ...mmConfig, proxyUrl: "" })}
                                >
                                    清空
                                </button>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* TTS Presets — collapsible */}
            <div className="bg-white rounded-2xl overflow-hidden" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                <button
                    onClick={() => setMmPresetsOpen(!mmPresetsOpen)}
                    className="w-full px-4 py-3.5 flex items-center justify-between active:bg-gray-50 transition-colors"
                >
                    <div className="flex items-center gap-2">
                        <Volume2 size={16} className="text-[#999]" />
                        <span className="text-[14px] text-[#1a1a1a]" style={{ fontWeight: 500 }}>语音预设</span>
                        <span className="text-[11px] text-[#bbb]">{mmPresets.length} 个预设</span>
                    </div>
                    <ChevronDown size={18} className={cn("text-[#999] transition-transform", mmPresetsOpen && "rotate-180")} />
                </button>

                {mmPresetsOpen && (
                    <div className="px-4 pb-4 space-y-3 border-t border-gray-100 pt-3">
                        <div className="flex items-center justify-between">
                            <div className="text-[11px] text-[#999]">可在聊天详情绑定到角色</div>
                            <button
                                onClick={() => {
                                    const name = prompt("预设名称：", `预设 ${mmPresets.length + 1}`);
                                    if (!name) return;
                                    const voiceName = MINIMAX_VOICE_PRESETS.find(v => v.id === mmConfig.defaultVoiceId)?.name;
                                    const newPreset: MiniMaxTTSPreset = {
                                        id: Date.now().toString(),
                                        name,
                                        voiceId: mmConfig.defaultVoiceId,
                                        model: mmConfig.model,
                                        speed: mmConfig.speed,
                                        vol: mmConfig.vol,
                                        pitch: mmConfig.pitch,
                                    };
                                    setMmPresets(prev => [...prev, newPreset]);
                                }}
                                className="flex items-center gap-1 px-2.5 py-1.5 bg-[#1a1a1a] text-white rounded-lg text-[12px] active:scale-95 transition-transform"
                            >
                                <Plus size={12} /> 保存当前为预设
                            </button>
                        </div>
                        {mmPresets.length === 0 ? (
                            <p className="text-[12px] text-gray-400 text-center py-3">暂无预设，点击上方按钮保存当前配置</p>
                        ) : (
                            <div className="space-y-2">
                                {mmPresets.map(preset => (
                                    <div key={preset.id} className="flex items-center gap-2 bg-gray-50 rounded-xl p-3">
                                        <button
                                            onClick={() => {
                                                // Load preset into current config
                                                setMmConfig(prev => ({
                                                    ...prev,
                                                    defaultVoiceId: preset.voiceId || prev.defaultVoiceId,
                                                    model: preset.model || prev.model,
                                                    speed: preset.speed ?? prev.speed,
                                                    vol: preset.vol ?? prev.vol,
                                                    pitch: preset.pitch ?? prev.pitch,
                                                }));
                                            }}
                                            className="flex-1 text-left min-w-0"
                                        >
                                            <div className="text-[14px] text-[#1a1a1a] truncate" style={{ fontWeight: 500 }}>{preset.name}</div>
                                            <div className="text-[11px] text-[#999] truncate mt-0.5">
                                                {MINIMAX_VOICE_PRESETS.find(v => v.id === preset.voiceId)?.name || preset.voiceId}
                                                {preset.model ? ` · ${preset.model}` : ""}
                                                {preset.speed != null && preset.speed !== 1.0 ? ` · ${preset.speed}x` : ""}
                                            </div>
                                        </button>
                                        <button
                                            onClick={() => {
                                                setMmEditingPresetId(preset.id);
                                                setMmPresetDraft({ ...preset });
                                            }}
                                            className="p-1.5 rounded-lg hover:bg-gray-200 transition-colors text-gray-400 shrink-0"
                                        >
                                            <Edit2 size={14} />
                                        </button>
                                        <button
                                            onClick={() => setMmPresets(prev => prev.filter(p => p.id !== preset.id))}
                                            className="p-1.5 rounded-lg hover:bg-red-50 transition-colors text-red-400 shrink-0"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Preset Edit Modal */}
                        <AnimatePresence>
                            {mmEditingPresetId && (
                                <motion.div
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: 10 }}
                                    className="bg-white rounded-2xl p-4 space-y-3 border border-gray-200 shadow-lg"
                                >
                                    <div className="flex items-center justify-between mb-2">
                                        <h3 className="text-[15px] text-[#1a1a1a]" style={{ fontWeight: 700 }}>编辑预设</h3>
                                        <button onClick={() => setMmEditingPresetId(null)} className="p-1.5 rounded-full hover:bg-[#f5f5f5]">
                                            <X size={18} className="text-[#999]" />
                                        </button>
                                    </div>

                                    <div>
                                        <label className="text-[12px] text-[#666] mb-1 block">名称</label>
                                        <input
                                            type="text"
                                            value={mmPresetDraft.name || ""}
                                            onChange={e => setMmPresetDraft(d => ({ ...d, name: e.target.value }))}
                                            className="w-full px-3 py-2 border rounded-xl text-[13px] bg-[#fafafa] focus:outline-none focus:ring-1 focus:ring-[#1a1a1a]"
                                        />
                                    </div>

                                    <div>
                                        <label className="text-[12px] text-[#666] mb-1 block">音色</label>
                                        <div className="flex flex-wrap gap-1.5">
                                            {MINIMAX_VOICE_PRESETS.slice(0, 10).map(v => (
                                                <button
                                                    key={v.id}
                                                    onClick={() => setMmPresetDraft(d => ({ ...d, voiceId: v.id }))}
                                                    className={cn(
                                                        "px-2 py-1 rounded-lg text-[11px] transition-all border",
                                                        mmPresetDraft.voiceId === v.id
                                                            ? "bg-[#1a1a1a] text-white border-[#1a1a1a]"
                                                            : "bg-[#fafafa] text-[#666] border-transparent hover:border-[#ddd]"
                                                    )}
                                                >
                                                    {v.gender === "female" ? "♀" : "♂"} {v.name}
                                                </button>
                                            ))}
                                        </div>
                                        <input
                                            type="text"
                                            value={MINIMAX_VOICE_PRESETS.some(v => v.id === mmPresetDraft.voiceId) ? "" : (mmPresetDraft.voiceId || "")}
                                            onChange={e => setMmPresetDraft(d => ({ ...d, voiceId: e.target.value.trim() || "female-shaonv" }))}
                                            placeholder="自定义 voice_id"
                                            className="w-full mt-1.5 px-3 py-1.5 border rounded-xl text-[12px] bg-[#fafafa] focus:outline-none focus:ring-1 focus:ring-[#1a1a1a] font-mono"
                                        />
                                    </div>

                                    <div>
                                        <label className="text-[12px] text-[#666] mb-1 block">模型</label>
                                        <select
                                            value={mmPresetDraft.model || "speech-02-hd"}
                                            onChange={e => setMmPresetDraft(d => ({ ...d, model: e.target.value }))}
                                            className="w-full px-3 py-2 border rounded-xl text-[13px] bg-[#fafafa] focus:outline-none focus:ring-1 focus:ring-[#1a1a1a]"
                                        >
                                            <option value="speech-02-hd">speech-02-hd (高清)</option>
                                            <option value="speech-02">speech-02 (标准)</option>
                                            <option value="speech-01-hd">speech-01-hd (V1高清)</option>
                                            <option value="speech-01">speech-01 (V1标准)</option>
                                        </select>
                                    </div>

                                    <div className="grid grid-cols-3 gap-2">
                                        <div>
                                            <label className="text-[11px] text-[#666] block mb-0.5">语速</label>
                                            <input type="number" step="0.1" min="0.5" max="2.0"
                                                value={mmPresetDraft.speed ?? 1.0}
                                                onChange={e => setMmPresetDraft(d => ({ ...d, speed: parseFloat(e.target.value) || 1.0 }))}
                                                className="w-full px-2 py-1.5 border rounded-lg text-[12px] bg-[#fafafa] focus:outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-[11px] text-[#666] block mb-0.5">音量</label>
                                            <input type="number" step="0.1" min="0.1" max="2.0"
                                                value={mmPresetDraft.vol ?? 1.0}
                                                onChange={e => setMmPresetDraft(d => ({ ...d, vol: parseFloat(e.target.value) || 1.0 }))}
                                                className="w-full px-2 py-1.5 border rounded-lg text-[12px] bg-[#fafafa] focus:outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-[11px] text-[#666] block mb-0.5">音调</label>
                                            <input type="number" step="1" min="-12" max="12"
                                                value={mmPresetDraft.pitch ?? 0}
                                                onChange={e => setMmPresetDraft(d => ({ ...d, pitch: parseInt(e.target.value) || 0 }))}
                                                className="w-full px-2 py-1.5 border rounded-lg text-[12px] bg-[#fafafa] focus:outline-none"
                                            />
                                        </div>
                                    </div>

                                    <button
                                        onClick={() => {
                                            if (!mmPresetDraft.name?.trim()) return;
                                            const preset: MiniMaxTTSPreset = {
                                                id: mmEditingPresetId!,
                                                name: mmPresetDraft.name!.trim(),
                                                voiceId: mmPresetDraft.voiceId || "female-shaonv",
                                                model: mmPresetDraft.model,
                                                speed: mmPresetDraft.speed,
                                                vol: mmPresetDraft.vol,
                                                pitch: mmPresetDraft.pitch,
                                            };
                                            setMmPresets(prev => {
                                                const idx = prev.findIndex(p => p.id === preset.id);
                                                if (idx >= 0) {
                                                    const next = [...prev];
                                                    next[idx] = preset;
                                                    return next;
                                                }
                                                return [...prev, preset];
                                            });
                                            setMmEditingPresetId(null);
                                        }}
                                        className="w-full py-2.5 bg-[#1a1a1a] text-white rounded-xl text-[14px] active:scale-[0.98] transition-transform"
                                        style={{ fontWeight: 600 }}
                                    >
                                        保存
                                    </button>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>
                )}
            </div>

            {/* Help — simplified */}
            <div className="bg-white rounded-2xl p-4 space-y-2" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                <div className="text-[11px] text-[#999] uppercase tracking-wider" style={{ fontWeight: 500 }}>使用说明</div>
                <div className="text-[12px] text-[#666] space-y-1.5 leading-relaxed">
                    <p>• 开启后，AI 发送的<span className="text-[#1a1a1a]" style={{ fontWeight: 600 }}>语音消息</span>自动合成真实语音</p>
                    <p>• <span className="text-[#1a1a1a]" style={{ fontWeight: 600 }}>语音/视频通话</span>中 AI 回复也会自动朗读</p>
                    <p>• 可在每个角色设置中指定<span className="text-[#1a1a1a]" style={{ fontWeight: 600 }}>专属音色</span>或绑定<span className="text-[#1a1a1a]" style={{ fontWeight: 600 }}>语音预设</span></p>
                    <p>• 代理留空即可，系统通过 Vercel 代理转发请求</p>
                    <p>• 未接入 MiniMax 时，一切功能与之前完全相同</p>
                </div>
            </div>

            <div className="h-8" />
        </div>
    </div>
  );

  // --- NovelAI Settings View ---
  const renderNovelAISettings = () => (
    <div className="flex flex-col h-full bg-[#f5f5f5]">
        <div className="h-14 px-4 flex items-center justify-between sticky top-0 z-10 bg-white/70 backdrop-blur-xl" style={{ borderBottom: "1px solid rgba(0,0,0,0.06)" }}>
            <button onClick={() => setView('main')} className="p-2 -ml-2 rounded-full hover:bg-black/5 text-[#1a1a1a] flex items-center gap-1">
                <ChevronLeft size={24} />
                <span className="text-[17px]">设置</span>
            </button>
            <span className="text-[18px] text-[#1a1a1a]" style={{ fontWeight: 700 }}>NovelAI 生图</span>
            <button onClick={handleSaveNaiConfig} className="px-4 py-1.5 bg-black text-white rounded-full text-sm font-semibold active:scale-95 transition-transform">
                保存
            </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-4 pb-24">
            {/* Enable Toggle */}
            <div className="bg-white rounded-2xl p-4 flex items-center justify-between" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                <div>
                    <div className="text-[15px] text-[#1a1a1a]" style={{ fontWeight: 500 }}>启用 NovelAI 生图</div>
                    <div className="text-[11px] text-[#999]">AI 回复中的 [IMAGE] 标签将自动生成图片</div>
                </div>
                <div 
                    onClick={() => setNaiConfig(c => ({...c, enabled: !c.enabled}))}
                    className={cn("w-12 h-7 rounded-full transition-colors relative cursor-pointer", naiConfig.enabled ? "bg-[#1a1a1a]" : "bg-gray-200")}
                >
                    <div className={cn("w-6 h-6 bg-white rounded-full shadow-sm absolute top-0.5 transition-all", naiConfig.enabled ? "left-[22px]" : "left-0.5")} />
                </div>
            </div>

            {/* API Key */}
            <div className="bg-white rounded-2xl p-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                <div className="mb-2 flex items-center justify-between">
                    <label className="text-xs text-[#999] uppercase tracking-wider" style={{ fontWeight: 700 }}>API Key</label>
                    <button onClick={() => setNaiShowKey(!naiShowKey)} className="text-[10px] text-[#1a1a1a]" style={{ fontWeight: 600 }}>
                        {naiShowKey ? "隐藏" : "显示"}
                    </button>
                </div>
                <input 
                    type={naiShowKey ? "text" : "password"} 
                    value={naiConfig.apiKey} 
                    onChange={(e) => setNaiConfig(c => ({...c, apiKey: e.target.value}))}
                    placeholder="pst-..."
                    className="w-full text-[16px] p-2 bg-gray-50 rounded-lg outline-none focus:bg-white focus:ring-2 focus:ring-black/5 transition-all font-mono"
                />
                <p className="text-[10px] text-gray-400 mt-2">在 novelai.net 账户设置中获取</p>
            </div>

            {/* CORS Proxy URL */}
            <div className="bg-white rounded-2xl p-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                <label className="text-xs text-[#999] uppercase tracking-wider mb-2 block" style={{ fontWeight: 700 }}>CORS 代理地址</label>
                <input 
                    type="text" 
                    value={naiConfig.proxyUrl || ""} 
                    onChange={(e) => setNaiConfig(c => ({...c, proxyUrl: e.target.value}))}
                    placeholder="https://your-proxy.example.com"
                    className="w-full text-[16px] p-2 bg-gray-50 rounded-lg outline-none focus:bg-white focus:ring-2 focus:ring-black/5 transition-all font-mono"
                />
                <p className="text-[10px] text-gray-400 mt-2">可选。如果直连 NovelAI 出现 "Failed to fetch" 网络错误，可配置反向代理地址绕过 CORS 限制。留空则直连 image.novelai.net</p>
            </div>

            {/* Model */}
            <div className="bg-white rounded-2xl p-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                <label className="text-xs text-[#999] uppercase tracking-wider mb-2 block" style={{ fontWeight: 700 }}>模型</label>
                <select 
                    value={naiConfig.model} 
                    onChange={(e) => setNaiConfig(c => ({...c, model: e.target.value}))}
                    className="w-full text-[15px] p-2 bg-gray-50 rounded-lg outline-none focus:bg-white focus:ring-2 focus:ring-black/5 transition-all appearance-none"
                >
                    {NOVELAI_MODELS.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
            </div>

            {/* Resolution */}
            <div className="bg-white rounded-2xl p-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                <label className="text-xs text-[#999] uppercase tracking-wider mb-2 block" style={{ fontWeight: 700 }}>分辨率</label>
                <select 
                    value={naiConfig.resolution} 
                    onChange={(e) => setNaiConfig(c => ({...c, resolution: e.target.value}))}
                    className="w-full text-[15px] p-2 bg-gray-50 rounded-lg outline-none focus:bg-white focus:ring-2 focus:ring-black/5 transition-all appearance-none"
                >
                    {NOVELAI_RESOLUTIONS.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
            </div>

            {/* Sampler */}
            <div className="bg-white rounded-2xl p-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                <label className="text-xs text-[#999] uppercase tracking-wider mb-2 block" style={{ fontWeight: 700 }}>采样器</label>
                <select 
                    value={naiConfig.sampler} 
                    onChange={(e) => setNaiConfig(c => ({...c, sampler: e.target.value}))}
                    className="w-full text-[15px] p-2 bg-gray-50 rounded-lg outline-none focus:bg-white focus:ring-2 focus:ring-black/5 transition-all appearance-none"
                >
                    {NOVELAI_SAMPLERS.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
            </div>

            {/* Steps */}
            <div className="bg-white rounded-2xl p-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                <div className="mb-2 flex justify-between">
                    <label className="text-xs text-[#999] uppercase tracking-wider" style={{ fontWeight: 700 }}>步数 (Steps)</label>
                    <span className="text-xs text-[#1a1a1a]" style={{ fontWeight: 500 }}>{naiConfig.steps}</span>
                </div>
                <input type="range" min="10" max="50" step="1" value={naiConfig.steps} onChange={(e) => setNaiConfig(c => ({...c, steps: parseInt(e.target.value)}))} className="w-full accent-black" />
            </div>

            {/* CFG Scale */}
            <div className="bg-white rounded-2xl p-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                <div className="mb-2 flex justify-between">
                    <label className="text-xs text-[#999] uppercase tracking-wider" style={{ fontWeight: 700 }}>引导强度 (CFG)</label>
                    <span className="text-xs text-[#1a1a1a]" style={{ fontWeight: 500 }}>{naiConfig.cfgScale.toFixed(1)}</span>
                </div>
                <input type="range" min="1" max="15" step="0.5" value={naiConfig.cfgScale} onChange={(e) => setNaiConfig(c => ({...c, cfgScale: parseFloat(e.target.value)}))} className="w-full accent-black" />
            </div>

            {/* Seed */}
            <div className="bg-white rounded-2xl p-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                <div className="mb-2 flex justify-between">
                    <label className="text-xs text-[#999] uppercase tracking-wider" style={{ fontWeight: 700 }}>种子 (Seed)</label>
                    <span className="text-xs text-[#1a1a1a]" style={{ fontWeight: 500 }}>{naiConfig.seed === -1 ? "随机" : naiConfig.seed}</span>
                </div>
                <div className="flex items-center gap-2">
                    <input 
                        type="number" 
                        value={naiConfig.seed === -1 ? "" : naiConfig.seed} 
                        onChange={(e) => {
                            const val = e.target.value;
                            if (val === "" || val === "-") {
                                setNaiConfig(c => ({...c, seed: -1}));
                            } else {
                                setNaiConfig(c => ({...c, seed: Math.max(0, parseInt(val) || 0)}));
                            }
                        }}
                        placeholder="留空 = 随机"
                        className="flex-1 text-[14px] p-2 bg-gray-50 rounded-lg outline-none focus:bg-white focus:ring-2 focus:ring-black/5 transition-all"
                    />
                    <button 
                        onClick={() => setNaiConfig(c => ({...c, seed: -1}))}
                        className="px-3 py-2 text-[12px] bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                    >
                        随机
                    </button>
                </div>
                <p className="text-[10px] text-gray-400 mt-1">固定种子可复现相同图片，留空则每次随机</p>
            </div>

            {/* SMEA — V4 models do not support SMEA */}
            {(() => { const v4 = isV4Model(naiConfig.model); const smeaOn = !v4 && naiConfig.smea; return (
            <div className={cn("bg-white rounded-2xl p-4 flex items-center justify-between", v4 && "opacity-50")} style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                <div>
                    <div className="text-[15px] text-[#1a1a1a]" style={{ fontWeight: 500 }}>SMEA</div>
                    <div className="text-[11px] text-gray-400">{v4 ? "V4 模型不支持 SMEA" : "增强大分辨率图片质量"}</div>
                </div>
                <div 
                    onClick={() => { if (!v4) setNaiConfig(c => ({...c, smea: !c.smea})); }}
                    className={cn("w-12 h-7 rounded-full transition-colors relative", v4 ? "cursor-not-allowed bg-gray-200" : "cursor-pointer", smeaOn ? "bg-[#1a1a1a]" : "bg-gray-200")}
                >
                    <div className={cn("w-6 h-6 bg-white rounded-full shadow-sm absolute top-0.5 transition-all", smeaOn ? "left-[22px]" : "left-0.5")} />
                </div>
            </div>
            ); })()}

            {/* Prompt Presets */}
            <div className="bg-white rounded-2xl p-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                <div className="flex items-center justify-between mb-3">
                    <label className="text-xs text-[#999] uppercase tracking-wider" style={{ fontWeight: 700 }}>提示词预设</label>
                    <button
                        onClick={() => {
                            const id = `preset_${Date.now()}`;
                            setPresetDraft({
                                id, name: '',
                                positivePrompt: naiConfig.positivePrompt,
                                negativePrompt: naiConfig.negativePrompt,
                                model: naiConfig.model,
                                resolution: naiConfig.resolution,
                                sampler: naiConfig.sampler,
                                steps: naiConfig.steps,
                                cfgScale: naiConfig.cfgScale,
                                smea: naiConfig.smea,
                            });
                            setEditingPresetId(id);
                        }}
                        className="text-[12px] text-white bg-black rounded-full px-3 py-1 active:scale-95 transition-transform flex items-center gap-1"
                    >
                        <Plus size={12} /> 保存当前为预设
                    </button>
                </div>
                {naiPromptPresets.length === 0 ? (
                    <p className="text-[12px] text-gray-400 text-center py-3">暂无预设，点击上方按钮保存当前配置</p>
                ) : (
                    <div className="space-y-2">
                        {naiPromptPresets.map(preset => (
                            <div key={preset.id} className="flex items-center gap-2 bg-gray-50 rounded-xl p-3">
                                <button
                                    onClick={() => {
                                        setNaiConfig(c => ({
                                            ...c,
                                            positivePrompt: preset.positivePrompt,
                                            negativePrompt: preset.negativePrompt,
                                            ...(preset.model ? { model: preset.model } : {}),
                                            ...(preset.resolution ? { resolution: preset.resolution } : {}),
                                            ...(preset.sampler ? { sampler: preset.sampler } : {}),
                                            ...(preset.steps != null ? { steps: preset.steps } : {}),
                                            ...(preset.cfgScale != null ? { cfgScale: preset.cfgScale } : {}),
                                            ...(preset.smea != null ? { smea: preset.smea } : {}),
                                        }));
                                        setNaiTestResult(`已加载预设「${preset.name}」`);
                                        setNaiTestStatus('idle');
                                        setTimeout(() => setNaiTestResult(''), 2000);
                                    }}
                                    className="flex-1 text-left min-w-0"
                                >
                                    <div className="text-[14px] font-medium text-gray-900 truncate">{preset.name || '未命名'}</div>
                                    <div className="text-[11px] text-gray-400 truncate mt-0.5">{preset.positivePrompt.substring(0, 60)}{preset.positivePrompt.length > 60 ? '...' : ''}</div>
                                </button>
                                <button
                                    onClick={() => {
                                        setPresetDraft({ ...preset });
                                        setEditingPresetId(preset.id);
                                    }}
                                    className="p-1.5 rounded-lg hover:bg-gray-200 transition-colors text-gray-500 shrink-0"
                                >
                                    <Edit2 size={14} />
                                </button>
                                <button
                                    onClick={() => setNaiPromptPresets(prev => prev.filter(p => p.id !== preset.id))}
                                    className="p-1.5 rounded-lg hover:bg-red-50 transition-colors text-red-400 shrink-0"
                                >
                                    <Trash2 size={14} />
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Preset Edit Modal */}
            <AnimatePresence>
                {editingPresetId && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-end sm:items-center justify-center"
                        onClick={() => setEditingPresetId(null)}
                    >
                        <motion.div
                            initial={{ y: 100, opacity: 0 }}
                            animate={{ y: 0, opacity: 1 }}
                            exit={{ y: 100, opacity: 0 }}
                            transition={{ type: "spring", damping: 25, stiffness: 300 }}
                            className="bg-white rounded-t-3xl sm:rounded-3xl w-full sm:max-w-md max-h-[85vh] overflow-y-auto p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
                            onClick={e => e.stopPropagation()}
                        >
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="text-[17px] text-[#1a1a1a]" style={{ fontWeight: 700 }}>
                                    {naiPromptPresets.some(p => p.id === editingPresetId) ? '编辑预设' : '新建预设'}
                                </h3>
                                <button onClick={() => setEditingPresetId(null)} className="p-1.5 rounded-full hover:bg-[#f5f5f5]">
                                    <X size={20} className="text-[#999]" />
                                </button>
                            </div>
                            <div className="space-y-3">
                                <div>
                                    <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1 block">预设名称</label>
                                    <input
                                        type="text"
                                        value={presetDraft.name || ''}
                                        onChange={e => setPresetDraft(d => ({ ...d, name: e.target.value }))}
                                        placeholder="如：写实风格、二次元、赛博朋克..."
                                        className="w-full text-[14px] p-2.5 bg-gray-50 rounded-xl outline-none focus:ring-2 focus:ring-black/10"
                                    />
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1 block">正向提示词</label>
                                    <textarea
                                        value={presetDraft.positivePrompt || ''}
                                        onChange={e => setPresetDraft(d => ({ ...d, positivePrompt: e.target.value }))}
                                        rows={3}
                                        className="w-full text-[14px] p-2.5 bg-gray-50 rounded-xl outline-none focus:ring-2 focus:ring-black/10 resize-none"
                                    />
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1 block">反向提示词</label>
                                    <textarea
                                        value={presetDraft.negativePrompt || ''}
                                        onChange={e => setPresetDraft(d => ({ ...d, negativePrompt: e.target.value }))}
                                        rows={3}
                                        className="w-full text-[14px] p-2.5 bg-gray-50 rounded-xl outline-none focus:ring-2 focus:ring-black/10 resize-none"
                                    />
                                </div>
                                {/* Include params toggle */}
                                <div className="bg-gray-50 rounded-xl p-3">
                                    <p className="text-[11px] text-gray-400 mb-2">同时保存的参数（加载预设时一并恢复）</p>
                                    <div className="flex flex-wrap gap-1.5">
                                        {[
                                            { key: 'model', label: `模型: ${NOVELAI_MODELS.find(m => m.id === presetDraft.model)?.name?.replace('NAI Diffusion ', '') || '—'}` },
                                            { key: 'resolution', label: `分辨率: ${presetDraft.resolution || '—'}` },
                                            { key: 'sampler', label: `采样器: ${NOVELAI_SAMPLERS.find(s => s.id === presetDraft.sampler)?.name || '—'}` },
                                            { key: 'steps', label: `步数: ${presetDraft.steps ?? '—'}` },
                                            { key: 'cfgScale', label: `CFG: ${presetDraft.cfgScale ?? '—'}` },
                                        ].map(item => (
                                            <button
                                                key={item.key}
                                                onClick={() => setPresetDraft(d => {
                                                    const next = { ...d };
                                                    if ((next as any)[item.key] != null) {
                                                        delete (next as any)[item.key];
                                                    } else {
                                                        (next as any)[item.key] = (naiConfig as any)[item.key];
                                                    }
                                                    return next;
                                                })}
                                                className={cn(
                                                    "text-[11px] px-2 py-1 rounded-lg transition-colors",
                                                    (presetDraft as any)[item.key] != null
                                                        ? "bg-black text-white"
                                                        : "bg-white text-gray-500 border border-gray-200"
                                                )}
                                            >
                                                {item.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                            <button
                                onClick={() => {
                                    if (!presetDraft.name?.trim()) {
                                        alert('请输入预设名称');
                                        return;
                                    }
                                    const preset: NaiPromptPreset = {
                                        id: presetDraft.id || `preset_${Date.now()}`,
                                        name: presetDraft.name.trim(),
                                        positivePrompt: presetDraft.positivePrompt || '',
                                        negativePrompt: presetDraft.negativePrompt || '',
                                        ...(presetDraft.model ? { model: presetDraft.model } : {}),
                                        ...(presetDraft.resolution ? { resolution: presetDraft.resolution } : {}),
                                        ...(presetDraft.sampler ? { sampler: presetDraft.sampler } : {}),
                                        ...(presetDraft.steps != null ? { steps: presetDraft.steps } : {}),
                                        ...(presetDraft.cfgScale != null ? { cfgScale: presetDraft.cfgScale } : {}),
                                        ...(presetDraft.smea != null ? { smea: presetDraft.smea } : {}),
                                    };
                                    setNaiPromptPresets(prev => {
                                        const idx = prev.findIndex(p => p.id === preset.id);
                                        if (idx >= 0) {
                                            const next = [...prev];
                                            next[idx] = preset;
                                            return next;
                                        }
                                        return [...prev, preset];
                                    });
                                    setEditingPresetId(null);
                                    setNaiTestResult(`预设「${preset.name}」已保存`);
                                    setNaiTestStatus('idle');
                                    setTimeout(() => setNaiTestResult(''), 2000);
                                }}
                                className="w-full mt-4 py-3 bg-black text-white rounded-xl font-semibold active:scale-[0.98] transition-transform"
                            >
                                保存预设
                            </button>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Positive Prompt */}
            <div className="bg-white rounded-2xl p-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                <label className="text-xs text-[#999] uppercase tracking-wider mb-2 block" style={{ fontWeight: 700 }}>正向提示词 (全局)</label>
                <textarea 
                    value={naiConfig.positivePrompt}
                    onChange={(e) => setNaiConfig(c => ({...c, positivePrompt: e.target.value}))}
                    rows={2}
                    className="w-full text-[14px] p-2 bg-gray-50 rounded-lg outline-none focus:bg-white focus:ring-2 focus:ring-black/5 transition-all resize-none"
                />
                <p className="text-[10px] text-gray-400 mt-1">全局画质/风格标签，自动添加到每次生图的提示词开头</p>
            </div>

            {/* Negative Prompt */}
            <div className="bg-white rounded-2xl p-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                <label className="text-xs text-[#999] uppercase tracking-wider mb-2 block" style={{ fontWeight: 700 }}>反向提示词</label>
                <textarea 
                    value={naiConfig.negativePrompt}
                    onChange={(e) => setNaiConfig(c => ({...c, negativePrompt: e.target.value}))}
                    rows={3}
                    className="w-full text-[14px] p-2 bg-gray-50 rounded-lg outline-none focus:bg-white focus:ring-2 focus:ring-black/5 transition-all resize-none"
                />
                <p className="text-[10px] text-gray-400 mt-1">用于排除不想出现的元素</p>
            </div>

            {/* Test Button */}
            <div className="bg-white rounded-2xl p-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                <button 
                    onClick={handleTestNai}
                    disabled={naiTestStatus === 'testing' || !naiConfig.apiKey}
                    className="w-full py-3 bg-black text-white rounded-xl font-semibold disabled:opacity-40 active:scale-[0.98] transition-transform flex items-center justify-center gap-2"
                >
                    {naiTestStatus === 'testing' ? (
                        <><RefreshCw size={16} className="animate-spin" /> 生成中...</>
                    ) : (
                        <><ImageIcon size={16} /> 测试生图</>
                    )}
                </button>
                {naiTestResult && (
                    <div className={cn(
                        "mt-3 text-[13px] text-center p-2 rounded-lg",
                        naiTestStatus === 'success' ? "bg-green-50 text-green-600" : 
                        naiTestStatus === 'error' ? "bg-red-50 text-red-600" : "bg-gray-50 text-gray-600"
                    )}>
                        {naiTestResult}
                    </div>
                )}
                {naiPreviewImage && (
                    <div className="mt-4">
                        <div className="rounded-xl overflow-hidden border border-gray-200 bg-gray-50">
                            <img src={naiPreviewImage} alt="NovelAI 测试生成" className="w-full h-auto" />
                        </div>
                        <button
                            onClick={() => {
                                const link = document.createElement('a');
                                link.href = naiPreviewImage;
                                link.download = `novelai_test_${Date.now()}.png`;
                                document.body.appendChild(link);
                                link.click();
                                document.body.removeChild(link);
                            }}
                            className="mt-3 w-full py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl font-medium text-[14px] active:scale-[0.98] transition-all flex items-center justify-center gap-2"
                        >
                            <Download size={16} /> 保存图片
                        </button>
                    </div>
                )}
            </div>
        </div>
    </div>
  );

  // ═══════════════════════════════════════════════
  // ─── System Notification Permission ──────────
  // ═══════════════════════════════════════════════
  const [sysNotifPermission, setSysNotifPermission] = useState<NotificationPermission | 'unsupported'>(() => getNotificationPermission());
  const [sysNotifToggle, setSysNotifToggle] = useState<boolean>(() => isSystemNotifEnabled());

  const handleRequestNotifPermission = async () => {
    const result = await requestNotificationPermission();
    setSysNotifPermission(result);
    if (result === 'granted') {
      setSysNotifToggle(true);
      setSystemNotifEnabled(true);
    }
  };

  const handleToggleSysNotif = (enabled: boolean) => {
    setSysNotifToggle(enabled);
    setSystemNotifEnabled(enabled);
  };

  const [testNotifResult, setTestNotifResult] = useState<string | null>(null);
  const [testNotifLoading, setTestNotifLoading] = useState(false);
  const handleTestNotif = async () => {
    setTestNotifLoading(true);
    setTestNotifResult(null);
    const result = await sendTestNotification();
    setTestNotifResult(result);
    setTestNotifLoading(false);
    setTimeout(() => setTestNotifResult(null), 8000);
  };

  // --- Delayed background notification test ---
  const [bgTestCountdown, setBgTestCountdown] = useState<number | null>(null);
  const bgTestCancelRef = useRef<(() => void) | null>(null);

  const handleBgTest = () => {
    if (bgTestCountdown !== null) {
      // Already running — cancel
      bgTestCancelRef.current?.();
      bgTestCancelRef.current = null;
      setBgTestCountdown(null);
      setTestNotifResult('已取消');
      setTimeout(() => setTestNotifResult(null), 3000);
      return;
    }
    setTestNotifResult(null);
    const { cancel, resultPromise } = sendDelayedBackgroundTest(15, (remaining) => {
      setBgTestCountdown(remaining);
    });
    bgTestCancelRef.current = cancel;
    resultPromise.then((result) => {
      setBgTestCountdown(null);
      bgTestCancelRef.current = null;
      setTestNotifResult(result);
      setTimeout(() => setTestNotifResult(null), 10000);
    });
  };

  // ═══════════════════════════════════════════════
  // ─── Ringtone Settings View ──────────────────
  // ═══════════════════════════════════════════════
  const [rtSettings, setRtSettings] = useState<RingtoneSettings>(() => loadRingtoneSettings());
  const [playingPreview, setPlayingPreview] = useState<string | null>(null);
  const [inChatSound, setInChatSound] = useState<boolean>(() => isInChatSoundEnabled());
  const [customRingtones, setCustomRingtones] = useState<CustomRingtone[]>([]);
  const [rtUploadCategory, setRtUploadCategory] = useState<SoundCategory>("message");
  const [rtUploadError, setRtUploadError] = useState<string | null>(null);
  const [rtUploading, setRtUploading] = useState(false);
  const [showCustomManager, setShowCustomManager] = useState(false);
  const rtFileRef = useRef<HTMLInputElement>(null);

  // Load custom ringtones on mount
  useEffect(() => {
    if (view === 'ringtones') {
      loadCustomRingtones().then(setCustomRingtones);
    }
  }, [view]);

  const handleRtChange = (key: keyof Omit<RingtoneSettings, 'perCharacter'>, val: string) => {
    const next = { ...rtSettings, [key]: val };
    setRtSettings(next);
    saveRingtoneSettings(next);
  };

  const handlePreview = (soundId: string, cat: SoundCategory) => {
    if (playingPreview === soundId) {
      stopCurrentSound();
      setPlayingPreview(null);
      return;
    }
    stopCurrentSound();
    setPlayingPreview(soundId);
    if (soundId.startsWith("custom_")) {
      playCustomRingtone(soundId, cat);
    } else {
      previewSound(soundId, cat);
    }
    setTimeout(() => setPlayingPreview(null), 3000);
  };

  const handleCustomUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRtUploadError(null);
    setRtUploading(true);
    try {
      const result = await uploadCustomRingtone(file, rtUploadCategory);
      if (typeof result === "string") {
        setRtUploadError(result);
      } else {
        setCustomRingtones(await loadCustomRingtones());
        setRtUploadError(null);
      }
    } catch (err) {
      setRtUploadError("上传失败，请重试");
    }
    setRtUploading(false);
    // Reset file input
    if (rtFileRef.current) rtFileRef.current.value = "";
  };

  const handleDeleteCustom = async (id: string) => {
    stopCurrentSound();
    await deleteCustomRingtone(id);
    setCustomRingtones(await loadCustomRingtones());
    // Reload settings in case references were cleaned
    setRtSettings(loadRingtoneSettings());
  };

  const renderSoundPicker = (
    label: string,
    icon: React.ReactNode,
    presets: Array<{ id: string; name: string; nameEn: string }>,
    currentId: string,
    category: SoundCategory,
    onChange: (id: string) => void,
  ) => {
    const customForCat = customRingtones.filter(r => r.category === category);
    return (
    <div className="bg-white rounded-2xl p-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
      <div className="flex items-center gap-2 mb-3">
        <div className="w-7 h-7 rounded-full bg-[#1a1a1a] text-white flex items-center justify-center shrink-0">
          {icon}
        </div>
        <span className="text-[14px] text-[#1a1a1a]" style={{ fontWeight: 600 }}>{label}</span>
      </div>
      <div className="space-y-1">
        {presets.map(p => (
          <div
            key={p.id}
            onClick={() => { onChange(p.id); handlePreview(p.id, category); }}
            className={cn(
              "flex items-center justify-between px-3 py-2.5 rounded-xl cursor-pointer transition-colors",
              currentId === p.id ? "bg-[#1a1a1a] text-white" : "bg-gray-50 hover:bg-gray-100 text-[#1a1a1a]"
            )}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[13px]" style={{ fontWeight: 500 }}>{p.name}</span>
              <span className={cn("text-[10px]", currentId === p.id ? "text-white/50" : "text-gray-400")}>{p.nameEn}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {playingPreview === p.id && (
                <div className="flex items-center gap-0.5">
                  {[1,2,3].map(i => (
                    <div key={i} className={cn("w-[2px] rounded-full animate-pulse", currentId === p.id ? "bg-white/60" : "bg-gray-400")} style={{ height: `${6 + i * 3}px`, animationDelay: `${i * 0.15}s` }} />
                  ))}
                </div>
              )}
              {currentId === p.id && <Check size={16} />}
            </div>
          </div>
        ))}
        {/* Custom ringtones for this category */}
        {customForCat.map(cr => (
          <div
            key={cr.id}
            onClick={() => { onChange(cr.id); handlePreview(cr.id, category); }}
            className={cn(
              "flex items-center justify-between px-3 py-2.5 rounded-xl cursor-pointer transition-colors",
              currentId === cr.id ? "bg-[#1a1a1a] text-white" : "bg-gray-50 hover:bg-gray-100 text-[#1a1a1a]"
            )}
          >
            <div className="flex items-center gap-2 min-w-0">
              <UploadCloud size={12} className={cn(currentId === cr.id ? "text-white/60" : "text-gray-400")} />
              <span className="text-[13px] truncate max-w-[140px]" style={{ fontWeight: 500 }}>{cr.name}</span>
              <span className={cn("text-[10px]", currentId === cr.id ? "text-white/40" : "text-gray-300")}>{formatFileSize(cr.fileSize)}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {playingPreview === cr.id && (
                <div className="flex items-center gap-0.5">
                  {[1,2,3].map(i => (
                    <div key={i} className={cn("w-[2px] rounded-full animate-pulse", currentId === cr.id ? "bg-white/60" : "bg-gray-400")} style={{ height: `${6 + i * 3}px`, animationDelay: `${i * 0.15}s` }} />
                  ))}
                </div>
              )}
              {currentId === cr.id && <Check size={16} />}
            </div>
          </div>
        ))}
      </div>
    </div>
    );
  };

  const renderRingtoneSettings = () => (
    <div className="flex flex-col h-full bg-[#f5f5f5]">
      <div className="h-14 px-4 flex items-center justify-between sticky top-0 z-10 bg-white/70 backdrop-blur-xl" style={{ borderBottom: "1px solid rgba(0,0,0,0.06)" }}>
        <button onClick={() => { stopCurrentSound(); setView('main'); }} className="p-2 -ml-2 rounded-full hover:bg-black/5 text-[#1a1a1a] flex items-center gap-1">
          <ChevronLeft size={24} />
          <span className="text-[17px]">设置</span>
        </button>
        <span className="text-[18px] text-[#1a1a1a]" style={{ fontWeight: 700 }}>提示音与铃声</span>
        <div className="w-16" />
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-4 pb-24">
        <p className="text-[11px] text-[#999] px-1">
          设置全局默认提示音。每个角色可在聊天详情页单独覆盖。
        </p>

        {renderSoundPicker(
          "消息提示音",
          <Bell size={14} />,
          MESSAGE_SOUNDS,
          rtSettings.messageSoundId,
          "message",
          (id) => handleRtChange("messageSoundId", id),
        )}

        {/* In-Chat Sound Toggle */}
        <div className="bg-white rounded-2xl p-4 flex items-center justify-between" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-full bg-[#34C759] text-white flex items-center justify-center shrink-0">
              <Volume2 size={14} />
            </div>
            <div>
              <span className="text-[14px] text-[#1a1a1a]" style={{ fontWeight: 500 }}>聊天中播放提示音</span>
              <p className="text-[11px] text-[#999] mt-0.5">在对话界面收到回复时也播放消息提示音</p>
            </div>
          </div>
          <button
            onClick={() => {
              const next = !inChatSound;
              setInChatSound(next);
              setInChatSoundEnabled(next);
            }}
            className={cn(
              "w-[46px] h-7 rounded-full transition-colors relative shrink-0",
              inChatSound ? "bg-[#34C759]" : "bg-gray-200"
            )}
          >
            <div
              className={cn(
                "absolute top-0.5 w-6 h-6 rounded-full bg-white shadow transition-all",
                inChatSound ? "left-[22px]" : "left-0.5"
              )}
            />
          </button>
        </div>

        {renderSoundPicker(
          "语音来电铃声",
          <Phone size={14} />,
          VOICE_CALL_RINGTONES,
          rtSettings.voiceCallRingtoneId,
          "voiceCall",
          (id) => handleRtChange("voiceCallRingtoneId", id),
        )}

        {renderSoundPicker(
          "视频来电铃声",
          <Video size={14} />,
          VIDEO_CALL_RINGTONES,
          rtSettings.videoCallRingtoneId,
          "videoCall",
          (id) => handleRtChange("videoCallRingtoneId", id),
        )}

        {renderSoundPicker(
          "去电提示音",
          <PhoneOutgoing size={14} />,
          OUTGOING_CALL_TONES,
          rtSettings.outgoingCallToneId,
          "outgoing",
          (id) => handleRtChange("outgoingCallToneId", id),
        )}

        {/* Custom Ringtone Upload & Management */}
        <div className="bg-white rounded-2xl p-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-[#1a1a1a] text-white flex items-center justify-center shrink-0">
                <UploadCloud size={14} />
              </div>
              <span className="text-[14px] text-[#1a1a1a]" style={{ fontWeight: 600 }}>自定义铃声</span>
              <span className="text-[10px] text-gray-400">({customRingtones.length}/20)</span>
            </div>
            {customRingtones.length > 0 && (
              <button
                onClick={() => setShowCustomManager(!showCustomManager)}
                className="text-[12px] text-gray-400 hover:text-gray-600 transition-colors"
              >
                {showCustomManager ? "收起" : "管理"}
              </button>
            )}
          </div>

          {/* Upload area */}
          <div className="mb-3">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[12px] text-gray-500">上传到分类：</span>
              <div className="flex gap-1">
                {([
                  { cat: "message" as SoundCategory, label: "消息" },
                  { cat: "voiceCall" as SoundCategory, label: "语音来电" },
                  { cat: "videoCall" as SoundCategory, label: "视频来电" },
                  { cat: "outgoing" as SoundCategory, label: "去电" },
                ] as const).map(({ cat, label }) => (
                  <button
                    key={cat}
                    onClick={() => setRtUploadCategory(cat)}
                    className={cn(
                      "px-2 py-0.5 rounded-full text-[10px] transition-colors",
                      rtUploadCategory === cat ? "bg-[#1a1a1a] text-white" : "bg-gray-100 text-gray-500"
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <input
              ref={rtFileRef}
              type="file"
              accept={CUSTOM_RINGTONE_ACCEPT}
              onChange={handleCustomUpload}
              className="hidden"
            />
            <button
              onClick={() => rtFileRef.current?.click()}
              disabled={rtUploading}
              className={cn(
                "w-full py-3 rounded-xl border-2 border-dashed border-gray-200 text-center transition-colors",
                rtUploading ? "opacity-50 pointer-events-none" : "hover:border-gray-300 hover:bg-gray-50 active:bg-gray-100"
              )}
            >
              {rtUploading ? (
                <span className="text-[13px] text-gray-400 flex items-center justify-center gap-2">
                  <RefreshCw size={14} className="animate-spin" /> 上传中...
                </span>
              ) : (
                <span className="text-[13px] text-gray-400">
                  点击上传音频文件
                </span>
              )}
            </button>
            <p className="text-[10px] text-gray-300 mt-1.5 text-center">
              支持 MP3 / WAV / OGG / M4A / AAC · 单文件不超过 {formatFileSize(CUSTOM_RINGTONE_MAX_SIZE)}
            </p>
          </div>

          {/* Upload error */}
          {rtUploadError && (
            <div className="bg-red-50 text-red-500 text-[12px] px-3 py-2 rounded-lg mb-3 flex items-center gap-2">
              <X size={14} />
              {rtUploadError}
            </div>
          )}

          {/* Custom ringtones manager */}
          <AnimatePresence>
          {showCustomManager && customRingtones.length > 0 && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="space-y-1 pt-2 border-t border-gray-100">
                {customRingtones.map(cr => {
                  const catLabel = cr.category === "message" ? "消息" : cr.category === "voiceCall" ? "语音来电" : cr.category === "videoCall" ? "视频来电" : "去电";
                  return (
                    <div key={cr.id} className="flex items-center justify-between px-3 py-2 bg-gray-50 rounded-xl group">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <button
                          onClick={() => handlePreview(cr.id, cr.category)}
                          className="w-7 h-7 rounded-full bg-gray-200 hover:bg-gray-300 flex items-center justify-center shrink-0 transition-colors"
                        >
                          {playingPreview === cr.id ? (
                            <div className="flex items-center gap-0.5">
                              {[1,2,3].map(i => (
                                <div key={i} className="w-[2px] bg-gray-600 rounded-full animate-pulse" style={{ height: `${3 + i * 2}px`, animationDelay: `${i * 0.12}s` }} />
                              ))}
                            </div>
                          ) : (
                            <Volume2 size={12} className="text-gray-500" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <div className="text-[12px] text-[#1a1a1a] truncate max-w-[140px]" style={{ fontWeight: 500 }}>{cr.name}</div>
                          <div className="text-[10px] text-gray-400">{catLabel} · {formatFileSize(cr.fileSize)}</div>
                        </div>
                      </div>
                      <button
                        onClick={() => handleDeleteCustom(cr.id)}
                        className="w-7 h-7 rounded-full hover:bg-red-50 flex items-center justify-center shrink-0 transition-colors opacity-60 hover:opacity-100"
                      >
                        <Trash2 size={13} className="text-red-400" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );

  // Main Render
  if (view === 'presets') return renderPresetList();
  if (view === 'preset_edit') return renderPresetEdit();
  if (view === 'ui') return renderUiSettings();
  if (view === 'novelai') return renderNovelAISettings();
  if (view === 'minimax') return renderMiniMaxSettings();
  if (view === 'ringtones') return renderRingtoneSettings();
  if (view === 'mcp') return renderMcpSettings();

  return (
    <div className="w-full h-full bg-[#f5f5f5] flex flex-col relative">
        {/* Main Header */}
        <div className="h-14 px-4 flex items-center justify-between sticky top-0 z-10 bg-white/70 backdrop-blur-xl" style={{ borderBottom: "1px solid rgba(0,0,0,0.06)" }}>
            {onBack && (
                <button onClick={onBack} className="p-2 -ml-2 rounded-full hover:bg-black/5 text-[#1a1a1a]">
                    <ChevronLeft size={28} />
                </button>
            )}
            <span className="text-[18px] text-[#1a1a1a]" style={{ fontWeight: 700 }}>设置</span>
            <button onClick={saveCurrentConfig} className="px-4 py-1.5 bg-black text-white rounded-full text-sm font-semibold active:scale-95 transition-transform">
                保存
            </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6 pb-24">
            
            {/* Display Settings */}
            <div className="bg-white rounded-2xl p-4 flex items-center justify-between" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                 <div>
                    <div className="text-xs text-[#999] uppercase tracking-wider mb-1" style={{ fontWeight: 700 }}>显示模式</div>
                    <div className="text-[15px] text-[#1a1a1a]" style={{ fontWeight: 500 }}>全屏沉浸模式</div>
                 </div>
                 {onToggleFullScreen && (
                     <div 
                        onClick={onToggleFullScreen}
                        className={cn("w-12 h-7 rounded-full transition-colors relative cursor-pointer", isFullScreen ? "bg-[#1a1a1a]" : "bg-gray-200")}
                     >
                         <div className={cn("w-6 h-6 bg-white rounded-full shadow-sm absolute top-0.5 transition-all", isFullScreen ? "left-[22px]" : "left-0.5")} />
                     </div>
                 )}
            </div>

            {/* Inline Cards Toggle */}
            <div className="bg-white rounded-2xl p-4 flex items-center justify-between" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                 <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-[#1a1a1a] text-white flex items-center justify-center shrink-0">
                        <CreditCard size={16} />
                    </div>
                    <div className="min-w-0">
                        <div className="text-[15px] text-[#1a1a1a]" style={{ fontWeight: 500 }}>中插卡片</div>
                        <div className="text-[11px] text-[#999]">角色可在聊天中插入心情、音乐、推荐等小卡片</div>
                    </div>
                 </div>
                 <div 
                    onClick={() => {
                        const next = !inlineCardsEnabled;
                        setInlineCardsEnabled(next);
                        dualSave("chat_inline_cards_enabled", next);
                    }}
                    className={cn("w-12 h-7 rounded-full transition-colors relative cursor-pointer shrink-0 ml-3", inlineCardsEnabled ? "bg-[#1a1a1a]" : "bg-gray-200")}
                 >
                     <div className={cn("w-6 h-6 bg-white rounded-full shadow-sm absolute top-0.5 transition-all", inlineCardsEnabled ? "left-[22px]" : "left-0.5")} />
                 </div>
            </div>

            {/* Presets Entry */}
            <div onClick={() => setView('presets')} className="bg-white rounded-2xl p-4 flex items-center justify-between cursor-pointer active:bg-gray-50 transition-colors group mb-3" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                 <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-[#1a1a1a] text-white flex items-center justify-center">
                        <FileJson size={16} />
                    </div>
                    <div>
                        <div className="text-[15px] text-[#1a1a1a]" style={{ fontWeight: 500 }}>API 预设管理</div>
                        <div className="text-[11px] text-[#999]">DeepSeek R1 / 思维链 / 自定义 Prompt</div>
                    </div>
                 </div>
                 <ChevronRight size={20} className="text-[#ccc] group-hover:text-[#999]" />
            </div>

            {/* Remote MCP Entry */}
            <div onClick={() => setView('mcp')} className="bg-white rounded-2xl p-4 flex items-center justify-between cursor-pointer active:bg-gray-50 transition-colors group mb-3" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                 <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-[#1a1a1a] text-white flex items-center justify-center">
                        <LinkIcon size={16} />
                    </div>
                    <div>
                        <div className="text-[15px] text-[#1a1a1a]" style={{ fontWeight: 500 }}>远程 MCP</div>
                        <div className="text-[11px] text-[#999]">{mcpServers.filter(s => s.enabled && s.url).length > 0 ? `已启用 ${mcpServers.filter(s => s.enabled && s.url).length} 个服务器` : "未启用"}</div>
                    </div>
                 </div>
                 <div className="flex items-center gap-2">
                    {mcpServers.filter(s => s.enabled && s.url).length > 0 && <div className="w-2 h-2 rounded-full bg-[#1a1a1a]" />}
                    <ChevronRight size={20} className="text-[#ccc] group-hover:text-[#999]" />
                 </div>
            </div>

            {/* NovelAI Entry */}
            <div onClick={() => setView('novelai')} className="bg-white rounded-2xl p-4 flex items-center justify-between cursor-pointer active:bg-gray-50 transition-colors group mb-3" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                 <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-[#1a1a1a] text-white flex items-center justify-center">
                        <ImageIcon size={16} />
                    </div>
                    <div>
                        <div className="text-[15px] text-[#1a1a1a]" style={{ fontWeight: 500 }}>NovelAI 生图</div>
                        <div className="text-[11px] text-[#999]">{naiConfig.enabled ? `已启用 · ${NOVELAI_MODELS.find(m => m.id === naiConfig.model)?.name || naiConfig.model}` : "未启用"}</div>
                    </div>
                 </div>
                 <div className="flex items-center gap-2">
                    {naiConfig.enabled && <div className="w-2 h-2 rounded-full bg-[#1a1a1a]" />}
                    <ChevronRight size={20} className="text-[#ccc] group-hover:text-[#999]" />
                 </div>
            </div>

            {/* MiniMax TTS Entry */}
            <div onClick={() => setView('minimax')} className="bg-white rounded-2xl p-4 flex items-center justify-between cursor-pointer active:bg-gray-50 transition-colors group mb-3" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                 <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-[#1a1a1a] text-white flex items-center justify-center">
                        <Volume2 size={16} />
                    </div>
                    <div>
                        <div className="text-[15px] text-[#1a1a1a]" style={{ fontWeight: 500 }}>MiniMax 语音</div>
                        <div className="text-[11px] text-[#999]">{mmConfig.enabled ? `已启用 · ${MINIMAX_VOICE_PRESETS.find(v => v.id === mmConfig.defaultVoiceId)?.name || mmConfig.defaultVoiceId}` : "未启用"}</div>
                    </div>
                 </div>
                 <div className="flex items-center gap-2">
                    {mmConfig.enabled && <div className="w-2 h-2 rounded-full bg-[#1a1a1a]" />}
                    <ChevronRight size={20} className="text-[#ccc] group-hover:text-[#999]" />
                 </div>
            </div>

            {/* Ringtone Settings Entry */}
            <div onClick={() => setView('ringtones')} className="bg-white rounded-2xl p-4 flex items-center justify-between cursor-pointer active:bg-gray-50 transition-colors group mb-3" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                 <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-[#1a1a1a] text-white flex items-center justify-center">
                        <Bell size={16} />
                    </div>
                    <div>
                        <div className="text-[15px] text-[#1a1a1a]" style={{ fontWeight: 500 }}>提示音与铃声</div>
                        <div className="text-[11px] text-[#999]">消息 · 来电 · 去电提示音</div>
                    </div>
                 </div>
                 <ChevronRight size={20} className="text-[#ccc] group-hover:text-[#999]" />
            </div>

            {/* System Notification Settings — always visible, with diagnostic info */}
            <div className="bg-white rounded-2xl overflow-hidden mb-3" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
              <div className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-[#FF3B30] text-white flex items-center justify-center">
                      <Bell size={16} />
                    </div>
                    <div>
                      <div className="text-[15px] text-[#1a1a1a]" style={{ fontWeight: 500 }}>系统推送通知</div>
                      <div className="text-[11px] text-[#999]">
                        {sysNotifPermission === 'unsupported'
                          ? '当前环境不支持通知'
                          : sysNotifPermission === 'granted'
                            ? '已授权 · 切到其他app也能收到通知'
                            : sysNotifPermission === 'denied'
                              ? '已被浏览器拒绝 · 请到系统设置中开启'
                              : '开启后可在其他app/锁屏收到消息通知'}
                      </div>
                    </div>
                  </div>
                  {sysNotifPermission === 'unsupported' ? (
                    <span className="text-[11px] text-orange-500 px-2 py-1 rounded-lg bg-orange-50 shrink-0">不支持</span>
                  ) : sysNotifPermission === 'granted' ? (
                    <button
                      onClick={() => handleToggleSysNotif(!sysNotifToggle)}
                      className={cn(
                        "w-[46px] h-7 rounded-full transition-colors relative shrink-0",
                        sysNotifToggle ? "bg-[#34C759]" : "bg-gray-200"
                      )}
                    >
                      <div
                        className={cn(
                          "absolute top-0.5 w-6 h-6 rounded-full bg-white shadow transition-all",
                          sysNotifToggle ? "left-[22px]" : "left-0.5"
                        )}
                      />
                    </button>
                  ) : sysNotifPermission === 'denied' ? (
                    <span className="text-[11px] text-red-400 px-2 py-1 rounded-lg bg-red-50 shrink-0">已拒绝</span>
                  ) : (
                    <button
                      onClick={handleRequestNotifPermission}
                      className="text-[12px] text-white px-3 py-1.5 rounded-lg bg-[#1a1a1a] active:scale-95 transition-transform shrink-0"
                    >
                      授权开启
                    </button>
                  )}
                </div>
                {sysNotifPermission === 'unsupported' && (
                  <div className="mt-2 ml-11">
                    <p className="text-[10px] text-orange-400 leading-relaxed">
                      你的浏览器/环境不支持 Notification API。<br/>
                      iOS 用户：需要 iOS 16.4+，且必须「添加到主屏幕」后打开才能使用通知。<br/>
                      桌面用户：请使用 Chrome/Edge/Firefox。
                    </p>
                  </div>
                )}
                {sysNotifPermission === 'granted' && sysNotifToggle && (
                  <div className="mt-2 ml-11">
                    <p className="text-[10px] text-[#bbb]">角色发消息时，系统通知栏会弹出真实通知</p>
                    {/Android/i.test(navigator.userAgent) && (
                      <div className="p-2 mt-1.5 rounded-lg" style={{ background: '#FFFBE6', border: '1px solid #FFE58F' }}>
                        <p className="text-[10px] text-[#8B7000] leading-relaxed">
                          ⚠️ <b>安卓注意</b>：如果收不到通知，请检查：<br/>
                          1. 手机「设置→应用→Chrome→通知」是否开启<br/>
                          2. 若添加到主屏幕，也要检查PWA的通知权限<br/>
                          3. 关闭电池优化：「设置→电池→Chrome→不限制」<br/>
                          4. 通知只在你<b>不在当前聊天界面</b>时才弹出<br/>
                          5. 先点下方「即时测试」验证通知是否正常
                        </p>
                      </div>
                    )}
                    <div className="flex items-center gap-3 mt-2">
                      <button
                        onClick={handleTestNotif}
                        disabled={testNotifLoading || bgTestCountdown !== null}
                        className="text-[11px] text-[#007AFF] active:opacity-60 transition-opacity disabled:opacity-40"
                      >
                        {testNotifLoading ? '发送中...' : '📲 即时测试'}
                      </button>
                      <span className="text-[10px] text-[#ddd]">|</span>
                      <button
                        onClick={handleBgTest}
                        disabled={testNotifLoading}
                        className="text-[11px] text-[#34C759] active:opacity-60 transition-opacity disabled:opacity-40"
                      >
                        {bgTestCountdown !== null
                          ? `⏳ ${bgTestCountdown}s 后发送（点击取消）`
                          : '🔔 后台测试（15秒延迟）'}
                      </button>
                    </div>
                    {bgTestCountdown !== null && (
                      <p className="text-[10px] text-[#999] mt-1">请立即切换到其他应用，等待通知出现</p>
                    )}
                    {testNotifResult && (
                      <p className="text-[10px] text-[#666] mt-1 whitespace-pre-line">{testNotifResult}</p>
                    )}
                  </div>
                )}
                {sysNotifPermission === 'denied' && (
                  <p className="text-[10px] text-[#bbb] mt-2 ml-11">iOS: 设置 → Safari → 通知；Android: 长按浏览器图标 → 权限</p>
                )}
                {/* Diagnostic info — helps debug notification issues */}
                <div className="mt-3 ml-11 p-2 bg-gray-50 rounded-lg">
                  <p className="text-[9px] text-[#aaa]" style={{ fontFamily: 'monospace' }}>
                    诊断: API={'Notification' in window ? '✓' : '✗'}
                    {' '}| SW={'serviceWorker' in navigator ? '✓' : '✗'}
                    {' '}| 权限={String(sysNotifPermission)}
                    {' '}| 独立={String((window.navigator as any).standalone === true || window.matchMedia('(display-mode: standalone)').matches)}
                    {' '}| UA={/iPhone|iPad/.test(navigator.userAgent) ? 'iOS' : /Android/.test(navigator.userAgent) ? 'Android' : 'Desktop'}
                  </p>
                  <p className="text-[9px] text-[#aaa] mt-1" style={{ fontFamily: 'monospace' }}>
                    构建: {typeof __BUILD_TIME__ !== 'undefined' ? __BUILD_TIME__ : '未知'}
                  </p>
                </div>
              </div>
            </div>

            {/* UI Settings Entry */}
            <div onClick={() => setView('ui')} className="bg-white rounded-2xl p-4 flex items-center justify-between cursor-pointer active:bg-gray-50 transition-colors group mb-6" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                 <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-[#1a1a1a] text-white flex items-center justify-center">
                        <Palette size={16} />
                    </div>
                    <div>
                        <div className="text-[15px] text-[#1a1a1a]" style={{ fontWeight: 500 }}>界面与外观 (UI)</div>
                        <div className="text-[11px] text-[#999]">自定义气泡 / 字体 / 图标 / CSS / 主题</div>
                    </div>
                 </div>
                 <ChevronRight size={20} className="text-[#ccc] group-hover:text-[#999]" />
            </div>

            {/* Config Name */}
            <div className="bg-white rounded-2xl p-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                <div className="mb-2">
                    <label className="text-xs text-[#999] uppercase tracking-wider" style={{ fontWeight: 700 }}>配置名称</label>
                </div>
                <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full text-[16px] p-2 bg-gray-50 rounded-lg outline-none focus:bg-white focus:ring-2 focus:ring-black/5 transition-all" />
            </div>

            {/* Base URL */}
            <div className="bg-white rounded-2xl p-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                <div className="mb-2">
                    <label className="text-xs text-[#999] uppercase tracking-wider" style={{ fontWeight: 700 }}>API Base URL</label>
                </div>
                <input type="text" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://api.openai.com/v1" className="w-full text-[16px] p-2 bg-gray-50 rounded-lg outline-none focus:bg-white focus:ring-2 focus:ring-black/5 transition-all" />
                <p className="text-[10px] text-gray-400 mt-2">Example: https://api.openai.com/v1</p>
            </div>

            {/* API Key */}
            <div className="bg-white rounded-2xl p-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                <div className="mb-2">
                    <label className="text-xs text-[#999] uppercase tracking-wider" style={{ fontWeight: 700 }}>API Key</label>
                </div>
                <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="sk-..." className="w-full text-[16px] p-2 bg-gray-50 rounded-lg outline-none focus:bg-white focus:ring-2 focus:ring-black/5 transition-all font-mono" />
            </div>

            {/* Model */}
            <div className="bg-white rounded-2xl p-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                <div className="mb-2 flex justify-between items-center">
                    <label className="text-xs text-[#999] uppercase tracking-wider" style={{ fontWeight: 700 }}>Model</label>
                    <button onClick={fetchModels} className="text-[10px] bg-[#f5f5f5] hover:bg-[#eee] text-[#666] px-2 py-1 rounded-full flex items-center gap-1 transition-colors">
                        <RefreshCw size={10} className={isLoadingModels ? "animate-spin" : ""} />
                        {isLoadingModels ? "获取中..." : "获取列表"}
                    </button>
                </div>
                {availableModels.length > 0 ? (
                      <select value={model} onChange={(e) => setModel(e.target.value)} className="w-full text-[16px] p-2 bg-gray-50 rounded-lg outline-none focus:bg-white focus:ring-2 focus:ring-black/5 transition-all appearance-none">
                          {availableModels.map(m => <option key={m} value={m}>{m}</option>)}
                      </select>
                  ) : (
                    <input type="text" value={model} onChange={(e) => setModel(e.target.value)} placeholder="gpt-3.5-turbo" className="w-full text-[16px] p-2 bg-gray-50 rounded-lg outline-none focus:bg-white focus:ring-2 focus:ring-black/5 transition-all" />
                )}
            </div>

            {/* Temperature */}
            <div className="bg-white rounded-2xl p-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                <div className="mb-2 flex justify-between">
                    <label className="text-xs text-[#999] uppercase tracking-wider" style={{ fontWeight: 700 }}>Temperature</label>
                    <span className="text-xs text-[#1a1a1a]" style={{ fontWeight: 500 }}>{temperature.toFixed(1)}</span>
                </div>
                <input type="range" min="0" max="2" step="0.1" value={temperature} onChange={(e) => setTemperature(parseFloat(e.target.value))} className="w-full accent-black" />
                <div className="flex justify-between mt-2 text-[10px] text-gray-400 font-medium">
                    <span>精确 (0.0)</span>
                    <span>创造 (2.0)</span>
                </div>
            </div>

            {/* Config List */}
            <div className="mt-8">
                 <div className="flex justify-between items-end px-2 mb-2">
                    <span className="text-xs text-[#999] uppercase tracking-wider" style={{ fontWeight: 700 }}>多配置切换</span>
                    <button onClick={createNewConfig} className="text-[#1a1a1a] text-xs flex items-center gap-1" style={{ fontWeight: 700 }}><Plus size={12} /> 新建</button>
                 </div>
                 <div className="bg-white rounded-2xl overflow-hidden" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                    {configs.map((config) => (
                        <div key={config.id} onClick={() => loadConfig(config)} className={cn("flex items-center p-4 border-b border-gray-50 last:border-0 cursor-pointer transition-colors", activeConfigId === config.id ? "bg-[#f5f5f5]" : "hover:bg-gray-50")}>
                            <div className="flex-1">
                                <div className={cn("text-[15px]", activeConfigId === config.id ? "text-[#1a1a1a]" : "text-[#333]")} style={{ fontWeight: activeConfigId === config.id ? 600 : 500 }}>{config.name}</div>
                                <div className="text-[11px] text-[#999] truncate max-w-[200px]">{config.baseUrl}</div>
                            </div>
                            {activeConfigId === config.id && <Check size={16} className="text-[#1a1a1a] mr-3" />}
                            {configs.length > 1 && (
                                <button onClick={(e) => deleteConfig(config.id, e)} className="p-2 text-gray-300 hover:text-red-500 transition-colors"><Trash2 size={16} /></button>
                            )}
                        </div>
                    ))}
                 </div>
            </div>

            {/* Auto Feature API Selector */}
            {configs.length > 1 && (
            <div className="mt-4">
                 <div className="bg-white rounded-2xl p-4" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                    <div className="mb-2">
                        <label className="text-xs text-[#999] uppercase tracking-wider" style={{ fontWeight: 700 }}>自动功能 API</label>
                        <p className="text-[10px] text-gray-400 mt-1">自动发消息 / 自动朋友圈 / 自动总结 等后台功能使用的 API 连接，未设置则使用当前激活配置</p>
                    </div>
                    <select
                        value={autoFeatureConfigId || ""}
                        onChange={(e) => {
                            const val = e.target.value || null;
                            setAutoFeatureConfigId(val);
                            if (val) {
                                dualSave("auto_feature_config_id", val);
                            } else {
                                dualRemove("auto_feature_config_id");
                            }
                        }}
                        className="w-full text-[16px] p-2 bg-gray-50 rounded-lg outline-none focus:bg-white focus:ring-2 focus:ring-black/5 transition-all appearance-none"
                    >
                        <option value="">跟随当前激活配置</option>
                        {configs.map(c => (
                            <option key={c.id} value={c.id}>
                                {c.name}{c.id === activeConfigId ? " (当前激活)" : ""}
                            </option>
                        ))}
                    </select>
                    {autoFeatureConfigId && (
                        <div className="mt-2 flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-[#1a1a1a]" />
                            <span className="text-[11px] text-[#1a1a1a]">
                                已指定: {configs.find(c => c.id === autoFeatureConfigId)?.name || "未知配置"}
                            </span>
                        </div>
                    )}
                 </div>
            </div>
            )}

            {/* Data Management */}
            <div className="mt-8">
                 <div className="mb-2 px-2">
                    <span className="text-xs text-[#999] uppercase tracking-wider" style={{ fontWeight: 700 }}>数据管理</span>
                 </div>
                 <div className="bg-white rounded-2xl overflow-hidden" style={{ border: "1px solid rgba(0,0,0,0.05)" }}>
                     <div onClick={() => !isExporting && handleExportData()} className={cn("p-4 flex items-center justify-between border-b border-gray-50 hover:bg-gray-50 transition-colors cursor-pointer active:bg-gray-100", isExporting && "opacity-60 pointer-events-none")}>
                        <div className="flex items-center gap-4">
                            <div className="w-8 h-8 bg-[#1a1a1a] rounded-full flex items-center justify-center text-white">{isExporting ? <RefreshCw size={14} className="animate-spin" /> : <Download size={14} />}</div>
                            <div className="flex flex-col"><span className="text-[15px] text-[#1a1a1a]" style={{ fontWeight: 500 }}>{isExporting ? "正在导出..." : "备份本地储存"}</span><span className="text-[11px] text-[#999]">导出所有数据为 JSON 文件</span></div>
                        </div>
                     </div>
                     <div onClick={() => !isImporting && fileInputRef.current?.click()} className={cn("p-4 flex items-center justify-between hover:bg-gray-50 transition-colors cursor-pointer active:bg-gray-100", isImporting && "opacity-60 pointer-events-none")}>
                        <div className="flex items-center gap-4">
                            <div className="w-8 h-8 bg-[#1a1a1a] rounded-full flex items-center justify-center text-white">{isImporting ? <RefreshCw size={14} className="animate-spin" /> : <Upload size={14} />}</div>
                            <div className="flex flex-col"><span className="text-[15px] text-[#1a1a1a]" style={{ fontWeight: 500 }}>{isImporting ? "正在导入..." : "恢复备份"}</span><span className="text-[11px] text-[#999]">从 JSON 文件恢复数据</span></div>
                        </div>
                        <input type="file" ref={fileInputRef} className="hidden" accept=".json,application/json,text/plain,*/*" onChange={handleImportData} />
                     </div>
                 </div>
            </div>

        </div>
    </div>
  );
};