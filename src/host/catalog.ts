/**
 * WorkBuddy 双独立供应商模型目录：
 * - 国内版（provider: 'workbuddy'）：内置 21 个主力模型 + 本机 ~/.workbuddy/product-snapshots/ 自动同步。
 * - 国际版（provider: 'workbuddy-ai'）：内置 34 个线上实测主力模型 + 在线 /v3/config 动态热更新。
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { AccountRealm, AccountRecord, CatalogModelEntry, ReasoningEffortOption } from '../shared/types.js'
import { BASE_GLOBAL, chatUserAgentForRealm, CLI_VERSION, DEFAULT_DOMAIN_GLOBAL, ORIGIN_GLOBAL } from './auth.js'

export const REASONING_EFFORTS: ReasoningEffortOption[] = [
  { id: 'low', name: 'Low', description: '更快、更省，适合简单任务。' },
  { id: 'medium', name: 'Medium', description: '均衡的思考深度，默认值。' },
  { id: 'high', name: 'High', description: '更深入的推理，适合复杂任务。' },
  { id: 'max', name: 'Max', description: '最大推理深度，最慢也最贵。' },
]

export const DEFAULT_REASONING_EFFORT = 'medium'

const IMAGE_MODALITIES = ['text', 'image']
const ROUTER_IDS = new Set(['fast-model', 'balanced-model', 'deep-model', 'auto', 'max-model'])
const MEDIA_TAGS = new Set(['text-to-image', 'image-to-image', 'text-to-video', 'image-to-video'])
const EXCLUDED_CN_PATTERNS = [
  /(ctrl|exp\d*|dev\d*|-x)$/i,
  /^(quick-answer|completion-|codewise-|default-1\.|hunyuan-|wb-lite)/i,
  /^(deepseek-v3|deepseek-r1|deepseek-v4-flash|glm-4\.|glm-5\.0-turbo|kimi-k2\.5|kimi-k2-thinking|kimi-k2-instruct|minimax-m2\.5)/i,
]
const EXCLUDED_GLOBAL_PATTERNS = [
  /(ctrl|exp\d*|dev\d*|-x)$/i,
  /^(quick-answer|completion-|codewise-|default-model|auto-chat|enhance-|nes-|o4-mini|hy3$|wb-lite|seedance-|kling-|hy-image|hunyuan-)/i,
]

const GLOBAL_MODELS_TTL_MS = 60 * 60 * 1000
const GLOBAL_MODELS_FAIL_COOLDOWN_MS = 5 * 60 * 1000
const CLI_UA_GLOBAL = `CLI/${CLI_VERSION} CodeBuddy/${CLI_VERSION}`

/** 国内版内置主力模型目录（provider: 'workbuddy'）。 */
export const MODELS: CatalogModelEntry[] = [
  { id: 'hy4flash-free', name: 'Hy4 flash', credits: 'x0.00', contextWindow: 960000, maxTokens: 64000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['cn'] },
  { id: 'hy4flash', name: 'Hy4 flash', credits: 'x0.03', contextWindow: 960000, maxTokens: 64000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['cn'] },
  { id: 'hy4std', name: 'Hy4', credits: 'x0.29', contextWindow: 960000, maxTokens: 64000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['cn'] },
  { id: 'deepseek-v4.1-flash', name: 'DeepSeek-V4.1-Flash', credits: 'x0.11', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['cn'] },
  { id: 'deepseek-v4-pro', name: 'DeepSeek-V4-Pro', credits: 'x0.51', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['cn'] },
  { id: 'minimax-m4', name: 'MiniMax-M4', credits: 'x0.35', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['cn'] },
  { id: 'minimax-m4-highspeed', name: 'MiniMax-M4-Highspeed', credits: 'x0.7', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['cn'] },
  { id: 'minimax-m3.1-flash', name: 'MiniMax-M3.1-Flash', credits: 'x0.08', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['cn'] },
  { id: 'glm-5.4', name: 'GLM-5.4', credits: 'x0.69', contextWindow: 1000000, maxTokens: 32768, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['cn'] },
  { id: 'glm-5.3', name: 'GLM-5.3', credits: 'x0.69', contextWindow: 1000000, maxTokens: 64000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['cn'] },
  { id: 'glm-5.3-flash', name: 'GLM-5.3-Flash', credits: 'x0.08', contextWindow: 1000000, maxTokens: 131072, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['cn'] },
  { id: 'glm-5.2', name: 'GLM-5.2', credits: 'x0.79', contextWindow: 1000000, maxTokens: 64000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['cn'] },
  { id: 'kimi-k3.1-pro', name: 'Kimi-K3.1-Pro', credits: 'x0.97', contextWindow: 1000000, maxTokens: 32000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['cn'] },
  { id: 'kimi-k3-1', name: 'Kimi-K3', credits: 'x1.62', contextWindow: 1000000, maxTokens: 32000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['cn'] },
  { id: 'kimi-k2.8-preview', name: 'Kimi-K2.8-Preview', credits: 'x0.77', contextWindow: 1000000, maxTokens: 64000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['cn'] },
  { id: 'space-bunny', name: 'Space-Bunny', credits: 'x0.08', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['cn'] },
  { id: 'step-5', name: 'Step-5', credits: 'x0.33', contextWindow: 1000000, maxTokens: 64000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['cn'] },
  { id: 'mimo-v2.6-pro', name: 'Xiaomi MiMo-V2.6-Pro', credits: 'x0.13', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['cn'] },
  { id: 'fast-model', name: '快速', credits: 'x0.15', contextWindow: 300000, maxTokens: 48000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['cn'] },
  { id: 'balanced-model', name: '均衡', credits: 'x0.50', contextWindow: 300000, maxTokens: 48000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['cn'] },
  { id: 'deep-model', name: '极致', credits: 'x1.00', contextWindow: 300000, maxTokens: 48000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['cn'] },
]

