/**
 * WorkBuddy 官方协议层（国内 / 国际双域合池）+ 多账号令牌池 + Refresh 单飞锁。
 * - 拆分「读取配额（peekAccounts，不旋转 rr）」与「聊天请求选号（acquireAuthCandidates，轮询推进 rr）」。
 * - Refresh Singleflight：按账号分桶合并并发 refresh 请求，防止触发 12153 反重放吊销。
 */
import type {
  AccountMode,
  AccountPoolState,
  AccountPublic,
  AccountRealm,
  AccountRecord,
  CheckinStatus,
  CreditSummary,
  CreditWindowItem,
} from '../shared/types.js'
import { configFile, readJsonSafe, writeJsonAtomic } from './storage.js'

export const BASE_CN = 'https://copilot.tencent.com'
export const BASE_GLOBAL = 'https://www.workbuddy.ai'
export const BASE = BASE_CN

export const APP_VERSION_CN = '5.13.1'
export const APP_VERSION_GLOBAL = '5.12.5'
export const APP_VERSION = APP_VERSION_CN
export const CLI_VERSION_CN = '2.185.0'
export const CLI_VERSION_GLOBAL = '2.181.0'
export const CLI_VERSION = CLI_VERSION_CN

export const DEFAULT_DOMAIN_CN = 'www.workbuddy.cn'
export const DEFAULT_DOMAIN_GLOBAL = 'www.workbuddy.ai'
export const ORIGIN_CN = 'https://www.codebuddy.cn'
export const ORIGIN_GLOBAL = 'https://www.workbuddy.ai'

export function clientVersionForRealm(realm: AccountRealm): string {
  return realm === 'global' ? APP_VERSION_GLOBAL : APP_VERSION_CN
}

export function clientProductForRealm(realm: AccountRealm): string {
  return realm === 'global' ? 'workbuddy-ai' : 'WorkBuddy'
}

export function clientPlatform(): string {
  if (process.platform === 'darwin') return 'macos'
  if (process.platform === 'win32') return 'windows'
  return 'linux'
}

export function acceptLanguageForRealm(realm: AccountRealm): string {
  return realm === 'global' ? 'en-US' : 'zh-CN'
}

