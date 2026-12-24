import type { AccountRealm, CatalogModelEntry } from '../shared/types.js';
import { streamChatRaw } from './engine.js';
export interface AdapterConnection {
    displayName: string;
    models: CatalogModelEntry[];
    defaultContextWindow: number;
    maxTokens: number;
}
export interface WorkBuddyAdapterConfig {
    connection: () => AdapterConnection;
    realm?: AccountRealm;
    refreshModels?: () => Promise<void>;
    dependencies?: {
        resolveAttachments?: () => any;
    };
    onImageError?: (error: unknown) => void;
    streamFn?: typeof streamChatRaw;
}
export declare class WorkBuddyAdapter {
    private readonly config;
    private readonly deps;
    private readonly streamFn;
    private readonly realm;
    constructor(config: WorkBuddyAdapterConfig);
    providerInfo(provider: string): {
        id: string;
        name: string;
    };
    listModels(provider: string): Promise<Array<{
        provider: string;
        id: string;
        name: string;
        inputModalities: string[];
    }>>;
    resolveModel(provider: string, model: string): Promise<any>;
    providerRetryPolicy(_provider: string): undefined;
    imageRequestPricing(_provider: string, _model: string): undefined;
    imageRequestTarget(_provider: string, _model: string, image: {
        width?: number;
        height?: number;
        bytes?: number;
    }): {
        width: number;
        height: number;
        maxImageBytes: number;
        maxBytes: number;
    };
    loadImages(messages: any[] | undefined, signal?: AbortSignal): Promise<Map<string, any>>;
    prepareCall(provider: string, model: string, _signal?: AbortSignal): Promise<any>;
    stream(options: any): AsyncGenerator<any>;
    run(options: any): AsyncGenerator<any>;
}
