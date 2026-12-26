import React, { useState, useEffect, useRef, useCallback } from 'react';
import { RefreshCcw, X, CheckCircle, Download, Save } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { performBackupExport } from './exportBackup';

/**
 * ReloadPrompt — Detects new deployments and prompts the user to update.
 *
 * **Two detection mechanisms** (belt + suspenders):
 *
 * 1. **version.json polling** (primary, most reliable):
 *    Each build emits `/version.json` with { buildTime }.
 *    We poll every 60 s (+ on visibility change / online).
 *    If remote buildTime ≠ local __BUILD_TIME__ → show prompt.
 *
 * 2. **SW waiting state** (secondary, classic PWA):
 *    Registers `/sw.js`, listens for `updatefound` → `installed`.
 *    If a new SW enters `waiting` → show prompt.
 *
 * Refresh action:
 *   - Deletes all Cache Storage entries
 *   - Sends SKIP_WAITING to waiting SW (if any)
 *   - Falls back to hard reload
 */

const OFFLINE_READY_DISMISS = 3000;
const VERSION_CHECK_INTERVAL = 60_000; // 60 s

// The build-time constant injected by Vite (see vite.config.ts `define`)
declare const __BUILD_TIME__: string;

export const ReloadPrompt: React.FC = () => {
  const [offlineReady, setOfflineReady] = useState(false);
  const [needRefresh, setNeedRefresh] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const dismissedRef = useRef(false); // user clicked X — don't nag again this session

  const hadControllerRef = useRef(
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator
      ? !!navigator.serviceWorker.controller
      : false
  );

  const reloadingRef = useRef(false);

  // ────── version.json polling ──────
  const checkVersionJson = useCallback(async () => {
    if (dismissedRef.current) return;
    try {
      const localBuild = typeof __BUILD_TIME__ !== 'undefined' ? __BUILD_TIME__ : '';
      if (!localBuild) return; // dev mode, skip

      const resp = await fetch('/version.json', {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
      });
      if (!resp.ok) return;
      const data = await resp.json();
      if (data.buildTime && data.buildTime !== localBuild) {
        console.log('[ReloadPrompt] version.json mismatch!',
          'local:', localBuild, 'remote:', data.buildTime);
        setNeedRefresh(true);
      }
    } catch {
      // network error, ignore
    }
  }, []);

  // ────── SW waiting state check ──────
  const checkSwWaiting = useCallback(async () => {
    if (!('serviceWorker' in navigator)) return;
    try {
      const reg = registrationRef.current || await navigator.serviceWorker.getRegistration();
      if (reg) {
        registrationRef.current = reg;
        await reg.update();
        if (reg.waiting) {
          console.log('[ReloadPrompt] Found waiting SW after update check');
          setNeedRefresh(true);
        }
      }
    } catch (e) {
      console.debug('[ReloadPrompt] SW update check failed:', e);
    }
  }, []);

  // Combined check
  const checkForUpdates = useCallback(() => {
    checkVersionJson();
    checkSwWaiting();
  }, [checkVersionJson, checkSwWaiting]);

  // ────── Refresh logic: nuke caches + reload ──────
  const doRefresh = useCallback(async () => {
    setUpdating(true);
    setNeedRefresh(false);

    // 1) Delete all Cache Storage entries (Workbox runtime caches, precache, etc.)
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map(k => caches.delete(k)));
      console.log('[ReloadPrompt] Cleared', keys.length, 'cache(s)');
    } catch (e) {
      console.warn('[ReloadPrompt] Cache clear failed:', e);
    }

    // 2) Tell waiting SW to activate (if any)
    const reg = registrationRef.current;
    if (reg?.waiting) {
      reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      // controllerchange listener will reload the page
    } else {
      // No waiting SW — just hard reload after a short delay
      setTimeout(() => { window.location.reload(); }, 600);
    }
  }, []);

  const handleRefresh = useCallback(() => {
    doRefresh();
  }, [doRefresh]);

  const handleBackupThenRefresh = useCallback(async () => {
    setBackingUp(true);
    try {
      await performBackupExport();
    } catch (e) {
      console.warn('[ReloadPrompt] Backup failed:', e);
    }
    setBackingUp(false);
    doRefresh();
  }, [doRefresh]);

  const handleDismiss = useCallback(() => {
    setNeedRefresh(false);
    dismissedRef.current = true;
  }, []);

  // ────── SW registration + lifecycle ──────
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

    const onControllerChange = () => {
      if (!hadControllerRef.current) {
        hadControllerRef.current = true;
        console.log('[ReloadPrompt] First SW activation, not reloading');
        return;
      }
      if (reloadingRef.current) return;
      reloadingRef.current = true;
      console.log('[ReloadPrompt] New SW activated — reloading');
      setUpdating(true);
      setNeedRefresh(false);
      setTimeout(() => { window.location.reload(); }, 1200);
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

    // Listen for SW_UPDATE_AVAILABLE from sw-custom.js install handler
    const onSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'SW_UPDATE_AVAILABLE') {
        console.log('[ReloadPrompt] Received SW_UPDATE_AVAILABLE from SW');
        setNeedRefresh(true);
        // ACK so the SW knows we're handling it (won't auto-skipWaiting)
        if (registrationRef.current?.waiting) {
          registrationRef.current.waiting.postMessage({ type: 'SW_UPDATE_ACK' });
        } else if (registrationRef.current?.installing) {
          registrationRef.current.installing.postMessage({ type: 'SW_UPDATE_ACK' });
        }
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);

    const registerSW = async () => {
      try {
        console.log('[ReloadPrompt] Registering service worker...');
        const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        registrationRef.current = reg;
        console.log('[ReloadPrompt] SW registered.',
          'Active:', !!reg.active,
          'Waiting:', !!reg.waiting,
          'Installing:', !!reg.installing,
          'Controller:', !!navigator.serviceWorker.controller);

        // Already waiting on page load
        if (reg.waiting && navigator.serviceWorker.controller) {
          console.log('[ReloadPrompt] Waiting SW found on load — prompting refresh');
          setNeedRefresh(true);
        }

        // First install
        if (reg.installing && !navigator.serviceWorker.controller) {
          const worker = reg.installing;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && !navigator.serviceWorker.controller) {
              console.log('[ReloadPrompt] First install complete — offline ready');
              setOfflineReady(true);
              setTimeout(() => setOfflineReady(false), OFFLINE_READY_DISMISS);
            }
          });
        }

        // Future updates
        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
          console.log('[ReloadPrompt] updatefound! Installing:', !!newWorker);
          if (newWorker) {
            newWorker.addEventListener('statechange', () => {
              console.log('[ReloadPrompt] New worker state:', newWorker.state);
              if (newWorker.state === 'installed') {
                if (navigator.serviceWorker.controller) {
                  console.log('[ReloadPrompt] New SW installed and waiting — prompting refresh');
                  setNeedRefresh(true);
                }
              }
            });
          }
        });

        // Kick off initial update check
        try {
          await reg.update();
          if (reg.waiting && navigator.serviceWorker.controller) {
            setNeedRefresh(true);
          }
        } catch {}
      } catch (e) {
        console.debug('[ReloadPrompt] SW registration failed:', e);
      }
    };
    registerSW();

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      navigator.serviceWorker.removeEventListener('message', onSwMessage);
    };
  }, []);

  // ────── Periodic version polling ──────
  useEffect(() => {
    // Initial check after a short delay (give the page time to settle)
    const initTimer = setTimeout(() => { checkForUpdates(); }, 5000);

    const interval = setInterval(() => { checkForUpdates(); }, VERSION_CHECK_INTERVAL);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        // Slight delay so iOS doesn't throttle the fetch
        setTimeout(() => checkForUpdates(), 1000);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    const onOnline = () => setTimeout(() => checkForUpdates(), 2000);
    window.addEventListener('online', onOnline);

    return () => {
      clearTimeout(initTimer);
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    };
  }, [checkForUpdates]);

  return (
    <AnimatePresence>
      {/* --- New version available: refresh popup (black/white/gray) --- */}
      {needRefresh && !updating && (
        <motion.div
          key="need-refresh"
          initial={{ opacity: 0, y: 60, scale: 0.92 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 30, scale: 0.92 }}
          transition={{ type: "spring", damping: 25, stiffness: 350 }}
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[99999] w-[calc(100%-32px)] max-w-[340px]"
        >
          <div
            className="rounded-2xl overflow-hidden border border-neutral-700/50"
            style={{
              background: "rgba(28,28,30,0.95)",
              backdropFilter: "blur(20px)",
              WebkitBackdropFilter: "blur(20px)",
              boxShadow: "0 12px 48px rgba(0,0,0,0.45), 0 4px 12px rgba(0,0,0,0.25)",
            }}
          >
            <div className="px-4 pt-4 pb-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-neutral-700/60 flex items-center justify-center flex-shrink-0">
                  <Download size={20} className="text-neutral-200" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-[14px] text-neutral-100" style={{ fontWeight: 600 }}>
                    发现新版本
                  </h3>
                  <p className="text-[12px] text-neutral-400 mt-0.5 leading-relaxed">
                    建议先备份数据再更新，防止意外丢失
                  </p>
                </div>
                <button
                  onClick={handleDismiss}
                  className="text-neutral-500 hover:text-neutral-300 transition-colors p-0.5 -mt-0.5 -mr-0.5"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            <div className="px-4 pb-4 flex gap-2">
              <button
                onClick={handleBackupThenRefresh}
                disabled={backingUp}
                className="flex-1 py-2.5 bg-neutral-700/70 text-neutral-200 rounded-xl text-[13px] active:scale-[0.97] transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
                style={{ fontWeight: 500 }}
              >
                {backingUp ? (
                  <>
                    <RefreshCcw size={13} className="animate-spin" />
                    备份中...
                  </>
                ) : (
                  <>
                    <Save size={13} />
                    备份并更新
                  </>
                )}
              </button>
              <button
                onClick={handleRefresh}
                disabled={backingUp}
                className="flex-1 py-2.5 bg-white text-neutral-900 rounded-xl text-[13px] active:scale-[0.97] transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
                style={{ fontWeight: 600 }}
              >
                <RefreshCcw size={14} />
                直接更新
              </button>
            </div>
          </div>
        </motion.div>
      )}

      {/* --- Updating toast --- */}
      {updating && (
        <motion.div
          key="updating-toast"
          initial={{ opacity: 0, y: 50, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.9 }}
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[99999] px-5 py-3.5 rounded-2xl shadow-2xl max-w-[300px]"
          style={{ background: "rgba(28,28,30,0.9)", backdropFilter: "blur(16px)" }}
        >
          <div className="flex items-center gap-2.5">
            <RefreshCcw size={16} className="text-neutral-200 animate-spin flex-shrink-0" />
            <span className="text-[13px] text-neutral-200" style={{ fontWeight: 500 }}>正在更新，请稍候...</span>
          </div>
        </motion.div>
      )}

      {/* --- First install: offline ready --- */}
      {offlineReady && !updating && !needRefresh && (
        <motion.div
          key="offline-ready"
          initial={{ opacity: 0, y: 50, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.9 }}
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[9999] px-4 py-3 rounded-2xl shadow-2xl border border-neutral-700/40 max-w-[280px]"
          style={{ background: "rgba(28,28,30,0.9)", backdropFilter: "blur(16px)" }}
        >
          <div className="flex items-center gap-2">
            <CheckCircle size={18} className="text-neutral-400 flex-shrink-0" />
            <span className="text-xs text-neutral-300">应用已缓存，支持离线使用</span>
            <button
              onClick={() => setOfflineReady(false)}
              className="text-neutral-500 hover:text-neutral-300 transition-colors flex-shrink-0"
            >
              <X size={14} />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};