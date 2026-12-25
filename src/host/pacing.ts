/**
 * 防同 IP / 同号高频 + 同 IP 单号粘性保护的并发与速率调度层。
 *
 * 设计目标（治本消除多号轮询池指纹）：
 * - 默认 `strategy = 'sticky'`：同一出口 IP / 同域下始终优先复用同一个健康主力号，
 *   不再每步交替接力发送同一对话上下文；只有主力号触发 401/402/429/403(11140)
 *   进入不健康状态被移除出健康候选池时，才自动切换到下一个备用号，并持续粘在新号上。
 * - 可通过 `DSH_BUDDY_X_PACING_STRATEGY=spread` 显式切回跨号并发分摊策略。
 * - 单号绝不并发（默认 maxConcurrencyPerAccount = 1），单号请求保持最小间隔（默认 4s）
 *   及 60s 滑动窗口上限（默认 8 次）。
 * - 同 IP / 同域保持并发上限（默认 2）、最小间隔（默认 1.5s + 0~500ms 抖动）
 *   及 60s RPM 上限（默认 20）。
 * - 同一次聊天请求内的故障切号（failover）默认跳过同域间隔，避免切号卡顿。
 */
import type { AccountRealm } from '../shared/types.js'

const WINDOW_MS = 60_000

export type PacingStrategy = 'sticky' | 'spread'

export interface PacingConfig {
  strategy: PacingStrategy
  maxConcurrencyPerAccount: number
  minAccountIntervalMs: number
  maxAccountRpm: number
  maxConcurrencyPerRealm: number
  minRealmIntervalMs: number
  realmJitterMs: number
  maxRealmRpm: number
  skipRealmSpacingOnFailover: boolean
}

interface AccountStat {
  inFlight: number
  lastRequestAt: number
  recentStarts: number[]
}

interface RealmStat {
  inFlight: number
  lastRequestAt: number
  recentStarts: number[]
  lastAccountId: string
}

function parsePositiveInt(envVal: string | undefined, fallback: number): number {
  if (envVal === undefined || envVal.trim() === '') return fallback
  const n = Number(envVal)
  if (!Number.isFinite(n) || !Number.isInteger(n) || n <= 0) return fallback
  return n
}

function parseNonNegativeInt(envVal: string | undefined, fallback: number): number {
  if (envVal === undefined || envVal.trim() === '') return fallback
  const n = Number(envVal)
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0) return fallback
  return n
}

function parseStrategy(envVal: string | undefined, fallback: PacingStrategy): PacingStrategy {
  const s = String(envVal || '').trim().toLowerCase()
  if (s === 'spread') return 'spread'
  if (s === 'sticky') return 'sticky'
  return fallback
}

function defaultConfigFromEnv(): PacingConfig {
  return {
    strategy: parseStrategy(process.env.DSH_BUDDY_X_PACING_STRATEGY, 'sticky'),
    maxConcurrencyPerAccount: parsePositiveInt(process.env.DSH_BUDDY_X_MAX_CONCURRENCY_PER_ACCOUNT, 1),
    minAccountIntervalMs: parseNonNegativeInt(process.env.DSH_BUDDY_X_MIN_ACCOUNT_INTERVAL_MS, 4000),
    maxAccountRpm: parsePositiveInt(process.env.DSH_BUDDY_X_MAX_ACCOUNT_RPM, 8),
    maxConcurrencyPerRealm: parsePositiveInt(process.env.DSH_BUDDY_X_MAX_CONCURRENCY_PER_REALM, 2),
    minRealmIntervalMs: parseNonNegativeInt(process.env.DSH_BUDDY_X_MIN_REALM_INTERVAL_MS, 1500),
    realmJitterMs: parseNonNegativeInt(process.env.DSH_BUDDY_X_REALM_JITTER_MS, 500),
    maxRealmRpm: parsePositiveInt(process.env.DSH_BUDDY_X_MAX_REALM_RPM, 20),
    skipRealmSpacingOnFailover: true,
  }
}

let activeConfig: PacingConfig = defaultConfigFromEnv()

const accountStats = new Map<string, AccountStat>()
const realmStats = new Map<AccountRealm, RealmStat>()
const waiters = new Set<() => void>()