export function isGlobalDomain(domain?: string): boolean {
  const clean = String(domain || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
  return /(^|\.)workbuddy\.ai$/.test(clean) || /(^|\.)codebuddy\.ai$/.test(clean)
}

export function resolveRealm(explicit?: string, domain?: string): AccountRealm {
  const e = String(explicit || '').trim().toLowerCase()
  if (e === 'global') return 'global'
  if (e === 'cn') return 'cn'
  if (isGlobalDomain(domain)) return 'global'
  return 'cn'
}

export function baseUrlForRealm(realm: AccountRealm): string {
  return realm === 'global' ? BASE_GLOBAL : BASE_CN
}

export function defaultDomainForRealm(realm: AccountRealm): string {
  return realm === 'global' ? DEFAULT_DOMAIN_GLOBAL : DEFAULT_DOMAIN_CN
}

export function originForRealm(realm: AccountRealm): string {
  return realm === 'global' ? ORIGIN_GLOBAL : ORIGIN_CN
}

/** 国际版 UA 第二段必须为 `WorkBuddy AI`，避免触发上游 403 code 11140 风控。 */
export function chatUserAgentForRealm(realm: AccountRealm): string {
  if (realm === 'global') {
    return `WorkBuddy/${APP_VERSION_GLOBAL} WorkBuddy AI/${APP_VERSION_GLOBAL} CLI/${CLI_VERSION_GLOBAL}`
  }
  return `WorkBuddy/${APP_VERSION_CN} WorkBuddy/${APP_VERSION_CN} CLI/${CLI_VERSION_CN}`
}

export function billingUserAgentForRealm(realm: AccountRealm): string {
  return `WorkBuddy/${clientVersionForRealm(realm)}`
}

function accountsFile(): string {
  return configFile('accounts.json')
}

function legacyAuthFile(): string {
  return configFile('auth.json')
}

function normAccount(a: Partial<AccountRecord> & { accountName?: string }): AccountRecord {
  const realm = resolveRealm(a.realm, a.domain)
  const domain = a.domain && a.domain.trim() ? a.domain.trim() : defaultDomainForRealm(realm)
  return {
    id: a.id || a.uid || `acc-${Date.now()}`,
    name: a.name || a.accountName || 'WorkBuddy',
    access: a.access || '',
    refresh: a.refresh || '',
    expires: Number(a.expires) || 0,
    refreshExpiresAt: Number(a.refreshExpiresAt) || 0,
    uid: a.uid || '',
    domain,
    realm,
    tokenType: a.tokenType || '',
  }
}

function normalizeMode(mode: unknown): AccountMode {
  if (mode === 'single') return 'single'
  if (mode === 'most-credits') return 'most-credits'
  return 'roundrobin'
}

export interface AccountHealth {
  remainingCredits?: number
  authExpired?: boolean
  cooldownUntil?: number
  updatedAt: number
}

const accountHealthMap = new Map<string, AccountHealth>()
const refreshInFlight = new Map<string, Promise<AccountRecord>>()

export function recordAccountHealth(
  id: string,
  update: { remainingCredits?: number; authExpired?: boolean; cooldownUntil?: number; ok?: boolean },
): void {
  if (!id) return
  const prev = accountHealthMap.get(id) || { updatedAt: 0 }
  const next: AccountHealth = { ...prev, updatedAt: Date.now() }
  if (typeof update.remainingCredits === 'number' && Number.isFinite(update.remainingCredits)) {
    next.remainingCredits = update.remainingCredits
  }
  if (update.ok === true) {
    next.authExpired = false
    next.cooldownUntil = 0
  }
  if (typeof update.authExpired === 'boolean') next.authExpired = update.authExpired
  if (typeof update.cooldownUntil === 'number') next.cooldownUntil = update.cooldownUntil
  accountHealthMap.set(id, next)
}

export function getAccountHealth(id: string): AccountHealth | undefined {
  return accountHealthMap.get(id)
}

export function clearAccountHealth(id?: string): void {
  if (id) accountHealthMap.delete(id)
  else accountHealthMap.clear()
}

export function readState(): AccountPoolState {
  const s = readJsonSafe<AccountPoolState>(accountsFile())
  if (s && Array.isArray(s.accounts)) {
    return {
      mode: normalizeMode(s.mode),
      active: typeof s.active === 'string' ? s.active : '',
      accounts: s.accounts.map((a) => normAccount(a)),
      rr: Number.isInteger(s.rr) && s.rr >= 0 ? s.rr : 0,
    }
  }
  const legacy = readJsonSafe<Partial<AccountRecord> & { accountName?: string }>(legacyAuthFile())
  if (legacy && legacy.access) {
    const acc = normAccount({ ...legacy, id: legacy.uid || 'default', name: legacy.accountName || 'WorkBuddy' })
    const state: AccountPoolState = { mode: 'roundrobin', active: acc.id, accounts: [acc], rr: 0 }
    writeState(state)
    return state
  }
  return { mode: 'roundrobin', active: '', accounts: [], rr: 0 }
}

export function writeState(state: AccountPoolState): void {
  writeJsonAtomic(accountsFile(), state, 0o600)
}

export function toPublicAccount(a: AccountRecord): AccountPublic {
  const h = accountHealthMap.get(a.id)
  const realm = resolveRealm(a.realm, a.domain)
  return {
    id: a.id,
    name: a.name,
    uid: a.uid,
    domain: a.domain || defaultDomainForRealm(realm),
    realm,
    expires: a.expires,
    isExpired: !isFresh(a),
    ...(h
      ? {
          health: {
            ...(typeof h.authExpired === 'boolean' ? { authExpired: h.authExpired } : {}),
            ...(typeof h.cooldownUntil === 'number' ? { cooldownUntil: h.cooldownUntil } : {}),
            ...(typeof h.remainingCredits === 'number' ? { remainingCredits: h.remainingCredits } : {}),
          },
        }
      : {}),
  }
}

export function listAccounts(): { mode: AccountMode; active: string; accounts: AccountPublic[] } {
  const s = readState()
  return {
    mode: s.mode,
    active: s.active,
    accounts: s.accounts.map(toPublicAccount),
  }
}

export function addAccount(a: Partial<AccountRecord> & { accountName?: string }): AccountRecord {
  const s = readState()
  const acc = normAccount(a)
  const idx = s.accounts.findIndex((x) => x.id === acc.id || (acc.uid && x.uid === acc.uid))
  if (idx >= 0) s.accounts[idx] = { ...s.accounts[idx], ...acc }
  else s.accounts.push(acc)
  if (!s.active) s.active = acc.id
  writeState(s)
  clearAccountHealth(acc.id)
  return acc
}

export function removeAccount(id: string): {
  removed: boolean
  mode: AccountMode
  active: string
  accounts: AccountPublic[]
} {
  const s = readState()
  const targetId = String(id || '').trim()
  const before = s.accounts.length
  s.accounts = s.accounts.filter((a) => a.id !== targetId)
  const removed = s.accounts.length !== before
  if (removed) {
    if (s.active === targetId) {
      s.active = s.accounts[0]?.id || ''
    }
    if (s.accounts.length === 0) s.rr = 0
    else s.rr = s.rr % s.accounts.length
    writeState(s)
    clearAccountHealth(targetId)
  }
  return {
    removed,
    mode: s.mode,
    active: s.active,
    accounts: s.accounts.map(toPublicAccount),
  }
}

export function renameAccount(id: string, name: string): {
  renamed: boolean
  mode: AccountMode
  active: string
  accounts: AccountPublic[]
} {
  const s = readState()
  const targetId = String(id || '').trim()
  const nextName = String(name || '').trim()
  if (!targetId || !nextName) {
    return { renamed: false, ...listAccounts() }
  }
  const idx = s.accounts.findIndex((a) => a.id === targetId)
  if (idx < 0) {
    return { renamed: false, ...listAccounts() }
  }
  s.accounts[idx] = { ...s.accounts[idx], name: nextName }
  writeState(s)
  return { renamed: true, ...listAccounts() }
}

export function setMode(mode?: string, active?: string): { mode: AccountMode; active: string; accounts: AccountPublic[] } {
  const s = readState()
  if (mode === 'single' || mode === 'roundrobin' || mode === 'most-credits') s.mode = mode
  if (typeof active === 'string' && active) {
    if (s.accounts.some((a) => a.id === active)) s.active = active
  }
  writeState(s)
  return listAccounts()
}

function baseHeaders(realm: AccountRealm = 'cn'): Record<string, string> {
  const origin = originForRealm(realm)
  return {
    'content-type': 'application/json',
    accept: 'application/json',
    'accept-language': acceptLanguageForRealm(realm),
    'user-agent': billingUserAgentForRealm(realm),
    'x-codebuddy-request': '1',
    'x-client-version': clientVersionForRealm(realm),
    'x-client-platform': clientPlatform(),
    'x-client-product': clientProductForRealm(realm),
    origin,
    referer: `${origin}/`,
  }
}

function meterHeaders(a: AccountRecord): Record<string, string> {
  const realm = resolveRealm(a.realm, a.domain)
  return {
    ...baseHeaders(realm),
    authorization: `Bearer ${a.access}`,
    'x-user-id': a.uid || '',
    'x-domain': a.domain || defaultDomainForRealm(realm),
    'x-product': 'SaaS',
    'x-ide-type': 'WorkBuddy',
  }
}

interface WbResponse {
  status: number
  ok: boolean
  jsonOk: boolean
  wwwAuthenticate: string
  env: { code?: string | number; msg?: string; data?: any }
  text: string
}

export function parseWwwAuthenticate(header?: string | null): string {
  const raw = String(header || '').trim()
  if (!raw) return ''
  const desc = raw.match(/error_description="([^"]+)"/i)
  if (desc && desc[1]) return desc[1].trim()
  const err = raw.match(/error="([^"]+)"/i)
  if (err && err[1]) return err[1].trim()
  return ''
}

