import type { AccountRealm, UsageSnapshot } from '../shared/types.js';
export interface SnapshotOptions {
    provider?: string;
    gateway?: string;
    mode?: 'direct' | 'magpie';
    fallbackMagpie?: boolean;
    realm?: AccountRealm;
}
export declare function snapshot(options?: SnapshotOptions): Promise<UsageSnapshot>;
