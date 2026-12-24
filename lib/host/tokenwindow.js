/**
 * 24h token 窗口：用 DSH 自己的会话日志本地估算（免费档 deepseek-v4.1-flash）。
 * 支持多帧 zstd 解码、mtimeMs 缓存与 429 reset 钉满优先。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { zstdDecompressSync } from 'node:zlib';
import { configFile, readJsonSafe } from './storage.js';
const ZSTD_MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd]);
const CAP = 2e8;
const SPAN = 24 * 3600 * 1000;
const WINDOW_NAME = 'deepseek-v4.1-flash tokens (est.)';
function defaultSessionsRoot() {
    const home = process.env.DSH_HOME || path.join(os.homedir() || process.env.HOME || '', '.dsh');
    return path.join(home, 'sessions');
}
function pinnedWindow(nowMs, pinPath) {
    const data = readJsonSafe(pinPath || configFile('window.json'));
    if (data && typeof data.resetAt === 'number' && data.resetAt > nowMs) {
        return { resetAt: data.resetAt };
    }
    return null;
}
function decodeZstd(bytes) {
    const ranges = [];
    let at = bytes.indexOf(ZSTD_MAGIC);
    while (at >= 0) {
        if (ranges.length > 0)
            ranges[ranges.length - 1].end = at;
        ranges.push({ start: at, end: bytes.length });
        at = bytes.indexOf(ZSTD_MAGIC, at + ZSTD_MAGIC.length);
    }
    let text = '';
    for (const r of ranges) {
        try {
            text += zstdDecompressSync(bytes.subarray(r.start, r.end)).toString('utf8');
        }
        catch { }
    }
    return text;
}
function recentLogFiles(root, sinceMs) {
    const out = [];
    const walk = (dir, depth) => {
        if (depth > 5)
            return;
        let ents;
        try {
            ents = fs.readdirSync(dir, { withFileTypes: true });
        }
        catch {
            return;
        }
        for (const e of ents) {
            const p = path.join(dir, e.name);
            if (e.isDirectory()) {
                walk(p, depth + 1);
                continue;
            }
            if (!/\.jsonl(\.zstd)?$/.test(e.name))
                continue;
            try {
                const st = fs.statSync(p);
                if (st.mtimeMs >= sinceMs)
                    out.push({ path: p, mtimeMs: st.mtimeMs });
            }
            catch { }
        }
    };
    walk(root, 0);
    return out;
}
const fileCache = new Map();
function samplesOfFile(entry) {
    const cached = fileCache.get(entry.path);
    if (cached && cached.mtimeMs === entry.mtimeMs)
        return cached.samples;
    const samples = [];
    try {
        const bytes = fs.readFileSync(entry.path);
        const text = /\.zstd$/.test(entry.path) ? decodeZstd(bytes) : bytes.toString('utf8');
        for (const line of text.split('\n')) {
            const s = line.trim();
            if (!s)
                continue;
            let e;
            try {
                e = JSON.parse(s);
            }
            catch {
                continue;
            }
            if (!e || e.type !== 'assistant/message')
                continue;
            const u = e.data?.usage;
            const model = e.data?.message?.source?.model ? String(e.data.message.source.model) : '';
            if (!u || !/deepseek-v4\.1-flash/.test(model))
                continue;
            const t = typeof e.time === 'number' ? e.time : (typeof e.createdAt === 'number' ? e.createdAt : null);
            if (!t)
                continue;
            const tokens = (Number(u.inputTokens) || 0) + (Number(u.cacheReadTokens) || 0) + (Number(u.outputTokens) || 0);
            if (tokens > 0)
                samples.push({ t, tokens });
        }
    }
    catch { }
    fileCache.set(entry.path, { mtimeMs: entry.mtimeMs, samples });
    return samples;
}
function fmtBig(v) {
    if (v >= 1e6)
        return `${(v / 1e6).toFixed(1).replace(/\.0$/, '')}M`;
    if (v >= 1e3)
        return `${(v / 1e3).toFixed(1)}K`;
    return String(Math.round(v));
}
const round1 = (n) => Math.round(n * 10) / 10;
export function computeTokenWindow(nowMs = Date.now(), options = {}) {
    const pin = pinnedWindow(nowMs, options.pinPath);
    if (pin) {
        return {
            name: WINDOW_NAME,
            amount: CAP,
            limit: CAP,
            remaining: 0,
            remainingPercent: 0,
            usedPercent: 100,
            display: '~200M / ~200M',
            resetsAt: new Date(pin.resetAt).toISOString(),
            samples: 0,
            pinned: true,
        };
    }
    const root = options.sessionsRoot || defaultSessionsRoot();
    const files = recentLogFiles(root, nowMs - (SPAN + 2 * 3600 * 1000));
    const all = [];
    for (const f of files) {
        for (const s of samplesOfFile(f))
            all.push(s);
    }
    if (all.length === 0) {
        return {
            name: WINDOW_NAME,
            amount: 0,
            limit: CAP,
            remaining: CAP,
            remainingPercent: 100,
            usedPercent: 0,
            display: '0 / ~200M',
            resetsAt: null,
            samples: 0,
        };
    }
    all.sort((a, b) => a.t - b.t);
    let winStart = all[0].t;
    let used = all[0].tokens;
    for (let i = 1; i < all.length; i++) {
        if (all[i].t >= winStart + SPAN) {
            winStart = all[i].t;
            used = all[i].tokens;
        }
        else {
            used += all[i].tokens;
        }
    }
    const remaining = Math.max(0, CAP - used);
    return {
        name: WINDOW_NAME,
        amount: Math.round(used),
        limit: CAP,
        remaining,
        remainingPercent: round1((remaining / CAP) * 100),
        usedPercent: round1((used / CAP) * 100),
        display: `${fmtBig(used)} / ~200M`,
        resetsAt: new Date(winStart + SPAN).toISOString(),
        samples: all.length,
    };
}