export function formatWorkBuddyHttpError(
  status: number,
  bodyText: string,
  wwwAuth?: string | null,
  extraReason?: string,
): string {
  const text = String(bodyText || '')
  const isHtml = /^\s*<!doctype|^\s*<html|<head>|<title>/i.test(text)
  let code: number | undefined
  let displayZh = ''
  let jsonMsg = ''
  if (text && !isHtml) {
    try {
      const parsed = JSON.parse(text) as {
        code?: string | number
        msg?: string
        displayMsg?: { zh?: string; en?: string }
      }
      if (parsed && typeof parsed === 'object') {
        if (parsed.code !== undefined) {
          const n = Number(parsed.code)
          if (Number.isFinite(n)) code = n
        }
        if (typeof parsed.displayMsg?.zh === 'string' && parsed.displayMsg.zh.trim()) {
          displayZh = parsed.displayMsg.zh.trim()
        }
        if (typeof parsed.msg === 'string' && parsed.msg.trim()) {
          jsonMsg = parsed.msg.trim()
        }
      }
    } catch {}
  }

  const wwwDesc = parseWwwAuthenticate(wwwAuth)
  if (status === 401) {
    const trimmedExtra = String(extraReason || '').trim()
    if (trimmedExtra.startsWith('WorkBuddy HTTP 401（登录已失效')) {
      return trimmedExtra
    }
    const detail = trimmedExtra || wwwDesc || jsonMsg || '会话已被吊销或过期'
    return `WorkBuddy HTTP 401（登录已失效，请在「设置 → WorkBuddy 用量」重新登录）: ${detail}`
  }
  if (status === 403 && code === 11140) {
    return `WorkBuddy HTTP 403 (code 11140): ${displayZh || jsonMsg || '账号存在异常行为，已被限制使用'}`
  }
  const detail = displayZh || jsonMsg || wwwDesc || (isHtml ? '' : text.trim().slice(0, 300))
  return `WorkBuddy HTTP ${status}${detail ? `: ${detail}` : ''}`
}

