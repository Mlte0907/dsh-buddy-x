/**
 * 直连模式本地积分消耗账本：
 * 每次快照按账号比较 `used`（CycleUsedCapacity）的增量，记录按天与按小时消耗趋势。
 * 首次记录仅建立基线；周期重置导致 used 回落时不计负值。
 */
import type { HourlyUsageSummary, TodayUsedSummary } from '../shared/types.js';
export declare function recordDirectUsage(samples: Array<{
    id: string;
    used: number;
}>, now?: Date): {
    todayUsed: TodayUsedSummary;
    hourlyUsage: HourlyUsageSummary;
};
