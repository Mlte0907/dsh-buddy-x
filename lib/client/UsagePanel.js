import React from 'react';
import styles from './styles.module.css';
const API_BASE = '/api/dsh-buddy-x';
const BLUE = '#3b82f6';
function num(v) {
    return typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : null;
}
function colorFor(rem) {
    if (rem === null)
        return '#9aa0a6';
    if (rem > 50)
        return '#2f9e63';
    if (rem > 20)
        return '#e0a029';
    return '#e5484d';
}
function Switch(props) {
    return (React.createElement("button", { type: "button", role: "switch", "aria-checked": props.checked, disabled: props.disabled, title: props.title, className: `${styles.switch} ${props.checked ? styles.switchOn : ''}`, onClick: props.disabled ? undefined : props.onChange }));
}
function HourlyBars(props) {
    const rows = props.hourly?.hours || [];
    if (rows.length === 0)
        return null;
    const w = 262;
    const h = 44;
    const pad = 2;
    const gap = 3;
    const bw = Math.max(1, (w - pad * 2 - gap * (rows.length - 1)) / rows.length);
    const maxV = Math.max(0.0001, ...rows.map((r) => r.used));
    const peak = props.hourly.peak;
    return (React.createElement("div", { className: styles.barsWrap },
        React.createElement("div", { className: styles.row },
            React.createElement("span", { className: styles.sub },
                "\u8FD1 ",
                rows.length,
                " \u5C0F\u65F6\u6D88\u8017\u8D8B\u52BF"),
            peak ? (React.createElement("span", { className: styles.sub, style: { color: props.color } },
                "\u5CF0\u503C ",
                peak.label,
                " \u00B7 ",
                peak.used)) : (React.createElement("span", { className: styles.sub }, "\u6682\u65E0\u589E\u91CF"))),
        React.createElement("svg", { className: styles.spark, viewBox: `0 0 ${w} ${h}`, preserveAspectRatio: "none", "aria-hidden": "true" }, rows.map((r, i) => {
            const bh = r.used > 0 ? Math.max(2, (r.used / maxV) * (h - pad * 2)) : 1;
            const x = pad + i * (bw + gap);
            const y = h - pad - bh;
            const isPeak = Boolean(peak && peak.label === r.label && r.used > 0);
            return (React.createElement("rect", { key: i, x: x.toFixed(1), y: y.toFixed(1), width: bw.toFixed(1), height: bh.toFixed(1), rx: 1.5, fill: r.used > 0 ? props.color : 'var(--dsw-alias-border-l2)', opacity: isPeak ? 0.95 : (r.used > 0 ? 0.45 : 0.6) }));
        })),
        React.createElement("div", { className: styles.axis },
            React.createElement("span", null, rows[0].label),
            React.createElement("span", null, rows[rows.length - 1].label))));
}
function MetricCard(props) {
    const width = Math.max(0, Math.min(100, props.pct ?? 0));
    return (React.createElement("div", { className: styles.card },
        React.createElement("div", { className: styles.row },
            React.createElement("span", { className: styles.label }, props.label),
            React.createElement("span", { className: styles.pct, style: { color: props.color } }, props.pctText || '')),
        React.createElement("div", { className: styles.rowBaseline },
            React.createElement("span", { className: styles.big }, props.value),
            props.sub ? React.createElement("span", { className: styles.sub }, props.sub) : null),
        React.createElement("div", { className: styles.track },
            React.createElement("div", { className: styles.fill, style: { width: `${width}%`, background: props.color } })),
        (props.rows || []).map(([k, v], i) => (React.createElement("div", { key: i, className: styles.row },
            React.createElement("span", { className: styles.label }, k),
            React.createElement("span", { className: styles.val }, v)))),
        props.footer));
}
export function UsagePanel() {
    const [snap, setSnap] = React.useState(null);
    const [panel, setPanel] = React.useState(null);
    const [busy, setBusy] = React.useState(false);
    const [checkinBusy, setCheckinBusy] = React.useState(false);
    const [msg, setMsg] = React.useState(null);
    const [confirmDeleteId, setConfirmDeleteId] = React.useState(null);
    const [editingId, setEditingId] = React.useState(null);
    const [editingName, setEditingName] = React.useState('');
    const pollTimerRef = React.useRef(null);
    const loadAll = React.useCallback(async (manual = false) => {
        if (manual)
            setBusy(true);
        try {
            const q = manual ? '?force=1' : '';
            const [sRes, pRes] = await Promise.all([
                fetch(`${API_BASE}/snapshot${q}`, { headers: { accept: 'application/json' } }).then((r) => r.json()),
                fetch(`${API_BASE}/panel${q}`, { headers: { accept: 'application/json' } }).then((r) => r.json()),
            ]);
            setSnap(sRes);
            setPanel(pRes);
        }
        catch {
            if (manual)
                setMsg({ text: '读取状态失败，请稍后重试', kind: 'err' });
        }
        finally {
            if (manual)
                setBusy(false);
        }
    }, []);
    React.useEffect(() => {
        void loadAll(false);
        const timer = setInterval(() => { void loadAll(false); }, 120000);
        return () => {
            clearInterval(timer);
            if (pollTimerRef.current)
                clearInterval(pollTimerRef.current);
        };
    }, [loadAll]);
    const postPanel = async (body, okText) => {
        try {
            const r = await fetch(`${API_BASE}/panel`, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify(body),
            });
            const j = (await r.json());
            if (j.ok) {
                setPanel(j);
                setMsg(okText ? { text: okText, kind: 'ok' } : null);
                void loadAll(false);
            }
            else {
                setMsg({ text: j.error === 'magpie-not-detected' ? '未检测到本机 Magpie，无法开启' : (j.error || '操作失败'), kind: 'err' });
            }
        }
        catch {
            setMsg({ text: '请求失败，请检查 DSH 服务状态', kind: 'err' });
        }
    };
    const handleCheckinNow = async () => {
        setCheckinBusy(true);
        try {
            await postPanel({ checkinNow: true }, '已完成签到检查');
        }
        finally {
            setCheckinBusy(false);
        }
    };
    const handleRenameAccount = async (id) => {
        const nextName = editingName.trim();
        if (!nextName) {
            setMsg({ text: '备注名不能为空', kind: 'err' });
            return;
        }
        try {
            const r = await fetch(`${API_BASE}/accounts`, {
                method: 'PATCH',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ id, name: nextName }),
            });
            const j = (await r.json());
            if (j.ok) {
                setPanel(j);
                setEditingId(null);
                setEditingName('');
                setMsg({ text: `已重命名为：${nextName}`, kind: 'ok' });
                void loadAll(false);
            }
            else {
                setMsg({ text: j.error || '重命名失败', kind: 'err' });
            }
        }
        catch {
            setMsg({ text: '重命名请求失败', kind: 'err' });
        }
    };
    const handleDeleteAccount = async (id, name) => {
        try {
            const r = await fetch(`${API_BASE}/accounts`, {
                method: 'DELETE',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ id }),
            });
            const j = (await r.json());
            if (j.ok) {
                setPanel(j);
                setConfirmDeleteId(null);
                setMsg({ text: `已移除账号：${name}`, kind: 'ok' });
                void loadAll(false);
            }
            else {
                setMsg({ text: j.error || '移除失败', kind: 'err' });
            }
        }
        catch {
            setMsg({ text: '移除账号请求失败', kind: 'err' });
        }
    };
    const addAccountFlow = async (realm = 'cn') => {
        const label = realm === 'global' ? '国际版' : '国内版';
        setMsg({ text: `正在发起${label}浏览器登录…`, kind: 'ok' });
        try {
            const start = await fetch(`${API_BASE}/login/start`, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ realm }),
            }).then((x) => x.json());
            if (!start?.ok) {
                setMsg({ text: `发起登录失败：${start?.error || ''}`, kind: 'err' });
                return;
            }
            try {
                window.open(start.url, '_blank');
            }
            catch { }
            setMsg({ text: `已打开 WorkBuddy ${label}登录页，请完成登录…`, kind: 'ok' });
            if (pollTimerRef.current)
                clearInterval(pollTimerRef.current);
            const t0 = Date.now();
            pollTimerRef.current = setInterval(async () => {
                if (Date.now() - t0 > 300000) {
                    if (pollTimerRef.current)
                        clearInterval(pollTimerRef.current);
                    setMsg({ text: '登录超时，请重试', kind: 'err' });
                    return;
                }
                try {
                    const p = await fetch(`${API_BASE}/login/poll`, {
                        method: 'POST',
                        headers: { 'content-type': 'application/json' },
                        body: JSON.stringify({ state: start.state, realm }),
                    }).then((x) => x.json());
                    if (p.ok && p.status === 'done') {
                        if (pollTimerRef.current)
                            clearInterval(pollTimerRef.current);
                        setPanel(p);
                        setMsg({ text: `已添加账号：${p.account?.name || 'WorkBuddy'}`, kind: 'ok' });
                        void loadAll(false);
                    }
                    else if (!p.ok) {
                        if (pollTimerRef.current)
                            clearInterval(pollTimerRef.current);
                        setMsg({ text: `登录失败：${p.error || p.status || ''}`, kind: 'err' });
                    }
                }
                catch { }
            }, 2000);
        }
        catch {
            setMsg({ text: '发起登录失败', kind: 'err' });
        }
    };
    const showPool = panel?.mode !== 'single' && Boolean(snap?.totalCredits) && (snap?.healthyAccounts || 0) > 1;
    const mainCredit = showPool ? snap.totalCredits : (snap?.credits || null);
    const mainLabel = showPool
        ? `积分总池（${snap?.healthyAccounts}/${snap?.totalAccounts} 个有效账号）`
        : '积分总量（官方账单）';
    const tk = snap?.token || null;
    const remC = mainCredit ? num(mainCredit.remainingPercent) : null;
    const remT = tk ? num(tk.remainingPercent) : null;
    const detected = Boolean(panel?.magpie?.detected);
    const viaMagpie = Boolean(panel?.viaMagpie);
    const ci = panel?.checkin;
    const env = panel?.env;
    const quotaById = new Map();
    for (const item of snap?.accounts || [])
        quotaById.set(item.id, item);
    return (React.createElement("div", { className: styles.panel },
        React.createElement("div", { className: styles.head },
            React.createElement("div", { className: styles.title },
                React.createElement("span", null, "WorkBuddy \u7528\u91CF")),
            React.createElement("button", { type: "button", className: styles.btn, disabled: busy, onClick: () => void loadAll(true) }, busy ? '刷新中…' : '刷新')),
        React.createElement(MetricCard, { label: mainLabel, value: mainCredit && typeof mainCredit.remaining === 'number' ? String(Math.round(mainCredit.remaining)) : '—', sub: showPool ? '总剩余积分' : '剩余积分', pct: remC, pctText: remC !== null ? `${Math.round(remC)}%` : '', color: colorFor(remC), rows: [
                [showPool ? '总已用 / 总额度' : '已用 / 额度', mainCredit?.display || '—'],
                ...(typeof snap?.todayUsed?.used === 'number' ? [['今日已用', `${snap.todayUsed.used} 积分`]] : []),
                ...(mainCredit?.resetsAt ? [['重置', new Date(mainCredit.resetsAt).toLocaleString()]] : []),
            ], footer: snap?.hourlyUsage?.hours?.length ? React.createElement(HourlyBars, { hourly: snap.hourlyUsage, color: colorFor(remC) }) : undefined }),
        snap?.capApplies !== false && (React.createElement(MetricCard, { label: "24h token \u7A97\u53E3\uFF08\u672C\u673A\u4F30\u7B97\uFF09", value: tk?.display || '—', sub: tk?.pinned ? '已被 429 钉满' : '', pct: remT, pctText: remT !== null ? `剩余 ${Math.round(remT)}%` : '', color: BLUE, rows: tk?.resetsAt ? [['窗口重置', new Date(tk.resetsAt).toLocaleString()]] : [] })),
        React.createElement("div", { className: styles.card },
            React.createElement("div", { className: styles.row },
                React.createElement("span", { className: styles.cardTitle },
                    "\u8D26\u53F7 \u00B7 ",
                    panel ? panel.accounts.length : 0,
                    " \u4E2A"),
                React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                    React.createElement("div", { className: styles.seg },
                        React.createElement("button", { type: "button", className: `${styles.segBtn} ${panel?.mode === 'roundrobin' || !panel?.mode ? styles.segBtnOn : ''}`, onClick: () => void postPanel({ mode: 'roundrobin' }, '已切换为多账号轮询') }, "\u8F6E\u8BE2"),
                        React.createElement("button", { type: "button", className: `${styles.segBtn} ${panel?.mode === 'most-credits' ? styles.segBtnOn : ''}`, onClick: () => void postPanel({ mode: 'most-credits' }, '已切换为余量优先') }, "\u4F59\u91CF\u4F18\u5148"),
                        React.createElement("button", { type: "button", className: `${styles.segBtn} ${panel?.mode === 'single' ? styles.segBtnOn : ''}`, onClick: () => void postPanel({ mode: 'single' }, '已切换为固定单账号') }, "\u5355\u8D26\u53F7")),
                    React.createElement("button", { type: "button", className: `${styles.btn} ${styles.btnSm}`, onClick: () => void addAccountFlow('cn') }, "\uFF0B \u56FD\u5185\u7248"),
                    React.createElement("button", { type: "button", className: `${styles.btn} ${styles.btnSm}`, onClick: () => void addAccountFlow('global') }, "\uFF0B \u56FD\u9645\u7248"))),
            React.createElement("div", { className: styles.sub, style: { marginTop: 4 } }, "\u540C IP \u5355\u53F7\u7C98\u6027\u4FDD\u62A4\u5DF2\u5F00\u542F\uFF1A\u4F18\u5148\u590D\u7528\u5F53\u524D\u4E3B\u529B\u53F7\uFF0C\u4EC5\u9650\u6D41/\u8017\u5C3D/\u5931\u6548\u65F6\u81EA\u52A8\u5207\u53F7"),
            React.createElement("div", { className: styles.acctList },
                (panel?.accounts || []).map((a) => {
                    const q = quotaById.get(a.id);
                    const isActive = panel?.active === a.id;
                    const isAuthExpired = Boolean(q?.authExpired || a.health?.authExpired);
                    const cooldownUntil = typeof a.health?.cooldownUntil === 'number' ? a.health.cooldownUntil : 0;
                    const cooldownLeftMin = cooldownUntil > Date.now() ? Math.ceil((cooldownUntil - Date.now()) / 60000) : 0;
                    const dotClass = (a.isExpired || isAuthExpired)
                        ? styles.dotErr
                        : (cooldownLeftMin > 0 || (q && !q.ok) ? styles.dotWarn : styles.dot);
                    const remPct = q?.ok ? num(q.credits?.remainingPercent) : null;
                    const remText = isAuthExpired
                        ? '登录已失效'
                        : (q?.ok && typeof q.credits?.remaining === 'number'
                            ? (q.credits.limit ? `余 ${Math.round(q.credits.remaining)} / ${Math.round(q.credits.limit)}` : `余 ${Math.round(q.credits.remaining)}`)
                            : (q && !q.ok ? '查询失败' : (a.isExpired ? '需刷新' : '已登录')));
                    const isEditing = editingId === a.id;
                    return (React.createElement("div", { key: a.id, className: styles.acct },
                        React.createElement("div", { className: styles.acctMain },
                            React.createElement("div", { className: styles.acctInfo },
                                React.createElement("span", { className: `${styles.dot} ${dotClass}` }),
                                isEditing ? (React.createElement("input", { type: "text", className: styles.renameInput, value: editingName, onChange: (e) => setEditingName(e.target.value), onKeyDown: (e) => {
                                        if (e.key === 'Enter')
                                            void handleRenameAccount(a.id);
                                        if (e.key === 'Escape') {
                                            setEditingId(null);
                                            setEditingName('');
                                        }
                                    }, autoFocus: true })) : (React.createElement("span", { className: styles.acctName }, a.name || a.uid || a.id)),
                                React.createElement("span", { className: `${styles.chip} ${a.realm === 'global' ? styles.chipGlobal : ''}` }, a.realm === 'global' ? 'Global' : 'CN'),
                                q?.ok && q.plan ? React.createElement("span", { className: styles.chip }, q.plan) : null,
                                isActive ? React.createElement("span", { className: `${styles.chip} ${styles.chipOk}` }, "\u5F53\u524D") : null,
                                cooldownLeftMin > 0 ? (React.createElement("span", { className: `${styles.chip} ${styles.chipWarn}`, title: `限流/风控冷却至 ${new Date(cooldownUntil).toLocaleTimeString()}` },
                                    "\u51B7\u5374 \u00B7 \u5269 ",
                                    cooldownLeftMin,
                                    " \u5206")) : null),
                            remPct !== null && (React.createElement("div", { className: styles.miniTrack },
                                React.createElement("div", { className: styles.miniFill, style: { width: `${Math.max(0, Math.min(100, remPct))}%`, background: colorFor(remPct) } })))),
                        React.createElement("div", { className: styles.acctActions }, isEditing ? (React.createElement(React.Fragment, null,
                            React.createElement("button", { type: "button", className: `${styles.btn} ${styles.btnSm}`, onClick: () => void handleRenameAccount(a.id) }, "\u4FDD\u5B58"),
                            React.createElement("button", { type: "button", className: `${styles.btn} ${styles.btnSm}`, onClick: () => { setEditingId(null); setEditingName(''); } }, "\u53D6\u6D88"))) : (React.createElement(React.Fragment, null,
                            isAuthExpired ? (React.createElement("span", { className: `${styles.chip} ${styles.chipErr}`, title: q?.error || '登录凭证已失效，请重新登录' }, remText)) : (React.createElement("span", { className: styles.sub, title: q && !q.ok ? q.error : undefined }, remText)),
                            isAuthExpired && (React.createElement("button", { type: "button", className: `${styles.btn} ${styles.btnSm}`, onClick: () => void addAccountFlow(a.realm === 'global' ? 'global' : 'cn') }, "\u91CD\u767B")),
                            React.createElement("button", { type: "button", className: `${styles.btn} ${styles.btnSm}`, onClick: () => { setEditingId(a.id); setEditingName(a.name || ''); } }, "\u6539\u540D"),
                            !isActive && (React.createElement("button", { type: "button", className: `${styles.btn} ${styles.btnSm}`, onClick: () => void postPanel({ active: a.id }, `已设为当前账号：${a.name}`) }, "\u8BBE\u4E3A\u5F53\u524D")),
                            confirmDeleteId === a.id ? (React.createElement(React.Fragment, null,
                                React.createElement("button", { type: "button", className: `${styles.btn} ${styles.btnSm} ${styles.btnDanger}`, onClick: () => void handleDeleteAccount(a.id, a.name) }, "\u786E\u8BA4\u79FB\u9664"),
                                React.createElement("button", { type: "button", className: `${styles.btn} ${styles.btnSm}`, onClick: () => setConfirmDeleteId(null) }, "\u53D6\u6D88"))) : (React.createElement("button", { type: "button", className: `${styles.btn} ${styles.btnSm}`, onClick: () => setConfirmDeleteId(a.id) }, "\u79FB\u9664")))))));
                }),
                panel && panel.accounts.length === 0 && (React.createElement("div", { className: styles.label }, "\u6682\u65E0\u8D26\u53F7\uFF0C\u70B9\u51FB\u53F3\u4E0A\u89D2\u300C\uFF0B \u56FD\u5185\u7248 / \uFF0B \u56FD\u9645\u7248\u300D\u5B8C\u6210\u767B\u5F55")))),
        React.createElement("div", { className: styles.card },
            React.createElement("div", { className: styles.row },
                React.createElement("div", null,
                    React.createElement("div", { className: styles.cardTitle }, "\u6BCF\u65E5\u81EA\u52A8\u7B7E\u5230"),
                    React.createElement("div", { className: styles.sub }, "\u6BCF\u5929\u81EA\u52A8\u9886\u53D6 WorkBuddy \u7B7E\u5230\u79EF\u5206")),
                React.createElement("div", { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                    React.createElement("button", { type: "button", className: `${styles.btn} ${styles.btnSm}`, disabled: checkinBusy || !panel?.accounts?.length, onClick: () => void handleCheckinNow() }, checkinBusy ? '签到中…' : '立即签到'),
                    React.createElement(Switch, { checked: Boolean(ci?.enabled), onChange: () => void postPanel({ autoCheckin: !ci?.enabled }) }))),
            (ci?.summary || ci?.status) && (React.createElement("div", { className: styles.chips },
                ci.summary ? (React.createElement("span", { className: `${styles.chip} ${ci.summary.checkedIn === ci.summary.total && ci.summary.total > 0 ? styles.chipOk : styles.chipWarn}` },
                    "\u4ECA\u65E5\u5DF2\u7B7E ",
                    ci.summary.checkedIn,
                    "/",
                    ci.summary.total)) : ci.status ? (React.createElement("span", { className: `${styles.chip} ${ci.status.today_checked_in ? styles.chipOk : styles.chipWarn}` }, ci.status.today_checked_in ? '今日已签到' : '今日未签到')) : null,
                ci.status ? React.createElement("span", { className: styles.chip },
                    "\u8FDE\u7EED ",
                    ci.status.streak_days || 0,
                    " \u5929") : null,
                ci.status ? React.createElement("span", { className: styles.chip },
                    "+",
                    ci.status.daily_credit || 0,
                    " \u79EF\u5206/\u5929") : null)),
            ci?.accounts && ci.accounts.length > 0 && (React.createElement("div", { className: styles.chips }, ci.accounts.map((it) => (React.createElement("span", { key: it.id, className: `${styles.chip} ${!it.ok ? styles.chipErr : (it.checkedIn ? styles.chipOk : styles.chipWarn)}`, title: !it.ok ? it.error : `连续 ${it.streakDays || 0} 天 · +${it.dailyCredit || 0}/天` },
                it.name,
                " \u00B7 ",
                !it.ok ? '查询失败' : (it.checkedIn ? `已签 (${it.streakDays || 0}天)` : '未签')))))),
            ci?.last?.results && ci.last.results.length > 0 && (React.createElement("div", { className: styles.chips },
                React.createElement("span", { className: styles.chip },
                    "\u6700\u8FD1 ",
                    new Date(ci.last.at).toLocaleTimeString()),
                ci.last.results.map((r, i) => (React.createElement("span", { key: i, className: `${styles.chip} ${r.status === 'claimed'
                        ? styles.chipOk
                        : (r.status === 'error' || r.status === 'failed' ? styles.chipWarn : '')}`, title: r.msg || undefined },
                    r.name,
                    " \u00B7 ",
                    r.status === 'claimed' ? '已领取' : r.status === 'already' ? '已签到' : r.status === 'failed' ? '未成功' : '出错')))))),
        React.createElement("div", { className: styles.card },
            React.createElement("div", { className: styles.row },
                React.createElement("div", null,
                    React.createElement("div", { className: styles.cardTitle }, "Magpie \u63A5\u5165"),
                    React.createElement("div", { className: styles.sub }, detected
                        ? (viaMagpie ? '模型与数据均走本机 Magpie 网关' : '直连 copilot.tencent.com（不走 Magpie）')
                        : '未检测到本机 Magpie（127.0.0.1:3425）')),
                React.createElement(Switch, { checked: viaMagpie, disabled: !detected, title: detected ? '切换是否走 Magpie' : '未检测到 Magpie', onChange: () => void postPanel({ viaMagpie: !viaMagpie }) })),
            !detected && panel?.magpie?.url && (React.createElement("div", { className: styles.row },
                React.createElement("span", { className: styles.sub }, "\u5B89\u88C5\u5E76\u542F\u52A8 Magpie \u540E\u6B64\u5F00\u5173\u81EA\u52A8\u53EF\u7528"),
                React.createElement("button", { type: "button", className: `${styles.btn} ${styles.btnSm}`, onClick: () => window.open(panel.magpie.url, '_blank') }, "\u5B89\u88C5 Magpie")))),
        env && (React.createElement("div", { className: styles.card },
            React.createElement("div", { className: styles.row },
                React.createElement("div", null,
                    React.createElement("div", { className: styles.cardTitle }, "\u73AF\u5883\u4E0E\u80FD\u529B\u81EA\u68C0"),
                    React.createElement("div", { className: styles.sub },
                        "DSH ",
                        env.dsh || '未知',
                        " \u00B7 ",
                        env.pluginName,
                        " ",
                        env.plugin)),
                React.createElement("span", { className: `${styles.chip} ${env.compatible ? styles.chipOk : styles.chipErr}` }, env.compatible ? '兼容正常' : '缺少关键接口')),
            React.createElement("div", { className: styles.chips }, env.capabilities.items.map((it) => (React.createElement("span", { key: it.name, className: `${styles.chip} ${it.ok ? styles.chipOk : (it.required ? styles.chipErr : styles.chipWarn)}` },
                it.ok ? '✓' : '✗',
                " ",
                it.name)))))),
        msg && (React.createElement("div", { className: msg.kind === 'err' ? styles.msgErr : styles.msgOk }, msg.text)),
        React.createElement("div", { className: styles.note }, "\u914D\u7F6E\u4E0E\u51ED\u8BC1\u76EE\u5F55\uFF1A~/.config/dsh-buddy-x/\uFF08\u9996\u6B21\u81EA\u52A8\u4ECE\u65E7\u7248\u53EA\u8BFB\u8FC1\u79FB\uFF09\u00B7 \u547D\u4EE4\u884C\u767B\u5F55\uFF1Anode lib/cli/login.js \u5907\u6CE8\u540D")));
}