async function wbFetch(
  pathname: string,
  opts: {
    baseUrl?: string
    realm?: AccountRealm
    method?: string
    headers?: Record<string, string>
    body?: unknown
    timeout?: number
  } = {},
): Promise<WbResponse> {
  const realm = opts.realm || 'cn'
  const base = opts.baseUrl || baseUrlForRealm(realm)
  const res = await fetch(`${base}${pathname}`, {
    method: opts.method || 'GET',
    headers: opts.headers || baseHeaders(realm),
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    signal: AbortSignal.timeout(opts.timeout || 20000),
  })
  const text = await res.text()
  const wwwAuthenticate = res.headers.get('www-authenticate') || ''
  let env: WbResponse['env'] = {}
  let jsonOk = false
  if (text) {
    try {
      const parsed = JSON.parse(text)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        env = parsed as WbResponse['env']
        jsonOk = true
      }
    } catch {}
  }
  return { status: res.status, ok: res.ok, jsonOk, wwwAuthenticate, env, text }
}

function dataOf(r: WbResponse): any {
  if (!r.ok) {
    throw new Error(formatWorkBuddyHttpError(r.status, r.text, r.wwwAuthenticate))
  }
  if (!r.jsonOk) {
    throw new Error(`WorkBuddy 响应非 JSON (HTTP ${r.status})`)
  }
  const code = Number.parseInt(String(r.env?.code ?? 0), 10) || 0
  if (code) {
    throw new Error(`WorkBuddy 错误 ${code}: ${r.env?.msg || ''}`)
  }
  return r.env?.data
}

export function isFresh(a: AccountRecord | null | undefined, nowMs = Date.now()): boolean {
  return Boolean(a && typeof a.access === 'string' && a.access !== '' && (!a.expires || a.expires - nowMs > 60000))
}

