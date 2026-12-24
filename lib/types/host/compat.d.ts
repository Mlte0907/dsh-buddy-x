import type { CapabilityReport, EnvDiagnostics } from '../shared/types.js';
export declare function pluginInfo(): {
    name: string;
    version: string;
};
export declare function detectDshVersion(): string;
export declare function capabilityReport(ctx: any): CapabilityReport;
export declare function envDiagnostics(ctx: any): EnvDiagnostics;
export declare function installLiveSection(settings: any, owner: any, ns: string, schema: unknown, seed: unknown, hooks: Record<string, unknown>): unknown;
