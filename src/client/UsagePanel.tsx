import React from 'react'
import type { AccountQuotaSnapshot, AccountRealm, HourlyUsageSummary, PanelResponse, UsageSnapshot } from '../shared/types.js'
import styles from './styles.module.css'

const API_BASE = '/api/dsh-buddy-x'
const BLUE = '#3b82f6'

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : null
}

function colorFor(rem: number | null): string {
  if (rem === null) return '#9aa0a6'
  if (rem > 50) return '#2f9e63'
  if (rem > 20) return '#e0a029'
  return '#e5484d'
}

function Switch(props: {
  checked: boolean
  disabled?: boolean
  title?: string
  onChange: () => void
}): React.ReactElement {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={props.checked}
      disabled={props.disabled}
      title={props.title}
      className={`${styles.switch} ${props.checked ? styles.switchOn : ''}`}
      onClick={props.disabled ? undefined : props.onChange}
    />
  )
}

function HourlyBars(props: { hourly: HourlyUsageSummary; color: string }): React.ReactElement | null {
  const rows = props.hourly?.hours || []
  if (rows.length === 0) return null
  const w = 262
  const h = 44
  const pad = 2
  const gap = 3
  const bw = Math.max(1, (w - pad * 2 - gap * (rows.length - 1)) / rows.length)
  const maxV = Math.max(0.0001, ...rows.map((r) => r.used))
  const peak = props.hourly.peak
  return (
    <div className={styles.barsWrap}>
      <div className={styles.row}>
        <span className={styles.sub}>近 {rows.length} 小时消耗趋势</span>
        {peak ? (
          <span className={styles.sub} style={{ color: props.color }}>
            峰值 {peak.label} · {peak.used}
          </span>
        ) : (
          <span className={styles.sub}>暂无增量</span>
        )}
      </div>
      <svg className={styles.spark} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
        {rows.map((r, i) => {
          const bh = r.used > 0 ? Math.max(2, (r.used / maxV) * (h - pad * 2)) : 1
          const x = pad + i * (bw + gap)
          const y = h - pad - bh
          const isPeak = Boolean(peak && peak.label === r.label && r.used > 0)
          return (
            <rect
              key={i}
              x={x.toFixed(1)}
              y={y.toFixed(1)}
              width={bw.toFixed(1)}
              height={bh.toFixed(1)}
              rx={1.5}
              fill={r.used > 0 ? props.color : 'var(--dsw-alias-border-l2)'}
              opacity={isPeak ? 0.95 : (r.used > 0 ? 0.45 : 0.6)}
            />
          )
        })}
      </svg>
      <div className={styles.axis}>
        <span>{rows[0].label}</span>
        <span>{rows[rows.length - 1].label}</span>
      </div>
    </div>
  )
}

function MetricCard(props: {
  label: string
  value: string
  sub?: string
  pct: number | null
  pctText?: string
  color: string
  rows?: Array<[string, string]>
  footer?: React.ReactNode
}): React.ReactElement {
  const width = Math.max(0, Math.min(100, props.pct ?? 0))
  return (
    <div className={styles.card}>
      <div className={styles.row}>
        <span className={styles.label}>{props.label}</span>
        <span className={styles.pct} style={{ color: props.color }}>{props.pctText || ''}</span>
      </div>
      <div className={styles.rowBaseline}>
        <span className={styles.big}>{props.value}</span>
        {props.sub ? <span className={styles.sub}>{props.sub}</span> : null}
      </div>
      <div className={styles.track}>
        <div className={styles.fill} style={{ width: `${width}%`, background: props.color }} />
      </div>
      {(props.rows || []).map(([k, v], i) => (
        <div key={i} className={styles.row}>
          <span className={styles.label}>{k}</span>
          <span className={styles.val}>{v}</span>
        </div>
      ))}
      {props.footer}
    </div>
  )
}