export function configurePacing(patch: Partial<PacingConfig>): PacingConfig {
  activeConfig = {
    strategy: patch.strategy === 'sticky' || patch.strategy === 'spread' ? patch.strategy : activeConfig.strategy,
    maxConcurrencyPerAccount:
      typeof patch.maxConcurrencyPerAccount === 'number' && Number.isInteger(patch.maxConcurrencyPerAccount) && patch.maxConcurrencyPerAccount > 0
        ? patch.maxConcurrencyPerAccount
        : activeConfig.maxConcurrencyPerAccount,
    minAccountIntervalMs:
      typeof patch.minAccountIntervalMs === 'number' && Number.isInteger(patch.minAccountIntervalMs) && patch.minAccountIntervalMs >= 0
        ? patch.minAccountIntervalMs
        : activeConfig.minAccountIntervalMs,
    maxAccountRpm:
      typeof patch.maxAccountRpm === 'number' && Number.isInteger(patch.maxAccountRpm) && patch.maxAccountRpm > 0
        ? patch.maxAccountRpm
        : activeConfig.maxAccountRpm,
    maxConcurrencyPerRealm:
      typeof patch.maxConcurrencyPerRealm === 'number' && Number.isInteger(patch.maxConcurrencyPerRealm) && patch.maxConcurrencyPerRealm > 0
        ? patch.maxConcurrencyPerRealm
        : activeConfig.maxConcurrencyPerRealm,
    minRealmIntervalMs:
      typeof patch.minRealmIntervalMs === 'number' && Number.isInteger(patch.minRealmIntervalMs) && patch.minRealmIntervalMs >= 0
        ? patch.minRealmIntervalMs
        : activeConfig.minRealmIntervalMs,
    realmJitterMs:
      typeof patch.realmJitterMs === 'number' && Number.isInteger(patch.realmJitterMs) && patch.realmJitterMs >= 0
        ? patch.realmJitterMs
        : activeConfig.realmJitterMs,
    maxRealmRpm:
      typeof patch.maxRealmRpm === 'number' && Number.isInteger(patch.maxRealmRpm) && patch.maxRealmRpm > 0
        ? patch.maxRealmRpm
        : activeConfig.maxRealmRpm,
    skipRealmSpacingOnFailover:
      typeof patch.skipRealmSpacingOnFailover === 'boolean'
        ? patch.skipRealmSpacingOnFailover
        : activeConfig.skipRealmSpacingOnFailover,
  }
  notifyWaiters()
  return { ...activeConfig }
}

export function resetPacingState(): void {
  activeConfig = defaultConfigFromEnv()
  accountStats.clear()
  realmStats.clear()
  notifyWaiters()
}

export function getStickyAccountId(realm: AccountRealm): string {
  return realmStats.get(realm)?.lastAccountId || ''
}

function getAccountStat(accountId: string): AccountStat {
  let s = accountStats.get(accountId)
  if (!s) {
    s = { inFlight: 0, lastRequestAt: 0, recentStarts: [] }
    accountStats.set(accountId, s)
  }
  return s
}

function getRealmStat(realm: AccountRealm): RealmStat {
  let s = realmStats.get(realm)
  if (!s) {
    s = { inFlight: 0, lastRequestAt: 0, recentStarts: [], lastAccountId: '' }
    realmStats.set(realm, s)
  }
  return s
}

function pruneWindow(arr: number[], now: number): void {
  const cutoff = now - WINDOW_MS
  let idx = 0
  while (idx < arr.length && arr[idx] <= cutoff) idx++
  if (idx > 0) arr.splice(0, idx)
}

function accountWaitMs(accountId: string, now: number): number {
  const s = accountStats.get(accountId)
  if (!s) return 0
  pruneWindow(s.recentStarts, now)
  let wait = 0
  if (activeConfig.minAccountIntervalMs > 0 && s.lastRequestAt > 0) {
    const gap = s.lastRequestAt + activeConfig.minAccountIntervalMs - now
    if (gap > wait) wait = gap
  }
  if (s.recentStarts.length >= activeConfig.maxAccountRpm) {
    const oldest = s.recentStarts[s.recentStarts.length - activeConfig.maxAccountRpm]
    const rpmWait = oldest + WINDOW_MS - now
    if (rpmWait > wait) wait = rpmWait
  }
  return wait > 0 ? wait : 0
}

