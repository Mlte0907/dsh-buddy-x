/**
 * 接入模式：direct（直连 copilot.tencent.com）或 viaMagpie（走本机 Magpie 网关）。
 */
import type { ModeConfig } from '../shared/types.js';
export declare const MAGPIE_BASE = "http://127.0.0.1:3425";
export declare const MAGPIE_INSTALL_URL = "https://github.com/yetone/magpie-releases";
export declare function readMode(): ModeConfig;
export declare function writeMode(patch: Partial<ModeConfig>): ModeConfig;
export declare function detectMagpie(timeoutMs?: number): Promise<boolean>;
