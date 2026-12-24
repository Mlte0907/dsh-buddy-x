export type AccountMode = 'roundrobin' | 'single' | 'most-credits';
export type AccountRealm = 'cn' | 'global';
export interface AccountRecord {
    id: string;
    name: string;
    access: string;
    refresh: string;
    expires: number;
    refreshExpiresAt: number;
    uid: string;
    domain: string;
    realm?: AccountRealm;
    tokenType: string;
}
export interface AccountHealthPublic {
    authExpired?: boolean;
    cooldownUntil?: number;
    remainingCredits?: number;
}
export interface AccountPublic {
    id: string;
    name: string;
    uid: string;
    domain: string;
    realm?: AccountRealm;
    expires: number;
    isExpired: boolean;
    health?: AccountHealthPublic;
}
export interface AccountPoolState {
    mode: AccountMode;
    active: string;
    accounts: AccountRecord[];
    rr: number;
}
export interface ModeConfig {
    viaMagpie: boolean;
    autoCheckin: boolean;
}
export interface CreditWindowItem {
    name: string;
    amount?: number;
    limit?: number;
    remaining?: number;
    unit?: string;
    usedPercent?: number;
    remainingPercent?: number;
    display?: string;
    resetsAt?: string;
    runsOutAt?: string;
    holds?: unknown;
}
export interface CreditSummary {
    name: string;
    amount?: number;
    limit?: number;
    remaining?: number;
    unit?: string;
    usedPercent?: number;
    remainingPercent?: number;
    display?: string;
    resetsAt?: string;
}
export interface TokenWindowSummary {
    name: string;
    amount: number;
    limit: number;
    remaining: number;
    remainingPercent: number;
    usedPercent: number;
    display: string;
    resetsAt: string | null;
    samples: number;
    pinned?: boolean;
}
export interface AccountQuotaSnapshot {
    id: string;
    name: string;
    uid: string;
    realm?: AccountRealm;
    ok: boolean;
    plan?: string;
    isPaid?: boolean;
    credits?: CreditSummary | null;
    error?: string;
    authExpired?: boolean;
}
export interface TodayUsedSummary {
    used?: number;
    total?: number;
    at?: string;
    since?: string;
    day: string;
    key: string;
}
export interface HourlyBucket {
    label: string;
    date: string;
    hour: number;
    used: number;
    calls: number;
}
export interface HourlyUsageSummary {
    hours: HourlyBucket[];
    peak: {
        label: string;
        date: string;
        used: number;
    } | null;
}
export interface UsageSnapshot {
    ok: boolean;
    available?: boolean;
    reason?: string;
    provider: string;
    matchedProvider?: string;
    label: string;
    displayName?: string;
    plan?: string;
    isPaid?: boolean;
    capApplies?: boolean;
    user?: string;
    readAt?: string;
    fetchedAt: string;
    gateway?: string;
    mode?: 'direct' | 'magpie';
    todayUsed?: TodayUsedSummary;
    history?: Array<{
        at: string;
        left: number;
    }>;
    hourlyUsage?: HourlyUsageSummary;
    credits?: CreditSummary | null;
    totalCredits?: CreditSummary | null;
    healthyAccounts?: number;
    totalAccounts?: number;
    creditWindows?: CreditWindowItem[];
    token?: TokenWindowSummary | null;
    window?: CreditSummary | null;
    windows?: CreditWindowItem[];
    accounts?: AccountQuotaSnapshot[];
    error?: {
        message: string;
    };
}
export interface CheckinStatus {
    active?: boolean;
    today_checked_in?: boolean;
    streak_days?: number;
    daily_credit?: number;
    today_credit?: number;
    [key: string]: unknown;
}
export interface CheckinResultItem {
    name: string;
    status: 'already' | 'claimed' | 'failed' | 'error';
    streak?: number;
    credit?: number;
    msg?: string;
}
export interface AccountCheckinItem {
    id: string;
    name: string;
    ok: boolean;
    checkedIn?: boolean;
    streakDays?: number;
    dailyCredit?: number;
    error?: string;
}
export interface CheckinRunLog {
    at: number;
    reason: string;
    results: CheckinResultItem[];
}
export interface CapabilityItem {
    name: string;
    required: boolean;
    ok: boolean;
}
export interface CapabilityReport {
    ok: boolean;
    missing: string[];
    items: CapabilityItem[];
}
export interface EnvDiagnostics {
    dsh: string;
    plugin: string;
    pluginName: string;
    compatible: boolean;
    needsUpdate: boolean;
    reason: '' | 'missing-api';
    capabilities: CapabilityReport;
    checkedAt: number;
}
export interface PanelResponse {
    ok: boolean;
    mode: AccountMode;
    active: string;
    accounts: AccountPublic[];
    viaMagpie: boolean;
    magpie: {
        detected: boolean;
        url: string;
    };
    checkin: {
        enabled: boolean;
        status: CheckinStatus | null;
        last: CheckinRunLog | null;
        summary?: {
            checkedIn: number;
            total: number;
        };
        accounts?: AccountCheckinItem[];
    };
    env: EnvDiagnostics;
    capabilities: {
        imageInput: boolean;
    };
    error?: string;
}
export interface ReasoningEffortOption {
    id: string;
    name: string;
    description: string;
}
export interface CatalogModelEntry {
    id: string;
    name: string;
    contextWindow: number;
    maxTokens: number;
    reasoning?: boolean;
    inputModalities: string[];
    credits?: string;
    realms?: AccountRealm[];
}