function realmWaitMs(realm: AccountRealm, now: number, isFailover: boolean): number {
  const s = realmStats.get(realm)
  if (!s) return 0
  pruneWindow(s.recentStarts, now)
  let wait = 0
  const skipSpacing = isFailover && activeConfig.skipRealmSpacingOnFailover
  if (!skipSpacing && activeConfig.minRealmIntervalMs > 0 && s.lastRequestAt > 0) {
    const gap = s.lastRequestAt + activeConfig.minRealmIntervalMs - now
    if (gap > wait) wait = gap
  }
  if (s.recentStarts.length >= activeConfig.maxRealmRpm) {
    const oldest = s.recentStarts[s.recentStarts.length - activeConfig.maxRealmRpm]
    const rpmWait = oldest + WINDOW_MS - now
    if (rpmWait > wait) wait = rpmWait
  }
  return wait > 0 ? wait : 0
}

function notifyWaiters(): void {
  if (waiters.size === 0) return
  const snapshot = [...waiters]
  waiters.clear()
  for (const fn of snapshot) {
    try { fn() } catch {}
  }
}

function makeAbortError(signal: AbortSignal): Error {
  const r = signal.reason
  if (r instanceof Error) return r
  const err = new Error(typeof r === 'string' && r ? r : 'The operation was aborted.')
  err.name = 'AbortError'
  return err
}

function sleepWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(makeAbortError(signal))
  if (ms <= 0) return Promise.resolve()
  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer)
      reject(makeAbortError(signal!))
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    timer.unref?.()
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

function waitForReleaseOrTimeout(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(makeAbortError(signal))
  return new Promise<void>((resolve, reject) => {
    let settled = false
    const done = () => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      waiters.delete(onRelease)
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }
    const onRelease = () => done()
    const onAbort = () => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      waiters.delete(onRelease)
      reject(makeAbortError(signal!))
    }
    const timer = setTimeout(done, Math.max(1, ms))
    timer.unref?.()
    waiters.add(onRelease)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export function rankCandidatesForAntiBurst<T extends { id: string }>(
  candidates: T[],
  realm: AccountRealm,
  options?: { pinFirst?: boolean; now?: number },
): T[] {
  if (candidates.length <= 1 || options?.pinFirst === true) return candidates.slice()
  const lastId = realmStats.get(realm)?.lastAccountId || ''

  // 默认 sticky 策略：若上次使用的主力号仍在当前健康候选池中，将其固定置顶，避免同 IP 交替轮询
  if (activeConfig.strategy === 'sticky') {
    if (!lastId) return candidates.slice()
    const idx = candidates.findIndex((c) => c.id === lastId)
    if (idx <= 0) return candidates.slice()
    return [candidates[idx], ...candidates.slice(0, idx), ...candidates.slice(idx + 1)]
  }

  // spread 策略：优先空闲、已冷却且不同于上次使用的账号
  const now = options?.now ?? Date.now()
  const decorated = candidates.map((item, idx) => {
    const s = accountStats.get(item.id)
    const inFlight = s?.inFlight ?? 0
    const lastRequestAt = s?.lastRequestAt ?? 0
    if (s) pruneWindow(s.recentStarts, now)
    const recentCount = s?.recentStarts.length ?? 0
    const waitMs = accountWaitMs(item.id, now)
    const isLast = Boolean(lastId && item.id === lastId)
    const full = inFlight >= activeConfig.maxConcurrencyPerAccount

    let tier: number
    if (!full && waitMs === 0 && !isLast) tier = 0
    else if (!full && waitMs === 0) tier = 1
    else if (!full) tier = 2
    else tier = 3

    return { item, idx, tier, waitMs, recentCount, isLast, inFlight, lastRequestAt }
  })

  decorated.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier
    if (a.tier === 2) {
      if (a.waitMs !== b.waitMs) return a.waitMs - b.waitMs
      if (a.recentCount !== b.recentCount) return a.recentCount - b.recentCount
      if (a.isLast !== b.isLast) return a.isLast ? 1 : -1
      return a.idx - b.idx
    }
    if (a.tier === 3) {
      if (a.inFlight !== b.inFlight) return a.inFlight - b.inFlight
      if (a.lastRequestAt !== b.lastRequestAt) return a.lastRequestAt - b.lastRequestAt
      return a.idx - b.idx
    }
    return a.idx - b.idx
  })

  return decorated.map((d) => d.item)
}

