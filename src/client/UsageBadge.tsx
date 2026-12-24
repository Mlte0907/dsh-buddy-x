import React from 'react'
import ReactDOM from 'react-dom'
import type { UsageSnapshot } from '../shared/types.js'
import styles from './styles.module.css'

const SNAPSHOT_ENDPOINT = '/api/dsh-buddy-x/snapshot'
const POLL_MS = 20000
const GREEN = '#2f9e63'
const BLUE = '#3b82f6'
const PANEL_W = 272

function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

function clampPercent(v: unknown): number | null {
  if (!isNum(v)) return null
  return Math.max(0, Math.min(100, v))
}

function colorFor(remaining: number | null): string {
  if (!isNum(remaining)) return '#9aa0a6'
  if (remaining > 50) return GREEN
  if (remaining > 20) return '#e0a029'
  return '#e5484d'
}

function trimNum(v: unknown): string {
  if (!isNum(v)) return '—'
  if (Math.abs(v) >= 100) return String(Math.round(v))
  if (Math.abs(v) >= 1) return String(Math.round(v * 100) / 100)
  return String(Math.round(v * 1000) / 1000)
}

function fmtBig(v: unknown): string {
  if (!isNum(v)) return '—'
  const abs = Math.abs(v)
  if (abs >= 1e9) return `${(v / 1e9).toFixed(1).replace(/\.0$/, '')}B`
  if (abs >= 1e6) return `${(v / 1e6).toFixed(1).replace(/\.0$/, '')}M`
  if (abs >= 1e3) return `${(v / 1e3).toFixed(1).replace(/\.0$/, '')}K`
  return String(Math.round(v))
}

function fmtDate(iso: string | null | undefined): string {
  if (!iso || typeof iso !== 'string') return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  try {
    return d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
  } catch {
    return d.toISOString().slice(5, 16).replace('T', ' ')
  }
}

function currentModelId(): string {
  try {
    const inTrigger = document.querySelector('button[aria-haspopup="menu"] [data-model-id]')
    if (inTrigger) return inTrigger.getAttribute('data-model-id') || ''
    const slot = document.querySelector('[data-slot="conversation.input.model.label"]')
    const owner = slot?.closest?.('[data-model-id]')
    if (owner) return owner.getAttribute('data-model-id') || ''
    const any = document.querySelector('[data-model-id]')
    return any?.getAttribute('data-model-id') || ''
  } catch {
    return ''
  }
}

function isWorkbuddyModelId(id: string): boolean {
  return /workbuddy/i.test(id)
}

function isGlobalModelId(id: string): boolean {
  return /workbuddy-ai/i.test(id)
}

function Ring(props: { ratio: number; color: string; size?: number; stroke?: number }): React.ReactElement {
  const ratio = Math.max(0, Math.min(1, props.ratio))
  const r = 9
  const c = 2 * Math.PI * r
  const size = props.size || 16
  const stroke = props.stroke || 2.5
  return (
    <svg
      className={styles.ring}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      style={{ transform: 'rotate(-90deg)' }}
    >
      <circle cx={12} cy={12} r={r} fill="none" stroke="currentColor" strokeOpacity={0.16} strokeWidth={stroke} />
      <circle
        cx={12}
        cy={12}
        r={r}
        fill="none"
        stroke={props.color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - ratio)}
        style={{ transition: 'stroke-dashoffset .26s ease' }}
      />
    </svg>
  )
}

interface HoverState {
  section: 'credits' | 'token'
  left: number
  bottom: number
}

