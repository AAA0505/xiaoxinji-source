import React, { useState, useEffect, useRef, useCallback } from "react";
import { PhoneContainer } from "@/app/components/PhoneContainer";
import { HomeScreen } from "@/app/components/HomeScreen";
import { ChatApp } from "@/app/components/ChatApp";
import { SMSApp } from "@/app/components/SMSApp";
import { SettingsApp } from "@/app/components/SettingsApp";
import { MusicApp, Track } from "@/app/components/MusicApp";
import { DynamicIsland } from "@/app/components/DynamicIsland";
import { PWAHead } from "@/app/components/PWAHead";
import { InstallPrompt } from "@/app/components/InstallPrompt";
import { ReloadPrompt } from "@/app/components/ReloadPrompt";
import { motion, AnimatePresence } from "motion/react";
import { Image as ImageIcon, ChevronLeft } from "lucide-react";
import { runBackgroundSimulation } from "@/app/components/BackgroundSimulation";
import { Persona } from "@/app/components/types";
import { INITIAL_PERSONAS } from "@/app/components/data";
import { SplashScreen } from "@/app/components/SplashScreen";
import { Toaster } from "sonner";
import { DOMErrorBoundary } from "@/app/components/DOMErrorBoundary";
import { NotificationBanner } from "@/app/components/NotificationBanner";

import { callAI } from "@/app/components/ChatAppHelper";
import { Message, UserMask } from "@/app/components/types";
import { INITIAL_USER_MASKS, INITIAL_MESSAGES, INITIAL_ACTIVE_CHATS } from "@/app/components/data";
import { safeJsonParse } from "@/app/components/safeStorage";
import { migrateLocalStorageToDexie } from "@/app/components/dbMigration";
import { dualSave, dualRemove, dualLoad } from "@/app/components/dbStorage";
import { isNotificationSupported, requestNotificationPermission, setSystemNotifEnabled } from "@/app/components/systemNotification";

// Placeholder for other apps
const PlaceholderApp: React.FC<{ name: string; icon: React.ReactNode; color: string; onBack?: () => void }> = ({ name, icon, color, onBack }) => (
  <div className="w-full h-full bg-white flex flex-col items-center justify-center relative">
    {/* Back Button */}
    {onBack && (
      <div className="absolute top-0 left-0 right-0 h-14 px-4 flex items-center z-10">
        <button
          onClick={onBack}
          className="p-2 -ml-1 rounded-full hover:bg-gray-100 text-gray-900 transition-colors"
        >
          <ChevronLeft size={24} />
        </button>
      </div>
    )}
    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-4 text-gray-400">
      <div className="p-4 rounded-2xl" style={{ backgroundColor: color }}>
        {React.cloneElement(icon as React.ReactElement, { color: "white", size: 48 })}
      </div>
      <span className="text-xl font-medium">{name}</span>
      <p className="text-sm">Not implemented yet</p>
    </div>
  </div>
);

const DATA_VERSION = "2026-02-05_v3"; // Bump this to force data migration