export function UsagePanel(): React.ReactElement {
  const [snap, setSnap] = React.useState<UsageSnapshot | null>(null)
  const [panel, setPanel] = React.useState<PanelResponse | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [checkinBusy, setCheckinBusy] = React.useState(false)
  const [msg, setMsg] = React.useState<{ text: string; kind: 'ok' | 'err' } | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null)
  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [editingName, setEditingName] = React.useState('')
  const pollTimerRef = React.useRef<ReturnType<typeof setInterval> | null>(null)

  const loadAll = React.useCallback(async (manual = false) => {
    if (manual) setBusy(true)
    try {
      const q = manual ? '?force=1' : ''
      const [sRes, pRes] = await Promise.all([
        fetch(`${API_BASE}/snapshot${q}`, { headers: { accept: 'application/json' } }).then((r) => r.json()),
        fetch(`${API_BASE}/panel${q}`, { headers: { accept: 'application/json' } }).then((r) => r.json()),
      ])
      setSnap(sRes as UsageSnapshot)
      setPanel(pRes as PanelResponse)
    } catch {
      if (manual) setMsg({ text: '读取状态失败，请稍后重试', kind: 'err' })
    } finally {
      if (manual) setBusy(false)
    }
  }, [])

  React.useEffect(() => {
    void loadAll(false)
    const timer = setInterval(() => { void loadAll(false) }, 120000)
    return () => {
      clearInterval(timer)
      if (pollTimerRef.current) clearInterval(pollTimerRef.current)
    }
  }, [loadAll])

  const postPanel = async (body: Record<string, unknown>, okText?: string) => {
    try {
      const r = await fetch(`${API_BASE}/panel`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
      const j = (await r.json()) as PanelResponse
      if (j.ok) {
        setPanel(j)
        setMsg(okText ? { text: okText, kind: 'ok' } : null)
        void loadAll(false)
      } else {
        setMsg({ text: j.error === 'magpie-not-detected' ? '未检测到本机 Magpie，无法开启' : (j.error || '操作失败'), kind: 'err' })
      }
    } catch {
      setMsg({ text: '请求失败，请检查 DSH 服务状态', kind: 'err' })
    }
  }

  const handleCheckinNow = async () => {
    setCheckinBusy(true)
    try {
      await postPanel({ checkinNow: true }, '已完成签到检查')
    } finally {
      setCheckinBusy(false)
    }
  }

  const handleRenameAccount = async (id: string) => {
    const nextName = editingName.trim()
    if (!nextName) {
      setMsg({ text: '备注名不能为空', kind: 'err' })
      return
    }
    try {
      const r = await fetch(`${API_BASE}/accounts`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id, name: nextName }),
      })
      const j = (await r.json()) as PanelResponse
      if (j.ok) {
        setPanel(j)
        setEditingId(null)
        setEditingName('')
        setMsg({ text: `已重命名为：${nextName}`, kind: 'ok' })
        void loadAll(false)
      } else {
        setMsg({ text: j.error || '重命名失败', kind: 'err' })
      }
    } catch {
      setMsg({ text: '重命名请求失败', kind: 'err' })
    }
  }

  const handleDeleteAccount = async (id: string, name: string) => {
    try {
      const r = await fetch(`${API_BASE}/accounts`, {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id }),
      })
      const j = (await r.json()) as PanelResponse
      if (j.ok) {
        setPanel(j)
        setConfirmDeleteId(null)
        setMsg({ text: `已移除账号：${name}`, kind: 'ok' })
        void loadAll(false)
      } else {
        setMsg({ text: j.error || '移除失败', kind: 'err' })
      }
    } catch {
      setMsg({ text: '移除账号请求失败', kind: 'err' })
    }
  }

  const addAccountFlow = async (realm: AccountRealm = 'cn') => {
    const label = realm === 'global' ? '国际版' : '国内版'
    setMsg({ text: `正在发起${label}浏览器登录…`, kind: 'ok' })
    try {
      const start = await fetch(`${API_BASE}/login/start`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ realm }),
      }).then((x) => x.json())
      if (!start?.ok) {
        setMsg({ text: `发起登录失败：${start?.error || ''}`, kind: 'err' })
        return
      }
      try { window.open(start.url, '_blank') } catch {}
      setMsg({ text: `已打开 WorkBuddy ${label}登录页，请完成登录…`, kind: 'ok' })
      if (pollTimerRef.current) clearInterval(pollTimerRef.current)
      const t0 = Date.now()
      pollTimerRef.current = setInterval(async () => {
        if (Date.now() - t0 > 300000) {
          if (pollTimerRef.current) clearInterval(pollTimerRef.current)
          setMsg({ text: '登录超时，请重试', kind: 'err' })
          return
        }
        try {
          const p = await fetch(`${API_BASE}/login/poll`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ state: start.state, realm }),
          }).then((x) => x.json())
          if (p.ok && p.status === 'done') {
            if (pollTimerRef.current) clearInterval(pollTimerRef.current)
            setPanel(p as PanelResponse)
            setMsg({ text: `已添加账号：${p.account?.name || 'WorkBuddy'}`, kind: 'ok' })
            void loadAll(false)
          } else if (!p.ok) {
            if (pollTimerRef.current) clearInterval(pollTimerRef.current)
            setMsg({ text: `登录失败：${p.error || p.status || ''}`, kind: 'err' })
          }
        } catch {}
      }, 2000)
    } catch {
      setMsg({ text: '发起登录失败', kind: 'err' })
    }
  }

  const showPool = panel?.mode !== 'single' && Boolean(snap?.totalCredits) && (snap?.healthyAccounts || 0) > 1
  const mainCredit = showPool ? snap!.totalCredits! : (snap?.credits || null)
  const mainLabel = showPool
    ? `积分总池（${snap?.healthyAccounts}/${snap?.totalAccounts} 个有效账号）`
    : '积分总量（官方账单）'
  const tk = snap?.token || null
  const remC = mainCredit ? num(mainCredit.remainingPercent) : null
  const remT = tk ? num(tk.remainingPercent) : null
  const detected = Boolean(panel?.magpie?.detected)
  const viaMagpie = Boolean(panel?.viaMagpie)
  const ci = panel?.checkin
  const env = panel?.env

  const quotaById = new Map<string, AccountQuotaSnapshot>()
  for (const item of snap?.accounts || []) quotaById.set(item.id, item)

  return (
    <div className={styles.panel}>
      <div className={styles.head}>
        <div className={styles.title}>
          <span>WorkBuddy 用量</span>
        </div>
        <button type="button" className={styles.btn} disabled={busy} onClick={() => void loadAll(true)}>
          {busy ? '刷新中…' : '刷新'}
        </button>
      </div>

      <MetricCard
        label={mainLabel}
        value={mainCredit && typeof mainCredit.remaining === 'number' ? String(Math.round(mainCredit.remaining)) : '—'}
        sub={showPool ? '总剩余积分' : '剩余积分'}
        pct={remC}
        pctText={remC !== null ? `${Math.round(remC)}%` : ''}
        color={colorFor(remC)}
        rows={[
          [showPool ? '总已用 / 总额度' : '已用 / 额度', mainCredit?.display || '—'],
          ...(typeof snap?.todayUsed?.used === 'number' ? [['今日已用', `${snap.todayUsed.used} 积分`] as [string, string]] : []),
          ...(mainCredit?.resetsAt ? [['重置', new Date(mainCredit.resetsAt).toLocaleString()] as [string, string]] : []),
        ]}
        footer={snap?.hourlyUsage?.hours?.length ? <HourlyBars hourly={snap.hourlyUsage} color={colorFor(remC)} /> : undefined}
      />

      {snap?.capApplies !== false && (
        <MetricCard
          label="24h token 窗口（本机估算）"
          value={tk?.display || '—'}
          sub={tk?.pinned ? '已被 429 钉满' : ''}
          pct={remT}
          pctText={remT !== null ? `剩余 ${Math.round(remT)}%` : ''}
          color={BLUE}
          rows={tk?.resetsAt ? [['窗口重置', new Date(tk.resetsAt).toLocaleString()]] : []}
        />
      )}

      {/* 多账号管理 */}
      <div className={styles.card}>
        <div className={styles.row}>
          <span className={styles.cardTitle}>账号 · {panel ? panel.accounts.length : 0} 个</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div className={styles.seg}>
              <button
                type="button"
                className={`${styles.segBtn} ${panel?.mode === 'roundrobin' || !panel?.mode ? styles.segBtnOn : ''}`}
                onClick={() => void postPanel({ mode: 'roundrobin' }, '已切换为多账号轮询')}
              >
                轮询
              </button>
              <button
                type="button"
                className={`${styles.segBtn} ${panel?.mode === 'most-credits' ? styles.segBtnOn : ''}`}
                onClick={() => void postPanel({ mode: 'most-credits' }, '已切换为余量优先')}
              >
                余量优先
              </button>
              <button
                type="button"
                className={`${styles.segBtn} ${panel?.mode === 'single' ? styles.segBtnOn : ''}`}
                onClick={() => void postPanel({ mode: 'single' }, '已切换为固定单账号')}
              >
                单账号
              </button>
            </div>
            <button type="button" className={`${styles.btn} ${styles.btnSm}`} onClick={() => void addAccountFlow('cn')}>
              ＋ 国内版
            </button>
            <button type="button" className={`${styles.btn} ${styles.btnSm}`} onClick={() => void addAccountFlow('global')}>
              ＋ 国际版
            </button>
          </div>
        </div>

        <div className={styles.sub} style={{ marginTop: 4 }}>
          同 IP 单号粘性保护已开启：优先复用当前主力号，仅限流/耗尽/失效时自动切号
        </div>

        <div className={styles.acctList}>
          {(panel?.accounts || []).map((a) => {
            const q = quotaById.get(a.id)
            const isActive = panel?.active === a.id
            const isAuthExpired = Boolean(q?.authExpired || a.health?.authExpired)
            const cooldownUntil = typeof a.health?.cooldownUntil === 'number' ? a.health.cooldownUntil : 0
            const cooldownLeftMin = cooldownUntil > Date.now() ? Math.ceil((cooldownUntil - Date.now()) / 60000) : 0
            const dotClass = (a.isExpired || isAuthExpired)
              ? styles.dotErr
              : (cooldownLeftMin > 0 || (q && !q.ok) ? styles.dotWarn : styles.dot)
            const remPct = q?.ok ? num(q.credits?.remainingPercent) : null
            const remText = isAuthExpired
              ? '登录已失效'
              : (q?.ok && typeof q.credits?.remaining === 'number'
                  ? (q.credits.limit ? `余 ${Math.round(q.credits.remaining)} / ${Math.round(q.credits.limit)}` : `余 ${Math.round(q.credits.remaining)}`)
                  : (q && !q.ok ? '查询失败' : (a.isExpired ? '需刷新' : '已登录')))
            const isEditing = editingId === a.id
            return (
              <div key={a.id} className={styles.acct}>
                <div className={styles.acctMain}>
                  <div className={styles.acctInfo}>
                    <span className={`${styles.dot} ${dotClass}`} />
                    {isEditing ? (
                      <input
                        type="text"
                        className={styles.renameInput}
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleRenameAccount(a.id)
                          if (e.key === 'Escape') { setEditingId(null); setEditingName('') }
                        }}
                        autoFocus
                      />
                    ) : (
                      <span className={styles.acctName}>{a.name || a.uid || a.id}</span>
                    )}
                    <span className={`${styles.chip} ${a.realm === 'global' ? styles.chipGlobal : ''}`}>
                      {a.realm === 'global' ? 'Global' : 'CN'}
                    </span>
                    {q?.ok && q.plan ? <span className={styles.chip}>{q.plan}</span> : null}
                    {isActive ? <span className={`${styles.chip} ${styles.chipOk}`}>当前</span> : null}
                    {cooldownLeftMin > 0 ? (
                      <span
                        className={`${styles.chip} ${styles.chipWarn}`}
                        title={`限流/风控冷却至 ${new Date(cooldownUntil).toLocaleTimeString()}`}
                      >
                        冷却 · 剩 {cooldownLeftMin} 分
                      </span>
                    ) : null}
                  </div>
                  {remPct !== null && (
                    <div className={styles.miniTrack}>
                      <div className={styles.miniFill} style={{ width: `${Math.max(0, Math.min(100, remPct))}%`, background: colorFor(remPct) }} />
                    </div>
                  )}
                </div>
                <div className={styles.acctActions}>
                  {isEditing ? (
                    <>
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnSm}`}
                        onClick={() => void handleRenameAccount(a.id)}
                      >
                        保存
                      </button>
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnSm}`}
                        onClick={() => { setEditingId(null); setEditingName('') }}
                      >
                        取消
                      </button>
                    </>
                  ) : (
                    <>
                      {isAuthExpired ? (
                        <span className={`${styles.chip} ${styles.chipErr}`} title={q?.error || '登录凭证已失效，请重新登录'}>
                          {remText}
                        </span>
                      ) : (
                        <span className={styles.sub} title={q && !q.ok ? q.error : undefined}>
                          {remText}
                        </span>
                      )}
                      {isAuthExpired && (
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnSm}`}
                          onClick={() => void addAccountFlow(a.realm === 'global' ? 'global' : 'cn')}
                        >
                          重登
                        </button>
                      )}
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnSm}`}
                        onClick={() => { setEditingId(a.id); setEditingName(a.name || '') }}
                      >
                        改名
                      </button>
                      {!isActive && (
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnSm}`}
                          onClick={() => void postPanel({ active: a.id }, `已设为当前账号：${a.name}`)}
                        >
                          设为当前
                        </button>
                      )}
                      {confirmDeleteId === a.id ? (
                        <>
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnSm} ${styles.btnDanger}`}
                            onClick={() => void handleDeleteAccount(a.id, a.name)}
                          >
                            确认移除
                          </button>
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnSm}`}
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            取消
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnSm}`}
                          onClick={() => setConfirmDeleteId(a.id)}
                        >
                          移除
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            )
          })}
          {panel && panel.accounts.length === 0 && (
            <div className={styles.label}>暂无账号，点击右上角「＋ 国内版 / ＋ 国际版」完成登录</div>
          )}
        </div>
      </div>

      {/* 每日自动签到 */}
      <div className={styles.card}>
        <div className={styles.row}>
          <div>
            <div className={styles.cardTitle}>每日自动签到</div>
            <div className={styles.sub}>每天自动领取 WorkBuddy 签到积分</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnSm}`}
              disabled={checkinBusy || !panel?.accounts?.length}
              onClick={() => void handleCheckinNow()}
            >
              {checkinBusy ? '签到中…' : '立即签到'}
            </button>
            <Switch
              checked={Boolean(ci?.enabled)}
              onChange={() => void postPanel({ autoCheckin: !ci?.enabled })}
            />
          </div>
        </div>
        {(ci?.summary || ci?.status) && (
          <div className={styles.chips}>
            {ci.summary ? (
              <span className={`${styles.chip} ${ci.summary.checkedIn === ci.summary.total && ci.summary.total > 0 ? styles.chipOk : styles.chipWarn}`}>
                今日已签 {ci.summary.checkedIn}/{ci.summary.total}
              </span>
            ) : ci.status ? (
              <span className={`${styles.chip} ${ci.status.today_checked_in ? styles.chipOk : styles.chipWarn}`}>
                {ci.status.today_checked_in ? '今日已签到' : '今日未签到'}
              </span>
            ) : null}
            {ci.status ? <span className={styles.chip}>连续 {ci.status.streak_days || 0} 天</span> : null}
            {ci.status ? <span className={styles.chip}>+{ci.status.daily_credit || 0} 积分/天</span> : null}
          </div>
        )}
        {ci?.accounts && ci.accounts.length > 0 && (
          <div className={styles.chips}>
            {ci.accounts.map((it) => (
              <span
                key={it.id}
                className={`${styles.chip} ${
                  !it.ok ? styles.chipErr : (it.checkedIn ? styles.chipOk : styles.chipWarn)
                }`}
                title={!it.ok ? it.error : `连续 ${it.streakDays || 0} 天 · +${it.dailyCredit || 0}/天`}
              >
                {it.name} · {!it.ok ? '查询失败' : (it.checkedIn ? `已签 (${it.streakDays || 0}天)` : '未签')}
              </span>
            ))}
          </div>
        )}
        {ci?.last?.results && ci.last.results.length > 0 && (
          <div className={styles.chips}>
            <span className={styles.chip}>最近 {new Date(ci.last.at).toLocaleTimeString()}</span>
            {ci.last.results.map((r, i) => (
              <span
                key={i}
                className={`${styles.chip} ${
                  r.status === 'claimed'
                    ? styles.chipOk
                    : (r.status === 'error' || r.status === 'failed' ? styles.chipWarn : '')
                }`}
                title={r.msg || undefined}
              >
                {r.name} · {r.status === 'claimed' ? '已领取' : r.status === 'already' ? '已签到' : r.status === 'failed' ? '未成功' : '出错'}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Magpie 接入 */}
      <div className={styles.card}>
        <div className={styles.row}>
          <div>
            <div className={styles.cardTitle}>Magpie 接入</div>
            <div className={styles.sub}>
              {detected
                ? (viaMagpie ? '模型与数据均走本机 Magpie 网关' : '直连 copilot.tencent.com（不走 Magpie）')
                : '未检测到本机 Magpie（127.0.0.1:3425）'}
            </div>
          </div>
          <Switch
            checked={viaMagpie}
            disabled={!detected}
            title={detected ? '切换是否走 Magpie' : '未检测到 Magpie'}
            onChange={() => void postPanel({ viaMagpie: !viaMagpie })}
          />
        </div>
        {!detected && panel?.magpie?.url && (
          <div className={styles.row}>
            <span className={styles.sub}>安装并启动 Magpie 后此开关自动可用</span>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnSm}`}
              onClick={() => window.open(panel.magpie.url, '_blank')}
            >
              安装 Magpie
            </button>
          </div>
        )}
      </div>

      {/* Capability-first 环境与能力自检 */}
      {env && (
        <div className={styles.card}>
          <div className={styles.row}>
            <div>
              <div className={styles.cardTitle}>环境与能力自检</div>
              <div className={styles.sub}>
                DSH {env.dsh || '未知'} · {env.pluginName} {env.plugin}
              </div>
            </div>
            <span className={`${styles.chip} ${env.compatible ? styles.chipOk : styles.chipErr}`}>
              {env.compatible ? '兼容正常' : '缺少关键接口'}
            </span>
          </div>
          <div className={styles.chips}>
            {env.capabilities.items.map((it) => (
              <span
                key={it.name}
                className={`${styles.chip} ${it.ok ? styles.chipOk : (it.required ? styles.chipErr : styles.chipWarn)}`}
              >
                {it.ok ? '✓' : '✗'} {it.name}
              </span>
            ))}
          </div>
        </div>
      )}

      {msg && (
        <div className={msg.kind === 'err' ? styles.msgErr : styles.msgOk}>{msg.text}</div>
      )}
      <div className={styles.note}>
        配置与凭证目录：~/.config/dsh-buddy-x/（首次自动从旧版只读迁移）· 命令行登录：node lib/cli/login.js 备注名
      </div>
    </div>
  )
}
