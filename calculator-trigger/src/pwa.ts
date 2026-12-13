export function buildCalculatorManifest(): string {
  return JSON.stringify(
    {
      name: 'Calculator',
      short_name: 'Calculator',
      description: 'Fast standard calculator for everyday arithmetic',
      start_url: '/',
      display: 'standalone',
      background_color: '#0f172a',
      theme_color: '#0f172a',
      icons: [
        {
          src: '/icon.svg',
          sizes: 'any',
          type: 'image/svg+xml',
          purpose: 'any maskable',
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
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1e293b"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#fb923c"/>
      <stop offset="100%" stop-color="#ea580c"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#bg)"/>
  <rect x="64" y="64" width="384" height="104" rx="24" fill="#020617" stroke="#334155" stroke-width="4"/>
  <text x="416" y="136" text-anchor="end" font-family="system-ui, -apple-system, sans-serif" font-size="56" font-weight="600" fill="#f8fafc">0</text>
  <g fill="#334155">
    <rect x="64" y="200" width="80" height="56" rx="16"/>
    <rect x="165" y="200" width="80" height="56" rx="16"/>
    <rect x="267" y="200" width="80" height="56" rx="16"/>
    <rect x="64" y="274" width="80" height="56" rx="16"/>
    <rect x="165" y="274" width="80" height="56" rx="16"/>
    <rect x="267" y="274" width="80" height="56" rx="16"/>
    <rect x="64" y="348" width="80" height="56" rx="16"/>
    <rect x="165" y="348" width="80" height="56" rx="16"/>
    <rect x="267" y="348" width="80" height="56" rx="16"/>
  </g>
  <g fill="#475569">
    <rect x="368" y="200" width="80" height="56" rx="16"/>
    <rect x="368" y="274" width="80" height="56" rx="16"/>
  </g>
  <rect x="368" y="348" width="80" height="100" rx="16" fill="url(#accent)"/>
  <rect x="64" y="422" width="283" height="26" rx="13" fill="#1e293b"/>
</svg>`;
}

export function buildCalculatorServiceWorker(): string {
  return `const CACHE_NAME = 'quickcalc-static-v1';
const PRECACHE_URLS = ['/', '/manifest.json', '/icon.svg'];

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

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) {
        return cached;
      }
      return fetch(event.request).then((response) => {
        if (response && response.ok && url.origin === self.location.origin) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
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
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <meta name="theme-color" content="#0f172a" media="(prefers-color-scheme: dark)" />
  <meta name="theme-color" content="#f1f5f9" media="(prefers-color-scheme: light)" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-title" content="Calculator" />
  <title>Calculator</title>
  <link rel="manifest" href="/manifest.json" />
  <link rel="icon" type="image/svg+xml" href="/icon.svg" />
  <style>
    :root {
      color-scheme: light dark;
      --bg: #f1f5f9;
      --panel: #ffffff;
      --panel-border: #e2e8f0;
      --display-bg: #f8fafc;
      --text: #0f172a;
      --muted: #64748b;
      --key-bg: #e2e8f0;
      --key-hover: #cbd5e1;
      --fn-bg: #cbd5e1;
      --fn-hover: #94a3b8;
      --op-bg: #e0e7ff;
      --op-text: #3730a3;
      --op-hover: #c7d2fe;
      --eq-bg: #ea580c;
      --eq-hover: #c2410c;
      --eq-text: #ffffff;
    }

    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #020617;
        --panel: #0f172a;
        --panel-border: #1e293b;
        --display-bg: #090d16;
        --text: #f8fafc;
        --muted: #94a3b8;
        --key-bg: #1e293b;
        --key-hover: #334155;
        --fn-bg: #334155;
        --fn-hover: #475569;
        --op-bg: #1e1b4b;
        --op-text: #a5b4fc;
        --op-hover: #312e81;
        --eq-bg: #ea580c;
        --eq-hover: #f97316;
        --eq-text: #ffffff;
      }
    }

    * {
      box-sizing: border-box;
      -webkit-tap-highlight-color: transparent;
    }

    html, body {
      margin: 0;
      padding: 0;
      height: 100%;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
    }

    body {
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
    }

    .calc-shell {
      width: 100%;
      max-width: 360px;
      background: var(--panel);
      border: 1px solid var(--panel-border);
      border-radius: 28px;
      padding: 18px;
      box-shadow: 0 20px 45px rgba(2, 6, 23, 0.25);
    }

    .display {
      background: var(--display-bg);
      border: 1px solid var(--panel-border);
      border-radius: 18px;
      padding: 16px 18px;
      margin-bottom: 16px;
      min-height: 104px;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      align-items: flex-end;
      overflow: hidden;
    }

    .history {
      font-size: 0.9rem;
      color: var(--muted);
      min-height: 1.25em;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }

    .current {
      font-size: 2.35rem;
      font-weight: 600;
      line-height: 1.2;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
      margin-top: 4px;
    }

    .keypad {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
    }

    button {
      appearance: none;
      border: none;
      border-radius: 16px;
      height: 60px;
      font-size: 1.25rem;
      font-weight: 600;
      cursor: pointer;
      background: var(--key-bg);
      color: var(--text);
      transition: transform 0.06s ease, background-color 0.12s ease;
      user-select: none;
    }

    button:active {
      transform: scale(0.96);
    }

    button:hover {
      background: var(--key-hover);
    }

    button.fn {
      background: var(--fn-bg);
    }

    button.fn:hover {
      background: var(--fn-hover);
    }

    button.op {
      background: var(--op-bg);
      color: var(--op-text);
    }

    button.op:hover {
      background: var(--op-hover);
    }

    button.eq {
      background: var(--eq-bg);
      color: var(--eq-text);
    }

    button.eq:hover {
      background: var(--eq-hover);
    }
  </style>
</head>
<body>
  <main class="calc-shell" aria-label="Calculator">
    <section class="display" aria-live="polite">
      <div id="history" class="history"></div>
      <div id="output" class="current">0</div>
    </section>
    <section class="keypad">
      <button type="button" class="fn" data-action="clear">C</button>
      <button type="button" class="fn" data-action="backspace" aria-label="Backspace">&#9003;</button>
      <button type="button" class="op" data-op="%">%</button>
      <button type="button" class="op" data-op="/">&#247;</button>

      <button type="button" data-digit="7">7</button>
      <button type="button" data-digit="8">8</button>
      <button type="button" data-digit="9">9</button>
      <button type="button" class="op" data-op="*">&#215;</button>

      <button type="button" data-digit="4">4</button>
      <button type="button" data-digit="5">5</button>
      <button type="button" data-digit="6">6</button>
      <button type="button" class="op" data-op="-">-</button>

      <button type="button" data-digit="1">1</button>
      <button type="button" data-digit="2">2</button>
      <button type="button" data-digit="3">3</button>
      <button type="button" class="op" data-op="+">+</button>

      <button type="button" class="fn" data-action="negate">+/-</button>
      <button type="button" data-digit="0">0</button>
      <button type="button" data-digit=".">.</button>
      <button type="button" class="eq" data-action="equals">=</button>
    </section>
  </main>

  <script>
    (function () {
      const outputEl = document.getElementById('output');
      const historyEl = document.getElementById('history');
      let expr = '0';
      let justEvaluated = false;

      const OPS = {
        '+': { prec: 1, fn: (a, b) => a + b },
        '-': { prec: 1, fn: (a, b) => a - b },
        '*': { prec: 2, fn: (a, b) => a * b },
        '/': { prec: 2, fn: (a, b) => (b === 0 ? NaN : a / b) },
        '%': { prec: 2, fn: (a, b) => (b === 0 ? NaN : a % b) },
      };

      function isOp(ch) {
        return ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '%';
      }

      function formatDisplay(raw) {
        return raw.replace(/\\*/g, '\\u00d7').replace(/\\//g, '\\u00f7');
      }

      function render() {
        outputEl.textContent = formatDisplay(expr);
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
          justEvaluated = false;
          render();
          return;
        }
        if (digit === '.') {
          const parts = expr.split(/[+\\-*/%]/);
          const lastPart = parts[parts.length - 1];
          if (lastPart.includes('.')) return;
          if (lastPart === '') {
            expr += '0.';
          } else {
            expr += '.';
          }
          render();
          return;
        }
        if (expr === '0') {
          expr = digit;
        } else {
          expr += digit;
        }
        render();
      }

      function appendOperator(op) {
        if (expr === 'Error') {
          expr = '0';
        }
        justEvaluated = false;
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
        historyEl.textContent = '';
        justEvaluated = false;
        render();
      }

      function backspace() {
        if (expr === 'Error' || justEvaluated) {
          clearAll();
          return;
        }
        if (expr.length <= 1) {
          expr = '0';
        } else {
          expr = expr.slice(0, -1);
        }
        render();
      }

      function negateCurrent() {
        if (expr === 'Error') return;
        justEvaluated = false;
        const match = expr.match(/(^|[+\\-*/%])(-?\\d*\\.?\\d+)$/);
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

      async function evaluate() {
        if (expr === 'Error') return;
        const currentExpr = expr;
        if (/^\\d{6,}$/.test(currentExpr)) {
          historyEl.textContent = currentExpr;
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
          render();
          return;
        }

        const result = evaluateExpression(currentExpr);
        historyEl.textContent = formatDisplay(currentExpr) + ' =';
        expr = result;
        justEvaluated = true;
        render();
      }

      document.querySelector('.keypad').addEventListener('click', function (event) {
        const btn = event.target.closest('button');
        if (!btn) return;
        const digit = btn.getAttribute('data-digit');
        const op = btn.getAttribute('data-op');
        const action = btn.getAttribute('data-action');
        if (digit !== null) appendDigit(digit);
        else if (op !== null) appendOperator(op);
        else if (action === 'clear') clearAll();
        else if (action === 'backspace') backspace();
        else if (action === 'negate') negateCurrent();
        else if (action === 'equals') void evaluate();
      });

      window.addEventListener('keydown', function (event) {
        const key = event.key;
        if ((key >= '0' && key <= '9') || key === '.') {
          appendDigit(key);
        } else if (isOp(key)) {
          appendOperator(key);
        } else if (key === 'Enter' || key === '=') {
          event.preventDefault();
          void evaluate();
        } else if (key === 'Backspace') {
          backspace();
        } else if (key === 'Escape') {
          clearAll();
        }
      });

      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/sw.js').catch(function () {});
      }

      render();
    })();
  </script>
</body>
</html>`;
}