// Force clean HMR re-evaluation after restore
export default function App() {
  const [currentApp, setCurrentApp] = useState<string | null>(null);
  // Keep a ref in sync so popstate handler always reads the latest value
  const currentAppRef = useRef<string | null>(null);
  useEffect(() => { currentAppRef.current = currentApp; }, [currentApp]);

  // Track the active chat session ID (set by ChatApp) for notification suppression
  const [activeChatSessionId, setActiveChatSessionId] = useState<string | null>(null);

  // --- iOS-style Edge Swipe Back Gesture ---
  const swipeRef = useRef({ startX: 0, startY: 0, isEdge: false, locked: false });
  const [swipeX, setSwipeX] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  // Refs mirror the React state so touch handlers always read latest values
  // (React setState is async — consecutive rapid swipes would read stale closures)
  const swipeXRef = useRef(0);
  const isSwipingRef = useRef(false);
  // Each app can register an internal "back" handler via this ref.
  // The handler returns true if it consumed the back (internal navigation),
  // false if the parent should handle it (go to home screen).
  const appBackHandlerRef = useRef<(() => boolean) | null>(null);
  // Separate back handler ref for always-mounted ChatApp
  const chatBackHandlerRef = useRef<(() => boolean) | null>(null);
  // Helper: get the active back handler based on current app
  const getActiveBackHandler = useCallback(() => {
    if (currentAppRef.current === "chat") return chatBackHandlerRef.current;
    return appBackHandlerRef.current;
  }, []);
  // Flag: are we navigating via our own touch-swipe? If so, suppress popstate handling.
  const swipeNavigatingRef = useRef(false);

  const handleSwipeTouchStart = useCallback((e: React.TouchEvent) => {
    if (!currentAppRef.current) return;
    const touch = e.touches[0];
    const isLeftEdge = touch.clientX < 28;
    swipeRef.current = { startX: touch.clientX, startY: touch.clientY, isEdge: isLeftEdge, locked: false };
  }, []);

  const handleSwipeTouchMove = useCallback((e: React.TouchEvent) => {
    if (!currentAppRef.current || !swipeRef.current.isEdge) return;
    const touch = e.touches[0];
    const dx = touch.clientX - swipeRef.current.startX;
    const dy = Math.abs(touch.clientY - swipeRef.current.startY);
    // Lock direction: if vertical movement is dominant, cancel edge swipe
    if (!swipeRef.current.locked) {
      if (dy > 15 && dy > Math.abs(dx)) { swipeRef.current.isEdge = false; return; }
      if (Math.abs(dx) > 10) swipeRef.current.locked = true;
    }
    if (dx > 0) {
      swipeXRef.current = dx;
      isSwipingRef.current = true;
      setSwipeX(dx);
      setIsSwiping(true);
    }
  }, []);

  const handleSwipeTouchEnd = useCallback(() => {
    // Read from refs (always up-to-date) instead of React state (may be stale)
    if (!isSwipingRef.current) { swipeRef.current.isEdge = false; return; }
    const currentSwipeX = swipeXRef.current;
    const threshold = window.innerWidth * 0.3;
    if (currentSwipeX > threshold) {
      // Try internal app navigation first (e.g. chat detail → chat list)
      const activeBackHandler = getActiveBackHandler();
      if (activeBackHandler && activeBackHandler()) {
        // Internal back was handled — snap back without leaving the app
        swipeXRef.current = 0;
        isSwipingRef.current = false;
        setSwipeX(0);
        setIsSwiping(false);
      } else {
        // No internal navigation — animate out and go to home screen
        swipeXRef.current = window.innerWidth;
        setSwipeX(window.innerWidth);
        setTimeout(() => {
          // Navigate via history.back() so our popstate handler stays in sync.
          if (historyDepthRef.current > 0) {
            swipeNavigatingRef.current = true;
            window.history.back(); // triggers popstate → setCurrentApp(null)
          } else {
            // Depth already 0 (edge case) — just go home directly
            setCurrentApp(null);
          }
          swipeXRef.current = 0;
          isSwipingRef.current = false;
          setSwipeX(0);
          setIsSwiping(false);
        }, 250);
      }
    } else {
      swipeXRef.current = 0;
      isSwipingRef.current = false;
      setSwipeX(0);
      setIsSwiping(false);
    }
    swipeRef.current.isEdge = false;
  }, [getActiveBackHandler]);

  // --- PWA History-based Back Navigation ---
  // iOS standalone PWA intercepts the native edge-swipe gesture and fires
  // history.back() instead of touch events. We push a "guard" history state
  // on mount so the home screen can never be exited by the back gesture,
  // and push additional states when navigating into apps.
  const historyDepthRef = useRef(0);
  const isPopstateHandlingRef = useRef(false);

  // On mount: replace the initial entry and push TWO guard states.
  // Two guards provide a buffer so iOS can't close the PWA before JS
  // re-pushes a guard (iOS may close PWA instantly when history is exhausted).
  const guardCountRef = useRef(0);
  const ensureGuards = useCallback(() => {
    // Always maintain 2 guard entries on the home screen
    while (guardCountRef.current < 2) {
      window.history.pushState({ xiaoxinji: 'guard', n: guardCountRef.current }, '');
      guardCountRef.current += 1;
    }
  }, []);

  useEffect(() => {
    window.history.replaceState({ xiaoxinji: 'base' }, '');
    guardCountRef.current = 0;
    ensureGuards();
  }, [ensureGuards]);

  // Push a history entry (called when navigating deeper)
  const pushHistoryState = useCallback(() => {
    historyDepthRef.current += 1;
    window.history.pushState({ depth: historyDepthRef.current, app: true }, '');
  }, []);

  // When entering an app from home, push a history state.
  // Also clear stale back handler to prevent wrong app's handler from firing.
  const originalSetCurrentApp = setCurrentApp;
  const wrappedSetCurrentApp = useCallback((app: string | null) => {
    if (app && !isPopstateHandlingRef.current) {
      pushHistoryState();
      // Clear any stale back handler from previous app
      appBackHandlerRef.current = null;
    }
    originalSetCurrentApp(app);
  }, [pushHistoryState, originalSetCurrentApp]);

  // Listen for popstate (iOS native back gesture / Android back button).
  // Uses refs exclusively — NO closure over currentApp, so NO stale captures.
  useEffect(() => {
    const handlePopstate = () => {
      // Suppress during UI-button-triggered history cleanup
      if (isPopstateHandlingRef.current) return;

      if (historyDepthRef.current > 0) {
        // Inside an app — handle back navigation
        historyDepthRef.current -= 1;
        isPopstateHandlingRef.current = true;

        // Try internal app back handler first
        const activeBackHandler = getActiveBackHandler();
        if (activeBackHandler && activeBackHandler()) {
          // Internal back consumed — push a new state to keep stack ready.
          // Use setTimeout(0) to avoid calling pushState synchronously inside
          // a popstate handler — iOS Safari may swallow the next popstate event
          // if we push synchronously here, breaking consecutive back gestures.
          setTimeout(() => pushHistoryState(), 0);
        } else if (currentAppRef.current) {
          // No internal navigation — go to home screen
          setCurrentApp(null);
        }

        isPopstateHandlingRef.current = false;
        swipeNavigatingRef.current = false;
      } else {
        // Already on home screen — re-push guard to prevent PWA exit
        guardCountRef.current = 0;
        ensureGuards();
      }
    };

    window.addEventListener('popstate', handlePopstate);
    return () => window.removeEventListener('popstate', handlePopstate);
  }, [pushHistoryState, ensureGuards, getActiveBackHandler]); // removed currentApp dep — use ref instead

  // When returning to home via UI back button (not via popstate),
  // clean up history stack to prevent stale entries accumulating.
  // Also replenish guard entries when arriving at home.
  useEffect(() => {
    if (!currentApp) {
      if (historyDepthRef.current > 0) {
        // Pop all stale app entries by going back to guard level
        const staleCount = historyDepthRef.current;
        historyDepthRef.current = 0;
        // Suppress popstate handler while we clean up
        isPopstateHandlingRef.current = true;
        for (let i = 0; i < staleCount; i++) {
          window.history.back();
        }
        // After cleanup, replenish guards
        setTimeout(() => {
          isPopstateHandlingRef.current = false;
          guardCountRef.current = 0;
          ensureGuards();
        }, 150);
      } else {
        // Arrived at home via popstate — guards may have been consumed.
        // Replenish after a tick so the history stack settles.
        setTimeout(() => {
          if (!currentAppRef.current) {
            guardCountRef.current = 0;
            ensureGuards();
          }
        }, 50);
      }
    }
  }, [currentApp, ensureGuards]);

  // --- Splash Screen ---
  const [showSplash, setShowSplash] = useState(() => {
    if (typeof window !== 'undefined') {
      // Skip splash in iframe (e.g., Figma Make preview sandbox)
      try { if (window.self !== window.top) return false; } catch { return false; }
      // Only show splash once per session
      return !sessionStorage.getItem("splash_shown");
    }
    return true;
  });

  const handleSplashFinished = () => {
    setShowSplash(false);
    sessionStorage.setItem("splash_shown", "1");
  };

  // --- Version Check & Migration ---
  // NOTE: Previously this block called dualRemove("chat_personas") which DESTROYED
  // all user-created characters on every version bump. This was the root cause of
  // "characters disappear after update" bug. Now we only log the version transition
  // and preserve all user data. If structural migration is needed in the future,
  // add targeted migration logic here (e.g., add new fields to existing personas).
  useEffect(() => {
    const savedVersion = localStorage.getItem("app_data_version");
    if (savedVersion !== DATA_VERSION) {
        console.log(`[Migration] Version change: ${savedVersion} → ${DATA_VERSION}`);
        
        // Preserve all user data — do NOT clear personas, sessions, or messages.
        // Only update the version marker.
        dualSave("app_data_version", DATA_VERSION);
    }
  }, []);

  // --- Dexie IndexedDB Migration ---
  const [dbReady, setDbReady] = useState(false);
  useEffect(() => {
    migrateLocalStorageToDexie().then((result) => {
      if (result.success) {
        console.log('[App] Dexie DB ready. Migration summary:', result.summary);
      } else {
        console.warn('[App] Dexie migration had errors:', result.errors);
      }
      setDbReady(true);
    }).catch((e) => {
      console.error('[App] Dexie migration failed:', e);
      setDbReady(true); // Still proceed - localStorage is fallback
    });
  }, []);

  // Initialize heroBg from localStorage if available
  const [heroBg, setHeroBg] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
        return localStorage.getItem('heroBg');
    }
    return null;
  });
  const [isFullScreen, setIsFullScreen] = useState(() => {
    // Default to fullscreen mode; also auto-detect PWA standalone mode
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('app_fullscreen');
      if (saved !== null) return saved === 'true';
      // PWA standalone mode → always fullscreen
      if (window.matchMedia('(display-mode: standalone)').matches || 
          (window.navigator as any).standalone === true) {
        return true;
      }
    }
    return true; // Default: fullscreen
  });

  // Persist fullscreen preference
  useEffect(() => {
    dualSave('app_fullscreen', isFullScreen);
  }, [isFullScreen]);

  // --- Shared Data ---
  const [personas, setPersonas] = useState<Persona[]>(() => {
      if (typeof window !== 'undefined') {
          const saved = localStorage.getItem("chat_personas");
          return saved ? safeJsonParse(saved, INITIAL_PERSONAS) : INITIAL_PERSONAS;
      }
      return INITIAL_PERSONAS;
  });

  const [pendingChatAction, setPendingChatAction] = useState<any>(null);
  const [listeningPersona, setListeningPersona] = useState<Persona | null>(null);
  const [isInviting, setIsInviting] = useState(false);

  // --- One-time notification permission prompt ---
  const [showNotifPrompt, setShowNotifPrompt] = useState(false);

  useEffect(() => {
    // Show a gentle notification permission prompt after the user has opened
    // the chat app at least once AND hasn't been prompted yet.
    // We delay to avoid being intrusive on first launch.
    if (currentApp === "chat" && isNotificationSupported()) {
      const prompted = localStorage.getItem("notif_prompt_shown");
      if (!prompted && Notification.permission === "default") {
        // Wait 3 seconds after entering chat for the first time
        const timer = setTimeout(() => {
          if (Notification.permission === "default") {
            setShowNotifPrompt(true);
          }
        }, 3000);
        return () => clearTimeout(timer);
      }
    }
  }, [currentApp]);

  const handleNotifPromptAccept = async () => {
    const result = await requestNotificationPermission();
    if (result === "granted") {
      setSystemNotifEnabled(true);
    }
    localStorage.setItem("notif_prompt_shown", "1");
    setShowNotifPrompt(false);
  };

  const handleNotifPromptDismiss = () => {
    localStorage.setItem("notif_prompt_shown", "1");
    setShowNotifPrompt(false);
  };

  // Listen for SW notification click messages to navigate to the right chat
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      if (event.data?.type === 'NOTIFICATION_CLICK') {
        const { sessionId, personaId } = event.data;
        if (personaId) {
          setPendingChatAction({ type: 'openChat', personaId, sessionId });
        }
        wrappedSetCurrentApp("chat");
      }
    };
    navigator.serviceWorker?.addEventListener('message', handler);
    return () => navigator.serviceWorker?.removeEventListener('message', handler);
  }, [wrappedSetCurrentApp]);

  // Update localStorage when heroBg changes
  useEffect(() => {
    if (heroBg) {
        dualSave('heroBg', heroBg);
    } else {
        dualRemove('heroBg');
    }
  }, [heroBg]);

  // --- Music Player State ---
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  // --- Global CSS Injection ---
  const [customCss, setCustomCss] = useState<string>(() => {
      if (typeof window !== 'undefined') {
          return localStorage.getItem("app_custom_css") || "";
      }
      return "";
  });

  useEffect(() => {
      const styleId = 'app-custom-css';
      let style = document.getElementById(styleId) as HTMLStyleElement;
      if (!style) {
          style = document.createElement('style');
          style.id = styleId;
          // Append to end of body (not head) to guarantee highest cascade priority
          // and avoid iOS Safari issues with <style> in <head>
          document.body.appendChild(style);
      }
      // Use textContent instead of innerHTML — innerHTML is unreliable on iOS Safari
      // for <style> elements and can silently fail to apply CSS rules
      style.textContent = customCss;
  }, [customCss]);

  // --- Restore custom font on every app startup (not just when Settings opens) ---
  useEffect(() => {
      const restoreFont = async () => {
          let name = localStorage.getItem("app_custom_font_name");
          let url = localStorage.getItem("app_custom_font_url");
          // Dexie fallback if localStorage was cleared
          if (!name || !url) {
              try {
                  const dName = await dualLoad<string>("app_custom_font_name", "");
                  const dUrl = await dualLoad<string>("app_custom_font_url", "");
                  if (dName && dUrl) { name = dName; url = dUrl; }
              } catch {}
          }
          if (name && url && !document.getElementById("custom-font-style")) {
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
          }
      };
      restoreFont();
  }, []);

  // --- Restore font size scale on startup ---
  useEffect(() => {
      const restoreFontSize = async () => {
          let saved = localStorage.getItem("app_font_size_scale");
          if (!saved) {
              try {
                  saved = await dualLoad<string>("app_font_size_scale", "");
              } catch {}
          }
          if (saved) {
              const scale = Number(saved);
              if (scale && scale !== 100) {
                  document.documentElement.style.fontSize = `${scale}%`;
              }
          }
      };
      restoreFontSize();
  }, []);

  // --- Dexie fallback hydration: recover settings if localStorage was cleared ---
  useEffect(() => {
      const hydrateFromDexie = async () => {
          try {
              // Custom CSS
              if (!customCss) {
                  const dCss = await dualLoad<string>("app_custom_css", "");
                  if (dCss) setCustomCss(dCss);
              }
          } catch (e) {
              console.warn("[App] Dexie hydration error:", e);
          }
      };
      hydrateFromDexie();
  }, []);

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [queue, setQueue] = useState<Track[]>([]);
  const [repeatMode, setRepeatMode] = useState<'off' | 'all' | 'one'>('all');
  const [isShuffle, setIsShuffle] = useState(false);
  const audioRef = React.useRef<HTMLAudioElement>(null);

  const playNext = (auto = false) => {
    if (!currentTrack || queue.length === 0) return;
    
    // Find current index even if we are shuffling, to know where we are
    const currentIndex = queue.findIndex(t => t.id === currentTrack.id);
    if (currentIndex === -1) return;

    if (repeatMode === 'one' && auto) {
        if (audioRef.current) {
            audioRef.current.currentTime = 0;
            audioRef.current.play();
        }
        return;
    }

    let nextIndex;
    if (isShuffle) {
        // Simple shuffle: Pick random index that isn't current
        if (queue.length <= 1) {
            nextIndex = 0;
        } else {
             // Try a few times to get a different track
             let attempts = 0;
             do {
                nextIndex = Math.floor(Math.random() * queue.length);
                attempts++;
             } while (nextIndex === currentIndex && attempts < 5);
        }
    } else {
        nextIndex = currentIndex + 1;
        if (nextIndex >= queue.length) {
            if (repeatMode === 'all') {
                nextIndex = 0;
            } else {
                setIsPlaying(false);
                return;
            }
        }
    }

    setCurrentTrack(queue[nextIndex]);
    setIsPlaying(true);
  };

  const playPrev = () => {
     if (!currentTrack || queue.length === 0) return;
     const currentIndex = queue.findIndex(t => t.id === currentTrack.id);
     if (currentIndex === -1) return;
     
     if (audioRef.current && audioRef.current.currentTime > 3) {
         audioRef.current.currentTime = 0;
         return;
     }

     let prevIndex;
     if (isShuffle) {
         // In shuffle, prev usually just restarts or goes to a random one. 
         // For true shuffle history, we need a stack. 
         // For MVP, random is okay or just go back to actual previous index for sanity.
         // Let's just pick random.
          if (queue.length <= 1) {
            prevIndex = 0;
        } else {
             let attempts = 0;
             do {
                prevIndex = Math.floor(Math.random() * queue.length);
                attempts++;
             } while (prevIndex === currentIndex && attempts < 5);
        }
     } else {
         prevIndex = currentIndex - 1;
         if (prevIndex < 0) {
            prevIndex = queue.length - 1;
         }
     }
     
     setCurrentTrack(queue[prevIndex]);
     setIsPlaying(true);
  };

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const updateTime = () => setCurrentTime(audio.currentTime);
    const updateDuration = () => setDuration(audio.duration);
    const onEnded = () => playNext(true);

    audio.addEventListener("timeupdate", updateTime);
    audio.addEventListener("loadedmetadata", updateDuration);
    audio.addEventListener("ended", onEnded);

    return () => {
      audio.removeEventListener("timeupdate", updateTime);
      audio.removeEventListener("loadedmetadata", updateDuration);
      audio.removeEventListener("ended", onEnded);
    };
  }, [queue, currentTrack, repeatMode, isShuffle]); // Re-bind when state changes to capture latest closure

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      if (isPlaying) audio.play().catch(e => console.error("Play failed", e));
      else audio.pause();
    }
  }, [isPlaying]);

  // Handle Track Source Change
  useEffect(() => {
    if (audioRef.current && currentTrack) {
        if (!audioRef.current.src.includes(currentTrack.url)) {
            audioRef.current.src = currentTrack.url;
            if (isPlaying) {
                audioRef.current.play().catch(e => console.error("Auto-play failed", e));
            }
        }
    }
  }, [currentTrack]);

  const handlePlayTrack = (track: Track, newQueue?: Track[]) => {
    if (currentTrack?.id === track.id) {
        setIsPlaying(!isPlaying);
    } else {
        setCurrentTrack(track);
        setIsPlaying(true);
        if (newQueue) setQueue(newQueue);
    }
  };

  const handleInviteListen = async (personaId: string) => {
      if (!currentTrack) return;
      const persona = personas.find(p => p.id === personaId);
      if (!persona) return;

      setIsInviting(true);

      // Use async dualLoad to read from Dexie (authoritative source).
      // CRITICAL: localStorage may not have chat_messages/sessions/masks due to ~5MB quota.
      // Using localStorage.getItem here was a data loss bug — if it returns null,
      // the subsequent dualSave would overwrite Dexie with empty/initial data.
      const userMasks = await dualLoad<UserMask[]>("chat_user_masks", INITIAL_USER_MASKS);
      const currentUser = userMasks[0];
      
      const savedMaskId = localStorage.getItem("chat_current_mask_id") || "main";
      
      const msgKey = `${savedMaskId}_${personaId}`;
      const allMessages = await dualLoad<Record<string, Message[]>>("chat_messages", INITIAL_MESSAGES);
      const currentMessages = allMessages[msgKey] || [];

      const inviteMsg: Message = {
          id: Date.now().toString(),
          text: `[System Command: The user invites you to listen to a song together.\nSong Name: "${currentTrack.title}"\nArtist: "${currentTrack.artist}"]\n\n[INSTRUCTION]:\nDecide based on your persona if you want to accept the invitation.\n- If you ACCEPT: Reply starting with [ACCEPT_LISTEN]. Then express your thoughts on the song/artist or just say yes. Be natural.\n- If you DECLINE: Reply starting with [DECLINE_LISTEN]. Then give a reason.\n- You MUST start your reply with one of these tags.`,
          isMe: true,
          time: new Date().toLocaleTimeString(),
          type: "text" // Changed to text to ensure AI treats it as an immediate user interaction
      };
      
      callAI(
          [...currentMessages, inviteMsg],
          persona,
          currentUser,
          async (reply) => {
               setIsInviting(false);
               let processedReply = reply;
               let accepted = false;

               if (reply.includes("[ACCEPT_LISTEN]")) {
                   accepted = true;
                   processedReply = reply.replace("[ACCEPT_LISTEN]", "").trim();
                   setListeningPersona(persona);
               } else if (reply.includes("[DECLINE_LISTEN]")) {
                   processedReply = reply.replace("[DECLINE_LISTEN]", "").trim();
               } else {
                   if (reply.match(/(好|可以|来|OK|Sure|Love to)/i) && !reply.match(/(不|忙|no|sorry)/i)) {
                        accepted = true;
                        setListeningPersona(persona);
                   }
               }

               if (accepted) {
                   const inviteCardMsg: Message = {
                       id: Date.now().toString(),
                       text: JSON.stringify({
                           song: currentTrack.title,
                           artist: currentTrack.artist,
                           cover: currentTrack.cover
                       }),
                       isMe: true,
                       time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                       type: "music_invite"
                   };
                   
                   // Re-read fresh from Dexie to avoid stale closure data
                   const freshMessages = await dualLoad<Record<string, Message[]>>("chat_messages", INITIAL_MESSAGES);
                   const freshHistory = freshMessages[msgKey] || [];
                   freshMessages[msgKey] = [...freshHistory, inviteCardMsg];
                   dualSave("chat_messages", freshMessages);

                   const savedMusicMessages = localStorage.getItem("music_chat_messages");
                   let allMusicMessages = savedMusicMessages ? safeJsonParse(savedMusicMessages, {}) : {};
                   
                   const aiMsg: Message = {
                      id: Date.now().toString(),
                      text: processedReply,
                      isMe: false,
                      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                      type: "text"
                   };
                   
                   if (allMusicMessages[msgKey]) {
                       allMusicMessages[msgKey].push(aiMsg);
                   } else {
                       allMusicMessages[msgKey] = [aiMsg];
                   }
                   dualSave("music_chat_messages", allMusicMessages);
               } else {
                   alert(`${persona.name} 拒绝了邀请: ${processedReply}`);
               }
               
               // Re-read sessions fresh from Dexie
               const sessions = await dualLoad<any[]>("chat_sessions", []);
               
               const existingSessionIndex = sessions.findIndex((s: any) => 
                   s.personaId === personaId && String(s.maskId) === String(savedMaskId)
               );

               if (existingSessionIndex === -1) {
                   sessions.push({
                      id: msgKey,
                      personaId: personaId,
                      maskId: savedMaskId,
                      relationship: "朋友",
                      backstory: "",
                      createdAt: Date.now(),
                      updatedAt: Date.now()
                   });
                   dualSave("chat_sessions", sessions);
               } else {
                   sessions[existingSessionIndex].updatedAt = Date.now();
                   dualSave("chat_sessions", sessions);
               }
          },
          (err) => {
              setIsInviting(false);
              console.error(err);
              alert("邀请失败: " + err);
          },
          false, // timeAware
          undefined // context
      );
  };

  const handleMusicChatMessage = (text: string) => {
    if (!listeningPersona || !currentTrack) return;

    // Get current user mask
    const savedMasks = localStorage.getItem("chat_user_masks");
    const userMasks: UserMask[] = savedMasks ? safeJsonParse(savedMasks, INITIAL_USER_MASKS) : INITIAL_USER_MASKS;
    const savedMaskId = localStorage.getItem("chat_current_mask_id") || "main";
    const currentUser = userMasks.find(m => m.id === savedMaskId) || userMasks[0];

    const msgKey = `${savedMaskId}_${listeningPersona.id}`;
    
    // Construct user message
    const userMsg: Message = {
        id: Date.now().toString(),
        text,
        isMe: true,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        type: "text"
    };

    // Save to LocalStorage (Music Chat)
    const savedMusicMessages = localStorage.getItem("music_chat_messages");
    let allMusicMessages = savedMusicMessages ? safeJsonParse(savedMusicMessages, {}) : {};
    const currentChat = allMusicMessages[msgKey] || [];
    const updatedChat = [...currentChat, userMsg];
    
    allMusicMessages[msgKey] = updatedChat;
    dualSave("music_chat_messages", allMusicMessages);

    // Call AI
    const systemContext = `[SYSTEM: LISTENING TOGETHER MODE]
    You are currently listening to music with the user.
    Song: "${currentTrack.title}" by "${currentTrack.artist}"
    - The user just said: "${text}"
    - Respond naturally to the user's comment while enjoying the music.
    - You can comment on the lyrics, the melody, or the artist.
    - Keep it casual and intimate.
    `;

    callAI(
        updatedChat, 
        listeningPersona, 
        currentUser,
        (reply) => {
            const aiMsg: Message = {
                id: Date.now().toString(),
                text: reply,
                isMe: false,
                time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                type: "text"
            };
            
            // Reload to avoid race conditions
            const latestSaved = localStorage.getItem("music_chat_messages");
            let latestAll = latestSaved ? safeJsonParse(latestSaved, {}) : {};
            let latestChat = latestAll[msgKey] || [];
            
            latestAll[msgKey] = [...latestChat, aiMsg];
            dualSave("music_chat_messages", latestAll);
        },
        (err) => console.error("AI Error", err),
        false, // timeAware
        undefined, // context
        undefined, // stickers
        undefined, // callType
        systemContext // worldBookContext
    );
  };

  const handleToggleRepeat = () => {
      const modes: ('off' | 'all' | 'one')[] = ['off', 'all', 'one'];
      const next = modes[(modes.indexOf(repeatMode) + 1) % modes.length];
      setRepeatMode(next);
  };

  const handleSeek = (time: number) => {
    if (audioRef.current) {
        audioRef.current.currentTime = time;
        setCurrentTime(time);
    }
  };

  useEffect(() => {
    // Check for background messages on app launch
    runBackgroundSimulation();
  }, []);

  // Wallpaper URL
  const [wallpaperUrl, setWallpaperUrl] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('app_wallpaper');
    }
    return null;
  });

  // Persist wallpaper
  useEffect(() => {
    if (wallpaperUrl) {
      dualSave('app_wallpaper', wallpaperUrl);
    } else {
      dualRemove('app_wallpaper');
    }
  }, [wallpaperUrl]);

  // Dexie fallback for wallpaper (if localStorage was cleared)
  useEffect(() => {
    if (!wallpaperUrl) {
      dualLoad<string | null>("app_wallpaper", null).then(dVal => {
        if (dVal) setWallpaperUrl(dVal);
      }).catch(() => {});
    }
  }, []);

  // Compute swipe style for app containers
  const appSwipeStyle = isSwiping ? {
    transform: `translateX(${swipeX}px)`,
    transition: swipeX === 0 ? "transform 0.3s ease" : "none",
    borderRadius: swipeX > 10 ? "12px" : "0px",
    overflow: "hidden" as const,
  } : swipeX > 0 ? {
    transform: `translateX(${swipeX}px)`,
    transition: "transform 0.3s ease",
    borderRadius: "12px",
    overflow: "hidden" as const,
  } : {};

  return (
    <>
      {/* Cinematic Splash Screen */}
      {showSplash && <SplashScreen onFinished={handleSplashFinished} />}

      <PhoneContainer 
          backgroundImage={wallpaperUrl || undefined} 
          className={wallpaperUrl ? "" : "bg-white"}
          onHomeClick={() => setCurrentApp(null)}
          isFullScreen={isFullScreen}
      >
        <PWAHead />
        <audio ref={audioRef} className="hidden" />

        {/* Dynamic Island - Always visible at top */}
        <DynamicIsland 
          track={currentTrack} 
          isPlaying={isPlaying} 
          onClick={() => wrappedSetCurrentApp("music")} 
          currentTime={currentTime}
          onNext={() => playNext(false)}
          onPrev={playPrev}
          onTogglePlay={() => setIsPlaying(!isPlaying)}
        />

        {/* iOS-style Edge Swipe Back Layer */}
        {currentApp && (
          <div
            className="absolute inset-0 z-[9999]"
            style={{ pointerEvents: isSwiping ? "auto" : "none" }}
            onTouchStart={handleSwipeTouchStart}
            onTouchMove={handleSwipeTouchMove}
            onTouchEnd={handleSwipeTouchEnd}
          >
            {isSwiping && (
              <>
                <div className="absolute inset-0" style={{ opacity: Math.min(swipeX / 400, 0.15), backgroundColor: "black" }} />
                <div
                  className="absolute left-0 top-1/2 -translate-y-1/2 flex items-center justify-center"
                  style={{ opacity: Math.min(swipeX / 80, 1), transform: `translate(${Math.min(swipeX * 0.15, 20)}px, -50%)` }}
                >
                  <div className="w-8 h-8 rounded-full bg-white/80 backdrop-blur-sm shadow-lg flex items-center justify-center">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-gray-600"><polyline points="15 18 9 12 15 6" /></svg>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
        {/* Invisible left-edge touch strip for capturing swipe start */}
        {currentApp && !isSwiping && (
          <div
            className="absolute left-0 top-0 bottom-0 w-7 z-[9998]"
            onTouchStart={handleSwipeTouchStart}
            onTouchMove={handleSwipeTouchMove}
            onTouchEnd={handleSwipeTouchEnd}
          />
        )}

        <DOMErrorBoundary>
        {/* Always-mounted ChatApp — never unmounts so BG auto-message loop + keep-alive persist */}
        <div
          className="absolute inset-0 w-full h-full bg-white"
          style={{
            visibility: currentApp === "chat" ? "visible" : "hidden",
            pointerEvents: currentApp === "chat" ? "auto" : "none",
            zIndex: currentApp === "chat" ? 5 : -1,
            ...(currentApp === "chat" ? appSwipeStyle : {}),
          }}
        >
          <ChatApp 
              onBack={() => setCurrentApp(null)} 
              isFullScreen={isFullScreen}
              onToggleFullScreen={() => setIsFullScreen(!isFullScreen)}
              onOpenApp={wrappedSetCurrentApp}
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              pendingAction={pendingChatAction}
              onClearPendingAction={() => setPendingChatAction(null)}
              backHandlerRef={chatBackHandlerRef}
              activeChatSessionId={activeChatSessionId}
              setActiveChatSessionId={setActiveChatSessionId}
          />
        </div>
        <AnimatePresence mode="wait">
          {(() => {
            if (!currentApp) {
              return (
                <motion.div
                  key="home"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 1.1, filter: "blur(10px)" }}
                  transition={{ duration: 0.3 }}
                  className="absolute inset-0 w-full h-full"
                  style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
                >
                  <HomeScreen 
                      onOpenApp={wrappedSetCurrentApp} 
                      heroBg={heroBg}
                      onUpdateHeroBg={setHeroBg}
                      wallpaperUrl={wallpaperUrl}
                      musicState={{
                          currentTrack,
                          isPlaying,
                          onTogglePlay: () => setIsPlaying(!isPlaying)
                      }}
                  />
                </motion.div>
              );
            }

            const appSpring = { type: "spring" as const, damping: 25, stiffness: 200 };
            const appStyle = { position: "absolute" as const, top: 0, left: 0, right: 0, bottom: 0, ...appSwipeStyle };

            switch (currentApp) {
              case "chat":
                // ChatApp is always-mounted above — this empty div just occupies
                // AnimatePresence so exit animation triggers for OTHER apps.
                return (
                  <motion.div
                    key="chat"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="absolute inset-0 pointer-events-none"
                  />
                );

              case "forum":
                return (
                  <motion.div
                    key="forum"
                    initial={{ opacity: 0, scale: 0.8, y: 100 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.8, y: 100 }}
                    transition={appSpring}
                    className="absolute inset-0 w-full h-full bg-white"
                    style={appStyle}
                  >
                    <ChatApp 
                        onBack={() => setCurrentApp(null)} 
                        isFullScreen={isFullScreen}
                        onToggleFullScreen={() => setIsFullScreen(!isFullScreen)}
                        onOpenApp={wrappedSetCurrentApp}
                        currentTrack={currentTrack}
                        isPlaying={isPlaying}
                        initialMode="forum"
                        backHandlerRef={appBackHandlerRef}
                    />
                  </motion.div>
                );

              case "sms":
                return (
                  <motion.div
                    key="sms"
                    initial={{ opacity: 0, scale: 0.8, y: 100 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.8, y: 100 }}
                    transition={appSpring}
                    className="absolute inset-0 w-full h-full bg-white"
                    style={appStyle}
                  >
                    <SMSApp 
                        onBack={() => setCurrentApp(null)} 
                        isFullScreen={isFullScreen}
                    />
                  </motion.div>
                );

              case "settings":
                return (
                  <motion.div
                    key="settings"
                    initial={{ opacity: 0, scale: 0.8, y: 100 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.8, y: 100 }}
                    transition={appSpring}
                    className="absolute inset-0 w-full h-full bg-white"
                    style={appStyle}
                  >
                    <SettingsApp 
                        onBack={() => setCurrentApp(null)} 
                        isFullScreen={isFullScreen}
                        onToggleFullScreen={() => setIsFullScreen(!isFullScreen)}
                        onUpdateCustomCss={setCustomCss}
                        wallpaper={wallpaperUrl}
                        onUpdateWallpaper={setWallpaperUrl}
                        backHandlerRef={appBackHandlerRef}
                    />
                  </motion.div>
                );

              case "music":
                return (
                  <motion.div
                    key="music"
                    initial={{ opacity: 0, scale: 0.8, y: 100 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.8, y: 100 }}
                    transition={appSpring}
                    className="absolute inset-0 w-full h-full bg-white"
                    style={appStyle}
                  >
                    <MusicApp 
                        currentUser={(() => {
                            const savedMasks = localStorage.getItem("chat_user_masks");
                            const userMasks = savedMasks ? safeJsonParse(savedMasks, INITIAL_USER_MASKS) : INITIAL_USER_MASKS;
                            const savedMaskId = localStorage.getItem("chat_current_mask_id") || "main";
                            return userMasks.find((m: UserMask) => m.id === savedMaskId) || userMasks[0];
                        })()}
                        onSendMessage={handleMusicChatMessage}
                        onBack={() => {
                            setCurrentApp(null);
                            setListeningPersona(null);
                        }}
                        currentTrack={currentTrack}
                        isPlaying={isPlaying}
                        onPlay={handlePlayTrack}
                        onTogglePlay={() => setIsPlaying(!isPlaying)}
                        onNext={() => playNext(false)}
                        onPrev={playPrev}
                        currentTime={currentTime}
                        duration={duration}
                        onSeek={handleSeek}
                        repeatMode={repeatMode}
                        onToggleRepeatMode={handleToggleRepeat}
                        isShuffle={isShuffle}
                        onToggleShuffle={() => setIsShuffle(!isShuffle)}
                        personas={personas}
                        onInviteListen={handleInviteListen}
                        listeningPersona={listeningPersona}
                        isInviting={isInviting}
                    />
                  </motion.div>
                );

              default:
                return (
                  <motion.div
                    key="placeholder"
                    initial={{ opacity: 0, scale: 0.8, y: 100 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.8, y: 100 }}
                    transition={appSpring}
                    className="w-full h-full absolute inset-0 bg-white"
                    style={appStyle}
                  >
                    <PlaceholderApp 
                        name={currentApp.charAt(0).toUpperCase() + currentApp.slice(1)} 
                        icon={<ImageIcon />} 
                        color="#ccc" 
                        onBack={() => setCurrentApp(null)}
                    />
                  </motion.div>
                );
            }
          })()}
        </AnimatePresence>
        </DOMErrorBoundary>
        <InstallPrompt />
        <ReloadPrompt />
        {/* One-time notification permission prompt */}
        <AnimatePresence>
          {showNotifPrompt && (
            <motion.div
              key="notif-prompt"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-[99998] bg-black/20 backdrop-blur-sm flex items-end justify-center pb-8 px-4"
              onClick={(e) => { if (e.target === e.currentTarget) handleNotifPromptDismiss(); }}
            >
              <motion.div
                initial={{ opacity: 0, y: 60, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 40, scale: 0.95 }}
                transition={{ type: "spring", damping: 25, stiffness: 350 }}
                className="bg-white rounded-3xl w-full max-w-sm shadow-2xl overflow-hidden"
              >
                <div className="px-6 pt-6 pb-2 text-center">
                  <div className="text-3xl mb-2">🔔</div>
                  <h3 className="text-[16px] text-gray-900" style={{ fontWeight: 700 }}>
                    开启消息通知
                  </h3>
                  <p className="text-[13px] text-gray-500 mt-1.5 leading-relaxed">
                    角色给你发消息时，即使你在用其他App，也能在通知栏收到提醒
                  </p>
                </div>
                <div className="px-6 pb-6 pt-4 space-y-2.5">
                  <button
                    onClick={handleNotifPromptAccept}
                    className="w-full py-3 bg-[#07C160] text-white rounded-2xl text-[15px] active:scale-[0.98] transition-all"
                    style={{ fontWeight: 600 }}
                  >
                    好，开启通知
                  </button>
                  <button
                    onClick={handleNotifPromptDismiss}
                    className="w-full py-3 bg-gray-50 text-gray-500 rounded-2xl text-[13px] active:scale-[0.98] transition-all"
                  >
                    暂时不用
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
        {/* iOS-style Notification Banner — inside PhoneContainer, overlays everything */}
        <NotificationBanner 
          onTap={(notification) => {
            // Set pending action to navigate to the specific chat
            if (notification.personaId) {
              setPendingChatAction({ type: 'openChat', personaId: notification.personaId, sessionId: notification.sessionId });
            }
            wrappedSetCurrentApp("chat");
          }}
          suppressForApp={currentApp}
          activeSessionId={activeChatSessionId}
        />
      </PhoneContainer>
      {/* Sonner Toast Provider — rendered outside PhoneContainer to avoid overflow:hidden clipping */}
      <Toaster position="top-center" richColors toastOptions={{ style: { fontSize: '13px' } }} />
    </>
  );
}