/** 国际版内置主力模型目录（基于线上 www.workbuddy.ai/v3/config 实测，provider: 'workbuddy-ai'）。 */
export const GLOBAL_MODELS: CatalogModelEntry[] = [
  { id: 'hy4flash-free', name: 'Hy4 flash', credits: 'x0.00', contextWindow: 960000, maxTokens: 64000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'hy4flash', name: 'Hy4 flash', credits: 'x0.03', contextWindow: 960000, maxTokens: 64000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'hy4std', name: 'Hy4', credits: 'x0.29', contextWindow: 960000, maxTokens: 64000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'deepseek-v4.1-flash', name: 'DeepSeek-V4.1-Flash', credits: 'x0.00', contextWindow: 1000000, maxTokens: 393216, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'deepseek-v4.1-flash-sg', name: 'DeepSeek-V4.1-Flash', credits: 'x0.11', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'kimi-k3.2-flash', name: 'Kimi-K3.2-Flash', credits: 'x0.00', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'kimi-k3.2-flash-paid', name: 'Kimi-K3.2-Flash', credits: 'x0.10', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'qwen4-max', name: 'Qwen4-Max', credits: 'x0.53', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'gpt-6.3-astra', name: 'GPT-6.3-Astra', credits: 'x4.34', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'gpt-6.2-astra', name: 'GPT-6.2-Astra', credits: 'x4.34', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'gpt-6-astra', name: 'GPT-6-Astra', credits: 'x6.67', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'gpt-6.2-sol', name: 'GPT-6.2-Sol', credits: 'x1.09', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'gpt-6.1-sol', name: 'GPT-6.1-Sol', credits: 'x1.33', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'gpt-6-sol', name: 'GPT-6-Sol', credits: 'x1.33', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'gpt-6.1-terra', name: 'GPT-6.1-Terra', credits: 'x0.54', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'gpt-6-luna', name: 'GPT-6-Luna', credits: 'x0.07', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'gpt-5.6-sol', name: 'GPT-5.6-Sol', credits: 'x3.47', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'gpt-5.6-terra', name: 'GPT-5.6-Terra', credits: 'x1.39', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'gpt-5.6-luna', name: 'GPT-5.6-Luna', credits: 'x0.14', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'grok-4.7', name: 'Grok-4.7', credits: 'x1.90', contextWindow: 500000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'gemini-3.8-flash', name: 'Gemini-3.8-Flash', credits: 'x0.95', contextWindow: 1000000, maxTokens: 65536, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'gemini-4-hydrogen', name: 'Gemini-4-Hydrogen', credits: 'x1.38', contextWindow: 1000000, maxTokens: 65536, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'gemini-4-argon', name: 'Gemini-4-Argon', credits: 'x2.04', contextWindow: 1000000, maxTokens: 65536, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'glm-5.4', name: 'GLM-5.4', credits: 'x0.69', contextWindow: 1000000, maxTokens: 32768, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'glm-5.3', name: 'GLM-5.3', credits: 'x0.69', contextWindow: 1000000, maxTokens: 64000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'glm-5.3-flash', name: 'GLM-5.3-Flash', credits: 'x0.08', contextWindow: 1000000, maxTokens: 131072, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'kimi-k3.1-pro', name: 'Kimi-K3.1-Pro', credits: 'x0.97', contextWindow: 1000000, maxTokens: 32000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'kimi-k3.1-pro-highspeed', name: 'Kimi-K3.1-Pro-Highspeed', credits: 'x1.56', contextWindow: 1000000, maxTokens: 32000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'kimi-k3', name: 'Kimi-K3', credits: 'x1.62', contextWindow: 1000000, maxTokens: 32000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'minimax-m4', name: 'MiniMax-M4', credits: 'x0.35', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'minimax-m3.1-flash', name: 'MiniMax-M3.1-Flash', credits: 'x0.08', contextWindow: 1000000, maxTokens: 128000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'step-5', name: 'Step-5', credits: 'x0.33', contextWindow: 1000000, maxTokens: 64000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'auto', name: 'Fast', credits: 'x0.15', contextWindow: 176000, maxTokens: 24000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
  { id: 'max-model', name: 'Max', credits: 'x1.33', contextWindow: 272000, maxTokens: 72000, reasoning: true, inputModalities: IMAGE_MODALITIES, realms: ['global'] },
]

const snapshotModelCache = new Map<string, CatalogModelEntry>()
const globalModelMap = new Map<string, CatalogModelEntry>()
const modelRealmsMap = new Map<string, Set<AccountRealm>>()
let globalCacheState: { items: CatalogModelEntry[]; fetchedAt: number; failedAt: number } = {
  items: [],
  fetchedAt: 0,
  failedAt: 0,
}

function seedModelRealms(id: string, realms: AccountRealm[]): void {
  let set = modelRealmsMap.get(id)
  if (!set) {
    set = new Set<AccountRealm>()
    modelRealmsMap.set(id, set)
  }
  for (const r of realms) set.add(r)
}

function reseedRealms(): void {
  modelRealmsMap.clear()
  for (const m of MODELS) seedModelRealms(m.id, ['cn'])
  for (const [id] of snapshotModelCache) seedModelRealms(id, ['cn'])
  for (const m of GLOBAL_MODELS) seedModelRealms(m.id, ['global'])
  for (const [id] of globalModelMap) seedModelRealms(id, ['global'])
}
reseedRealms()

export function clearGlobalModelsCache(): void {
  globalModelMap.clear()
  globalCacheState = { items: [], fetchedAt: 0, failedAt: 0 }
  reseedRealms()
}

export function getCachedGlobalModels(): CatalogModelEntry[] {
  return globalCacheState.items.slice()
}

export function normalizeCreditsLabel(credits?: string): string | undefined {
  if (typeof credits !== 'string') return undefined
  const cleaned = credits.trim().replace(/\s+credits?$/i, '').trim()
  return cleaned || undefined
}

export function stripProviderPrefix(id: string): string {
  return String(id || '').replace(/^workbuddy(?:-ai)?\//i, '').trim()
}

export function formatModelDisplayName(
  id: string,
  baseName: string,
  credits?: string,
  realm: AccountRealm = 'cn',
): string {
  const bare = stripProviderPrefix(id)
  let label = (baseName || bare).trim()
  const c = normalizeCreditsLabel(credits)

  if (bare === 'hy4flash-free' && !/免费|free/i.test(label)) {
    label = `${label} (免费)`
  } else if (bare === 'kimi-k3.2-flash' && !/免费|free/i.test(label)) {
    label = `${label} (免费)`
  } else if (bare === 'deepseek-v4.1-flash' && realm === 'global' && c === 'x0.00' && !/免费|free/i.test(label)) {
    label = `${label} (免费)`
  } else if (bare === 'deepseek-v4.1-flash-sg' && !/\(sg\)/i.test(label)) {
    label = `${label} (SG)`
  }

  if (c && !label.includes(c)) {
    return `${label} · ${c}`
  }
  return label
}

function defaultSnapshotDir(): string {
  const fromEnv = (process.env.WORKBUDDY_SNAPSHOT_DIR || '').trim()
  if (fromEnv) return fromEnv
  const home = os.homedir() || process.env.HOME || ''
  return path.join(home, '.workbuddy', 'product-snapshots')
}

function isIncludedModelEntry(m: any, realm: AccountRealm): boolean {
  if (!m || typeof m !== 'object' || typeof m.id !== 'string' || !m.id.trim()) return false
  const id = m.id.trim()
  if (m.disabled === true || m.supportsExtra === true) return false
  if (m.supportsToolCall !== true) return false
  if (Array.isArray(m.tags) && m.tags.some((t: unknown) => typeof t === 'string' && MEDIA_TAGS.has(t))) return false
  const patterns = realm === 'global' ? EXCLUDED_GLOBAL_PATTERNS : EXCLUDED_CN_PATTERNS
  if (patterns.some((re) => re.test(id))) return false
  if (ROUTER_IDS.has(id)) return true
  if (realm === 'global') {
    return Boolean(m.contextWindow) || Number(m.maxInputTokens) > 0 || Number(m.maxOutputTokens) > 0
  }
  return Boolean(m.contextWindow)
}

function normalizeModelEntry(m: any, realm: AccountRealm): CatalogModelEntry {
  const id = String(m.id).trim()
  const supported: number[] = Array.isArray(m.contextWindow?.supportedLengths)
    ? m.contextWindow.supportedLengths.filter((n: unknown): n is number => typeof n === 'number' && Number.isFinite(n))
    : []
  const contextWindow = supported.length > 0
    ? Math.max(...supported)
    : (typeof m.maxInputTokens === 'number' && m.maxInputTokens > 0 ? m.maxInputTokens : 300000)
  const maxTokens = typeof m.maxOutputTokens === 'number' && m.maxOutputTokens > 0 ? m.maxOutputTokens : 64000
  const credits = normalizeCreditsLabel(typeof m.credits === 'string' ? m.credits : undefined)
  return {
    id,
    name: typeof m.name === 'string' && m.name.trim() ? m.name.trim() : id,
    contextWindow,
    maxTokens,
    reasoning: m.supportsReasoning !== false,
    inputModalities: m.supportsImages === false ? ['text'] : IMAGE_MODALITIES,
    realms: [realm],
    ...(credits ? { credits } : {}),
  }
}

export function loadWorkBuddySnapshotModels(snapshotDir?: string): CatalogModelEntry[] {
  const dir = snapshotDir || defaultSnapshotDir()
  const files: Array<{ full: string; mtimeMs: number }> = []
  try {
    for (const name of fs.readdirSync(dir)) {
      if (!/^acc-product-config-v3-.*\.json$/.test(name)) continue
      const full = path.join(dir, name)
      try {
        const st = fs.statSync(full)
        if (st.isFile()) files.push({ full, mtimeMs: st.mtimeMs })
      } catch {}
    }
  } catch {
    return []
  }
  if (files.length === 0) return []
  files.sort((a, b) => b.mtimeMs - a.mtimeMs)

  let rawModels: any[] = []
  try {
    const parsed = JSON.parse(fs.readFileSync(files[0].full, 'utf8'))
    if (Array.isArray(parsed?.models)) rawModels = parsed.models
  } catch {
    return []
  }

  const out: CatalogModelEntry[] = []
  for (const m of rawModels) {
    if (!isIncludedModelEntry(m, 'cn')) continue
    const entry = normalizeModelEntry(m, 'cn')
    snapshotModelCache.set(entry.id, entry)
    seedModelRealms(entry.id, ['cn'])
    out.push(entry)
  }
  return out
}

async function fetchGlobalV3ByUA(account: AccountRecord, ua: string, timeoutMs = 10000): Promise<CatalogModelEntry[]> {
  const res = await fetch(`${BASE_GLOBAL}/v3/config`, {
    method: 'GET',
    headers: {
      accept: 'application/json, text/plain, */*',
      'x-requested-with': 'XMLHttpRequest',
      authorization: `Bearer ${account.access}`,
      'x-user-id': account.uid || '',
      'x-domain': account.domain || DEFAULT_DOMAIN_GLOBAL,
      origin: ORIGIN_GLOBAL,
      referer: `${ORIGIN_GLOBAL}/`,
      'user-agent': ua,
    },
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!res.ok) throw new Error(`global /v3/config HTTP ${res.status}`)
  const payload = (await res.json()) as any
  const rawModels: any[] = Array.isArray(payload?.data?.models)
    ? payload.data.models
    : (Array.isArray(payload?.models) ? payload.models : [])
  const out: CatalogModelEntry[] = []
  for (const m of rawModels) {
    if (!isIncludedModelEntry(m, 'global')) continue
    out.push(normalizeModelEntry(m, 'global'))
  }
  return out
}

/**
 * 在线拉取国际版 `/v3/config` 模型目录（桌面端 UA + CLI UA 并发并集，1h 成功缓存 + 5min 负缓存）。
 */
export async function fetchGlobalModels(account: AccountRecord, force = false): Promise<CatalogModelEntry[]> {
  const now = Date.now()
  if (!force) {
    if (globalCacheState.items.length > 0 && now - globalCacheState.fetchedAt < GLOBAL_MODELS_TTL_MS) {
      return globalCacheState.items.slice()
    }
    if (globalCacheState.failedAt > 0 && now - globalCacheState.failedAt < GLOBAL_MODELS_FAIL_COOLDOWN_MS) {
      return []
    }
  }

  const results = await Promise.allSettled([
    fetchGlobalV3ByUA(account, chatUserAgentForRealm('global')),
    fetchGlobalV3ByUA(account, CLI_UA_GLOBAL),
  ])

  const merged = new Map<string, CatalogModelEntry>()
  for (const r of results) {
    if (r.status !== 'fulfilled') continue
    for (const item of r.value) {
      if (!merged.has(item.id)) merged.set(item.id, item)
    }
  }

  if (merged.size === 0) {
    globalCacheState = { ...globalCacheState, failedAt: now }
    return []
  }

  const items = Array.from(merged.values())
  globalModelMap.clear()
  for (const item of items) {
    globalModelMap.set(item.id, item)
    seedModelRealms(item.id, ['global'])
  }
  globalCacheState = { items, fetchedAt: now, failedAt: 0 }
  return items.slice()
}

export function mergeCatalogWithGlobal(
  cnModels: CatalogModelEntry[],
  globalModels: CatalogModelEntry[],
): CatalogModelEntry[] {
  const out: CatalogModelEntry[] = []
  const byId = new Map<string, CatalogModelEntry>()
  for (const m of cnModels) {
    const bare = stripProviderPrefix(m.id)
    const entry: CatalogModelEntry = { ...m, id: bare, realms: ['cn'] }
    byId.set(bare, entry)
    out.push(entry)
    seedModelRealms(bare, ['cn'])
  }
  for (const gm of globalModels) {
    const bare = stripProviderPrefix(gm.id)
    seedModelRealms(bare, ['global'])
    const existing = byId.get(bare)
    if (existing) {
      if (!existing.realms?.includes('global')) existing.realms = [...(existing.realms || ['cn']), 'global']
      continue
    }
    const entry: CatalogModelEntry = {
      ...gm,
      id: bare,
      name: formatModelDisplayName(bare, gm.name || bare, gm.credits, 'global'),
      realms: ['global'],
    }
    byId.set(bare, entry)
    out.push(entry)
  }
  return out
}

export function resolveModelPreferredRealm(modelId: string): AccountRealm | undefined {
  const bare = stripProviderPrefix(modelId)
  const realms = modelRealmsMap.get(bare)
  if (!realms || realms.size === 0) return undefined
  if (realms.size === 1) {
    return realms.has('global') ? 'global' : 'cn'
  }
  return undefined
}

export function catalogEntry(id: string, realm: AccountRealm = 'cn'): CatalogModelEntry | undefined {
  const bare = stripProviderPrefix(id)
  if (realm === 'global') {
    const builtin = GLOBAL_MODELS.find((m) => m.id === bare)
    const live = globalModelMap.get(bare)
    if (!builtin) return live
    if (!live) return builtin
    return {
      ...builtin,
      ...live,
      realms: ['global'],
      credits: live.credits || builtin.credits,
    }
  }
  const builtin = MODELS.find((m) => m.id === bare)
  const snap = snapshotModelCache.get(bare)
  if (!builtin) return snap
  if (!snap) return builtin
  return {
    ...builtin,
    realms: ['cn'],
    ...(snap.credits ? { credits: snap.credits } : {}),
  }
}

export function reasoningEfforts(
  id: string,
  override?: Partial<CatalogModelEntry>,
  realm: AccountRealm = 'cn',
): ReasoningEffortOption[] {
  const entry = catalogEntry(id, realm)
  const reasoning = override?.reasoning ?? entry?.reasoning
  return reasoning ? REASONING_EFFORTS.map((e) => ({ ...e })) : []
}

export interface ModelListConfig {
  knownModels?: string[]
  extraModels?: string[]
  defaultContextWindow?: number
  maxTokens?: number
  syncLocalSnapshot?: boolean
  snapshotDir?: string
}

export function buildModelList(cfg: ModelListConfig = {}): CatalogModelEntry[] {
  const hasExplicitKnown = Array.isArray(cfg.knownModels) && cfg.knownModels.length > 0
  const syncSnapshot = cfg.syncLocalSnapshot !== false
  const snapshotModels = !hasExplicitKnown && syncSnapshot ? loadWorkBuddySnapshotModels(cfg.snapshotDir) : []
  const baseIds = hasExplicitKnown
    ? cfg.knownModels!
    : [...MODELS.map((m) => m.id), ...snapshotModels.map((m) => m.id)]
  const extras = Array.isArray(cfg.extraModels) ? cfg.extraModels : []
  const seen = new Set<string>()
  const out: CatalogModelEntry[] = []
  for (const raw of [...baseIds, ...extras]) {
    const bare = stripProviderPrefix(raw)
    if (!bare || seen.has(bare)) continue
    seen.add(bare)
    const meta = catalogEntry(bare, 'cn')
    out.push({
      id: bare,
      name: formatModelDisplayName(bare, meta?.name || bare, meta?.credits, 'cn'),
      contextWindow: meta?.contextWindow || cfg.defaultContextWindow || 1000000,
      maxTokens: meta?.maxTokens || cfg.maxTokens || 128000,
      inputModalities: (meta?.inputModalities || ['text']).slice(),
      reasoning: Boolean(meta?.reasoning),
      realms: ['cn'],
      ...(meta?.credits ? { credits: meta.credits } : {}),
    })
  }
  return out
}

export function buildGlobalModelList(cfg: ModelListConfig = {}): CatalogModelEntry[] {
  const liveItems = globalCacheState.items
  const baseIds = [...GLOBAL_MODELS.map((m) => m.id), ...liveItems.map((m) => m.id)]
  const seen = new Set<string>()
  const out: CatalogModelEntry[] = []
  for (const raw of baseIds) {
    const bare = stripProviderPrefix(raw)
    if (!bare || seen.has(bare)) continue
    seen.add(bare)
    const meta = catalogEntry(bare, 'global')
    out.push({
      id: bare,
      name: formatModelDisplayName(bare, meta?.name || bare, meta?.credits, 'global'),
      contextWindow: meta?.contextWindow || cfg.defaultContextWindow || 1000000,
      maxTokens: meta?.maxTokens || cfg.maxTokens || 128000,
      inputModalities: (meta?.inputModalities || ['text']).slice(),
      reasoning: Boolean(meta?.reasoning),
      realms: ['global'],
      ...(meta?.credits ? { credits: meta.credits } : {}),
    })
  }
  return out
}

export interface ResolvedModelMetadata {
  provider: string
  id: string
  name: string
  inputModalities: string[]
  context: { contextWindow: number }
  defaultMaxTokens: number
  reasoning?: {
    efforts: ReasoningEffortOption[]
    defaultEffort: string
  }
}

export function resolveModelMetadata(
  provider: string,
  model: string,
  override: Partial<CatalogModelEntry> | undefined,
  fallback: { contextWindow: number; maxTokens: number },
  realm?: AccountRealm,
): ResolvedModelMetadata {
  const targetRealm: AccountRealm = realm || (provider === 'workbuddy-ai' ? 'global' : 'cn')
  const entry = catalogEntry(model, targetRealm)
  const contextWindow = override?.contextWindow || entry?.contextWindow || fallback.contextWindow
  const modalities = (override?.inputModalities || entry?.inputModalities || ['text']).slice()
  const efforts = reasoningEfforts(model, override, targetRealm)
  const credits = override?.credits ?? entry?.credits
  return {
    provider,
    id: model,
    name: formatModelDisplayName(model, override?.name || entry?.name || model, credits, targetRealm),
    inputModalities: modalities,
    context: { contextWindow },
    defaultMaxTokens: override?.maxTokens || entry?.maxTokens || fallback.maxTokens,
    ...(efforts.length > 0 ? { reasoning: { efforts, defaultEffort: DEFAULT_REASONING_EFFORT } } : {}),
  }
}
