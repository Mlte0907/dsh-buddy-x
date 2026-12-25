import type { AccountRealm, UsageSnapshot } from '../shared/types.js';
export declare function clearSnapshotCache(): void;
export interface SnapshotOptions {
    provider?: string;
    gateway?: string;
    mode?: 'direct' | 'magpie';
    fallbackMagpie?: boolean;
    realm?: AccountRealm;
    force?: boolean;
    cacheTtlMs?: number;
    staggerMs?: number;
}
export declare function snapshot(options?: SnapshotOptions): Promise<UsageSnapshot>;
