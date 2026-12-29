/**
 * mcpClient.ts - 极简远程 MCP 客户端（Streamable HTTP / JSON-RPC 2.0）
 *
 * 用于在浏览器里连接远程 MCP 服务器（例如 fish-ncm 的 /mcp 链接）：
 *   - initialize → notifications/initialized → tools/list → tools/call
 *   - 兼容 application/json 与 text/event-stream 两种响应
 *   - 自动记住 mcp-session-id 并在后续请求中带上
 *   - 支持配置多个 MCP 服务器（每个服务器有独立的 id/name/enabled/url/headers）
 *
 * 配置保存在 localStorage 的 `mcp_servers` 键下（数组）。
 * 旧版本的单服务器配置 `mcp_config` 会自动迁移。
 */

export interface McpServer {
    id: string;
    name: string;
    enabled: boolean;
    url: string;
    /** 额外的请求头，每行一个，格式 Name: Value（部分服务需要 Authorization） */
    headers?: string;
}

export interface McpTool {
    name: string;
    description?: string;
    inputSchema?: any;
}

const SERVERS_KEY = 'mcp_servers';
const LEGACY_CONFIG_KEY = 'mcp_config';
const TOOLS_TTL = 60_000; // 工具列表缓存 1 分钟

export function newMcpServerId(): string {
    return 'mcp_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
}

export function loadMcpServers(): McpServer[] {
    try {
        const raw = localStorage.getItem(SERVERS_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                return parsed
                    .filter((s: any) => s && typeof s === 'object')
                    .map((s: any) => ({
                        id: typeof s.id === 'string' && s.id ? s.id : newMcpServerId(),
                        name: typeof s.name === 'string' && s.name ? s.name : 'MCP 服务器',
                        enabled: !!s.enabled,
                        url: typeof s.url === 'string' ? s.url : '',
                        headers: typeof s.headers === 'string' ? s.headers : '',
                    }));
            }
        }
        // 迁移旧版单服务器配置 mcp_config
        const legacyRaw = localStorage.getItem(LEGACY_CONFIG_KEY);
        if (legacyRaw) {
            const legacy = JSON.parse(legacyRaw);
            if (legacy && typeof legacy.url === 'string' && legacy.url) {
                const migrated: McpServer[] = [{
                    id: newMcpServerId(),
                    name: 'MCP 服务器',
                    enabled: !!legacy.enabled,
                    url: legacy.url,
                    headers: typeof legacy.headers === 'string' ? legacy.headers : '',
                }];
                try { localStorage.setItem(SERVERS_KEY, JSON.stringify(migrated)); } catch { /* ignore */ }
                return migrated;
            }
        }
        return [];
    } catch {
        return [];
    }
}

export function saveMcpServers(list: McpServer[]): void {
    try {
        localStorage.setItem(SERVERS_KEY, JSON.stringify(list));
    } catch (e) {
        console.warn('[mcp] saveMcpServers failed', e);
    }
}

/** 解析 "Name: Value" 多行文本为请求头对象 */
function parseExtraHeaders(raw?: string, url?: string): Record<string, string> {
    const out: Record<string, string> = {};
    if (raw) {
        for (const line of raw.split(/\r?\n/)) {
            const idx = line.indexOf(':');
            if (idx <= 0) continue;
            const name = line.slice(0, idx).trim();
            const value = line.slice(idx + 1).trim();
            if (name) out[name] = value;
        }
    }
    // 很多远程 MCP（如 CineIsle 映屿）在 tools/call 时要求 token 放在请求头里，
    // 而 URL 里通常已经带了 ?token=xxx；这里自动提取并补上 Authorization 头。
    if (url) {
        try {
            const u = new URL(url);
            const tok = u.searchParams.get('token') || u.searchParams.get('key') || u.searchParams.get('apikey');
            if (tok) {
                const hasAuth = Object.keys(out).some(k => k.toLowerCase() === 'authorization');
                if (!hasAuth) out['Authorization'] = `Bearer ${tok}`;
                if (!Object.keys(out).some(k => k.toLowerCase() === 'x-cineisle-token')) out['X-CineIsle-Token'] = tok;
            }
        } catch { /* ignore */ }
    }
    return out;
}

