import type { AccountRealm, AccountRecord } from '../shared/types.js';
export interface WireMessage {
    role: string;
    content: unknown;
    tool_calls?: unknown[];
    tool_call_id?: string;
}
export declare function headersOf(a: AccountRecord, stream: boolean, conversationSeed?: string): Record<string, string>;
/**
 * WorkBuddy 渠道校验（11128）：system 开场必须固定；
 * 将 harness 的开头 system/developer 合并进 `<instructions>` 用户消息。
 */
export declare function shapeMessages(messages: WireMessage[] | undefined): WireMessage[];
export declare function parseReset(text: string): number | null;
export declare function pinWindow(resetAt: number, text: string): void;
export declare function readSSE(stream: ReadableStream<Uint8Array>): AsyncGenerator<string>;
export interface StreamChatOptions {
    model: string;
    messages: WireMessage[];
    tools?: unknown[];
    temperature?: number;
    maxTokens?: number;
    reasoningEffort?: string;
    signal?: AbortSignal;
    auth?: AccountRecord;
    realm?: AccountRealm;
}
export declare function streamChatRaw(o: StreamChatOptions): AsyncGenerator<string>;
