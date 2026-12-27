/**
 * WorkBuddy 用量快照聚合层。
 * 关键改进：直连模式使用 peekAccounts()（不污染 rr 指针），并并发查询各账号独立配额。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fetchCredits, getAccountHealth, peekAccounts, recordAccountHealth, resolveRealm } from './auth.js';
import { MAGPIE_BASE, readMode } from './mode.js';
import { readJsonSafe, resolveConfigDir } from './storage.js';
import { computeTokenWindow } from './tokenwindow.js';
import { recordDirectUsage } from './usage-ledger.js';
const REQUEST_TIMEOUT_MS = 6000;
const HISTORY_LIMIT = 32;
const HOURLY_HOURS = 12;
const DEFAULT_SNAPSHOT_CACHE_TTL_MS = 5 * 60_000;
const DEFAULT_QUERY_STAGGER_MS = 500;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const snapshotCache = new Map();
export function clearSnapshotCache() {
    snapshotCache.clear();
}
function localDateKey(d) {
    const dt = d instanceof Date ? d : new Date();
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const day = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}
function errorMessage(error) {
    const m = error instanceof Error ? error.message : String(error);
    return m.split('\n')[0].slice(0, 300);
}
function readTodayUsed(provider) {
    const data = readJsonSafe(path.join(resolveConfigDir(), 'credits-daily.json'));
    if (!data || typeof data !== 'object')
        return undefined;
    const prefix = `${provider}|`;
    const todayKey = localDateKey();
    const keys = Object.keys(data).filter((k) => k.startsWith(prefix));
    if (keys.length === 0)
        return undefined;
    const ordered = keys.slice().sort((a, b) => (/total\s*credits/i.test(a) ? 0 : 1) - (/total\s*credits/i.test(b) ? 0 : 1));
    for (const key of ordered) {
        const entry = data[key];
        if (!entry || typeof entry !== 'object')
            continue;
        const last = entry.last && typeof entry.last === 'object' ? entry.last : undefined;
        const days = entry.days && typeof entry.days === 'object' ? entry.days : undefined;
        let used = last?.used;
        if (days && typeof days[todayKey] === 'number')
            used = days[todayKey];
        if (typeof used !== 'number' && !last)
            continue;
        return { used, total: last?.total, at: last?.at, since: entry.since, day: todayKey, key };
    }
    return undefined;
}
function readHistory(provider, limit) {
    const data = readJsonSafe(path.join(resolveConfigDir(), 'quota-history.json'));
    if (!data || typeof data !== 'object')
        return [];
    const prefix = `${provider}|`;
    for (const key of Object.keys(data)) {
        if (!key.startsWith(prefix))
            continue;
        const windows = data[key];
        if (!windows || typeof windows !== 'object')
            continue;
        const series = windows['Total credits'] || windows.Credits || windows.credits;
        if (!Array.isArray(series))
            continue;
        return series
            .filter((p) => p && typeof p.left === 'number')
            .slice(-limit)
            .map((p) => ({ at: p.at, left: p.left }));
    }
    return [];
}
function readHourlyUsage(provider, hours) {
    let raw;
    try {
        raw = fs.readFileSync(path.join(resolveConfigDir(), 'usage.jsonl'), 'utf8');
    }
    catch {
        return { hours: [], peak: null };
    }
    const now = new Date();
    const startHour = new Date(now.getTime());
    startHour.setMinutes(0, 0, 0);
    const buckets = new Map();
    const list = [];
    for (let i = hours - 1; i >= 0; i--) {
        const d = new Date(startHour.getTime() - i * 3600 * 1000);
        const key = `${localDateKey(d)}T${String(d.getHours()).padStart(2, '0')}`;
        const b = { key, label: `${String(d.getHours()).padStart(2, '0')}:00`, date: localDateKey(d), hour: d.getHours(), used: 0, calls: 0 };
        buckets.set(key, b);
        list.push(b);
    }
    for (const line of raw.split('\n')) {
        if (!line)
            continue;
        let e;
        try {
            e = JSON.parse(line);
        }
        catch {
            continue;
        }
        if (!e || e.provider !== provider)
            continue;
        const dt = new Date(typeof e.t === 'string' ? e.t : '');
        if (Number.isNaN(dt.getTime()))
            continue;
        const b = buckets.get(`${localDateKey(dt)}T${String(dt.getHours()).padStart(2, '0')}`);
        if (!b)
            continue;
        b.used += typeof e.credits === 'number' && Number.isFinite(e.credits) ? e.credits : 0;
        b.calls += 1;
    }
    let peak = null;
    for (const b of list)
        if (!peak || b.used > peak.used)
            peak = b;
    const round2 = (n) => Math.round(n * 100) / 100;
    return {
        hours: list.map((b) => ({ label: b.label, date: b.date, hour: b.hour, used: round2(b.used), calls: b.calls })),
        peak: peak ? { label: peak.label, date: peak.date, used: round2(peak.used) } : null,
    };
}
function isTokenWindow(w) {
    const unit = String(w?.unit || '').toLowerCase();
    const name = String(w?.name || '');
    if (unit === 'token' || unit === 'tokens')
        return true;
    return /tokens?/i.test(name);
}
function normalizeWindow(w) {
    const limit = typeof w.limit === 'number' ? w.limit : undefined;
    let amount = typeof w.amount === 'number' ? w.amount : undefined;
    if (amount === undefined && typeof w.used === 'number' && typeof limit === 'number') {
        amount = (w.used / 100) * limit;
    }
    const remaining = typeof amount === 'number' && typeof limit === 'number' ? Math.max(0, limit - amount) : undefined;
    const usedPercent = typeof w.used === 'number'
        ? w.used
        : (typeof amount === 'number' && typeof limit === 'number' && limit > 0 ? (amount / limit) * 100 : undefined);
    const remainingPercent = typeof w.remaining === 'number'
        ? w.remaining
        : (typeof remaining === 'number' && typeof limit === 'number' && limit > 0 ? (remaining / limit) * 100 : undefined);
    return {
        name: w.name || 'Credits',
        amount,
        limit,
        remaining,
        unit: w.unit || (isTokenWindow(w) ? 'tokens' : 'credits'),
        usedPercent,
        remainingPercent,
        display: w.display,
        resetsAt: w.resetsAt,
        runsOutAt: w.runsOutAt,
        holds: w.holds,
    };
}
export async function snapshot(options = {}) {
    const provider = options.provider || 'workbuddy';
    const gateway = options.gateway || MAGPIE_BASE;
    const fetchedAt = new Date().toISOString();
    const viaMagpie = options.mode === 'magpie' || (options.mode !== 'direct' && readMode().viaMagpie);
    const cacheKey = options.realm || 'all';
    const cacheTtlMs = typeof options.cacheTtlMs === 'number' && options.cacheTtlMs >= 0
        ? options.cacheTtlMs
        : DEFAULT_SNAPSHOT_CACHE_TTL_MS;
    const staggerMs = typeof options.staggerMs === 'number' && options.staggerMs >= 0
        ? options.staggerMs
        : DEFAULT_QUERY_STAGGER_MS;
    if (!viaMagpie && !options.force && cacheTtlMs > 0) {
        const cached = snapshotCache.get(cacheKey);
        if (cached && Date.now() - cached.at < cacheTtlMs) {
            return cached.data;
        }
    }
    if (!viaMagpie) {
        const allAccounts = await peekAccounts();
        const accounts = options.realm && !options.force
            ? allAccounts.filter((a) => resolveRealm(a.realm, a.domain) === options.realm)
            : allAccounts;
        if (accounts.length > 0) {
            const results = [];
            let queriedUpstream = 0;
            for (const acc of accounts) {
                if (!options.force && getAccountHealth(acc.id)?.authExpired === true) {
                    results.push({
                        acc,
                        ok: false,
                        error: '登录已失效，请在「设置 → WorkBuddy 用量」重新登录',
                        authExpired: true,
                    });
                    continue;
                }
                if (queriedUpstream > 0 && staggerMs > 0) {
                    await sleep(staggerMs);
                }
                queriedUpstream++;
                try {
                    const c = await fetchCredits(acc);
                    recordAccountHealth(acc.id, { remainingCredits: c.credits.remaining, authExpired: false });
                    results.push({ acc, ok: true, data: c });
                }
                catch (error) {
                    const msg = errorMessage(error);
                    const authExpired = Boolean(error?.authExpired)
                        || /HTTP 401|revoked|invalid_grant|12153|登录已失效/i.test(msg);
                    if (authExpired)
                        recordAccountHealth(acc.id, { authExpired: true });
                    results.push({ acc, ok: false, error: msg, authExpired });
                }
            }
            const accountSnapshots = results.map((r) => r.ok
                ? {
                    id: r.acc.id,
                    name: r.acc.name,
                    uid: r.acc.uid,
                    realm: resolveRealm(r.acc.realm, r.acc.domain),
                    ok: true,
                    plan: r.data.plan,
                    isPaid: r.data.isPaid,
                    credits: r.data.credits,
                }
                : {
                    id: r.acc.id,
                    name: r.acc.name,
                    uid: r.acc.uid,
                    realm: resolveRealm(r.acc.realm, r.acc.domain),
                    ok: false,
                    error: r.error,
                    ...(r.authExpired ? { authExpired: true } : {}),
                });
            const okResults = results.filter((r) => r.ok);
            const scopedOk = options.realm
                ? okResults.filter((r) => resolveRealm(r.acc.realm, r.acc.domain) === options.realm)
                : okResults;
            // Never fall back to another realm's accounts: the provider/label and
            // totalCredits below are tagged with the requested realm, so mixing CN
            // results into a global request would mislabel another realm's credits
            // and break the "strictly no cross-realm mixing" guarantee.
            const activeOk = scopedOk;
            const primary = activeOk[0];
            if (primary) {
                const round2 = (n) => Math.round(n * 100) / 100;
                let totalAmount = 0;
                let totalLimit = 0;
                let totalRemain = 0;
                for (const r of activeOk) {
                    totalAmount += Number(r.data.credits.amount) || 0;
                    totalLimit += Number(r.data.credits.limit) || 0;
                    totalRemain += Number(r.data.credits.remaining) || 0;
                }
                const totalCredits = activeOk.length > 0
                    ? {
                        name: 'Total credits pool',
                        amount: round2(totalAmount),
                        limit: totalLimit || undefined,
                        remaining: round2(totalRemain),
                        unit: 'credits',
                        remainingPercent: totalLimit > 0 ? round2((totalRemain / totalLimit) * 100) : undefined,
                        usedPercent: totalLimit > 0 ? round2((totalAmount / totalLimit) * 100) : undefined,
                        display: totalLimit > 0 ? `${round2(totalAmount)} / ${totalLimit}` : `${round2(totalRemain)}`,
                    }
                    : null;
                const tw = computeTokenWindow();
                const ledger = recordDirectUsage(okResults.map((r) => ({ id: r.acc.id, used: Number(r.data.credits.amount) || 0 })));
                const snap = {
                    ok: true,
                    available: true,
                    provider: options.realm === 'global' ? 'workbuddy-ai' : 'workbuddy',
                    matchedProvider: options.realm === 'global' ? 'workbuddy-ai' : 'workbuddy',
                    label: options.realm === 'global' ? 'WorkBuddy AI' : 'WorkBuddy',
                    displayName: options.realm === 'global' ? 'WorkBuddy AI' : 'WorkBuddy',
                    plan: primary.data.plan || '',
                    isPaid: primary.data.isPaid === true,
                    capApplies: primary.data.isPaid !== true,
                    user: primary.acc.uid || '',
                    readAt: new Date().toISOString(),
                    fetchedAt,
                    gateway: 'direct',
                    mode: 'direct',
                    todayUsed: ledger.todayUsed,
                    history: [],
                    hourlyUsage: ledger.hourlyUsage,
                    credits: primary.data.credits,
                    totalCredits,
                    healthyAccounts: activeOk.length,
                    totalAccounts: options.realm
                        ? results.filter((r) => resolveRealm(r.acc.realm, r.acc.domain) === options.realm).length
                        : results.length,
                    creditWindows: primary.data.creditWindows,
                    token: tw,
                    window: primary.data.credits,
                    accounts: accountSnapshots,
                };
                snapshotCache.set(cacheKey, { at: Date.now(), data: snap });
                return snap;
            }
            if (options.fallbackMagpie === false) {
                const firstErr = options.realm
                    ? results.find((r) => !r.ok && resolveRealm(r.acc.realm, r.acc.domain) === options.realm)
                    : results.find((r) => !r.ok);
                return {
                    ok: false,
                    provider: options.realm === 'global' ? 'workbuddy-ai' : 'workbuddy',
                    label: options.realm === 'global' ? 'WorkBuddy AI' : 'WorkBuddy',
                    gateway: 'direct',
                    mode: 'direct',
                    accounts: accountSnapshots,
                    error: { message: firstErr && !firstErr.ok ? firstErr.error : '读取积分失败' },
                    fetchedAt,
                };
            }
        }
        else if (options.fallbackMagpie === false) {
            return {
                ok: true,
                available: false,
                reason: 'not-signed-in',
                provider: options.realm === 'global' ? 'workbuddy-ai' : 'workbuddy',
                label: options.realm === 'global' ? 'WorkBuddy AI' : 'WorkBuddy',
                gateway: 'direct',
                mode: 'direct',
                todayUsed: undefined,
                history: [],
                hourlyUsage: { hours: [], peak: null },
                credits: null,
                creditWindows: [],
                token: null,
                window: null,
                accounts: [],
                fetchedAt,
            };
        }
    }
    // —— Magpie 网关回退 / 显式模式 ——
    const url = `${gateway.replace(/\/+$/, '')}/v1/magpie/quotas`;
    const response = await fetch(url, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok)
        throw new Error(`Magpie 网关返回 HTTP ${response.status}`);
    const body = (await response.json());
    const rows = Array.isArray(body?.data) ? body.data : [];
    const wb = rows.find((row) => row && row.provider === provider);
    const matched = wb ? wb.provider : provider;
    const todayUsed = readTodayUsed(matched);
    const history = readHistory(matched, HISTORY_LIMIT);
    const hourlyUsage = readHourlyUsage(matched, HOURLY_HOURS);
    if (!wb) {
        return {
            ok: true,
            available: false,
            provider,
            label: 'WorkBuddy',
            gateway,
            mode: 'magpie',
            todayUsed,
            history,
            hourlyUsage,
            credits: null,
            creditWindows: [],
            token: null,
            fetchedAt,
        };
    }
    const windows = (Array.isArray(wb.windows) ? wb.windows : []).map(normalizeWindow);
    const tokenWindows = windows.filter((w) => w.unit === 'tokens' || isTokenWindow(w));
    const creditWindows = windows.filter((w) => !(w.unit === 'tokens' || isTokenWindow(w)));
    const primaryCredits = creditWindows.find((w) => /total\s*credits/i.test(w.name))
        || creditWindows.filter((w) => typeof w.limit === 'number' && w.limit > 0).sort((a, b) => (b.limit || 0) - (a.limit || 0))[0]
        || null;
    const credits = primaryCredits ? { ...primaryCredits, unit: 'credits' } : null;
    const primaryToken = tokenWindows.slice().sort((a, b) => (b.limit || 0) - (a.limit || 0))[0] || null;
    return {
        ok: true,
        available: true,
        provider: wb.provider,
        matchedProvider: matched,
        label: 'WorkBuddy',
        displayName: wb.name || 'WorkBuddy',
        plan: wb.plan || '',
        isPaid: !/free/i.test(wb.plan || ''),
        capApplies: /free/i.test(wb.plan || ''),
        user: wb.user || '',
        readAt: wb.readAt || fetchedAt,
        fetchedAt,
        gateway,
        mode: 'magpie',
        todayUsed,
        history,
        hourlyUsage,
        credits,
        creditWindows,
        token: primaryToken
            ? {
                name: primaryToken.name,
                amount: primaryToken.amount || 0,
                limit: primaryToken.limit || 0,
                remaining: primaryToken.remaining || 0,
                remainingPercent: primaryToken.remainingPercent || 0,
                usedPercent: primaryToken.usedPercent || 0,
                display: primaryToken.display || '',
                resetsAt: primaryToken.resetsAt || null,
                samples: 0,
            }
            : null,
        window: credits,
        windows,
    };
}
