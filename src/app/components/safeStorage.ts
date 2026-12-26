/**
 * safeStorage.ts - Centralized safety utilities for the app
 * 
 * Fixes:
 * 1. JSON.parse crashes on corrupted localStorage (Edge white screen)
 * 2. URL normalization for API base URLs
 * 3. Centralized config retrieval
 * 4. fetch wrapper with timeout & CORS diagnostics
 */

// ============================================================
// 1. Safe JSON Parse
// ============================================================

/**
 * Safely parse JSON with a fallback value.
 * Prevents crashes from corrupted localStorage data.
 */
export function safeJsonParse<T>(json: string | null | undefined, fallback: T): T {
    if (json === null || json === undefined || json === '') {
        return fallback;
    }
    try {
        const parsed = JSON.parse(json);
        return parsed as T;
    } catch (e) {
        console.warn('[safeJsonParse] Failed to parse JSON, returning fallback:', e, 'Raw:', json?.slice?.(0, 100));
        // Attempt to clean up the corrupted data
        return fallback;
    }
}

/**
 * Safely read and parse a localStorage key.
 */
export function safeLoadFromStorage<T>(key: string, fallback: T): T {
    try {
        const raw = localStorage.getItem(key);
        if (raw === null || raw === undefined) return fallback;
        return safeJsonParse(raw, fallback);
    } catch (e) {
        console.warn(`[safeLoadFromStorage] Error reading "${key}":`, e);
        // If even getItem fails (quota/security error), return fallback
        return fallback;
    }
}

/**
 * Safely write to localStorage.
 */
export function safeSaveToStorage(key: string, value: any): boolean {
    try {
        const serialized = typeof value === 'string' ? value : JSON.stringify(value);
        localStorage.setItem(key, serialized);
        return true;
    } catch (e) {
        console.error(`[safeSaveToStorage] Error writing "${key}":`, e);
        return false;
    }
}

// ============================================================
// 2. URL Normalization
// ============================================================

/**
 * Normalize an API base URL by stripping common suffixes.
 * Users might input any of:
 *   - https://api.example.com
 *   - https://api.example.com/
 *   - https://api.example.com/v1
 *   - https://api.example.com/v1/
 *   - https://api.example.com/v1/chat/completions
 *   - https://api.example.com/chat/completions
 * 
 * We normalize all of these to: https://api.example.com/v1
 * (appending /v1 if not present, stripping everything after)
 */
export function normalizeBaseUrl(rawUrl: string): string {
    let url = rawUrl.trim();
    
    // Remove trailing slashes
    url = url.replace(/\/+$/, '');
    
    // Remove known API path suffixes (order matters: longest first)
    const suffixesToStrip = [
        '/v1/chat/completions',
        '/chat/completions',
        '/v1/models',
        '/models',
        '/v1/embeddings',
        '/embeddings',
    ];
    
    for (const suffix of suffixesToStrip) {
        if (url.toLowerCase().endsWith(suffix.toLowerCase())) {
            url = url.slice(0, -suffix.length);
            break;
        }
    }
    
    // Remove trailing slashes again after stripping
    url = url.replace(/\/+$/, '');
    
    return url;
}

/**
 * Get the chat completions endpoint URL.
 * Tries to build the correct URL based on whether /v1 is already in the base.
 */
export function getChatCompletionsUrl(normalizedBase: string): string {
    // If base already contains /v1, use it directly
    if (normalizedBase.endsWith('/v1')) {
        return `${normalizedBase}/chat/completions`;
    }
    // Otherwise, try with /v1 appended
    return `${normalizedBase}/v1/chat/completions`;
}

/**
 * Get possible model list endpoint URLs to try (in order).
 */
export function getModelListUrls(normalizedBase: string): string[] {
    const urls: string[] = [];
    
    if (normalizedBase.endsWith('/v1')) {
        // Base already has /v1
        urls.push(`${normalizedBase}/models`);
        // Also try without /v1 as fallback
        const withoutV1 = normalizedBase.slice(0, -3);
        urls.push(`${withoutV1}/models`);
    } else {
        // Base doesn't have /v1
        urls.push(`${normalizedBase}/v1/models`);
        urls.push(`${normalizedBase}/models`);
    }
    
    return urls;
}

// ============================================================
// 3. Config Retrieval
// ============================================================

export interface AppConfig {
    id: string;
    name: string;
    baseUrl: string;
    apiKey: string;
    model: string;
    temperature: number;
}

/**
 * Get the currently active API config.
 * Returns null if no valid config exists.
 * Auto-repairs activeConfigId if it points to a missing config.
 */
export function getActiveConfig(): AppConfig | null {
    const configs = safeLoadFromStorage<AppConfig[]>('app_configs', []);
    if (!Array.isArray(configs) || configs.length === 0) return null;
    
    let activeId: string | null = null;
    try {
        activeId = localStorage.getItem('active_config_id');
    } catch (e) {
        // ignore
    }
    
    let config = configs.find(c => c.id === activeId);
    
    if (!config) {
        // Fallback to first config and auto-repair
        config = configs[0];
        if (config) {
            try {
                localStorage.setItem('active_config_id', config.id);
            } catch (e) {
                // ignore
            }
        }
    }
    
    if (!config || !config.apiKey) return null;
    
    return config;
}

/**
 * Get the API config designated for auto features (auto-message, auto-moments, auto-summary).
 * Falls back to the default active config if no feature config is set.
 */
