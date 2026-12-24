/**
 * Capability-first 宿主兼容性探针：
 * 不再使用硬编码 DSH 版本白名单报错，仅在真实依赖的宿主 API 缺失时告警。
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const APP_PATH = '/Applications/DeepSeek Harness.app';
const here = path.dirname(fileURLToPath(import.meta.url));
function findPackageJson() {
    const candidates = [
        path.join(here, '..', '..', 'package.json'),
        path.join(here, '..', 'package.json'),
    ];
    for (const p of candidates) {
        if (fs.existsSync(p))
            return p;
    }
    return candidates[0];
}
function readJson(p) {
    try {
        return JSON.parse(fs.readFileSync(p, 'utf8'));
    }
    catch {
        return null;
    }
}
export function pluginInfo() {
    const pkg = readJson(findPackageJson()) || {};
    return {
        name: typeof pkg.name === 'string' ? pkg.name : 'dsh-buddy-x',
        version: typeof pkg.version === 'string' ? pkg.version : '0.0.0',
    };
}
function fromInfoPlist() {
    const p = path.join(APP_PATH, 'Contents', 'Info.plist');
    try {
        const raw = fs.readFileSync(p, 'utf8');
        const m = raw.match(/<key>CFBundleShortVersionString<\/key>\s*<string>([^<]+)<\/string>/);
        if (m)
            return m[1];
    }
    catch { }
    try {
        const out = execFileSync('/usr/bin/plutil', ['-extract', 'CFBundleShortVersionString', 'raw', '-o', '-', p], {
            encoding: 'utf8',
            timeout: 2000,
        });
        return String(out).trim();
    }
    catch { }
    return '';
}
function fromAsar() {
    const j = readJson(path.join(APP_PATH, 'Contents', 'Resources', 'app.asar', 'package.json'));
    return j?.version || '';
}
function fromCrashLog() {
    try {
        const dir = path.join(os.homedir() || '', 'Library', 'Logs', 'DeepSeek Harness');
        const files = fs.readdirSync(dir).filter((f) => f.endsWith('.log')).sort().reverse();
        for (const f of files.slice(0, 3)) {
            const m = fs.readFileSync(path.join(dir, f), 'utf8').match(/^app:\s*\S+\s+(\S+)/m);
            if (m)
                return m[1];
        }
    }
    catch { }
    return '';
}
export function detectDshVersion() {
    const home = process.env.DSH_HOME || path.join(os.homedir() || process.env.HOME || '', '.dsh');
    const probes = [
        () => process.env.DSH_VERSION || '',
        () => {
            const dir = path.join(home, 'profiles');
            for (const name of fs.readdirSync(dir)) {
                const j = readJson(path.join(dir, name, 'node_modules', '@deepseek-ai', 'dsh-base', 'package.json'));
                if (j?.version)
                    return String(j.version);
            }
            return '';
        },
        fromAsar,
        fromInfoPlist,
        fromCrashLog,
    ];
    for (const probe of probes) {
        try {
            const v = probe();
            if (v)
                return v;
        }
        catch { }
    }
    return '';
}
export function capabilityReport(ctx) {
    const hasFn = (fn) => typeof fn === 'function';
    const items = [
        { name: 'llm.registerAdapter', required: true, ok: hasFn(ctx?.llm?.registerAdapter) },
        { name: 'llm.registerConfigurableProviders', required: true, ok: hasFn(ctx?.llm?.registerConfigurableProviders) },
        { name: 'llm.registerModelDiscovery', required: false, ok: hasFn(ctx?.llm?.registerModelDiscovery) },
        { name: 'webServer.register', required: true, ok: hasFn(ctx?.webServer?.register) },
        { name: 'attachments', required: false, ok: Boolean(ctx?.get?.('attachments')) },
    ];
    const missing = items.filter((it) => it.required && !it.ok).map((it) => it.name);
    return { ok: missing.length === 0, missing, items };
}
export function envDiagnostics(ctx) {
    const info = pluginInfo();
    const capabilities = capabilityReport(ctx);
    return {
        dsh: detectDshVersion(),
        plugin: info.version,
        pluginName: info.name,
        compatible: capabilities.ok,
        needsUpdate: !capabilities.ok,
        reason: capabilities.ok ? '' : 'missing-api',
        capabilities,
        checkedAt: Date.now(),
    };
}
export function installLiveSection(settings, owner, ns, schema, seed, hooks) {
    if (typeof settings?.installSection === 'function') {
        return settings.installSection(owner, ns, schema, seed, hooks);
    }
    if (typeof settings?.configure === 'function') {
        const dispose = settings.configure({ auto: true });
        if (typeof owner?.effect === 'function' && typeof dispose === 'function') {
            owner.effect(() => dispose);
        }
        return dispose;
    }
    return undefined;
}
