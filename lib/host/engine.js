/**
 * WorkBuddy 聊天传输层（直连 copilot.tencent.com /v2/chat/completions 或经本机 Magpie 转发）。
 */
import crypto from 'node:crypto';
import { acceptLanguageForRealm, acquireAuthCandidates, baseUrlForRealm, chatUserAgentForRealm, clientPlatform, clientProductForRealm, clientVersionForRealm, defaultDomainForRealm, formatWorkBuddyHttpError, isAccountHealthy, originForRealm, readState, recordAccountHealth, refreshAuth, resolveRealm, } from './auth.js';
import { resolveModelPreferredRealm, stripProviderPrefix } from './catalog.js';
import { MAGPIE_BASE, readMode } from './mode.js';
import { acquireCandidateSlot } from './pacing.js';
import { configFile, writeJsonAtomic } from './storage.js';
const DEFAULT_SYSTEM = 'You are a helpful assistant.';
function randomHex32() {
    return crypto.randomBytes(16).toString('hex');
}
function stableHex32(seed, salt) {
    return crypto.createHash('sha256').update(`${seed}:${salt}`).digest('hex').slice(0, 32);
}
export function headersOf(a, stream, conversationSeed) {
    const realm = resolveRealm(a.realm, a.domain);
    const origin = originForRealm(realm);
    const seed = a.uid || a.id || 'buddy-x';
    const convId = conversationSeed ? stableHex32(seed, `conv:${conversationSeed}`) : randomHex32();
    const convReqId = randomHex32();
    const msgId = randomHex32();
    return {
        'content-type': 'application/json',
        accept: stream ? 'application/json, text/event-stream' : 'application/json',
        'accept-language': acceptLanguageForRealm(realm),
        'user-agent': chatUserAgentForRealm(realm),
        origin,
        referer: `${origin}/`,
        authorization: `Bearer ${a.access}`,
        'x-user-id': a.uid || '',
        'x-domain': a.domain || defaultDomainForRealm(realm),
        'x-no-enterprise-id': '1',
        'x-codebuddy-request': '1',
        'x-client-version': clientVersionForRealm(realm),
        'x-client-platform': clientPlatform(),
        'x-client-product': clientProductForRealm(realm),
        'x-agent-purpose': 'conversation',
        'x-agent-runtime': 'local-agent',
        'x-private-data': 'true',
        'x-ide-name': 'WorkBuddy',
        'x-ide-type': 'WorkBuddy',
        'x-ide-version': clientVersionForRealm(realm),
        'x-product': 'WorkBuddy',
        'x-machine-id': stableHex32(seed, 'machine'),
        'x-session-id': stableHex32(seed, 'session'),
        'x-conversation-id': convId,
        'x-conversation-request-id': convReqId,
        'x-conversation-message-id': msgId,
        'x-request-id': msgId,
        'x-root-request-id': convReqId,
        'x-trace-id': convReqId,
        'x-b3-traceid': convReqId,
        'x-b3-spanid': msgId.slice(0, 16),
        'x-b3-sampled': '1',
    };
}
function textOf(content) {
    if (typeof content === 'string')
        return content;
    if (!Array.isArray(content))
        return '';
    return content
        .map((p) => (typeof p?.text === 'string' ? p.text : ''))
        .filter(Boolean)
        .join('\n');
}
/**
 * WorkBuddy 渠道校验（11128）：system 开场必须固定；
 * 将 harness 的开头 system/developer 合并进 `<instructions>` 用户消息。
 */
