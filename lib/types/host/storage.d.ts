export declare function resolveConfigDir(): string;
export declare function resolveLegacyConfigDir(): string;
export declare function configFile(filename: string): string;
export declare function ensureMigratedFromLegacy(): boolean;
export declare function readJsonSafe<T = unknown>(filePath: string): T | null;
export declare function writeJsonAtomic(filePath: string, value: unknown, mode?: number): void;
