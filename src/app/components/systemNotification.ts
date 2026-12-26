// ═══════════════════════════════════════════════
// ─── System Push Notification (Web Notifications API) ───
// ═══════════════════════════════════════════════
// Provides real OS-level notifications that appear in the phone's
// notification center, lock screen, and when browsing other apps.
// Works on: Android Chrome PWA, iOS 16.4+ (home screen PWA), Desktop browsers.

/** Check if the browser supports notifications */
export function isNotificationSupported(): boolean {
  return 'Notification' in window;
}

/** Get current permission state */
export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

/** Request notification permission from the user */
export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!isNotificationSupported()) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';

  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    // Fallback for older callback-based API
    return new Promise((resolve) => {
      Notification.requestPermission((result) => {
        resolve(result);
      });
    });
  }
}

/** User-level toggle stored in localStorage */
const SYSTEM_NOTIF_KEY = 'system_notifications_enabled';

export function isSystemNotifEnabled(): boolean {
  try {
    const val = localStorage.getItem(SYSTEM_NOTIF_KEY);
    // Default: enabled (if user has granted permission)
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function setSystemNotifEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SYSTEM_NOTIF_KEY, String(enabled));
  } catch {}
}

interface SystemNotifOptions {
  title: string;       // e.g. character name
  body: string;        // message preview
  icon?: string;       // avatar URL
  tag?: string;        // dedup tag (same tag replaces previous)
  data?: Record<string, any>; // extra data for click handling
}

// ═══════════════════════════════════════════════
// ─── Cached SW Registration ─────────────────
// ═══════════════════════════════════════════════
// Pre-cache the Service Worker registration at startup so we don't need
// to do async lookups when sending notifications (which fails in background).

let _cachedRegistration: ServiceWorkerRegistration | null = null;

/** Warm up the cached SW registration. Call once at app startup. */
export function warmUpSWRegistration(): void {
  if (!('serviceWorker' in navigator)) return;
  
  // Try getRegistration first (fast)
  navigator.serviceWorker.getRegistration().then(reg => {
    if (reg?.active) {
      _cachedRegistration = reg;
      console.log('[SystemNotif] SW registration cached ✓');
    } else {
      // Fall back to ready
      navigator.serviceWorker.ready.then(readyReg => {
        _cachedRegistration = readyReg;
        console.log('[SystemNotif] SW registration cached via ready ✓');
      }).catch(() => {});
    }
  }).catch(() => {});

  // Also listen for new SW activations
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    navigator.serviceWorker.getRegistration().then(reg => {
      if (reg) {
        _cachedRegistration = reg;
        console.log('[SystemNotif] SW registration re-cached after controllerchange');
      }
    }).catch(() => {});
  });
}

// Auto-warm on module load
try { warmUpSWRegistration(); } catch {}

// Detect iOS (for compatibility workarounds)
const _isIOS = typeof navigator !== 'undefined' && (
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
);

/**
 * Send a real system notification.
 * 
 * CRITICAL DESIGN: This function is designed to work reliably in background context.
 * - Uses pre-cached SW registration (no async lookup)
 * - Falls through to new Notification() as backup
 * - All async operations are fire-and-forget with .catch() guards
 * - Returns synchronously with best-effort result
 */
export function sendSystemNotification(options: SystemNotifOptions): boolean {
  // Guard: permission + user toggle
  if (!isNotificationSupported()) {
    console.warn('[SystemNotif] Notification API not supported');
    return false;
  }
  if (Notification.permission !== 'granted') {
    console.warn('[SystemNotif] Permission not granted, current:', Notification.permission);
    return false;
  }
  if (!isSystemNotifEnabled()) {
    console.warn('[SystemNotif] User toggle is off');
    return false;
  }

  const { title, body, icon, tag, data } = options;
  const isBackground = document.visibilityState === 'hidden';

  // Use /pwa-192x192.png as fallback icon
  let safeIcon = '/pwa-192x192.png';
  if (icon && (icon.startsWith('http') || icon.startsWith('blob:') || icon.startsWith('/')) && icon.length < 2000) {
    safeIcon = icon;
  }

  // Build notification options — iOS doesn't support vibrate/requireInteraction
  const notifOptions: NotificationOptions = {
    body,
    icon: safeIcon,
    badge: '/pwa-192x192.png',
    tag: tag || `xiaoxinji_${Date.now()}`,
    data: data || {},
    silent: false,
    renotify: true, // Android: force heads-up even if same tag replaces a previous notification
  };
  if (!_isIOS) {
    notifOptions.vibrate = [200, 100, 200];
    notifOptions.requireInteraction = isBackground;
    // Android: add actions to boost notification channel importance
    (notifOptions as any).actions = [
      { action: 'open', title: '查看' },
    ];
  }

  let sent = false;

  // Strategy 1: Use cached SW registration (synchronous — no await!)
  if (_cachedRegistration && typeof _cachedRegistration.showNotification === 'function') {
    try {
      // showNotification returns a Promise but we fire-and-forget
      _cachedRegistration.showNotification(title, notifOptions).then(() => {
        console.log('[SystemNotif] ✅ Sent via cached SW:', title, '(bg:', isBackground, ')');
      }).catch(err => {
        console.warn('[SystemNotif] Cached SW showNotification failed:', err);
        // Fallback: try new Notification()
        _tryDirectNotification(title, notifOptions);
      });
      sent = true;
    } catch (err) {
      console.warn('[SystemNotif] Cached SW threw:', err);
    }
  }

  // Strategy 2: Try async SW lookup as backup (in case cache is stale)
  if (!sent && 'serviceWorker' in navigator) {
    try {
      navigator.serviceWorker.getRegistration().then(reg => {
        if (reg && typeof reg.showNotification === 'function') {
          _cachedRegistration = reg; // Update cache
          reg.showNotification(title, notifOptions).then(() => {
            console.log('[SystemNotif] ✅ Sent via fresh SW lookup:', title);
          }).catch(err => {
            console.warn('[SystemNotif] Fresh SW showNotification failed:', err);
            _tryDirectNotification(title, notifOptions);
          });
        } else {
          console.warn('[SystemNotif] No active SW registration, trying direct Notification');
          _tryDirectNotification(title, notifOptions);
        }
      }).catch(() => {
        _tryDirectNotification(title, notifOptions);
      });
      sent = true;
    } catch (err) {
      console.warn('[SystemNotif] SW getRegistration threw:', err);
    }
  }

  // Strategy 3: Direct Notification constructor (synchronous, works in foreground)
  if (!sent) {
    sent = _tryDirectNotification(title, notifOptions);
  }

  if (!sent) {
    console.warn('[SystemNotif] ❌ Failed to send notification via any method');
  }

  return sent;
}