function normalizeMcpUrl(raw: string): string {
    let url = (raw || '').trim();
    if (!url) return '';
    // 用户可能只贴了 https://xxx.workers.dev（没有 /mcp），补上默认路径
    try {
        const u = new URL(url);
        if (u.pathname === '/' || u.pathname === '') {
            u.pathname = '/mcp';
            url = u.toString();
        }
    } catch {
        // 非法 URL 原样返回，调用时再报错
    }
    return url;
}

// ---------------- 会话状态 ----------------

interface SessionState {
    sessionId: string | null;
    initialized: boolean;
    protocolVersion: string;
    initPromise: Promise<void> | null;
}

const _sessions = new Map<string, SessionState>();
const _toolsCache = new Map<string, { tools: McpTool[]; time: number }>();

function getSession(url: string): SessionState {
    let s = _sessions.get(url);
    if (!s) {
        s = { sessionId: null, initialized: false, protocolVersion: '2025-03-26', initPromise: null };
        _sessions.set(url, s);
    }
    return s;
}

export function resetMcpSession(url?: string): void {
    if (url) _sessions.delete(url);
    else _sessions.clear();
    _toolsCache.clear();
}

// ---------------- 底层请求 ----------------

let _rpcId = 1;

interface RpcOptions {
    session?: SessionState;
    timeoutMs?: number;
}

/**
 * 发送一条 JSON-RPC 请求并等待对应 id 的响应。
 * 支持普通 JSON 响应和 SSE（text/event-stream）响应。
 */
async function rpcRequest(
    url: string,
    method: string,
    params: any,
    extraHeaders: Record<string, string>,
    opts: RpcOptions = {}
): Promise<any> {
    const id = _rpcId++;
    const body = JSON.stringify({ jsonrpc: '2.0', id, method, params });
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/event-stream',
        ...extraHeaders,
    };
    if (opts.session?.sessionId) headers['Mcp-Session-Id'] = opts.session.sessionId;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 30000);

    let resp: Response;
    try {
        resp = await fetch(url, {
            method: 'POST',
            headers,
            body,
            signal: controller.signal,
            credentials: 'omit',
        });
    } catch (err: any) {
        clearTimeout(timer);
        const msg = err?.message || String(err);
        throw new Error(
            /Failed to fetch|NetworkError|Load failed/i.test(msg)
                ? `无法连接 MCP 服务器（可能是 CORS 跨域限制或地址错误）：${msg}`
                : `MCP 请求失败：${msg}`
        );
    }

    // 记录服务端下发的会话 id
    const sid = resp.headers.get('mcp-session-id');
    if (sid && opts.session) opts.session.sessionId = sid;

    if (!resp.ok) {
        clearTimeout(timer);
        const text = await resp.text().catch(() => '');
        throw new Error(`MCP 服务器返回 ${resp.status}${text ? `：${text.slice(0, 200)}` : ''}`);
    }

    const contentType = (resp.headers.get('content-type') || '').toLowerCase();

    // SSE 流：逐块读取，找到和我们 id 匹配的 JSON-RPC 响应
    if (contentType.includes('text/event-stream') && resp.body) {
        try {
            const reader = resp.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                // SSE 事件以空行分隔
                let sepIdx: number;
                while ((sepIdx = buffer.indexOf('\n\n')) !== -1 || (sepIdx = buffer.indexOf('\r\n\r\n')) !== -1) {
                    const eventBlock = buffer.slice(0, sepIdx);
                    buffer = buffer.slice(sepIdx + (buffer.startsWith('\r\n\r\n', sepIdx) ? 4 : 2));
                    const dataLines = eventBlock
                        .split(/\r?\n/)
                        .filter(l => l.startsWith('data:'))
                        .map(l => l.slice(5).trim());
                    for (const dl of dataLines) {
                        if (!dl) continue;
                        try {
                            const msg = JSON.parse(dl);
                            if (msg && msg.id === id) {
                                reader.cancel().catch(() => {});
                                if (msg.error) throw new Error(msg.error.message || JSON.stringify(msg.error));
                                return msg.result;
                            }
                        } catch (e: any) {
                            if (e && typeof e.message === 'string' && !(e instanceof SyntaxError)) throw e;
                        }
                    }
                }
            }
            throw new Error('MCP SSE 响应结束但没有收到匹配的结果');
        } finally {
            clearTimeout(timer);
        }
    }

    // 普通 JSON
    const text = await resp.text();
    clearTimeout(timer);
    if (!text) return undefined;
    let msg: any;
    try {
        msg = JSON.parse(text);
    } catch {
        throw new Error(`MCP 响应不是合法 JSON：${text.slice(0, 200)}`);
    }
    // 某些服务可能直接返回结果对象而不是 JSON-RPC 包裹
    if (msg && msg.error) throw new Error(msg.error.message || JSON.stringify(msg.error));
    if (msg && 'result' in msg) return msg.result;
    return msg;
}

