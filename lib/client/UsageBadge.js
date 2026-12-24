import React from 'react';
import ReactDOM from 'react-dom';
import styles from './styles.module.css';
const SNAPSHOT_ENDPOINT = '/api/dsh-buddy-x/snapshot';
const POLL_MS = 20000;
const GREEN = '#2f9e63';
const BLUE = '#3b82f6';
const PANEL_W = 272;
function isNum(v) {
    return typeof v === 'number' && Number.isFinite(v);
}
function clampPercent(v) {
    if (!isNum(v))
        return null;
    return Math.max(0, Math.min(100, v));
}
function colorFor(remaining) {
    if (!isNum(remaining))
        return '#9aa0a6';
    if (remaining > 50)
        return GREEN;
    if (remaining > 20)
        return '#e0a029';
    return '#e5484d';
}
function trimNum(v) {
    if (!isNum(v))
        return '—';
    if (Math.abs(v) >= 100)
        return String(Math.round(v));
    if (Math.abs(v) >= 1)
        return String(Math.round(v * 100) / 100);
    return String(Math.round(v * 1000) / 1000);
}
function fmtBig(v) {
    if (!isNum(v))
        return '—';
    const abs = Math.abs(v);
    if (abs >= 1e9)
        return `${(v / 1e9).toFixed(1).replace(/\.0$/, '')}B`;
    if (abs >= 1e6)
        return `${(v / 1e6).toFixed(1).replace(/\.0$/, '')}M`;
    if (abs >= 1e3)
        return `${(v / 1e3).toFixed(1).replace(/\.0$/, '')}K`;
    return String(Math.round(v));
}
function fmtDate(iso) {
    if (!iso || typeof iso !== 'string')
        return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime()))
        return '—';
    try {
        return d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    }
    catch {
        return d.toISOString().slice(5, 16).replace('T', ' ');
    }
}
function currentModelId() {
    try {
        const inTrigger = document.querySelector('button[aria-haspopup="menu"] [data-model-id]');
        if (inTrigger)
            return inTrigger.getAttribute('data-model-id') || '';
        const slot = document.querySelector('[data-slot="conversation.input.model.label"]');
        const owner = slot?.closest?.('[data-model-id]');
        if (owner)
            return owner.getAttribute('data-model-id') || '';
        const any = document.querySelector('[data-model-id]');
        return any?.getAttribute('data-model-id') || '';
    }
    catch {
        return '';
    }
}
function isWorkbuddyModelId(id) {
    return /workbuddy/i.test(id);
}
function isGlobalModelId(id) {
    return /workbuddy-ai/i.test(id);
}
function Ring(props) {
    const ratio = Math.max(0, Math.min(1, props.ratio));
    const r = 9;
    const c = 2 * Math.PI * r;
    const size = props.size || 16;
    const stroke = props.stroke || 2.5;
    return (React.createElement("svg", { className: styles.ring, width: size, height: size, viewBox: "0 0 24 24", "aria-hidden": "true", style: { transform: 'rotate(-90deg)' } },
        React.createElement("circle", { cx: 12, cy: 12, r: r, fill: "none", stroke: "currentColor", strokeOpacity: 0.16, strokeWidth: stroke }),
        React.createElement("circle", { cx: 12, cy: 12, r: r, fill: "none", stroke: props.color, strokeWidth: stroke, strokeLinecap: "round", strokeDasharray: c, strokeDashoffset: c * (1 - ratio), style: { transition: 'stroke-dashoffset .26s ease' } })));
}
export function UsageBadge() {
    const [data, setData] = React.useState(null);
    const [busy, setBusy] = React.useState(false);
    const [hover, setHover] = React.useState(null);
    const [wbModel, setWbModel] = React.useState(null);
    const [wbGlobal, setWbGlobal] = React.useState(false);
    const readRef = React.useRef(() => { });
    const closeTimerRef = React.useRef(null);
    React.useEffect(() => {
        const detect = () => {
            const id = currentModelId();
            setWbModel(isWorkbuddyModelId(id));
            setWbGlobal(isGlobalModelId(id));
        };
        detect();
        const timer = setInterval(detect, 1200);
        return () => clearInterval(timer);
    }, []);
    React.useEffect(() => {
        let alive = true;
        let inFlight = false;
        const load = async (manual) => {
            if (inFlight)
                return;
            if (!manual && typeof document !== 'undefined' && document.visibilityState === 'hidden')
                return;
            inFlight = true;
            if (manual)
                setBusy(true);
            try {
                const url = `${SNAPSHOT_ENDPOINT}?realm=${wbGlobal ? 'global' : 'cn'}`;
                const res = await fetch(url, { headers: { accept: 'application/json' } });
                if (!res.ok)
                    throw new Error(`HTTP ${res.status}`);
                const json = (await res.json());
                if (alive)
                    setData(json);
            }
            catch {
                // 保持上一次快照，避免闪烁
            }
            finally {
                inFlight = false;
                if (alive && manual)
                    setBusy(false);
            }
        };
        readRef.current = () => { void load(true); };
        void load(false);
        const timer = setInterval(() => { void load(false); }, POLL_MS);
        const onVisible = () => {
            if (document.visibilityState === 'visible')
                void load(false);
        };
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            alive = false;
            clearInterval(timer);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [wbGlobal]);
    React.useEffect(() => () => {
        if (closeTimerRef.current)
            clearTimeout(closeTimerRef.current);
    }, []);
    if (wbModel !== true)
        return null;
    const credits = data?.available ? data.credits || null : null;
    const token = data?.available ? data.token || null : null;
    const paidNoCap = data?.capApplies === false;
    const creditRem = credits ? clampPercent(credits.remainingPercent) : null;
    const tokenRem = token ? clampPercent(token.remainingPercent) : null;
    const creditColor = colorFor(creditRem);
    const tokenColor = isNum(tokenRem) ? (tokenRem > 50 ? BLUE : colorFor(tokenRem)) : '#9aa0a6';
    const showHover = (section, el) => {
        if (closeTimerRef.current)
            clearTimeout(closeTimerRef.current);
        const r = el.getBoundingClientRect();
        const vw = window.innerWidth || 1024;
        const center = r.left + r.width / 2;
        const left = Math.max(8, Math.min(Math.round(center - PANEL_W / 2), vw - PANEL_W - 8));
        const bottom = Math.max(8, window.innerHeight - r.top + 10);
        setHover({ section, left, bottom });
    };
    const keepHover = () => {
        if (closeTimerRef.current)
            clearTimeout(closeTimerRef.current);
    };
    const hideHoverSoon = () => {
        if (closeTimerRef.current)
            clearTimeout(closeTimerRef.current);
        closeTimerRef.current = setTimeout(() => setHover(null), 180);
    };
    const badges = [];
    if (!data) {
        badges.push(React.createElement("button", { key: "loading", type: "button", className: styles.badge, title: "\u6B63\u5728\u8BFB\u53D6 WorkBuddy \u7528\u91CF\u2026" },
            React.createElement(Ring, { ratio: 0, color: "#9aa0a6" }),
            React.createElement("span", { className: styles.badgePct }, "\u2026")));
    }
    else if (data.ok === false) {
        badges.push(React.createElement("button", { key: "err", type: "button", className: styles.badge, title: `读取失败：${data.error?.message || ''}` },
            React.createElement(Ring, { ratio: 0, color: "#e5484d" }),
            React.createElement("span", { className: styles.badgePct }, "\u4E0D\u53EF\u7528")));
    }
    else if (!data.available) {
        badges.push(React.createElement("button", { key: "none", type: "button", className: styles.badge, title: "\u8BF7\u5728 \u8BBE\u7F6E \u2192 WorkBuddy \u7528\u91CF \u4E2D\u6DFB\u52A0\u8D26\u53F7" },
            React.createElement(Ring, { ratio: 0, color: "#9aa0a6" }),
            React.createElement("span", { className: styles.badgePct }, "\u672A\u767B\u5F55")));
    }
    else {
        if (token && !paidNoCap) {
            const pct = isNum(tokenRem) ? `${Math.round(tokenRem)}%` : '—';
            badges.push(React.createElement("button", { key: "token", type: "button", className: styles.badge, onMouseEnter: (e) => showHover('token', e.currentTarget), onMouseLeave: hideHoverSoon, onFocus: (e) => showHover('token', e.currentTarget), onBlur: hideHoverSoon },
                React.createElement(Ring, { ratio: isNum(tokenRem) ? tokenRem / 100 : 0, color: tokenColor }),
                React.createElement("span", { className: styles.badgePct }, pct)));
        }
        if (credits) {
            const pct = isNum(creditRem) ? `${Math.round(creditRem)}%` : '—';
            badges.push(React.createElement("button", { key: "credits", type: "button", className: styles.badge, onMouseEnter: (e) => showHover('credits', e.currentTarget), onMouseLeave: hideHoverSoon, onFocus: (e) => showHover('credits', e.currentTarget), onBlur: hideHoverSoon },
                React.createElement(Ring, { ratio: isNum(creditRem) ? creditRem / 100 : 0, color: creditColor }),
                React.createElement("span", { className: styles.badgePct }, pct)));
        }
    }
    let popover = null;
    if (hover && data?.available) {
        const showCredits = hover.section === 'credits' || paidNoCap;
        const popEl = (React.createElement("div", { className: styles.popover, style: { left: `${hover.left}px`, bottom: `${hover.bottom}px`, width: `${PANEL_W}px` }, role: "tooltip", onMouseEnter: keepHover, onMouseLeave: hideHoverSoon },
            showCredits && credits ? (React.createElement(React.Fragment, null,
                React.createElement("div", { className: styles.popHead },
                    React.createElement("span", { className: styles.dot, style: { background: creditColor } }),
                    React.createElement("span", null, wbGlobal ? 'WorkBuddy AI 积分' : 'WorkBuddy 积分')),
                React.createElement("div", { className: styles.popBig },
                    React.createElement("span", { className: styles.popNum }, trimNum(credits.remaining)),
                    React.createElement("span", { className: styles.popSub }, "\u5269\u4F59\u79EF\u5206"),
                    React.createElement("span", { className: styles.popSub, style: { marginLeft: 'auto', color: creditColor } }, isNum(creditRem) ? `${Math.round(creditRem * 100) / 100}%` : '—')),
                React.createElement("div", { className: styles.popTrack },
                    React.createElement("div", { className: styles.fill, style: { width: `${creditRem ?? 0}%`, background: creditColor } })),
                React.createElement("div", { className: styles.popKv },
                    React.createElement("span", { className: styles.popK }, "\u5DF2\u7528 / \u989D\u5EA6"),
                    React.createElement("span", { className: styles.popV }, credits.display || `${trimNum(credits.amount)} / ${trimNum(credits.limit)}`)),
                isNum(data.todayUsed?.used) && (React.createElement("div", { className: styles.popKv },
                    React.createElement("span", { className: styles.popK }, "\u4ECA\u65E5\u5DF2\u7528"),
                    React.createElement("span", { className: styles.popV },
                        trimNum(data.todayUsed.used),
                        " \u79EF\u5206"))),
                credits.resetsAt && (React.createElement("div", { className: styles.popKv },
                    React.createElement("span", { className: styles.popK }, "\u91CD\u7F6E"),
                    React.createElement("span", { className: styles.popV }, fmtDate(credits.resetsAt)))),
                data.hourlyUsage?.hours?.length ? (React.createElement("div", { className: styles.barsWrap },
                    React.createElement("div", { className: styles.popKv },
                        React.createElement("span", { className: styles.popK },
                            "\u8FD1 ",
                            data.hourlyUsage.hours.length,
                            "h \u6D88\u8017"),
                        data.hourlyUsage.peak ? (React.createElement("span", { className: styles.popK, style: { color: creditColor } },
                            "\u5CF0\u503C ",
                            data.hourlyUsage.peak.label,
                            " \u00B7 ",
                            trimNum(data.hourlyUsage.peak.used))) : null),
                    React.createElement("svg", { className: styles.spark, style: { height: '30px' }, viewBox: "0 0 248 30", preserveAspectRatio: "none", "aria-hidden": "true" }, data.hourlyUsage.hours.map((b, i, arr) => {
                        const maxV = Math.max(0.0001, ...arr.map((x) => x.used));
                        const bw = Math.max(1, (248 - 2 * (arr.length - 1)) / arr.length);
                        const bh = b.used > 0 ? Math.max(2, (b.used / maxV) * 26) : 1;
                        const isPeak = Boolean(data.hourlyUsage?.peak && data.hourlyUsage.peak.label === b.label && b.used > 0);
                        return (React.createElement("rect", { key: i, x: (i * (bw + 2)).toFixed(1), y: (28 - bh).toFixed(1), width: bw.toFixed(1), height: bh.toFixed(1), rx: 1.5, fill: b.used > 0 ? creditColor : 'var(--dsw-alias-border-l2)', opacity: isPeak ? 0.95 : (b.used > 0 ? 0.45 : 0.6) }));
                    })))) : null)) : token ? (React.createElement(React.Fragment, null,
                React.createElement("div", { className: styles.popHead },
                    React.createElement("span", { className: styles.dot, style: { background: tokenColor } }),
                    React.createElement("span", null, "WorkBuddy 24h \u7A97\u53E3 \u00B7 token")),
                React.createElement("div", { className: styles.popBig },
                    React.createElement("span", { className: styles.popNum }, token.display || `${fmtBig(token.amount)} / ${fmtBig(token.limit)}`),
                    React.createElement("span", { className: styles.popSub, style: { marginLeft: 'auto', color: tokenColor } },
                        "\u5269\u4F59 ",
                        isNum(tokenRem) ? `${Math.round(tokenRem)}%` : '—')),
                React.createElement("div", { className: styles.popTrack },
                    React.createElement("div", { className: styles.fill, style: { width: `${tokenRem ?? 0}%`, background: tokenColor } })),
                token.resetsAt && (React.createElement("div", { className: styles.popKv },
                    React.createElement("span", { className: styles.popK }, "\u7A97\u53E3\u91CD\u7F6E"),
                    React.createElement("span", { className: styles.popV }, fmtDate(token.resetsAt)))))) : null,
            React.createElement("div", { className: styles.popFoot },
                React.createElement("span", { className: styles.popK },
                    "\u66F4\u65B0 ",
                    fmtDate(data.readAt || data.fetchedAt)),
                React.createElement("button", { type: "button", className: `${styles.btn} ${styles.btnSm}`, disabled: busy, onClick: () => readRef.current() }, busy ? '刷新中…' : '刷新'))));
        popover = typeof document !== 'undefined' && typeof ReactDOM?.createPortal === 'function'
            ? ReactDOM.createPortal(popEl, document.body)
            : popEl;
    }
    return (React.createElement("div", { className: styles.badges },
        badges,
        popover));
}
