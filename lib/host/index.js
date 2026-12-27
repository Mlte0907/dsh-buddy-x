/**
 * dsh-buddy-x（BuddyX）宿主插件入口。
 * - 原生兼容 DSH 0.3+/0.4+，采用 Capability-first 自检。
 * - 所有路由与自动签到定时器均托管进 ctx.effect()，保证热重载安全无泄漏。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { WorkBuddyAdapter } from './adapter.js';
import { addAccount, claimDailyCheckin, defaultDomainForRealm, fetchAccount, fetchCheckinStatus, getAccountHealth, listAccounts, loginPoll, peekAccounts, removeAccount, renameAccount, resolveRealm, setMode, startLogin, } from './auth.js';
import { buildGlobalModelList, buildModelList, clearGlobalModelsCache, fetchGlobalModels, } from './catalog.js';
import { envDiagnostics, installLiveSection } from './compat.js';
import { detectMagpie, MAGPIE_INSTALL_URL, readMode, writeMode } from './mode.js';
import { getPacingSnapshot } from './pacing.js';
import { clearSnapshotCache, snapshot } from './snapshot.js';
import { configFile, readJsonSafe, writeJsonAtomic } from './storage.js';
export const name = 'buddy-x';
export const inject = ['llm', 'webServer'];
function loadSchemaLib() {
    const home = process.env.DSH_HOME || path.join(os.homedir() || process.env.HOME || '', '.dsh');
    const bases = [import.meta.url];
    try {
        for (const n of fs.readdirSync(path.join(home, 'profiles'))) {
            bases.push(pathToFileURL(path.join(home, 'profiles', n, 'package.json')).href);
        }
    }
    catch { }
    for (const base of bases) {
        try {
            const req = createRequire(base);
            const m = req('@deepseek-ai/schemastery');
            const z = m && (m.default ?? m);
            if (z && typeof z.object === 'function')
                return z;
        }
        catch { }
    }
    return null;
}
const z = loadSchemaLib();
export const Config = z
    ? z.object({
        displayName: z.string().default('WorkBuddy'),
        // Empty default means "not explicitly overridden": buildModelList merges
        // the 21 built-in CN models with local product-snapshot models. Supplying
        // a non-empty list still overrides the catalog explicitly.
        knownModels: z.array(z.string()).default([]),
        extraModels: z.array(z.string()).default([]),
        defaultContextWindow: z.number().default(1000000),
        maxTokens: z.number().default(128000),
    })
    : undefined;
export { WorkBuddyAdapter };
function checkinLogFile() {
    return configFile('checkin.json');
}
function readCheckinLog() {
    return readJsonSafe(checkinLogFile());
}
function writeCheckinLog(log) {
    try {
        writeJsonAtomic(checkinLogFile(), log, 0o600);
    }
    catch { }
}
function sendJSON(res, payload, status = 200) {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(payload));
}
async function readBodyJson(req) {
    let body = '';
    for await (const chunk of req)
        body += chunk;
    if (!body)
        return {};
    try {
        const parsed = JSON.parse(body);
        return parsed && typeof parsed === 'object' ? parsed : {};
    }
    catch {
        return {};
    }
}
export function apply(ctx, config) {
    try {
        applyInner(ctx, config);
    }
    catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        ctx.logger?.warn?.(`[buddy-x] apply degraded: ${msg}`);
    }
}
function applyInner(ctx, config) {
    const cfg = config || {};
    const cnModels = buildModelList({
        knownModels: cfg.knownModels,
        extraModels: cfg.extraModels,
        defaultContextWindow: cfg.defaultContextWindow,
        maxTokens: cfg.maxTokens,
    });
    const globalModels = () => buildGlobalModelList({
        defaultContextWindow: cfg.defaultContextWindow,
        maxTokens: cfg.maxTokens,
    });
    const refreshGlobalIfSignedIn = async (force = false) => {
        try {
            const accounts = await peekAccounts();
            const globalAcc = accounts.find((a) => resolveRealm(a.realm, a.domain) === 'global');
            if (globalAcc)
                await fetchGlobalModels(globalAcc, force);
        }
        catch { }
    };
    const cnConnection = () => ({
        displayName: cfg.displayName || 'WorkBuddy',
        models: cnModels,
        defaultContextWindow: cfg.defaultContextWindow || 1000000,
        maxTokens: cfg.maxTokens || 128000,
    });
    const globalConnection = () => ({
        displayName: 'WorkBuddy AI',
        models: globalModels(),
        defaultContextWindow: cfg.defaultContextWindow || 1000000,
        maxTokens: cfg.maxTokens || 128000,
    });
    const commonAdapterDeps = {
        dependencies: { resolveAttachments: () => ctx.get?.('attachments') },
        onImageError: (error) => {
            const msg = error instanceof Error ? error.message : String(error);
            ctx.logger?.warn?.(`[buddy-x] image load failed: ${msg}`);
        },
    };
    const cnAdapter = new WorkBuddyAdapter({
        connection: cnConnection,
        realm: 'cn',
        ...commonAdapterDeps,
    });
    const globalAdapter = new WorkBuddyAdapter({
        connection: globalConnection,
        realm: 'global',
        refreshModels: () => refreshGlobalIfSignedIn(false),
        ...commonAdapterDeps,
    });
    ctx.llm.registerAdapter(['workbuddy'], cnAdapter);
    ctx.llm.registerAdapter(['workbuddy-ai'], globalAdapter);
    ctx.llm.registerConfigurableProviders([
        { provider: 'workbuddy', displayName: cfg.displayName || 'WorkBuddy', settingsNs: 'buddy-x', settingsPath: [] },
        { provider: 'workbuddy-ai', displayName: 'WorkBuddy AI', settingsNs: 'buddy-x', settingsPath: [] },
    ]);
    if (typeof ctx.llm.registerModelDiscovery === 'function') {
        try {
            // 0.4 契约：发现结果是扁平 LlmDiscoveredModel = { id, name?, contextWindow?, maxTokens?, inputModalities? }
            // （dsh-llm/src/types.ts:347-358）。宿主 discoverModels 只拷贝这五个字段，旧的
            // { provider, context: { contextWindow }, defaultMaxTokens } 嵌套会被静默过滤丢弃。
            // 按 request.provider 区分路由：workbuddy → CN 目录，workbuddy-ai → 国际目录，
            // 未指定（baseURL 草稿）→ 两者合并。
            const toDiscovered = (m) => ({
                id: m.id,
                name: m.name,
                contextWindow: m.contextWindow,
                maxTokens: m.maxTokens,
                inputModalities: (m.inputModalities || ['text']).slice(),
            });
            ctx.llm.registerModelDiscovery('buddy-x', async (request) => {
                await refreshGlobalIfSignedIn(false);
                const provider = typeof request?.provider === 'string' ? request.provider : '';
                const entries = [];
                if (provider !== 'workbuddy-ai')
                    entries.push(...cnModels.map(toDiscovered));
                if (provider !== 'workbuddy')
                    entries.push(...globalModels().map(toDiscovered));
                return entries;
            });
        }
        catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            ctx.logger?.warn?.(`[buddy-x] model discovery refused: ${msg}`);
        }
    }
    // 后台预热国际版在线模型目录（若已登录国际版账号）
    void refreshGlobalIfSignedIn(false);
    if (Config && typeof ctx.inject === 'function') {
        ctx.inject(['settings'], (settingsCtx) => {
            try {
                installLiveSection(settingsCtx.settings, ctx, 'buddy-x', Config, cfg, {});
            }
            catch (error) {
                const msg = error instanceof Error ? error.message : String(error);
                ctx.logger?.warn?.(`[buddy-x] settings section failed: ${msg}`);
            }
        });
    }
    const env0 = envDiagnostics(ctx);
    if (!env0.compatible) {
        ctx.logger?.warn?.(`[buddy-x] 缺少宿主关键能力: ${env0.capabilities.missing.join(', ')}`);
    }
    else {
        ctx.logger?.info?.(`[buddy-x] env ok: dsh=${env0.dsh || 'unknown'} plugin=${env0.plugin}`);
    }
    const CHECKIN_CACHE_TTL_MS = 10 * 60_000;
    const QUERY_STAGGER_MS = 500;
    const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));
    const localDayKey = (ts) => {
        const d = new Date(ts);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    let checkinPanelCache = null;
    const invalidateCaches = () => {
        clearSnapshotCache();
        checkinPanelCache = null;
    };
    const runCheckin = async (reason) => {
        const out = { at: Date.now(), reason, results: [] };
        try {
            const prev = reason !== 'manual' ? readCheckinLog() : null;
            const doneToday = new Set();
            if (prev && localDayKey(prev.at) === localDayKey(Date.now())) {
                for (const item of prev.results || []) {
                    if (item && (item.status === 'claimed' || item.status === 'already') && item.name) {
                        doneToday.add(item.name);
                    }
                }
            }
            // 官方国内版与国际版 5.12.5+ 均已开放每日签到。
            const accounts = await peekAccounts();
            let queried = 0;
            for (const a of accounts) {
                const label = a.name || a.id;
                if (reason !== 'manual' && doneToday.has(label)) {
                    const prevItem = prev?.results.find((r) => r.name === label);
                    if (prevItem)
                        out.results.push(prevItem);
                    continue;
                }
                if (reason !== 'manual' && getAccountHealth(a.id)?.authExpired === true) {
                    out.results.push({
                        name: label,
                        status: 'error',
                        msg: '登录已失效，已跳过自动签到',
                    });
                    continue;
                }
                if (queried > 0)
                    await sleepMs(QUERY_STAGGER_MS);
                queried++;
                try {
                    const st = await fetchCheckinStatus(a);
                    if (st?.today_checked_in) {
                        out.results.push({
                            name: label,
                            status: 'already',
                            streak: Number(st.streak_days) || 0,
                            credit: Number(st.today_credit) || Number(st.daily_credit) || 0,
                        });
                        continue;
                    }
                    const r = await claimDailyCheckin(a);
                    out.results.push({
                        name: label,
                        status: r.ok ? (r.already ? 'already' : 'claimed') : 'failed',
                        msg: r.msg,
                        credit: Number(r.data?.today_credit) || Number(st?.daily_credit) || 0,
                    });
                }
                catch (error) {
                    out.results.push({
                        name: label,
                        status: 'error',
                        msg: error instanceof Error ? error.message : String(error),
                    });
                }
            }
        }
        catch (error) {
            out.results.push({
                name: '-',
                status: 'error',
                msg: error instanceof Error ? error.message : String(error),
            });
        }
        writeCheckinLog(out);
        invalidateCaches();
        return out;
    };
    const buildPanel = async (force = false) => {
        const acc = listAccounts();
        let detected = false;
        try {
            detected = await detectMagpie();
        }
        catch { }
        const env = envDiagnostics(ctx);
        const mode = readMode();
        let checkinStatus = null;
        let checkinAccounts = [];
        let checkedInCount = 0;
        if (!force && checkinPanelCache && Date.now() - checkinPanelCache.at < CHECKIN_CACHE_TTL_MS) {
            checkinStatus = checkinPanelCache.checkinStatus;
            checkinAccounts = checkinPanelCache.checkinAccounts;
            checkedInCount = checkinPanelCache.checkedInCount;
        }
        else {
            try {
                const accounts = await peekAccounts();
                let queried = 0;
                for (const a of accounts) {
                    const label = a.name || a.uid || a.id;
                    if (!force && getAccountHealth(a.id)?.authExpired === true) {
                        checkinAccounts.push({
                            id: a.id,
                            name: label,
                            ok: false,
                            error: '登录已失效，请在「设置 → WorkBuddy 用量」重新登录',
                        });
                        continue;
                    }
                    if (queried > 0)
                        await sleepMs(QUERY_STAGGER_MS);
                    queried++;
                    try {
                        const st = await fetchCheckinStatus(a);
                        const item = {
                            id: a.id,
                            name: label,
                            ok: true,
                            checkedIn: Boolean(st?.today_checked_in),
                            streakDays: Number(st?.streak_days) || 0,
                            dailyCredit: Number(st?.daily_credit) || 0,
                        };
                        checkinAccounts.push(item);
                        if (item.checkedIn)
                            checkedInCount++;
                        if (!checkinStatus && st)
                            checkinStatus = st;
                    }
                    catch (error) {
                        checkinAccounts.push({
                            id: a.id,
                            name: label,
                            ok: false,
                            error: error instanceof Error ? error.message : String(error),
                        });
                    }
                }
                checkinPanelCache = { at: Date.now(), checkinStatus, checkinAccounts, checkedInCount };
            }
            catch { }
        }
        return {
            ...acc,
            viaMagpie: mode.viaMagpie,
            magpie: { detected, url: MAGPIE_INSTALL_URL },
            checkin: {
                enabled: mode.autoCheckin,
                status: checkinStatus,
                last: readCheckinLog(),
                summary: { checkedIn: checkedInCount, total: checkinAccounts.length },
                accounts: checkinAccounts,
            },
            env,
            capabilities: { imageInput: Boolean(ctx.get?.('attachments')) },
        };
    };
    const loginStates = new Map();
    const routeDisposers = [];
    const registerRoute = (opts) => {
        try {
            const table = opts.kind === 'exact' ? ctx.webServer?.exact : ctx.webServer?.prefixes;
            if (table && typeof table.delete === 'function' && table.has?.(opts.path)) {
                table.delete(opts.path);
            }
            const d = ctx.webServer.register(opts);
            if (typeof d === 'function')
                routeDisposers.push(d);
        }
        catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            ctx.logger?.warn?.(`[buddy-x] route ${opts.path} skipped: ${msg}`);
        }
    };
    registerRoute({
        kind: 'exact',
        path: '/api/dsh-buddy-x/snapshot',
        handler: async (req, res) => {
            try {
                const mode = readMode();
                let realm;
                let force = false;
                try {
                    const u = new URL(req.url || '/', 'http://127.0.0.1');
                    const r = u.searchParams.get('realm');
                    if (r === 'cn' || r === 'global')
                        realm = r;
                    force = u.searchParams.get('force') === '1';
                }
                catch { }
                const payload = await snapshot({ mode: mode.viaMagpie ? 'magpie' : 'direct', fallbackMagpie: true, realm, force });
                sendJSON(res, payload);
            }
            catch (error) {
                sendJSON(res, {
                    ok: false,
                    provider: 'workbuddy',
                    label: 'WorkBuddy',
                    error: { message: error instanceof Error ? error.message : String(error) },
                    fetchedAt: new Date().toISOString(),
                });
            }
        },
    });
    registerRoute({
        kind: 'exact',
        path: '/api/dsh-buddy-x/panel',
        handler: async (req, res) => {
            try {
                let force = false;
                try {
                    const u = new URL(req.url || '/', 'http://127.0.0.1');
                    force = u.searchParams.get('force') === '1';
                }
                catch { }
                if (req.method === 'POST') {
                    const j = await readBodyJson(req);
                    if (typeof j.viaMagpie === 'boolean') {
                        if (j.viaMagpie && !(await detectMagpie())) {
                            return sendJSON(res, { ok: false, error: 'magpie-not-detected' });
                        }
                        writeMode({ viaMagpie: j.viaMagpie });
                    }
                    if (typeof j.autoCheckin === 'boolean')
                        writeMode({ autoCheckin: j.autoCheckin });
                    if (typeof j.mode === 'string' || typeof j.active === 'string')
                        setMode(j.mode, j.active);
                    if (j.checkinNow === true) {
                        await runCheckin('manual');
                        force = true;
                    }
                }
                sendJSON(res, { ok: true, ...(await buildPanel(force)) });
            }
            catch (error) {
                sendJSON(res, { ok: false, error: error instanceof Error ? error.message : String(error) });
            }
        },
    });
    registerRoute({
        kind: 'exact',
        path: '/api/dsh-buddy-x/accounts',
        handler: async (req, res) => {
            if (req.method === 'PATCH') {
                try {
                    const j = await readBodyJson(req);
                    const id = typeof j.id === 'string' ? j.id.trim() : '';
                    const nextName = typeof j.name === 'string' ? j.name.trim() : '';
                    if (!id || !nextName)
                        return sendJSON(res, { ok: false, error: 'missing-id-or-name' }, 400);
                    const result = renameAccount(id, nextName);
                    if (!result.renamed)
                        return sendJSON(res, { ok: false, error: 'account-not-found' }, 404);
                    sendJSON(res, { ok: true, ...(await buildPanel()) });
                }
                catch (error) {
                    sendJSON(res, { ok: false, error: error instanceof Error ? error.message : String(error) });
                }
                return;
            }
            if (req.method !== 'DELETE')
                return sendJSON(res, { ok: false, error: 'method-not-allowed' }, 405);
            try {
                const j = await readBodyJson(req);
                const id = typeof j.id === 'string' ? j.id.trim() : '';
                if (!id)
                    return sendJSON(res, { ok: false, error: 'missing-account-id' }, 400);
                const result = removeAccount(id);
                if (!result.removed)
                    return sendJSON(res, { ok: false, error: 'account-not-found' }, 404);
                clearGlobalModelsCache();
                invalidateCaches();
                sendJSON(res, { ok: true, ...(await buildPanel(true)) });
            }
            catch (error) {
                sendJSON(res, { ok: false, error: error instanceof Error ? error.message : String(error) });
            }
        },
    });
    registerRoute({
        kind: 'exact',
        path: '/api/dsh-buddy-x/login/start',
        handler: async (req, res) => {
            if (req.method !== 'POST')
                return sendJSON(res, { ok: false, error: 'method-not-allowed' }, 405);
            try {
                const j = await readBodyJson(req);
                const realm = j.realm === 'global' ? 'global' : 'cn';
                const s = await startLogin(realm);
                loginStates.set(s.state, { createdAt: Date.now(), realm });
                sendJSON(res, { ok: true, state: s.state, url: s.authUrl, realm });
            }
            catch (error) {
                sendJSON(res, { ok: false, error: error instanceof Error ? error.message : String(error) });
            }
        },
    });
    registerRoute({
        kind: 'exact',
        path: '/api/dsh-buddy-x/login/poll',
        handler: async (req, res) => {
            try {
                const j = await readBodyJson(req);
                const state = typeof j.state === 'string' ? j.state : '';
                if (!state)
                    return sendJSON(res, { ok: false, error: 'no-state' });
                const session = loginStates.get(state);
                const realm = session?.realm || (j.realm === 'global' ? 'global' : 'cn');
                if (session && Date.now() - session.createdAt > 300000) {
                    loginStates.delete(state);
                    return sendJSON(res, { ok: false, status: 'expired' });
                }
                const r = await loginPoll(state, realm);
                if (r.status === 'pending')
                    return sendJSON(res, { ok: true, status: 'pending' });
                if (r.status === 'error') {
                    loginStates.delete(state);
                    return sendJSON(res, { ok: false, status: 'error', error: r.message });
                }
                const t = r.token;
                const domain = t.domain || defaultDomainForRealm(realm);
                let acct = {};
                try {
                    acct = await fetchAccount(state, t.accessToken, domain, realm);
                }
                catch { }
                const now = Date.now();
                const acc = addAccount({
                    id: acct.uid || t.uid || undefined,
                    name: j.name || acct.nickname || acct.nickName || acct.name || (realm === 'global' ? 'WorkBuddy AI' : 'WorkBuddy'),
                    access: t.accessToken,
                    refresh: t.refreshToken || '',
                    expires: t.expiresIn > 0 ? now + t.expiresIn * 1000 : (t.expiresAt || 0),
                    refreshExpiresAt: t.refreshExpiresIn > 0 ? now + t.refreshExpiresIn * 1000 : (t.refreshExpiresAt || 0),
                    domain,
                    realm: resolveRealm(realm, domain),
                    uid: acct.uid || t.uid || '',
                    tokenType: t.tokenType || '',
                });
                if (acc.realm === 'global') {
                    clearGlobalModelsCache();
                    await fetchGlobalModels(acc, true).catch(() => { });
                }
                loginStates.delete(state);
                invalidateCaches();
                sendJSON(res, { ok: true, status: 'done', account: { id: acc.id, name: acc.name, uid: acc.uid, realm: acc.realm }, ...(await buildPanel(true)) });
            }
            catch (error) {
                sendJSON(res, { ok: false, error: error instanceof Error ? error.message : String(error) });
            }
        },
    });
    registerRoute({
        kind: 'exact',
        path: '/api/dsh-buddy-x/diag',
        handler: (_req, res) => {
            sendJSON(res, {
                ok: true,
                provider: 'workbuddy',
                env: envDiagnostics(ctx),
                pacing: getPacingSnapshot(),
                at: Date.now(),
            });
        },
    });
    // 自动签到定时器（每 30 分钟检查一次，启动 15 秒后首次执行）
    const tick = () => {
        if (readMode().autoCheckin)
            runCheckin('tick').catch(() => { });
    };
    const bootTimer = setTimeout(tick, 15000);
    bootTimer.unref?.();
    const intervalTimer = setInterval(tick, 30 * 60 * 1000);
    intervalTimer.unref?.();
    // 热重载安全：统一释放所有路由与定时器
    if (typeof ctx.effect === 'function') {
        ctx.effect(() => () => {
            clearTimeout(bootTimer);
            clearInterval(intervalTimer);
            for (const dispose of routeDisposers) {
                try {
                    dispose();
                }
                catch { }
            }
            loginStates.clear();
        });
    }
    ctx.logger?.info?.(`[buddy-x] providers "workbuddy" (${cnModels.length} CN) & "workbuddy-ai" (${globalModels().length} Global) registered`);
}