export function getAutoFeatureConfig(): AppConfig | null {
    let featureConfigId: string | null = null;
    try {
        featureConfigId = localStorage.getItem('auto_feature_config_id');
    } catch (e) {
        // ignore
    }
    
    if (featureConfigId) {
        const configs = safeLoadFromStorage<AppConfig[]>('app_configs', []);
        if (Array.isArray(configs)) {
            const featureConfig = configs.find(c => c.id === featureConfigId);
            if (featureConfig && featureConfig.apiKey) return featureConfig;
        }
    }
    
    // Fall back to active config
    return getActiveConfig();
}

// ============================================================
// 4. Fetch with Timeout & Diagnostics
// ============================================================

export class ApiError extends Error {
    public status: number;
    public isTimeout: boolean;
    public isCors: boolean;
    public isNetwork: boolean;
    
    constructor(message: string, opts: { status?: number; isTimeout?: boolean; isCors?: boolean; isNetwork?: boolean } = {}) {
        super(message);
        this.name = 'ApiError';
        this.status = opts.status || 0;
        this.isTimeout = opts.isTimeout || false;
        this.isCors = opts.isCors || false;
        this.isNetwork = opts.isNetwork || false;
    }
}

/**
 * Fetch wrapper with timeout and better error diagnostics.
 */
export async function apiFetch(
    url: string, 
    options: RequestInit, 
    timeoutMs: number = 30000
): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    
    try {
        const response = await fetch(url, {
            ...options,
            signal: controller.signal,
        });
        clearTimeout(timer);
        return response;
    } catch (err: any) {
        clearTimeout(timer);
        
        if (err.name === 'AbortError') {
            throw new ApiError(
                `请求超时 (${timeoutMs / 1000}s)，请检查网络或 API 地址是否正确`,
                { isTimeout: true }
            );
        }
        
        // Detect CORS errors (TypeError with "Failed to fetch" in most browsers)
        if (err instanceof TypeError && (
            err.message.includes('Failed to fetch') ||
            err.message.includes('NetworkError') ||
            err.message.includes('Network request failed') ||
            err.message.includes('Load failed')
        )) {
            // Could be CORS or network - provide helpful diagnostics
            throw new ApiError(
                `网络请求失败: 可能是 CORS 跨域限制、网络连接问题或 API 地址错误。\n请确认: 1) API 地址是否正确 2) API 服务是否支持跨域 3) 网络是否通畅`,
                { isNetwork: true, isCors: true }
            );
        }
        
        throw new ApiError(
            `请求失败: ${err.message || '未知错误'}`,
            { isNetwork: true }
        );
    }
}

// ============================================================
// Global Rate Limiter for API calls
// ============================================================

/**
 * Simple token-bucket rate limiter.
 * Tracks timestamps of recent API calls and enforces a max calls/window limit.
 * When the limit is hit, queued calls wait automatically.
 */
const _rateLimiter = {
    timestamps: [] as number[],
    maxCalls: 4,             // Leave headroom below server limit (5/min)
    windowMs: 60_000,        // 1 minute window
    _mutex: Promise.resolve() as Promise<void>,  // Serialize slot acquisition
};

/**
 * Acquire a rate-limit slot. Serialized via promise chain to prevent
 * concurrent callers from racing for the same slot.
 */
export function waitForRateSlot(): Promise<void> {
    const prev = _rateLimiter._mutex;
    let releaseMutex: () => void;
    _rateLimiter._mutex = new Promise<void>(r => { releaseMutex = r; });

    return prev.then(async () => {
        // eslint-disable-next-line no-constant-condition
        while (true) {
            const now = Date.now();
            // Prune timestamps outside the window
            _rateLimiter.timestamps = _rateLimiter.timestamps.filter(
                t => now - t < _rateLimiter.windowMs
            );

            if (_rateLimiter.timestamps.length < _rateLimiter.maxCalls) {
                // Slot available — claim it
                _rateLimiter.timestamps.push(now);
                releaseMutex!();
                return;
            }

            // No slot — wait until the oldest timestamp expires
            const oldestInWindow = _rateLimiter.timestamps[0];
            const waitMs = oldestInWindow + _rateLimiter.windowMs - now + 500;
            console.log(
                `[RateLimiter] Throttling: ${_rateLimiter.timestamps.length}/${_rateLimiter.maxCalls} calls in window. Waiting ${Math.round(waitMs / 1000)}s...`
            );
            await new Promise(r => setTimeout(r, waitMs));
            // Loop back to re-check
        }
    });
}

/**
 * Make an API chat completion request with proper URL normalization and timeout.
 * Includes global rate limiting to prevent 429 errors.
 */
export async function apiChatCompletions(
    config: AppConfig,
    body: any,
    timeoutMs: number = 60000
): Promise<any> {
    const base = normalizeBaseUrl(config.baseUrl);
    
    // Try primary URL first
    const primaryUrl = getChatCompletionsUrl(base);
    
    try {
        await waitForRateSlot();
        
        const response = await apiFetch(primaryUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${config.apiKey}`,
            },
            body: JSON.stringify(body),
        }, timeoutMs);
        
        if (!response.ok) {
            // If 404, try alternate URL pattern
            if (response.status === 404) {
                const altUrl = base.endsWith('/v1')
                    ? `${base.slice(0, -3)}/chat/completions`
                    : `${base}/chat/completions`;
                
                const altResponse = await apiFetch(altUrl, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${config.apiKey}`,
                    },
                    body: JSON.stringify(body),
                }, timeoutMs);
                
                if (altResponse.ok) {
                    return await altResponse.json();
                }
            }
            
            const errData = await response.json().catch(() => ({}));
            throw new ApiError(
                errData.error?.message || `API 错误: ${response.status} ${response.statusText}`,
                { status: response.status }
            );
        }
        
        return await response.json();
    } catch (err) {
        if (err instanceof ApiError) throw err;
        throw new ApiError(`请求失败: ${(err as Error).message}`, { isNetwork: true });
    }
}