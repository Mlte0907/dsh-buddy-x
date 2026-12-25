window.__ModuleLoader__.load({ id: "dsh-buddy-x", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// .lib-staging/client/index.js
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);
var import_react3 = __toESM(require("react"), 1);

// .lib-staging/client/UsageBadge.js
var import_react = __toESM(require("react"), 1);
var import_react_dom = __toESM(require("react-dom"), 1);

// .lib-staging/client/provider-detect.js
function currentProviderId() {
  try {
    const doc = typeof document === "undefined" ? void 0 : document;
    if (!doc)
      return "";
    const inTrigger = doc.querySelector('button[aria-haspopup="menu"] [data-provider-id]');
    if (inTrigger)
      return inTrigger.getAttribute("data-provider-id") || "";
    const slot = doc.querySelector('[data-slot="conversation.input.model.label"]');
    const owner = slot?.closest?.("[data-provider-id]");
    if (owner)
      return owner.getAttribute("data-provider-id") || "";
    const any = doc.querySelector("[data-provider-id]");
    return any?.getAttribute?.("data-provider-id") || "";
  } catch {
    return "";
  }
}
function isWorkbuddyProvider(providerId) {
  return providerId === "workbuddy" || providerId === "workbuddy-ai";
}
function isGlobalProvider(providerId) {
  return providerId === "workbuddy-ai";
}

// buddyx-css:/Volumes/DataDisk/DSH/dsh-buddy-x/src/client/styles.module.css
var css = '.bx_A6lBXq_panel{color:var(--dsw-alias-label-primary);flex-direction:column;gap:14px;max-width:580px;font-size:13px;display:flex}.bx_A6lBXq_head{justify-content:space-between;align-items:center;gap:12px;display:flex}.bx_A6lBXq_title{align-items:center;gap:8px;font-size:14px;font-weight:600;display:flex}.bx_A6lBXq_planBadge{border:.5px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-tertiary);border-radius:999px;padding:2px 8px;font-size:11px;font-weight:500}.bx_A6lBXq_planPaid{color:#2f9e63;background:#2f9e6314;border-color:#2f9e6359}.bx_A6lBXq_btn{border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);cursor:pointer;white-space:nowrap;border-radius:8px;padding:4px 11px;font-size:12px;transition:border-color .15s,background .15s}.bx_A6lBXq_btn:hover:not(:disabled){border-color:var(--dsw-alias-brand-primary)}.bx_A6lBXq_btn:disabled{opacity:.55;cursor:default}.bx_A6lBXq_btnSm{border-radius:6px;padding:2px 8px;font-size:11px}.bx_A6lBXq_btnDanger{color:#e5484d;border-color:#e5484d59}.bx_A6lBXq_btnDanger:hover:not(:disabled){background:#e5484d14;border-color:#e5484d}.bx_A6lBXq_card{border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);border-radius:10px;flex-direction:column;gap:9px;padding:12px 14px;display:flex}.bx_A6lBXq_row{justify-content:space-between;align-items:center;gap:12px;display:flex}.bx_A6lBXq_rowBaseline{justify-content:space-between;align-items:baseline;gap:12px;display:flex}.bx_A6lBXq_label{color:var(--dsw-alias-label-tertiary);font-size:12px}.bx_A6lBXq_cardTitle{font-size:13px;font-weight:600}.bx_A6lBXq_big{font-variant-numeric:tabular-nums;font-size:22px;font-weight:700;line-height:1.1}.bx_A6lBXq_sub{color:var(--dsw-alias-label-tertiary);font-size:11px}.bx_A6lBXq_val{font-variant-numeric:tabular-nums;font-size:12px}.bx_A6lBXq_pct{font-variant-numeric:tabular-nums;font-weight:600}.bx_A6lBXq_track{background:var(--dsw-alias-border-l2);border-radius:4px;height:7px;overflow:hidden}.bx_A6lBXq_fill{border-radius:4px;height:100%;transition:width .35s}.bx_A6lBXq_switch{background:var(--dsw-alias-border-l2);cursor:pointer;border:0;border-radius:12px;flex:none;width:40px;height:23px;padding:0;transition:background .18s;position:relative}.bx_A6lBXq_switchOn{background:#2f9e63}.bx_A6lBXq_switch:after{content:"";background:#fff;border-radius:50%;width:18px;height:18px;transition:left .18s;position:absolute;top:2.5px;left:2.5px;box-shadow:0 1px 3px #00000040}.bx_A6lBXq_switchOn:after{left:19.5px}.bx_A6lBXq_switch:disabled{opacity:.5;cursor:default}.bx_A6lBXq_seg{border:.5px solid var(--dsw-alias-border-l2);border-radius:8px;flex:none;display:inline-flex;overflow:hidden}.bx_A6lBXq_segBtn{color:var(--dsw-alias-label-secondary);cursor:pointer;background:0 0;border:0;padding:3px 10px;font-size:11px}.bx_A6lBXq_segBtnOn{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-weight:600}.bx_A6lBXq_acctList{flex-direction:column;gap:6px;display:flex}.bx_A6lBXq_acct{background:var(--dsw-alias-bg-layer-2);border-radius:8px;justify-content:space-between;align-items:center;gap:10px;padding:6px 8px;font-size:12px;display:flex}.bx_A6lBXq_acctInfo{align-items:center;gap:7px;min-width:0;display:flex}.bx_A6lBXq_acctName{text-overflow:ellipsis;white-space:nowrap;font-weight:500;overflow:hidden}.bx_A6lBXq_acctActions{flex:none;align-items:center;gap:6px;display:flex}.bx_A6lBXq_acctMain{flex-direction:column;flex:1;gap:4px;min-width:0;display:flex}.bx_A6lBXq_miniTrack{background:var(--dsw-alias-border-l2);border-radius:2px;width:100%;max-width:160px;height:3px;overflow:hidden}.bx_A6lBXq_miniFill{border-radius:2px;height:100%;transition:width .3s}.bx_A6lBXq_barsWrap{flex-direction:column;gap:4px;padding-top:4px;display:flex}.bx_A6lBXq_spark{width:100%;height:44px;display:block}.bx_A6lBXq_axis{color:var(--dsw-alias-label-tertiary);opacity:.78;justify-content:space-between;font-size:10px;display:flex}.bx_A6lBXq_renameInput{border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);border-radius:6px;outline:none;min-width:96px;max-width:160px;padding:2px 6px;font-size:12px}.bx_A6lBXq_renameInput:focus{border-color:var(--dsw-alias-brand-primary)}.bx_A6lBXq_dot{background:#2f9e63;border-radius:50%;flex:none;width:7px;height:7px}.bx_A6lBXq_dotWarn{background:#e0a029}.bx_A6lBXq_dotErr{background:#e5484d}.bx_A6lBXq_chips{flex-wrap:wrap;align-items:center;gap:6px;display:flex}.bx_A6lBXq_chip{border:.5px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);font-variant-numeric:tabular-nums;white-space:nowrap;border-radius:999px;align-items:center;gap:4px;padding:4px 8px;font-size:11px;line-height:1;display:inline-flex}.bx_A6lBXq_chipOk{color:#2f9e63;background:#2f9e631a;border-color:#2f9e6359}.bx_A6lBXq_chipWarn{color:#e0a029;background:#e0a0291a;border-color:#e0a02959}.bx_A6lBXq_chipErr{color:#e5484d;background:#e5484d1a;border-color:#e5484d59}.bx_A6lBXq_chipGlobal{color:#3b82f6;background:#3b82f61a;border-color:#3b82f659}.bx_A6lBXq_note{color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:1.6}.bx_A6lBXq_msgErr{color:var(--dsw-alias-state-error-primary,#e5484d);font-size:12px}.bx_A6lBXq_msgOk{color:#2f9e63;font-size:12px}.bx_A6lBXq_badges{align-items:center;gap:2px;margin:0 6px;font-size:12px;line-height:1;display:inline-flex;position:relative}.bx_A6lBXq_badge{color:var(--dsw-alias-label-primary);cursor:pointer;white-space:nowrap;background:0 0;border:.5px solid #0000;border-radius:999px;align-items:center;gap:5px;padding:3px 8px 3px 5px;font-size:12px;transition:background .14s,border-color .14s;display:inline-flex}.bx_A6lBXq_badge:hover{border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1)}.bx_A6lBXq_ring{flex:none;display:block;overflow:visible}.bx_A6lBXq_badgePct{font-variant-numeric:tabular-nums;font-weight:600}.bx_A6lBXq_popover{z-index:2147483000;box-sizing:border-box;border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);border-radius:10px;flex-direction:column;gap:8px;padding:11px 12px;font-size:12px;display:flex;position:fixed;box-shadow:0 8px 24px #00000038}.bx_A6lBXq_popHead{align-items:center;gap:7px;font-size:12px;font-weight:600;display:flex}.bx_A6lBXq_popBig{align-items:baseline;gap:6px;min-width:0;display:flex}.bx_A6lBXq_popNum{font-variant-numeric:tabular-nums;white-space:nowrap;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:17px;font-weight:700}.bx_A6lBXq_popSub{color:var(--dsw-alias-label-tertiary);white-space:nowrap;font-size:11px}.bx_A6lBXq_popKv{justify-content:space-between;align-items:center;gap:10px;display:flex}.bx_A6lBXq_popK{color:var(--dsw-alias-label-tertiary);white-space:nowrap}.bx_A6lBXq_popV{color:var(--dsw-alias-label-primary);text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.bx_A6lBXq_popFoot{border-top:.5px solid var(--dsw-alias-border-l3,var(--dsw-alias-border-l2));justify-content:space-between;align-items:center;gap:8px;padding-top:8px;display:flex}.bx_A6lBXq_popTrack{background:var(--dsw-alias-border-l2);border-radius:3px;height:6px;overflow:hidden}';
var tagId = "dsh-buddy-x/styles.module.css";
if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId) + "]") === null) {
  const tag = document.createElement("style");
  tag.dataset.plugin = "dsh-buddy-x";
  tag.dataset.pluginCss = tagId;
  tag.textContent = css;
  document.head.appendChild(tag);
}
var styles_default = { "acct": "bx_A6lBXq_acct", "acctActions": "bx_A6lBXq_acctActions", "acctInfo": "bx_A6lBXq_acctInfo", "acctList": "bx_A6lBXq_acctList", "acctMain": "bx_A6lBXq_acctMain", "acctName": "bx_A6lBXq_acctName", "axis": "bx_A6lBXq_axis", "badge": "bx_A6lBXq_badge", "badgePct": "bx_A6lBXq_badgePct", "badges": "bx_A6lBXq_badges", "barsWrap": "bx_A6lBXq_barsWrap", "big": "bx_A6lBXq_big", "btn": "bx_A6lBXq_btn", "btnDanger": "bx_A6lBXq_btnDanger", "btnSm": "bx_A6lBXq_btnSm", "card": "bx_A6lBXq_card", "cardTitle": "bx_A6lBXq_cardTitle", "chip": "bx_A6lBXq_chip", "chipErr": "bx_A6lBXq_chipErr", "chipGlobal": "bx_A6lBXq_chipGlobal", "chipOk": "bx_A6lBXq_chipOk", "chipWarn": "bx_A6lBXq_chipWarn", "chips": "bx_A6lBXq_chips", "dot": "bx_A6lBXq_dot", "dotErr": "bx_A6lBXq_dotErr", "dotWarn": "bx_A6lBXq_dotWarn", "fill": "bx_A6lBXq_fill", "head": "bx_A6lBXq_head", "label": "bx_A6lBXq_label", "miniFill": "bx_A6lBXq_miniFill", "miniTrack": "bx_A6lBXq_miniTrack", "msgErr": "bx_A6lBXq_msgErr", "msgOk": "bx_A6lBXq_msgOk", "note": "bx_A6lBXq_note", "panel": "bx_A6lBXq_panel", "pct": "bx_A6lBXq_pct", "planBadge": "bx_A6lBXq_planBadge", "planPaid": "bx_A6lBXq_planPaid", "popBig": "bx_A6lBXq_popBig", "popFoot": "bx_A6lBXq_popFoot", "popHead": "bx_A6lBXq_popHead", "popK": "bx_A6lBXq_popK", "popKv": "bx_A6lBXq_popKv", "popNum": "bx_A6lBXq_popNum", "popSub": "bx_A6lBXq_popSub", "popTrack": "bx_A6lBXq_popTrack", "popV": "bx_A6lBXq_popV", "popover": "bx_A6lBXq_popover", "renameInput": "bx_A6lBXq_renameInput", "ring": "bx_A6lBXq_ring", "row": "bx_A6lBXq_row", "rowBaseline": "bx_A6lBXq_rowBaseline", "seg": "bx_A6lBXq_seg", "segBtn": "bx_A6lBXq_segBtn", "segBtnOn": "bx_A6lBXq_segBtnOn", "spark": "bx_A6lBXq_spark", "sub": "bx_A6lBXq_sub", "switch": "bx_A6lBXq_switch", "switchOn": "bx_A6lBXq_switchOn", "title": "bx_A6lBXq_title", "track": "bx_A6lBXq_track", "val": "bx_A6lBXq_val" };

