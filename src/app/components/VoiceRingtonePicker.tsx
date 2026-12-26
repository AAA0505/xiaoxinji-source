/**
 * VoiceRingtonePicker — Bottom sheet that lets users preview, trim, and save
 * a TTS voice message as a custom ringtone.
 *
 * Features:
 *  - Waveform visualization extracted via Web Audio API
 *  - Draggable start/end trim handles (touch + mouse)
 *  - Preview plays only the selected range
 *  - Max 30 s clip; auto-clamps long audio
 *  - Category picker (message / voice call / video call / outgoing)
 *  - Encodes trimmed audio to WAV (16-bit mono 22050 Hz) for storage
 */

import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion } from "motion/react";
import { Bell, Phone, Video, PhoneOutgoing, Play, Pause, Scissors, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { saveVoiceAsRingtone, loadRingtoneSettings, saveRingtoneSettings, MAX_RINGTONE_SECONDS, type SoundCategory } from "./ringtones";

// ─── Constants ───────────────────────────────────
const WAVEFORM_BARS = 80;
const TARGET_SAMPLE_RATE = 22050;

// ─── WAV encoding ────────────────────────────────
function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);          // chunk size
  view.setUint16(20, 1, true);           // PCM
  view.setUint16(22, 1, true);           // mono
  view.setUint32(24, sampleRate, true);   // sample rate
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true);           // block align
  view.setUint16(34, 16, true);          // bits per sample
  writeStr(36, "data");
  view.setUint32(40, numSamples * 2, true);
  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
    offset += 2;
  }
  return new Blob([buffer], { type: "audio/wav" });
}

// ─── Waveform extraction ─────────────────────────
function extractPeaks(buffer: AudioBuffer, numBars: number): number[] {
  const raw = buffer.getChannelData(0);
  const step = Math.floor(raw.length / numBars);
  const peaks: number[] = [];
  for (let i = 0; i < numBars; i++) {
    let max = 0;
    const start = i * step;
    const end = Math.min(start + step, raw.length);
    for (let j = start; j < end; j++) {
      const abs = Math.abs(raw[j]);
      if (abs > max) max = abs;
    }
    peaks.push(max);
  }
  // Normalize 0–1
  const globalMax = Math.max(...peaks, 0.01);
  return peaks.map(p => p / globalMax);
}

// ─── Resample to target sample rate ──────────────
function resampleMono(buffer: AudioBuffer, targetRate: number): Float32Array {
  const src = buffer.getChannelData(0);
  const srcRate = buffer.sampleRate;
  if (srcRate === targetRate) return src;
  const ratio = srcRate / targetRate;
  const outLen = Math.ceil(src.length / ratio);
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const srcIdx = i * ratio;
    const idx = Math.floor(srcIdx);
    const frac = srcIdx - idx;
    const a = src[idx] ?? 0;
    const b = src[Math.min(idx + 1, src.length - 1)] ?? 0;
    out[i] = a + (b - a) * frac;
  }
  return out;
}

// ─── Component ───────────────────────────────────
interface Props {
  audioUrl: string;      // base64 data URL (mp3)
  personaId: string;     // persona id — to auto-set ringtone for this character
  personaName: string;
  onClose: () => void;
}

const CATEGORIES: { cat: SoundCategory; label: string; desc: string; Icon: React.ElementType }[] = [
  { cat: "message",   label: "消息提示音",   desc: "收到新消息时播放",     Icon: Bell },
  { cat: "voiceCall", label: "语音来电铃声", desc: "语音通话来电时播放", Icon: Phone },
  { cat: "videoCall", label: "视频来电铃声", desc: "视频通话来电时播放", Icon: Video },
  { cat: "outgoing",  label: "去电提示音",   desc: "拨出通话时播放",     Icon: PhoneOutgoing },
];