function persistUpdatedAccount(updated: AccountRecord): void {
  try {
    const s = readState()
    const idx = s.accounts.findIndex((x) => x.id === updated.id || (updated.uid && x.uid === updated.uid))
    if (idx >= 0) {
      s.accounts[idx] = { ...s.accounts[idx], ...updated }
      writeState(s)
    }
  } catch {}
}

/**
 * 刷新令牌（按账号单飞锁 Singleflight）：
 * 并发调用同一账号的 refreshAuth 会共享同一个在途 Promise，避免上游反重放触发 12153 整链吊销。
 */
export async function refreshAuth(a: AccountRecord): Promise<AccountRecord> {
  if (!a || !a.refresh) throw new Error('没有 refresh 令牌')
  const key = a.id || a.uid || a.refresh
  const inflight = refreshInFlight.get(key)
  if (inflight) return inflight

  const realm = resolveRealm(a.realm, a.domain)
  const task = (async (): Promise<AccountRecord> => {
    const r = await wbFetch('/v2/plugin/auth/token/refresh', {
      realm,
      method: 'POST',
      headers: {
        ...baseHeaders(realm),
        'x-refresh-token': a.refresh,
        'x-auth-refresh-source': 'plugin',
        'x-domain': a.domain || defaultDomainForRealm(realm),
      },
      body: {},
    })
    const d = dataOf(r) || {}
    if (!d.accessToken) throw new Error('刷新未返回 accessToken')
    const now = Date.now()
    const nextDomain = d.domain || a.domain || defaultDomainForRealm(realm)
    const updated: AccountRecord = {
      ...a,
      access: d.accessToken,
      refresh: d.refreshToken || a.refresh,
      expires: d.expiresIn > 0 ? now + d.expiresIn * 1000 : (d.expiresAt || a.expires),
      refreshExpiresAt: d.refreshExpiresIn > 0 ? now + d.refreshExpiresIn * 1000 : (d.refreshExpiresAt || a.refreshExpiresAt),
      domain: nextDomain,
      realm: resolveRealm(a.realm, nextDomain),
      tokenType: d.tokenType || a.tokenType,
    }
    persistUpdatedAccount(updated)
    return updated
  })()

  refreshInFlight.set(key, task)
  try {
    return await task
  } finally {
    refreshInFlight.delete(key)
  }
}

async function freshAccounts(): Promise<{ state: AccountPoolState; accounts: AccountRecord[] }> {
  const s = readState()
  const out: AccountRecord[] = []
  for (const raw of s.accounts) {
    let a = normAccount(raw)
    if (!isFresh(a) && a.refresh) {
      try {
        a = { ...a, ...(await refreshAuth(a)) }
      } catch {}
    }
    out.push(a)
  }
  return { state: s, accounts: out }
}

export function isAccountHealthy(a: AccountRecord, nowMs = Date.now()): boolean {
  const h = accountHealthMap.get(a.id)
  if (!h) return true
  if (h.authExpired) return false
  if (typeof h.cooldownUntil === 'number' && h.cooldownUntil > nowMs) return false
  return true
}

const isHealthy = isAccountHealthy

function orderByMode(state: AccountPoolState, accounts: AccountRecord[]): AccountRecord[] {
  if (accounts.length <= 1) return accounts
  if (state.mode === 'single' && state.active) {
    const active = accounts.find((a) => a.id === state.active)
    if (active) return [active, ...accounts.filter((a) => a !== active)]
    return accounts
  }
  if (state.mode === 'most-credits') {
    return accounts.slice().sort((a, b) => {
      const ra = accountHealthMap.get(a.id)?.remainingCredits
      const rb = accountHealthMap.get(b.id)?.remainingCredits
      const hasA = typeof ra === 'number' && Number.isFinite(ra)
      const hasB = typeof rb === 'number' && Number.isFinite(rb)
      if (hasA && hasB) return rb - ra
      if (hasA) return -1
      if (hasB) return 1
      return 0
    })
  }
  const rr = (state.rr || 0) % accounts.length
  return accounts.slice(rr).concat(accounts.slice(0, rr))
}

