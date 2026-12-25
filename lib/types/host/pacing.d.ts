/**
 * 防同 IP / 同号高频 + 同 IP 单号粘性保护的并发与速率调度层。
 *
 * 设计目标（治本消除多号轮询池指纹）：
 * - 默认 `strategy = 'sticky'`：同一出口 IP / 同域下始终优先复用同一个健康主力号，
 *   不再每步交替接力发送同一对话上下文；只有主力号触发 401/402/429/403(11140)
 *   进入不健康状态被移除出健康候选池时，才自动切换到下一个备用号，并持续粘在新号上。
 * - 可通过 `DSH_BUDDY_X_PACING_STRATEGY=spread` 显式切回跨号并发分摊策略。
 * - 单号绝不并发（默认 maxConcurrencyPerAccount = 1），单号请求保持最小间隔（默认 4s）
 *   及 60s 滑动窗口上限（默认 8 次）。
 * - 同 IP / 同域保持并发上限（默认 2）、最小间隔（默认 1.5s + 0~500ms 抖动）
 *   及 60s RPM 上限（默认 20）。
 * - 同一次聊天请求内的故障切号（failover）默认跳过同域间隔，避免切号卡顿。
 */
import type { AccountRealm } from '../shared/types.js';
export type PacingStrategy = 'sticky' | 'spread';
export interface PacingConfig {
    strategy: PacingStrategy;
    maxConcurrencyPerAccount: number;
    minAccountIntervalMs: number;
    maxAccountRpm: number;
    maxConcurrencyPerRealm: number;
    minRealmIntervalMs: number;
    realmJitterMs: number;
    maxRealmRpm: number;
    skipRealmSpacingOnFailover: boolean;
}
export declare function configurePacing(patch: Partial<PacingConfig>): PacingConfig;
export declare function resetPacingState(): void;
export declare function getStickyAccountId(realm: AccountRealm): string;
export declare function rankCandidatesForAntiBurst<T extends {
    id: string;
}>(candidates: T[], realm: AccountRealm, options?: {
    pinFirst?: boolean;
    now?: number;
}): T[];
export interface AcquireSlotOptions {
    signal?: AbortSignal;
    pinFirst?: boolean;
    isFailover?: boolean;
}
export interface AcquiredSlot<T> {
    account: T;
    release: () => void;
}
export declare function acquireCandidateSlot<T extends {
    id: string;
}>(candidates: T[], realm: AccountRealm, options?: AcquireSlotOptions): Promise<AcquiredSlot<T>>;
export interface PacingSnapshot {
    config: PacingConfig;
    realms: Record<string, {
        inFlight: number;
        recentCount: number;
        lastAccountId: string;
    }>;
    accounts: Record<string, {
        inFlight: number;
        recentCount: number;
        lastRequestAt: number;
    }>;
}
export declare function getPacingSnapshot(now?: number): PacingSnapshot;
