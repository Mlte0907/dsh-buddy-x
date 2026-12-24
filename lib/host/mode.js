import { configFile, readJsonSafe, writeJsonAtomic } from './storage.js';
export const MAGPIE_BASE = 'http://127.0.0.1:3425';
export const MAGPIE_INSTALL_URL = 'https://github.com/yetone/magpie-releases';
function modeFile() {
    return configFile('mode.json');
}
export function readMode() {
    const data = readJsonSafe(modeFile());
    return {
        viaMagpie: Boolean(data?.viaMagpie),
        autoCheckin: data?.autoCheckin === true,
    };
}
export function writeMode(patch) {
    const cur = readMode();
    const next = {
        viaMagpie: patch.viaMagpie === undefined ? cur.viaMagpie : Boolean(patch.viaMagpie),
        autoCheckin: patch.autoCheckin === undefined ? cur.autoCheckin : Boolean(patch.autoCheckin),
    };
    writeJsonAtomic(modeFile(), next, 0o600);
    return next;
}
export async function detectMagpie(timeoutMs = 1500) {
    try {
        const res = await fetch(`${MAGPIE_BASE}/v1/models`, {
            signal: AbortSignal.timeout(timeoutMs),
        });
        return res.ok;
    }
    catch {
        return false;
    }
}
