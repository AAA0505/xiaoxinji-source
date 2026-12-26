import React, { useState, useRef, useEffect } from "react";
import {
  ChevronLeft,
  Sparkles,
  Loader2,
  Download,
  Check,
  RefreshCw,
  Plus,
  X,
  Wand2,
  ChevronDown,
  Eye,
  EyeOff,
  Save,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { cn } from "@/lib/utils";
import { Persona, Sticker } from "./types";
import {
  isNovelAIEnabled,
  generateImage,
} from "./novelaiService";

/** Predefined sticker expressions with NAI prompt fragments */
const PRESET_EXPRESSIONS = [
  { label: "开心", emoji: "😊", prompt: "happy, smiling, cheerful expression" },
  { label: "大笑", emoji: "😆", prompt: "laughing, open mouth, very happy, xD" },
  { label: "哭泣", emoji: "😢", prompt: "crying, tears, sad expression" },
  { label: "生气", emoji: "😠", prompt: "angry, frowning, annoyed expression, clenched teeth" },
  { label: "害羞", emoji: "😳", prompt: "blushing, shy, embarrassed, looking away" },
  { label: "惊讶", emoji: "😲", prompt: "surprised, shocked, open mouth, wide eyes" },
  { label: "得意", emoji: "😏", prompt: "smug, confident, smirking, one eye closed" },
  { label: "无语", emoji: "😑", prompt: "deadpan, expressionless, blank stare, sweatdrop" },
  { label: "撒娇", emoji: "🥺", prompt: "pouty, puppy eyes, pleading, cute" },
  { label: "比心", emoji: "🫰", prompt: "making heart sign with fingers, winking, heart gesture" },
  { label: "吃东西", emoji: "🍙", prompt: "eating, food in mouth, holding food, nom" },
  { label: "睡觉", emoji: "😴", prompt: "sleeping, zzz, eyes closed, peaceful" },
  { label: "鄙视", emoji: "😒", prompt: "contemptuous, looking down, disdainful, side eye" },
  { label: "思考", emoji: "🤔", prompt: "thinking, hand on chin, contemplative" },
  { label: "震惊", emoji: "🤯", prompt: "mind blown, extremely shocked, exaggerated surprise, !!" },
  { label: "委屈", emoji: "😣", prompt: "wronged, teary eyes, upset, about to cry" },
  { label: "调皮", emoji: "😜", prompt: "playful, tongue out, winking, mischievous" },
  { label: "心动", emoji: "😍", prompt: "love struck, heart eyes, surrounded by hearts, blushing" },
  { label: "点赞", emoji: "👍", prompt: "thumbs up, approving, nice, good job gesture" },
  { label: "拒绝", emoji: "🙅", prompt: "refusing, waving hands, crossing arms, no way" },
  { label: "喝茶", emoji: "🍵", prompt: "sipping tea, holding cup, calm, relaxed" },
  { label: "加油", emoji: "💪", prompt: "cheering, fist pump, encouraging, fighting pose" },
  { label: "害怕", emoji: "😨", prompt: "scared, trembling, frightened, hiding" },
  { label: "傲娇", emoji: "😤", prompt: "tsundere, looking away, blushing, arms crossed, hmph" },
];

/** Extract appearance-related keywords from persona description */
function extractAppearanceFromDesc(desc: string): string {
  if (!desc) return "";
  // Common appearance-related keywords to look for
  const lines = desc.split(/\n/);
  const appearanceKeywords = [
    /hair/i, /eye/i, /skin/i, /tall/i, /short/i, /slim/i, /muscular/i,
    /blonde/i, /brunette/i, /redhead/i, /silver/i, /white hair/i, /black hair/i,
    /blue eye/i, /green eye/i, /red eye/i, /brown eye/i, /golden eye/i,
    /长发/i, /短发/i, /黑发/i, /白发/i, /金发/i, /银发/i, /红发/i,
    /蓝眼/i, /绿眼/i, /红眼/i, /棕眼/i, /金眼/i,
    /身高/i, /外貌/i, /外表/i, /容貌/i, /appearance/i, /looks/i,
    /头发/i, /眼睛/i, /皮肤/i, /身材/i, /瞳/i,
    /uniform/i, /dress/i, /outfit/i, /clothes/i, /制服/i, /服装/i,
    /1girl/i, /1boy/i, /female/i, /male/i,
    /horns?/i, /wings?/i, /tail/i, /ears?/i, /角/i, /翅膀/i, /尾巴/i, /耳/i,
  ];
  
  const matches: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    for (const kw of appearanceKeywords) {
      if (kw.test(trimmed)) {
        matches.push(trimmed);
        break;
      }
    }
  }
  
  // Return first few matching lines, limited
  return matches.slice(0, 5).join(", ").substring(0, 300);
}

