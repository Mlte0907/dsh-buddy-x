import type { AccountRealm, AccountRecord, CatalogModelEntry, ReasoningEffortOption } from '../shared/types.js';
export declare const REASONING_EFFORTS: ReasoningEffortOption[];
export declare const DEFAULT_REASONING_EFFORT = "medium";
/** 国内版内置主力模型目录（provider: 'workbuddy'）。 */
export declare const MODELS: CatalogModelEntry[];
/** 国际版内置主力模型目录（基于线上 www.workbuddy.ai/v3/config 实测，provider: 'workbuddy-ai'）。 */
export declare const GLOBAL_MODELS: CatalogModelEntry[];
export declare function clearGlobalModelsCache(): void;
export declare function getCachedGlobalModels(): CatalogModelEntry[];
export declare function normalizeCreditsLabel(credits?: string): string | undefined;
export declare function stripProviderPrefix(id: string): string;
export declare function formatModelDisplayName(id: string, baseName: string, credits?: string, realm?: AccountRealm): string;
export declare function loadWorkBuddySnapshotModels(snapshotDir?: string): CatalogModelEntry[];
/**
 * 在线拉取国际版 `/v3/config` 模型目录（桌面端 UA + CLI UA 并发并集，1h 成功缓存 + 5min 负缓存）。
 */
export declare function fetchGlobalModels(account: AccountRecord, force?: boolean): Promise<CatalogModelEntry[]>;
export declare function mergeCatalogWithGlobal(cnModels: CatalogModelEntry[], globalModels: CatalogModelEntry[]): CatalogModelEntry[];
export declare function resolveModelPreferredRealm(modelId: string): AccountRealm | undefined;
export declare function catalogEntry(id: string, realm?: AccountRealm): CatalogModelEntry | undefined;
export declare function reasoningEfforts(id: string, override?: Partial<CatalogModelEntry>, realm?: AccountRealm): ReasoningEffortOption[];
export interface ModelListConfig {
    knownModels?: string[];
    extraModels?: string[];
    defaultContextWindow?: number;
    maxTokens?: number;
    syncLocalSnapshot?: boolean;
    snapshotDir?: string;
}
export declare function buildModelList(cfg?: ModelListConfig): CatalogModelEntry[];
export declare function buildGlobalModelList(cfg?: ModelListConfig): CatalogModelEntry[];
export interface ResolvedModelMetadata {
    provider: string;
    id: string;
    name: string;
    inputModalities: string[];
    context: {
        contextWindow: number;
    };
    defaultMaxTokens: number;
    reasoning?: {
        efforts: ReasoningEffortOption[];
        defaultEffort: string;
    };
}
export declare function resolveModelMetadata(provider: string, model: string, override: Partial<CatalogModelEntry> | undefined, fallback: {
    contextWindow: number;
    maxTokens: number;
}, realm?: AccountRealm): ResolvedModelMetadata;
