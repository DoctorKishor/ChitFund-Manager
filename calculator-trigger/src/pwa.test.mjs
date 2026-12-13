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
});
