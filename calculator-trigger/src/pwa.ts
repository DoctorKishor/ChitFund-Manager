export function buildCalculatorManifest(): string {
  return JSON.stringify(
    {
      name: 'Calculator',
      short_name: 'Calculator',
      description: 'Fast standard calculator for everyday arithmetic',
      start_url: '/',
      display: 'standalone',
      background_color: '#1c1e22',
      theme_color: '#1c1e22',
      icons: [
        {
          src: '/icon-192.png',
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/icon-512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/icon-maskable-512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
      ],
    },
    null,
    2
  );
}

export function buildCalculatorIconSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="Calculator">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0%" stop-color="#2c3038"/>
      <stop offset="100%" stop-color="#17191d"/>
    </linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ffa726"/>
      <stop offset="100%" stop-color="#ef6c00"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="116" fill="url(#bg)"/>
  <text x="424" y="156" text-anchor="end" font-family="-apple-system, BlinkMacSystemFont, sans-serif" font-size="92" font-weight="300" fill="#f8fafc">0</text>
  <g fill="#6b7280" fill-opacity="0.55">
    <rect x="64" y="204" width="84" height="62" rx="31"/>
    <rect x="164" y="204" width="84" height="62" rx="31"/>
    <rect x="264" y="204" width="84" height="62" rx="31"/>
  </g>
  <g fill="#4b5563" fill-opacity="0.65">
    <rect x="64" y="282" width="84" height="62" rx="31"/>
    <rect x="164" y="282" width="84" height="62" rx="31"/>
    <rect x="264" y="282" width="84" height="62" rx="31"/>
    <rect x="64" y="360" width="184" height="62" rx="31"/>
    <rect x="264" y="360" width="84" height="62" rx="31"/>
  </g>
  <g fill="url(#accent)">
    <rect x="364" y="204" width="84" height="62" rx="31"/>
    <rect x="364" y="282" width="84" height="62" rx="31"/>
    <rect x="364" y="360" width="84" height="62" rx="31"/>
  </g>
</svg>`;
}

export function buildCalculatorServiceWorker(): string {
  return `const CACHE_NAME = 'quickcalc-static-v3';
const PRECACHE_URLS = ['/', '/manifest.json', '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png', '/apple-touch-icon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.pathname.startsWith('/api/')) {
    return;
  }

  if (event.request.mode === 'navigate' || url.pathname === '/') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.ok && url.origin === self.location.origin) {
            const clone = response.clone();
            event.waitUntil(
              caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone))
            );
          }
          return response;
        })
        .catch(() => caches.match(event.request).then((cached) => cached || caches.match('/')))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) {
        return cached;
      }
      return fetch(event.request).then((response) => {
        if (response && response.ok && url.origin === self.location.origin) {
          const clone = response.clone();
          event.waitUntil(
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone))
          );
        }
        return response;
      });
    })
  );
});
`;
}

export function buildCalculatorHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />
  <meta name="theme-color" content="#1e2024" media="(prefers-color-scheme: dark)" />
  <meta name="theme-color" content="#f2f4f7" media="(prefers-color-scheme: light)" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  <meta name="apple-mobile-web-app-title" content="Calculator" />
  <title>Calculator</title>
  <link rel="manifest" href="/manifest.json" />
  <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
  <style>
    :root {
      color-scheme: light dark;
      --outer-bg: linear-gradient(145deg, #e5e8ee 0%, #d9dde5 100%);
      --shell-bg: linear-gradient(170deg, #f8f9fb 0%, #eef1f5 62%, #e9edf3 100%);
      --shell-glow: radial-gradient(circle at 88% 24%, rgba(255, 166, 61, 0.24) 0%, rgba(255, 166, 61, 0) 52%);
      --shell-border: rgba(255, 255, 255, 0.78);
      --shell-shadow: 0 30px 70px rgba(15, 23, 42, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.9);
      --text: #1f242d;
      --muted: rgba(31, 36, 45, 0.45);
      --key-bg: linear-gradient(180deg, rgba(255, 255, 255, 0.82) 0%, rgba(240, 243, 248, 0.68) 100%);
      --key-border: rgba(255, 255, 255, 0.85);
      --key-highlight: rgba(255, 255, 255, 0.95);
      --key-shadow: 0 10px 22px rgba(15, 23, 42, 0.08), 0 2px 5px rgba(15, 23, 42, 0.04);
      --key-active: rgba(235, 239, 245, 0.92);
      --fn-bg: linear-gradient(180deg, rgba(206, 213, 224, 0.64) 0%, rgba(188, 196, 210, 0.56) 100%);
      --fn-border: rgba(255, 255, 255, 0.65);
      --fn-highlight: rgba(255, 255, 255, 0.78);
      --fn-text: #272d37;
      --pill-bg: rgba(206, 213, 224, 0.48);
      --pill-border: rgba(255, 255, 255, 0.72);
      --pill-text: #343b46;
      --op-bg: linear-gradient(160deg, #ffab2e 0%, #f17c00 100%);
      --op-border: rgba(255, 228, 184, 0.52);
      --op-highlight: rgba(255, 240, 214, 0.65);
      --op-shadow: 0 12px 24px rgba(241, 124, 0, 0.3), 0 3px 8px rgba(241, 124, 0, 0.18);
      --op-text: #ffffff;
      --op-active-bg: linear-gradient(160deg, #ffffff 0%, #fff3e0 100%);
      --op-active-text: #e67300;
    }

    @media (prefers-color-scheme: dark) {
      :root:not([data-theme="light"]) {
        --outer-bg: linear-gradient(145deg, #0d0f12 0%, #14171c 100%);
        --shell-bg: linear-gradient(170deg, #282b31 0%, #1f2227 58%, #1a1c20 100%);
        --shell-glow: radial-gradient(circle at 90% 82%, rgba(255, 149, 25, 0.14) 0%, rgba(255, 149, 25, 0) 50%);
        --shell-border: rgba(255, 255, 255, 0.1);
        --shell-shadow: 0 30px 70px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.12);
        --text: #f5f7fa;
        --muted: rgba(245, 247, 250, 0.48);
        --key-bg: linear-gradient(180deg, rgba(64, 68, 76, 0.64) 0%, rgba(44, 47, 54, 0.72) 100%);
        --key-border: rgba(255, 255, 255, 0.08);
        --key-highlight: rgba(255, 255, 255, 0.18);
        --key-shadow: 0 10px 22px rgba(0, 0, 0, 0.34), 0 2px 6px rgba(0, 0, 0, 0.22);
        --key-active: rgba(88, 93, 104, 0.8);
        --fn-bg: linear-gradient(180deg, rgba(138, 146, 160, 0.48) 0%, rgba(102, 109, 122, 0.44) 100%);
        --fn-border: rgba(255, 255, 255, 0.14);
        --fn-highlight: rgba(255, 255, 255, 0.28);
        --fn-text: #f5f7fa;
        --pill-bg: rgba(110, 117, 130, 0.28);
        --pill-border: rgba(255, 255, 255, 0.14);
        --pill-text: #d6dbe3;
        --op-bg: linear-gradient(160deg, #ffaa28 0%, #ee7400 100%);
        --op-border: rgba(255, 214, 153, 0.38);
        --op-highlight: rgba(255, 236, 204, 0.45);
        --op-shadow: 0 12px 24px rgba(238, 116, 0, 0.34), 0 3px 8px rgba(0, 0, 0, 0.25);
        --op-text: #ffffff;
        --op-active-bg: linear-gradient(160deg, #fff8ed 0%, #ffe6bf 100%);
        --op-active-text: #e06a00;
      }
    }

    :root[data-theme="dark"] {
      --outer-bg: linear-gradient(145deg, #0d0f12 0%, #14171c 100%);
      --shell-bg: linear-gradient(170deg, #282b31 0%, #1f2227 58%, #1a1c20 100%);
      --shell-glow: radial-gradient(circle at 90% 82%, rgba(255, 149, 25, 0.14) 0%, rgba(255, 149, 25, 0) 50%);
      --shell-border: rgba(255, 255, 255, 0.1);
      --shell-shadow: 0 30px 70px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.12);
      --text: #f5f7fa;
      --muted: rgba(245, 247, 250, 0.48);
      --key-bg: linear-gradient(180deg, rgba(64, 68, 76, 0.64) 0%, rgba(44, 47, 54, 0.72) 100%);
      --key-border: rgba(255, 255, 255, 0.08);
      --key-highlight: rgba(255, 255, 255, 0.18);
      --key-shadow: 0 10px 22px rgba(0, 0, 0, 0.34), 0 2px 6px rgba(0, 0, 0, 0.22);
      --key-active: rgba(88, 93, 104, 0.8);
      --fn-bg: linear-gradient(180deg, rgba(138, 146, 160, 0.48) 0%, rgba(102, 109, 122, 0.44) 100%);
      --fn-border: rgba(255, 255, 255, 0.14);
      --fn-highlight: rgba(255, 255, 255, 0.28);
      --fn-text: #f5f7fa;
      --pill-bg: rgba(110, 117, 130, 0.28);
      --pill-border: rgba(255, 255, 255, 0.14);
      --pill-text: #d6dbe3;
      --op-bg: linear-gradient(160deg, #ffaa28 0%, #ee7400 100%);
      --op-border: rgba(255, 214, 153, 0.38);
      --op-highlight: rgba(255, 236, 204, 0.45);
      --op-shadow: 0 12px 24px rgba(238, 116, 0, 0.34), 0 3px 8px rgba(0, 0, 0, 0.25);
      --op-text: #ffffff;
      --op-active-bg: linear-gradient(160deg, #fff8ed 0%, #ffe6bf 100%);
      --op-active-text: #e06a00;
    }

    * {
      box-sizing: border-box;
      -webkit-tap-highlight-color: transparent;
    }

    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, sans-serif;
      background: var(--outer-bg);
      color: var(--text);
      overscroll-behavior: none;
    }

    body {
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }

    .calc-shell {
      position: relative;
      width: 100%;
      max-width: 390px;
      height: min(760px, 100%);
      background-image: var(--shell-glow), var(--shell-bg);
      border: 1px solid var(--shell-border);
      border-radius: 40px;
      padding: 22px 20px 26px;
      box-shadow: var(--shell-shadow);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      overflow: hidden;
      backdrop-filter: blur(28px);
      -webkit-backdrop-filter: blur(28px);
    }

    @media (max-width: 540px), (display-mode: standalone) {
      body {
        padding: 0;
        align-items: stretch;
        justify-content: stretch;
        background: var(--shell-bg);
      }

      .calc-shell {
        max-width: none;
        width: 100vw;
        height: 100dvh;
        border: none;
        border-radius: 0;
        box-shadow: none;
        padding: max(16px, env(safe-area-inset-top)) 18px max(24px, env(safe-area-inset-bottom));
      }
    }

    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 2px 2px 8px;
      flex-shrink: 0;
    }

    .glass-pill {
      appearance: none;
      width: 48px;
      height: 36px;
      border-radius: 999px;
      background: var(--pill-bg);
      border: 1px solid var(--pill-border);
      box-shadow: inset 0 1px 0 var(--key-highlight), 0 6px 16px rgba(0, 0, 0, 0.08);
      color: var(--pill-text);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);
      transition: transform 0.1s ease, opacity 0.15s ease;
    }

    .glass-pill:active {
      transform: scale(0.93);
    }

    .display {
      flex: 1;
      min-height: 112px;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      align-items: flex-end;
      padding: 12px 8px 20px;
      overflow: hidden;
      user-select: none;
      touch-action: pan-y;
    }

    .history {
      font-size: 1.15rem;
      font-weight: 400;
      color: var(--muted);
      min-height: 1.4em;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
      letter-spacing: -0.01em;
    }

    .current {
      font-size: clamp(2.85rem, 13vw, 4.1rem);
      font-weight: 300;
      line-height: 1.08;
      max-width: 100%;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      font-variant-numeric: tabular-nums;
      letter-spacing: -0.025em;
      margin-top: 6px;
      transition: font-size 0.12s ease;
    }

    .keypad {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
      flex-shrink: 0;
    }

    .key {
      appearance: none;
      border-radius: 999px;
      height: clamp(60px, 9.6dvh, 76px);
      font-size: clamp(1.4rem, 5.2vw, 1.75rem);
      font-weight: 400;
      cursor: pointer;
      color: var(--text);
      background: var(--key-bg);
      border: 1px solid var(--key-border);
      box-shadow: inset 0 1.5px 0 var(--key-highlight), var(--key-shadow);
      backdrop-filter: blur(20px);
      -webkit-backdrop-filter: blur(20px);
      display: flex;
      align-items: center;
      justify-content: center;
      user-select: none;
      transition: transform 0.08s cubic-bezier(0.2, 0.8, 0.2, 1), filter 0.12s ease, background 0.12s ease;
    }

    .key:active {
      transform: scale(0.94);
      background: var(--key-active);
    }

    .key.fn {
      background: var(--fn-bg);
      border-color: var(--fn-border);
      box-shadow: inset 0 1.5px 0 var(--fn-highlight), var(--key-shadow);
      color: var(--fn-text);
      font-size: clamp(1.2rem, 4.5vw, 1.45rem);
      font-weight: 500;
    }

    .key.op, .key.eq {
      background: var(--op-bg);
      border-color: var(--op-border);
      box-shadow: inset 0 1.5px 0 var(--op-highlight), var(--op-shadow);
      color: var(--op-text);
      font-size: clamp(1.55rem, 5.8vw, 1.9rem);
      font-weight: 400;
    }

    .key.op.is-active {
      background: var(--op-active-bg);
      color: var(--op-active-text);
    }

    .key.op:active, .key.eq:active {
      transform: scale(0.94);
      filter: brightness(1.08);
    }

    .key.zero {
      grid-column: span 2;
      justify-content: flex-start;
      padding-left: clamp(26px, 8vw, 34px);
    }

    .install-popup {
      position: absolute;
      top: max(12px, env(safe-area-inset-top));
      left: 14px;
      right: 14px;
      z-index: 20;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 10px 12px;
      border-radius: 20px;
      background: var(--key-bg);
      border: 1px solid var(--key-border);
      box-shadow: inset 0 1px 0 var(--key-highlight), 0 16px 34px rgba(0, 0, 0, 0.22);
      backdrop-filter: blur(24px);
      -webkit-backdrop-filter: blur(24px);
    }

    .install-popup[hidden] {
      display: none;
    }

    .install-meta {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }

    .install-meta img {
      width: 34px;
      height: 34px;
      border-radius: 9px;
      flex-shrink: 0;
    }

    .install-text {
      min-width: 0;
    }

    .install-title {
      font-size: 0.85rem;
      font-weight: 600;
      color: var(--text);
      line-height: 1.2;
    }

    .install-hint {
      font-size: 0.72rem;
      color: var(--muted);
      line-height: 1.25;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .install-actions {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }

    .install-btn {
      appearance: none;
      border: 1px solid var(--op-border);
      background: var(--op-bg);
      color: var(--op-text);
      border-radius: 999px;
      padding: 7px 14px;
      font-size: 0.78rem;
      font-weight: 600;
      cursor: pointer;
      box-shadow: inset 0 1px 0 var(--op-highlight);
    }

    .install-btn[hidden] {
      display: none;
    }

    .install-close {
      appearance: none;
      border: 1px solid var(--pill-border);
      background: var(--pill-bg);
      color: var(--pill-text);
      width: 28px;
      height: 28px;
      border-radius: 999px;
      font-size: 0.9rem;
      line-height: 1;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
  </style>
</head>
<body>
  <main class="calc-shell" aria-label="Calculator">
    <aside id="installPopup" class="install-popup" hidden aria-label="Install Calculator">
      <div class="install-meta">
        <img src="/icon-192.png" alt="" width="34" height="34" />
        <div class="install-text">
          <div class="install-title">Calculator</div>
          <div id="installHint" class="install-hint">Add to Home Screen</div>
        </div>
      </div>
      <div class="install-actions">
        <button type="button" id="installBtn" class="install-btn">Install</button>
        <button type="button" id="installDismiss" class="install-close" aria-label="Dismiss">&times;</button>
      </div>
    </aside>

    <div class="topbar">
      <button type="button" id="themeToggle" class="glass-pill" data-action="theme" aria-label="Toggle appearance" title="Appearance">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4"></circle>
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path>
        </svg>
      </button>
    </div>

    <section id="display" class="display" aria-live="polite">
      <div id="history" class="history"></div>
      <div id="output" class="current">0</div>
    </section>

    <section class="keypad">
      <button type="button" class="key fn" data-action="clear">C</button>
      <button type="button" class="key fn" data-action="negate">+/-</button>
      <button type="button" class="key fn" data-action="percent">%</button>
      <button type="button" class="key op" data-op="/">&#247;</button>

      <button type="button" class="key" data-digit="7">7</button>
      <button type="button" class="key" data-digit="8">8</button>
      <button type="button" class="key" data-digit="9">9</button>
      <button type="button" class="key op" data-op="*">&#215;</button>

      <button type="button" class="key" data-digit="4">4</button>
      <button type="button" class="key" data-digit="5">5</button>
      <button type="button" class="key" data-digit="6">6</button>
      <button type="button" class="key op" data-op="-">&minus;</button>

      <button type="button" class="key" data-digit="1">1</button>
      <button type="button" class="key" data-digit="2">2</button>
      <button type="button" class="key" data-digit="3">3</button>
      <button type="button" class="key op" data-op="+">+</button>

      <button type="button" class="key zero" data-digit="0">0</button>
      <button type="button" class="key" data-digit=".">.</button>
      <button type="button" class="key eq" data-action="equals">=</button>
    </section>
  </main>

  <script>
    (function () {
      const outputEl = document.getElementById('output');
      const historyEl = document.getElementById('history');
      const displayEl = document.getElementById('display');
      const keypadEl = document.querySelector('.keypad');
      const themeToggleEl = document.getElementById('themeToggle');

      let expr = '0';
      let hasStartedTyping = false;
      let justEvaluated = false;
      let touchStartX = null;

      const OPS = {
        '+': { prec: 1, fn: (a, b) => a + b },
        '-': { prec: 1, fn: (a, b) => a - b },
        '*': { prec: 2, fn: (a, b) => a * b },
        '/': { prec: 2, fn: (a, b) => (b === 0 ? NaN : a / b) },
      };

      function isOp(ch) {
        return ch === '+' || ch === '-' || ch === '*' || ch === '/';
      }

      function addCommas(numStr) {
        if (!numStr || numStr === 'Error') return numStr;
        if (/^-?0\\d+$/.test(numStr)) return numStr;
        const sign = numStr.startsWith('-') ? '-' : '';
        const unsigned = sign ? numStr.slice(1) : numStr;
        const parts = unsigned.split('.');
        parts[0] = parts[0].replace(/\\B(?=(\\d{3})+(?!\\d))/g, ',');
        return sign + parts.join('.');
      }

      function formatExpressionDisplay(raw) {
        if (raw === 'Error') return 'Error';
        const tokens = raw.match(/-?\\d*\\.?\\d+|[+\\-*/]/g);
        if (!tokens) return raw;
        let out = '';
        for (let i = 0; i < tokens.length; i += 1) {
          const t = tokens[i];
          if (t === '*') out += ' \\u00d7 ';
          else if (t === '/') out += ' \\u00f7 ';
          else if (t === '+') out += ' + ';
          else if (t === '-') out += ' \\u2212 ';
          else out += addCommas(t);
        }
        return out;
      }

      function fitOutputFont(text) {
        const len = text.length;
        if (len > 14) outputEl.style.fontSize = 'clamp(1.75rem, 7.5vw, 2.35rem)';
        else if (len > 10) outputEl.style.fontSize = 'clamp(2.15rem, 9.5vw, 2.95rem)';
        else if (len > 7) outputEl.style.fontSize = 'clamp(2.5rem, 11vw, 3.45rem)';
        else outputEl.style.fontSize = '';
      }

      function updateActiveOpHighlight() {
        if (!keypadEl || !keypadEl.querySelectorAll) return;
        const lastChar = expr[expr.length - 1];
        const activeOp = isOp(lastChar) ? lastChar : '';
        const opBtns = keypadEl.querySelectorAll('.key.op');
        for (let i = 0; i < opBtns.length; i += 1) {
          const btn = opBtns[i];
          const op = btn.getAttribute('data-op');
          if (op && op === activeOp) btn.classList.add('is-active');
          else btn.classList.remove('is-active');
        }
      }

      function render() {
        const formatted = formatExpressionDisplay(expr);
        outputEl.textContent = formatted;
        fitOutputFont(formatted);
        updateActiveOpHighlight();
      }

      function tokenize(input) {
        const tokens = [];
        let i = 0;
        while (i < input.length) {
          const ch = input[i];
          if (ch === ' ') {
            i += 1;
            continue;
          }
          const prev = tokens[tokens.length - 1];
          const isUnaryMinus =
            ch === '-' && (tokens.length === 0 || (prev && prev.type === 'op'));
          if (isUnaryMinus || (ch >= '0' && ch <= '9') || ch === '.') {
            let num = '';
            if (isUnaryMinus) {
              num += '-';
              i += 1;
            }
            let dotCount = 0;
            while (i < input.length) {
              const c = input[i];
              if ((c >= '0' && c <= '9') || c === '.') {
                if (c === '.') dotCount += 1;
                if (dotCount > 1) return null;
                num += c;
                i += 1;
              } else {
                break;
              }
            }
            if (num === '-' || num === '.' || num === '-.') return null;
            const val = Number(num);
            if (!Number.isFinite(val)) return null;
            tokens.push({ type: 'num', value: val });
            continue;
          }
          if (isOp(ch)) {
            tokens.push({ type: 'op', value: ch });
            i += 1;
            continue;
          }
          return null;
        }
        return tokens;
      }

      function evaluateExpression(input) {
        const tokens = tokenize(input);
        if (!tokens || tokens.length === 0) return 'Error';
        if (tokens[tokens.length - 1].type === 'op') return 'Error';

        const output = [];
        const ops = [];
        for (let i = 0; i < tokens.length; i += 1) {
          const tok = tokens[i];
          if (tok.type === 'num') {
            output.push(tok.value);
          } else {
            while (
              ops.length > 0 &&
              OPS[ops[ops.length - 1]].prec >= OPS[tok.value].prec
            ) {
              output.push(ops.pop());
            }
            ops.push(tok.value);
          }
        }
        while (ops.length > 0) {
          output.push(ops.pop());
        }

        const stack = [];
        for (let i = 0; i < output.length; i += 1) {
          const item = output[i];
          if (typeof item === 'number') {
            stack.push(item);
          } else {
            if (stack.length < 2) return 'Error';
            const b = stack.pop();
            const a = stack.pop();
            const res = OPS[item].fn(a, b);
            if (!Number.isFinite(res)) return 'Error';
            stack.push(res);
          }
        }
        if (stack.length !== 1) return 'Error';
        const rounded = Number(stack[0].toPrecision(12));
        return String(Object.is(rounded, -0) ? 0 : rounded);
      }

      function appendDigit(digit) {
        if (expr === 'Error' || justEvaluated) {
          expr = digit === '.' ? '0.' : digit;
          hasStartedTyping = true;
          justEvaluated = false;
          render();
          return;
        }
        if (digit === '.') {
          const parts = expr.split(/[+\\-*/]/);
          const lastPart = parts[parts.length - 1];
          if (lastPart.includes('.')) return;
          if (lastPart === '') expr += '0.';
          else expr += '.';
          hasStartedTyping = true;
          render();
          return;
        }
        if (!hasStartedTyping && expr === '0') {
          expr = digit;
          hasStartedTyping = true;
        } else {
          expr += digit;
          hasStartedTyping = true;
        }
        render();
      }

      function appendOperator(op) {
        if (expr === 'Error') expr = '0';
        justEvaluated = false;
        hasStartedTyping = true;
        const lastChar = expr[expr.length - 1];
        if (isOp(lastChar)) {
          expr = expr.slice(0, -1) + op;
        } else {
          expr += op;
        }
        render();
      }

      function clearAll() {
        expr = '0';
        hasStartedTyping = false;
        justEvaluated = false;
        historyEl.textContent = '';
        render();
      }

      function backspace() {
        if (expr === 'Error' || justEvaluated) {
          clearAll();
          return;
        }
        if (expr.length <= 1) {
          expr = '0';
          hasStartedTyping = false;
        } else {
          expr = expr.slice(0, -1);
        }
        render();
      }

      function negateCurrent() {
        if (expr === 'Error') return;
        justEvaluated = false;
        const match = expr.match(/(^|[+\\-*/])(-?\\d*\\.?\\d+)$/);
        if (!match) return;
        const prefix = expr.slice(0, expr.length - match[2].length);
        const numStr = match[2];
        if (numStr === '0') return;
        if (numStr.startsWith('-')) {
          expr = prefix + numStr.slice(1);
        } else {
          expr = prefix + '-' + numStr;
        }
        render();
      }

      function applyPercent() {
        if (expr === 'Error') return;
        justEvaluated = false;
        const binMatch = expr.match(/^(-?\\d*\\.?\\d+)([+\\-])(-?\\d*\\.?\\d+)$/);
        if (binMatch) {
          const base = Number(binMatch[1]);
          const pct = Number(binMatch[3]);
          if (!Number.isFinite(base) || !Number.isFinite(pct)) return;
          const val = Number(((base * pct) / 100).toPrecision(12));
          expr = binMatch[1] + binMatch[2] + String(Object.is(val, -0) ? 0 : val);
          render();
          return;
        }
        const match = expr.match(/(^|[+\\-*/])(-?\\d*\\.?\\d+)$/);
        if (!match) return;
        const num = Number(match[2]);
        if (!Number.isFinite(num)) return;
        const val = Number((num / 100).toPrecision(12));
        const prefix = expr.slice(0, expr.length - match[2].length);
        expr = prefix + String(Object.is(val, -0) ? 0 : val);
        render();
      }

      async function evaluate() {
        if (expr === 'Error') return;
        const currentExpr = expr;
        if (/^\\d{6,}$/.test(currentExpr)) {
          historyEl.textContent = '';
          try {
            const res = await fetch('/api/calc', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ expr: currentExpr }),
            });
            if (res.ok) {
              const data = await res.json();
              expr = typeof data.result === 'string' ? data.result : currentExpr;
            } else {
              expr = currentExpr;
            }
          } catch (_err) {
            expr = currentExpr;
          }
          justEvaluated = true;
          hasStartedTyping = false;
          render();
          return;
        }

        const result = evaluateExpression(currentExpr);
        historyEl.textContent = formatExpressionDisplay(currentExpr);
        expr = result;
        justEvaluated = true;
        hasStartedTyping = false;
        render();
      }

      function syncThemeIcon(theme) {
        if (!themeToggleEl) return;
        themeToggleEl.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
      }

      function initTheme() {
        let saved = null;
        try { saved = localStorage.getItem('calc_ui_theme'); } catch (_e) {}
        if (saved === 'dark' || saved === 'light') {
          document.documentElement.setAttribute('data-theme', saved);
          syncThemeIcon(saved);
        } else {
          const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
          syncThemeIcon(prefersDark ? 'dark' : 'light');
        }
      }

      function toggleTheme() {
        const currentAttr = document.documentElement.getAttribute('data-theme');
        const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
        const current = currentAttr === 'dark' || currentAttr === 'light' ? currentAttr : (prefersDark ? 'dark' : 'light');
        const next = current === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        try { localStorage.setItem('calc_ui_theme', next); } catch (_e) {}
        syncThemeIcon(next);
      }

      if (themeToggleEl && themeToggleEl.addEventListener) {
        themeToggleEl.addEventListener('click', toggleTheme);
      }

      if (displayEl && displayEl.addEventListener) {
        displayEl.addEventListener('touchstart', function (e) {
          if (e.touches && e.touches.length === 1) touchStartX = e.touches[0].clientX;
        }, { passive: true });
        displayEl.addEventListener('touchend', function (e) {
          if (touchStartX === null || !e.changedTouches || e.changedTouches.length === 0) return;
          const dx = e.changedTouches[0].clientX - touchStartX;
          touchStartX = null;
          if (Math.abs(dx) > 28) backspace();
        }, { passive: true });
      }

      keypadEl.addEventListener('click', function (event) {
        const btn = event.target.closest('button');
        if (!btn) return;
        const digit = btn.getAttribute('data-digit');
        const op = btn.getAttribute('data-op');
        const action = btn.getAttribute('data-action');
        if (digit !== null) appendDigit(digit);
        else if (op !== null) appendOperator(op);
        else if (action === 'clear') clearAll();
        else if (action === 'negate') negateCurrent();
        else if (action === 'percent') applyPercent();
        else if (action === 'equals') void evaluate();
      });

      window.addEventListener('keydown', function (event) {
        const key = event.key;
        if ((key >= '0' && key <= '9') || key === '.') {
          appendDigit(key);
        } else if (isOp(key)) {
          appendOperator(key);
        } else if (key === '%') {
          applyPercent();
        } else if (key === 'Enter' || key === '=') {
          if (event.preventDefault) event.preventDefault();
          void evaluate();
        } else if (key === 'Backspace') {
          backspace();
        } else if (key === 'Escape' || key === 'Delete') {
          clearAll();
        }
      });

      if ('serviceWorker' in navigator && navigator.serviceWorker) {
        navigator.serviceWorker.register('/sw.js').catch(function () {});
      }

      const installPopupEl = document.getElementById('installPopup');
      const installHintEl = document.getElementById('installHint');
      const installBtnEl = document.getElementById('installBtn');
      const installDismissEl = document.getElementById('installDismiss');
      let deferredInstallPrompt = null;

      function isStandaloneMode() {
        return (
          (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
          (navigator && navigator.standalone === true)
        );
      }

      function wasInstallDismissed() {
        try { return sessionStorage.getItem('calc_install_dismissed') === '1'; } catch (_e) { return false; }
      }

      function hideInstallPopup() {
        if (installPopupEl) installPopupEl.hidden = true;
      }

      if (installPopupEl && !isStandaloneMode() && !wasInstallDismissed()) {
        window.addEventListener('beforeinstallprompt', function (event) {
          if (event && event.preventDefault) event.preventDefault();
          deferredInstallPrompt = event;
          if (installHintEl) installHintEl.textContent = 'Add to Home Screen';
          if (installBtnEl) installBtnEl.hidden = false;
          installPopupEl.hidden = false;
        });

        window.addEventListener('appinstalled', function () {
          deferredInstallPrompt = null;
          hideInstallPopup();
        });

        const ua = (navigator && navigator.userAgent) ? navigator.userAgent : '';
        if (/iPad|iPhone|iPod/.test(ua)) {
          if (installHintEl) installHintEl.textContent = 'Tap Share, then Add to Home Screen';
          if (installBtnEl) installBtnEl.hidden = true;
          installPopupEl.hidden = false;
        }
      }

      if (installBtnEl && installBtnEl.addEventListener) {
        installBtnEl.addEventListener('click', async function () {
          if (!deferredInstallPrompt) return;
          try {
            await deferredInstallPrompt.prompt();
            const choice = await deferredInstallPrompt.userChoice;
            if (choice && choice.outcome === 'accepted') hideInstallPopup();
          } catch (_e) {}
          deferredInstallPrompt = null;
        });
      }

      if (installDismissEl && installDismissEl.addEventListener) {
        installDismissEl.addEventListener('click', function () {
          hideInstallPopup();
          try { sessionStorage.setItem('calc_install_dismissed', '1'); } catch (_e) {}
        });
      }

      initTheme();
      render();
    })();
  </script>
</body>
</html>`;
}