async function rpcNotify(
    url: string,
    method: string,
    params: any,
    extraHeaders: Record<string, string>,
    opts: RpcOptions = {}
): Promise<void> {
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/event-stream',
        ...extraHeaders,
    };
    if (opts.session?.sessionId) headers['Mcp-Session-Id'] = opts.session.sessionId;
    try {
        const resp = await fetch(url, {
            method: 'POST',
            headers,
            body: JSON.stringify({ jsonrpc: '2.0', method, params }),
            credentials: 'omit',
        });
        const sid = resp.headers.get('mcp-session-id');
        if (sid && opts.session) opts.session.sessionId = sid;
    } catch {
        // 通知失败不致命
    }
}

// ---------------- 对外接口 ----------------

async function ensureInitialized(url: string, extraHeaders: Record<string, string>): Promise<SessionState> {
    const session = getSession(url);
    if (session.initialized) return session;
    if (!session.initPromise) {
        session.initPromise = (async () => {
            const result = await rpcRequest(url, 'initialize', {
                protocolVersion: '2025-03-26',
                capabilities: {},
                clientInfo: { name: 'xiaoxinji', version: '1.0.0' },
            }, extraHeaders, { session });
            if (result?.protocolVersion) session.protocolVersion = result.protocolVersion;
            await rpcNotify(url, 'notifications/initialized', {}, extraHeaders, { session });
            session.initialized = true;
        })().catch(err => {
            session.initPromise = null;
            throw err;
        });
    }
    await session.initPromise;
    return session;
}

/** 获取远程 MCP 的工具列表（带 1 分钟缓存） */
export async function mcpListTools(urlRaw: string, extraHeadersRaw?: string, forceRefresh: boolean = false): Promise<McpTool[]> {
    const url = normalizeMcpUrl(urlRaw);
    if (!url) return [];
    const cached = _toolsCache.get(url);
    if (!forceRefresh && cached && Date.now() - cached.time < TOOLS_TTL) return cached.tools;

    const extraHeaders = parseExtraHeaders(extraHeadersRaw, url);
    const session = await ensureInitialized(url, extraHeaders);
    let result: any;
    try {
        result = await rpcRequest(url, 'tools/list', {}, extraHeaders, { session });
    } catch (err) {
        // 会话可能已过期（服务重启/Worker 重连）：重建一次再试
        session.initialized = false;
        session.sessionId = null;
        session.initPromise = null;
        const s2 = await ensureInitialized(url, extraHeaders);
        result = await rpcRequest(url, 'tools/list', {}, extraHeaders, { session: s2 });
    }
    const tools: McpTool[] = Array.isArray(result?.tools) ? result.tools : [];
    _toolsCache.set(url, { tools, time: Date.now() });
    return tools;
}

export interface McpCallResult {
    /** 工具返回的文本（含 OCR / 字幕 / 状态等） */
    text: string;
    /** 工具返回的图片地址（http(s) URL 或 data:image/...;base64） */
    images: string[];
}

