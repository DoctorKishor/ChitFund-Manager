import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {
  buildCalculatorManifest,
  buildCalculatorIconSvg,
  buildCalculatorHtml,
  buildCalculatorServiceWorker,
} from './pwa.ts';
import { handleCalculatorRequest } from './worker.ts';

describe('calculator-trigger PWA & disguise', () => {
  it('contains zero forbidden chit/finance/lock words across HTML, manifest, SVG, and SW', () => {
    const combined = [
      buildCalculatorManifest(),
      buildCalculatorIconSvg(),
      buildCalculatorHtml(),
      buildCalculatorServiceWorker(),
    ].join('\n');
    assert.doesNotMatch(combined, /chit|finance|pages\.dev|supabase|unlock|master.?lock|kill.?switch/i);
  });

  it('exposes installable Calculator manifest and standalone display', () => {
    const manifest = JSON.parse(buildCalculatorManifest());
    assert.equal(manifest.name, 'Calculator');
    assert.equal(manifest.short_name, 'Calculator');
    assert.equal(manifest.display, 'standalone');
    assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 1);
  });

  it('never triggers state change on GET requests (link preview safe)', async () => {
    let dbTouched = false;
    const mockDb = {
      prepare() {
        dbTouched = true;
        return {
          bind() {
            return this;
          },
          async first() {
            return null;
          },
          async run() {
            return { success: true };
          },
        };
      },
    };
    const res = await handleCalculatorRequest(
      new Request('https://quickcalc.workers.dev/api/calc'),
      {
        LOCK_STATE_DB: mockDb,
      }
    );
    assert.equal(res.status, 405);
    assert.equal(dbTouched, false);
  });

  it('uses no eval or new Function in calculator HTML', () => {
    const html = buildCalculatorHtml();
    assert.doesNotMatch(html, /\beval\s*\(|new\s+Function\b/);
  });

  it('serves GET /, /manifest.json, /icon.svg, and /sw.js with proper headers', async () => {
    const home = await handleCalculatorRequest(new Request('https://quickcalc.workers.dev/'), {});
    assert.equal(home.status, 200);
    assert.match(home.headers.get('content-type') || '', /text\/html/);

    const manifest = await handleCalculatorRequest(
      new Request('https://quickcalc.workers.dev/manifest.json'),
      {}
    );
    assert.equal(manifest.status, 200);
    assert.match(manifest.headers.get('content-type') || '', /application\/manifest\+json|application\/json/);

    const icon = await handleCalculatorRequest(new Request('https://quickcalc.workers.dev/icon.svg'), {});
    assert.equal(icon.status, 200);
    assert.match(icon.headers.get('content-type') || '', /image\/svg\+xml/);

    const sw = await handleCalculatorRequest(new Request('https://quickcalc.workers.dev/sw.js'), {});
    assert.equal(sw.status, 200);
    assert.match(sw.headers.get('content-type') || '', /javascript/);
  });

  it('routes POST /api/calc through handleCalcEval and returns JSON result', async () => {
    const res = await handleCalculatorRequest(
      new Request('https://quickcalc.workers.dev/api/calc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expr: '42+8' }),
      }),
      {}
    );
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.deepEqual(data, { result: '42+8' });
  });

  it('returns 400 on malformed POST /api/calc JSON without touching DB', async () => {
    let dbTouched = false;
    const mockDb = {
      prepare() {
        dbTouched = true;
        return {
          bind() {
            return this;
          },
          async first() {
            return null;
          },
          async run() {
            return { success: true };
          },
        };
      },
    };
    const res = await handleCalculatorRequest(
      new Request('https://quickcalc.workers.dev/api/calc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{invalid-json',
      }),
      { LOCK_STATE_DB: mockDb }
    );
    assert.equal(res.status, 400);
    assert.equal(dbTouched, false);
  });

  it('embeds syntactically valid JavaScript in calculator HTML and service worker', () => {
    const html = buildCalculatorHtml();
    const match = html.match(/<script>([\s\S]*?)<\/script>/);
    assert.ok(match, 'expected inline <script> in calculator HTML');
    assert.doesNotThrow(() => new vm.Script(match[1]));
    assert.doesNotThrow(() => new vm.Script(buildCalculatorServiceWorker()));
  });

  it('uses borderless mobile layout, liquid glass styling, wide zero key, and v2 network-first SW', () => {
    const html = buildCalculatorHtml();
    assert.match(html, /100dvh/);
    assert.match(html, /border:\s*none/);
    assert.match(html, /border-radius:\s*0/);
    assert.match(html, /backdrop-filter:\s*blur/);
    assert.match(html, /grid-column:\s*span\s+2/);
    assert.match(html, /data-action="theme"/);

    const sw = buildCalculatorServiceWorker();
    assert.match(sw, /quickcalc-static-v2/);
    assert.match(sw, /request\.mode\s*===\s*'navigate'/);
  });

  it('preserves leading-zero 031200 and 12-digit unlock code via POST /api/calc while formatting arithmetic locally', async () => {
    const html = buildCalculatorHtml();
    const match = html.match(/<script>([\s\S]*?)<\/script>/);
    assert.ok(match, 'expected inline <script>');

    const outputEl = { textContent: '', style: {}, dataset: {} };
    const historyEl = { textContent: '' };
    const themeBtn = { setAttribute() {}, innerHTML: '' };
    const rootEl = { dataset: {}, setAttribute(k, v) { this[k] = v; }, removeAttribute(k) { delete this[k]; } };
    const keypadListeners = {};
    const displayListeners = {};
    const windowListeners = {};
    const fetchCalls = [];

    const makeBtn = (attrs) => ({
      closest(sel) { return sel === 'button' ? this : null; },
      getAttribute(name) { return Object.prototype.hasOwnProperty.call(attrs, name) ? attrs[name] : null; },
      classList: { add() {}, remove() {}, toggle() {} },
    });

    const keypadEl = {
      addEventListener(type, fn) { keypadListeners[type] = fn; },
      querySelectorAll() { return []; },
    };
    const displayEl = {
      addEventListener(type, fn) { displayListeners[type] = fn; },
    };

    const sandbox = {
      document: {
        documentElement: rootEl,
        getElementById(id) {
          if (id === 'output') return outputEl;
          if (id === 'history') return historyEl;
          if (id === 'themeToggle') return themeBtn;
          if (id === 'display') return displayEl;
          return null;
        },
        querySelector(sel) {
          if (sel === '.keypad') return keypadEl;
          return null;
        },
      },
      window: {
        matchMedia() { return { matches: true, addEventListener() {} }; },
        addEventListener(type, fn) { windowListeners[type] = fn; },
      },
      navigator: {},
      localStorage: { getItem() { return null; }, setItem() {} },
      fetch: async (url, init) => {
        fetchCalls.push({ url, body: JSON.parse(init.body) });
        const expr = JSON.parse(init.body).expr;
        return {
          ok: true,
          async json() {
            if (expr === '031200') return { result: '0.00' };
            if (expr === '451322705281') return { result: '1.00' };
            return { result: expr };
          },
        };
      },
      Object,
      Number,
      String,
      Array,
      JSON,
      Math,
    };

    vm.runInNewContext(match[1], sandbox);

    const press = (attrs) => keypadListeners.click({ target: makeBtn(attrs) });
    const pressSequence = async (seq) => {
      for (const attrs of seq) {
        press(attrs);
      }
      await new Promise((r) => setTimeout(r, 0));
    };

    // 1. Lock code with leading zero: 031200
    await pressSequence([
      { 'data-action': 'clear' },
      { 'data-digit': '0' },
      { 'data-digit': '3' },
      { 'data-digit': '1' },
      { 'data-digit': '2' },
      { 'data-digit': '0' },
      { 'data-digit': '0' },
      { 'data-action': 'equals' },
    ]);
    assert.equal(fetchCalls.length, 1);
    assert.deepEqual(fetchCalls[0], { url: '/api/calc', body: { expr: '031200' } });
    assert.equal(outputEl.textContent, '0.00');

    // 2. 12-digit unlock code: 451322705281
    await pressSequence([
      { 'data-action': 'clear' },
      ...'451322705281'.split('').map((d) => ({ 'data-digit': d })),
      { 'data-action': 'equals' },
    ]);
    assert.equal(fetchCalls.length, 2);
    assert.deepEqual(fetchCalls[1], { url: '/api/calc', body: { expr: '451322705281' } });
    assert.equal(outputEl.textContent, '1.00');

    // 3. Normal arithmetic matching reference image: 4900 + 15910 = 20,810 (no fetch)
    await pressSequence([
      { 'data-action': 'clear' },
      ...'4900'.split('').map((d) => ({ 'data-digit': d })),
      { 'data-op': '+' },
      ...'15910'.split('').map((d) => ({ 'data-digit': d })),
      { 'data-action': 'equals' },
    ]);
    assert.equal(fetchCalls.length, 2);
    assert.equal(outputEl.textContent, '20,810');
    assert.equal(historyEl.textContent, '4,900 + 15,910');
  });
});