export const VoiceRingtonePicker: React.FC<Props> = ({ audioUrl, personaId, personaName, onClose }) => {
  // ─── Decode state ──────────────────────────────
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [waveform, setWaveform] = useState<number[]>([]);
  const [duration, setDuration] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // ─── Trim state (seconds) ──────────────────────
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);

  // ─── Playback state ────────────────────────────
  const [isPlaying, setIsPlaying] = useState(false);
  const [playProgress, setPlayProgress] = useState(0); // 0–1 within selection
  const playCtxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const startTimeRef = useRef(0);
  const rafRef = useRef(0);

  // ─── Saving state ──────────────────────────────
  const [saving, setSaving] = useState(false);
  const [autoSetForCharacter, setAutoSetForCharacter] = useState(true);

  // ─── Waveform container ref ────────────────────
  const waveContainerRef = useRef<HTMLDivElement>(null);

  // ─── Decode audio on mount ─────────────────────
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const resp = await fetch(audioUrl);
        const arrBuf = await resp.arrayBuffer();
        const ctx = new AudioContext();
        const decoded = await ctx.decodeAudioData(arrBuf);
        await ctx.close();
        if (cancelled) return;

        setAudioBuffer(decoded);
        setDuration(decoded.duration);
        setWaveform(extractPeaks(decoded, WAVEFORM_BARS));
        setTrimStart(0);
        setTrimEnd(Math.min(decoded.duration, MAX_RINGTONE_SECONDS));
        setLoading(false);
      } catch {
        if (!cancelled) {
          setError("无法解析音频文件");
          setLoading(false);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [audioUrl]);

  // ─── Cleanup on unmount ────────────────────────
  useEffect(() => {
    return () => {
      stopPlayback();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ─── Playback ──────────────────────────────────
  const stopPlayback = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    if (sourceRef.current) {
      try { sourceRef.current.stop(); } catch {}
      sourceRef.current = null;
    }
    if (playCtxRef.current && playCtxRef.current.state !== "closed") {
      playCtxRef.current.close().catch(() => {});
      playCtxRef.current = null;
    }
    setIsPlaying(false);
    setPlayProgress(0);
  }, []);

  const handlePlayPause = useCallback(() => {
    if (isPlaying) {
      stopPlayback();
      return;
    }
    if (!audioBuffer) return;

    const ctx = new AudioContext();
    playCtxRef.current = ctx;
    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);

    const selDuration = trimEnd - trimStart;
    source.start(0, trimStart, selDuration);
    sourceRef.current = source;
    startTimeRef.current = ctx.currentTime;

    setIsPlaying(true);

    const tick = () => {
      if (!playCtxRef.current) return;
      const elapsed = playCtxRef.current.currentTime - startTimeRef.current;
      const progress = Math.min(elapsed / selDuration, 1);
      setPlayProgress(progress);
      if (progress >= 1) {
        stopPlayback();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    source.onended = () => {
      stopPlayback();
    };
  }, [isPlaying, audioBuffer, trimStart, trimEnd, stopPlayback]);

  // ─── Trim handle drag (document-level pointer events) ─────────
  // Use refs so document-level listeners always read fresh values
  const draggingRef = useRef<"start" | "end" | null>(null);
  const trimStartRef = useRef(trimStart);
  const trimEndRef = useRef(trimEnd);
  const durationRef = useRef(duration);
  const isPlayingRef = useRef(isPlaying);
  trimStartRef.current = trimStart;
  trimEndRef.current = trimEnd;
  durationRef.current = duration;
  isPlayingRef.current = isPlaying;

  const pxToTime = useCallback((clientX: number): number => {
    if (!waveContainerRef.current || durationRef.current === 0) return 0;
    const rect = waveContainerRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return ratio * durationRef.current;
  }, []);

  const handlePointerDown = useCallback((which: "start" | "end") => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    draggingRef.current = which;

    const onMove = (ev: PointerEvent) => {
      if (!draggingRef.current) return;
      ev.preventDefault();
      const time = pxToTime(ev.clientX);
      const minClip = 0.5;
      if (draggingRef.current === "start") {
        const clamped = Math.max(0, Math.min(time, trimEndRef.current - minClip));
        if (trimEndRef.current - clamped > MAX_RINGTONE_SECONDS) return;
        setTrimStart(clamped);
      } else {
        const clamped = Math.min(durationRef.current, Math.max(time, trimStartRef.current + minClip));
        if (clamped - trimStartRef.current > MAX_RINGTONE_SECONDS) return;
        setTrimEnd(clamped);
      }
      if (isPlayingRef.current) stopPlayback();
    };

    const onUp = () => {
      draggingRef.current = null;
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onUp);
    };

    document.addEventListener("pointermove", onMove, { passive: false });
    document.addEventListener("pointerup", onUp);
    document.addEventListener("pointercancel", onUp);
  }, [pxToTime, stopPlayback]);

  // ─── Save ──────────────────────────────────────
  const handleSave = useCallback(async (cat: SoundCategory, label: string) => {
    if (!audioBuffer) return;
    setSaving(true);
    try {
      // Determine if we need to trim
      const needsTrim = trimStart > 0.05 || (duration - trimEnd) > 0.05;
      let dataUrl: string;
      let mimeType: string;

      if (!needsTrim) {
        // Use the original MP3 data URL as-is
        dataUrl = audioUrl;
        mimeType = "audio/mpeg";
      } else {
        // Trim & encode to WAV
        const srcRate = audioBuffer.sampleRate;
        const startSample = Math.floor(trimStart * srcRate);
        const endSample = Math.min(Math.floor(trimEnd * srcRate), audioBuffer.length);
        const sliceLen = endSample - startSample;

        // Extract mono slice from original buffer
        const fullChannel = audioBuffer.getChannelData(0);
        const slice = fullChannel.slice(startSample, startSample + sliceLen);

        // Create a temporary AudioBuffer for resampling
        const tmpCtx = new OfflineAudioContext(1, sliceLen, srcRate);
        const tmpBuf = tmpCtx.createBuffer(1, sliceLen, srcRate);
        tmpBuf.getChannelData(0).set(slice);

        // Resample to target rate
        const resampled = resampleMono(tmpBuf, TARGET_SAMPLE_RATE);

        // Encode to WAV
        const wavBlob = encodeWav(resampled, TARGET_SAMPLE_RATE);
        dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = () => reject("编码失败");
          reader.readAsDataURL(wavBlob);
        });
        mimeType = "audio/wav";
      }

      const selDur = (trimEnd - trimStart).toFixed(1);
      const result = await saveVoiceAsRingtone(
        dataUrl,
        cat,
        `${personaName}的语音 (${selDur}s)`,
        mimeType,
      );

      if (typeof result === "string") {
        toast.error(result);
      } else {
        // Auto-set as this character's ringtone for the chosen category
        if (autoSetForCharacter) {
          const settings = loadRingtoneSettings();
          if (!settings.perCharacter[personaId]) {
            settings.perCharacter[personaId] = {};
          }
          settings.perCharacter[personaId][cat] = result.id;
          saveRingtoneSettings(settings);
        }

        toast.success(
          autoSetForCharacter
            ? `已设为 ${personaName} 的${label}`
            : `铃声已保存`
        );
        onClose();
      }
    } catch {
      toast.error("保存失败，请重试");
    } finally {
      setSaving(false);
    }
  }, [audioBuffer, trimStart, trimEnd, duration, audioUrl, personaId, personaName, onClose, autoSetForCharacter]);

  // ─── Derived values ────────────────────────────
  const selDuration = trimEnd - trimStart;
  const startPct = duration > 0 ? (trimStart / duration) * 100 : 0;
  const endPct = duration > 0 ? (trimEnd / duration) * 100 : 100;
  const progressPct = startPct + playProgress * (endPct - startPct);

  const fmt = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = Math.floor(s % 60);
    const frac = Math.floor((s % 1) * 10);
    return mins > 0 ? `${mins}:${String(secs).padStart(2, "0")}.${frac}` : `${secs}.${frac}`;
  };

  // ─── Render ────────────────────────────────────
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[200] flex items-end justify-center bg-black/40 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 400 }}
        animate={{ y: 0 }}
        exit={{ y: 400 }}
        transition={{ type: "spring", damping: 30, stiffness: 300 }}
        onClick={(e: React.MouseEvent) => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-t-3xl overflow-hidden"
      >
        {/* Drag handle */}
        <div className="pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1 bg-gray-200 rounded-full" />
        </div>

        <div className="px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
          {/* Title */}
          <h3 className="text-[16px] text-center text-[#1a1a1a] mb-0.5" style={{ fontWeight: 700 }}>
            <Scissors size={14} className="inline mr-1.5 -mt-0.5" />
            设为铃声
          </h3>
          <p className="text-[12px] text-gray-400 text-center mb-3">
            {personaName}的语音 · {loading ? "..." : `${duration.toFixed(1)}s`}
          </p>

          {/* Loading / Error */}
          {loading && (
            <div className="flex items-center justify-center h-[120px] text-gray-400 gap-2">
              <Loader2 size={20} className="animate-spin" />
              <span className="text-[13px]">解析音频中...</span>
            </div>
          )}
          {error && (
            <div className="flex items-center justify-center h-[120px] text-red-400 text-[13px]">
              {error}
            </div>
          )}

          {/* Waveform + Trim */}
          {!loading && !error && (
            <>
              {/* Waveform area */}
              <div
                ref={waveContainerRef}
                className="relative h-[80px] mb-2 select-none touch-none"
              >
                {/* Dimmed overlay left */}
                <div
                  className="absolute top-0 bottom-0 left-0 bg-black/10 rounded-l-lg z-10 pointer-events-none"
                  style={{ width: `${startPct}%` }}
                />
                {/* Dimmed overlay right */}
                <div
                  className="absolute top-0 bottom-0 right-0 bg-black/10 rounded-r-lg z-10 pointer-events-none"
                  style={{ width: `${100 - endPct}%` }}
                />

                {/* Playback progress line */}
                {isPlaying && (
                  <div
                    className="absolute top-0 bottom-0 w-[2px] bg-[#07C160] z-30 pointer-events-none"
                    style={{ left: `${progressPct}%` }}
                  />
                )}

                {/* Waveform bars */}
                <div className="absolute inset-0 flex items-center gap-px px-0.5">
                  {waveform.map((peak, i) => {
                    const barPct = ((i + 0.5) / WAVEFORM_BARS) * 100;
                    const inSelection = barPct >= startPct && barPct <= endPct;
                    const isPlayed = isPlaying && barPct <= progressPct;
                    return (
                      <div
                        key={i}
                        className="flex-1 rounded-full transition-colors duration-100"
                        style={{
                          height: `${Math.max(4, peak * 64)}px`,
                          backgroundColor: isPlayed
                            ? "#07C160"
                            : inSelection
                            ? "#1a1a1a"
                            : "#d1d5db",
                        }}
                      />
                    );
                  })}
                </div>

                {/* Start handle — 44px touch target, 14px visual */}
                <div
                  className="absolute top-0 bottom-0 z-20 flex items-center justify-center cursor-ew-resize"
                  style={{ left: `${startPct}%`, transform: "translateX(-50%)", width: 44 }}
                  onPointerDown={handlePointerDown("start")}
                >
                  <div className="w-[14px] h-[36px] bg-[#1a1a1a] rounded-full flex items-center justify-center shadow-lg pointer-events-none">
                    <div className="w-[2px] h-[14px] bg-white/60 rounded-full" />
                  </div>
                </div>

                {/* End handle — 44px touch target, 14px visual */}
                <div
                  className="absolute top-0 bottom-0 z-20 flex items-center justify-center cursor-ew-resize"
                  style={{ left: `${endPct}%`, transform: "translateX(-50%)", width: 44 }}
                  onPointerDown={handlePointerDown("end")}
                >
                  <div className="w-[14px] h-[36px] bg-[#1a1a1a] rounded-full flex items-center justify-center shadow-lg pointer-events-none">
                    <div className="w-[2px] h-[14px] bg-white/60 rounded-full" />
                  </div>
                </div>

                {/* Selected region border */}
                <div
                  className="absolute top-0 bottom-0 border-y-2 border-[#1a1a1a]/30 pointer-events-none z-[15]"
                  style={{ left: `${startPct}%`, right: `${100 - endPct}%` }}
                />
              </div>

              {/* Time info + Play button */}
              <div className="flex items-center justify-between mb-3">
                <div className="text-[11px] text-gray-400 flex items-center gap-1.5">
                  <span>{fmt(trimStart)}</span>
                  <span className="text-gray-300">—</span>
                  <span>{fmt(trimEnd)}</span>
                  <span className="ml-1 px-1.5 py-0.5 bg-gray-100 rounded text-[10px] text-gray-500" style={{ fontWeight: 600 }}>
                    {selDuration.toFixed(1)}s
                  </span>
                  {selDuration >= MAX_RINGTONE_SECONDS && (
                    <span className="text-orange-400 text-[10px]" style={{ fontWeight: 600 }}>上限</span>
                  )}
                </div>
                <button
                  onClick={handlePlayPause}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1a1a1a] text-white rounded-full text-[12px] active:scale-95 transition-transform"
                  style={{ fontWeight: 600 }}
                >
                  {isPlaying ? (
                    <><Pause size={12} /> 停止</>
                  ) : (
                    <><Play size={12} className="ml-0.5" /> 试听</>
                  )}
                </button>
              </div>

              {/* Divider */}
              <div className="h-px bg-gray-100 mb-3" />

              {/* Category selection */}
              <p className="text-[11px] text-gray-400 mb-2" style={{ fontWeight: 600 }}>选择铃声类型</p>
              <div className="space-y-2 mb-2">
                {CATEGORIES.map(({ cat, label, desc, Icon }) => (
                  <button
                    key={cat}
                    disabled={saving}
                    onClick={() => handleSave(cat, label)}
                    className="w-full flex items-center gap-3 px-4 py-2.5 bg-gray-50 hover:bg-gray-100 active:bg-gray-200 rounded-xl transition-colors text-left disabled:opacity-50"
                  >
                    <div className="w-8 h-8 rounded-full bg-[#1a1a1a] text-white flex items-center justify-center shrink-0">
                      <Icon size={14} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[13px] text-[#1a1a1a]" style={{ fontWeight: 600 }}>{label}</div>
                      <div className="text-[10px] text-gray-400">{desc}</div>
                    </div>
                    {saving && (
                      <Loader2 size={14} className="animate-spin text-gray-400 shrink-0" />
                    )}
                  </button>
                ))}
              </div>

              {/* Auto-set toggle */}
              <label className="flex items-center justify-between px-1 py-1.5 mb-1 cursor-pointer">
                <span className="text-[12px] text-gray-500">
                  同时设为 <span style={{ fontWeight: 600 }}>{personaName}</span> 的专属铃声
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoSetForCharacter}
                  onClick={() => setAutoSetForCharacter(v => !v)}
                  className={`relative w-[38px] h-[22px] rounded-full transition-colors duration-200 shrink-0 ml-3 ${
                    autoSetForCharacter ? "bg-[#07C160]" : "bg-gray-200"
                  }`}
                >
                  <span
                    className={`absolute top-[2px] w-[18px] h-[18px] bg-white rounded-full shadow transition-transform duration-200 ${
                      autoSetForCharacter ? "translate-x-[18px]" : "translate-x-[2px]"
                    }`}
                  />
                </button>
              </label>
            </>
          )}

          {/* Cancel */}
          <button
            onClick={onClose}
            className="w-full py-2.5 text-center text-[14px] text-gray-400 hover:text-gray-600 transition-colors"
          >
            取消
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};

export default VoiceRingtonePicker;