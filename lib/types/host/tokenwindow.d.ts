import type { TokenWindowSummary } from '../shared/types.js';
export interface TokenWindowOptions {
    sessionsRoot?: string;
    pinPath?: string;
}
export declare function computeTokenWindow(nowMs?: number, options?: TokenWindowOptions): TokenWindowSummary;