/** 只读获取排序后的候选账号（刷新过期 token，但绝不推进 rr 轮询指针）。供监控快照、面板与签到使用。 */
export async function peekAccounts(): Promise<AccountRecord[]> {
  const { state, accounts } = await freshAccounts()
  return orderByMode(state, accounts)
}

/**
 * 聊天请求专用：
 * - 若指定 preferredRealm，strictRealm=true 时严格只返回该区域账号（无则返回空数组，绝不串号）；
 *   strictRealm=false 时若池中存在该区域账号则优先隔离使用。
 * - 自动把失效/冷却账号排到队尾；轮询模式下推进 rr 指针并持久化。
 */
export async function acquireAuthCandidates(
  nowMs = Date.now(),
  preferredRealm?: AccountRealm,
  strictRealm = false,
): Promise<AccountRecord[]> {
  const { state, accounts } = await freshAccounts()
  let scoped = accounts
  if (preferredRealm) {
    const matched = accounts.filter((a) => resolveRealm(a.realm, a.domain) === preferredRealm)
    if (strictRealm) scoped = matched
    else if (matched.length > 0) scoped = matched
  }
  const healthy = scoped.filter((a) => isHealthy(a, nowMs))
  const unhealthy = scoped.filter((a) => !isHealthy(a, nowMs))
  const orderedHealthy = orderByMode(state, healthy)
  if (healthy.length > 1 && state.mode === 'roundrobin') {
    state.rr = ((state.rr || 0) + 1) % healthy.length
    try { writeState(state) } catch {}
  }
  return [...orderedHealthy, ...unhealthy]
}

export async function getAuth(): Promise<AccountRecord | null> {
  const list = await peekAccounts()
  return list[0] || null
}

const round2 = (n: number): number => Math.round(n * 100) / 100

function makeAuthExpiredError(message: string): Error & { authExpired: boolean } {
  const err = new Error(message) as Error & { authExpired: boolean }
  err.authExpired = true
  return err
}

export async function fetchCredits(a0?: AccountRecord): Promise<{
  credits: CreditSummary
  creditWindows: CreditWindowItem[]
  plan: string
  isPaid: boolean
}> {
  let a = a0 || (await getAuth())
  if (!a) throw new Error('WorkBuddy 未登录')
  const realm = resolveRealm(a.realm, a.domain)
  let r = await wbFetch('/billing/meter/get-user-resource-summary', {
    realm,
    method: 'POST',
    headers: meterHeaders(a),
    body: {},
  })
  if (r.status === 401) {
    if (!a.refresh) {
      recordAccountHealth(a.id, { authExpired: true })
      throw makeAuthExpiredError(formatWorkBuddyHttpError(401, r.text, r.wwwAuthenticate))
    }
    let refreshed: AccountRecord
    try {
      refreshed = await refreshAuth(a)
    } catch (refreshErr) {
      const msg = refreshErr instanceof Error ? refreshErr.message : String(refreshErr)
      recordAccountHealth(a.id, { authExpired: true })
      throw makeAuthExpiredError(formatWorkBuddyHttpError(401, r.text, r.wwwAuthenticate, msg))
    }
    a = refreshed
    const nextRealm = resolveRealm(a.realm, a.domain)
    r = await wbFetch('/billing/meter/get-user-resource-summary', {
      realm: nextRealm,
      method: 'POST',
      headers: meterHeaders(a),
      body: {},
    })
    if (r.status === 401) {
      recordAccountHealth(a.id, { authExpired: true })
      throw makeAuthExpiredError(formatWorkBuddyHttpError(401, r.text, r.wwwAuthenticate))
    }
  }
  const data = dataOf(r) || {}
  const pkgs: any[] = Array.isArray(data.Packages) ? data.Packages : []
  const groups: any[] = Array.isArray(data.CreditGroups) ? data.CreditGroups : []
  let limit = 0
  let used = 0
  let remain = 0
  for (const p of pkgs) {
    limit += Number(p.CycleTotalCapacity) || 0
    used += Number(p.CycleUsedCapacity) || 0
    remain += Number(p.CycleRemainCapacity) || 0
  }
  if (!limit && Number.isFinite(Number(data.TotalCredits))) {
    remain = Number(data.TotalCredits)
  }
  const remainingPercent = limit > 0 ? (remain / limit) * 100 : undefined
  const credits: CreditSummary = {
    name: 'Total credits',
    amount: round2(used),
    limit: limit || undefined,
    remaining: round2(remain),
    unit: 'credits',
    remainingPercent: typeof remainingPercent === 'number' ? round2(remainingPercent) : undefined,
    usedPercent: limit > 0 ? round2((used / limit) * 100) : undefined,
    display: limit > 0 ? `${round2(used)} / ${limit}` : `${round2(remain)}`,
  }
  const creditWindows: CreditWindowItem[] = groups
    .filter((g) => g && (Number(g.CycleTotalCapacity) > 0 || Number(g.CycleUsedCapacity) > 0))
    .map((g) => {
      const t = Number(g.CycleTotalCapacity) || 0
      const u = Number(g.CycleUsedCapacity) || 0
      return {
        name: g.Name || 'Credits',
        amount: round2(u),
        limit: t,
        remainingPercent: t > 0 ? round2(((t - u) / t) * 100) : undefined,
        display: t > 0 ? `${round2(u)} / ${t}` : `${round2(u)}`,
      }
    })
  return {
    credits,
    creditWindows,
    plan: data.SubscriptionPackageName || '',
    isPaid: Boolean(data.IsPaidUser),
  }
}