export function shapeMessages(messages) {
    const msgs = (messages || []).map((m) => (m && m.role === 'developer' ? { ...m, role: 'system' } : m));
    let i = 0;
    const lead = [];
    while (i < msgs.length && msgs[i] && msgs[i].role === 'system') {
        lead.push(textOf(msgs[i].content));
        i++;
    }
    const said = lead.join('\n\n').trim();
    const rest = msgs.slice(i).map((m) => (m && m.role === 'system' ? { ...m, role: 'user' } : { ...m }));
    if (said && said !== DEFAULT_SYSTEM) {
        const text = `<instructions>\n${said}\n</instructions>`;
        const u = rest.findIndex((m) => m && m.role === 'user');
        if (u < 0) {
            rest.unshift({ role: 'user', content: text });
        }
        else {
            const c = rest[u].content;
            if (typeof c === 'string')
                rest[u] = { ...rest[u], content: `${text}\n\n${c}` };
            else if (Array.isArray(c))
                rest[u] = { ...rest[u], content: [{ type: 'text', text }, ...c] };
            else
                rest[u] = { ...rest[u], content: text };
        }
    }
    return [{ role: 'system', content: DEFAULT_SYSTEM }, ...rest];
}
export function parseReset(text) {
    const src = String(text || '');
    let m = src.match(/将在\s*(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
    if (!m)
        m = src.match(/reset at\s*(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/i);
    if (m) {
        const t = Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}+08:00`);
        if (Number.isFinite(t))
            return t;
    }
    const r = src.match(/"reset_at"\s*:\s*"?(\d{10})/);
    if (r)
        return Number(r[1]) * 1000;
    return null;
}
export function pinWindow(resetAt, text) {
    try {
        writeJsonAtomic(configFile('window.json'), {
            resetAt,
            at: Date.now(),
            note: String(text || '').slice(0, 200),
        }, 0o600);
    }
    catch { }
}
export async function* readSSE(stream) {
    const reader = stream.getReader();
    const dec = new TextDecoder();
    let buf = '';
    try {
        for (;;) {
            const { value, done } = await reader.read();
            if (done)
                break;
            buf += dec.decode(value, { stream: true });
            let idx;
            while ((idx = buf.indexOf('\n')) >= 0) {
                const line = buf.slice(0, idx).replace(/\r$/, '');
                buf = buf.slice(idx + 1);
                if (!line || !line.startsWith('data:'))
                    continue;
                const p = line.slice(5).trim();
                if (p === '[DONE]') {
                    yield '[DONE]';
                    return;
                }
                yield p;
            }
        }
    }
    finally {
        try {
            await reader.cancel();
        }
        catch { }
    }
}
export async function* streamChatRaw(o) {
    const mode = readMode();
    if (mode.viaMagpie) {
        const bodyM = {
            model: `workbuddy/${stripProviderPrefix(o.model)}`,
            messages: o.messages,
            stream: true,
            stream_options: { include_usage: true },
            ...(o.tools && o.tools.length > 0 ? { tools: o.tools } : {}),
            ...(o.temperature === undefined ? {} : { temperature: o.temperature }),
            ...(o.maxTokens === undefined ? {} : { max_tokens: o.maxTokens }),
            ...(o.reasoningEffort === undefined ? {} : { reasoning_effort: o.reasoningEffort }),
        };
        const res = await fetch(`${MAGPIE_BASE}/v1/chat/completions`, {
            method: 'POST',
            headers: {
                'content-type': 'application/json',
                accept: 'text/event-stream',
                authorization: `Bearer ${process.env.MAGPIE_GATEWAY_KEY || 'local'}`,
            },
            body: JSON.stringify(bodyM),
            signal: o.signal,
        });
        if (!res.ok) {
            const t = await res.text().catch(() => '');
            const err = new Error(`Magpie HTTP ${res.status} ${t.slice(0, 250)}`);
            err.status = res.status;
            throw err;
        }
        if (!res.body)
            throw new Error('Magpie 无响应体');
        yield* readSSE(res.body);
        return;
    }
    const strictRealm = Boolean(o.realm);
    const targetRealm = o.realm || resolveModelPreferredRealm(o.model);
    const accounts = o.auth ? [o.auth] : await acquireAuthCandidates(Date.now(), targetRealm, strictRealm);
    if (accounts.length === 0) {
        if (o.realm === 'global') {
            throw new Error('WorkBuddy AI（国际版）未登录，请在 设置 → WorkBuddy 用量 中点击「＋ 国际版」登录');
        }
        if (o.realm === 'cn') {
            throw new Error('WorkBuddy（国内版）未登录，请在 设置 → WorkBuddy 用量 中点击「＋ 国内版」登录');
        }
        throw new Error('WorkBuddy 未登录（请在 设置 → WorkBuddy 用量 中添加账号）');
    }
    const shapedMessages = shapeMessages(o.messages);
    const firstUserMsg = shapedMessages.find((m) => m && m.role === 'user');
    const conversationSeed = firstUserMsg ? textOf(firstUserMsg.content).slice(0, 256) : '';
    const body = {
        model: stripProviderPrefix(o.model),
        messages: shapedMessages,
        stream: true,
        stream_options: { include_usage: true },
        ...(o.tools && o.tools.length > 0 ? { tools: o.tools } : {}),
        ...(o.temperature === undefined ? {} : { temperature: o.temperature }),
        ...(o.maxTokens === undefined ? {} : { max_tokens: o.maxTokens }),
        ...(o.reasoningEffort === undefined ? {} : { reasoning_effort: o.reasoningEffort }),
    };
    const pinFirst = Boolean(o.auth) || readState().mode === 'single';
    const triedIds = new Set();
    let lastErr = null;
    for (;;) {
        const untried = accounts.filter((a) => !triedIds.has(a.id));
        if (untried.length === 0)
            break;
        const now = Date.now();
        const healthyUntried = untried.filter((a) => isAccountHealthy(a, now));
        const pool = healthyUntried.length > 0 ? healthyUntried : untried;
        const slotRealm = resolveRealm(pool[0].realm, pool[0].domain);
        const slot = await acquireCandidateSlot(pool, slotRealm, {
            signal: o.signal,
            pinFirst,
            isFailover: triedIds.size > 0,
        });
        let a = slot.account;
        triedIds.add(a.id);
        try {
            let realm = resolveRealm(a.realm, a.domain);
            let baseUrl = baseUrlForRealm(realm);
            let res;
            try {
                res = await fetch(`${baseUrl}/v2/chat/completions`, {
                    method: 'POST',
                    headers: headersOf(a, true, conversationSeed),
                    body: JSON.stringify(body),
                    signal: o.signal,
                });
            }
            catch (e) {
                if (o.signal?.aborted)
                    throw e;
                lastErr = e;
                continue;
            }
            if (res.status === 401) {
                let t = await res.text().catch(() => '');
                let wwwAuth = res.headers.get('www-authenticate');
                let refreshErrMsg = '';
                if (a.refresh) {
                    try {
                        a = await refreshAuth(a);
                        realm = resolveRealm(a.realm, a.domain);
                        baseUrl = baseUrlForRealm(realm);
                        const retryRes = await fetch(`${baseUrl}/v2/chat/completions`, {
                            method: 'POST',
                            headers: headersOf(a, true, conversationSeed),
                            body: JSON.stringify(body),
                            signal: o.signal,
                        });
                        res = retryRes;
                        if (res.status === 401) {
                            t = await res.text().catch(() => '');
                            wwwAuth = res.headers.get('www-authenticate');
                        }
                    }
                    catch (refreshErr) {
                        if (o.signal?.aborted)
                            throw refreshErr;
                        refreshErrMsg = refreshErr instanceof Error ? refreshErr.message : String(refreshErr);
                    }
                }
                if (res.status === 401) {
                    const err = new Error(formatWorkBuddyHttpError(401, t, wwwAuth, refreshErrMsg));
                    err.status = 401;
                    lastErr = err;
                    recordAccountHealth(a.id, { authExpired: true });
                    continue;
                }
            }
            if (!res.ok) {
                const t = await res.text().catch(() => '');
                const wwwAuth = res.headers.get('www-authenticate');
                const err = new Error(formatWorkBuddyHttpError(res.status, t, wwwAuth));
                err.status = res.status;
                lastErr = err;
                if (res.status === 402) {
                    recordAccountHealth(a.id, { cooldownUntil: Date.now() + 60 * 60_000 });
                }
                if (res.status === 429) {
                    const reset = parseReset(t);
                    if (reset)
                        pinWindow(reset, t);
                    recordAccountHealth(a.id, { cooldownUntil: reset || Date.now() + 10 * 60_000 });
                }
                const isAccountRestricted = res.status === 403 && /11140/.test(t);
                if (isAccountRestricted) {
                    recordAccountHealth(a.id, { cooldownUntil: Date.now() + 30 * 60_000 });
                }
                if (res.status === 401 || res.status === 402 || res.status === 429 || isAccountRestricted)
                    continue;
                throw err;
            }
            if (!res.body) {
                lastErr = new Error('WorkBuddy 无响应体');
                continue;
            }
            recordAccountHealth(a.id, { ok: true });
            yield* readSSE(res.body);
            return;
        }
        finally {
            slot.release();
        }
    }
    throw lastErr || new Error('WorkBuddy 所有账号均失败');
}