export function UsageBadge(): React.ReactElement | null {
  const [data, setData] = React.useState<UsageSnapshot | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [hover, setHover] = React.useState<HoverState | null>(null)
  const [wbModel, setWbModel] = React.useState<boolean | null>(null)
  const [wbGlobal, setWbGlobal] = React.useState(false)
  const readRef = React.useRef<() => void>(() => {})
  const closeTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  React.useEffect(() => {
    const detect = () => {
      const id = currentModelId()
      setWbModel(isWorkbuddyModelId(id))
      setWbGlobal(isGlobalModelId(id))
    }
    detect()
    const timer = setInterval(detect, 1200)
    return () => clearInterval(timer)
  }, [])

  React.useEffect(() => {
    let alive = true
    let inFlight = false
    const load = async (manual: boolean) => {
      if (inFlight) return
      if (!manual && typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      inFlight = true
      if (manual) setBusy(true)
      try {
        const url = `${SNAPSHOT_ENDPOINT}?realm=${wbGlobal ? 'global' : 'cn'}`
        const res = await fetch(url, { headers: { accept: 'application/json' } })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const json = (await res.json()) as UsageSnapshot
        if (alive) setData(json)
      } catch {
        // 保持上一次快照，避免闪烁
      } finally {
        inFlight = false
        if (alive && manual) setBusy(false)
      }
    }
    readRef.current = () => { void load(true) }
    void load(false)
    const timer = setInterval(() => { void load(false) }, POLL_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load(false)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [wbGlobal])

  React.useEffect(() => () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
  }, [])

  if (wbModel !== true) return null

  const credits = data?.available ? data.credits || null : null
  const token = data?.available ? data.token || null : null
  const paidNoCap = data?.capApplies === false
  const creditRem = credits ? clampPercent(credits.remainingPercent) : null
  const tokenRem = token ? clampPercent(token.remainingPercent) : null
  const creditColor = colorFor(creditRem)
  const tokenColor = isNum(tokenRem) ? (tokenRem > 50 ? BLUE : colorFor(tokenRem)) : '#9aa0a6'

  const showHover = (section: 'credits' | 'token', el: HTMLElement) => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
    const r = el.getBoundingClientRect()
    const vw = window.innerWidth || 1024
    const center = r.left + r.width / 2
    const left = Math.max(8, Math.min(Math.round(center - PANEL_W / 2), vw - PANEL_W - 8))
    const bottom = Math.max(8, window.innerHeight - r.top + 10)
    setHover({ section, left, bottom })
  }

  const keepHover = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
  }

  const hideHoverSoon = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current)
    closeTimerRef.current = setTimeout(() => setHover(null), 180)
  }

  const badges: React.ReactElement[] = []
  if (!data) {
    badges.push(
      <button key="loading" type="button" className={styles.badge} title="正在读取 WorkBuddy 用量…">
        <Ring ratio={0} color="#9aa0a6" />
        <span className={styles.badgePct}>…</span>
      </button>,
    )
  } else if (data.ok === false) {
    badges.push(
      <button key="err" type="button" className={styles.badge} title={`读取失败：${data.error?.message || ''}`}>
        <Ring ratio={0} color="#e5484d" />
        <span className={styles.badgePct}>不可用</span>
      </button>,
    )
  } else if (!data.available) {
    badges.push(
      <button key="none" type="button" className={styles.badge} title="请在 设置 → WorkBuddy 用量 中添加账号">
        <Ring ratio={0} color="#9aa0a6" />
        <span className={styles.badgePct}>未登录</span>
      </button>,
    )
  } else {
    if (token && !paidNoCap) {
      const pct = isNum(tokenRem) ? `${Math.round(tokenRem)}%` : '—'
      badges.push(
        <button
          key="token"
          type="button"
          className={styles.badge}
          onMouseEnter={(e) => showHover('token', e.currentTarget)}
          onMouseLeave={hideHoverSoon}
          onFocus={(e) => showHover('token', e.currentTarget)}
          onBlur={hideHoverSoon}
        >
          <Ring ratio={isNum(tokenRem) ? tokenRem / 100 : 0} color={tokenColor} />
          <span className={styles.badgePct}>{pct}</span>
        </button>,
      )
    }
    if (credits) {
      const pct = isNum(creditRem) ? `${Math.round(creditRem)}%` : '—'
      badges.push(
        <button
          key="credits"
          type="button"
          className={styles.badge}
          onMouseEnter={(e) => showHover('credits', e.currentTarget)}
          onMouseLeave={hideHoverSoon}
          onFocus={(e) => showHover('credits', e.currentTarget)}
          onBlur={hideHoverSoon}
        >
          <Ring ratio={isNum(creditRem) ? creditRem / 100 : 0} color={creditColor} />
          <span className={styles.badgePct}>{pct}</span>
        </button>,
      )
    }
  }

  let popover: React.ReactNode = null
  if (hover && data?.available) {
    const showCredits = hover.section === 'credits' || paidNoCap
    const popEl = (
      <div
        className={styles.popover}
        style={{ left: `${hover.left}px`, bottom: `${hover.bottom}px`, width: `${PANEL_W}px` }}
        role="tooltip"
        onMouseEnter={keepHover}
        onMouseLeave={hideHoverSoon}
      >
        {showCredits && credits ? (
          <>
            <div className={styles.popHead}>
              <span className={styles.dot} style={{ background: creditColor }} />
              <span>{wbGlobal ? 'WorkBuddy AI 积分' : 'WorkBuddy 积分'}</span>
            </div>
            <div className={styles.popBig}>
              <span className={styles.popNum}>{trimNum(credits.remaining)}</span>
              <span className={styles.popSub}>剩余积分</span>
              <span className={styles.popSub} style={{ marginLeft: 'auto', color: creditColor }}>
                {isNum(creditRem) ? `${Math.round(creditRem * 100) / 100}%` : '—'}
              </span>
            </div>
            <div className={styles.popTrack}>
              <div className={styles.fill} style={{ width: `${creditRem ?? 0}%`, background: creditColor }} />
            </div>
            <div className={styles.popKv}>
              <span className={styles.popK}>已用 / 额度</span>
              <span className={styles.popV}>{credits.display || `${trimNum(credits.amount)} / ${trimNum(credits.limit)}`}</span>
            </div>
            {isNum(data.todayUsed?.used) && (
              <div className={styles.popKv}>
                <span className={styles.popK}>今日已用</span>
                <span className={styles.popV}>{trimNum(data.todayUsed.used)} 积分</span>
              </div>
            )}
            {credits.resetsAt && (
              <div className={styles.popKv}>
                <span className={styles.popK}>重置</span>
                <span className={styles.popV}>{fmtDate(credits.resetsAt)}</span>
              </div>
            )}
            {data.hourlyUsage?.hours?.length ? (
              <div className={styles.barsWrap}>
                <div className={styles.popKv}>
                  <span className={styles.popK}>近 {data.hourlyUsage.hours.length}h 消耗</span>
                  {data.hourlyUsage.peak ? (
                    <span className={styles.popK} style={{ color: creditColor }}>
                      峰值 {data.hourlyUsage.peak.label} · {trimNum(data.hourlyUsage.peak.used)}
                    </span>
                  ) : null}
                </div>
                <svg className={styles.spark} style={{ height: '30px' }} viewBox="0 0 248 30" preserveAspectRatio="none" aria-hidden="true">
                  {data.hourlyUsage.hours.map((b, i, arr) => {
                    const maxV = Math.max(0.0001, ...arr.map((x) => x.used))
                    const bw = Math.max(1, (248 - 2 * (arr.length - 1)) / arr.length)
                    const bh = b.used > 0 ? Math.max(2, (b.used / maxV) * 26) : 1
                    const isPeak = Boolean(data.hourlyUsage?.peak && data.hourlyUsage.peak.label === b.label && b.used > 0)
                    return (
                      <rect
                        key={i}
                        x={(i * (bw + 2)).toFixed(1)}
                        y={(28 - bh).toFixed(1)}
                        width={bw.toFixed(1)}
                        height={bh.toFixed(1)}
                        rx={1.5}
                        fill={b.used > 0 ? creditColor : 'var(--dsw-alias-border-l2)'}
                        opacity={isPeak ? 0.95 : (b.used > 0 ? 0.45 : 0.6)}
                      />
                    )
                  })}
                </svg>
              </div>
            ) : null}
          </>
        ) : token ? (
          <>
            <div className={styles.popHead}>
              <span className={styles.dot} style={{ background: tokenColor }} />
              <span>WorkBuddy 24h 窗口 · token</span>
            </div>
            <div className={styles.popBig}>
              <span className={styles.popNum}>{token.display || `${fmtBig(token.amount)} / ${fmtBig(token.limit)}`}</span>
              <span className={styles.popSub} style={{ marginLeft: 'auto', color: tokenColor }}>
                剩余 {isNum(tokenRem) ? `${Math.round(tokenRem)}%` : '—'}
              </span>
            </div>
            <div className={styles.popTrack}>
              <div className={styles.fill} style={{ width: `${tokenRem ?? 0}%`, background: tokenColor }} />
            </div>
            {token.resetsAt && (
              <div className={styles.popKv}>
                <span className={styles.popK}>窗口重置</span>
                <span className={styles.popV}>{fmtDate(token.resetsAt)}</span>
              </div>
            )}
          </>
        ) : null}
        <div className={styles.popFoot}>
          <span className={styles.popK}>更新 {fmtDate(data.readAt || data.fetchedAt)}</span>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnSm}`}
            disabled={busy}
            onClick={() => readRef.current()}
          >
            {busy ? '刷新中…' : '刷新'}
          </button>
        </div>
      </div>
    )
    popover = typeof document !== 'undefined' && typeof ReactDOM?.createPortal === 'function'
      ? ReactDOM.createPortal(popEl, document.body)
      : popEl
  }

  return (
    <div className={styles.badges}>
      {badges}
      {popover}
    </div>
  )
}