/** Helper: try new Notification() constructor */
function _tryDirectNotification(title: string, options: NotificationOptions): boolean {
  try {
    const n = new Notification(title, options);
    setTimeout(() => { try { n.close(); } catch {} }, 6000);
    n.onclick = () => { try { window.focus(); n.close(); } catch {} };
    console.log('[SystemNotif] ✅ Sent via Notification constructor');
    return true;
  } catch (err) {
    console.warn('[SystemNotif] Notification constructor failed:', err);
    return false;
  }
}

/**
 * Send a test notification — useful for verifying the setup works.
 * Returns a descriptive result string.
 */
export async function sendTestNotification(): Promise<string> {
  if (!isNotificationSupported()) {
    return '❌ 你的浏览器不支持通知';
  }
  if (Notification.permission === 'denied') {
    return '❌ 通知权限已被拒绝，请到系统设置中开启';
  }
  if (Notification.permission !== 'granted') {
    return '❌ 通知权限未授权，请先点击"授权开启"';
  }
  if (!isSystemNotifEnabled()) {
    return '❌ 应用内通知开关已关闭，请先开启';
  }

  const success = sendSystemNotification({
    title: '小心机',
    body: '🎉 通知测试成功！如果你能看到这条通知，说明设置正确。',
    icon: '/pwa-192x192.png',
    tag: 'test_notification',
    data: {},
  });

  if (success) {
    return '✅ 测试通知已发送！请检查通知栏。如果没看到，请确认系统设置中允许该应用发送通知。';
  } else {
    return '⚠️ 通知发送失败，可能的原因：\n• Service Worker 未就绪\n• 需要将应用添加到主屏幕\n• 系统级别通知被关闭';
  }
}

/**
 * Send a delayed background test notification.
 * The user taps the button, then switches to another app.
 * After `delaySec` seconds, a notification fires via SW.
 * This verifies the background notification path end-to-end.
 *
 * @param delaySec - delay in seconds before sending (default 15)
 * @param onCountdown - optional callback with remaining seconds (for UI countdown)
 * @returns cancel function and a promise that resolves to a result string
 */
export function sendDelayedBackgroundTest(
  delaySec = 15,
  onCountdown?: (remaining: number) => void,
): { cancel: () => void; resultPromise: Promise<string> } {
  // Pre-flight checks (synchronous)
  if (!isNotificationSupported()) {
    return {
      cancel: () => {},
      resultPromise: Promise.resolve('❌ 你的浏览器不支持通知'),
    };
  }
  if (Notification.permission !== 'granted') {
    return {
      cancel: () => {},
      resultPromise: Promise.resolve('❌ 通知权限未授权'),
    };
  }

  let cancelled = false;
  let countdownTimer: ReturnType<typeof setInterval> | null = null;
  let fireTimeout: ReturnType<typeof setTimeout> | null = null;

  const cancel = () => {
    cancelled = true;
    if (countdownTimer) clearInterval(countdownTimer);
    if (fireTimeout) clearTimeout(fireTimeout);
  };

  const resultPromise = new Promise<string>((resolve) => {
    let remaining = delaySec;

    // Countdown callback
    if (onCountdown) {
      onCountdown(remaining);
      countdownTimer = setInterval(() => {
        remaining--;
        if (remaining <= 0) {
          if (countdownTimer) clearInterval(countdownTimer);
        }
        if (!cancelled && onCountdown) onCountdown(Math.max(0, remaining));
      }, 1000);
    }

    // Fire notification after delay
    fireTimeout = setTimeout(() => {
      if (countdownTimer) clearInterval(countdownTimer);
      if (cancelled) {
        resolve('已取消');
        return;
      }

      const isBackground = document.visibilityState === 'hidden';
      const success = sendSystemNotification({
        title: '小心机 · 后台测试',
        body: isBackground
          ? '✅ 后台通知成功！你的设备支持后台推送。'
          : '⚠️ 通知已发送，但你还在应用内。请下次测试时切换到其他应用。',
        icon: '/pwa-192x192.png',
        tag: 'bg_test_notification',
        data: { test: true },
      });

      if (success) {
        resolve(isBackground
          ? '✅ 后台通知已发送！请查看通知栏。'
          : '✅ 通知已发送（但你没有切走应用，无法验证后台）');
      } else {
        resolve('⚠️ 通知发送失败，Service Worker 可能未就绪');
      }
    }, delaySec * 1000);
  });

  return { cancel, resultPromise };
}