// .lib-staging/client/UsageBadge.js
var SNAPSHOT_ENDPOINT = "/api/dsh-buddy-x/snapshot";
var POLL_MS = 12e4;
var GREEN = "#2f9e63";
var BLUE = "#3b82f6";
var PANEL_W = 272;
function isNum(v) {
  return typeof v === "number" && Number.isFinite(v);
}
function clampPercent(v) {
  if (!isNum(v))
    return null;
  return Math.max(0, Math.min(100, v));
}
function colorFor(remaining) {
  if (!isNum(remaining))
    return "#9aa0a6";
  if (remaining > 50)
    return GREEN;
  if (remaining > 20)
    return "#e0a029";
  return "#e5484d";
}
function trimNum(v) {
  if (!isNum(v))
    return "\u2014";
  if (Math.abs(v) >= 100)
    return String(Math.round(v));
  if (Math.abs(v) >= 1)
    return String(Math.round(v * 100) / 100);
  return String(Math.round(v * 1e3) / 1e3);
}
function fmtBig(v) {
  if (!isNum(v))
    return "\u2014";
  const abs = Math.abs(v);
  if (abs >= 1e9)
    return `${(v / 1e9).toFixed(1).replace(/\.0$/, "")}B`;
  if (abs >= 1e6)
    return `${(v / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
  if (abs >= 1e3)
    return `${(v / 1e3).toFixed(1).replace(/\.0$/, "")}K`;
  return String(Math.round(v));
}
function fmtDate(iso) {
  if (!iso || typeof iso !== "string")
    return "\u2014";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime()))
    return "\u2014";
  try {
    return d.toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  } catch {
    return d.toISOString().slice(5, 16).replace("T", " ");
  }
}
function Ring(props) {
  const ratio = Math.max(0, Math.min(1, props.ratio));
  const r = 9;
  const c = 2 * Math.PI * r;
  const size = props.size || 16;
  const stroke = props.stroke || 2.5;
  return import_react.default.createElement(
    "svg",
    { className: styles_default.ring, width: size, height: size, viewBox: "0 0 24 24", "aria-hidden": "true", style: { transform: "rotate(-90deg)" } },
    import_react.default.createElement("circle", { cx: 12, cy: 12, r, fill: "none", stroke: "currentColor", strokeOpacity: 0.16, strokeWidth: stroke }),
    import_react.default.createElement("circle", { cx: 12, cy: 12, r, fill: "none", stroke: props.color, strokeWidth: stroke, strokeLinecap: "round", strokeDasharray: c, strokeDashoffset: c * (1 - ratio), style: { transition: "stroke-dashoffset .26s ease" } })
  );
}
function UsageBadge() {
  const [data, setData] = import_react.default.useState(null);
  const [busy, setBusy] = import_react.default.useState(false);
  const [hover, setHover] = import_react.default.useState(null);
  const [wbModel, setWbModel] = import_react.default.useState(null);
  const [wbGlobal, setWbGlobal] = import_react.default.useState(false);
  const readRef = import_react.default.useRef(() => {
  });
  const closeTimerRef = import_react.default.useRef(null);
  import_react.default.useEffect(() => {
    const detect = () => {
      const provider = currentProviderId();
      setWbModel(isWorkbuddyProvider(provider));
      setWbGlobal(isGlobalProvider(provider));
    };
    detect();
    const timer = setInterval(detect, 1200);
    return () => clearInterval(timer);
  }, []);
  import_react.default.useEffect(() => {
    let alive = true;
    let inFlight = false;
    const load = async (manual) => {
      if (inFlight)
        return;
      if (!manual && typeof document !== "undefined" && document.visibilityState === "hidden")
        return;
      inFlight = true;
      if (manual)
        setBusy(true);
      try {
        const url = `${SNAPSHOT_ENDPOINT}?realm=${wbGlobal ? "global" : "cn"}${manual ? "&force=1" : ""}`;
        const res = await fetch(url, { headers: { accept: "application/json" } });
        if (!res.ok)
          throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (alive)
          setData(json);
      } catch {
      } finally {
        inFlight = false;
        if (alive && manual)
          setBusy(false);
      }
    };
    readRef.current = () => {
      void load(true);
    };
    void load(false);
    const timer = setInterval(() => {
      void load(false);
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible")
        void load(false);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [wbGlobal]);
  import_react.default.useEffect(() => () => {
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
  const tokenColor = isNum(tokenRem) ? tokenRem > 50 ? BLUE : colorFor(tokenRem) : "#9aa0a6";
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
    badges.push(import_react.default.createElement(
      "button",
      { key: "loading", type: "button", className: styles_default.badge, title: "\u6B63\u5728\u8BFB\u53D6 WorkBuddy \u7528\u91CF\u2026" },
      import_react.default.createElement(Ring, { ratio: 0, color: "#9aa0a6" }),
      import_react.default.createElement("span", { className: styles_default.badgePct }, "\u2026")
    ));
  } else if (data.ok === false) {
    badges.push(import_react.default.createElement(
      "button",
      { key: "err", type: "button", className: styles_default.badge, title: `\u8BFB\u53D6\u5931\u8D25\uFF1A${data.error?.message || ""}` },
      import_react.default.createElement(Ring, { ratio: 0, color: "#e5484d" }),
      import_react.default.createElement("span", { className: styles_default.badgePct }, "\u4E0D\u53EF\u7528")
    ));
  } else if (!data.available) {
    badges.push(import_react.default.createElement(
      "button",
      { key: "none", type: "button", className: styles_default.badge, title: "\u8BF7\u5728 \u8BBE\u7F6E \u2192 WorkBuddy \u7528\u91CF \u4E2D\u6DFB\u52A0\u8D26\u53F7" },
      import_react.default.createElement(Ring, { ratio: 0, color: "#9aa0a6" }),
      import_react.default.createElement("span", { className: styles_default.badgePct }, "\u672A\u767B\u5F55")
    ));
  } else {
    if (token && !paidNoCap) {
      const pct = isNum(tokenRem) ? `${Math.round(tokenRem)}%` : "\u2014";
      badges.push(import_react.default.createElement(
        "button",
        { key: "token", type: "button", className: styles_default.badge, onMouseEnter: (e) => showHover("token", e.currentTarget), onMouseLeave: hideHoverSoon, onFocus: (e) => showHover("token", e.currentTarget), onBlur: hideHoverSoon },
        import_react.default.createElement(Ring, { ratio: isNum(tokenRem) ? tokenRem / 100 : 0, color: tokenColor }),
        import_react.default.createElement("span", { className: styles_default.badgePct }, pct)
      ));
    }
    if (credits) {
      const pct = isNum(creditRem) ? `${Math.round(creditRem)}%` : "\u2014";
      badges.push(import_react.default.createElement(
        "button",
        { key: "credits", type: "button", className: styles_default.badge, onMouseEnter: (e) => showHover("credits", e.currentTarget), onMouseLeave: hideHoverSoon, onFocus: (e) => showHover("credits", e.currentTarget), onBlur: hideHoverSoon },
        import_react.default.createElement(Ring, { ratio: isNum(creditRem) ? creditRem / 100 : 0, color: creditColor }),
        import_react.default.createElement("span", { className: styles_default.badgePct }, pct)
      ));
    }
  }
  let popover = null;
  if (hover && data?.available) {
    const showCredits = hover.section === "credits" || paidNoCap;
    const popEl = import_react.default.createElement(
      "div",
      { className: styles_default.popover, style: { left: `${hover.left}px`, bottom: `${hover.bottom}px`, width: `${PANEL_W}px` }, role: "tooltip", onMouseEnter: keepHover, onMouseLeave: hideHoverSoon },
      showCredits && credits ? import_react.default.createElement(
        import_react.default.Fragment,
        null,
        import_react.default.createElement(
          "div",
          { className: styles_default.popHead },
          import_react.default.createElement("span", { className: styles_default.dot, style: { background: creditColor } }),
          import_react.default.createElement("span", null, wbGlobal ? "WorkBuddy AI \u79EF\u5206" : "WorkBuddy \u79EF\u5206")
        ),
        import_react.default.createElement(
          "div",
          { className: styles_default.popBig },
          import_react.default.createElement("span", { className: styles_default.popNum }, trimNum(credits.remaining)),
          import_react.default.createElement("span", { className: styles_default.popSub }, "\u5269\u4F59\u79EF\u5206"),
          import_react.default.createElement("span", { className: styles_default.popSub, style: { marginLeft: "auto", color: creditColor } }, isNum(creditRem) ? `${Math.round(creditRem * 100) / 100}%` : "\u2014")
        ),
        import_react.default.createElement(
          "div",
          { className: styles_default.popTrack },
          import_react.default.createElement("div", { className: styles_default.fill, style: { width: `${creditRem ?? 0}%`, background: creditColor } })
        ),
        import_react.default.createElement(
          "div",
          { className: styles_default.popKv },
          import_react.default.createElement("span", { className: styles_default.popK }, "\u5DF2\u7528 / \u989D\u5EA6"),
          import_react.default.createElement("span", { className: styles_default.popV }, credits.display || `${trimNum(credits.amount)} / ${trimNum(credits.limit)}`)
        ),
        isNum(data.todayUsed?.used) && import_react.default.createElement(
          "div",
          { className: styles_default.popKv },
          import_react.default.createElement("span", { className: styles_default.popK }, "\u4ECA\u65E5\u5DF2\u7528"),
          import_react.default.createElement(
            "span",
            { className: styles_default.popV },
            trimNum(data.todayUsed.used),
            " \u79EF\u5206"
          )
        ),
        credits.resetsAt && import_react.default.createElement(
          "div",
          { className: styles_default.popKv },
          import_react.default.createElement("span", { className: styles_default.popK }, "\u91CD\u7F6E"),
          import_react.default.createElement("span", { className: styles_default.popV }, fmtDate(credits.resetsAt))
        ),
        data.hourlyUsage?.hours?.length ? import_react.default.createElement(
          "div",
          { className: styles_default.barsWrap },
          import_react.default.createElement(
            "div",
            { className: styles_default.popKv },
            import_react.default.createElement(
              "span",
              { className: styles_default.popK },
              "\u8FD1 ",
              data.hourlyUsage.hours.length,
              "h \u6D88\u8017"
            ),
            data.hourlyUsage.peak ? import_react.default.createElement(
              "span",
              { className: styles_default.popK, style: { color: creditColor } },
              "\u5CF0\u503C ",
              data.hourlyUsage.peak.label,
              " \xB7 ",
              trimNum(data.hourlyUsage.peak.used)
            ) : null
          ),
          import_react.default.createElement("svg", { className: styles_default.spark, style: { height: "30px" }, viewBox: "0 0 248 30", preserveAspectRatio: "none", "aria-hidden": "true" }, data.hourlyUsage.hours.map((b, i, arr) => {
            const maxV = Math.max(1e-4, ...arr.map((x) => x.used));
            const bw = Math.max(1, (248 - 2 * (arr.length - 1)) / arr.length);
            const bh = b.used > 0 ? Math.max(2, b.used / maxV * 26) : 1;
            const isPeak = Boolean(data.hourlyUsage?.peak && data.hourlyUsage.peak.label === b.label && b.used > 0);
            return import_react.default.createElement("rect", { key: i, x: (i * (bw + 2)).toFixed(1), y: (28 - bh).toFixed(1), width: bw.toFixed(1), height: bh.toFixed(1), rx: 1.5, fill: b.used > 0 ? creditColor : "var(--dsw-alias-border-l2)", opacity: isPeak ? 0.95 : b.used > 0 ? 0.45 : 0.6 });
          }))
        ) : null
      ) : token ? import_react.default.createElement(
        import_react.default.Fragment,
        null,
        import_react.default.createElement(
          "div",
          { className: styles_default.popHead },
          import_react.default.createElement("span", { className: styles_default.dot, style: { background: tokenColor } }),
          import_react.default.createElement("span", null, "WorkBuddy 24h \u7A97\u53E3 \xB7 token")
        ),
        import_react.default.createElement(
          "div",
          { className: styles_default.popBig },
          import_react.default.createElement("span", { className: styles_default.popNum }, token.display || `${fmtBig(token.amount)} / ${fmtBig(token.limit)}`),
          import_react.default.createElement(
            "span",
            { className: styles_default.popSub, style: { marginLeft: "auto", color: tokenColor } },
            "\u5269\u4F59 ",
            isNum(tokenRem) ? `${Math.round(tokenRem)}%` : "\u2014"
          )
        ),
        import_react.default.createElement(
          "div",
          { className: styles_default.popTrack },
          import_react.default.createElement("div", { className: styles_default.fill, style: { width: `${tokenRem ?? 0}%`, background: tokenColor } })
        ),
        token.resetsAt && import_react.default.createElement(
          "div",
          { className: styles_default.popKv },
          import_react.default.createElement("span", { className: styles_default.popK }, "\u7A97\u53E3\u91CD\u7F6E"),
          import_react.default.createElement("span", { className: styles_default.popV }, fmtDate(token.resetsAt))
        )
      ) : null,
      import_react.default.createElement(
        "div",
        { className: styles_default.popFoot },
        import_react.default.createElement(
          "span",
          { className: styles_default.popK },
          "\u66F4\u65B0 ",
          fmtDate(data.readAt || data.fetchedAt)
        ),
        import_react.default.createElement("button", { type: "button", className: `${styles_default.btn} ${styles_default.btnSm}`, disabled: busy, onClick: () => readRef.current() }, busy ? "\u5237\u65B0\u4E2D\u2026" : "\u5237\u65B0")
      )
    );
    popover = typeof document !== "undefined" && typeof import_react_dom.default?.createPortal === "function" ? import_react_dom.default.createPortal(popEl, document.body) : popEl;
  }
  return import_react.default.createElement(
    "div",
    { className: styles_default.badges },
    badges,
    popover
  );
}

// .lib-staging/client/UsagePanel.js
var import_react2 = __toESM(require("react"), 1);
var API_BASE = "/api/dsh-buddy-x";
var BLUE2 = "#3b82f6";
function num(v) {
  return typeof v === "number" && Number.isFinite(v) ? Math.round(v * 100) / 100 : null;
}
function colorFor2(rem) {
  if (rem === null)
    return "#9aa0a6";
  if (rem > 50)
    return "#2f9e63";
  if (rem > 20)
    return "#e0a029";
  return "#e5484d";
}
function Switch(props) {
  return import_react2.default.createElement("button", { type: "button", role: "switch", "aria-checked": props.checked, disabled: props.disabled, title: props.title, className: `${styles_default.switch} ${props.checked ? styles_default.switchOn : ""}`, onClick: props.disabled ? void 0 : props.onChange });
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
  const maxV = Math.max(1e-4, ...rows.map((r) => r.used));
  const peak = props.hourly.peak;
  return import_react2.default.createElement(
    "div",
    { className: styles_default.barsWrap },
    import_react2.default.createElement(
      "div",
      { className: styles_default.row },
      import_react2.default.createElement(
        "span",
        { className: styles_default.sub },
        "\u8FD1 ",
        rows.length,
        " \u5C0F\u65F6\u6D88\u8017\u8D8B\u52BF"
      ),
      peak ? import_react2.default.createElement(
        "span",
        { className: styles_default.sub, style: { color: props.color } },
        "\u5CF0\u503C ",
        peak.label,
        " \xB7 ",
        peak.used
      ) : import_react2.default.createElement("span", { className: styles_default.sub }, "\u6682\u65E0\u589E\u91CF")
    ),
    import_react2.default.createElement("svg", { className: styles_default.spark, viewBox: `0 0 ${w} ${h}`, preserveAspectRatio: "none", "aria-hidden": "true" }, rows.map((r, i) => {
      const bh = r.used > 0 ? Math.max(2, r.used / maxV * (h - pad * 2)) : 1;
      const x = pad + i * (bw + gap);
      const y = h - pad - bh;
      const isPeak = Boolean(peak && peak.label === r.label && r.used > 0);
      return import_react2.default.createElement("rect", { key: i, x: x.toFixed(1), y: y.toFixed(1), width: bw.toFixed(1), height: bh.toFixed(1), rx: 1.5, fill: r.used > 0 ? props.color : "var(--dsw-alias-border-l2)", opacity: isPeak ? 0.95 : r.used > 0 ? 0.45 : 0.6 });
    })),
    import_react2.default.createElement(
      "div",
      { className: styles_default.axis },
      import_react2.default.createElement("span", null, rows[0].label),
      import_react2.default.createElement("span", null, rows[rows.length - 1].label)
    )
  );
}
function MetricCard(props) {
  const width = Math.max(0, Math.min(100, props.pct ?? 0));
  return import_react2.default.createElement(
    "div",
    { className: styles_default.card },
    import_react2.default.createElement(
      "div",
      { className: styles_default.row },
      import_react2.default.createElement("span", { className: styles_default.label }, props.label),
      import_react2.default.createElement("span", { className: styles_default.pct, style: { color: props.color } }, props.pctText || "")
    ),
    import_react2.default.createElement(
      "div",
      { className: styles_default.rowBaseline },
      import_react2.default.createElement("span", { className: styles_default.big }, props.value),
      props.sub ? import_react2.default.createElement("span", { className: styles_default.sub }, props.sub) : null
    ),
    import_react2.default.createElement(
      "div",
      { className: styles_default.track },
      import_react2.default.createElement("div", { className: styles_default.fill, style: { width: `${width}%`, background: props.color } })
    ),
    (props.rows || []).map(([k, v], i) => import_react2.default.createElement(
      "div",
      { key: i, className: styles_default.row },
      import_react2.default.createElement("span", { className: styles_default.label }, k),
      import_react2.default.createElement("span", { className: styles_default.val }, v)
    )),
    props.footer
  );
}
function UsagePanel() {
  const [snap, setSnap] = import_react2.default.useState(null);
  const [panel, setPanel] = import_react2.default.useState(null);
  const [busy, setBusy] = import_react2.default.useState(false);
  const [checkinBusy, setCheckinBusy] = import_react2.default.useState(false);
  const [msg, setMsg] = import_react2.default.useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = import_react2.default.useState(null);
  const [editingId, setEditingId] = import_react2.default.useState(null);
  const [editingName, setEditingName] = import_react2.default.useState("");
  const pollTimerRef = import_react2.default.useRef(null);
  const loadAll = import_react2.default.useCallback(async (manual = false) => {
    if (manual)
      setBusy(true);
    try {
      const q = manual ? "?force=1" : "";
      const [sRes, pRes] = await Promise.all([
        fetch(`${API_BASE}/snapshot${q}`, { headers: { accept: "application/json" } }).then((r) => r.json()),
        fetch(`${API_BASE}/panel${q}`, { headers: { accept: "application/json" } }).then((r) => r.json())
      ]);
      setSnap(sRes);
      setPanel(pRes);
    } catch {
      if (manual)
        setMsg({ text: "\u8BFB\u53D6\u72B6\u6001\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5", kind: "err" });
    } finally {
      if (manual)
        setBusy(false);
    }
  }, []);
  import_react2.default.useEffect(() => {
    void loadAll(false);
    const timer = setInterval(() => {
      void loadAll(false);
    }, 12e4);
    return () => {
      clearInterval(timer);
      if (pollTimerRef.current)
        clearInterval(pollTimerRef.current);
    };
  }, [loadAll]);
  const postPanel = async (body, okText) => {
    try {
      const r = await fetch(`${API_BASE}/panel`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body)
      });
      const j = await r.json();
      if (j.ok) {
        setPanel(j);
        setMsg(okText ? { text: okText, kind: "ok" } : null);
        void loadAll(false);
      } else {
        setMsg({ text: j.error === "magpie-not-detected" ? "\u672A\u68C0\u6D4B\u5230\u672C\u673A Magpie\uFF0C\u65E0\u6CD5\u5F00\u542F" : j.error || "\u64CD\u4F5C\u5931\u8D25", kind: "err" });
      }
    } catch {
      setMsg({ text: "\u8BF7\u6C42\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5 DSH \u670D\u52A1\u72B6\u6001", kind: "err" });
    }
  };
  const handleCheckinNow = async () => {
    setCheckinBusy(true);
    try {
      await postPanel({ checkinNow: true }, "\u5DF2\u5B8C\u6210\u7B7E\u5230\u68C0\u67E5");
    } finally {
      setCheckinBusy(false);
    }
  };
  const handleRenameAccount = async (id) => {
    const nextName = editingName.trim();
    if (!nextName) {
      setMsg({ text: "\u5907\u6CE8\u540D\u4E0D\u80FD\u4E3A\u7A7A", kind: "err" });
      return;
    }
    try {
      const r = await fetch(`${API_BASE}/accounts`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, name: nextName })
      });
      const j = await r.json();
      if (j.ok) {
        setPanel(j);
        setEditingId(null);
        setEditingName("");
        setMsg({ text: `\u5DF2\u91CD\u547D\u540D\u4E3A\uFF1A${nextName}`, kind: "ok" });
        void loadAll(false);
      } else {
        setMsg({ text: j.error || "\u91CD\u547D\u540D\u5931\u8D25", kind: "err" });
      }
    } catch {
      setMsg({ text: "\u91CD\u547D\u540D\u8BF7\u6C42\u5931\u8D25", kind: "err" });
    }
  };
  const handleDeleteAccount = async (id, name) => {
    try {
      const r = await fetch(`${API_BASE}/accounts`, {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id })
      });
      const j = await r.json();
      if (j.ok) {
        setPanel(j);
        setConfirmDeleteId(null);
        setMsg({ text: `\u5DF2\u79FB\u9664\u8D26\u53F7\uFF1A${name}`, kind: "ok" });
        void loadAll(false);
      } else {
        setMsg({ text: j.error || "\u79FB\u9664\u5931\u8D25", kind: "err" });
      }
    } catch {
      setMsg({ text: "\u79FB\u9664\u8D26\u53F7\u8BF7\u6C42\u5931\u8D25", kind: "err" });
    }
  };
  const addAccountFlow = async (realm = "cn") => {
    const label = realm === "global" ? "\u56FD\u9645\u7248" : "\u56FD\u5185\u7248";
    setMsg({ text: `\u6B63\u5728\u53D1\u8D77${label}\u6D4F\u89C8\u5668\u767B\u5F55\u2026`, kind: "ok" });
    try {
      const start = await fetch(`${API_BASE}/login/start`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ realm })
      }).then((x) => x.json());
      if (!start?.ok) {
        setMsg({ text: `\u53D1\u8D77\u767B\u5F55\u5931\u8D25\uFF1A${start?.error || ""}`, kind: "err" });
        return;
      }
      try {
        window.open(start.url, "_blank");
      } catch {
      }
      setMsg({ text: `\u5DF2\u6253\u5F00 WorkBuddy ${label}\u767B\u5F55\u9875\uFF0C\u8BF7\u5B8C\u6210\u767B\u5F55\u2026`, kind: "ok" });
      if (pollTimerRef.current)
        clearInterval(pollTimerRef.current);
      const t0 = Date.now();
      pollTimerRef.current = setInterval(async () => {
        if (Date.now() - t0 > 3e5) {
          if (pollTimerRef.current)
            clearInterval(pollTimerRef.current);
          setMsg({ text: "\u767B\u5F55\u8D85\u65F6\uFF0C\u8BF7\u91CD\u8BD5", kind: "err" });
          return;
        }
        try {
          const p = await fetch(`${API_BASE}/login/poll`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ state: start.state, realm })
          }).then((x) => x.json());
          if (p.ok && p.status === "done") {
            if (pollTimerRef.current)
              clearInterval(pollTimerRef.current);
            setPanel(p);
            setMsg({ text: `\u5DF2\u6DFB\u52A0\u8D26\u53F7\uFF1A${p.account?.name || "WorkBuddy"}`, kind: "ok" });
            void loadAll(false);
          } else if (!p.ok) {
            if (pollTimerRef.current)
              clearInterval(pollTimerRef.current);
            setMsg({ text: `\u767B\u5F55\u5931\u8D25\uFF1A${p.error || p.status || ""}`, kind: "err" });
          }
        } catch {
        }
      }, 2e3);
    } catch {
      setMsg({ text: "\u53D1\u8D77\u767B\u5F55\u5931\u8D25", kind: "err" });
    }
  };
  const showPool = panel?.mode !== "single" && Boolean(snap?.totalCredits) && (snap?.healthyAccounts || 0) > 1;
  const mainCredit = showPool ? snap.totalCredits : snap?.credits || null;
  const mainLabel = showPool ? `\u79EF\u5206\u603B\u6C60\uFF08${snap?.healthyAccounts}/${snap?.totalAccounts} \u4E2A\u6709\u6548\u8D26\u53F7\uFF09` : "\u79EF\u5206\u603B\u91CF\uFF08\u5B98\u65B9\u8D26\u5355\uFF09";
  const tk = snap?.token || null;
  const remC = mainCredit ? num(mainCredit.remainingPercent) : null;
  const remT = tk ? num(tk.remainingPercent) : null;
  const detected = Boolean(panel?.magpie?.detected);
  const viaMagpie = Boolean(panel?.viaMagpie);
  const ci = panel?.checkin;
  const env = panel?.env;
  const quotaById = /* @__PURE__ */ new Map();
  for (const item of snap?.accounts || [])
    quotaById.set(item.id, item);
  return import_react2.default.createElement(
    "div",
    { className: styles_default.panel },
    import_react2.default.createElement(
      "div",
      { className: styles_default.head },
      import_react2.default.createElement(
        "div",
        { className: styles_default.title },
        import_react2.default.createElement("span", null, "WorkBuddy \u7528\u91CF")
      ),
      import_react2.default.createElement("button", { type: "button", className: styles_default.btn, disabled: busy, onClick: () => void loadAll(true) }, busy ? "\u5237\u65B0\u4E2D\u2026" : "\u5237\u65B0")
    ),
    import_react2.default.createElement(MetricCard, { label: mainLabel, value: mainCredit && typeof mainCredit.remaining === "number" ? String(Math.round(mainCredit.remaining)) : "\u2014", sub: showPool ? "\u603B\u5269\u4F59\u79EF\u5206" : "\u5269\u4F59\u79EF\u5206", pct: remC, pctText: remC !== null ? `${Math.round(remC)}%` : "", color: colorFor2(remC), rows: [
      [showPool ? "\u603B\u5DF2\u7528 / \u603B\u989D\u5EA6" : "\u5DF2\u7528 / \u989D\u5EA6", mainCredit?.display || "\u2014"],
      ...typeof snap?.todayUsed?.used === "number" ? [["\u4ECA\u65E5\u5DF2\u7528", `${snap.todayUsed.used} \u79EF\u5206`]] : [],
      ...mainCredit?.resetsAt ? [["\u91CD\u7F6E", new Date(mainCredit.resetsAt).toLocaleString()]] : []
    ], footer: snap?.hourlyUsage?.hours?.length ? import_react2.default.createElement(HourlyBars, { hourly: snap.hourlyUsage, color: colorFor2(remC) }) : void 0 }),
    snap?.capApplies !== false && import_react2.default.createElement(MetricCard, { label: "24h token \u7A97\u53E3\uFF08\u672C\u673A\u4F30\u7B97\uFF09", value: tk?.display || "\u2014", sub: tk?.pinned ? "\u5DF2\u88AB 429 \u9489\u6EE1" : "", pct: remT, pctText: remT !== null ? `\u5269\u4F59 ${Math.round(remT)}%` : "", color: BLUE2, rows: tk?.resetsAt ? [["\u7A97\u53E3\u91CD\u7F6E", new Date(tk.resetsAt).toLocaleString()]] : [] }),
    import_react2.default.createElement(
      "div",
      { className: styles_default.card },
      import_react2.default.createElement(
        "div",
        { className: styles_default.row },
        import_react2.default.createElement(
          "span",
          { className: styles_default.cardTitle },
          "\u8D26\u53F7 \xB7 ",
          panel ? panel.accounts.length : 0,
          " \u4E2A"
        ),
        import_react2.default.createElement(
          "div",
          { style: { display: "flex", alignItems: "center", gap: 8 } },
          import_react2.default.createElement(
            "div",
            { className: styles_default.seg },
            import_react2.default.createElement("button", { type: "button", className: `${styles_default.segBtn} ${panel?.mode === "roundrobin" || !panel?.mode ? styles_default.segBtnOn : ""}`, onClick: () => void postPanel({ mode: "roundrobin" }, "\u5DF2\u5207\u6362\u4E3A\u591A\u8D26\u53F7\u8F6E\u8BE2") }, "\u8F6E\u8BE2"),
            import_react2.default.createElement("button", { type: "button", className: `${styles_default.segBtn} ${panel?.mode === "most-credits" ? styles_default.segBtnOn : ""}`, onClick: () => void postPanel({ mode: "most-credits" }, "\u5DF2\u5207\u6362\u4E3A\u4F59\u91CF\u4F18\u5148") }, "\u4F59\u91CF\u4F18\u5148"),
            import_react2.default.createElement("button", { type: "button", className: `${styles_default.segBtn} ${panel?.mode === "single" ? styles_default.segBtnOn : ""}`, onClick: () => void postPanel({ mode: "single" }, "\u5DF2\u5207\u6362\u4E3A\u56FA\u5B9A\u5355\u8D26\u53F7") }, "\u5355\u8D26\u53F7")
          ),
          import_react2.default.createElement("button", { type: "button", className: `${styles_default.btn} ${styles_default.btnSm}`, onClick: () => void addAccountFlow("cn") }, "\uFF0B \u56FD\u5185\u7248"),
          import_react2.default.createElement("button", { type: "button", className: `${styles_default.btn} ${styles_default.btnSm}`, onClick: () => void addAccountFlow("global") }, "\uFF0B \u56FD\u9645\u7248")
        )
      ),
      import_react2.default.createElement("div", { className: styles_default.sub, style: { marginTop: 4 } }, "\u540C IP \u5355\u53F7\u7C98\u6027\u4FDD\u62A4\u5DF2\u5F00\u542F\uFF1A\u4F18\u5148\u590D\u7528\u5F53\u524D\u4E3B\u529B\u53F7\uFF0C\u4EC5\u9650\u6D41/\u8017\u5C3D/\u5931\u6548\u65F6\u81EA\u52A8\u5207\u53F7"),
      import_react2.default.createElement(
        "div",
        { className: styles_default.acctList },
        (panel?.accounts || []).map((a) => {
          const q = quotaById.get(a.id);
          const isActive = panel?.active === a.id;
          const isAuthExpired = Boolean(q?.authExpired || a.health?.authExpired);
          const cooldownUntil = typeof a.health?.cooldownUntil === "number" ? a.health.cooldownUntil : 0;
          const cooldownLeftMin = cooldownUntil > Date.now() ? Math.ceil((cooldownUntil - Date.now()) / 6e4) : 0;
          const dotClass = a.isExpired || isAuthExpired ? styles_default.dotErr : cooldownLeftMin > 0 || q && !q.ok ? styles_default.dotWarn : styles_default.dot;
          const remPct = q?.ok ? num(q.credits?.remainingPercent) : null;
          const remText = isAuthExpired ? "\u767B\u5F55\u5DF2\u5931\u6548" : q?.ok && typeof q.credits?.remaining === "number" ? q.credits.limit ? `\u4F59 ${Math.round(q.credits.remaining)} / ${Math.round(q.credits.limit)}` : `\u4F59 ${Math.round(q.credits.remaining)}` : q && !q.ok ? "\u67E5\u8BE2\u5931\u8D25" : a.isExpired ? "\u9700\u5237\u65B0" : "\u5DF2\u767B\u5F55";
          const isEditing = editingId === a.id;
          return import_react2.default.createElement(
            "div",
            { key: a.id, className: styles_default.acct },
            import_react2.default.createElement(
              "div",
              { className: styles_default.acctMain },
              import_react2.default.createElement(
                "div",
                { className: styles_default.acctInfo },
                import_react2.default.createElement("span", { className: `${styles_default.dot} ${dotClass}` }),
                isEditing ? import_react2.default.createElement("input", { type: "text", className: styles_default.renameInput, value: editingName, onChange: (e) => setEditingName(e.target.value), onKeyDown: (e) => {
                  if (e.key === "Enter")
                    void handleRenameAccount(a.id);
                  if (e.key === "Escape") {
                    setEditingId(null);
                    setEditingName("");
                  }
                }, autoFocus: true }) : import_react2.default.createElement("span", { className: styles_default.acctName }, a.name || a.uid || a.id),
                import_react2.default.createElement("span", { className: `${styles_default.chip} ${a.realm === "global" ? styles_default.chipGlobal : ""}` }, a.realm === "global" ? "Global" : "CN"),
                q?.ok && q.plan ? import_react2.default.createElement("span", { className: styles_default.chip }, q.plan) : null,
                isActive ? import_react2.default.createElement("span", { className: `${styles_default.chip} ${styles_default.chipOk}` }, "\u5F53\u524D") : null,
                cooldownLeftMin > 0 ? import_react2.default.createElement(
                  "span",
                  { className: `${styles_default.chip} ${styles_default.chipWarn}`, title: `\u9650\u6D41/\u98CE\u63A7\u51B7\u5374\u81F3 ${new Date(cooldownUntil).toLocaleTimeString()}` },
                  "\u51B7\u5374 \xB7 \u5269 ",
                  cooldownLeftMin,
                  " \u5206"
                ) : null
              ),
              remPct !== null && import_react2.default.createElement(
                "div",
                { className: styles_default.miniTrack },
                import_react2.default.createElement("div", { className: styles_default.miniFill, style: { width: `${Math.max(0, Math.min(100, remPct))}%`, background: colorFor2(remPct) } })
              )
            ),
            import_react2.default.createElement("div", { className: styles_default.acctActions }, isEditing ? import_react2.default.createElement(
              import_react2.default.Fragment,
              null,
              import_react2.default.createElement("button", { type: "button", className: `${styles_default.btn} ${styles_default.btnSm}`, onClick: () => void handleRenameAccount(a.id) }, "\u4FDD\u5B58"),
              import_react2.default.createElement("button", { type: "button", className: `${styles_default.btn} ${styles_default.btnSm}`, onClick: () => {
                setEditingId(null);
                setEditingName("");
              } }, "\u53D6\u6D88")
            ) : import_react2.default.createElement(
              import_react2.default.Fragment,
              null,
              isAuthExpired ? import_react2.default.createElement("span", { className: `${styles_default.chip} ${styles_default.chipErr}`, title: q?.error || "\u767B\u5F55\u51ED\u8BC1\u5DF2\u5931\u6548\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55" }, remText) : import_react2.default.createElement("span", { className: styles_default.sub, title: q && !q.ok ? q.error : void 0 }, remText),
              isAuthExpired && import_react2.default.createElement("button", { type: "button", className: `${styles_default.btn} ${styles_default.btnSm}`, onClick: () => void addAccountFlow(a.realm === "global" ? "global" : "cn") }, "\u91CD\u767B"),
              import_react2.default.createElement("button", { type: "button", className: `${styles_default.btn} ${styles_default.btnSm}`, onClick: () => {
                setEditingId(a.id);
                setEditingName(a.name || "");
              } }, "\u6539\u540D"),
              !isActive && import_react2.default.createElement("button", { type: "button", className: `${styles_default.btn} ${styles_default.btnSm}`, onClick: () => void postPanel({ active: a.id }, `\u5DF2\u8BBE\u4E3A\u5F53\u524D\u8D26\u53F7\uFF1A${a.name}`) }, "\u8BBE\u4E3A\u5F53\u524D"),
              confirmDeleteId === a.id ? import_react2.default.createElement(
                import_react2.default.Fragment,
                null,
                import_react2.default.createElement("button", { type: "button", className: `${styles_default.btn} ${styles_default.btnSm} ${styles_default.btnDanger}`, onClick: () => void handleDeleteAccount(a.id, a.name) }, "\u786E\u8BA4\u79FB\u9664"),
                import_react2.default.createElement("button", { type: "button", className: `${styles_default.btn} ${styles_default.btnSm}`, onClick: () => setConfirmDeleteId(null) }, "\u53D6\u6D88")
              ) : import_react2.default.createElement("button", { type: "button", className: `${styles_default.btn} ${styles_default.btnSm}`, onClick: () => setConfirmDeleteId(a.id) }, "\u79FB\u9664")
            ))
          );
        }),
        panel && panel.accounts.length === 0 && import_react2.default.createElement("div", { className: styles_default.label }, "\u6682\u65E0\u8D26\u53F7\uFF0C\u70B9\u51FB\u53F3\u4E0A\u89D2\u300C\uFF0B \u56FD\u5185\u7248 / \uFF0B \u56FD\u9645\u7248\u300D\u5B8C\u6210\u767B\u5F55")
      )
    ),
    import_react2.default.createElement(
      "div",
      { className: styles_default.card },
      import_react2.default.createElement(
        "div",
        { className: styles_default.row },
        import_react2.default.createElement(
          "div",
          null,
          import_react2.default.createElement("div", { className: styles_default.cardTitle }, "\u6BCF\u65E5\u81EA\u52A8\u7B7E\u5230"),
          import_react2.default.createElement("div", { className: styles_default.sub }, "\u6BCF\u5929\u81EA\u52A8\u9886\u53D6 WorkBuddy \u7B7E\u5230\u79EF\u5206")
        ),
        import_react2.default.createElement(
          "div",
          { style: { display: "flex", alignItems: "center", gap: 8 } },
          import_react2.default.createElement("button", { type: "button", className: `${styles_default.btn} ${styles_default.btnSm}`, disabled: checkinBusy || !panel?.accounts?.length, onClick: () => void handleCheckinNow() }, checkinBusy ? "\u7B7E\u5230\u4E2D\u2026" : "\u7ACB\u5373\u7B7E\u5230"),
          import_react2.default.createElement(Switch, { checked: Boolean(ci?.enabled), onChange: () => void postPanel({ autoCheckin: !ci?.enabled }) })
        )
      ),
      (ci?.summary || ci?.status) && import_react2.default.createElement(
        "div",
        { className: styles_default.chips },
        ci.summary ? import_react2.default.createElement(
          "span",
          { className: `${styles_default.chip} ${ci.summary.checkedIn === ci.summary.total && ci.summary.total > 0 ? styles_default.chipOk : styles_default.chipWarn}` },
          "\u4ECA\u65E5\u5DF2\u7B7E ",
          ci.summary.checkedIn,
          "/",
          ci.summary.total
        ) : ci.status ? import_react2.default.createElement("span", { className: `${styles_default.chip} ${ci.status.today_checked_in ? styles_default.chipOk : styles_default.chipWarn}` }, ci.status.today_checked_in ? "\u4ECA\u65E5\u5DF2\u7B7E\u5230" : "\u4ECA\u65E5\u672A\u7B7E\u5230") : null,
        ci.status ? import_react2.default.createElement(
          "span",
          { className: styles_default.chip },
          "\u8FDE\u7EED ",
          ci.status.streak_days || 0,
          " \u5929"
        ) : null,
        ci.status ? import_react2.default.createElement(
          "span",
          { className: styles_default.chip },
          "+",
          ci.status.daily_credit || 0,
          " \u79EF\u5206/\u5929"
        ) : null
      ),
      ci?.accounts && ci.accounts.length > 0 && import_react2.default.createElement("div", { className: styles_default.chips }, ci.accounts.map((it) => import_react2.default.createElement(
        "span",
        { key: it.id, className: `${styles_default.chip} ${!it.ok ? styles_default.chipErr : it.checkedIn ? styles_default.chipOk : styles_default.chipWarn}`, title: !it.ok ? it.error : `\u8FDE\u7EED ${it.streakDays || 0} \u5929 \xB7 +${it.dailyCredit || 0}/\u5929` },
        it.name,
        " \xB7 ",
        !it.ok ? "\u67E5\u8BE2\u5931\u8D25" : it.checkedIn ? `\u5DF2\u7B7E (${it.streakDays || 0}\u5929)` : "\u672A\u7B7E"
      ))),
      ci?.last?.results && ci.last.results.length > 0 && import_react2.default.createElement(
        "div",
        { className: styles_default.chips },
        import_react2.default.createElement(
          "span",
          { className: styles_default.chip },
          "\u6700\u8FD1 ",
          new Date(ci.last.at).toLocaleTimeString()
        ),
        ci.last.results.map((r, i) => import_react2.default.createElement(
          "span",
          { key: i, className: `${styles_default.chip} ${r.status === "claimed" ? styles_default.chipOk : r.status === "error" || r.status === "failed" ? styles_default.chipWarn : ""}`, title: r.msg || void 0 },
          r.name,
          " \xB7 ",
          r.status === "claimed" ? "\u5DF2\u9886\u53D6" : r.status === "already" ? "\u5DF2\u7B7E\u5230" : r.status === "failed" ? "\u672A\u6210\u529F" : "\u51FA\u9519"
        ))
      )
    ),
    import_react2.default.createElement(
      "div",
      { className: styles_default.card },
      import_react2.default.createElement(
        "div",
        { className: styles_default.row },
        import_react2.default.createElement(
          "div",
          null,
          import_react2.default.createElement("div", { className: styles_default.cardTitle }, "Magpie \u63A5\u5165"),
          import_react2.default.createElement("div", { className: styles_default.sub }, detected ? viaMagpie ? "\u6A21\u578B\u4E0E\u6570\u636E\u5747\u8D70\u672C\u673A Magpie \u7F51\u5173" : "\u76F4\u8FDE copilot.tencent.com\uFF08\u4E0D\u8D70 Magpie\uFF09" : "\u672A\u68C0\u6D4B\u5230\u672C\u673A Magpie\uFF08127.0.0.1:3425\uFF09")
        ),
        import_react2.default.createElement(Switch, { checked: viaMagpie, disabled: !detected, title: detected ? "\u5207\u6362\u662F\u5426\u8D70 Magpie" : "\u672A\u68C0\u6D4B\u5230 Magpie", onChange: () => void postPanel({ viaMagpie: !viaMagpie }) })
      ),
      !detected && panel?.magpie?.url && import_react2.default.createElement(
        "div",
        { className: styles_default.row },
        import_react2.default.createElement("span", { className: styles_default.sub }, "\u5B89\u88C5\u5E76\u542F\u52A8 Magpie \u540E\u6B64\u5F00\u5173\u81EA\u52A8\u53EF\u7528"),
        import_react2.default.createElement("button", { type: "button", className: `${styles_default.btn} ${styles_default.btnSm}`, onClick: () => window.open(panel.magpie.url, "_blank") }, "\u5B89\u88C5 Magpie")
      )
    ),
    env && import_react2.default.createElement(
      "div",
      { className: styles_default.card },
      import_react2.default.createElement(
        "div",
        { className: styles_default.row },
        import_react2.default.createElement(
          "div",
          null,
          import_react2.default.createElement("div", { className: styles_default.cardTitle }, "\u73AF\u5883\u4E0E\u80FD\u529B\u81EA\u68C0"),
          import_react2.default.createElement(
            "div",
            { className: styles_default.sub },
            "DSH ",
            env.dsh || "\u672A\u77E5",
            " \xB7 ",
            env.pluginName,
            " ",
            env.plugin
          )
        ),
        import_react2.default.createElement("span", { className: `${styles_default.chip} ${env.compatible ? styles_default.chipOk : styles_default.chipErr}` }, env.compatible ? "\u517C\u5BB9\u6B63\u5E38" : "\u7F3A\u5C11\u5173\u952E\u63A5\u53E3")
      ),
      import_react2.default.createElement("div", { className: styles_default.chips }, env.capabilities.items.map((it) => import_react2.default.createElement(
        "span",
        { key: it.name, className: `${styles_default.chip} ${it.ok ? styles_default.chipOk : it.required ? styles_default.chipErr : styles_default.chipWarn}` },
        it.ok ? "\u2713" : "\u2717",
        " ",
        it.name
      )))
    ),
    msg && import_react2.default.createElement("div", { className: msg.kind === "err" ? styles_default.msgErr : styles_default.msgOk }, msg.text),
    import_react2.default.createElement("div", { className: styles_default.note }, "\u914D\u7F6E\u4E0E\u51ED\u8BC1\u76EE\u5F55\uFF1A~/.config/dsh-buddy-x/\uFF08\u9996\u6B21\u81EA\u52A8\u4ECE\u65E7\u7248\u53EA\u8BFB\u8FC1\u79FB\uFF09\xB7 \u547D\u4EE4\u884C\u767B\u5F55\uFF1Anode lib/cli/login.js \u5907\u6CE8\u540D")
  );
}

// .lib-staging/client/index.js
var inject = ["slots"];
function GaugeIcon(owner = {}) {
  const size = owner.size || 16;
  return import_react3.default.createElement("svg", {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true"
  }, import_react3.default.createElement("path", { d: "M4.6 18a8 8 0 1 1 14.8 0" }), import_react3.default.createElement("path", { d: "M12 14.6 15.6 9.4" }), import_react3.default.createElement("circle", { cx: 12, cy: 14.6, r: 1.4, fill: "currentColor", stroke: "none" }));
}
function apply(ctx) {
  try {
    ctx.slots.inject("settings.section", () => ctx.slots.register({ name: "settings.section", id: "buddy-x-usage", order: 60, label: () => "WorkBuddy \u7528\u91CF" }, UsagePanel));
    try {
      ctx.slots.inject("conversation.input.right", () => ctx.slots.register({ name: "conversation.input.right", id: "buddy-x-usage-badge", order: 90, inject: () => ({}) }, UsageBadge));
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.warn(`[dsh-buddy-x] badge slot unavailable: ${msg}`);
    }
    ctx.slots.inject("settings.section.icon", () => ctx.slots.register({ name: "settings.section.icon", id: "buddy-x-usage" }, GaugeIcon));
  } catch (error) {
    console.warn("[dsh-buddy-x] client apply failed:", error);
  }
}
return module.exports;
} });