/** 调用远程 MCP 的一个工具，返回文本 + 图片 */
export async function mcpCallToolRich(urlRaw: string, toolName: string, args: any, extraHeadersRaw?: string): Promise<McpCallResult> {
    const url = normalizeMcpUrl(urlRaw);
    if (!url) throw new Error('未配置 MCP 地址');
    const extraHeaders = parseExtraHeaders(extraHeadersRaw, url);
    let session = await ensureInitialized(url, extraHeaders);
    let result: any;
    try {
        result = await rpcRequest(url, 'tools/call', { name: toolName, arguments: args || {} }, extraHeaders, { session, timeoutMs: 60000 });
    } catch (err) {
        // 会话过期时重连重试一次
        session.initialized = false;
        session.sessionId = null;
        session.initPromise = null;
        session = await ensureInitialized(url, extraHeaders);
        result = await rpcRequest(url, 'tools/call', { name: toolName, arguments: args || {} }, extraHeaders, { session, timeoutMs: 60000 });
    }
    const { text, images } = extractContent(result?.content);
    if (result?.isError) {
        throw new Error(text || 'MCP 工具返回错误');
    }
    let finalText = text;
    if (!finalText && result?.structuredContent !== undefined) {
        const sc = JSON.stringify(result.structuredContent);
        finalText = sc || '';
    }
    if (!finalText) finalText = JSON.stringify(result ?? null);
    // 有些服务（如映屿的截图）把图片地址放在文本/结构化结果里而不是 image 类型 content 中
    const discovered = extractImageUrls(finalText + '\n' + (result?.structuredContent !== undefined ? JSON.stringify(result.structuredContent) : ''));
    for (const u of discovered) if (!images.includes(u)) images.push(u);
    return { text: finalText, images };
}

/** 调用远程 MCP 的一个工具，只返回文本结果 */
export async function mcpCallTool(urlRaw: string, toolName: string, args: any, extraHeadersRaw?: string): Promise<string> {
    const r = await mcpCallToolRich(urlRaw, toolName, args, extraHeadersRaw);
    return r.text;
}

function extractContent(content: any): { text: string; images: string[] } {
    if (!Array.isArray(content)) return { text: '', images: [] };
    const texts: string[] = [];
    const images: string[] = [];
    for (const c of content) {
        if (!c) continue;
        if (c.type === 'image') {
            if (typeof c.data === 'string' && c.data && typeof c.mimeType === 'string' && c.mimeType) {
                images.push(`data:${c.mimeType};base64,${c.data}`);
            } else if (typeof c.url === 'string' && c.url) {
                images.push(c.url);
            } else if (c.resource?.blob && c.resource?.mimeType) {
                images.push(`data:${c.resource.mimeType};base64,${c.resource.blob}`);
            }
            continue;
        }
        if (typeof c.text === 'string') { texts.push(c.text); continue; }
        if (c.type === 'resource' && typeof c.resource?.text === 'string') { texts.push(c.resource.text); continue; }
        try {
            const j = JSON.stringify(c);
            if (j && j.length < 2000) texts.push(j);
        } catch { /* ignore */ }
    }
    return { text: texts.filter(Boolean).join('\n'), images };
}

/** 从文本/JSON 里找出图片 URL（http(s) 或以 data:image 开头） */
function extractImageUrls(s: string): string[] {
    const out: string[] = [];
    if (!s) return out;
    const re = /(https?:\/\/[^\s"'<>\\]+?\.(?:png|jpe?g|webp|gif)(?:\?[^\s"'<>\\]*)?)/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(s)) !== null) {
        const u = m[1].replace(/[.,;]+$/, '');
        if (!out.includes(u)) out.push(u);
    }
    return out;
}

/**
 * 把 MCP 工具转换成 OpenAI 兼容的 tools 数组。
 * 返回 { tools, nameMap }：nameMap 用于把（清洗后的）函数名映射回原始 MCP 工具名。
 */
export function mcpToolsToOpenAI(mcpTools: McpTool[]): {
    tools: any[];
    nameMap: Map<string, string>;
} {
    const nameMap = new Map<string, string>();
    const tools: any[] = [];
    for (const t of mcpTools) {
        if (!t || !t.name) continue;
        let fnName = t.name.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
        let i = 1;
        while (nameMap.has(fnName) && nameMap.get(fnName) !== t.name) {
            fnName = `${t.name.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 56)}_${i++}`;
        }
        nameMap.set(fnName, t.name);
        const schema = t.inputSchema && typeof t.inputSchema === 'object'
            ? t.inputSchema
            : { type: 'object', properties: {} };
        tools.push({
            type: 'function',
            function: {
                name: fnName,
                description: (t.description || '').slice(0, 1024),
                parameters: schema,
            },
        });
    }
    return { tools, nameMap };
}
