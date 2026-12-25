/**
 * WorkBuddy DSH LlmAdapter：将 /v2 OpenAI SSE 流翻译为 DSH LlmAdapter 事件流。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolveModelMetadata } from './catalog.js';
import { streamChatRaw } from './engine.js';
const DEFAULT_MAX_IMAGE_BYTES = 5 * 1024 * 1024;
function readLocalAttachmentFallback(ref) {
    const id = typeof ref?.attachmentId === 'string' ? ref.attachmentId : '';
    const match = id.match(/^sha256:([0-9a-f]{64})$/i);
    if (!match)
        return undefined;
    const hash = match[1].toLowerCase();
    const home = process.env.DSH_HOME || path.join(os.homedir() || process.env.HOME || '', '.dsh');
    const filePath = path.join(home, 'attachments', 'v1', 'objects', hash.slice(0, 2), hash);
    try {
        if (!fs.existsSync(filePath))
            return undefined;
        return {
            data: fs.readFileSync(filePath),
            mediaType: typeof ref?.mediaType === 'string' && ref.mediaType ? ref.mediaType : 'image/jpeg',
        };
    }
    catch {
        return undefined;
    }
}
function imageDataUrl(version, ref) {
    const mediaType = version?.mediaType || ref?.mediaType || 'image/png';
    const data = version?.data;
    if (!data)
        return undefined;
    const base64 = Buffer.isBuffer(data) ? data.toString('base64') : Buffer.from(data).toString('base64');
    return `data:${mediaType};base64,${base64}`;
}
function flattenText(content) {
    if (typeof content === 'string')
        return content;
    if (Array.isArray(content)) {
        return content
            .filter((b) => b && b.type === 'text')
            .map((b) => b.text || '')
            .join('');
    }
    return '';
}
function serializeAssistant(msg) {
    const blocks = msg.content || [];
    const text = blocks.filter((b) => b.type === 'text').map((b) => b.text || '').join('');
    const calls = blocks
        .filter((b) => b.type === 'tool-call')
        .map((b) => ({
        id: b.id,
        type: 'function',
        function: {
            name: b.name,
            arguments: typeof b.arguments === 'string' ? b.arguments : JSON.stringify(b.arguments ?? {}),
        },
    }));
    const out = { role: 'assistant', content: text || null };
    if (calls.length > 0)
        out.tool_calls = calls;
    return out;
}
function extractImageParts(blocks, images) {
    if (!Array.isArray(blocks))
        return [];
    const parts = [];
    for (const b of blocks) {
        if (b?.type !== 'image')
            continue;
        if (b.offloaded === true) {
            parts.push({ type: 'text', text: '[image omitted to fit request limits]' });
            continue;
        }
        const ref = b.attachment || {};
        const version = ref.attachmentId ? images.get(ref.attachmentId) : undefined;
        const url = imageDataUrl(version, ref)
            || (typeof b.url === 'string' && b.url ? b.url : undefined)
            || (b.data ? imageDataUrl({ data: b.data, mediaType: b.mediaType || ref.mediaType }, ref) : undefined);
        if (url)
            parts.push({ type: 'image_url', image_url: { url } });
        else
            parts.push({ type: 'text', text: '[image could not be loaded]' });
    }
    return parts;
}
function userParts(blocks, images) {
    const parts = [];
    for (const b of blocks) {
        if (b?.type === 'text') {
            if (b.text)
                parts.push({ type: 'text', text: b.text });
        }
        else if (b?.type === 'image') {
            parts.push(...extractImageParts([b], images));
        }
    }
    if (parts.length === 0)
        return '';
    if (parts.length === 1 && parts[0].type === 'text')
        return parts[0].text;
    return parts;
}
function serializeMessages(options, images) {
    const wire = [];
    let pendingToolImages = [];
    const flushToolImages = () => {
        if (pendingToolImages.length === 0)
            return;
        wire.push({
            role: 'user',
            content: [{ type: 'text', text: '[Tool image output]' }, ...pendingToolImages],
        });
        pendingToolImages = [];
    };
    if (options.system !== undefined) {
        wire.push({ role: 'system', content: flattenText(options.system) });
    }
    for (const m of options.messages || []) {
        if (m.role === 'tool') {
            wire.push({ role: 'tool', tool_call_id: m.toolCallId, content: flattenText(m.content) || '(no output)' });
            pendingToolImages.push(...extractImageParts(m.content, images));
            continue;
        }
        flushToolImages();
        if (m.role === 'system' || m.role === 'developer') {
            wire.push({ role: 'system', content: flattenText(m.content) });
            continue;
        }
        if (m.role === 'assistant') {
            wire.push(serializeAssistant(m));
            continue;
        }
        const blocks = m.content || [];
        const content = userParts(blocks, images);
        const toolResults = blocks.filter((b) => b.type === 'tool-result');
        if (content !== '' || toolResults.length === 0)
            wire.push({ role: 'user', content });
        for (const r of toolResults) {
            wire.push({ role: 'tool', tool_call_id: r.toolCallId, content: flattenText(r.content) || '(no output)' });
            pendingToolImages.push(...extractImageParts(r.content, images));
        }
        if (toolResults.length > 0)
            flushToolImages();
    }
    flushToolImages();
    return wire;
}
function mapFinish(reason) {
    switch (reason) {
        case 'stop':
        case 'end_turn':
            return { kind: 'stop' };
        case 'tool_calls':
        case 'tool-calls':
            return { kind: 'tool-calls' };
        case 'length':
        case 'max_tokens':
            return { kind: 'max-tokens' };
        default:
            return { kind: 'error', failure: { message: `model stopped: ${reason}`, code: String(reason).toUpperCase() } };
    }
}
function mapUsage(u) {
    const cacheRead = u?.prompt_tokens_details?.cached_tokens ?? u?.prompt_cache_hit_tokens;
    const reasoning = u?.completion_tokens_details?.reasoning_tokens;
    const input = Number.isSafeInteger(u?.prompt_tokens) ? u.prompt_tokens : 0;
    const output = Number.isSafeInteger(u?.completion_tokens) ? u.completion_tokens : 0;
    return {
        inputTokens: Math.max(0, input - (cacheRead ?? 0)),
        outputTokens: output,
        ...(cacheRead === undefined ? {} : { cacheReadTokens: cacheRead }),
        ...(reasoning === undefined ? {} : { reasoningTokens: reasoning }),
    };
}
function reasoningOf(delta) {
    for (const field of ['reasoning', 'reasoning_content']) {
        const v = delta?.[field];
        if (typeof v === 'string' && v.length > 0)
            return v;
    }
    return undefined;
}
function closeBlock(b) {
    if (b.kind === 'text')
        return { type: 'text', text: b.text };
    if (b.kind === 'reasoning')
        return { type: 'reasoning', text: b.text };
    return { type: 'tool-call', id: b.callId ?? '', name: b.name ?? '', arguments: b.text };
}
export class WorkBuddyAdapter {
    config;
    deps;
    streamFn;
    realm;
    constructor(config) {
        this.config = config;
        this.deps = config?.dependencies || {};
        this.streamFn = config.streamFn || streamChatRaw;
        this.realm = config.realm || 'cn';
    }
    providerInfo(provider) {
        return { id: provider, name: this.config.connection().displayName };
    }
    async listModels(provider) {
        if (this.config.refreshModels) {
            try {
                await this.config.refreshModels();
            }
            catch { }
        }
        const c = this.config.connection();
        return c.models.map((m) => ({
            provider,
            id: m.id,
            name: m.name,
            inputModalities: (m.inputModalities || ['text']).slice(),
        }));
    }
    resolveModel(provider, model) {
        const c = this.config.connection();
        const m = c.models.find((x) => x.id === model);
        return Promise.resolve(resolveModelMetadata(provider, model, m, { contextWindow: c.defaultContextWindow, maxTokens: c.maxTokens }, this.realm));
    }
    providerRetryPolicy(_provider) {
        return undefined;
    }
    imageRequestPricing(_provider, _model) {
        return undefined;
    }
    /**
     * 0.4 契约：ImageRequestTarget = { width, height, maxImageBytes, imageTargetBytes }
     * （dsh-attachment/src/types.ts:142-151）。maxImageBytes 是硬上限，imageTargetBytes 是
     * 不大于硬上限的首选编码字节目标；返回 maxBytes 等旧字段会被宿主校验判为非法目标，
     * 本地附件请求会抛 INVALID_ATTACHMENT_REF 并静默走 fallback。
     */
    imageRequestTarget(_provider, _model, image) {
        const width = Number(image?.width) > 0 ? Math.round(Number(image.width)) : 2048;
        const height = Number(image?.height) > 0 ? Math.round(Number(image.height)) : 2048;
        const maxImageBytes = Math.max(Number(image?.bytes) || 0, DEFAULT_MAX_IMAGE_BYTES);
        return { width, height, maxImageBytes, imageTargetBytes: Math.min(DEFAULT_MAX_IMAGE_BYTES, maxImageBytes) };
    }
    async loadImages(model, messages, signal) {
        const out = new Map();
        const attachments = this.deps.resolveAttachments?.();
        const refs = new Map();
        const collect = (blocks) => {
            if (!Array.isArray(blocks))
                return;
            for (const b of blocks) {
                if (b?.type === 'image' && b.offloaded !== true && b.attachment?.attachmentId) {
                    refs.set(b.attachment.attachmentId, b.attachment);
                }
                else if (b?.type === 'tool-result') {
                    collect(b.content);
                }
            }
        };
        for (const m of messages || []) {
            collect(m?.content);
        }
        for (const [id, ref] of refs) {
            let loaded;
            if (attachments && typeof attachments.readImageRequest === 'function') {
                try {
                    const target = this.imageRequestTarget(this.realm === 'global' ? 'workbuddy-ai' : 'workbuddy', model, ref);
                    loaded = await attachments.readImageRequest(ref, target, signal);
                }
                catch (error) {
                    const fallback = readLocalAttachmentFallback(ref);
                    if (fallback) {
                        loaded = fallback;
                    }
                    else {
                        this.config.onImageError?.(error);
                    }
                }
            }
            else {
                loaded = readLocalAttachmentFallback(ref);
            }
            if (loaded)
                out.set(id, loaded);
        }
        return out;
    }
    async prepareCall(provider, model, _signal) {
        return {
            model: await this.resolveModel(provider, model),
            stream: (options) => this.stream(options),
        };
    }
    stream(options) {
        return this.run(options);
    }
    async *run(options) {
        const images = await this.loadImages(options.model, options.messages, options.signal);
        const messages = serializeMessages(options, images);
        const tools = (options.tools || []).map((t) => ({
            type: 'function',
            function: { name: t.name, description: t.description, parameters: t.parameters },
        }));
        let nextIndex = 0;
        let textBlock;
        let reasoningBlock;
        const toolBlocks = new Map();
        const order = [];
        let pendingFinish;
        let pendingUsage;
        let anyContent = false;
        const open = (kind) => {
            const b = { index: nextIndex++, kind, text: '' };
            order.push(b);
            return b;
        };
        for await (const payload of this.streamFn({
            model: options.model,
            messages,
            tools,
            temperature: options.temperature,
            maxTokens: options.maxTokens,
            reasoningEffort: options.reasoningEffort,
            signal: options.signal,
            realm: this.realm,
        })) {
            if (payload === '[DONE]')
                break;
            let chunk;
            try {
                chunk = JSON.parse(payload);
            }
            catch {
                continue;
            }
            if (chunk?.error && chunk.choices === undefined) {
                throw Object.assign(new Error(chunk.error.message || 'WorkBuddy upstream error'), { code: 'UPSTREAM' });
            }
            for (const choice of chunk?.choices || []) {
                const delta = choice?.delta || {};
                const rs = reasoningOf(delta);
                if (rs) {
                    if (!reasoningBlock) {
                        reasoningBlock = open('reasoning');
                        yield { type: 'block-start', index: reasoningBlock.index, blockType: 'reasoning' };
                    }
                    reasoningBlock.text += rs;
                    yield { type: 'reasoning-delta', index: reasoningBlock.index, text: rs };
                }
                if (typeof delta.content === 'string' && delta.content.length > 0) {
                    if (!textBlock) {
                        textBlock = open('text');
                        yield { type: 'block-start', index: textBlock.index, blockType: 'text' };
                    }
                    textBlock.text += delta.content;
                    yield { type: 'text-delta', index: textBlock.index, text: delta.content };
                    anyContent = true;
                }
                for (const call of delta.tool_calls || []) {
                    let block = toolBlocks.get(call.index);
                    if (!block) {
                        block = open('tool-call');
                        toolBlocks.set(call.index, block);
                        yield { type: 'block-start', index: block.index, blockType: 'tool-call' };
                        anyContent = true;
                    }
                    if (call.id)
                        block.callId = call.id;
                    if (call.function?.name)
                        block.name = call.function.name;
                    const frag = call.function?.arguments ?? '';
                    block.text += frag;
                    yield {
                        type: 'tool-call-delta',
                        index: block.index,
                        id: block.callId ?? '',
                        ...(block.name === undefined ? {} : { name: block.name }),
                        argumentsDelta: frag,
                    };
                }
                if (typeof choice?.finish_reason === 'string') {
                    pendingFinish = mapFinish(choice.finish_reason);
                }
            }
            if (chunk?.usage)
                pendingUsage = mapUsage(chunk.usage);
        }
        for (const b of order) {
            yield { type: 'block-end', index: b.index, block: closeBlock(b) };
        }
        if (pendingUsage !== undefined)
            yield { type: 'usage', usage: pendingUsage };
        const reason = pendingFinish ?? { kind: 'stop' };
        yield {
            type: 'finish',
            reason: !anyContent && order.length === 0
                ? { kind: 'error', failure: { message: 'model returned no content', code: 'EMPTY_RESPONSE' } }
                : reason,
        };
    }
}
