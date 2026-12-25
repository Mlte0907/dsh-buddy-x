/**
 * 防同 IP / 同号高频 + 跨号自动轮换的并发与速率调度层。
 *
 * 设计目标：
 * - 单号绝不并发（默认 maxConcurrencyPerAccount = 1），避免同会话/同令牌被上游判定异常。
 * - 单号请求保持最小间隔（默认 4s）及 60s 滑动窗口上限（默认 8 次）。
 * - 同 IP / 同域保持全局并发上限（默认 2）、最小间隔（默认 1.2s + 0~300ms 抖动）及 60s RPM 上限（默认 20）。
 * - 多账号模式（roundrobin / most-credits）下优先选择空闲、已冷却且不同于上次使用的账号。
 * - 同一次聊天请求内的故障切号（failover）默认跳过同域间隔，避免切号卡顿。
 */
import type { AccountRealm } from '../shared/types.js';
export interface PacingConfig {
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
