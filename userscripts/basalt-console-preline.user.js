// ==UserScript==
// @name         Basalt Console · Preline UI
// @namespace    https://github.com/Rainlvan/basalt-colab
// @version      1.4.1
// @description  Preline UI 风格全中文控制面板，整页接管 basalt-colab /_console，支持场景一键切换、可视化配置表单、实时指标、CU 账单与日志过滤
// @author       Rainlvan
// @match        https://tencent.akagicv.com:2096/_console*
// @match        http://127.0.0.1:18080/_console*
// @match        http://localhost:18080/_console*
// @run-at       document-start
// @grant        GM_addStyle
// @grant        unsafeWindow
// @updateURL    https://raw.githubusercontent.com/Rainlvan/basalt-colab/main/userscripts/basalt-console-preline.user.js
// @downloadURL  https://raw.githubusercontent.com/Rainlvan/basalt-colab/main/userscripts/basalt-console-preline.user.js
// ==/UserScript==

(function () {
  "use strict";

  const STORAGE_KEY = "basalt_colab_api_key";
  const THEME_KEY = "basalt_preline_theme";
  const BYPASS_KEY = "basalt_preline_bypass";
  const HOST_ID = "basalt-preline-host";

  const pageWin = typeof unsafeWindow !== "undefined" ? unsafeWindow : window;

  function addGlobalStyle(css) {
    if (typeof GM_addStyle === "function") {
      GM_addStyle(css);
      return;
    }
    const inject = () => {
      const root = document.head || document.documentElement;
      if (!root) return false;
      const st = document.createElement("style");
      st.textContent = css;
      root.appendChild(st);
      return true;
    };
    if (!inject()) {
      document.addEventListener("DOMContentLoaded", inject, { once: true });
    }
  }

  function safeStorageGet(store, key) {
    try { return store.getItem(key); } catch (_) { return null; }
  }
  function safeStorageSet(store, key, val) {
    try { store.setItem(key, val); } catch (_) {}
  }
  function safeStorageRemove(store, key) {
    try { store.removeItem(key); } catch (_) {}
  }

  // Bypass mode: keep original /_console untouched and offer a subtle 1-click return pill.
  if (safeStorageGet(sessionStorage, BYPASS_KEY) === "1") {
    const mountReturnPill = () => {
      if (document.getElementById("basalt-preline-return")) return;
      const host = document.createElement("div");
      host.id = "basalt-preline-return";
      const shadow = host.attachShadow({ mode: "open" });
      shadow.innerHTML = `
        <style>
          button {
            position: fixed; right: 16px; bottom: 16px; z-index: 2147483647;
            display: inline-flex; align-items: center; gap: 6px;
            padding: 8px 14px; border-radius: 9999px; border: 1px solid #2563eb;
            background: #2563eb; color: #fff; font: 600 13px/1.2 Inter, -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif;
            box-shadow: 0 4px 14px rgba(37, 99, 235, 0.35); cursor: pointer;
            transition: background-color 160ms ease-out, transform 160ms ease-out;
          }
          button:hover { background: #1d4ed8; transform: translateY(-1px); }
          button:focus-visible { outline: 2px solid #93c5fd; outline-offset: 2px; }
        </style>
        <button type="button" id="backBtn">返回 Preline 新版</button>
      `;
      shadow.getElementById("backBtn").addEventListener("click", () => {
        safeStorageRemove(sessionStorage, BYPASS_KEY);
        location.reload();
      });
      (document.body || document.documentElement).appendChild(host);
    };
    if (document.body) mountReturnPill();
    else document.addEventListener("DOMContentLoaded", mountReturnPill, { once: true });
    return;
  }

  // Capture #key=... before original script could consume it.
  (function captureHashKey() {
    const hash = location.hash || "";
    const m = hash.match(/(?:^#|&)key=([^&]+)/);
    if (m) {
      try {
        const decoded = decodeURIComponent(m[1]);
        if (decoded) safeStorageSet(localStorage, STORAGE_KEY, decoded);
      } catch (_) {}
      try { history.replaceState(null, "", location.pathname + location.search); } catch (_) {}
    }
  })();

  // Preserve real fetch for our SPA and neutralize original console.html's duplicate /_control/* + SSE calls.
  const nativeFetch = pageWin.fetch.bind(pageWin);
  try {
    Object.defineProperty(pageWin, "fetch", {
      configurable: true,
      writable: true,
      value: function (input, init) {
        const rawUrl = typeof input === "string" ? input : (input && input.url) || "";
        let isControl = false;
        if (rawUrl) {
          try {
            const parsed = new URL(rawUrl, location.href);
            isControl = parsed.origin === location.origin && parsed.pathname.startsWith("/_control/");
          } catch (_) {
            isControl = rawUrl.startsWith("/_control/");
          }
        }
        if (isControl) {
          // Return an inert never-settling promise so original console.html never opens a duplicate SSE stream
          // and never triggers logout() / localStorage mutations.
          return new Promise(() => {});
        }
        return nativeFetch(input, init);
      },
    });
  } catch (_) {}

  // Immediately mask original console DOM at document-start to minimize flash.
  addGlobalStyle(`
    html, body { margin: 0 !important; padding: 0 !important; width: 100% !important; overflow-x: clip !important; }
    body > :not(#${HOST_ID}):not(#basalt-preline-copy-sink) { display: none !important; }
    #${HOST_ID} { display: block !important; width: 100% !important; min-height: 100dvh; }
  `);

  /* ---------- Scenario Metadata & Labels ---------- */
  const PRIMARY_SCENARIOS = [
    {
      quant: "stq-2.25",
      title: "日常主力",
      code: "STQ-2.25",
      mode: "ram+hybrid · 原生 MXFP8",
      eta: "约 4–4.5 分钟",
      speed: "~108 tok/s",
      metric: "10 领域 Top-1 95.35%（代码 97.1–98.5%）",
      desc: "综合能力与开机速度的最佳平衡，推荐作为日常默认主力。",
    },
    {
      quant: "stq-2.75",
      title: "满血旗舰",
      code: "STQ-2.75",
      mode: "ssd+hybrid · 原生 MXFP8",
      eta: "约 17–18 分钟",
      speed: "~95 tok/s",
      metric: "Wiki KLD 0.0519 · Top-1 96.71%",
      desc: "Colab G4 显存/内存容量下的最高精度，适合深度推理与复杂架构设计。",
    },
    {
      quant: "ud-iq1_m",
      title: "极速秒开",
      code: "UD-IQ1_M",
      mode: "ram+ram · 1-bit 动态量化",
      eta: "约 80 秒",
      speed: "~160 tok/s",
      metric: "100% VRAM+RAM 驻留 · 0 SSD 瓶颈",
      desc: "开机最快、吞吐最高，适合轻量问答、快速脚本与高频工具调用。",
    },
    {
      quant: "xylolabs-stq-2.7",
      title: "Q8_0 兜底",
      code: "Xylolabs STQ-2.7",
      mode: "ssd+hybrid · Q8_0 骨干",
      eta: "约 15–16 分钟",
      speed: "~95 tok/s",
      metric: "Wiki KLD 0.0952 · Q5_K Engram",
      desc: "原生 Q8_0 Abliteration 兼容路径，作为 MXFP8 方案的稳定备选。",
    },
  ];

  const EXTRA_QUANTS = [
    { quant: "ud-iq2_xxs", label: "ud-iq2_xxs（1017 旧版 · 2-bit）" },
    { quant: "1017-ud-iq1_m", label: "1017-ud-iq1_m（1017 旧版 · 1-bit）" },
    { quant: "custom", label: "custom（自定义 .basalt URL）" },
  ];

  const STEP_LABELS = {
    stage0: "检测到本地 NVMe 高速暂存区",
    plan: "计算 RAM / SSD 存储布局",
    patch: "下载 Abliteration 向量补丁 (43 KB)",
    engram_tail: "并行下载 Engram SSD 尾段",
    model: "下载模型 Backbone 权重",
    build: "准备 Basalt 引擎二进制",
    abliterate: "执行权重原位 Abliteration",
    loaded: "加载模型权重至 GPU VRAM + RAM",
    pinned: "回收 Backbone 临时存储空间",
    engram_finalize: "规划 Engram RAM 驻留窗口",
    engram: "加载 Engram 查表索引",
    engram_delta: "补齐 Engram SSD 增量段",
    warm: "完成首 Token 预热推理",
  };

  const CONTEXT_PRESETS = [
    { value: 131072, label: "128K" },
    { value: 262144, label: "262K" },
    { value: 524288, label: "512K" },
    { value: 1048576, label: "1M" },
  ];

  const DEFAULT_CONFIG_META = {
    profiles: {
      exact: { max_running: 0, routing_mode: "exact", vram_reserve_mib: 450 },
      solo: { max_running: 1, routing_mode: "exact", vram_reserve_mib: 400 },
      balanced: { max_running: 0, routing_mode: "balanced", vram_reserve_mib: 450 },
    },
    hot_fields: [
      "basalt.effort",
      "colab.idle_min",
      "colab.max_hours",
      "colab.orphan_boot_s",
      "colab.wait_gpu",
      "colab.wait_gpu_min",
      "proxy.strict_model",
    ],
  };

  /* ---------- Utilities ---------- */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function mmss(s) {
    const n = Math.max(0, Math.floor(Number(s) || 0));
    const h = Math.floor(n / 3600);
    const m = Math.floor((n % 3600) / 60);
    const sec = n % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
    return `${m}:${String(sec).padStart(2, "0")}`;
  }

  function formatCtx(n) {
    const v = Number(n) || 0;
    if (v >= 1048576) return (v / 1048576).toFixed(v % 1048576 === 0 ? 0 : 1) + "M";
    if (v >= 1024) return Math.round(v / 1024) + "K";
    return String(v);
  }

  function flattenConfig(cfg) {
    const out = {};
    if (!cfg) return out;
    for (const [sec, val] of Object.entries(cfg)) {
      if (val && typeof val === "object" && !Array.isArray(val)) {
        for (const [k, v] of Object.entries(val)) {
          if (v && typeof v === "object" && !Array.isArray(v)) {
            for (const [sk, sv] of Object.entries(v)) out[`${sec}.${k}.${sk}`] = sv;
          } else {
            out[`${sec}.${k}`] = v;
          }
        }
      }
    }
    return out;
  }

  function computeConfigDiff(saved, draft, hotFieldsSet) {
    if (!saved || !draft) return { hot: [], cold: [] };
    const a = flattenConfig(saved);
    const b = flattenConfig(draft);
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    const hot = [];
    const cold = [];
    for (const k of keys) {
      if (JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null)) {
        if (hotFieldsSet.has(k)) hot.push(k);
        else cold.push(k);
      }
    }
    return { hot, cold };
  }

  function stateLabel(state) {
    if (!state) return { text: "未知", cls: "off" };
    if (state === "off") return { text: "已关闭", cls: "off" };
    if (state === "starting") return { text: "启动中", cls: "starting" };
    if (state === "stopping") return { text: "停止中", cls: "stopping" };
    if (state.startsWith("ready")) {
      return {
        text: state.includes("reconnecting") ? "隧道重连中" : "运行中",
        cls: state.includes("reconnecting") ? "starting" : "ready",
      };
    }
    return { text: state, cls: "off" };
  }

  /* ---------- Preline UI Stylesheet (Shadow DOM Scoped) ---------- */
  const STYLES = `
    :host {
      --font-sans: "Inter", -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", sans-serif;
      --font-mono: ui-monospace, SFMono-Regular, "JetBrains Mono", Menlo, Consolas, monospace;

      --bg: #f8fafc;
      --surface: #ffffff;
      --surface-2: #f3f4f6;
      --surface-hover: #f9fafb;
      --surface-header: rgba(255, 255, 255, 0.88);
      --border: #e5e7eb;
      --border-strong: #d1d5db;
      --text: #111827;
      --text-2: #374151;
      --muted: #4b5563;

      --primary: #2563eb;
      --primary-hover: #1d4ed8;
      --primary-soft: rgba(37, 99, 235, 0.08);
      --primary-ring: rgba(37, 99, 235, 0.22);

      --success: #059669;
      --success-soft: rgba(5, 150, 105, 0.10);
      --warn: #d97706;
      --warn-soft: rgba(217, 119, 6, 0.11);
      --danger: #dc2626;
      --danger-hover: #b91c1c;
      --danger-soft: rgba(220, 38, 38, 0.10);

      --shadow-xs: 0 1px 2px rgba(15, 23, 42, 0.05);
      --shadow-sm: 0 1px 3px rgba(15, 23, 42, 0.07), 0 1px 2px -1px rgba(15, 23, 42, 0.05);
      --shadow-md: 0 10px 28px rgba(15, 23, 42, 0.12), 0 2px 6px rgba(15, 23, 42, 0.06);
      --shadow-lg: 0 20px 50px rgba(15, 23, 42, 0.18), 0 4px 14px rgba(15, 23, 42, 0.08);
      --toast-bg: rgba(255, 255, 255, 0.92);
      --backdrop-bg: rgba(15, 23, 42, 0.46);

      --radius-sm: 6px;
      --radius: 10px;
      --radius-lg: 12px;
      --radius-pill: 9999px;
      --ease-out: cubic-bezier(0.22, 1, 0.36, 1);
      --ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);

      color-scheme: light dark;
      display: block;
      min-height: 100dvh;
      background: var(--bg);
      color: var(--text);
      font-family: var(--font-sans);
      font-size: 14px;
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
    }

    :host([data-resolved-theme="dark"]) {
      --bg: #111317;
      --surface: #181b20;
      --surface-2: #21252c;
      --surface-hover: #252a33;
      --surface-header: rgba(24, 27, 32, 0.88);
      --border: #2a2f38;
      --border-strong: #3b424f;
      --text: #f3f4f6;
      --text-2: #d1d5db;
      --muted: #9ca3af;

      --primary: #3b82f6;
      --primary-hover: #2563eb;
      --primary-soft: rgba(59, 130, 246, 0.15);
      --primary-ring: rgba(59, 130, 246, 0.30);

      --success: #10b981;
      --success-soft: rgba(16, 185, 129, 0.15);
      --warn: #f59e0b;
      --warn-soft: rgba(245, 158, 11, 0.15);
      --danger: #ef4444;
      --danger-hover: #dc2626;
      --danger-soft: rgba(239, 68, 68, 0.15);

      --shadow-xs: 0 1px 2px rgba(0, 0, 0, 0.30);
      --shadow-sm: 0 2px 6px rgba(0, 0, 0, 0.38);
      --shadow-md: 0 14px 36px rgba(0, 0, 0, 0.52), 0 2px 8px rgba(0, 0, 0, 0.32);
      --shadow-lg: 0 24px 60px rgba(0, 0, 0, 0.68), 0 4px 16px rgba(0, 0, 0, 0.42);
      --toast-bg: rgba(24, 27, 32, 0.90);
      --backdrop-bg: rgba(0, 0, 0, 0.62);
    }

    *, *::before, *::after { box-sizing: border-box; }
    .hidden { display: none !important; }
    .tabular { font-variant-numeric: tabular-nums; }
    .mono { font-family: var(--font-mono); }
    .sr-only {
      position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
      overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
    }

    /* Focus rings (WCAG AA) */
    button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible, summary:focus-visible, a:focus-visible, [tabindex="0"]:focus-visible {
      outline: 2px solid var(--primary);
      outline-offset: 2px;
    }

    /* Buttons (Preline style) */
    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      padding: 7px 13px; border-radius: var(--radius-sm);
      border: 1px solid var(--border-strong); background: var(--surface); color: var(--text);
      font: 500 14px/1.3 var(--font-sans); text-decoration: none; cursor: pointer;
      box-shadow: var(--shadow-xs); white-space: nowrap;
      transition: background-color 160ms var(--ease-out), border-color 160ms var(--ease-out), color 160ms var(--ease-out), box-shadow 160ms var(--ease-out), transform 120ms var(--ease-out);
    }
    .btn:hover:not(:disabled) { background: var(--surface-hover); }
    @media (prefers-reduced-motion: no-preference) {
      .btn:active:not(:disabled) { transform: scale(0.975); }
    }
    .btn:disabled { opacity: 0.48; cursor: not-allowed; box-shadow: none; }
    .btn-sm { padding: 5px 10px; font-size: 13px; min-height: 28px; }
    .btn-icon { padding: 7px; width: 34px; height: 34px; }
    .btn-primary {
      background: var(--primary); border-color: var(--primary); color: #ffffff;
    }
    .btn-primary:hover:not(:disabled) {
      background: var(--primary-hover); border-color: var(--primary-hover);
      box-shadow: 0 4px 12px var(--primary-ring);
    }
    .btn-soft-primary {
      background: var(--primary-soft); border-color: transparent; color: var(--primary); box-shadow: none;
    }
    .btn-soft-primary:hover:not(:disabled) { background: var(--primary-ring); }
    .btn-warn {
      background: var(--warn-soft); border-color: transparent; color: var(--warn); box-shadow: none;
    }
    .btn-warn:hover:not(:disabled) { border-color: var(--warn); }
    .btn-danger {
      background: var(--danger); border-color: var(--danger); color: #ffffff;
    }
    .btn-danger:hover:not(:disabled) { background: var(--danger-hover); border-color: var(--danger-hover); }
    .btn-soft-danger {
      background: var(--danger-soft); border-color: transparent; color: var(--danger); box-shadow: none;
    }
    .btn-soft-danger:hover:not(:disabled) { border-color: var(--danger); }
    .btn-ghost {
      background: transparent; border-color: transparent; color: var(--muted); box-shadow: none;
    }
    .btn-ghost:hover:not(:disabled) { background: var(--surface-2); color: var(--text); }
    .btn[data-copied="true"] {
      background: var(--success-soft) !important;
      border-color: transparent !important;
      color: var(--success) !important;
    }

    /* Form Controls */
    .input, .select, .textarea {
      width: 100%; padding: 8px 11px; border-radius: var(--radius-sm);
      border: 1px solid var(--border-strong); background: var(--surface); color: var(--text);
      font: 400 14px/1.4 var(--font-sans);
      transition: border-color 150ms ease-out, box-shadow 150ms ease-out;
    }
    .input:focus, .select:focus, .textarea:focus {
      border-color: var(--primary);
      box-shadow: 0 0 0 3px var(--primary-ring);
      outline: none;
    }
    .input[aria-invalid="true"] {
      border-color: var(--danger);
      box-shadow: 0 0 0 3px var(--danger-soft);
    }
    .textarea {
      min-height: 280px; resize: vertical; font-family: var(--font-mono); font-size: 13px; line-height: 1.5;
    }
    .input-sm { padding: 6px 10px; font-size: 13px; }
    input[type="checkbox"] { accent-color: var(--primary); width: 16px; height: 16px; cursor: pointer; }
    input[type="range"] { accent-color: var(--primary); width: 100%; cursor: pointer; }

    /* Segmented Control (non-button cluster alternative) */
    .seg {
      display: inline-flex; padding: 3px; border-radius: 8px;
      background: var(--surface-2); border: 1px solid var(--border); gap: 2px;
    }
    .seg-item {
      position: relative;
    }
    .seg-item input {
      position: absolute; opacity: 0; inset: 0; margin: 0; cursor: pointer;
    }
    .seg-item span {
      display: inline-flex; align-items: center; justify-content: center; gap: 5px;
      padding: 5px 12px; border-radius: 6px; font-size: 13px; font-weight: 500;
      color: var(--muted); user-select: none;
      transition: background-color 150ms ease-out, color 150ms ease-out, box-shadow 150ms ease-out;
    }
    .seg-item input:checked + span {
      background: var(--surface); color: var(--text); box-shadow: var(--shadow-xs);
    }
    .seg-item input:focus-visible + span {
      outline: 2px solid var(--primary); outline-offset: 1px;
    }

    /* Preline Pill Toggle Switch */
    .switch-label {
      display: inline-flex; align-items: center; gap: 8px; cursor: pointer;
      font-size: 13px; font-weight: 500; color: var(--text-2); user-select: none;
    }
    input[type="checkbox"][switch] {
      appearance: none; -webkit-appearance: none;
      position: relative; flex-shrink: 0;
      width: 36px; height: 20px; margin: 0; border-radius: var(--radius-pill);
      background: var(--border-strong); border: 1px solid transparent;
      cursor: pointer; vertical-align: middle;
      transition: background-color 180ms var(--ease-out), box-shadow 180ms var(--ease-out);
    }
    input[type="checkbox"][switch]::before {
      content: ""; position: absolute; top: 1px; left: 1px;
      width: 16px; height: 16px; border-radius: var(--radius-pill);
      background: #ffffff; box-shadow: 0 1px 2px rgba(15, 23, 42, 0.24);
    }
    @media (prefers-reduced-motion: no-preference) {
      input[type="checkbox"][switch]::before {
        transition: transform 180ms var(--ease-out);
      }
    }
    input[type="checkbox"][switch]:checked { background: var(--primary); }
    input[type="checkbox"][switch]:checked::before { transform: translateX(16px); }
    input[type="checkbox"][switch]:hover:not(:disabled):not(:checked) { background: var(--muted); }
    input[type="checkbox"][switch]:disabled { opacity: 0.45; cursor: not-allowed; }
    @media (prefers-reduced-motion: reduce) {
      input[type="checkbox"][switch] { transition-duration: 80ms; }
    }

    /* Auth View */
    .auth-shell {
      min-height: 100dvh; display: grid; place-items: center; padding: 24px;
    }
    .auth-card {
      width: 100%; max-width: 420px; background: var(--surface);
      border: 1px solid var(--border); border-radius: 14px;
      box-shadow: var(--shadow-md); padding: 28px;
    }
    @media (prefers-reduced-motion: no-preference) {
      .auth-card { animation: viewEnter 260ms var(--ease-out) both; }
    }
    .auth-brand { display: flex; align-items: center; gap: 10px; margin-bottom: 18px; }
    .auth-title { margin: 0; font-size: 18px; font-weight: 700; letter-spacing: -0.02em; }
    .auth-sub { margin: 0 0 18px; color: var(--muted); font-size: 14px; }
    .auth-field { position: relative; margin-bottom: 14px; }
    .auth-field label { display: block; font-size: 13px; font-weight: 500; margin-bottom: 6px; color: var(--text-2); }
    .auth-err { color: var(--danger); font-size: 13px; min-height: 20px; margin: 8px 0 0; }
    .auth-footer { margin-top: 18px; padding-top: 14px; border-top: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center; font-size: 13px; color: var(--muted); }

    /* Application Shell (Preline Sidebar + Sticky Header) */
    .topbar {
      position: sticky; top: 0; z-index: 40;
      background: var(--surface-header); backdrop-filter: blur(10px);
      border-bottom: 1px solid var(--border);
    }
    .topbar-inner {
      max-width: 1360px; width: 100%; min-height: 60px; margin: 0 auto;
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      padding: 0 20px;
    }
    .topbar-left { display: flex; align-items: center; gap: 12px; min-width: 0; }
    .brand { display: inline-flex; align-items: center; gap: 9px; flex-shrink: 0; }
    .brand-name { font-size: 16px; font-weight: 700; letter-spacing: -0.02em; color: var(--text); }
    .status-dot-wrap {
      display: inline-flex; align-items: center; gap: 7px;
      padding: 4px 10px; border-radius: 9999px; font-size: 13px; font-weight: 600;
      border: 1px solid var(--border); background: var(--surface-2); color: var(--muted);
      flex-shrink: 0; transition: background-color 200ms var(--ease-out), color 200ms var(--ease-out);
    }
    .status-dot-wrap.ready { background: var(--success-soft); border-color: transparent; color: var(--success); }
    .status-dot-wrap.starting, .status-dot-wrap.stopping { background: var(--primary-soft); border-color: transparent; color: var(--primary); }
    .status-dot { position: relative; width: 8px; height: 8px; border-radius: 50%; background: currentColor; }
    @media (prefers-reduced-motion: no-preference) {
      .status-dot-wrap.ready .status-dot::after,
      .status-dot-wrap.starting .status-dot::after,
      .status-dot-wrap.stopping .status-dot::after {
        content: ""; position: absolute; inset: -3px; border-radius: 50%;
        border: 1.5px solid currentColor; opacity: 0;
        animation: statusPulse 2.4s cubic-bezier(0.22, 1, 0.36, 1) infinite;
      }
      .status-dot-wrap.starting .status-dot::after,
      .status-dot-wrap.stopping .status-dot::after {
        animation-duration: 1.5s;
      }
    }
    .topbar-model {
      font-size: 13px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .topbar-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
    .topbar-sep { width: 1px; height: 22px; background: var(--border); margin: 0 2px; }

    .shell {
      max-width: 1360px; margin: 0 auto;
      display: grid; grid-template-columns: 224px minmax(0, 1fr); gap: 24px;
      padding: 20px 20px 40px;
      align-items: start;
    }

    /* Sidebar Navigation */
    .sidebar {
      position: sticky; top: 80px;
      display: flex; flex-direction: column; gap: 4px;
    }
    .nav-btn {
      display: flex; align-items: center; gap: 10px; width: 100%;
      padding: 9px 12px; border-radius: 8px; border: 1px solid transparent;
      background: transparent; color: var(--text-2);
      font: 500 14px/1.3 var(--font-sans); text-align: left; cursor: pointer;
      transition: background-color 140ms ease-out, color 140ms ease-out;
    }
    .nav-btn:hover { background: var(--surface-2); color: var(--text); }
    .nav-btn[aria-current="page"] {
      background: var(--primary-soft); color: var(--primary); font-weight: 600;
    }
    .nav-btn svg { width: 17px; height: 17px; flex-shrink: 0; }
    .sidebar-foot {
      margin-top: 14px; padding: 12px; border-top: 1px solid var(--border);
      font-size: 13px; color: var(--muted); display: flex; flex-direction: column; gap: 6px;
    }
    .sidebar-kv { display: flex; justify-content: space-between; gap: 8px; }
    .sidebar-kv strong { color: var(--text-2); font-weight: 600; }

    /* Main Content Area */
    .main { min-width: 0; display: flex; flex-direction: column; gap: 18px; }

    /* Alerts */
    .alert {
      display: flex; align-items: flex-start; justify-content: space-between; gap: 12px;
      padding: 12px 16px; border-radius: var(--radius); border: 1px solid transparent;
      font-size: 14px;
    }
    .alert-danger { background: var(--danger-soft); border-color: rgba(220, 38, 38, 0.25); color: var(--danger); }

    /* KPI Strip (Preline 4-col Stat Cards) */
    .kpi-grid {
      display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px;
    }
    .kpi-card {
      background: var(--surface); border: 1px solid var(--border);
      border-radius: var(--radius-lg); padding: 16px 18px; box-shadow: var(--shadow-xs);
      transition: border-color 180ms var(--ease-out), box-shadow 180ms var(--ease-out);
    }
    .kpi-card:hover { border-color: var(--border-strong); box-shadow: var(--shadow-sm); }
    .kpi-label { font-size: 13px; font-weight: 500; color: var(--muted); margin: 0 0 6px; }
    .kpi-value { font-size: 22px; font-weight: 700; letter-spacing: -0.02em; color: var(--text); margin: 0; line-height: 1.25; }
    .kpi-sub { font-size: 13px; color: var(--muted); margin: 6px 0 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

    /* Surface Card */
    .card {
      background: var(--surface); border: 1px solid var(--border);
      border-radius: var(--radius-lg); box-shadow: var(--shadow-xs);
    }
    .card-head {
      padding: 16px 20px; border-bottom: 1px solid var(--border);
      display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
    }
    .card-head h2 { margin: 0; font-size: 16px; font-weight: 600; letter-spacing: -0.01em; color: var(--text); }
    .card-head p { margin: 2px 0 0; font-size: 13px; color: var(--muted); }
    .card-body { padding: 18px 20px; }
    .card-foot {
      padding: 14px 20px; border-top: 1px solid var(--border); background: var(--surface-hover);
      border-radius: 0 0 var(--radius-lg) var(--radius-lg);
      display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
    }

    /* Boot Stepper */
    .progress-track {
      height: 6px; border-radius: 9999px; background: var(--surface-2); overflow: hidden; margin-bottom: 14px;
    }
    .progress-fill {
      position: relative; overflow: hidden;
      height: 100%; border-radius: 9999px; background: var(--primary);
      transition: width 320ms var(--ease-out), background-color 240ms ease-out;
    }
    .progress-fill.done { background: var(--success); }
    @media (prefers-reduced-motion: no-preference) {
      .progress-fill:not(.done)::after {
        content: ""; position: absolute; inset: 0;
        background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.35) 50%, transparent 100%);
        transform: translateX(-100%);
        animation: barShimmer 1.8s ease-in-out infinite;
      }
    }
    .step-list {
      list-style: none; margin: 0; padding: 0;
      display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 8px 16px;
    }
    .step-item {
      display: flex; align-items: center; gap: 9px; font-size: 13px; color: var(--text-2);
      padding: 4px 0;
    }
    .step-icon {
      width: 18px; height: 18px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center;
      background: var(--success-soft); color: var(--success); flex-shrink: 0; font-size: 11px; font-weight: 700;
    }
    .step-time { margin-left: auto; color: var(--muted); font-size: 13px; }

    /* Scenario Radio Cards (Preline Radio Card Group) */
    .scenario-grid {
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px;
    }
    .sc-card {
      position: relative; display: flex; flex-direction: column; gap: 6px;
      padding: 15px 16px; border-radius: var(--radius);
      border: 1.5px solid var(--border); background: var(--surface);
      cursor: pointer;
      transition: border-color 160ms var(--ease-out), background-color 160ms var(--ease-out), box-shadow 180ms var(--ease-out), transform 180ms var(--ease-out);
    }
    .sc-card:hover { border-color: var(--border-strong); background: var(--surface-hover); box-shadow: var(--shadow-sm); }
    @media (prefers-reduced-motion: no-preference) {
      .sc-card:hover { transform: translateY(-1px); }
      .sc-card:active { transform: translateY(0); }
    }
    .sc-card input[type="radio"] {
      position: absolute; opacity: 0; inset: 0; margin: 0; cursor: pointer;
    }
    .sc-card.selected {
      border-color: var(--primary); background: var(--primary-soft);
      box-shadow: 0 0 0 1px var(--primary), var(--shadow-xs);
    }
    .sc-card:has(input:focus-visible) {
      outline: 2px solid var(--primary); outline-offset: 2px;
    }
    .sc-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .sc-title-row { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
    .sc-title { font-size: 15px; font-weight: 600; color: var(--text); }
    .sc-code { font-size: 13px; font-family: var(--font-mono); color: var(--primary); font-weight: 500; }
    .sc-radio-dot {
      width: 18px; height: 18px; border-radius: 50%; border: 1.5px solid var(--border-strong);
      display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
      background: var(--surface);
      transition: border-color 160ms var(--ease-out), background-color 160ms var(--ease-out);
    }
    .sc-radio-dot::after {
      content: ""; width: 6px; height: 6px; border-radius: 50%; background: #fff;
      transform: scale(0); opacity: 0;
      transition: opacity 120ms ease-out;
    }
    @media (prefers-reduced-motion: no-preference) {
      .sc-radio-dot::after {
        transition: transform 200ms var(--ease-spring), opacity 140ms ease-out;
      }
    }
    .sc-card.selected .sc-radio-dot {
      border-color: var(--primary); background: var(--primary);
    }
    .sc-card.selected .sc-radio-dot::after {
      transform: scale(1); opacity: 1;
    }
    .sc-desc { margin: 0; font-size: 13px; color: var(--text-2); }
    .sc-meta {
      display: flex; flex-wrap: wrap; gap: 6px 14px; margin-top: 2px;
      font-size: 13px; color: var(--muted);
    }

    /* Inline Control Strip inside Overview Card */
    .control-strip {
      margin-top: 18px; padding-top: 18px; border-top: 1px solid var(--border);
      display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px;
    }
    .ctrl-block { display: flex; flex-direction: column; gap: 8px; }
    .ctrl-label { font-size: 13px; font-weight: 600; color: var(--text); display: flex; justify-content: space-between; align-items: center; }
    .ctrl-hint { font-size: 13px; color: var(--muted); }
    .control-strip .seg { width: 100%; }
    .control-strip .seg-item { flex: 1; }
    .control-strip .seg-item span { width: 100%; }

    /* Visual Form Sections */
    .form-section { padding: 18px 20px; border-bottom: 1px solid var(--border); }
    .form-section:last-child { border-bottom: 0; }
    .form-section h3 { margin: 0 0 14px; font-size: 15px; font-weight: 600; color: var(--text); }
    .form-grid {
      display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px 16px;
    }
    .field { display: flex; flex-direction: column; gap: 6px; }
    .field label { font-size: 13px; font-weight: 500; color: var(--text-2); }
    .field-help { font-size: 13px; color: var(--muted); }
    .field-span-2 { grid-column: span 2; }

    /* Accordion / Details (modern-web-guidance accordion) */
    details.preline-acc,
    #bootDetails {
      interpolate-size: allow-keywords;
    }
    details.preline-acc {
      border-top: 1px solid var(--border);
    }
    details.preline-acc > summary {
      list-style: none; cursor: pointer; padding: 14px 20px;
      display: flex; align-items: center; gap: 8px;
      font-size: 14px; font-weight: 600; color: var(--text-2);
      transition: background-color 140ms ease-out;
    }
    details.preline-acc > summary::-webkit-details-marker { display: none; }
    details.preline-acc > summary:hover { background: var(--surface-hover); color: var(--text); }
    details.preline-acc > summary::before {
      content: ""; width: 14px; height: 14px; flex-shrink: 0;
      background: currentColor;
      mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' d='M4 6l4 4 4-4'/%3E%3C/svg%3E") no-repeat center / contain;
      rotate: -90deg;
    }
    @media (prefers-reduced-motion: no-preference) {
      details.preline-acc > summary::before { transition: rotate 180ms ease-out; }
    }
    details.preline-acc[open] > summary::before { rotate: 0deg; }
    details.preline-acc::details-content,
    #bootDetails::details-content {
      overflow: clip;
      contain: layout;
    }
    details.preline-acc:not([open])::details-content,
    #bootDetails:not([open])::details-content {
      block-size: 0;
    }
    @media (prefers-reduced-motion: no-preference) {
      details.preline-acc::details-content,
      #bootDetails::details-content {
        transition-property: block-size, content-visibility;
        transition-duration: 240ms;
        transition-timing-function: var(--ease-out);
        transition-behavior: allow-discrete;
      }
    }
    .acc-body { padding: 0 20px 18px; }

    /* Accessible Tabs (modern-web-guidance tabs: border indicator, single row scroll) */
    .tablist {
      display: flex; overflow-x: auto; gap: 4px;
      border-bottom: 1px solid var(--border); padding: 0 20px;
      scrollbar-width: none;
    }
    .tablist::-webkit-scrollbar { display: none; }
    .tab-btn {
      position: relative; flex: none; padding: 11px 14px;
      background: transparent; border: 0; color: var(--muted);
      font: 500 14px/1.3 var(--font-sans); cursor: pointer;
      transition: color 160ms var(--ease-out);
    }
    .tab-btn::after {
      content: ""; position: absolute; inset: auto 8px 0 8px;
      border-bottom: 2px solid var(--primary); border-radius: 2px 2px 0 0;
      transform: scaleX(0); opacity: 0;
      transition: opacity 120ms ease-out;
    }
    @media (prefers-reduced-motion: no-preference) {
      .tab-btn::after {
        transition: transform 200ms var(--ease-out), opacity 160ms ease-out;
      }
    }
    .tab-btn:hover { color: var(--text); }
    .tab-btn[aria-selected="true"] { color: var(--primary); }
    .tab-btn[aria-selected="true"]::after { transform: scaleX(1); opacity: 1; }

    /* Page Vertical Stack */
    .page-stack { display: flex; flex-direction: column; gap: 18px; }

    /* Quick-Fill Key-Value Panel (Overview & Clients) */
    .qf-strip {
      border-bottom: 1px solid var(--border);
      background: var(--surface-hover);
    }
    .qf-head {
      padding: 12px 20px; border-bottom: 1px solid var(--border);
      display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
    }
    .qf-head-title {
      display: flex; align-items: center; gap: 8px;
      font-size: 13px; font-weight: 600; color: var(--text-2);
    }
    .qf-badge {
      display: inline-flex; align-items: center;
      padding: 2px 8px; border-radius: var(--radius-pill);
      background: var(--primary-soft); color: var(--primary);
      font-size: 12px; font-weight: 500;
    }
    .qf-list { display: flex; flex-direction: column; margin: 0; }
    .qf-row {
      display: grid; grid-template-columns: 168px minmax(0, 1fr);
      align-items: center; gap: 12px;
      padding: 10px 20px; border-bottom: 1px solid var(--border);
      transition: background-color 140ms ease-out;
    }
    .qf-row:last-child { border-bottom: 0; }
    .qf-row:hover { background: var(--surface-2); }
    .qf-k { font-size: 13px; font-weight: 500; color: var(--muted); }
    .qf-dd {
      margin: 0; display: flex; align-items: center; justify-content: space-between;
      gap: 12px; min-width: 0;
    }
    .qf-v {
      font-family: var(--font-mono); font-size: 13px; color: var(--text);
      min-width: 0; word-break: break-all; line-height: 1.45;
    }
    .qf-v.is-url { color: var(--primary); }
    .qf-actions { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }

    /* Code Pre */
    pre.code-box {
      margin: 0; padding: 14px 16px; border-radius: var(--radius);
      border: 1px solid var(--border); background: var(--surface-2); color: var(--text);
      font: 400 13px/1.55 var(--font-mono);
      max-height: 340px; overflow: auto; white-space: pre-wrap; word-break: break-word;
    }
    pre.log-box {
      max-height: 440px; white-space: pre-wrap; word-break: break-word;
    }

    /* Chart & Responsive Table (modern-web-guidance responsive-table) */
    .cu-chart-wrap { position: relative; padding-top: 22px; }
    .cu-peak {
      position: absolute; top: 0; left: 0; font-size: 12px; color: var(--muted);
    }
    .cu-plot { position: relative; height: 128px; }
    .cu-guides {
      position: absolute; inset: 0 0 22px 0; pointer-events: none;
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .cu-guides span { display: block; border-top: 1px dashed var(--border); }
    .cu-guides span:last-child { border-top-style: solid; }
    .cu-bars {
      position: relative; z-index: 1;
      display: grid; grid-template-columns: repeat(14, minmax(0, 1fr)); gap: 8px;
      align-items: end; height: 100%; padding: 0 4px;
    }
    .cu-col { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; height: 100%; gap: 6px; min-width: 0; }
    .cu-bar-track { flex: 1; width: 100%; display: flex; align-items: flex-end; justify-content: center; }
    .cu-bar {
      width: 100%; max-width: 34px; border-radius: 5px 5px 2px 2px; background: var(--primary);
      transform-origin: bottom;
      transition: opacity 150ms ease-out, filter 150ms ease-out;
    }
    @media (prefers-reduced-motion: no-preference) {
      .cu-bar:not(.zero) {
        animation: barRise 340ms var(--ease-out) both;
        animation-delay: calc(var(--i, 0) * 18ms);
      }
    }
    .cu-bar.zero { background: var(--border); height: 3px !important; }
    .cu-bar:hover { opacity: 0.88; filter: brightness(1.06); }
    .cu-date { font-size: 12px; color: var(--muted); white-space: nowrap; height: 16px; line-height: 16px; }
    .cu-empty-overlay {
      position: absolute; inset: 0 0 24px 0; z-index: 2;
      display: flex; align-items: center; justify-content: center; pointer-events: none;
      font-size: 13px; color: var(--muted);
    }
    .toolbar-bar {
      padding: 12px 20px; border-bottom: 1px solid var(--border); background: var(--surface-hover);
      display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
    }
    .boot-compact-summary {
      list-style: none; cursor: pointer; padding: 12px 18px;
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      font-size: 14px; font-weight: 500; color: var(--text-2);
    }
    .boot-compact-summary::-webkit-details-marker { display: none; }
    .boot-compact-summary:hover { background: var(--surface-hover); border-radius: var(--radius-lg); }
    .table-wrapper {
      overflow: auto; max-inline-size: 100%; max-block-size: 360px;
      container-type: inline-size;
    }
    table.data-table {
      width: 100%; border-collapse: separate; border-spacing: 0;
      font-size: 14px;
    }
    table.data-table thead { position: sticky; top: 0; z-index: 1; background: var(--surface-hover); }
    table.data-table th {
      text-align: left; padding: 10px 14px; font-size: 13px; font-weight: 600; color: var(--muted);
      border-bottom: 1px solid var(--border);
    }
    table.data-table td {
      padding: 10px 14px; border-bottom: 1px solid var(--border); color: var(--text-2);
    }
    table.data-table tbody tr:last-child td { border-bottom: 0; }
    table.data-table tbody tr:hover td { background: var(--surface-hover); }

    @container (width < 520px) {
      table.data-table, table.data-table thead, table.data-table tbody, table.data-table tr, table.data-table td {
        display: block;
      }
      table.data-table thead { display: none; }
      table.data-table tr {
        padding: 10px 14px; border-bottom: 1px solid var(--border);
      }
      table.data-table td {
        padding: 3px 0; border-bottom: 0; display: flex; justify-content: space-between; gap: 12px;
      }
      table.data-table td::before {
        content: attr(data-label); color: var(--muted); font-weight: 500;
      }
    }

    /* Native Confirm Modal Dialog (modern-web-guidance: top-layer motion + light-dismiss + overscroll lock) */
    dialog.confirm-dlg {
      padding: 0; border: 1px solid var(--border); border-radius: 14px;
      background: var(--surface); color: var(--text); max-width: 440px; width: calc(100% - 32px);
      box-shadow: var(--shadow-lg); overflow: hidden;
      opacity: 0;
      transition-property: opacity, transform, display, overlay;
      transition-duration: 220ms;
      transition-timing-function: var(--ease-out);
      transition-behavior: allow-discrete;
    }
    dialog.confirm-dlg:modal { overscroll-behavior: contain; }
    @media (prefers-reduced-motion: no-preference) {
      dialog.confirm-dlg { transform: translateY(10px) scale(0.96); }
    }
    dialog.confirm-dlg[open]:where(:not([data-closing])) {
      opacity: 1;
      @starting-style { opacity: 0; }
      @media (prefers-reduced-motion: no-preference) {
        transform: translateY(0) scale(1);
        @starting-style { transform: translateY(10px) scale(0.96); }
      }
    }
    dialog.confirm-dlg::backdrop {
      overflow: hidden; overscroll-behavior: contain;
      background-color: rgba(15, 23, 42, 0);
      backdrop-filter: blur(0px);
      transition-property: background-color, backdrop-filter, display, overlay;
      transition-duration: 220ms;
      transition-timing-function: ease-out;
      transition-behavior: allow-discrete;
    }
    dialog.confirm-dlg[open]:where(:not([data-closing]))::backdrop {
      background-color: var(--backdrop-bg);
      backdrop-filter: blur(4px);
    }
    @starting-style {
      dialog.confirm-dlg[open]:where(:not([data-closing]))::backdrop {
        background-color: rgba(15, 23, 42, 0);
        backdrop-filter: blur(0px);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      dialog.confirm-dlg, dialog.confirm-dlg::backdrop { transition-duration: 100ms; }
    }
    .dlg-body {
      position: relative; padding: 22px 22px 18px;
      display: flex; align-items: flex-start; gap: 14px;
    }
    .dlg-icon {
      width: 40px; height: 40px; border-radius: var(--radius-pill); flex-shrink: 0;
      display: inline-flex; align-items: center; justify-content: center;
      background: var(--danger-soft); color: var(--danger);
    }
    .dlg-icon.info { background: var(--primary-soft); color: var(--primary); }
    .dlg-content { flex: 1; min-width: 0; padding-right: 22px; }
    .dlg-content h3 { margin: 0 0 6px; font-size: 16px; font-weight: 600; color: var(--text); letter-spacing: -0.01em; }
    .dlg-content p { margin: 0; font-size: 14px; color: var(--muted); line-height: 1.55; }
    .dlg-x {
      position: absolute; top: 14px; right: 14px;
      width: 28px; height: 28px; border-radius: var(--radius-pill);
      border: 0; background: transparent; color: var(--muted); cursor: pointer;
      display: inline-flex; align-items: center; justify-content: center;
      transition: background-color 140ms ease-out, color 140ms ease-out;
    }
    .dlg-x:hover { background: var(--surface-2); color: var(--text); }
    .dlg-foot {
      padding: 13px 20px; border-top: 1px solid var(--border); background: var(--surface-hover);
      display: flex; justify-content: flex-end; gap: 8px;
    }

    /* Toast Region (modern-web-guidance: glass floating toasts + entry/exit motion + progress bar) */
    .toast-region {
      position: fixed; right: 20px; bottom: 20px; z-index: 60;
      display: flex; flex-direction: column; gap: 10px; max-width: 390px; width: calc(100% - 32px);
      pointer-events: none;
    }
    .toast-item {
      pointer-events: auto; position: relative; overflow: hidden;
      display: flex; align-items: center; gap: 10px;
      padding: 12px 12px 13px 14px; border-radius: 12px;
      background: var(--toast-bg); backdrop-filter: blur(12px);
      border: 1px solid var(--border); box-shadow: var(--shadow-md);
      font-size: 13px; color: var(--text);
      opacity: 1;
      transition-property: opacity, translate, scale;
      transition-duration: 240ms;
      transition-timing-function: var(--ease-out);
    }
    @media (prefers-reduced-motion: no-preference) {
      .toast-item { translate: 0 0; scale: 1; }
      @starting-style {
        .toast-item { opacity: 0; translate: 16px 0; scale: 0.97; }
      }
      .toast-item[data-closing] {
        opacity: 0; translate: 20px 0; scale: 0.96;
        transition-duration: 180ms; transition-timing-function: ease-in;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .toast-item { transition-duration: 100ms; }
      @starting-style { .toast-item { opacity: 0; } }
      .toast-item[data-closing] { opacity: 0; transition-duration: 100ms; }
    }
    .toast-icon {
      width: 22px; height: 22px; border-radius: var(--radius-pill); flex-shrink: 0;
      display: inline-flex; align-items: center; justify-content: center;
    }
    .toast-item.ok .toast-icon { background: var(--success-soft); color: var(--success); }
    .toast-item.warn .toast-icon { background: var(--warn-soft); color: var(--warn); }
    .toast-item.err .toast-icon { background: var(--danger-soft); color: var(--danger); }
    .toast-item.info .toast-icon { background: var(--primary-soft); color: var(--primary); }
    .toast-msg { flex: 1; min-width: 0; word-break: break-word; line-height: 1.45; font-weight: 500; }
    .toast-close {
      flex-shrink: 0; width: 24px; height: 24px; border-radius: var(--radius-pill);
      display: inline-flex; align-items: center; justify-content: center;
      background: transparent; border: 0; color: var(--muted); cursor: pointer;
      transition: background-color 140ms ease-out, color 140ms ease-out;
    }
    .toast-close:hover { background: var(--surface-2); color: var(--text); }
    .toast-bar {
      position: absolute; left: 0; right: 0; bottom: 0; height: 2px;
      transform-origin: left; opacity: 0.7; pointer-events: none;
    }
    .toast-item.ok .toast-bar { background: var(--success); }
    .toast-item.warn .toast-bar { background: var(--warn); }
    .toast-item.err .toast-bar { background: var(--danger); }
    .toast-item.info .toast-bar { background: var(--primary); }
    @media (prefers-reduced-motion: no-preference) {
      .toast-bar { animation: toastBar var(--toast-dur, 4500ms) linear forwards; }
      .toast-item:is(:hover, :focus-within) .toast-bar { animation-play-state: paused; }
    }

    /* Keyframes & View Transitions */
    @keyframes viewEnter {
      from { opacity: 0; transform: translateY(6px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @keyframes panelFade {
      from { opacity: 0.45; }
      to { opacity: 1; }
    }
    @keyframes statusPulse {
      0% { transform: scale(0.9); opacity: 0.7; }
      100% { transform: scale(2.1); opacity: 0; }
    }
    @keyframes barShimmer {
      0% { transform: translateX(-100%); }
      100% { transform: translateX(100%); }
    }
    @keyframes barRise {
      from { transform: scaleY(0.12); opacity: 0.4; }
      to { transform: scaleY(1); opacity: 1; }
    }
    @keyframes toastBar {
      from { transform: scaleX(1); }
      to { transform: scaleX(0); }
    }
    @media (prefers-reduced-motion: no-preference) {
      .view-enter { animation: viewEnter 200ms var(--ease-out) both; }
      .panel-fade { animation: panelFade 160ms ease-out both; }
    }
    @media (prefers-reduced-motion: reduce) {
      .view-enter { animation: panelFade 100ms ease-out both; }
    }

    .row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .between { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
    .split-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
    .dirty-note { font-size: 13px; color: var(--warn); font-weight: 500; }
    .clean-note { font-size: 13px; color: var(--muted); }

    /* Responsive Breakpoints */
    @media (max-width: 1060px) {
      .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .control-strip { grid-template-columns: 1fr; }
      .form-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 860px) {
      .topbar-inner { padding: 10px 14px; min-height: 56px; flex-wrap: wrap; gap: 8px; }
      .topbar-left { width: 100%; justify-content: space-between; }
      .topbar-right { width: 100%; flex-wrap: wrap; flex-shrink: 1; gap: 6px; }
      .topbar-sep { display: none; }
      .topbar-model { display: none; }
      .shell { grid-template-columns: 1fr; padding: 14px 12px 36px; gap: 14px; }
      .sidebar {
        position: static; flex-direction: row; overflow-x: auto; padding-bottom: 4px;
        border-bottom: 1px solid var(--border); scrollbar-width: none;
      }
      .sidebar::-webkit-scrollbar { display: none; }
      .nav-btn { width: auto; flex: none; padding: 8px 12px; }
      .sidebar-foot { display: none; }
      .kpi-grid { gap: 10px; }
      .kpi-card { padding: 13px 14px; }
      .kpi-value { font-size: 19px; }
      .scenario-grid { grid-template-columns: 1fr; }
      .split-2 { grid-template-columns: 1fr; }
      .form-grid { grid-template-columns: 1fr; }
      .field-span-2 { grid-column: auto; }
      .cu-bars { gap: 4px; }
      .cu-date { font-size: 11px; }
      .toolbar-bar { padding: 10px 14px; }
      .qf-head { padding: 10px 14px; }
      .qf-row {
        grid-template-columns: 1fr;
        gap: 4px; padding: 10px 14px;
      }
      .qf-dd { gap: 8px; }
      .toast-region { left: 12px; right: 12px; bottom: 12px; width: auto; max-width: none; }
    }
  `;

  /* ---------- Inline SVG Icons ---------- */
  const ICONS = {
    logo: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect width="24" height="24" rx="6" fill="var(--primary)"/><path d="M12 5.5L18 9v6l-6 3.5L6 15V9l6-3.5Z" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 12l6-3M12 12v6.5M12 12L6 9" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
    overview: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>`,
    config: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.08a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>`,
    clients: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
    usage: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v18h18"/><rect x="7" y="10" width="3" height="7" rx="0.5"/><rect x="12" y="6" width="3" height="11" rx="0.5"/><rect x="17" y="13" width="3" height="4" rx="0.5"/></svg>`,
    sun: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`,
    moon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
    play: `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>`,
    stop: `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>`,
    refresh: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>`,
    check: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`,
    warn: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
    err: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
    info: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`,
    close: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
    dlgWarn: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
    dlgInfo: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`,
  };

  /* ---------- Application State & Mount ---------- */
  function bootApp() {
    if (document.getElementById(HOST_ID)) return;

    // Ensure document has color-scheme meta for native scrollbars & controls (modern-web-guidance).
    let metaCS = document.querySelector('meta[name="color-scheme"]');
    if (!metaCS && document.head) {
      metaCS = document.createElement("meta");
      metaCS.name = "color-scheme";
      metaCS.content = "light dark";
      document.head.appendChild(metaCS);
    }

    const host = document.createElement("div");
    host.id = HOST_ID;
    const shadow = host.attachShadow({ mode: "open" });

    const state = {
      apiKey: safeStorageGet(localStorage, STORAGE_KEY) || "",
      page: "overview", // overview | config | clients | usage
      status: null,
      lastBaseState: null,
      lastEndpointSig: null,
      configMeta: clone(DEFAULT_CONFIG_META),
      savedConfig: null,
      draftConfig: null,
      rawToml: "",
      configPath: "",
      clientsData: null,
      activeClientId: "dsh",
      envShell: "sh",
      keyRevealed: false,
      isRemoteOrigin: location.hostname !== "127.0.0.1" && location.hostname !== "localhost",
      usePublicOrigin: location.hostname !== "127.0.0.1" && location.hostname !== "localhost",
      usageData: null,
      logsLocal: "",
      logsVm: "",
      includeVmLogs: false,
      logQuery: "",
      logLevel: "all", // all | warn | steps
      busyAction: false,
      sseAbort: null,
      invalidFields: new Set(),
    };

    /* ----- Theme Management (modern-web-guidance dark-mode-toggle) ----- */
    const mqlDark = window.matchMedia("(prefers-color-scheme: dark)");
    function resolveTheme() {
      const stored = safeStorageGet(localStorage, THEME_KEY);
      if (stored === "light" || stored === "dark") return stored;
      return mqlDark.matches ? "dark" : "light";
    }
    function applyTheme() {
      const stored = safeStorageGet(localStorage, THEME_KEY);
      const resolved = resolveTheme();
      host.setAttribute("data-resolved-theme", resolved);
      host.style.colorScheme = stored === "light" || stored === "dark" ? stored : "light dark";
      if (metaCS) metaCS.content = stored === "light" || stored === "dark" ? stored : "light dark";
      const btn = shadow.getElementById("btnTheme");
      if (btn) {
        btn.innerHTML = resolved === "dark" ? ICONS.sun : ICONS.moon;
        btn.title = resolved === "dark" ? "切换到浅色主题" : "切换到深色主题";
        btn.setAttribute("aria-label", btn.title);
      }
    }
    function toggleTheme() {
      const target = resolveTheme() === "dark" ? "light" : "dark";
      const sys = mqlDark.matches ? "dark" : "light";
      // Remove stored override when reverting back to system preference (modern-web-guidance).
      if (target === sys) safeStorageRemove(localStorage, THEME_KEY);
      else safeStorageSet(localStorage, THEME_KEY, target);
      applyTheme();
    }
    mqlDark.addEventListener("change", applyTheme);
    window.addEventListener("storage", (e) => {
      if (e.key === THEME_KEY) applyTheme();
    });

    /* ----- Static Shell Template ----- */
    shadow.innerHTML = `
      <style>${STYLES}</style>

      <!-- Auth View -->
      <div id="authView" class="auth-shell hidden">
        <div class="auth-card">
          <div class="auth-brand">
            ${ICONS.logo}
            <h1 class="auth-title">Basalt Console</h1>
          </div>
          <p class="auth-sub">请输入本地 API Key（来自 <code>basalt-colab status</code>）。密钥仅保存在当前浏览器的 <code>localStorage</code> 中。</p>
          <form id="authForm">
            <div class="auth-field">
              <label for="authKeyInput">API Key</label>
              <input id="authKeyInput" class="input mono" type="password" placeholder="sk-ds41-..." autocomplete="off" required>
            </div>
            <button type="submit" class="btn btn-primary" style="width:100%;">连接控制台</button>
          </form>
          <p id="authErr" class="auth-err" role="alert"></p>
          <div class="auth-footer">
            <span>Preline UI 脚本接管模式</span>
            <button type="button" class="btn btn-ghost btn-sm" id="authBypassBtn">切回原版控制台</button>
          </div>
        </div>
      </div>

      <!-- Main Workspace Shell -->
      <div id="appView" class="hidden">
        <header class="topbar">
          <div class="topbar-inner">
            <div class="topbar-left">
              <span class="brand">
                ${ICONS.logo}
                <span class="brand-name">Basalt Console</span>
              </span>
              <span id="topStatusPill" class="status-dot-wrap off">
                <span class="status-dot"></span>
                <span id="topStatusText">已关闭</span>
              </span>
              <span id="topModelSummary" class="topbar-model">正在同步状态...</span>
            </div>
            <div class="topbar-right">
              <label class="switch-label" title="开启后当 G4 暂无空闲配额时自动排队重试">
                <input id="topWaitGpu" type="checkbox" role="switch" switch disabled>
                <span>等待 GPU</span>
              </label>
              <button type="button" id="btnStartG4" class="btn btn-primary btn-sm">${ICONS.play} 启动 G4</button>
              <button type="button" id="btnRestartG4" class="btn btn-warn btn-sm hidden">${ICONS.refresh} 重启 G4</button>
              <button type="button" id="btnStopG4" class="btn btn-soft-danger btn-sm hidden" disabled>${ICONS.stop} 停止</button>
              <a id="btnWebUi" class="btn btn-sm hidden" href="/" target="_blank" rel="noopener">Basalt Web UI</a>
              <span class="topbar-sep" aria-hidden="true"></span>
              <button type="button" id="btnTheme" class="btn btn-ghost btn-icon" title="切换主题" aria-label="切换主题">${ICONS.moon}</button>
              <button type="button" id="btnSwitchOrig" class="btn btn-ghost btn-sm" title="临时切回原作者原生 /_console 页面">原版</button>
              <button type="button" id="btnLogout" class="btn btn-ghost btn-sm">退出</button>
            </div>
          </div>
        </header>

        <div class="shell">
          <nav class="sidebar" aria-label="控制台导航">
            <button type="button" class="nav-btn" data-nav="overview" aria-current="page">${ICONS.overview} 总览与场景</button>
            <button type="button" class="nav-btn" data-nav="config">${ICONS.config} 参数配置</button>
            <button type="button" class="nav-btn" data-nav="clients">${ICONS.clients} 客户端接入</button>
            <button type="button" class="nav-btn" data-nav="usage">${ICONS.usage} 账单与日志</button>

            <div class="sidebar-foot" aria-label="当前引擎摘要">
              <div class="sidebar-kv"><span>当前 Quant</span><strong id="sideQuant" class="mono">—</strong></div>
              <div class="sidebar-kv"><span>策略模式</span><strong id="sideUncensor">—</strong></div>
              <div class="sidebar-kv"><span>Basalt 版本</span><strong id="sideRef" class="mono">—</strong></div>
              <div class="sidebar-kv"><span>上下文</span><strong id="sideCtx" class="tabular">—</strong></div>
            </div>
          </nav>

          <main class="main">
            <!-- Global Error Banner -->
            <div id="errBanner" class="alert alert-danger hidden" role="alert">
              <span id="errText"></span>
            </div>

            <!-- Live KPI Strip (Always visible above workspace views) -->
            <section class="kpi-grid" aria-label="实时运行指标">
              <div class="kpi-card">
                <p class="kpi-label">推理吞吐</p>
                <p id="kpiSpeed" class="kpi-value tabular">—</p>
                <p id="kpiHit" class="kpi-sub tabular">VRAM 命中 — · PCIe —</p>
              </div>
              <div class="kpi-card">
                <p class="kpi-label">活跃与空闲</p>
                <p id="kpiActivity" class="kpi-value tabular">已关闭</p>
                <p id="kpiIdle" class="kpi-sub tabular">发送请求或点击启动 G4 开机</p>
              </div>
              <div class="kpi-card">
                <p class="kpi-label">本次会话消耗</p>
                <p id="kpiSessionCu" class="kpi-value tabular">0.00 CU</p>
                <p id="kpiRan" class="kpi-sub tabular">关机状态 0 CU 计费</p>
              </div>
              <div class="kpi-card">
                <p class="kpi-label">本月累计 CU</p>
                <p id="kpiMonthCu" class="kpi-value tabular">—</p>
                <p id="kpiTotals" class="kpi-sub tabular">正在加载账单...</p>
              </div>
            </section>

            <!-- Boot Progress Card (Expanded during boot; collapsible compact summary when ready on overview) -->
            <section id="bootCard" class="card hidden" aria-label="启动进度">
              <details id="bootDetails" open>
                <summary class="boot-compact-summary">
                  <span class="row" style="gap:8px;">
                    <strong id="bootTitle" style="color:var(--text);">G4 启动进度</strong>
                    <span id="bootStageText" class="ctrl-hint">正在准备环境...</span>
                  </span>
                  <span id="bootPct" class="mono tabular" style="font-size:13px;font-weight:600;color:var(--primary);">0%</span>
                </summary>
                <div class="card-body" style="padding-top:4px;border-top:1px solid var(--border);">
                  <div class="progress-track"><div id="bootBar" class="progress-fill" style="width:0%;"></div></div>
                  <ul id="bootSteps" class="step-list"></ul>
                </div>
              </details>
            </section>

            <!-- PAGE 1: Overview & Scenario Switcher -->
            <div id="page-overview" class="page-stack">
              <section class="card">
                <div class="card-head">
                  <div>
                    <h2>按场景切换模型与策略</h2>
                    <p>选择适合当前任务的量化预设与内容策略；修改后可仅保存，或一键保存并重启 G4 生效。</p>
                  </div>
                  <button type="button" id="btnReloadOverview" class="btn btn-ghost btn-sm">${ICONS.refresh} 重新读取配置</button>
                </div>
                <div class="card-body">
                  <div id="scenarioGrid" class="scenario-grid" role="radiogroup" aria-label="DeepSeek-V4.1-Flash-1214 主力场景预设"></div>

                  <div class="control-strip">
                    <div class="ctrl-block">
                      <div class="ctrl-label">
                        <span>内容策略（Abliteration）</span>
                        <span id="ovScaleLabel" class="mono tabular" style="color:var(--primary);">×1.0</span>
                      </div>
                      <div class="seg" role="radiogroup" aria-label="内容策略">
                        <label class="seg-item"><input type="radio" name="ovUncensor" value="true"><span>无审查</span></label>
                        <label class="seg-item"><input type="radio" name="ovUncensor" value="false"><span>原版 (Stock)</span></label>
                      </div>
                      <div id="ovScaleWrap" class="row" style="gap:10px;margin-top:2px;">
                        <span class="ctrl-hint" style="flex-shrink:0;">强度</span>
                        <input id="ovScaleRange" type="range" min="0.5" max="1.5" step="0.05" value="1.0" aria-label="Uncensor Scale">
                      </div>
                    </div>

                    <div class="ctrl-block">
                      <div class="ctrl-label">
                        <span>Reasoning Effort</span>
                        <span class="ctrl-hint">热更新即时生效</span>
                      </div>
                      <div class="seg" role="radiogroup" aria-label="Reasoning Effort">
                        <label class="seg-item"><input type="radio" name="ovEffort" value="low"><span>low</span></label>
                        <label class="seg-item"><input type="radio" name="ovEffort" value="high"><span>high</span></label>
                        <label class="seg-item"><input type="radio" name="ovEffort" value="max"><span>max</span></label>
                      </div>
                      <span id="ovEffortHint" class="ctrl-hint">控制思考深度，保存后无需重启 G4。</span>
                    </div>

                    <div class="ctrl-block">
                      <div class="ctrl-label"><span>历史版本 / 自定义 Pack</span></div>
                      <select id="ovExtraQuant" class="select input-sm" aria-label="切换其他或自定义量化包">
                        <option value="" disabled>选择 1017 旧版或 Custom</option>
                        ${EXTRA_QUANTS.map((q) => `<option value="${esc(q.quant)}">${esc(q.label)}</option>`).join("")}
                      </select>
                      <div id="ovCustomUrlWrap" class="hidden" style="margin-top:4px;">
                        <input id="ovCustomUrl" class="input input-sm mono" type="url" aria-label="自定义 .basalt Pack URL" placeholder="https://huggingface.co/.../model.basalt">
                      </div>
                    </div>
                  </div>
                </div>
                <div class="card-foot">
                  <span id="ovDirtyStatus" class="clean-note">当前配置已与服务器同步</span>
                  <div class="row">
                    <button type="button" id="btnOvDiscard" class="btn btn-ghost btn-sm hidden">还原改动</button>
                    <button type="button" id="btnOvSave" class="btn btn-primary btn-sm" disabled>保存配置</button>
                    <button type="button" id="btnOvSaveApply" class="btn btn-soft-primary btn-sm">保存并启动 G4</button>
                  </div>
                </div>
              </section>

              <section class="card" aria-label="DSH 与 Agent 快捷接入参数">
                <div class="card-head">
                  <div>
                    <h2>DSH / Agent 快捷接入参数</h2>
                    <p>可直接按项填入 DSH 或第三方 Agent，或点击「复制全部」一键拷贝完整接入参数。</p>
                  </div>
                  <div class="row">
                    <button type="button" id="btnOvCopyAll" class="btn btn-soft-primary btn-sm">复制全部</button>
                    <button type="button" id="btnGoClients" class="btn btn-ghost btn-sm">全部客户端 →</button>
                  </div>
                </div>
                <dl id="ovQuickFill" class="qf-list"></dl>
              </section>
            </div>

            <!-- PAGE 2: Visual Config Form + Advanced Raw TOML -->
            <section id="page-config" class="card hidden">
              <div class="card-head">
                <div>
                  <h2>参数配置</h2>
                  <p id="cfgPathHint">通过可视化表单调整全部参数，高级原始 TOML 折叠在底部。</p>
                </div>
                <div class="row">
                  <div class="seg" role="radiogroup" aria-label="性能预设 Profile">
                    <label class="seg-item"><input type="radio" name="cfgProfile" value="exact"><span>Exact</span></label>
                    <label class="seg-item"><input type="radio" name="cfgProfile" value="solo"><span>Solo</span></label>
                    <label class="seg-item"><input type="radio" name="cfgProfile" value="balanced"><span>Balanced</span></label>
                  </div>
                </div>
              </div>

              <div class="form-section">
                <h3>引擎与推理参数 (Basalt)</h3>
                <div class="form-grid">
                  <div class="field">
                    <label for="fMaxContext">上下文窗口 (max_context)</label>
                    <select id="fMaxContext" class="select">
                      ${CONTEXT_PRESETS.map((c) => `<option value="${c.value}">${c.label} (${c.value.toLocaleString()})</option>`).join("")}
                    </select>
                  </div>
                  <div class="field">
                    <label for="fMaxRunning">最大并发槽位 (max_running)</label>
                    <input id="fMaxRunning" class="input tabular" type="number" min="0" max="64" step="1">
                    <span class="field-help">0 为引擎默认单槽，2–64 为并发</span>
                  </div>
                  <div class="field">
                    <label for="fRoutingMode">Routing Mode</label>
                    <select id="fRoutingMode" class="select">
                      <option value="exact">exact（无损精确路由）</option>
                      <option value="balanced">balanced（有损吞吐加速）</option>
                    </select>
                  </div>
                  <div class="field">
                    <label for="fKv">KV Cache 精度</label>
                    <select id="fKv" class="select">
                      <option value="fp8">fp8（推荐，高上下文）</option>
                      <option value="fp16">fp16（更高精度）</option>
                    </select>
                  </div>
                  <div class="field">
                    <label for="fVision">视觉模块 (Vision)</label>
                    <select id="fVision" class="select">
                      <option value="dynamic">dynamic（按需加载）</option>
                      <option value="off">off（关闭）</option>
                    </select>
                  </div>
                  <div class="field">
                    <label for="fAnswerRoom">Answer Room</label>
                    <input id="fAnswerRoom" class="input mono" type="text" placeholder="auto 或 0..65536">
                  </div>
                  <div class="field">
                    <label for="fVramRes">VRAM 预留 (MiB)</label>
                    <input id="fVramRes" class="input tabular" type="number" min="256" max="16384" step="50">
                    <span class="field-help">范围 256–16384 MiB</span>
                  </div>
                  <div class="field">
                    <label for="fEngramCache">Engram RowCache (MiB)</label>
                    <input id="fEngramCache" class="input tabular" type="number" min="0" max="4096" step="256">
                    <span class="field-help">范围 0–4096 MiB</span>
                  </div>
                  <div class="field">
                    <label for="fConvCache">Conversation Cache (MiB)</label>
                    <input id="fConvCache" class="input tabular" type="number" min="0" max="131072" step="1024">
                  </div>
                  <div class="field">
                    <label for="fModelAlias">自定义 Model ID 别名</label>
                    <input id="fModelAlias" class="input mono" type="text" placeholder="留空自动按 Quant 生成">
                  </div>
                  <div class="field">
                    <label for="fBasaltRef">Basalt Git Ref</label>
                    <input id="fBasaltRef" class="input mono" type="text" placeholder="留空使用预编译二进制">
                  </div>
                  <div class="field">
                    <label for="fUncensorScale">Uncensor Scale（0.0–2.0）</label>
                    <input id="fUncensorScale" class="input tabular" type="number" min="0" max="2" step="0.05">
                    <span id="fUncensorHint" class="field-help">无审查已启用</span>
                  </div>
                </div>
              </div>

              <div class="form-section">
                <h3>采样参数（Sampling · 需重启 G4）</h3>
                <div class="form-grid">
                  <div class="field">
                    <label for="fTemp">temperature</label>
                    <input id="fTemp" class="input tabular" type="number" min="0" max="2" step="0.05" placeholder="留空使用默认">
                  </div>
                  <div class="field">
                    <label for="fTopP">top_p</label>
                    <input id="fTopP" class="input tabular" type="number" min="0" max="1" step="0.01" placeholder="留空使用默认">
                  </div>
                  <div class="field">
                    <label for="fTopK">top_k</label>
                    <input id="fTopK" class="input tabular" type="number" min="0" max="1000" step="1" placeholder="留空使用默认">
                  </div>
                  <div class="field">
                    <label for="fMinP">min_p</label>
                    <input id="fMinP" class="input tabular" type="number" min="0" max="1" step="0.01" placeholder="留空使用默认">
                  </div>
                  <div class="field">
                    <label for="fPresPen">presence_penalty</label>
                    <input id="fPresPen" class="input tabular" type="number" min="-2" max="2" step="0.05" placeholder="留空使用默认">
                  </div>
                </div>
              </div>

              <div class="form-section">
                <h3>Colab 调度与代理</h3>
                <div class="form-grid">
                  <div class="field">
                    <label for="fIdleMin">空闲自动关机 (分钟 · 热更新)</label>
                    <input id="fIdleMin" class="input tabular" type="number" min="0.01" max="120" step="1">
                  </div>
                  <div class="field">
                    <label for="fMaxHours">单次最长运行 (小时 · 热更新)</label>
                    <input id="fMaxHours" class="input tabular" type="number" min="0.001" max="24" step="0.5">
                  </div>
                  <div class="field">
                    <label for="fMinBal">最低 CU 余额保护 (开机检查)</label>
                    <input id="fMinBal" class="input tabular" type="number" min="0" max="100000" step="1">
                  </div>
                  <div class="field">
                    <label for="fWaitGpuMin">等待空闲 GPU 上限 (分钟，0=无限)</label>
                    <input id="fWaitGpuMin" class="input tabular" type="number" min="0" max="1440" step="5">
                  </div>
                  <div class="field">
                    <label for="fOrphanBoot">孤儿启动自动取消 (秒 · 热更新)</label>
                    <input id="fOrphanBoot" class="input tabular" type="number" min="0.5" max="600" step="0.5">
                    <span class="field-help">最低 0.5 秒</span>
                  </div>
                  <div class="field" style="justify-content:center;">
                    <label class="switch-label" style="margin-top:18px;">
                      <input id="fStrictModel" type="checkbox" role="switch" switch>
                      <span>严格校验 Model ID (strict_model)</span>
                    </label>
                  </div>
                </div>
              </div>

              <div class="card-foot">
                <span id="cfgDirtyStatus" class="clean-note">当前配置已与服务器同步</span>
                <div class="row">
                  <button type="button" id="btnCfgDiscard" class="btn btn-ghost btn-sm hidden">还原改动</button>
                  <button type="button" id="btnCfgSave" class="btn btn-primary btn-sm" disabled>保存配置</button>
                  <button type="button" id="btnCfgSaveRestart" class="btn btn-soft-primary btn-sm">保存并启动 G4</button>
                </div>
              </div>

              <details class="preline-acc" id="rawTomlAcc">
                <summary>高级 · 编辑原始 config.toml</summary>
                <div class="acc-body">
                  <textarea id="rawTomlText" class="textarea" spellcheck="false" aria-label="原始 config.toml 内容"></textarea>
                  <div class="between" style="margin-top:10px;">
                    <span class="ctrl-hint">直接编辑 TOML 并保存，成功后会自动同步回上方可视化表单。</span>
                    <div class="row">
                      <button type="button" id="btnSaveRawToml" class="btn btn-sm">保存原始 TOML</button>
                    </div>
                  </div>
                </div>
              </details>
            </section>

            <!-- PAGE 3: Client Integration -->
            <section id="page-clients" class="card hidden">
              <div class="card-head">
                <div>
                  <h2>客户端接入配置</h2>
                  <p>自动同步当前生效的 Model ID 与端口，一键复制配置文件或环境变量。</p>
                </div>
                <div class="row">
                  <label id="wrapPublicOrigin" class="switch-label ${state.isRemoteOrigin ? "" : "hidden"}" title="自动把容器内部 127.0.0.1 替换为当前公网域名">
                    <input id="chkPublicOrigin" type="checkbox" role="switch" switch ${state.usePublicOrigin ? "checked" : ""}>
                    <span>适配当前公网地址</span>
                  </label>
                  <button type="button" id="btnRefreshClients" class="btn btn-ghost btn-sm">${ICONS.refresh} 刷新</button>
                </div>
              </div>
              <div id="clientTablist" class="tablist" role="tablist" aria-label="支持的客户端列表"></div>

              <div id="clientPanel" role="tabpanel">
                <div class="qf-strip">
                  <div class="qf-head">
                    <span class="qf-head-title">
                      <span>快捷填入参数</span>
                      <span id="clQfBadge" class="qf-badge">DeepSeek Harness</span>
                    </span>
                    <button type="button" id="btnClCopyAll" class="btn btn-soft-primary btn-sm">复制全部</button>
                  </div>
                  <dl id="clQuickFill" class="qf-list"></dl>
                </div>

                <div class="card-body">
                  <div class="between" style="margin-bottom:12px;">
                    <div>
                      <strong id="clTitle" style="font-size:15px;">—</strong>
                      <span id="clSub" class="ctrl-hint" style="margin-left:8px;"></span>
                    </div>
                    <span id="clFileHint" class="mono ctrl-hint"></span>
                  </div>

                  <div class="split-2">
                    <div>
                      <div class="between" style="margin-bottom:8px;">
                        <span class="ctrl-label">配置文件片段</span>
                        <button type="button" class="btn btn-sm" data-copy-el="clSnippet">复制配置</button>
                      </div>
                      <pre id="clSnippet" class="code-box"></pre>
                    </div>
                    <div>
                      <div class="between" style="margin-bottom:8px;">
                        <span class="ctrl-label">环境变量导出</span>
                        <div class="row">
                          <div class="seg" role="radiogroup" aria-label="Shell 语法">
                            <label class="seg-item"><input type="radio" name="envShell" value="sh" checked><span>Bash / Zsh</span></label>
                            <label class="seg-item"><input type="radio" name="envShell" value="ps"><span>PowerShell</span></label>
                          </div>
                          <button type="button" class="btn btn-sm" data-copy-el="clEnv">复制命令</button>
                        </div>
                      </div>
                      <pre id="clEnv" class="code-box"></pre>
                      <p id="clNotes" class="ctrl-hint" style="margin:10px 0 0;"></p>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <!-- PAGE 4: Usage Ledger & Logs -->
            <div id="page-usage" class="hidden page-stack">
              <section class="card">
                <div class="card-head">
                  <div>
                    <h2>CU 成本趋势（近 14 天）</h2>
                    <p id="ledgerMeta">正在加载会话记录...</p>
                  </div>
                  <button type="button" id="btnRefreshUsage" class="btn btn-ghost btn-sm">${ICONS.refresh} 刷新账单</button>
                </div>
                <div class="card-body">
                  <div class="cu-chart-wrap">
                    <span id="cuPeakLabel" class="cu-peak tabular"></span>
                    <div class="cu-plot">
                      <div class="cu-guides" aria-hidden="true"><span></span><span></span><span></span></div>
                      <div id="cuChart" class="cu-bars" role="img" aria-label="近 14 天 CU 消耗柱状图"></div>
                      <div id="cuEmptyOverlay" class="cu-empty-overlay hidden">近 14 天暂无 CU 消耗记录</div>
                    </div>
                  </div>
                </div>
                <div class="table-wrapper" tabindex="0" role="region" aria-label="近期 G4 会话账单">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>启动时间</th>
                        <th>运行时长</th>
                        <th>估算 CU</th>
                        <th>停止原因</th>
                        <th>服务请求数</th>
                      </tr>
                    </thead>
                    <tbody id="recentBody"></tbody>
                  </table>
                </div>
              </section>

              <section class="card">
                <div class="card-head">
                  <div>
                    <h2>实时日志</h2>
                    <p>支持关键词检索、按级别过滤，以及拉取 VM 端 Basalt 日志。</p>
                  </div>
                  <div class="row">
                    <button type="button" id="btnRefreshLogs" class="btn btn-sm">${ICONS.refresh} 刷新</button>
                    <button type="button" id="btnCopyLogs" class="btn btn-sm">复制日志</button>
                  </div>
                </div>
                <div class="toolbar-bar">
                  <input id="logSearch" class="input input-sm" type="search" aria-label="筛选日志关键词" placeholder="筛选关键词..." style="width:220px;max-width:100%;">
                  <div class="row">
                    <div class="seg" role="radiogroup" aria-label="日志级别过滤">
                      <label class="seg-item"><input type="radio" name="logLevel" value="all" checked><span>全部</span></label>
                      <label class="seg-item"><input type="radio" name="logLevel" value="warn"><span>告警 / 错误</span></label>
                      <label class="seg-item"><input type="radio" name="logLevel" value="steps"><span>关键阶段</span></label>
                    </div>
                    <label class="switch-label">
                      <input id="chkVmLogs" type="checkbox" role="switch" switch>
                      <span>包含 VM 日志</span>
                    </label>
                  </div>
                </div>
                <div class="card-body">
                  <pre id="logOut" class="code-box log-box">正在加载日志...</pre>
                </div>
              </section>
            </div>
          </main>
        </div>
      </div>

      <!-- Native Confirm Modal Dialog -->
      <dialog id="confirmDlg" class="confirm-dlg" closedby="any" aria-labelledby="dlgTitle" aria-describedby="dlgDesc">
        <div class="dlg-body">
          <div id="dlgIcon" class="dlg-icon" aria-hidden="true">${ICONS.dlgWarn}</div>
          <div class="dlg-content">
            <h3 id="dlgTitle">确认操作</h3>
            <p id="dlgDesc"></p>
          </div>
          <button type="button" id="dlgClose" class="dlg-x" aria-label="关闭弹窗">${ICONS.close}</button>
        </div>
        <div class="dlg-foot">
          <button type="button" id="dlgCancel" class="btn btn-sm">取消</button>
          <button type="button" id="dlgOk" class="btn btn-danger btn-sm">确认继续</button>
        </div>
      </dialog>

      <!-- Toast Notifications -->
      <div id="toastRegion" class="toast-region" role="region" aria-label="系统通知"></div>
      <div id="srLive" class="sr-only" aria-live="polite"></div>
    `;

    const $ = (id) => shadow.getElementById(id);

    /* ----- Motion & Top-Layer Feature Detection (modern-web-guidance) ----- */
    let _supportsDisplayTransition;
    function canTransitionDisplay() {
      if (_supportsDisplayTransition !== undefined) return _supportsDisplayTransition;
      if (!window.CSS?.supports?.("transition-behavior", "allow-discrete") || !shadow) {
        return false;
      }
      const probe = document.createElement("div");
      probe.style.cssText = "transition: display 1s allow-discrete !important; display: block;";
      shadow.appendChild(probe);
      getComputedStyle(probe).display;
      probe.style.display = "none";
      _supportsDisplayTransition = getComputedStyle(probe).display === "block";
      probe.remove();
      return _supportsDisplayTransition;
    }

    function supportsTopLayerExit() {
      return Boolean(window.CSS?.supports?.("overlay", "auto") && canTransitionDisplay());
    }

    let closeSeq = 0;
    async function closeTopLayer(dlg) {
      if (!dlg.open) return;
      if (!supportsTopLayerExit()) {
        const closeId = String(++closeSeq);
        dlg.dataset.closing = closeId;
        const anims = typeof dlg.getAnimations === "function" ? dlg.getAnimations({ subtree: true }) : [];
        if (anims.length > 0) {
          await Promise.race([
            Promise.allSettled(anims.map((a) => a.finished)),
            new Promise((r) => setTimeout(r, 400)),
          ]);
        }
        if (dlg.dataset.closing !== closeId) return;
        delete dlg.dataset.closing;
      }
      if (dlg.open) dlg.close();
    }

    /* ----- Toast System ----- */
    const TOAST_ICONS = { ok: ICONS.check, warn: ICONS.warn, err: ICONS.err, info: ICONS.info };
    let lastLiveMsg = "";
    function toast(msg, kind = "info", duration = 4500) {
      const region = $("toastRegion");
      const dismissItem = async (el) => {
        if (!el || el.hasAttribute("data-closing")) return;
        if (el._timer) { clearTimeout(el._timer); el._timer = null; }
        el.setAttribute("data-closing", "");
        const anims = typeof el.getAnimations === "function"
          ? el.getAnimations().filter((a) => a.playState === "running")
          : [];
        if (anims.length > 0) {
          await Promise.race([
            Promise.allSettled(anims.map((a) => a.finished)),
            new Promise((r) => setTimeout(r, 320)),
          ]);
        }
        el.remove();
      };

      // Cap visible stack to 3 so rapid copy/save actions stay neat
      const liveToasts = [...region.querySelectorAll(".toast-item:not([data-closing])")];
      while (liveToasts.length >= 3) {
        dismissItem(liveToasts.shift());
      }

      const item = document.createElement("div");
      const safeKind = TOAST_ICONS[kind] ? kind : "info";
      item.className = `toast-item ${safeKind}`;
      const barHtml = duration > 0 ? `<span class="toast-bar" style="--toast-dur:${duration}ms;" aria-hidden="true"></span>` : "";
      item.innerHTML = `<span class="toast-icon" aria-hidden="true">${TOAST_ICONS[safeKind]}</span><span class="toast-msg">${esc(msg)}</span><button type="button" class="toast-close" aria-label="关闭通知">${ICONS.close}</button>${barHtml}`;
      item.querySelector(".toast-close").addEventListener("click", () => dismissItem(item));
      region.appendChild(item);

      const live = $("srLive");
      if (live) {
        const announced = msg === lastLiveMsg ? msg + "\u00A0" : msg;
        lastLiveMsg = announced;
        live.textContent = announced;
      }
      if (duration > 0) {
        let remaining = duration;
        let startedAt = performance.now();
        const isFocused = (e) => (e && e.type === "focusout" ? Boolean(e.relatedTarget && item.contains(e.relatedTarget)) : item.matches(":focus-within"));
        const isHovered = (e) => (e && e.type === "pointerleave" ? false : item.matches(":hover"));
        const schedule = (delayMs = remaining) => {
          if (item.hasAttribute("data-closing")) return;
          if (item._timer) clearTimeout(item._timer);
          startedAt = performance.now();
          item._timer = setTimeout(() => {
            item._timer = null;
            if (!item.matches(":hover, :focus-within")) dismissItem(item);
            else schedule(1000);
          }, Math.max(200, delayMs));
        };
        const pause = () => {
          if (item._timer) {
            clearTimeout(item._timer);
            item._timer = null;
            remaining = Math.max(200, remaining - (performance.now() - startedAt));
          }
        };
        const resume = (e) => {
          if (!item.hasAttribute("data-closing") && !item._timer && !isHovered(e) && !isFocused(e)) {
            schedule();
          }
        };
        item.addEventListener("pointerenter", pause);
        item.addEventListener("pointerleave", resume);
        item.addEventListener("focusin", pause);
        item.addEventListener("focusout", resume);
        if (!item.matches(":hover")) schedule();
      }
    }

    /* ----- Confirm Dialog (light-dismiss + animated top-layer close) ----- */
    let activeConfirmCancel = null;
    let confirmSeq = 0;
    function askConfirm(title, desc, okText = "确认继续", danger = true) {
      const dlg = $("confirmDlg");
      const myToken = ++confirmSeq;
      if (activeConfirmCancel) {
        const prev = activeConfirmCancel;
        activeConfirmCancel = null;
        prev();
      }
      return new Promise((resolve) => {
        $("dlgTitle").textContent = title;
        $("dlgDesc").textContent = desc;
        const iconEl = $("dlgIcon");
        iconEl.className = danger ? "dlg-icon" : "dlg-icon info";
        iconEl.innerHTML = danger ? ICONS.dlgWarn : ICONS.dlgInfo;
        const okBtn = $("dlgOk");
        okBtn.textContent = okText;
        okBtn.className = danger ? "btn btn-danger btn-sm" : "btn btn-primary btn-sm";

        let settled = false;
        const finish = (val, { skipClose = false } = {}) => {
          if (settled) return;
          settled = true;
          okBtn.onclick = null;
          $("dlgCancel").onclick = null;
          $("dlgClose").onclick = null;
          dlg.oncancel = null;
          dlg.onclose = null;
          dlg.onclick = null;
          dlg.onpointerdown = null;
          if (activeConfirmCancel === cancelSelf) activeConfirmCancel = null;
          if (!skipClose && dlg.open) closeTopLayer(dlg);
          resolve(val);
        };
        const cancelSelf = () => finish(false, { skipClose: true });
        activeConfirmCancel = cancelSelf;

        // Reset handlers and open cleanly BEFORE attaching new onclose to avoid stale async close events
        dlg.oncancel = null;
        dlg.onclose = null;
        dlg.onclick = null;
        dlg.onpointerdown = null;
        delete dlg.dataset.closing;
        if (dlg.open) dlg.close();
        dlg.showModal();

        okBtn.onclick = () => finish(true);
        $("dlgCancel").onclick = () => finish(false);
        $("dlgClose").onclick = () => finish(false);
        dlg.oncancel = (e) => { e.preventDefault(); finish(false); };
        dlg.onclose = () => {
          if (dlg.open || confirmSeq !== myToken) return;
          finish(false, { skipClose: true });
        };
        if (!("closedBy" in HTMLDialogElement.prototype)) {
          const isOutside = (e) => {
            if (e.target !== dlg) return false;
            const r = dlg.getBoundingClientRect();
            return !(r.top <= e.clientY && e.clientY <= r.bottom && r.left <= e.clientX && e.clientX <= r.right);
          };
          let pointerDownOutside = false;
          dlg.onpointerdown = (e) => { pointerDownOutside = isOutside(e); };
          dlg.onclick = (e) => {
            const wasOutside = pointerDownOutside;
            pointerDownOutside = false;
            if (wasOutside && isOutside(e)) finish(false);
          };
        }
      });
    }

    /* ----- API Helpers ----- */
    async function api(path, opts = {}) {
      const headers = Object.assign({ Authorization: "Bearer " + state.apiKey }, opts.headers || {});
      if (opts.body && !headers["Content-Type"]) headers["Content-Type"] = "application/json";
      const r = await nativeFetch(path, Object.assign({}, opts, { headers }));
      if (r.status === 401) {
        logout("API Key 无效或已过期，请重新输入。");
        throw new Error("unauthorized");
      }
      return r;
    }

    async function readJsonSafe(r) {
      const text = await r.text();
      let data = null;
      if (text) {
        try { data = JSON.parse(text); } catch (_) {}
      }
      return { ok: r.ok, status: r.status, data, text };
    }

    async function copyRaw(text, btn, toastMsg = "已复制到剪贴板") {
      if (!text || text === "—") return;
      let copied = false;
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch (_) {
        const prevFocus = shadow.activeElement || document.activeElement;
        const ta = document.createElement("textarea");
        ta.id = "basalt-preline-copy-sink";
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.cssText = "position:fixed;top:-9999px;left:-9999px;opacity:0;";
        (document.body || document.documentElement).appendChild(ta);
        ta.focus();
        ta.select();
        try { copied = document.execCommand("copy"); } catch (__) { copied = false; }
        finally {
          ta.remove();
          prevFocus?.focus?.({ preventScroll: true });
        }
      }
      if (!copied) {
        toast("复制失败，请手动选中复制", "err", 3000);
        return;
      }
      if (btn) {
        if (!btn.dataset.origLabel) btn.dataset.origLabel = btn.textContent;
        if (btn._copyTimer) clearTimeout(btn._copyTimer);
        btn.setAttribute("data-copied", "true");
        btn.textContent = "已复制 ✓";
        btn._copyTimer = setTimeout(() => {
          btn.removeAttribute("data-copied");
          btn.textContent = btn.dataset.origLabel;
          btn._copyTimer = null;
        }, 1400);
      }
      toast(toastMsg, "ok", 2200);
    }

    /* ----- Navigation ----- */
    function triggerEnterAnim(el, cls) {
      if (!el) return;
      el.classList.remove(cls);
      void el.offsetWidth;
      el.classList.add(cls);
    }

    function setPage(name) {
      const changed = state.page !== name;
      state.page = name;
      for (const p of ["overview", "config", "clients", "usage"]) {
        const el = $(`page-${p}`);
        if (el) el.classList.toggle("hidden", p !== name);
      }
      if (changed) triggerEnterAnim($(`page-${name}`), "view-enter");
      shadow.querySelectorAll(".nav-btn").forEach((btn) => {
        if (btn.dataset.nav === name) btn.setAttribute("aria-current", "page");
        else btn.removeAttribute("aria-current");
      });
      updateBootCardVisibility();
      if (name === "usage") { loadUsage(); loadLogs(); }
      if (name === "clients" && !state.clientsData) loadClients();
    }

    function updateBootCardVisibility() {
      const st = state.status;
      const bootCard = $("bootCard");
      if (!st || !bootCard) return;
      const base = st.state && st.state.startsWith("ready") ? "ready" : (st.state || "off");
      const steps = st.steps || [];
      const show = base === "starting" || (steps.length > 0 && base === "ready" && state.page === "overview");
      bootCard.classList.toggle("hidden", !show);
    }

    /* ----- Auth & Boot ----- */
    function showAuth(msg) {
      $("authView").classList.remove("hidden");
      $("appView").classList.add("hidden");
      $("authErr").textContent = msg || "";
      setTimeout(() => $("authKeyInput")?.focus(), 20);
    }

    function logout(msg) {
      safeStorageRemove(localStorage, STORAGE_KEY);
      state.apiKey = "";
      state.lastBaseState = null;
      state.lastEndpointSig = null;
      state.savedConfig = null;
      state.draftConfig = null;
      state.clientsData = null;
      clientsReqSeq += 1;
      state.keyRevealed = false;
      state.busyAction = false;
      for (const fid of state.invalidFields) {
        $(fid)?.removeAttribute("aria-invalid");
      }
      state.invalidFields.clear();
      if (activeConfirmCancel) {
        const prev = activeConfirmCancel;
        activeConfirmCancel = null;
        prev();
      }
      const openDlg = $("confirmDlg");
      if (openDlg?.open) openDlg.close();
      $("topWaitGpu").disabled = true;
      if (state.sseAbort) { state.sseAbort.abort(); state.sseAbort = null; }
      showAuth(msg || "");
    }

    async function startEventStream() {
      if (state.sseAbort) state.sseAbort.abort();
      const ctrl = new AbortController();
      state.sseAbort = ctrl;
      let backoffMs = 2000;
      while (!ctrl.signal.aborted && state.apiKey) {
        try {
          const r = await api("/_control/events", { signal: ctrl.signal });
          if (!r.ok || !r.body) throw new Error("HTTP " + r.status);
          const reader = r.body.getReader();
          const dec = new TextDecoder();
          let buf = "";
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buf += dec.decode(value, { stream: true });
            const lines = buf.split("\n");
            buf = lines.pop() || "";
            for (const ln of lines) {
              if (ln.startsWith("data: ")) {
                try {
                  renderStatus(JSON.parse(ln.slice(6)));
                  backoffMs = 2000;
                } catch (_) {}
              }
            }
          }
        } catch (e) {
          if (ctrl.signal.aborted || e.message === "unauthorized") return;
          backoffMs = Math.min(10000, backoffMs * 2);
        }
        if (ctrl.signal.aborted || !state.apiKey) return;
        await new Promise((res) => setTimeout(res, backoffMs));
      }
    }

    async function verifyAndBoot() {
      let st;
      try {
        const r = await api("/_control/status");
        const parsed = await readJsonSafe(r);
        if (!parsed.ok || !parsed.data) throw new Error(parsed.data?.error?.message || `HTTP ${parsed.status}`);
        st = parsed.data;
      } catch (e) {
        if (e.message !== "unauthorized") showAuth("无法连接到代理服务：" + e.message);
        return;
      }
      $("authView").classList.add("hidden");
      $("appView").classList.remove("hidden");
      renderStatus(st);
      renderClientView();
      await Promise.all([
        loadConfig({ showError: true }),
        loadClients({ showError: false }),
        loadUsage({ showError: false }),
        loadLogs({ showError: false }),
      ]);
      startEventStream();
    }

    function formatUncensorZh(raw) {
      if (!raw) return "—";
      if (raw === "original") return "原版 (Stock)";
      if (raw === "uncensored") return "无审查";
      return raw.replace(/^uncensored/i, "无审查");
    }

    /* ----- Render Live Status & Boot Stepper ----- */
    function renderStatus(st) {
      state.status = st;
      const prevBase = state.lastBaseState;
      const base = st.state && st.state.startsWith("ready") ? "ready" : (st.state || "off");
      state.lastBaseState = base;
      const prevEndpointSig = state.lastEndpointSig;
      const endpointSig = `${st.model || ""}|${st.max_context || ""}|${st.quant || ""}|${st.effort || ""}|${st.vision || ""}`;
      state.lastEndpointSig = endpointSig;
      let clientsRefreshed = false;
      if (prevBase !== null && prevBase !== base) {
        updateDirtyIndicators();
        if (!state.busyAction && (base === "ready" || base === "off")) {
          clientsRefreshed = true;
          loadClients();
          loadUsage();
          loadLogs();
        }
      }
      if (!clientsRefreshed && prevEndpointSig !== null && prevEndpointSig !== endpointSig && !state.busyAction) {
        loadClients();
      }

      const info = stateLabel(st.state);
      const pill = $("topStatusPill");
      pill.className = `status-dot-wrap ${info.cls}`;
      $("topStatusText").textContent = info.text;
      const uncZh = formatUncensorZh(st.uncensor);
      $("topModelSummary").textContent = `${st.model || "—"} · ${uncZh} · Effort ${st.effort || "—"}`;

      $("sideQuant").textContent = st.quant || "—";
      $("sideUncensor").textContent = uncZh;
      $("sideRef").textContent = st.basalt_ref || "—";
      $("sideCtx").textContent = formatCtx(st.max_context);

      $("btnStartG4").disabled = state.busyAction || base === "ready" || base === "starting" || base === "stopping";
      $("btnStartG4").classList.toggle("hidden", base === "ready");
      $("btnRestartG4").classList.toggle("hidden", base === "off");
      $("btnRestartG4").disabled = state.busyAction || base !== "ready";
      $("btnStopG4").classList.toggle("hidden", base === "off");
      $("btnStopG4").disabled = state.busyAction || base === "off" || base === "stopping";
      $("btnWebUi").classList.toggle("hidden", base !== "ready");

      // Update action button label & tone on scenario/config footers
      const isReady = base === "ready";
      const applyBtnCls = isReady ? "btn btn-warn btn-sm" : "btn btn-soft-primary btn-sm";
      const applyLabel = isReady ? "保存并重启 G4" : "保存并启动 G4";
      for (const id of ["btnOvSaveApply", "btnCfgSaveRestart"]) {
        const b = $(id);
        if (b) {
          b.textContent = applyLabel;
          b.className = applyBtnCls;
          b.disabled = state.busyAction || state.invalidFields.size > 0 || !state.draftConfig || base === "starting" || base === "stopping";
        }
      }

      const errBanner = $("errBanner");
      if (st.last_error && base === "off") {
        errBanner.classList.remove("hidden");
        $("errText").textContent = "上次启动失败：" + st.last_error;
      } else {
        errBanner.classList.add("hidden");
      }

      const b = st.basalt || {};
      const spd = b.busy && b.live_tok_s != null ? b.live_tok_s : b.last_tok_s;
      $("kpiSpeed").textContent = spd != null ? `${spd.toFixed(1)} tok/s` : "—";
      const hit = b.hit_rate != null ? `${(b.hit_rate * 100).toFixed(1)}%` : "—";
      const pcie = b.pcie_share != null ? `${(b.pcie_share * 100).toFixed(1)}%` : "—";
      $("kpiHit").textContent = `VRAM 命中 ${hit} · PCIe ${pcie}`;

      if (base === "ready") {
        const left = Math.min((st.idle_stop_min || 30) * 60 - (st.idle_s || 0), (st.max_hours || 6) * 3600 - (st.ran || 0));
        $("kpiActivity").textContent = st.active ? `${st.active} 个活跃请求` : `空闲 ${mmss(st.idle_s)}`;
        $("kpiIdle").textContent = `预计 ${mmss(left)} 后自动关机 · 已服务 ${st.served || 0} 次`;
      } else if (base === "starting") {
        $("kpiActivity").textContent = "正在启动";
        $("kpiIdle").textContent = st.stage || "正在分配 G4 实例...";
      } else if (base === "stopping") {
        $("kpiActivity").textContent = "正在停止";
        $("kpiIdle").textContent = "正在释放 VM 与记录账单...";
      } else {
        $("kpiActivity").textContent = "已关闭";
        $("kpiIdle").textContent = "发送请求或点击「启动 G4」开机";
      }

      $("kpiSessionCu").textContent = st.cu != null ? `${st.cu.toFixed(2)} CU` : "0.00 CU";
      $("kpiRan").textContent = st.ran != null ? `已运行 ${mmss(st.ran)} · Basalt ${st.basalt_ref || ""}` : "关机状态 0 CU 计费";

      const steps = st.steps || [];
      const details = $("bootDetails");
      if (base === "starting" || (steps.length > 0 && base !== "off")) {
        const pct = base === "ready" ? 100 : Math.min(95, Math.max(8, Math.round((steps.length / 8) * 100)));
        const lastStep = steps[steps.length - 1];
        $("bootTitle").textContent = base === "ready" ? "G4 启动已完成" : "G4 启动进度";
        $("bootStageText").textContent = base === "starting"
          ? (st.stage || "正在引导启动...")
          : `共 ${steps.length} 个阶段 · 耗时 ${lastStep ? mmss(lastStep.elapsed_s) : "—"}（点击展开明细）`;
        $("bootPct").textContent = `${pct}%`;
        $("bootPct").style.color = base === "ready" ? "var(--success)" : "var(--primary)";
        const bar = $("bootBar");
        bar.style.width = `${pct}%`;
        bar.classList.toggle("done", base === "ready");
        if (prevBase !== base) details.open = base === "starting";
        $("bootSteps").innerHTML = steps.map((x) => {
          const zh = STEP_LABELS[x.key] || x.label;
          return `<li class="step-item"><span class="step-icon" aria-hidden="true">✓</span><span>${esc(zh)}</span><span class="step-time tabular">${mmss(x.elapsed_s)}</span></li>`;
        }).join("");
      }
      updateBootCardVisibility();
    }

    /* ----- Lifecycle Streaming Actions ----- */
    async function streamControl(path, body) {
      const r = await api(path, { method: "POST", body: JSON.stringify(body) });
      if (!r.ok) return { ok: false, kind: "FAILED", rest: "HTTP " + r.status };
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let buf = "", kind = "", rest = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() || "";
        for (const ln of lines) {
          const s = ln.trim();
          if (!s) continue;
          const idx = s.indexOf(" ");
          const k = idx >= 0 ? s.slice(0, idx) : s;
          const v = idx >= 0 ? s.slice(idx + 1) : "";
          if (k === "READY" || k === "FAILED" || k === "STOPPED" || k === "STILL") { kind = k; rest = v; }
        }
      }
      return { ok: kind === "READY" || kind === "STOPPED", kind, rest };
    }

    async function runGpuAction(kind) {
      const activeReq = (state.status && state.status.active) || 0;
      if (kind === "stop" || (kind === "restart" && activeReq > 0)) {
        const title = kind === "stop" ? "确认停止运行中的 G4？" : "确认重启运行中的 G4？";
        const desc = activeReq > 0
          ? `当前仍有 ${activeReq} 个推理请求正在处理，继续操作会中断正在生成的响应。`
          : "停止后将释放 Colab G4 实例并结算本次 CU，下次启动需要重新下载与加载权重。";
        const ok = await askConfirm(title, desc, kind === "stop" ? "确认停止" : "确认重启", true);
        if (!ok) return null;
      }
      state.busyAction = true;
      if (state.status) renderStatus(state.status);
      try {
        const wait_gpu = $("topWaitGpu").checked;
        let res;
        if (kind === "start") {
          toast("已发送启动 G4 请求，请观察启动进度条", "info", 3500);
          res = await streamControl("/_control/up", { wait_gpu });
          toast(res.ok ? `G4 已就绪（耗时 ${mmss(Number(res.rest || 0))}）` : `启动失败：${res.rest || res.kind}`, res.ok ? "ok" : "err");
        } else if (kind === "restart") {
          toast("正在重启 G4 以应用新配置...", "warn", 3500);
          res = await streamControl("/_control/restart", { wait_gpu });
          toast(res.ok ? `G4 重启完成（耗时 ${mmss(Number(res.rest || 0))}）` : `重启失败：${res.rest || res.kind}`, res.ok ? "ok" : "err");
        } else if (kind === "stop") {
          toast("正在安全停止 G4 并结算账单...", "info", 3500);
          res = await streamControl("/_control/down", { exit: false });
          toast(res.ok ? "G4 已安全停止" : `停止异常：${res.rest || res.kind}`, res.ok ? "ok" : "err");
        }
        return res;
      } catch (e) {
        toast("控制请求失败：" + e.message, "err");
        return { ok: false, kind: "ERROR", rest: e.message };
      } finally {
        state.busyAction = false;
        if (state.status) renderStatus(state.status);
        await Promise.all([loadClients(), loadUsage(), loadLogs()]);
      }
    }

    /* ----- Config State & Visual Form Sync ----- */
    function renderScenarioCards() {
      const q = state.draftConfig?.basalt?.quant || "ud-iq1_m";
      const grid = $("scenarioGrid");
      if (grid.children.length === 0) {
        grid.innerHTML = PRIMARY_SCENARIOS.map((sc) => `
          <label class="sc-card" data-quant="${esc(sc.quant)}">
            <input type="radio" name="primaryScenario" value="${esc(sc.quant)}">
            <div class="sc-top">
              <div class="sc-title-row">
                <span class="sc-title">${esc(sc.title)}</span>
                <span class="sc-code">${esc(sc.code)}</span>
              </div>
              <span class="sc-radio-dot" aria-hidden="true"></span>
            </div>
            <p class="sc-desc">${esc(sc.desc)}</p>
            <div class="sc-meta tabular">
              <span>${esc(sc.mode)}</span>
              <span>开机 ${esc(sc.eta)}</span>
              <span>速度 ${esc(sc.speed)}</span>
              <span>${esc(sc.metric)}</span>
            </div>
          </label>
        `).join("");

        grid.querySelectorAll('input[name="primaryScenario"]').forEach((radio) => {
          radio.addEventListener("change", () => {
            if (!state.draftConfig) return;
            state.draftConfig.basalt.quant = radio.value;
            state.draftConfig.basalt.pack_url = "";
            syncFormFromDraft();
          });
        });
      }
      grid.querySelectorAll(".sc-card").forEach((card) => {
        const sel = card.dataset.quant === q;
        card.classList.toggle("selected", sel);
        const radio = card.querySelector('input[name="primaryScenario"]');
        if (radio) radio.checked = sel;
      });
    }

    function detectProfile(basalt) {
      const profs = state.configMeta.profiles || DEFAULT_CONFIG_META.profiles;
      for (const [name, fields] of Object.entries(profs)) {
        if (Object.entries(fields).every(([k, v]) => Number(basalt[k]) === Number(v) || String(basalt[k]) === String(v))) {
          return name;
        }
      }
      return "";
    }

    function updateDirtyIndicators() {
      const hotSet = new Set(state.configMeta.hot_fields || DEFAULT_CONFIG_META.hot_fields);
      const { hot, cold } = computeConfigDiff(state.savedConfig, state.draftConfig, hotSet);
      const hasChanges = hot.length > 0 || cold.length > 0;
      const running = state.lastBaseState === "ready";

      const hasInvalid = state.invalidFields.size > 0;
      let text = "当前配置已与服务器同步";
      let cls = "clean-note";
      if (hasInvalid) {
        cls = "dirty-note";
        text = `存在 ${state.invalidFields.size} 项超出合法范围的数值输入，请修正后再保存`;
      } else if (hasChanges) {
        cls = "dirty-note";
        if (cold.length > 0 && running) {
          text = `有未保存改动：${cold.length} 项冷配置需重启 G4 生效` + (hot.length ? `，${hot.length} 项可热更新` : "");
        } else if (cold.length > 0) {
          text = `有未保存改动（${hot.length + cold.length} 项），保存后将在下次启动 G4 生效`;
        } else {
          text = `有 ${hot.length} 项热更新改动，保存后立即生效（无需重启 G4）`;
        }
      }
      for (const id of ["ovDirtyStatus", "cfgDirtyStatus"]) {
        const el = $(id);
        if (el) { el.textContent = text; el.className = cls; }
      }
      for (const id of ["btnOvDiscard", "btnCfgDiscard"]) {
        $(id)?.classList.toggle("hidden", !hasChanges && !hasInvalid);
      }
      for (const id of ["btnOvSave", "btnCfgSave"]) {
        const btn = $(id);
        if (btn) btn.disabled = !hasChanges || hasInvalid || state.busyAction;
      }
      const base = state.lastBaseState || "off";
      for (const id of ["btnOvSaveApply", "btnCfgSaveRestart"]) {
        const btn = $(id);
        if (btn) btn.disabled = hasInvalid || !state.draftConfig || state.busyAction || base === "starting" || base === "stopping";
      }
    }

    function syncFormFromDraft() {
      const cfg = state.draftConfig;
      if (!cfg) return;
      const b = cfg.basalt || {};
      const c = cfg.colab || {};
      const p = cfg.proxy || {};
      const s = b.sampling || {};

      // Clear any previous field validation highlights when syncing from canonical draft
      for (const fid of state.invalidFields) {
        $(fid)?.removeAttribute("aria-invalid");
      }
      state.invalidFields.clear();

      // Overview controls
      renderScenarioCards();
      syncUncensorOverview();

      const effStr = String(b.effort || "high").toLowerCase();
      shadow.querySelectorAll('input[name="ovEffort"]').forEach((r) => {
        r.checked = r.value === effStr;
      });
      const effHint = $("ovEffortHint");
      if (effHint) {
        effHint.textContent = ["low", "high", "max"].includes(effStr)
          ? "控制思考深度，保存后无需重启 G4。"
          : `当前已配置自定义数值 Effort：${effStr}（热更新即时生效）`;
      }

      const isExtra = EXTRA_QUANTS.some((x) => x.quant === b.quant);
      $("ovExtraQuant").value = isExtra ? b.quant : "";
      $("ovCustomUrlWrap").classList.toggle("hidden", b.quant !== "custom");
      $("ovCustomUrl").value = b.pack_url || "";

      // Topbar wait_gpu mirrors colab.wait_gpu
      $("topWaitGpu").disabled = false;
      $("topWaitGpu").checked = Boolean(c.wait_gpu);

      // Visual Config Form
      syncProfileRadios();

      const ctxSel = $("fMaxContext");
      const ctxVal = String(b.max_context || 262144);
      if (![...ctxSel.options].some((o) => o.value === ctxVal)) {
        const opt = document.createElement("option");
        opt.value = ctxVal;
        opt.textContent = `${formatCtx(b.max_context)} (${Number(b.max_context).toLocaleString()})`;
        ctxSel.appendChild(opt);
      }
      ctxSel.value = ctxVal;

      $("fMaxRunning").value = b.max_running ?? 0;
      $("fRoutingMode").value = b.routing_mode || "exact";
      $("fKv").value = b.kv || "fp8";
      $("fVision").value = b.vision === "off" ? "off" : "dynamic";
      $("fAnswerRoom").value = b.answer_room == null || b.answer_room === "" ? "auto" : String(b.answer_room);
      $("fVramRes").value = b.vram_reserve_mib ?? 450;
      $("fEngramCache").value = b.engram_cache_mib ?? 4096;
      $("fConvCache").value = b.conv_cache_mib ?? 32768;
      $("fModelAlias").value = b.model_alias || "";
      $("fBasaltRef").value = b.ref || "";
      $("fUncensorScale").value = b.uncensor_scale ?? 1.0;

      $("fTemp").value = s.temperature ?? "";
      $("fTopP").value = s.top_p ?? "";
      $("fTopK").value = s.top_k ?? "";
      $("fMinP").value = s.min_p ?? "";
      $("fPresPen").value = s.presence_penalty ?? "";

      $("fIdleMin").value = c.idle_min ?? 20;
      $("fMaxHours").value = c.max_hours ?? 6;
      $("fMinBal").value = c.min_balance ?? 5;
      $("fWaitGpuMin").value = c.wait_gpu_min ?? 120;
      $("fOrphanBoot").value = c.orphan_boot_s ?? 30;
      $("fStrictModel").checked = Boolean(p.strict_model);

      updateDirtyIndicators();
    }

    function applySavedConfigResponse(d) {
      if (d.meta) state.configMeta = d.meta;
      state.savedConfig = clone(d.config);
      state.draftConfig = clone(d.config);
      state.rawToml = d.toml || "";
      $("rawTomlText").value = state.rawToml;
      syncFormFromDraft();
    }

    async function loadConfig({ showError = false } = {}) {
      try {
        const r = await api("/_control/config");
        const parsed = await readJsonSafe(r);
        if (!parsed.ok || !parsed.data) throw new Error(parsed.data?.error?.message || `HTTP ${parsed.status}`);
        const d = parsed.data;
        state.configPath = d.path || "";
        if (state.configPath) $("cfgPathHint").textContent = `配置文件路径：${state.configPath}`;
        applySavedConfigResponse(d);
        return true;
      } catch (e) {
        if (showError && e.message !== "unauthorized") toast("读取配置失败：" + e.message, "err", 5000);
        return false;
      }
    }

    async function saveDraftConfig(afterAction) {
      if (!state.draftConfig || state.busyAction) return;
      if (state.invalidFields.size > 0) {
        toast("请先修正标红的超范围参数再保存", "err", 4000);
        return;
      }
      state.busyAction = true;
      if (state.status) renderStatus(state.status);
      updateDirtyIndicators();
      let shouldRunAction = null;
      try {
        const r = await api("/_control/config", {
          method: "POST",
          body: JSON.stringify({ config: state.draftConfig }),
        });
        const parsed = await readJsonSafe(r);
        if (!parsed.ok || !parsed.data) {
          toast("保存失败：" + (parsed.data?.error?.message || `HTTP ${parsed.status}`), "err", 6000);
          return;
        }
        const d = parsed.data;
        applySavedConfigResponse(d);
        await loadClients();

        if (afterAction === "apply") {
          if (state.lastBaseState === "ready") shouldRunAction = "restart";
          else if (state.lastBaseState === "off") shouldRunAction = "start";
          else toast("配置已保存，但 G4 当前正在切换状态，请稍后再操作。", "warn", 5000);
          return;
        }
        if (d.restart_required && state.lastBaseState === "ready") {
          toast(`配置已保存。冷配置变更（${(d.cold_changed || []).join(", ")}）需点击「重启 G4」生效。`, "warn", 6000);
        } else {
          toast("配置已保存并即时生效", "ok", 3200);
        }
      } catch (e) {
        if (e.message !== "unauthorized") toast("保存失败：" + e.message, "err", 6000);
      } finally {
        state.busyAction = false;
        if (state.status) renderStatus(state.status);
        updateDirtyIndicators();
      }
      if (shouldRunAction) await runGpuAction(shouldRunAction);
    }

    async function saveRawToml() {
      if (state.busyAction) return;
      const hotSet = new Set(state.configMeta.hot_fields || DEFAULT_CONFIG_META.hot_fields);
      const { hot, cold } = computeConfigDiff(state.savedConfig, state.draftConfig, hotSet);
      if (hot.length > 0 || cold.length > 0 || state.invalidFields.size > 0) {
        const ok = await askConfirm(
          "覆盖未保存的表单改动？",
          "上方可视化表单存在尚未保存的改动，直接保存原始 TOML 将覆盖这些改动。",
          "继续保存 TOML",
          false
        );
        if (!ok) return;
      }
      state.busyAction = true;
      $("btnSaveRawToml").disabled = true;
      updateDirtyIndicators();
      try {
        const r = await api("/_control/config", {
          method: "POST",
          body: JSON.stringify({ toml: $("rawTomlText").value }),
        });
        const parsed = await readJsonSafe(r);
        if (!parsed.ok || !parsed.data) {
          toast("TOML 校验失败：" + (parsed.data?.error?.message || `HTTP ${parsed.status}`), "err", 6500);
          return;
        }
        const d = parsed.data;
        applySavedConfigResponse(d);
        await loadClients();
        toast(d.restart_required ? "原始 TOML 已保存（含需重启 G4 的配置项）" : "原始 TOML 已保存并同步到表单", d.restart_required ? "warn" : "ok");
      } catch (e) {
        if (e.message !== "unauthorized") toast("保存失败：" + e.message, "err");
      } finally {
        state.busyAction = false;
        $("btnSaveRawToml").disabled = false;
        updateDirtyIndicators();
      }
    }

    /* ----- Clients View & Quick-Fill Summary ----- */
    const CLIENT_API_TYPES = {
      dsh: "chat-completions",
      claude: "anthropic-messages",
      codex: "responses",
      opencode: "chat-completions",
      openai: "chat-completions",
    };

    function maskApiKey(k) {
      if (!k) return "—";
      if (k.length <= 16) return "•".repeat(Math.max(8, k.length));
      return `${k.slice(0, 10)}••••••••••••`;
    }

    function buildQuickFill(clientId = "dsh") {
      const ep = state.clientsData?.endpoint || {};
      const cid = clientId || "dsh";
      const isClaude = cid === "claude";
      const apiType = CLIENT_API_TYPES[cid] || "chat-completions";
      const internalOrigin = (ep.base_url || (ep.openai_base_url || "").replace(/\/v1\/?$/, "") || location.origin).replace(/\/$/, "");
      const origin = state.usePublicOrigin ? location.origin : internalOrigin;
      const baseUrl = origin ? (isClaude ? origin : `${origin}/v1`) : "—";
      const apiKey = state.apiKey || ep.api_key || "";
      const maskedKey = maskApiKey(apiKey);
      const model = ep.model || state.status?.model || "—";
      const maxCtx = Number(ep.max_context || state.status?.max_context) || 0;
      const maxOut = maxCtx > 0 ? Math.min(131072, Math.floor(maxCtx / 2)) : 0;
      const ctxOutText = maxCtx > 0 ? `${maxCtx} / ${maxOut}` : "—";
      const fullText = [
        `API 类型: ${apiType}`,
        `Base URL: ${baseUrl}`,
        `API Key: ${apiKey || "—"}`,
        `模型 ID: ${model}`,
        `上下文窗口 / 最大输出: ${ctxOutText}`,
      ].join("\n");
      return { apiType, baseUrl, apiKey, maskedKey, model, maxCtx, maxOut, ctxOutText, fullText };
    }

    function renderQuickFillList(el, clientId, { withLegacyIds = false } = {}) {
      if (!el) return;
      const qf = buildQuickFill(clientId);
      const keyDisplay = state.keyRevealed ? (qf.apiKey || "—") : qf.maskedKey;
      const toggleLabel = state.keyRevealed ? "隐藏" : "显示";

      el.dataset.clientId = clientId;
      if (!el.dataset.qfReady) {
        const baseIdAttr = withLegacyIds ? ' id="epBaseUrl"' : "";
        const modelIdAttr = withLegacyIds ? ' id="epModel"' : "";
        const keyIdAttr = withLegacyIds ? ' id="epKeyMask"' : "";
        const toggleIdAttr = withLegacyIds ? ' id="btnToggleKey"' : "";
        const copyKeyIdAttr = withLegacyIds ? ' id="btnCopyKey"' : "";
        el.innerHTML = `
          <div class="qf-row">
            <dt class="qf-k">API 类型</dt>
            <dd class="qf-dd">
              <span class="qf-v" data-qf-val="apiType"></span>
              <div class="qf-actions">
                <button type="button" class="btn btn-ghost btn-sm" data-qf-copy="apiType" aria-label="复制 API 类型">复制</button>
              </div>
            </dd>
          </div>
          <div class="qf-row">
            <dt class="qf-k">Base URL</dt>
            <dd class="qf-dd">
              <span${baseIdAttr} class="qf-v is-url" data-qf-val="baseUrl"></span>
              <div class="qf-actions">
                <button type="button" class="btn btn-ghost btn-sm" data-qf-copy="baseUrl" aria-label="复制 Base URL">复制</button>
              </div>
            </dd>
          </div>
          <div class="qf-row">
            <dt class="qf-k">API Key</dt>
            <dd class="qf-dd">
              <span${keyIdAttr} class="qf-v" data-qf-key-display data-qf-val="apiKey"></span>
              <div class="qf-actions">
                <button type="button"${toggleIdAttr} class="btn btn-ghost btn-sm" data-qf-toggle-key></button>
                <button type="button"${copyKeyIdAttr} class="btn btn-ghost btn-sm" data-qf-copy="apiKey" aria-label="复制 API Key">复制</button>
              </div>
            </dd>
          </div>
          <div class="qf-row">
            <dt class="qf-k">模型 ID</dt>
            <dd class="qf-dd">
              <span${modelIdAttr} class="qf-v" data-qf-val="model"></span>
              <div class="qf-actions">
                <button type="button" class="btn btn-ghost btn-sm" data-qf-copy="model" aria-label="复制模型 ID">复制</button>
              </div>
            </dd>
          </div>
          <div class="qf-row">
            <dt class="qf-k">上下文窗口 / 最大输出</dt>
            <dd class="qf-dd">
              <span class="qf-v tabular" data-qf-val="ctxOut"></span>
              <div class="qf-actions">
                <button type="button" class="btn btn-ghost btn-sm" data-qf-copy="maxCtx" aria-label="复制上下文窗口">复制上下文</button>
                <button type="button" class="btn btn-ghost btn-sm" data-qf-copy="maxOut" aria-label="复制最大输出">复制输出</button>
              </div>
            </dd>
          </div>
        `;
        el.dataset.qfReady = "1";
      }

      const setVal = (key, val) => {
        const node = el.querySelector(`[data-qf-val="${key}"]`);
        if (node && node.textContent !== val) node.textContent = val;
      };
      setVal("apiType", qf.apiType);
      setVal("baseUrl", qf.baseUrl);
      setVal("apiKey", keyDisplay);
      setVal("model", qf.model);
      setVal("ctxOut", qf.ctxOutText);

      const toggleBtn = el.querySelector("[data-qf-toggle-key]");
      if (toggleBtn) {
        toggleBtn.textContent = toggleLabel;
        toggleBtn.setAttribute("aria-label", `${toggleLabel} API Key`);
      }
      const btnCtx = el.querySelector('[data-qf-copy="maxCtx"]');
      const btnOut = el.querySelector('[data-qf-copy="maxOut"]');
      if (btnCtx) btnCtx.disabled = !qf.maxCtx;
      if (btnOut) btnOut.disabled = !qf.maxOut;
    }

    function renderKeyMask() {
      const k = state.apiKey || state.clientsData?.endpoint?.api_key || "";
      const text = state.keyRevealed ? (k || "—") : maskApiKey(k);
      const label = state.keyRevealed ? "隐藏" : "显示";
      shadow.querySelectorAll("[data-qf-key-display]").forEach((el) => { el.textContent = text; });
      shadow.querySelectorAll("[data-qf-toggle-key]").forEach((btn) => {
        btn.textContent = label;
        btn.setAttribute("aria-label", `${label} API Key`);
      });
    }

    function bindQuickFillActions(el) {
      if (!el) return;
      el.addEventListener("click", (e) => {
        const toggleBtn = e.target.closest("[data-qf-toggle-key]");
        if (toggleBtn) {
          state.keyRevealed = !state.keyRevealed;
          renderKeyMask();
          return;
        }
        const copyBtn = e.target.closest("[data-qf-copy]");
        if (!copyBtn) return;
        const field = copyBtn.dataset.qfCopy;
        const qf = buildQuickFill(el.dataset.clientId || "dsh");
        const valueMap = {
          apiType: qf.apiType,
          baseUrl: qf.baseUrl,
          apiKey: qf.apiKey,
          model: qf.model,
          maxCtx: qf.maxCtx ? String(qf.maxCtx) : "",
          maxOut: qf.maxOut ? String(qf.maxOut) : "",
        };
        copyRaw(valueMap[field] || "", copyBtn);
      });
    }

    function rewriteClientOrigin(text) {
      if (!text || !state.usePublicOrigin) return text;
      const ep = state.clientsData?.endpoint || {};
      const internalOrigin = (ep.openai_base_url || "http://127.0.0.1:18080/v1").replace(/\/v1\/?$/, "");
      if (!internalOrigin || internalOrigin === location.origin) return text;
      return text.split(internalOrigin).join(location.origin);
    }

    function renderClientView(focusSelected = false) {
      renderQuickFillList($("ovQuickFill"), "dsh", { withLegacyIds: false });
      const list = state.clientsData?.clients || [];
      const active = list.find((c) => c.id === state.activeClientId) || list[0];
      if (!active) {
        renderQuickFillList($("clQuickFill"), state.activeClientId || "dsh", { withLegacyIds: true });
        return;
      }
      state.activeClientId = active.id;
      const badge = $("clQfBadge");
      if (badge) badge.textContent = active.label;
      renderQuickFillList($("clQuickFill"), active.id, { withLegacyIds: true });

      const tablist = $("clientTablist");
      const listSig = list.map((c) => `${c.id}\0${c.label}`).join("\n");
      if (tablist.dataset.sig !== listSig) {
        tablist.dataset.sig = listSig;
        tablist.innerHTML = list.map((c) => (
          `<button type="button" id="tab-${esc(c.id)}" class="tab-btn" role="tab" aria-selected="false" aria-controls="clientPanel" tabindex="-1" data-cid="${esc(c.id)}">${esc(c.label)}</button>`
        )).join("");
        const tabs = [...tablist.querySelectorAll(".tab-btn")];
        tabs.forEach((btn, idx) => {
          btn.addEventListener("click", () => {
            if (state.activeClientId === btn.dataset.cid) return;
            state.activeClientId = btn.dataset.cid;
            renderClientView(false);
            triggerEnterAnim($("clientPanel"), "panel-fade");
          });
          btn.addEventListener("keydown", (e) => {
            let nextIdx = -1;
            if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
            else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabs.length) % tabs.length;
            else if (e.key === "Home") nextIdx = 0;
            else if (e.key === "End") nextIdx = tabs.length - 1;
            if (nextIdx >= 0) {
              e.preventDefault();
              state.activeClientId = tabs[nextIdx].dataset.cid;
              renderClientView(true);
              triggerEnterAnim($("clientPanel"), "panel-fade");
            }
          });
        });
      }
      tablist.querySelectorAll(".tab-btn").forEach((btn) => {
        const sel = btn.dataset.cid === state.activeClientId;
        btn.setAttribute("aria-selected", String(sel));
        btn.tabIndex = sel ? 0 : -1;
      });
      if (focusSelected) {
        const cur = tablist.querySelector('[aria-selected="true"]');
        if (cur) cur.focus();
      }
      $("clientPanel").setAttribute("aria-labelledby", `tab-${active.id}`);
      $("clTitle").textContent = active.label;
      $("clSub").textContent = active.subtitle || "";
      $("clFileHint").textContent = active.file_hint ? `目标文件：${active.file_hint}` : "";
      $("clSnippet").textContent = rewriteClientOrigin(active.snippet || "");
      $("clEnv").textContent = rewriteClientOrigin(state.envShell === "ps" ? (active.env_ps || "") : (active.env_sh || ""));
      $("clNotes").textContent = active.notes || "";
    }

    let clientsReqSeq = 0;
    async function loadClients({ showError = false } = {}) {
      const reqId = ++clientsReqSeq;
      try {
        const r = await api("/_control/clients");
        const parsed = await readJsonSafe(r);
        if (reqId !== clientsReqSeq) return;
        if (!parsed.ok || !parsed.data) throw new Error(parsed.data?.error?.message || `HTTP ${parsed.status}`);
        state.clientsData = parsed.data;
        renderClientView();
      } catch (e) {
        if (reqId !== clientsReqSeq) return;
        if (showError && e.message !== "unauthorized") toast("刷新客户端配置失败：" + e.message, "err", 4000);
      }
    }

    /* ----- Usage & Logs View ----- */
    async function loadUsage({ showError = false } = {}) {
      try {
        const r = await api("/_control/usage?days=14");
        const parsed = await readJsonSafe(r);
        if (!parsed.ok || !parsed.data) throw new Error(parsed.data?.error?.message || `HTTP ${parsed.status}`);
        const u = parsed.data;
        state.usageData = u;
        $("kpiMonthCu").textContent = `${Number(u.month_cu || 0).toFixed(2)} CU`;
        $("kpiTotals").textContent = `今日 ${Number(u.today_cu || 0).toFixed(2)} · 累计 ${Number(u.total_cu || 0).toFixed(1)} CU (${Number(u.total_hours || 0).toFixed(1)}h)`;
        $("ledgerMeta").textContent = `历史共记录 ${u.sessions_count || 0} 次 G4 会话 · 今日 ${Number(u.today_cu || 0).toFixed(2)} CU`;

        const days = u.daily || [];
        const rawMax = Math.max(0, ...days.map((d) => Number(d.cu) || 0));
        const hasUsage = rawMax > 0;
        const maxCu = Math.max(0.5, rawMax);
        $("cuPeakLabel").textContent = hasUsage ? `单日峰值 ${rawMax.toFixed(2)} CU` : "单日峰值 0.00 CU";
        $("cuEmptyOverlay").classList.toggle("hidden", hasUsage);
        $("cuChart").innerHTML = days.map((d, i) => {
          const val = Number(d.cu) || 0;
          const pct = val > 0 ? Math.max(6, Math.round((val / maxCu) * 100)) : 0;
          const showLbl = i % 2 === 0 || i === days.length - 1;
          return `
            <div class="cu-col" title="${esc(d.date)}：${val.toFixed(2)} CU（${d.sessions || 0} 次会话）">
              <div class="cu-bar-track">
                <div class="cu-bar ${val <= 0 ? "zero" : ""}" style="height:${pct}%;--i:${i};"></div>
              </div>
              <span class="cu-date tabular">${showLbl ? esc((d.date || "").slice(5)) : "&nbsp;"}</span>
            </div>
          `;
        }).join("");

        const recent = (u.recent || []).slice(0, 12);
        $("recentBody").innerHTML = recent.length
          ? recent.map((e) => `
              <tr>
                <td data-label="启动时间" class="mono tabular">${esc((e.started_at || "").replace("T", " ").slice(0, 16))}</td>
                <td data-label="运行时长" class="tabular">${mmss(e.ran_s)}</td>
                <td data-label="估算 CU" class="tabular" style="font-weight:600;color:var(--text);">${Number(e.cu_est || 0).toFixed(2)}</td>
                <td data-label="停止原因">${esc(e.reason || "—")}</td>
                <td data-label="服务请求数" class="tabular">${e.served || 0}</td>
              </tr>
            `).join("")
          : `<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:20px;">暂无历史会话记录</td></tr>`;
      } catch (e) {
        if (showError && e.message !== "unauthorized") toast("刷新账单失败：" + e.message, "err", 4000);
      }
    }

    function renderFilteredLogs(autoScroll = false) {
      const combined = (state.logsLocal || "(暂无本地代理日志)") + (state.logsVm ? `\n\n--- VM 远程日志 ---\n${state.logsVm}` : "");
      const q = state.logQuery.trim().toLowerCase();
      const lvl = state.logLevel;
      const lines = combined.split("\n").filter((ln) => {
        const low = ln.toLowerCase();
        if (q && !low.includes(q)) return false;
        if (lvl === "warn") return /error|fail|warn|exception|timeout|503|429|412|401|403|killed|oom/i.test(ln);
        if (lvl === "steps") return /stage0|storage plan|abliterat|backbone|basalt built|weights loaded|engram|first token|ready|starting|stopping|config saved/i.test(ln);
        return true;
      });
      const out = $("logOut");
      out.textContent = lines.length ? lines.join("\n") : "（当前筛选条件下无匹配日志）";
      if (autoScroll) out.scrollTop = out.scrollHeight;
    }

    async function loadLogs({ showError = false } = {}) {
      try {
        const r = await api("/_control/logs?vm=" + (state.includeVmLogs ? "1" : "0"));
        const parsed = await readJsonSafe(r);
        if (!parsed.ok || !parsed.data) throw new Error(parsed.data?.error?.message || `HTTP ${parsed.status}`);
        state.logsLocal = parsed.data.local || "";
        state.logsVm = parsed.data.vm || "";
        renderFilteredLogs(true);
      } catch (e) {
        if (showError && e.message !== "unauthorized") toast("刷新日志失败：" + e.message, "err", 4000);
      }
    }

    /* ----- Bind Events ----- */
    $("authForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const k = $("authKeyInput").value.trim();
      if (!k) return;
      state.apiKey = k;
      safeStorageSet(localStorage, STORAGE_KEY, k);
      await verifyAndBoot();
    });

    const switchToOriginal = () => {
      safeStorageSet(sessionStorage, BYPASS_KEY, "1");
      location.reload();
    };
    $("authBypassBtn").addEventListener("click", switchToOriginal);
    $("btnSwitchOrig").addEventListener("click", switchToOriginal);
    $("btnTheme").addEventListener("click", toggleTheme);
    $("btnLogout").addEventListener("click", async () => {
      const hotSet = new Set(state.configMeta.hot_fields || DEFAULT_CONFIG_META.hot_fields);
      const { hot, cold } = computeConfigDiff(state.savedConfig, state.draftConfig, hotSet);
      if (hot.length > 0 || cold.length > 0 || state.invalidFields.size > 0) {
        const ok = await askConfirm(
          "退出登录？",
          "当前页面有尚未保存的配置改动，退出登录后这些未保存的修改将会丢失。",
          "确认退出",
          true
        );
        if (!ok) return;
      }
      logout();
    });

    $("btnStartG4").addEventListener("click", () => runGpuAction("start"));
    $("btnRestartG4").addEventListener("click", () => runGpuAction("restart"));
    $("btnStopG4").addEventListener("click", () => runGpuAction("stop"));

    $("topWaitGpu").addEventListener("change", (e) => {
      if (state.draftConfig) {
        state.draftConfig.colab.wait_gpu = e.target.checked;
        updateDirtyIndicators();
      }
    });

    shadow.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => setPage(btn.dataset.nav));
    });

    // Overview controls
    shadow.querySelectorAll('input[name="ovUncensor"]').forEach((r) => {
      r.addEventListener("change", () => {
        if (!state.draftConfig) return;
        const on = r.value === "true";
        state.draftConfig.basalt.uncensor = on;
        if (on && Number(state.draftConfig.basalt.uncensor_scale) <= 0) {
          state.draftConfig.basalt.uncensor_scale = 1.0;
        }
        syncFormFromDraft();
      });
    });

    $("ovScaleRange").addEventListener("input", (e) => {
      if (!state.draftConfig) return;
      const v = Number(e.target.value);
      state.draftConfig.basalt.uncensor_scale = v;
      state.draftConfig.basalt.uncensor = v > 0;
      $("fUncensorScale").value = v;
      setFieldValidity("fUncensorScale", true);
      syncUncensorOverview();
      updateDirtyIndicators();
    });

    shadow.querySelectorAll('input[name="ovEffort"]').forEach((r) => {
      r.addEventListener("change", () => {
        if (!state.draftConfig) return;
        state.draftConfig.basalt.effort = r.value;
        const effHint = $("ovEffortHint");
        if (effHint) effHint.textContent = "控制思考深度，保存后无需重启 G4。";
        updateDirtyIndicators();
      });
    });

    $("ovExtraQuant").addEventListener("change", (e) => {
      if (!state.draftConfig || !e.target.value) return;
      state.draftConfig.basalt.quant = e.target.value;
      if (e.target.value !== "custom") state.draftConfig.basalt.pack_url = "";
      syncFormFromDraft();
    });

    $("ovCustomUrl").addEventListener("input", (e) => {
      if (!state.draftConfig) return;
      state.draftConfig.basalt.pack_url = e.target.value.trim();
      updateDirtyIndicators();
    });

    $("btnReloadOverview").addEventListener("click", async () => {
      const ok = await loadConfig({ showError: true });
      if (ok) toast("已重新同步服务器配置", "info", 2200);
    });
    const discardDraft = () => {
      if (!state.savedConfig) return;
      state.draftConfig = clone(state.savedConfig);
      syncFormFromDraft();
      toast("已还原未保存的改动", "info", 2200);
    };
    $("btnOvDiscard").addEventListener("click", discardDraft);
    $("btnCfgDiscard").addEventListener("click", discardDraft);
    $("btnOvSave").addEventListener("click", () => saveDraftConfig("save"));
    $("btnOvSaveApply").addEventListener("click", () => saveDraftConfig("apply"));
    $("btnCfgSave").addEventListener("click", () => saveDraftConfig("save"));
    $("btnCfgSaveRestart").addEventListener("click", () => saveDraftConfig("apply"));
    $("btnSaveRawToml").addEventListener("click", saveRawToml);

    // Visual config form bindings
    shadow.querySelectorAll('input[name="cfgProfile"]').forEach((r) => {
      r.addEventListener("change", () => {
        if (!state.draftConfig) return;
        const p = (state.configMeta.profiles || DEFAULT_CONFIG_META.profiles)[r.value];
        if (!p) return;
        Object.assign(state.draftConfig.basalt, p);
        syncFormFromDraft();
      });
    });

    const bindField = (id, setter) => {
      const el = $(id);
      const evt = el.tagName === "SELECT" || el.type === "checkbox" ? "change" : "input";
      el.addEventListener(evt, () => {
        if (!state.draftConfig) return;
        setter(el);
        updateDirtyIndicators();
      });
    };

    function syncProfileRadios() {
      const prof = detectProfile(state.draftConfig?.basalt || {});
      shadow.querySelectorAll('input[name="cfgProfile"]').forEach((r) => { r.checked = r.value === prof; });
    }
    function syncUncensorOverview() {
      const b = state.draftConfig?.basalt || {};
      const uncEffective = Boolean(b.uncensor) && Number(b.uncensor_scale) > 0;
      shadow.querySelectorAll('input[name="ovUncensor"]').forEach((r) => {
        r.checked = (r.value === "true") === uncEffective;
      });
      const scaleVal = Number(b.uncensor_scale ?? 1.0);
      $("ovScaleRange").value = String(Math.min(1.5, Math.max(0.5, scaleVal > 0 ? scaleVal : 1.0)));
      $("ovScaleLabel").textContent = uncEffective ? `×${scaleVal.toFixed(2).replace(/\.00$/, ".0")}` : "原版";
      $("ovScaleWrap").classList.toggle("hidden", !uncEffective);
      const uncHint = $("fUncensorHint");
      if (uncHint) {
        uncHint.textContent = uncEffective
          ? `当前已启用无审查（强度 ×${scaleVal.toFixed(2).replace(/\.00$/, ".0")}）`
          : "当前为原版 (Stock)，启动时不应用 Abliteration";
      }
    }

    function setFieldValidity(id, valid) {
      const el = $(id);
      if (valid) {
        state.invalidFields.delete(id);
        el?.removeAttribute("aria-invalid");
      } else {
        state.invalidFields.add(id);
        el?.setAttribute("aria-invalid", "true");
      }
    }

    const bindNumField = (id, { isInt = false, min = -Infinity, max = Infinity, setter }) => {
      const el = $(id);
      el.addEventListener("input", () => {
        if (!state.draftConfig) return;
        const s = el.value.trim();
        const n = s === "" ? NaN : Number(s);
        const valid = Number.isFinite(n) && (!isInt || Number.isInteger(n)) && n >= min && n <= max;
        setFieldValidity(id, valid);
        if (valid) setter(n);
        updateDirtyIndicators();
      });
    };

    const bindOptNumField = (id, { isInt = false, min = -Infinity, max = Infinity, setter }) => {
      const el = $(id);
      el.addEventListener("input", () => {
        if (!state.draftConfig) return;
        const s = el.value.trim();
        if (s === "") {
          setFieldValidity(id, true);
          setter(null);
        } else {
          const n = Number(s);
          const valid = Number.isFinite(n) && (!isInt || Number.isInteger(n)) && n >= min && n <= max;
          setFieldValidity(id, valid);
          if (valid) setter(n);
        }
        updateDirtyIndicators();
      });
    };

    bindField("fMaxContext", (el) => {
      const n = parseInt(el.value, 10);
      if (Number.isFinite(n)) state.draftConfig.basalt.max_context = n;
    });
    bindNumField("fMaxRunning", { isInt: true, min: 0, max: 64, setter: (n) => { state.draftConfig.basalt.max_running = n; syncProfileRadios(); } });
    bindField("fRoutingMode", (el) => { state.draftConfig.basalt.routing_mode = el.value; syncProfileRadios(); });
    bindField("fKv", (el) => { state.draftConfig.basalt.kv = el.value; });
    bindField("fVision", (el) => { state.draftConfig.basalt.vision = el.value; });
    bindField("fAnswerRoom", (el) => {
      const v = el.value.trim().toLowerCase();
      if (v === "" || v === "auto") {
        setFieldValidity("fAnswerRoom", true);
        state.draftConfig.basalt.answer_room = "auto";
      } else {
        const valid = /^\d+$/.test(v) && Number(v) >= 0 && Number(v) <= 65536;
        setFieldValidity("fAnswerRoom", valid);
        if (valid) state.draftConfig.basalt.answer_room = String(Number(v));
      }
    });
    bindNumField("fVramRes", { isInt: true, min: 256, max: 16384, setter: (n) => { state.draftConfig.basalt.vram_reserve_mib = n; syncProfileRadios(); } });
    bindNumField("fEngramCache", { isInt: true, min: 0, max: 4096, setter: (n) => { state.draftConfig.basalt.engram_cache_mib = n; } });
    bindNumField("fConvCache", { isInt: true, min: 0, max: 131072, setter: (n) => { state.draftConfig.basalt.conv_cache_mib = n; } });
    bindField("fModelAlias", (el) => { state.draftConfig.basalt.model_alias = el.value.trim(); });
    bindField("fBasaltRef", (el) => { state.draftConfig.basalt.ref = el.value.trim(); });
    bindNumField("fUncensorScale", {
      min: 0,
      max: 2,
      setter: (v) => {
        state.draftConfig.basalt.uncensor_scale = v;
        state.draftConfig.basalt.uncensor = v > 0;
        syncUncensorOverview();
      },
    });

    bindOptNumField("fTemp", { min: 0, max: 2, setter: (v) => { state.draftConfig.basalt.sampling.temperature = v; } });
    bindOptNumField("fTopP", { min: 0, max: 1, setter: (v) => { state.draftConfig.basalt.sampling.top_p = v; } });
    bindOptNumField("fTopK", { isInt: true, min: 0, max: 1000, setter: (v) => { state.draftConfig.basalt.sampling.top_k = v; } });
    bindOptNumField("fMinP", { min: 0, max: 1, setter: (v) => { state.draftConfig.basalt.sampling.min_p = v; } });
    bindOptNumField("fPresPen", { min: -2, max: 2, setter: (v) => { state.draftConfig.basalt.sampling.presence_penalty = v; } });

    bindNumField("fIdleMin", { min: 0.01, max: 120, setter: (n) => { state.draftConfig.colab.idle_min = n; } });
    bindNumField("fMaxHours", { min: 0.001, max: 24, setter: (n) => { state.draftConfig.colab.max_hours = n; } });
    bindNumField("fMinBal", { min: 0, max: 100000, setter: (n) => { state.draftConfig.colab.min_balance = n; } });
    bindNumField("fWaitGpuMin", { min: 0, max: 1440, setter: (n) => { state.draftConfig.colab.wait_gpu_min = n; } });
    bindNumField("fOrphanBoot", { min: 0.5, max: 600, setter: (n) => { state.draftConfig.colab.orphan_boot_s = n; } });
    bindField("fStrictModel", (el) => { state.draftConfig.proxy.strict_model = el.checked; });

    // Clients & Quick-Fill controls
    bindQuickFillActions($("ovQuickFill"));
    bindQuickFillActions($("clQuickFill"));
    $("btnOvCopyAll").addEventListener("click", (e) => {
      copyRaw(buildQuickFill("dsh").fullText, e.currentTarget, "已复制全部接入参数（含完整 API Key）");
    });
    $("btnClCopyAll").addEventListener("click", (e) => {
      copyRaw(buildQuickFill(state.activeClientId || "dsh").fullText, e.currentTarget, "已复制全部接入参数（含完整 API Key）");
    });
    $("btnGoClients").addEventListener("click", () => setPage("clients"));
    $("btnRefreshClients").addEventListener("click", () => loadClients({ showError: true }));
    $("chkPublicOrigin")?.addEventListener("change", (e) => {
      state.usePublicOrigin = e.target.checked;
      renderClientView();
    });
    shadow.querySelectorAll("[data-copy-el]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = $(btn.dataset.copyEl);
        copyRaw(target ? target.textContent : "", btn);
      });
    });
    shadow.querySelectorAll('input[name="envShell"]').forEach((r) => {
      r.addEventListener("change", () => {
        state.envShell = r.value;
        renderClientView();
      });
    });

    // Usage & Logs controls
    $("btnRefreshUsage").addEventListener("click", () => loadUsage({ showError: true }));
    $("btnRefreshLogs").addEventListener("click", () => loadLogs({ showError: true }));
    $("btnCopyLogs").addEventListener("click", (e) => copyRaw($("logOut").textContent, e.currentTarget));
    $("chkVmLogs").addEventListener("change", (e) => { state.includeVmLogs = e.target.checked; loadLogs({ showError: true }); });
    $("logSearch").addEventListener("input", (e) => { state.logQuery = e.target.value; renderFilteredLogs(false); });
    shadow.querySelectorAll('input[name="logLevel"]').forEach((r) => {
      r.addEventListener("change", () => { state.logLevel = r.value; renderFilteredLogs(false); });
    });

    (document.body || document.documentElement).appendChild(host);
    applyTheme();

    if (!state.apiKey) showAuth();
    else verifyAndBoot();
  }

  if (document.body) bootApp();
  else document.addEventListener("DOMContentLoaded", bootApp, { once: true });
})();
