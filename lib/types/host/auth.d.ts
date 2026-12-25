/**
 * WorkBuddy 官方协议层（国内 / 国际双域合池）+ 多账号令牌池 + Refresh 单飞锁。
 * - 拆分「读取配额（peekAccounts，不旋转 rr）」与「聊天请求选号（acquireAuthCandidates，轮询推进 rr）」。
 * - Refresh Singleflight：按账号分桶合并并发 refresh 请求，防止触发 12153 反重放吊销。
 */
import type { AccountMode, AccountPoolState, AccountPublic, AccountRealm, AccountRecord, CheckinStatus, CreditSummary, CreditWindowItem } from '../shared/types.js';
export declare const BASE_CN = "https://copilot.tencent.com";
export declare const BASE_GLOBAL = "https://www.workbuddy.ai";
export declare const BASE = "https://copilot.tencent.com";
export declare const APP_VERSION_CN = "5.13.1";
export declare const APP_VERSION_GLOBAL = "5.12.5";
export declare const APP_VERSION = "5.13.1";
export declare const CLI_VERSION_CN = "2.185.0";
export declare const CLI_VERSION_GLOBAL = "2.181.0";
export declare const CLI_VERSION = "2.185.0";
export declare const DEFAULT_DOMAIN_CN = "www.workbuddy.cn";
export declare const DEFAULT_DOMAIN_GLOBAL = "www.workbuddy.ai";
export declare const ORIGIN_CN = "https://www.codebuddy.cn";
export declare const ORIGIN_GLOBAL = "https://www.workbuddy.ai";
export declare function clientVersionForRealm(realm: AccountRealm): string;
export declare function clientProductForRealm(realm: AccountRealm): string;
export declare function clientPlatform(): string;
export declare function acceptLanguageForRealm(realm: AccountRealm): string;
export declare function isGlobalDomain(domain?: string): boolean;
export declare function resolveRealm(explicit?: string, domain?: string): AccountRealm;
export declare function baseUrlForRealm(realm: AccountRealm): string;
export declare function defaultDomainForRealm(realm: AccountRealm): string;
export declare function originForRealm(realm: AccountRealm): string;
/** 国际版 UA 第二段必须为 `WorkBuddy AI`，避免触发上游 403 code 11140 风控。 */
export declare function chatUserAgentForRealm(realm: AccountRealm): string;
export declare function billingUserAgentForRealm(realm: AccountRealm): string;
export interface AccountHealth {
    remainingCredits?: number;
    authExpired?: boolean;
    cooldownUntil?: number;
    updatedAt: number;
}
export declare function recordAccountHealth(id: string, update: {
    remainingCredits?: number;
    authExpired?: boolean;
    cooldownUntil?: number;
    ok?: boolean;
}): void;
export declare function getAccountHealth(id: string): AccountHealth | undefined;
export declare function clearAccountHealth(id?: string): void;
export declare function readState(): AccountPoolState;
export declare function writeState(state: AccountPoolState): void;
export declare function toPublicAccount(a: AccountRecord): AccountPublic;
export declare function listAccounts(): {
    mode: AccountMode;
    active: string;
    accounts: AccountPublic[];
};
export declare function addAccount(a: Partial<AccountRecord> & {
    accountName?: string;
}): AccountRecord;
export declare function removeAccount(id: string): {
    removed: boolean;
    mode: AccountMode;
    active: string;
    accounts: AccountPublic[];
};
export declare function renameAccount(id: string, name: string): {
    renamed: boolean;
    mode: AccountMode;
    active: string;
    accounts: AccountPublic[];
};
export declare function setMode(mode?: string, active?: string): {
    mode: AccountMode;
    active: string;
    accounts: AccountPublic[];
};
export declare function parseWwwAuthenticate(header?: string | null): string;
export declare function formatWorkBuddyHttpError(status: number, bodyText: string, wwwAuth?: string | null, extraReason?: string): string;
export declare function isFresh(a: AccountRecord | null | undefined, nowMs?: number): boolean;
/**
 * 刷新令牌（按账号单飞锁 Singleflight）：
 * 并发调用同一账号的 refreshAuth 会共享同一个在途 Promise，避免上游反重放触发 12153 整链吊销。
 */
export declare function refreshAuth(a: AccountRecord): Promise<AccountRecord>;
export declare function isAccountHealthy(a: AccountRecord, nowMs?: number): boolean;
/** 只读获取排序后的候选账号（刷新过期 token，但绝不推进 rr 轮询指针）。供监控快照、面板与签到使用。 */
export declare function peekAccounts(): Promise<AccountRecord[]>;
/**
 * 聊天请求专用：
 * - 若指定 preferredRealm，strictRealm=true 时严格只返回该区域账号（无则返回空数组，绝不串号）；
 *   strictRealm=false 时若池中存在该区域账号则优先隔离使用。
 * - 自动把失效/冷却账号排到队尾；轮询模式下推进 rr 指针并持久化。
 */
export declare function acquireAuthCandidates(nowMs?: number, preferredRealm?: AccountRealm, strictRealm?: boolean): Promise<AccountRecord[]>;
export declare function getAuth(): Promise<AccountRecord | null>;
export declare function fetchCredits(a0?: AccountRecord): Promise<{
    credits: CreditSummary;
    creditWindows: CreditWindowItem[];
    plan: string;
    isPaid: boolean;
}>;
export declare function startLogin(realm?: AccountRealm): Promise<{
    state: string;
    authUrl: string;
    realm: AccountRealm;
}>;
export declare function pollLoginToken(state: string, timeoutMs?: number, realm?: AccountRealm): Promise<any>;
export declare function fetchAccount(state: string, access: string, domain?: string, realm?: AccountRealm): Promise<any>;
export declare function loginPoll(state: string, realm?: AccountRealm): Promise<{
    status: 'pending';
} | {
    status: 'done';
    token: any;
} | {
    status: 'error';
    message: string;
}>;
export declare function fetchCheckinStatus(a0?: AccountRecord): Promise<CheckinStatus>;
export declare function claimDailyCheckin(a0?: AccountRecord): Promise<{
    ok: boolean;
    already: boolean;
    msg: string;
    data: any;
}>;