// ---- OAuth 浏览器登录（支持 cn / global）----
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function startLogin(realm: AccountRealm = 'cn'): Promise<{ state: string; authUrl: string; realm: AccountRealm }> {
  const r = await wbFetch('/v2/plugin/auth/state?platform=workbuddy', {
    realm,
    method: 'POST',
    headers: {
      ...baseHeaders(realm),
      'x-no-authorization': 'true',
      'x-no-user-id': 'true',
      'x-no-enterprise-id': 'true',
      'x-no-department-info': 'true',
    },
    body: {},
  })
  const d = dataOf(r) || {}
  if (!d.state || !d.authUrl) throw new Error('WorkBuddy 未返回登录地址')
  const url = new URL(d.authUrl)
  url.searchParams.set('version', realm === 'global' ? APP_VERSION_GLOBAL : APP_VERSION_CN)
  const sessionId = Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)))
    .map((x) => x.toString(16).padStart(2, '0'))
    .join('')
  url.searchParams.set('loginSessionId', sessionId)
  return { state: d.state, authUrl: url.toString(), realm }
}

export async function pollLoginToken(state: string, timeoutMs = 180000, realm: AccountRealm = 'cn'): Promise<any> {
  const deadline = Date.now() + timeoutMs
  const q = encodeURIComponent(state)
  while (Date.now() < deadline) {
    const r = await wbFetch(`/v2/plugin/auth/token?state=${q}`, { realm, method: 'GET', headers: baseHeaders(realm) })
    if (r.ok) {
      const code = Number.parseInt(String(r.env?.code ?? 0), 10) || 0
      const d = r.env?.data
      if (!code && d && d.accessToken) return d
      if (code && code !== 11217) throw new Error(`登录失败 ${code}: ${r.env?.msg || ''}`)
    }
    await sleep(2000)
  }
  throw new Error('登录超时')
}

export async function fetchAccount(
  state: string,
  access: string,
  domain?: string,
  realm: AccountRealm = 'cn',
): Promise<any> {
  const q = encodeURIComponent(state)
  const targetRealm = resolveRealm(realm, domain)
  const r = await wbFetch(`/v2/plugin/login/account?state=${q}`, {
    realm: targetRealm,
    method: 'GET',
    headers: {
      ...baseHeaders(targetRealm),
      authorization: `Bearer ${access}`,
      'x-domain': domain || defaultDomainForRealm(targetRealm),
      'x-no-user-id': 'true',
      'x-no-enterprise-id': 'true',
    },
  })
  return dataOf(r) || {}
}