export interface AcquireSlotOptions {
  signal?: AbortSignal
  pinFirst?: boolean
  isFailover?: boolean
}

export interface AcquiredSlot<T> {
  account: T
  release: () => void
}

export async function acquireCandidateSlot<T extends { id: string }>(
  candidates: T[],
  realm: AccountRealm,
  options?: AcquireSlotOptions,
): Promise<AcquiredSlot<T>> {
  if (candidates.length === 0) {
    throw new Error('没有可用的 WorkBuddy 账号候选')
  }
  const signal = options?.signal
  const pinFirst = options?.pinFirst === true
  const isFailover = options?.isFailover === true

  for (;;) {
    if (signal?.aborted) throw makeAbortError(signal)
    const now = Date.now()
    const rStat = getRealmStat(realm)

    // 1. 区域（同 IP）级并发与间隔门禁
    if (rStat.inFlight >= activeConfig.maxConcurrencyPerRealm) {
      await waitForReleaseOrTimeout(200, signal)
      continue
    }
    const rWait = realmWaitMs(realm, now, isFailover)
    if (rWait > 0) {
      const jitter = activeConfig.realmJitterMs > 0 ? Math.floor(Math.random() * activeConfig.realmJitterMs) : 0
      await sleepWithSignal(rWait + jitter, signal)
      continue
    }

    // 2. 同一同步微任务内原子选号并占位
    const ranked = rankCandidatesForAntiBurst(candidates, realm, { pinFirst, now })
    const lockToFirst = pinFirst || activeConfig.strategy === 'sticky'
    const eligible = lockToFirst ? [ranked[0]] : ranked

    let chosen: T | undefined
    let shortestWait = Infinity
    for (const c of eligible) {
      const aStat = getAccountStat(c.id)
      const waitMs = accountWaitMs(c.id, now)
      if (aStat.inFlight < activeConfig.maxConcurrencyPerAccount && waitMs === 0) {
        chosen = c
        break
      }
      if (aStat.inFlight < activeConfig.maxConcurrencyPerAccount && waitMs < shortestWait) {
        shortestWait = waitMs
      }
    }

    if (chosen) {
      const aStat = getAccountStat(chosen.id)
      pruneWindow(aStat.recentStarts, now)
      pruneWindow(rStat.recentStarts, now)
      aStat.inFlight++
      aStat.lastRequestAt = now
      aStat.recentStarts.push(now)
      rStat.inFlight++
      rStat.lastRequestAt = now
      rStat.recentStarts.push(now)
      rStat.lastAccountId = chosen.id

      let released = false
      const release = () => {
        if (released) return
        released = true
        aStat.inFlight = Math.max(0, aStat.inFlight - 1)
        rStat.inFlight = Math.max(0, rStat.inFlight - 1)
        notifyWaiters()
      }
      return { account: chosen, release }
    }

    // 3. 无立即可用账号：等待释放信号或最短冷却
    if (Number.isFinite(shortestWait) && shortestWait > 0) {
      await waitForReleaseOrTimeout(Math.min(shortestWait, 1000), signal)
    } else {
      await waitForReleaseOrTimeout(150, signal)
    }
  }
}

export interface PacingSnapshot {
  config: PacingConfig
  realms: Record<string, { inFlight: number; recentCount: number; lastAccountId: string }>
  accounts: Record<string, { inFlight: number; recentCount: number; lastRequestAt: number }>
}

export function getPacingSnapshot(now = Date.now()): PacingSnapshot {
  const realms: PacingSnapshot['realms'] = {}
  for (const [realm, s] of realmStats) {
    pruneWindow(s.recentStarts, now)
    realms[realm] = {
      inFlight: s.inFlight,
      recentCount: s.recentStarts.length,
      lastAccountId: s.lastAccountId,
    }
  }
  const accounts: PacingSnapshot['accounts'] = {}
  for (const [id, s] of accountStats) {
    pruneWindow(s.recentStarts, now)
    accounts[id] = {
      inFlight: s.inFlight,
      recentCount: s.recentStarts.length,
      lastRequestAt: s.lastRequestAt,
    }
  }
  return {
    config: { ...activeConfig },
    realms,
    accounts,
  }
}