interface GeneratedSticker {
  id: string;
  url: string;
  expression: string;
  prompt: string;
  saved: boolean;
}

export const StickerGenerator: React.FC<{
  persona: Persona;
  onClose: () => void;
  onSaveStickers: (stickers: Sticker[], categoryName: string) => void;
  existingCategoryStickers?: Sticker[];
  onUpdateStickerPrompt?: (prompt: string) => void;
  naiPromptPresets?: Array<{ id: string; name: string; positivePrompt: string; negativePrompt: string; model?: string; resolution?: string; sampler?: string; steps?: number; cfgScale?: number; smea?: boolean }>;
}> = ({ persona, onClose, onSaveStickers, existingCategoryStickers = [], onUpdateStickerPrompt, naiPromptPresets = [] }) => {
  const [generating, setGenerating] = useState<string | null>(null);
  const [generated, setGenerated] = useState<GeneratedSticker[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [customPrompt, setCustomPrompt] = useState("");
  const [customLabel, setCustomLabel] = useState("");
  const [showCustom, setShowCustom] = useState(false);
  const [batchMode, setBatchMode] = useState(false);
  const [batchQueue, setBatchQueue] = useState<string[]>([]);
  const [batchProgress, setBatchProgress] = useState(0);
  const abortRef = useRef(false);

  // Appearance prompt states
  const [showAppearanceSection, setShowAppearanceSection] = useState(false);
  const [useAppearancePrompt, setUseAppearancePrompt] = useState(true);
  const extractedAppearance = extractAppearanceFromDesc(persona.desc);
  const [appearancePrompt, setAppearancePrompt] = useState(
    persona.imagePrompt || extractedAppearance || ""
  );
  // Sticker-specific bound prompt
  const [stickerBoundPrompt, setStickerBoundPrompt] = useState(persona.stickerPrompt || "");
  const [showStickerPromptEdit, setShowStickerPromptEdit] = useState(false);
  const [stickerPromptMode, setStickerPromptMode] = useState<"preset" | "manual">(persona.stickerPrompt ? "manual" : "preset");
  // Find which preset matches current stickerBoundPrompt (if any)
  const matchedPresetId = naiPromptPresets.find(p => p.positivePrompt === stickerBoundPrompt)?.id;

  const categoryName = `${persona.name}的表情`;
  const novelaiEnabled = isNovelAIEnabled();

  // Build sticker generation prompt
  const buildStickerPrompt = (expressionPrompt: string) => {
    const style = "chibi, sticker, emoji style, simple background, white background, solo, upper body, expressive, bold outline";
    return `${style}, ${expressionPrompt}`;
  };

  // Get the effective character prompt for sticker generation
  const getEffectiveCharacterPrompt = (): string => {
    // Priority: stickerBoundPrompt > (useAppearancePrompt ? appearancePrompt : "") > ""
    if (stickerBoundPrompt.trim()) return stickerBoundPrompt.trim();
    if (useAppearancePrompt && appearancePrompt.trim()) return appearancePrompt.trim();
    return "";
  };

  const handleGenerate = async (label: string, expressionPrompt: string) => {
    if (generating) return;
    setGenerating(label);
    setError(null);

    const stickerPrompt = buildStickerPrompt(expressionPrompt);
    const characterPrompt = getEffectiveCharacterPrompt();

    const result = await generateImage(stickerPrompt, characterPrompt || undefined, {
      resolution: "512x512",
      steps: 20,
    });

    setGenerating(null);

    if (result.imageUrl) {
      const newSticker: GeneratedSticker = {
        id: `gen_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
        url: result.imageUrl,
        expression: label,
        prompt: expressionPrompt,
        saved: false,
      };
      setGenerated((prev) => [newSticker, ...prev]);
    } else {
      setError(result.error || "生成失败");
    }
  };

  const handleCustomGenerate = async () => {
    if (!customPrompt.trim()) return;
    const label = customLabel.trim() || customPrompt.trim().substring(0, 10);
    await handleGenerate(label, customPrompt.trim());
    setCustomPrompt("");
    setCustomLabel("");
    setShowCustom(false);
  };

  const handleBatchGenerate = async () => {
    if (batchQueue.length === 0) return;
    setBatchMode(true);
    setBatchProgress(0);
    abortRef.current = false;

    for (let i = 0; i < batchQueue.length; i++) {
      if (abortRef.current) break;
      const label = batchQueue[i];
      const preset = PRESET_EXPRESSIONS.find((e) => e.label === label);
      if (!preset) continue;

      setBatchProgress(i + 1);
      setGenerating(label);

      const stickerPromptStr = buildStickerPrompt(preset.prompt);
      const characterPrompt = getEffectiveCharacterPrompt();

      const result = await generateImage(stickerPromptStr, characterPrompt || undefined, {
        resolution: "512x512",
        steps: 20,
      });

      setGenerating(null);

      if (result.imageUrl) {
        const newSticker: GeneratedSticker = {
          id: `gen_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
          url: result.imageUrl,
          expression: label,
          prompt: preset.prompt,
          saved: false,
        };
        setGenerated((prev) => [newSticker, ...prev]);
      }

      if (i < batchQueue.length - 1 && !abortRef.current) {
        await new Promise((r) => setTimeout(r, 800));
      }
    }

    setBatchMode(false);
    setBatchQueue([]);
  };

  const handleSaveSingle = (sticker: GeneratedSticker) => {
    const newSticker: Sticker = {
      id: sticker.id,
      url: sticker.url,
      description: `${persona.name} ${sticker.expression}`,
      category: categoryName,
    };
    onSaveStickers([newSticker], categoryName);
    setGenerated((prev) =>
      prev.map((s) => (s.id === sticker.id ? { ...s, saved: true } : s))
    );
  };

  const handleSaveAll = () => {
    const unsaved = generated.filter((s) => !s.saved);
    if (unsaved.length === 0) return;

    const newStickers: Sticker[] = unsaved.map((s) => ({
      id: s.id,
      url: s.url,
      description: `${persona.name} ${s.expression}`,
      category: categoryName,
    }));
    onSaveStickers(newStickers, categoryName);
    setGenerated((prev) => prev.map((s) => ({ ...s, saved: true })));
  };

  const handleRegenerate = async (sticker: GeneratedSticker) => {
    setGenerated((prev) => prev.filter((s) => s.id !== sticker.id));
    await handleGenerate(sticker.expression, sticker.prompt);
  };

  /** Download/share sticker image to device */
  const handleDownloadToDevice = async (sticker: GeneratedSticker) => {
    try {
      const response = await fetch(sticker.url);
      const blob = await response.blob();
      const fileName = `${persona.name}_${sticker.expression}_${Date.now()}.png`;

      // Try Web Share API first (works best on iOS PWA)
      if (navigator.share) {
        const file = new File([blob], fileName, { type: 'image/png' });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file], title: `${persona.name} - ${sticker.expression}` });
          return;
        }
      }

      // Fallback: anchor download
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 200);
    } catch (e) {
      console.error('Save to device failed:', e);
      // Last resort: open in new tab so user can long-press to save
      window.open(sticker.url, '_blank');
    }
  };

  const toggleBatchItem = (label: string) => {
    setBatchQueue((prev) =>
      prev.includes(label)
        ? prev.filter((l) => l !== label)
        : [...prev, label]
    );
  };

  const handleSaveStickerPrompt = () => {
    if (onUpdateStickerPrompt) {
      onUpdateStickerPrompt(stickerBoundPrompt.trim());
    }
    setShowStickerPromptEdit(false);
  };

  const unsavedCount = generated.filter((s) => !s.saved).length;
  const existingCount = existingCategoryStickers.length;

  // Determine what prompt source is active for display
  const activePromptSource = stickerBoundPrompt.trim() 
    ? "表情包专属" 
    : useAppearancePrompt && appearancePrompt.trim() 
    ? (persona.imagePrompt ? "角色外貌" : "从人设提取")
    : "无";

  return (
    <motion.div
      initial={{ x: "100%" }}
      animate={{ x: 0 }}
      exit={{ x: "100%" }}
      transition={{ type: "spring", damping: 28, stiffness: 260 }}
      className="absolute inset-0 z-[80] bg-[#f5f5f5] flex flex-col"
      style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
    >
      {/* Header */}
      <div className="shrink-0 h-14 px-4 flex items-center justify-between bg-white/70 backdrop-blur-xl z-30" style={{ borderBottom: "1px solid rgba(0,0,0,0.06)" }}>
        <button
          onClick={onClose}
          className="p-2 -ml-2 rounded-full hover:bg-black/5 active:scale-95 transition-all"
        >
          <ChevronLeft size={24} />
        </button>
        <span className="text-[17px] text-[#1a1a1a]" style={{ fontWeight: 700 }}>
          AI 表情包工坊
        </span>
        <div className="w-10" />
      </div>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto min-h-0 pb-8">
        {/* Character Info Card */}
        <div className="mx-4 mt-2 mb-3 bg-white rounded-2xl p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <img
              src={persona.avatar}
              className="w-12 h-12 rounded-full object-cover border-2 border-gray-100"
              alt={persona.name}
            />
            <div className="flex-1 min-w-0">
              <div className="font-bold text-[16px] text-gray-900">
                {persona.name}
              </div>
              <div className="text-[12px] text-gray-400 mt-0.5 truncate">
                提示词来源: {activePromptSource}
              </div>
            </div>
            <div className="flex flex-col items-end gap-1">
              <span
                className={cn(
                  "text-[10px] px-2 py-0.5 rounded-full",
                  novelaiEnabled
                    ? "bg-green-50 text-green-600"
                    : "bg-red-50 text-red-500"
                )}
              >
                {novelaiEnabled ? "NovelAI 就绪" : "NovelAI 未启用"}
              </span>
              {existingCount > 0 && (
                <span className="text-[10px] text-gray-400">
                  已有 {existingCount} 个表情
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Prompt Configuration Section */}
        <div className="mx-4 mb-4">
          {/* Sticker Bound Prompt */}
          <div className="bg-white rounded-2xl shadow-sm overflow-hidden mb-2">
            <button
              onClick={() => setShowStickerPromptEdit(!showStickerPromptEdit)}
              className="w-full flex items-center justify-between p-3.5 active:bg-gray-50"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-purple-50 flex items-center justify-center">
                  <Wand2 size={14} className="text-purple-500" />
                </div>
                <div className="text-left">
                  <div className="text-[14px] text-gray-900">表情包专属提示词</div>
                  <div className="text-[11px] text-gray-400 mt-0.5">
                    {stickerBoundPrompt.trim() ? stickerBoundPrompt.substring(0, 40) + "..." : "未设置 (使用外貌提示词)"}
                  </div>
                </div>
              </div>
              <ChevronDown size={16} className={cn("text-gray-300 transition-transform", showStickerPromptEdit && "rotate-180")} />
            </button>
            <AnimatePresence>
              {showStickerPromptEdit && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden"
                >
                  <div className="px-3.5 pb-3.5 space-y-2">
                    {/* Mode Toggle: Preset vs Manual */}
                    {naiPromptPresets.length > 0 && (
                      <div className="flex rounded-lg bg-gray-100 p-0.5">
                        <button
                          onClick={() => setStickerPromptMode("preset")}
                          className={cn(
                            "flex-1 py-1.5 text-[12px] rounded-md transition-colors",
                            stickerPromptMode === "preset" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"
                          )}
                        >
                          从预设选择
                        </button>
                        <button
                          onClick={() => setStickerPromptMode("manual")}
                          className={cn(
                            "flex-1 py-1.5 text-[12px] rounded-md transition-colors",
                            stickerPromptMode === "manual" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"
                          )}
                        >
                          手动输入
                        </button>
                      </div>
                    )}

                    {/* Preset Picker */}
                    {stickerPromptMode === "preset" && naiPromptPresets.length > 0 ? (
                      <div className="space-y-1.5">
                        {/* None option */}
                        <button
                          onClick={() => {
                            setStickerBoundPrompt("");
                            if (onUpdateStickerPrompt) onUpdateStickerPrompt("");
                          }}
                          className={cn(
                            "w-full flex items-center justify-between px-3 py-2.5 rounded-xl transition-colors",
                            !stickerBoundPrompt.trim() ? "bg-black text-white" : "bg-gray-50 text-gray-700 active:bg-gray-100"
                          )}
                        >
                          <span className="text-[13px]">无 (使用外貌提示词)</span>
                          {!stickerBoundPrompt.trim() && <Check size={14} />}
                        </button>
                        {naiPromptPresets.map(preset => (
                          <button
                            key={preset.id}
                            onClick={() => {
                              setStickerBoundPrompt(preset.positivePrompt);
                              if (onUpdateStickerPrompt) onUpdateStickerPrompt(preset.positivePrompt);
                            }}
                            className={cn(
                              "w-full flex items-center justify-between px-3 py-2.5 rounded-xl transition-colors",
                              matchedPresetId === preset.id ? "bg-black text-white" : "bg-gray-50 text-gray-700 active:bg-gray-100"
                            )}
                          >
                            <div className="text-left min-w-0 flex-1">
                              <div className="text-[13px] truncate">{preset.name}</div>
                              <div className={cn("text-[11px] truncate mt-0.5", matchedPresetId === preset.id ? "text-white/60" : "text-gray-400")}>
                                {preset.positivePrompt ? preset.positivePrompt.substring(0, 50) + "..." : "无正向提示词"}
                              </div>
                            </div>
                            {matchedPresetId === preset.id && <Check size={14} className="shrink-0 ml-2" />}
                          </button>
                        ))}
                      </div>
                    ) : (
                      /* Manual textarea input */
                      <>
                        <textarea
                          value={stickerBoundPrompt}
                          onChange={(e) => setStickerBoundPrompt(e.target.value)}
                          placeholder="为这个角色的表情包设置专属提示词，会覆盖外貌提示词。如：1girl, chibi, cat ears, silver hair..."
                          rows={3}
                          className="w-full px-3 py-2 bg-gray-50 rounded-xl text-[13px] outline-none focus:ring-2 focus:ring-gray-300 resize-none font-mono"
                        />
                        <div className="flex gap-2">
                          <button
                            onClick={handleSaveStickerPrompt}
                            className="flex-1 py-2 bg-black text-white text-[13px] rounded-xl active:scale-[0.98] transition-transform"
                          >
                            保存绑定
                          </button>
                          {stickerBoundPrompt.trim() && (
                            <button
                              onClick={() => {
                                setStickerBoundPrompt("");
                                if (onUpdateStickerPrompt) onUpdateStickerPrompt("");
                              }}
                              className="px-4 py-2 bg-gray-100 text-gray-500 text-[13px] rounded-xl active:scale-[0.98] transition-transform"
                            >
                              清除
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Appearance Prompt (Optional) */}
          <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
            <button
              onClick={() => setShowAppearanceSection(!showAppearanceSection)}
              className="w-full flex items-center justify-between p-3.5 active:bg-gray-50"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-blue-50 flex items-center justify-center">
                  {useAppearancePrompt ? <Eye size={14} className="text-blue-500" /> : <EyeOff size={14} className="text-gray-400" />}
                </div>
                <div className="text-left">
                  <div className="text-[14px] text-gray-900">外貌提示词 <span className="text-[11px] text-gray-400">(可选)</span></div>
                  <div className="text-[11px] text-gray-400 mt-0.5">
                    {stickerBoundPrompt.trim() 
                      ? "已被专属提示词覆盖" 
                      : useAppearancePrompt && appearancePrompt.trim()
                      ? appearancePrompt.substring(0, 40) + "..."
                      : "未启用"}
                  </div>
                </div>
              </div>
              <ChevronDown size={16} className={cn("text-gray-300 transition-transform", showAppearanceSection && "rotate-180")} />
            </button>
            <AnimatePresence>
              {showAppearanceSection && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden"
                >
                  <div className="px-3.5 pb-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] text-gray-500">启用外貌提示词</span>
                      <button
                        onClick={() => setUseAppearancePrompt(!useAppearancePrompt)}
                        className={cn(
                          "w-11 h-6 rounded-full transition-colors relative",
                          useAppearancePrompt ? "bg-green-500" : "bg-gray-300"
                        )}
                      >
                        <div className={cn(
                          "w-5 h-5 bg-white rounded-full shadow absolute top-0.5 transition-transform",
                          useAppearancePrompt ? "translate-x-[22px]" : "translate-x-0.5"
                        )} />
                      </button>
                    </div>
                    {useAppearancePrompt && (
                      <>
                        <textarea
                          value={appearancePrompt}
                          onChange={(e) => setAppearancePrompt(e.target.value)}
                          placeholder="角色外貌标签，如：1girl, silver hair, blue eyes, school uniform"
                          rows={3}
                          className="w-full px-3 py-2 bg-gray-50 rounded-xl text-[13px] outline-none focus:ring-2 focus:ring-blue-200 resize-none font-mono"
                        />
                        {!persona.imagePrompt && extractedAppearance && (
                          <div className="p-2 bg-blue-50 rounded-lg text-[11px] text-blue-600 leading-relaxed">
                            已从角色人设中提取外貌描述（可编辑调整）
                          </div>
                        )}
                        {!persona.imagePrompt && !extractedAppearance && (
                          <div className="p-2 bg-amber-50 rounded-lg text-[11px] text-amber-700 leading-relaxed">
                            未检测到外貌描述，可手动输入角色外貌标签
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {!novelaiEnabled && (
          <div className="mx-4 mb-4 p-2.5 bg-red-50 rounded-xl text-[12px] text-red-600 leading-relaxed">
            请先在设置中启用 NovelAI 并填入 API Key。
          </div>
        )}

        {/* Expression Grid */}
        {novelaiEnabled && (
          <>
            <div className="px-4 mb-2 flex items-center justify-between">
              <span className="text-[13px] font-bold text-gray-500 uppercase tracking-wider">
                选择表情
              </span>
              <div className="flex gap-2">
                {batchQueue.length > 0 && !batchMode && (
                  <button
                    onClick={handleBatchGenerate}
                    className="px-3 py-1 bg-black text-white text-[12px] rounded-full active:scale-95 transition-transform flex items-center gap-1"
                  >
                    <Sparkles size={12} />
                    批量生成 ({batchQueue.length})
                  </button>
                )}
                {batchMode && (
                  <button
                    onClick={() => {
                      abortRef.current = true;
                    }}
                    className="px-3 py-1 bg-red-500 text-white text-[12px] rounded-full active:scale-95 transition-transform"
                  >
                    停止 ({batchProgress}/{batchQueue.length})
                  </button>
                )}
              </div>
            </div>

            <div className="px-4 grid grid-cols-4 gap-2 mb-4">
              {PRESET_EXPRESSIONS.map((expr) => {
                const isGenerating = generating === expr.label;
                const isGenerated = generated.some(
                  (s) => s.expression === expr.label
                );
                const isQueued = batchQueue.includes(expr.label);

                return (
                  <button
                    key={expr.label}
                    disabled={!!generating && !batchMode}
                    onClick={() => {
                      if (batchMode) return;
                      if (batchQueue.length > 0) {
                        toggleBatchItem(expr.label);
                      } else {
                        handleGenerate(expr.label, expr.prompt);
                      }
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      if (!batchMode) toggleBatchItem(expr.label);
                    }}
                    className={cn(
                      "relative flex flex-col items-center gap-1 p-2.5 rounded-xl transition-all active:scale-95",
                      isGenerating
                        ? "bg-black/5 ring-2 ring-black/20"
                        : isQueued
                        ? "bg-blue-50 ring-2 ring-blue-300"
                        : isGenerated
                        ? "bg-green-50"
                        : "bg-white hover:bg-gray-50 shadow-sm"
                    )}
                  >
                    {isQueued && (
                      <div className="absolute -top-1 -right-1 w-4 h-4 bg-blue-500 rounded-full flex items-center justify-center">
                        <Check size={10} className="text-white" />
                      </div>
                    )}
                    <span className="text-[20px]">{expr.emoji}</span>
                    <span className="text-[11px] text-gray-600">
                      {expr.label}
                    </span>
                    {isGenerating && (
                      <Loader2
                        size={14}
                        className="absolute top-1 right-1 animate-spin text-gray-400"
                      />
                    )}
                    {isGenerated && !isGenerating && (
                      <Check
                        size={12}
                        className="absolute top-1 right-1 text-green-500"
                      />
                    )}
                  </button>
                );
              })}

              {/* Custom Expression Button */}
              <button
                onClick={() => setShowCustom(true)}
                disabled={!!generating}
                className="flex flex-col items-center gap-1 p-2.5 rounded-xl bg-white hover:bg-gray-50 shadow-sm transition-all active:scale-95 border-2 border-dashed border-gray-200"
              >
                <Plus size={20} className="text-gray-400" />
                <span className="text-[11px] text-gray-400">自定义</span>
              </button>
            </div>

            {/* Batch hint */}
            <div className="px-4 mb-4">
              <p className="text-[11px] text-gray-400 text-center">
                点击单个生成 · 长按多选后批量生成
              </p>
            </div>
          </>
        )}

        {/* Error */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="mx-4 mb-4 p-3 bg-red-50 rounded-xl text-[13px] text-red-600 flex items-center justify-between"
            >
              <span>{error}</span>
              <button onClick={() => setError(null)}>
                <X size={14} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Generated Stickers Preview */}
        {generated.length > 0 && (
          <div className="px-4 mb-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[13px] font-bold text-gray-500 uppercase tracking-wider">
                已生成 ({generated.length})
              </span>
              {unsavedCount > 0 && (
                <button
                  onClick={handleSaveAll}
                  className="px-3 py-1 bg-green-500 text-white text-[12px] rounded-full active:scale-95 transition-transform flex items-center gap-1"
                >
                  <Download size={12} />
                  全部保存 ({unsavedCount})
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <AnimatePresence mode="popLayout">
                {generated.map((sticker) => (
                  <motion.div
                    key={sticker.id}
                    layout
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.8 }}
                    className={cn(
                      "relative bg-white rounded-xl overflow-hidden shadow-sm border group",
                      sticker.saved
                        ? "border-green-200"
                        : "border-gray-100"
                    )}
                  >
                    <div className="aspect-square p-1">
                      <img
                        src={sticker.url}
                        className="w-full h-full object-contain rounded-lg"
                        alt={sticker.expression}
                      />
                    </div>
                    {/* Label */}
                    <div className="px-2 py-1.5 text-center border-t border-gray-50">
                      <span className="text-[11px] text-gray-600">
                        {sticker.expression}
                      </span>
                    </div>
                    {/* Action Buttons */}
                    <div className="absolute top-1 right-1 flex gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                      {!sticker.saved && (
                        <button
                          onClick={() => handleSaveSingle(sticker)}
                          className="p-1.5 bg-green-500 text-white rounded-lg shadow-md active:scale-90 transition-transform"
                          title="保存到表情包"
                        >
                          <Download size={12} />
                        </button>
                      )}
                      <button
                        onClick={() => handleDownloadToDevice(sticker)}
                        className="p-1.5 bg-blue-500 text-white rounded-lg shadow-md active:scale-90 transition-transform"
                        title="保存到相册"
                      >
                        <Save size={12} />
                      </button>
                      <button
                        onClick={() => handleRegenerate(sticker)}
                        className="p-1.5 bg-white text-gray-600 rounded-lg shadow-md active:scale-90 transition-transform"
                        title="重新生成"
                        disabled={!!generating}
                      >
                        <RefreshCw size={12} />
                      </button>
                      <button
                        onClick={() =>
                          setGenerated((prev) =>
                            prev.filter((s) => s.id !== sticker.id)
                          )
                        }
                        className="p-1.5 bg-white text-red-400 rounded-lg shadow-md active:scale-90 transition-transform"
                        title="删除"
                      >
                        <X size={12} />
                      </button>
                    </div>
                    {/* Saved Badge */}
                    {sticker.saved && (
                      <div className="absolute top-1 left-1 p-1 bg-green-500 text-white rounded-full">
                        <Check size={10} />
                      </div>
                    )}
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        )}

        {/* Existing Stickers from this category */}
        {existingCategoryStickers.length > 0 && (
          <div className="px-4 mb-4">
            <span className="text-[13px] font-bold text-gray-500 uppercase tracking-wider mb-2 block">
              已保存的 {persona.name} 表情 ({existingCategoryStickers.length})
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              {existingCategoryStickers.map((sticker) => (
                <div
                  key={sticker.id}
                  className="aspect-square bg-white rounded-lg overflow-hidden shadow-sm border border-gray-100 p-0.5"
                >
                  <img
                    src={sticker.url}
                    className="w-full h-full object-contain rounded"
                    alt={sticker.description}
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Custom Expression Modal */}
      <AnimatePresence>
        {showCustom && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-[90] bg-black/40 flex items-end justify-center"
            onClick={() => setShowCustom(false)}
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 260 }}
              className="w-full bg-white rounded-t-3xl p-6 pb-[max(24px,env(safe-area-inset-bottom))]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-4">
                <span className="font-bold text-[17px]">自定义表情</span>
                <button
                  onClick={() => setShowCustom(false)}
                  className="p-2 -mr-2 rounded-full hover:bg-gray-100"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="text-[12px] text-gray-500 mb-1 block">
                    表情名称
                  </label>
                  <input
                    value={customLabel}
                    onChange={(e) => setCustomLabel(e.target.value)}
                    placeholder="如：吃西瓜"
                    className="w-full px-3 py-2.5 bg-gray-50 rounded-xl text-[15px] outline-none focus:ring-2 focus:ring-black/10"
                  />
                </div>
                <div>
                  <label className="text-[12px] text-gray-500 mb-1 block">
                    英文提示词
                  </label>
                  <textarea
                    value={customPrompt}
                    onChange={(e) => setCustomPrompt(e.target.value)}
                    placeholder="如：eating watermelon, happy, juice dripping"
                    rows={3}
                    className="w-full px-3 py-2.5 bg-gray-50 rounded-xl text-[15px] outline-none focus:ring-2 focus:ring-black/10 resize-none font-mono"
                  />
                </div>
                <button
                  onClick={handleCustomGenerate}
                  disabled={!customPrompt.trim() || !!generating}
                  className="w-full py-3 bg-black text-white rounded-xl font-bold text-[15px] active:scale-[0.98] transition-transform disabled:opacity-40 flex items-center justify-center gap-2"
                >
                  <Wand2 size={16} />
                  生成
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};