export async function loginPoll(
  state: string,
  realm: AccountRealm = 'cn',
): Promise<{ status: 'pending' } | { status: 'done'; token: any } | { status: 'error'; message: string }> {
  const q = encodeURIComponent(state)
  const r = await wbFetch(`/v2/plugin/auth/token?state=${q}`, { realm, method: 'GET', headers: baseHeaders(realm) })
  if (!r.ok) return { status: 'pending' }
  const code = Number.parseInt(String(r.env?.code ?? 0), 10) || 0
  const d = r.env?.data
  if (!code && d && d.accessToken) return { status: 'done', token: d }
  if (code && code !== 11217) return { status: 'error', message: r.env?.msg || `code ${code}` }
  return { status: 'pending' }
}

// ---- 每日签到（国内与国际版 5.12.5+ 均已开放）----
async function meterPost(pathname: string, a0: AccountRecord): Promise<{
  ok: boolean
  status: number
  code: number
  msg: string
  data: any
  authExpired?: boolean
}> {
  let a = a0
  let realm = resolveRealm(a.realm, a.domain)
  let r = await wbFetch(pathname, { realm, method: 'POST', headers: meterHeaders(a), body: {} })

  if (r.status === 401) {
    let refreshErrMsg = ''
    if (a.refresh) {
      try {
        a = await refreshAuth(a)
        realm = resolveRealm(a.realm, a.domain)
        r = await wbFetch(pathname, { realm, method: 'POST', headers: meterHeaders(a), body: {} })
      } catch (refreshErr) {
        refreshErrMsg = refreshErr instanceof Error ? refreshErr.message : String(refreshErr)
      }
    }
    if (r.status === 401) {
      recordAccountHealth(a.id, { authExpired: true })
      return {
        ok: false,
        status: 401,
        code: 401,
        authExpired: true,
        msg: formatWorkBuddyHttpError(401, r.text, r.wwwAuthenticate, refreshErrMsg),
        data: null,
      }
    }
  }

  if (!r.ok) {
    const code = Number.parseInt(String(r.env?.code ?? r.status), 10) || r.status
    return {
      ok: false,
      status: r.status,
      code,
      msg: formatWorkBuddyHttpError(r.status, r.text, r.wwwAuthenticate),
      data: null,
    }
  }

  if (!r.jsonOk) {
    return {
      ok: false,
      status: r.status,
      code: -1,
      msg: `WorkBuddy 响应非 JSON (HTTP ${r.status})`,
      data: null,
    }
  }

  const code = Number.parseInt(String(r.env?.code ?? 0), 10) || 0
  return { ok: true, status: r.status, code, msg: r.env?.msg || '', data: r.env?.data || null }
}

export async function fetchCheckinStatus(a0?: AccountRecord): Promise<CheckinStatus> {
  const a = a0 || (await getAuth())
  if (!a) throw new Error('WorkBuddy 未登录')
  const r = await meterPost('/v2/billing/meter/checkin-activity-status', a)
  if (!r.ok) {
    if (r.authExpired) throw makeAuthExpiredError(r.msg)
    throw new Error(r.msg)
  }
  if (r.code) throw new Error(`签到状态查询失败 ${r.code}: ${r.msg}`)
  return (r.data || {}) as CheckinStatus
}

export async function claimDailyCheckin(a0?: AccountRecord): Promise<{
  ok: boolean
  already: boolean
  msg: string
  data: any
}> {
  const a = a0 || (await getAuth())
  if (!a) throw new Error('WorkBuddy 未登录')
  const r = await meterPost('/v2/billing/meter/daily-checkin', a)
  if (!r.ok) {
    return { ok: false, already: false, msg: r.msg || `HTTP ${r.status}`, data: null }
  }
  if (r.code === 0) return { ok: true, already: false, msg: r.msg || 'OK', data: r.data }
  if (r.code === 10001 || r.code === 1001) return { ok: true, already: true, msg: r.msg || '今天已签到', data: null }
  return { ok: false, already: false, msg: `${r.code}: ${r.msg}`, data: null }
}
