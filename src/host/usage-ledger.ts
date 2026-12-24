/**
 * 直连模式本地积分消耗账本：
 * 每次快照按账号比较 `used`（CycleUsedCapacity）的增量，记录按天与按小时消耗趋势。
 * 首次记录仅建立基线；周期重置导致 used 回落时不计负值。
 */
import type { HourlyBucket, HourlyUsageSummary, TodayUsedSummary } from '../shared/types.js'
import { configFile, readJsonSafe, writeJsonAtomic } from './storage.js'

const HOURLY_SPAN = 12
const KEEP_HOURS = 48
const KEEP_DAYS = 30

interface LedgerState {
  accounts: Record<string, { lastUsed: number; lastAt: number }>
  daily: Record<string, number>
  hourly: Record<string, { used: number; calls: number }>
}

const round2 = (n: number): number => Math.round(n * 100) / 100

function ledgerFile(): string {
  return configFile('usage-ledger.json')
}

function localDateKey(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function localHourKey(d: Date): string {
  return `${localDateKey(d)}T${String(d.getHours()).padStart(2, '0')}`
}

function readLedger(): LedgerState {
  const raw = readJsonSafe<Partial<LedgerState>>(ledgerFile())
  return {
    accounts: raw?.accounts && typeof raw.accounts === 'object' ? { ...raw.accounts } : {},
    daily: raw?.daily && typeof raw.daily === 'object' ? { ...raw.daily } : {},
    hourly: raw?.hourly && typeof raw.hourly === 'object' ? { ...raw.hourly } : {},
  }
}

function pruneLedger(state: LedgerState, now: Date): void {
  const dayCutoff = localDateKey(new Date(now.getTime() - KEEP_DAYS * 24 * 3600 * 1000))
  for (const key of Object.keys(state.daily)) {
    if (key < dayCutoff) delete state.daily[key]
  }
  const hourCutoff = localHourKey(new Date(now.getTime() - KEEP_HOURS * 3600 * 1000))
  for (const key of Object.keys(state.hourly)) {
    if (key < hourCutoff) delete state.hourly[key]
  }
}

function buildHourlySummary(state: LedgerState, now: Date): HourlyUsageSummary {
  const startHour = new Date(now.getTime())
  startHour.setMinutes(0, 0, 0)
  const hours: HourlyBucket[] = []
  let peak: HourlyUsageSummary['peak'] = null
  for (let i = HOURLY_SPAN - 1; i >= 0; i--) {
    const d = new Date(startHour.getTime() - i * 3600 * 1000)
    const key = localHourKey(d)
    const bucket = state.hourly[key]
    const used = round2(Number(bucket?.used) || 0)
    const calls = Number(bucket?.calls) || 0
    const item: HourlyBucket = {
      label: `${String(d.getHours()).padStart(2, '0')}:00`,
      date: localDateKey(d),
      hour: d.getHours(),
      used,
      calls,
    }
    hours.push(item)
    if (used > 0 && (!peak || used > peak.used)) {
      peak = { label: item.label, date: item.date, used }
    }
  }
  return { hours, peak }
}

export function recordDirectUsage(
  samples: Array<{ id: string; used: number }>,
  now = new Date(),
): { todayUsed: TodayUsedSummary; hourlyUsage: HourlyUsageSummary } {
  const state = readLedger()
  const nowMs = now.getTime()
  const todayKey = localDateKey(now)
  const hourKey = localHourKey(now)
  let dirty = false

  for (const sample of samples) {
    if (!sample?.id || !Number.isFinite(sample.used) || sample.used < 0) continue
    const used = round2(sample.used)
    const prev = state.accounts[sample.id]
    if (!prev || typeof prev.lastUsed !== 'number' || !Number.isFinite(prev.lastUsed)) {
      state.accounts[sample.id] = { lastUsed: used, lastAt: nowMs }
      dirty = true
      continue
    }
    if (used > prev.lastUsed) {
      const delta = round2(used - prev.lastUsed)
      if (delta > 0) {
        state.daily[todayKey] = round2((Number(state.daily[todayKey]) || 0) + delta)
        const curHour = state.hourly[hourKey] || { used: 0, calls: 0 }
        state.hourly[hourKey] = {
          used: round2((Number(curHour.used) || 0) + delta),
          calls: (Number(curHour.calls) || 0) + 1,
        }
      }
      state.accounts[sample.id] = { lastUsed: used, lastAt: nowMs }
      dirty = true
    } else if (used < prev.lastUsed) {
      // 计费周期重置：仅更新基线，不计负增量
      state.accounts[sample.id] = { lastUsed: used, lastAt: nowMs }
      dirty = true
    }
  }

  if (dirty) {
    pruneLedger(state, now)
    try {
      writeJsonAtomic(ledgerFile(), state, 0o600)
    } catch {}
  }

  const todayUsed: TodayUsedSummary = {
    used: round2(Number(state.daily[todayKey]) || 0),
    day: todayKey,
    key: 'workbuddy|direct',
  }
  return {
    todayUsed,
    hourlyUsage: buildHourlySummary(state, now),
  }
}
