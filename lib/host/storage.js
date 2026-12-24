/**
 * 持久化存储与旧目录平滑只读迁移。
 * 默认配置目录：~/.config/dsh-buddy-x/（可用 DSH_BUDDY_X_CONFIG_DIR 覆盖）。
 * 若目标目录尚无 accounts.json，自动从 ~/.config/dsh-workbuddy-credits/ 只读复制导入，不修改旧目录。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const MIGRATE_FILES = ['accounts.json', 'mode.json', 'checkin.json'];
export function resolveConfigDir() {
    const fromEnv = (process.env.DSH_BUDDY_X_CONFIG_DIR || '').trim();
    if (fromEnv)
        return fromEnv;
    const home = os.homedir() || process.env.HOME || '';
    return path.join(home, '.config', 'dsh-buddy-x');
}
export function resolveLegacyConfigDir() {
    const fromEnv = (process.env.WORKBUDDY_LEGACY_CONFIG_DIR || '').trim();
    if (fromEnv)
        return fromEnv;
    const home = os.homedir() || process.env.HOME || '';
    return path.join(home, '.config', 'dsh-workbuddy-credits');
}
export function configFile(filename) {
    ensureMigratedFromLegacy();
    return path.join(resolveConfigDir(), filename);
}
export function ensureMigratedFromLegacy() {
    const targetDir = resolveConfigDir();
    const legacyDir = resolveLegacyConfigDir();
    if (path.resolve(targetDir) === path.resolve(legacyDir))
        return false;
    const targetAccounts = path.join(targetDir, 'accounts.json');
    if (fs.existsSync(targetAccounts))
        return false;
    const legacyAccounts = path.join(legacyDir, 'accounts.json');
    if (!fs.existsSync(legacyAccounts))
        return false;
    let copiedAny = false;
    try {
        fs.mkdirSync(targetDir, { recursive: true, mode: 0o700 });
        for (const file of MIGRATE_FILES) {
            const src = path.join(legacyDir, file);
            const dst = path.join(targetDir, file);
            if (!fs.existsSync(src) || fs.existsSync(dst))
                continue;
            const content = fs.readFileSync(src);
            const tmp = `${dst}.migrate.tmp`;
            fs.writeFileSync(tmp, content, { mode: 0o600 });
            fs.renameSync(tmp, dst);
            try {
                fs.chmodSync(dst, 0o600);
            }
            catch { }
            copiedAny = true;
        }
    }
    catch {
        return false;
    }
    return copiedAny;
}
export function readJsonSafe(filePath) {
    try {
        return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
    catch {
        return null;
    }
}
export function writeJsonAtomic(filePath, value, mode = 0o600) {
    const dir = path.dirname(filePath);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const tmp = `${filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(value, null, 2), { encoding: 'utf8', mode });
    fs.renameSync(tmp, filePath);
    try {
        fs.chmodSync(filePath, mode);
    }
    catch { }
}
