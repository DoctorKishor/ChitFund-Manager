# Emergency Master Lock & Disguised Calculator Trigger Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a ₹0 Cloudflare D1-backed emergency master switch controlled by a standalone Disguised Calculator PWA that instantly locks `chitfund-manager.pages.dev`, wipes local sessions/caches, enforces strictly online-only fail-closed behavior, and rebrands the installed staff PWA to `"Finance"`.

**Architecture:** A shared Cloudflare D1 database (`LOCK_STATE_DB`) holds the single `gate_control` state (`"live"` | `"locked"`) and unlock rate-limit state. On `chitfund-manager.pages.dev`, Cloudflare Pages Functions (`functions/`)—sharing a pure core handler with `cloudflare/gate-worker.ts`—return real HTTP `404 Not Found` (`Cache-Control: no-store`) when locked, while a top-level fail-closed `MasterLockGate` in `src/app/layout.tsx` polls `/__gate/status`, blocks offline/Airplane Mode with a Chrome-style dead screen, and wipes `localStorage`/`sessionStorage`/SW caches/IndexedDB on lock. A separate standalone Cloudflare Worker (`calculator-trigger/`) serves an installable `"Calculator"` PWA that verifies salted SHA-256 lock and unlock hashes via server-side secrets.

**Tech Stack:** Next.js 16 (`output: "export"`), React 19, TypeScript, Cloudflare Pages Functions, Cloudflare Workers, Cloudflare D1 (Free Plan), Web Crypto API (`crypto.subtle`), Node.js `node:test`.

**Spec:** [`docs/superpowers/specs/2026-12-13-emergency-master-lock-design.md`](file:///d:/Projects/Antigravity/Chit%20Funds%20Manager/docs/superpowers/specs/2026-12-13-emergency-master-lock-design.md)

## Global Constraints

- **Target Cost:** ₹0 / $0 — strictly Cloudflare Free Plan (Pages Functions / Workers + D1 Free Plan) and existing Supabase Free Plan; add zero paid services or new runtime npm dependencies.
- **Domain Preserved:** Keep `chitfund-manager.pages.dev` (`"name": "chitfund-manager"` in `wrangler.jsonc`) unchanged so printed QR passbooks continue working.
- **Zero-Clue Lockdown:** Locked and offline screens must show zero `"Chit Funds"`, `"Maintenance"`, `"Admin"`, logos, or recovery/login buttons.
- **Lock Everyone Equally:** `MasterLockGate` locks all roles (`admin`, `manager`, `subscriber`, custom roles) and wraps all routes (`/` and `/passbook`).
- **Strictly Online-Only (Fail-Closed):** Never cache `/` or `/passbook` HTML in `public/sw.js`; never render the app until `GET /__gate/status` returns HTTP 200 `{ "state": "live" }`.
- **Manual-Only & Lock-Safe Cooldown:** No automatic dead-man's timer; 15-minute cooldown after 5 failed attempts throttles **only** `UNLOCK_CODE_HASH` and **never** blocks `LOCK_CODE_HASH`.
- **Secrets Hygiene:** Lock/unlock codes exist only as salted SHA-256 hashes in Cloudflare Worker Secrets (`CODE_SALT`, `LOCK_CODE_HASH`, `UNLOCK_CODE_HASH`), never in client HTML/JS/manifest or git-tracked files.
- **Build Gate:** `npm run build` and `npm run lint` must exit 0 with zero TypeScript errors.

## Review Focus

- **Missing D1 binding or unseeded `gate_control` row on edge request:** `readGateState` must handle a missing row by defaulting safely to `"live"` without throwing a 500 error, while missing `LOCK_STATE_DB` binding returns `{ state: "locked" }` fail-closed in production or throws a clear diagnostic only in unit tests.
- **Link-preview / accidental `GET` request to calculator trigger:** Only `POST /api/calc` with JSON `{ expr }` evaluates codes; `GET /` and `GET /api/calc` must never mutate `gate_control`.
- **6+ digit arithmetic or casual numbers on calculator blocking emergency lock:** Client must only call `POST /api/calc` on pure digits (`6+` chars, no operators), and `handleCalcEval` must verify `LOCK_CODE_HASH` *before* checking `unlock_rate_limit` cooldown.
- **Stale browser or Service Worker cache serving unlocked HTML after lock (or 404 after unlock):** Edge gate must attach `Cache-Control: no-store, no-cache, must-revalidate` to `/__gate/status`, `404` responses, and `text/html` responses; `public/sw.js` must exclude `/__gate/*` and HTML navigations from Cache Storage.
- **Partial local storage wipe leaving subscriber or Supabase tokens behind:** `wipeLocalAppData` must independently guard `localStorage.clear()`, `sessionStorage.clear()`, `caches.delete()`, `serviceWorker` unregistration, `indexedDB` deletion, and `supabase.auth.signOut({ scope: 'local' })` so an error in one API never aborts clearing the others.

---

## File Structure

- `cloudflare/d1-schema.sql` — Shared D1 schema (`gate_control`, `unlock_rate_limit`) and seed rows.
- `cloudflare/gate-core.ts` — Pure TypeScript edge gate handler (`D1DatabaseLike`, `readGateState`, `handleGateRequest`, `buildNotFoundResponse`) shared by Pages Functions and Workers.
- `cloudflare/gate-core.test.mjs` — Unit tests for edge gate behavior (`live`, `locked`, `/__gate/status`, `Cache-Control: no-store`, missing row).
- `functions/__gate/status.ts` — Cloudflare Pages Function handling `/__gate/status` directly.
- `functions/_middleware.ts` — Cloudflare Pages middleware delegating all requests to `handleGateRequest`.
- `cloudflare/gate-worker.ts` — Optional Cloudflare Workers entry point for `wrangler.jsonc` (`npx wrangler deploy`) using the same `handleGateRequest`.
- `wrangler.jsonc` — Add `main`, `assets.binding`, `assets.run_worker_first`, and `d1_databases` placeholder config while keeping `"name": "chitfund-manager"`.
- `tsconfig.json` — Exclude `calculator-trigger` so the separate Worker's files stay isolated from Next.js root compilation.
- `calculator-trigger/wrangler.jsonc` — Standalone Worker config bound to shared `LOCK_STATE_DB`.
- `calculator-trigger/src/calc-core.ts` — Pure salted SHA-256 hashing, constant-time compare, lock-first verification, and 5-failure/15-min unlock cooldown logic.
- `calculator-trigger/src/calc-core.test.mjs` — Unit tests for lock, unlock, cooldown bypass on lock, cooldown enforcement on unlock, and echo fallback.
- `calculator-trigger/src/pwa.ts` — Calculator `manifest.json`, SVG icon, offline calculator `sw.js`, and HTML shell (`index.html` response) with zero forbidden strings.
- `calculator-trigger/src/worker.ts` — HTTP router (`GET /`, `/manifest.json`, `/icon.svg`, `/sw.js`, `POST /api/calc`) for `calculator-trigger`.
- `calculator-trigger/src/pwa.test.mjs` — Tests verifying valid manifest/HTML and zero forbidden words (`chit`, `finance`, `lock`, `pages.dev`).
- `src/utils/masterLock.ts` — Pure client helpers: `fetchGateStatus`, `wipeLocalAppData`, and state types (`"checking" | "live" | "locked" | "offline"`).
- `src/utils/masterLock.test.mjs` — Unit tests for `fetchGateStatus` (200 live, 200 locked, 404, 500, invalid JSON, timeout/network error) and `wipeLocalAppData`.
- `src/components/MasterLockGate.tsx` — Top-level fail-closed UI wrapper (`checking`, Chrome-style `offline`, `404 Not Found`, continuous focus/visibility/online/offline/12s heartbeat listeners).
- `src/app/layout.tsx` — Wrap `AuthProvider` and children inside `MasterLockGate`; update metadata to `"Finance"`.
- `public/sw.js`, `public/offline.html`, `public/manifest.json`, `public/favicon.svg`, `public/icon.svg`, PNG icons — De-brand to `"Finance"`, neutral geometric icon, Chrome-style `"This site can't be reached"` offline fallback, and remove HTML/gate caching.
- `src/components/NetworkStatusBanner.tsx`, `src/context/BackNavigationContext.tsx` — Replace `"Chit Funds Manager"` strings with `"Finance"`.
- `src/utils/swConfig.test.mjs` — Verification tests for `manifest.json`, `offline.html`, and `sw.js` rules.
- `scripts/generate-lock-secrets.mjs` — Local CLI helper to generate `CODE_SALT`, `LOCK_CODE_HASH`, and `UNLOCK_CODE_HASH`.
- `docs/superpowers/runbooks/emergency-lock-deploy.md` — Non-coder deployment & verification checklist.

---

### Task 1: Shared Cloudflare D1 Schema & Edge Gate Core

**Files:**
- Create: `cloudflare/d1-schema.sql`
- Create: `cloudflare/gate-core.ts`
- Test: `cloudflare/gate-core.test.mjs`

**Interfaces:**
- Produces:
  - `export type GateState = 'live' | 'locked';`
  - `export interface D1DatabaseLike { prepare(query: string): D1PreparedStatementLike; }`
  - `export async function readGateState(db: D1DatabaseLike | undefined): Promise<GateState>`
  - `export function buildNotFoundResponse(isHtmlRequest: boolean): Response`
  - `export async function handleGateRequest(request: Request, db: D1DatabaseLike | undefined, forwardLive: (req: Request) => Promise<Response>): Promise<Response>`

- [ ] **Step 1: Write the failing test in `cloudflare/gate-core.test.mjs`**

```javascript
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { handleGateRequest, readGateState } from './gate-core.ts';

function createMockDb(row, shouldThrow = false) {
  return {
    prepare() {
      return {
        async first() {
          if (shouldThrow) throw new Error('D1 unavailable');
          return row;
        },
        bind() { return this; },
        async run() { return { success: true }; },
      };
    },
  };
}

describe('gate-core', () => {
  it('returns live from /__gate/status with no-store header when gate_control is live', async () => {
    const db = createMockDb({ state: 'live' });
    const res = await handleGateRequest(
      new Request('https://chitfund-manager.pages.dev/__gate/status'),
      db,
      async () => new Response('should-not-forward')
    );
    assert.equal(res.status, 200);
    assert.match(res.headers.get('cache-control') || '', /no-store/);
    assert.deepEqual(await res.json(), { state: 'live' });
  });

  it('returns 404 Not Found with zero chit text and no-store when state is locked', async () => {
    const db = createMockDb({ state: 'locked' });
    const res = await handleGateRequest(
      new Request('https://chitfund-manager.pages.dev/', {
        headers: { accept: 'text/html' },
      }),
      db,
      async () => new Response('<h1>Chit Funds</h1>', { status: 200 })
    );
    assert.equal(res.status, 404);
    assert.match(res.headers.get('cache-control') || '', /no-store/);
    const body = await res.text();
    assert.match(body, /404/);
    assert.doesNotMatch(body, /chit|finance|admin|maintenance/i);
  });

  it('still returns 200 JSON { state: "locked" } on /__gate/status so open PWAs self-wipe', async () => {
    const db = createMockDb({ state: 'locked' });
    const res = await handleGateRequest(
      new Request('https://chitfund-manager.pages.dev/__gate/status'),
      db,
      async () => new Response('unused')
    );
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { state: 'locked' });
  });

  it('forwards live HTML requests and forces Cache-Control: no-store on text/html', async () => {
    const db = createMockDb({ state: 'live' });
    const res = await handleGateRequest(
      new Request('https://chitfund-manager.pages.dev/'),
      db,
      async () => new Response('<html>live</html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600' },
      })
    );
    assert.equal(res.status, 200);
    assert.match(res.headers.get('cache-control') || '', /no-store/);
    assert.equal(await res.text(), '<html>live</html>');
  });

  it('defaults to live if gate_control row is missing, and fails closed to locked if DB binding is undefined', async () => {
    assert.equal(await readGateState(createMockDb(null)), 'live');
    assert.equal(await readGateState(undefined), 'locked');
    assert.equal(await readGateState(createMockDb(null, true)), 'locked');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `& "C:\Program Files\nodejs\node.exe" --test cloudflare/gate-core.test.mjs`
Expected: FAIL with module not found for `./gate-core.ts`.

- [ ] **Step 3: Create `cloudflare/d1-schema.sql` and implement `cloudflare/gate-core.ts`**

- In `cloudflare/d1-schema.sql`, define `gate_control` (`id INTEGER PRIMARY KEY CHECK (id = 1)`, `state TEXT NOT NULL CHECK (state IN ('live', 'locked'))`, `updated_at TEXT NOT NULL`) and `unlock_rate_limit` (`id INTEGER PRIMARY KEY CHECK (id = 1)`, `failed_attempts INTEGER NOT NULL DEFAULT 0`, `locked_until TEXT`), seeded via `INSERT OR IGNORE` with `(1, 'live', CURRENT_TIMESTAMP)` and `(1, 0, NULL)`.
- In `cloudflare/gate-core.ts`, implement `readGateState`, `buildNotFoundResponse`, and `handleGateRequest` using minimal structural `D1DatabaseLike` types (no `@cloudflare/workers-types` dependency) and `NO_STORE = 'no-store, no-cache, must-revalidate'`. Ensure `buildNotFoundResponse(true)` returns a clean generic `404 Not Found` HTML page containing zero chit/finance/admin wording.

- [ ] **Step 4: Run test to verify it passes**

Run: `& "C:\Program Files\nodejs\node.exe" --test cloudflare/gate-core.test.mjs`
Expected: PASS (5/5 tests pass).

- [ ] **Step 5: Commit**

```bash
git add cloudflare/d1-schema.sql cloudflare/gate-core.ts cloudflare/gate-core.test.mjs
git commit -m "feat(lock): add shared D1 schema and Cloudflare edge gate core"
```

---

### Task 2: Wire Cloudflare Pages Functions & Workers Gate Entry

**Files:**
- Create: `functions/__gate/status.ts`
- Create: `functions/_middleware.ts`
- Create: `cloudflare/gate-worker.ts`
- Modify: `wrangler.jsonc`
- Modify: `tsconfig.json`

**Interfaces:**
- Consumes: `handleGateRequest`, `D1DatabaseLike` from `../cloudflare/gate-core`

- [ ] **Step 1: Add `"calculator-trigger"` to `exclude` in `tsconfig.json`**

Keep `"node_modules"` and add `"calculator-trigger"` so root Next.js `tsc` doesn't scan the standalone Worker's project directory.

- [ ] **Step 2: Create `functions/__gate/status.ts` and `functions/_middleware.ts`**

- Define lightweight inline `PagesContextLike` (`request: Request; env: { LOCK_STATE_DB?: D1DatabaseLike }; next: () => Promise<Response>`) so zero external ambient types are needed.
- In `functions/__gate/status.ts`, export `onRequestGet(context)` calling `handleGateRequest(context.request, context.env.LOCK_STATE_DB, context.next)`.
- In `functions/_middleware.ts`, export `onRequest(context)` calling `handleGateRequest(context.request, context.env.LOCK_STATE_DB, context.next)`.

- [ ] **Step 3: Create `cloudflare/gate-worker.ts` and update `wrangler.jsonc`**

- In `cloudflare/gate-worker.ts`, export default `{ async fetch(request: Request, env: { ASSETS: { fetch(req: Request): Promise<Response> }; LOCK_STATE_DB?: D1DatabaseLike }): Promise<Response> }` delegating to `handleGateRequest(request, env.LOCK_STATE_DB, (req) => env.ASSETS.fetch(req))`.
- Update `wrangler.jsonc`: keep `"name": "chitfund-manager"`, add `"main": "cloudflare/gate-worker.ts"`, keep `"assets": { "directory": "./out", "binding": "ASSETS", "run_worker_first": true }`, and add `"d1_databases": [{ "binding": "LOCK_STATE_DB", "database_name": "lock-state-db", "database_id": "REPLACE_WITH_D1_DATABASE_ID" }]`.

- [ ] **Step 4: Verify TypeScript compilation with Next.js typecheck**

Run: `$env:PATH = "C:\Program Files\nodejs;$env:PATH"; npx tsc --noEmit`
Expected: Exit code 0 (zero TypeScript errors across `functions/`, `cloudflare/`, and `src/`).

- [ ] **Step 5: Commit**

```bash
git add tsconfig.json wrangler.jsonc functions/__gate/status.ts functions/_middleware.ts cloudflare/gate-worker.ts
git commit -m "feat(lock): wire Pages Functions and Wrangler Worker to shared gate core"
```

---

### Task 3: Disguised Calculator Core Logic (Lock/Unlock Hashes & Lock-Safe Rate Limiting)

**Files:**
- Create: `calculator-trigger/src/calc-core.ts`
- Test: `calculator-trigger/src/calc-core.test.mjs`

**Interfaces:**
- Consumes: `D1DatabaseLike` (redeclare minimal structural interface inside `calc-core.ts` so `calculator-trigger` stays 100% self-contained)
- Produces:
  - `export interface CalcSecretEnv { CODE_SALT?: string; LOCK_CODE_HASH?: string; UNLOCK_CODE_HASH?: string; }`
  - `export async function sha256Salted(salt: string, code: string): Promise<string>`
  - `export function constantTimeEqual(a: string, b: string): boolean`
  - `export async function handleCalcEval(expr: string, env: CalcSecretEnv, db: D1DatabaseLike | undefined, nowMs?: number): Promise<{ result: string }>`

- [ ] **Step 1: Write the failing tests in `calculator-trigger/src/calc-core.test.mjs`**

```javascript
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { sha256Salted, handleCalcEval } from './calc-core.ts';

function createStatefulMockDb(initialState = 'live') {
  const store = {
    state: initialState,
    failedAttempts: 0,
    lockedUntil: null,
  };
  return {
    store,
    prepare(sql) {
      let params = [];
      return {
        bind(...args) { params = args; return this; },
        async first() {
          if (sql.includes('unlock_rate_limit')) {
            return { failed_attempts: store.failedAttempts, locked_until: store.lockedUntil };
          }
          return { state: store.state };
        },
        async run() {
          if (sql.includes('UPDATE gate_control')) {
            store.state = params[0];
          } else if (sql.includes('UPDATE unlock_rate_limit')) {
            store.failedAttempts = params[0];
            store.lockedUntil = params[1];
          }
          return { success: true };
        },
      };
    },
  };
}

describe('calc-core', async () => {
  const salt = 'test-salt-99';
  const lockCode = '749210';
  const unlockCode = '951753852';
  const env = {
    CODE_SALT: salt,
    LOCK_CODE_HASH: await sha256Salted(salt, lockCode),
    UNLOCK_CODE_HASH: await sha256Salted(salt, unlockCode),
  };

  it('locks gate_control and returns "0.00" when LOCK_CODE_HASH matches', async () => {
    const db = createStatefulMockDb('live');
    const out = await handleCalcEval(lockCode, env, db, 1000);
    assert.deepEqual(out, { result: '0.00' });
    assert.equal(db.store.state, 'locked');
  });

  it('unlocks gate_control and returns "1.00" when UNLOCK_CODE_HASH matches', async () => {
    const db = createStatefulMockDb('locked');
    const out = await handleCalcEval(unlockCode, env, db, 1000);
    assert.deepEqual(out, { result: '1.00' });
    assert.equal(db.store.state, 'live');
  });

  it('echoes unmatched digits unchanged and triggers 15-min unlock cooldown after 5 failures', async () => {
    const db = createStatefulMockDb('locked');
    const t0 = 1_000_000;
    for (let i = 0; i < 5; i++) {
      const res = await handleCalcEval('111111', env, db, t0 + i * 1000);
      assert.deepEqual(res, { result: '111111' });
    }
    assert.equal(db.store.failedAttempts, 5);
    assert.ok(db.store.lockedUntil !== null);

    // During 15-min cooldown, even valid unlockCode is ignored and echoed
    const blockedUnlock = await handleCalcEval(unlockCode, env, db, t0 + 60_000);
    assert.deepEqual(blockedUnlock, { result: unlockCode });
    assert.equal(db.store.state, 'locked');

    // After 15 minutes + 1s, unlockCode works again
    const allowedUnlock = await handleCalcEval(unlockCode, env, db, t0 + 15 * 60_000 + 5_000);
    assert.deepEqual(allowedUnlock, { result: '1.00' });
    assert.equal(db.store.state, 'live');
  });

  it('NEVER blocks emergency Lock code even when unlock cooldown is active', async () => {
    const db = createStatefulMockDb('live');
    db.store.failedAttempts = 5;
    db.store.lockedUntil = new Date(2_000_000).toISOString();
    const out = await handleCalcEval(lockCode, env, db, 1_500_000);
    assert.deepEqual(out, { result: '0.00' });
    assert.equal(db.store.state, 'locked');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `& "C:\Program Files\nodejs\node.exe" --test calculator-trigger/src/calc-core.test.mjs`
Expected: FAIL with module not found for `./calc-core.ts`.

- [ ] **Step 3: Implement `calculator-trigger/src/calc-core.ts`**

- Implement `sha256Salted(salt, code)` via Web Crypto `crypto.subtle.digest('SHA-256', ...)` hashing `${salt}:${code}` into lowercase hex.
- Implement `constantTimeEqual(a, b)` using XOR across fixed-length comparison.
- In `handleCalcEval`:
  1. Trim `expr`; if not `/^\d{6,32}$/`, return `{ result: expr }` immediately without touching DB.
  2. If `CODE_SALT` missing or DB missing, return `{ result: expr }`.
  3. Compute `candidateHash = await sha256Salted(env.CODE_SALT, clean)`.
  4. **Check `LOCK_CODE_HASH` FIRST** (unconditionally, ignoring cooldown): on match, `UPDATE gate_control SET state = 'locked', updated_at = ? WHERE id = 1`, reset `unlock_rate_limit` to `(0, NULL)`, return `{ result: '0.00' }`.
  5. Read `unlock_rate_limit`; if `locked_until` exists and `Date.parse(locked_until) > nowMs`, return `{ result: expr }`.
  6. Compare `candidateHash` with `UNLOCK_CODE_HASH`: on match, `UPDATE gate_control SET state = 'live', updated_at = ? WHERE id = 1`, reset `unlock_rate_limit` to `(0, NULL)`, return `{ result: '1.00' }`.
  7. On mismatch: increment `failed_attempts`; if `nextAttempts >= 5`, set `locked_until = new Date(nowMs + 15 * 60_000).toISOString()`; update `unlock_rate_limit` and return `{ result: expr }`.

- [ ] **Step 4: Run test to verify it passes**

Run: `& "C:\Program Files\nodejs\node.exe" --test calculator-trigger/src/calc-core.test.mjs`
Expected: PASS (4/4 tests pass).

- [ ] **Step 5: Commit**

```bash
git add calculator-trigger/src/calc-core.ts calculator-trigger/src/calc-core.test.mjs
git commit -m "feat(calculator-trigger): add salted hash evaluation and lock-safe rate limiter"
```

---

### Task 4: Disguised Calculator PWA, UI & Standalone Worker

**Files:**
- Create: `calculator-trigger/src/pwa.ts`
- Create: `calculator-trigger/src/worker.ts`
- Create: `calculator-trigger/wrangler.jsonc`
- Create: `calculator-trigger/tsconfig.json`
- Test: `calculator-trigger/src/pwa.test.mjs`

**Interfaces:**
- Consumes: `handleCalcEval`, `CalcSecretEnv`, `D1DatabaseLike` from `./calc-core`
- Produces:
  - `export function buildCalculatorManifest(): string`
  - `export function buildCalculatorIconSvg(): string`
  - `export function buildCalculatorServiceWorker(): string`
  - `export function buildCalculatorHtml(): string`
  - `export async function handleCalculatorRequest(request: Request, env: WorkerEnv): Promise<Response>`

- [ ] **Step 1: Write the failing test in `calculator-trigger/src/pwa.test.mjs`**

```javascript
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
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
        return { bind() { return this; }, async first() { return null; }, async run() { return { success: true }; } };
      },
    };
    const res = await handleCalculatorRequest(new Request('https://quickcalc.workers.dev/api/calc'), {
      LOCK_STATE_DB: mockDb,
    });
    assert.equal(res.status, 405);
    assert.equal(dbTouched, false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `& "C:\Program Files\nodejs\node.exe" --test calculator-trigger/src/pwa.test.mjs`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement `calculator-trigger/src/pwa.ts`, `calculator-trigger/src/worker.ts`, `calculator-trigger/wrangler.jsonc`, and `calculator-trigger/tsconfig.json`**

- `pwa.ts`:
  - `buildCalculatorManifest()`: Valid PWA manifest (`"Calculator"`, `"display": "standalone"`, `/icon.svg`).
  - `buildCalculatorIconSvg()`: Crisp calculator SVG icon (`512x512` viewBox).
  - `buildCalculatorServiceWorker()`: Caches `/`, `/manifest.json`, `/icon.svg`; passes `/api/` straight to network.
  - `buildCalculatorHtml()`: Clean, responsive mobile-first dark/light standard calculator (`0–9`, `.`, `+`, `-`, `×`, `÷`, `%`, `+/-`, `C`, `⌫`, `=`) using safe math evaluation (`Function` prohibited — implement an explicit shunting-yard/operator parser for `+ - * / %`). Only when `=` is pressed on a pure `6+` digit number (no pending operator), calls `fetch('/api/calc', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expr }) })` and displays `data.result`; falls back to displaying `expr` if offline. Registers `/sw.js`.
- `worker.ts`: Routes `GET /`, `GET /manifest.json`, `GET /icon.svg`, `GET /sw.js`, and `POST /api/calc` (`405` on `GET /api/calc`).
- `calculator-trigger/wrangler.jsonc`: Standalone `"name": "quickcalc-utility"`, `"main": "src/worker.ts"`, `"d1_databases"` binding `"LOCK_STATE_DB"`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `& "C:\Program Files\nodejs\node.exe" --test calculator-trigger/src/*.test.mjs`
Expected: PASS (all tests in `calc-core.test.mjs` and `pwa.test.mjs` pass).

- [ ] **Step 5: Commit**

```bash
git add calculator-trigger/
git commit -m "feat(calculator-trigger): add installable disguised Calculator PWA worker"
```

---

### Task 5: Client Fail-Closed `MasterLockGate` & Local Self-Wipe

**Files:**
- Create: `src/utils/masterLock.ts`
- Create: `src/components/MasterLockGate.tsx`
- Modify: `src/app/layout.tsx`
- Test: `src/utils/masterLock.test.mjs`

**Interfaces:**
- Produces:
  - `export type ClientGateStatus = 'checking' | 'live' | 'locked' | 'offline';`
  - `export async function fetchGateStatus(fetchImpl?: typeof fetch, timeoutMs?: number): Promise<'live' | 'locked' | 'offline'>`
  - `export async function wipeLocalAppData(env?: WipeEnvironment): Promise<void>`
  - `export default function MasterLockGate({ children }: { children: React.ReactNode }): React.ReactElement`

- [ ] **Step 1: Write the failing test in `src/utils/masterLock.test.mjs`**

```javascript
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fetchGateStatus, wipeLocalAppData } from './masterLock.ts';

describe('masterLock client helpers', () => {
  it('returns live only on HTTP 200 with { state: "live" }', async () => {
    const res = await fetchGateStatus(async () => new Response(JSON.stringify({ state: 'live' }), { status: 200 }));
    assert.equal(res, 'live');
  });

  it('returns locked on { state: "locked" } or HTTP 404/403', async () => {
    assert.equal(
      await fetchGateStatus(async () => new Response(JSON.stringify({ state: 'locked' }), { status: 200 })),
      'locked'
    );
    assert.equal(
      await fetchGateStatus(async () => new Response('Not Found', { status: 404 })),
      'locked'
    );
  });

  it('fails closed to offline on network failure, 500, or invalid JSON', async () => {
    assert.equal(await fetchGateStatus(async () => { throw new Error('offline'); }), 'offline');
    assert.equal(await fetchGateStatus(async () => new Response('err', { status: 500 })), 'offline');
    assert.equal(await fetchGateStatus(async () => new Response('not-json', { status: 200 })), 'offline');
  });

  it('wipeLocalAppData clears storage, caches, SW registrations, and signs out even if one step throws', async () => {
    const cleared = { local: false, session: false, deletedCaches: [], unregistered: 0, signedOut: false, deletedDbs: [] };
    await wipeLocalAppData({
      localStorage: { clear() { cleared.local = true; } },
      sessionStorage: { clear() { throw new Error('blocked'); } },
      caches: {
        async keys() { return ['c1', 'c2']; },
        async delete(k) { cleared.deletedCaches.push(k); return true; },
      },
      serviceWorker: {
        async getRegistrations() { return [{ async unregister() { cleared.unregistered++; return true; } }]; },
      },
      indexedDB: {
        async databases() { return [{ name: 'db1' }]; },
        deleteDatabase(name) { cleared.deletedDbs.push(name); },
      },
      signOutLocal: async () => { cleared.signedOut = true; },
    });
    assert.equal(cleared.local, true);
    assert.deepEqual(cleared.deletedCaches, ['c1', 'c2']);
    assert.equal(cleared.unregistered, 1);
    assert.deepEqual(cleared.deletedDbs, ['db1']);
    assert.equal(cleared.signedOut, true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `& "C:\Program Files\nodejs\node.exe" --test src/utils/masterLock.test.mjs`
Expected: FAIL with module not found for `./masterLock.ts`.

- [ ] **Step 3: Implement `src/utils/masterLock.ts` and `src/components/MasterLockGate.tsx`, and wrap `AuthProvider` in `src/app/layout.tsx`**

- In `src/utils/masterLock.ts`:
  - `fetchGateStatus` fetches `/__gate/status` with `{ method: 'GET', cache: 'no-store' }` and `AbortController` timeout (default 4000ms). Maps `200` + `{ state: 'live' }` → `'live'`; `200` + `{ state: 'locked' }` or `403`/`404` → `'locked'`; all errors/timeouts/other statuses/invalid JSON → `'offline'`.
  - `wipeLocalAppData` wraps each cleanup step (`signOutLocal`, `localStorage.clear()`, `sessionStorage.clear()`, `caches`, `serviceWorker.getRegistrations()`, `indexedDB.databases()`) in independent `try/catch` blocks.
- In `src/components/MasterLockGate.tsx`:
  - Starts in `'checking'` state (renders a blank white `#ffffff` viewport with zero text/logos/spinners until verified).
  - Runs `verify()` on mount, `window` `focus`, `document` `visibilitychange` (when `visible`), `online` event, and a `12000ms` interval while visible.
  - On `window` `offline` event (or `!navigator.onLine`), immediately transitions to `'offline'`.
  - When `'locked'`: sets `document.title = '404 Not Found'`, invokes `wipeLocalAppData({ signOutLocal: () => supabase.auth.signOut({ scope: 'local' }) })`, and renders a minimal generic `404 Not Found` screen (zero buttons, zero links, zero brand strings).
  - When `'offline'`: sets `document.title = typeof window !== 'undefined' ? window.location.host : 'Offline'`, and renders a realistic Chrome-style `"This site can’t be reached"` / `ERR_INTERNET_DISCONNECTED` view with zero Chit/Finance branding.
- In `src/app/layout.tsx`: Wrap `<AuthProvider>...</AuthProvider>` inside `<MasterLockGate>` (and move `<ServiceWorkerRegistration />` and `<NetworkStatusBanner />` *inside* `<MasterLockGate>` so nothing mounts on locked/offline states!).

- [ ] **Step 4: Run test to verify it passes**

Run: `& "C:\Program Files\nodejs\node.exe" --test src/utils/masterLock.test.mjs`
Expected: PASS (4/4 tests pass).

- [ ] **Step 5: Commit**

```bash
git add src/utils/masterLock.ts src/utils/masterLock.test.mjs src/components/MasterLockGate.tsx src/app/layout.tsx
git commit -m "feat(lock): add fail-closed MasterLockGate and local device self-wipe"
```

---

### Task 6: Strictly Online-Only Service Worker & "Finance" PWA Rebranding

**Files:**
- Modify: `public/sw.js`
- Modify: `public/offline.html`
- Modify: `public/manifest.json`
- Modify: `public/favicon.svg`
- Modify: `public/icon.svg`
- Modify: `public/icon-192.png`, `public/icon-512.png`, `public/icon-maskable-192.png`, `public/icon-maskable-512.png`, `public/apple-touch-icon.png` (neutral Finance geometric ledger icon generated via small Node canvas/SVG-to-PNG or clean pure-Node PNG generator script; zero Chit branding)
- Modify: `src/app/layout.tsx` (metadata `title`, `applicationName`, `description`, `appleWebApp.title`)
- Modify: `src/components/NetworkStatusBanner.tsx:110-125`
- Modify: `src/context/BackNavigationContext.tsx:180-192`
- Test: `src/utils/swConfig.test.mjs`

**Interfaces:**
- Produces: De-branded `"Finance"` PWA manifest & assets, strict online-only `public/sw.js`.

- [ ] **Step 1: Write the failing verification test in `src/utils/swConfig.test.mjs`**

```javascript
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

describe('Finance PWA & online-only sw.js configuration', () => {
  it('manifest.json uses neutral Finance branding with zero chit references', () => {
    const raw = fs.readFileSync(new URL('../../public/manifest.json', import.meta.url), 'utf8');
    const manifest = JSON.parse(raw);
    assert.equal(manifest.name, 'Finance');
    assert.equal(manifest.short_name, 'Finance');
    assert.doesNotMatch(raw, /chit|auction|treasury|passbook/i);
  });

  it('offline.html shows neutral Chrome-style unreachable page with zero chit references', () => {
    const html = fs.readFileSync(new URL('../../public/offline.html', import.meta.url), 'utf8');
    assert.doesNotMatch(html, /chit|treasury|auction|ledger|vault/i);
    assert.match(html, /ERR_INTERNET_DISCONNECTED|can.?t be reached|No internet/i);
  });

  it('sw.js never precaches "/" or "/passbook" and always bypasses "/__gate/"', () => {
    const sw = fs.readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8');
    assert.match(sw, /__gate/);
    assert.doesNotMatch(sw, /'\/',/);
    assert.doesNotMatch(sw, /caches\.match\(['"]\/['"]\)/);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `& "C:\Program Files\nodejs\node.exe" --test src/utils/swConfig.test.mjs`
Expected: FAIL because `manifest.json` says `"Chit Funds Manager"`, `offline.html` says `"Chit Funds Manager"`, and `sw.js` precaches `'/'`.

- [ ] **Step 3: Update `public/manifest.json`, `public/offline.html`, `public/sw.js`, neutral icons, `src/app/layout.tsx`, `NetworkStatusBanner.tsx`, and `BackNavigationContext.tsx`**

- `public/manifest.json`: Set `"name": "Finance"`, `"short_name": "Finance"`, `"description": "Personal & Business Finance"`, neutral `"shortcuts"` (`Overview`, `Entries`, `Accounts`, `Statements`).
- `public/offline.html`: Clean white Chrome-style `"This site can’t be reached"` / `ERR_INTERNET_DISCONNECTED` page with zero branding, zero Chit/Finance text, and zero `logo.svg` reference.
- `public/sw.js`: Bump `CACHE_NAME` to `'finance-pwa-v2'`. Precache only `['/offline.html', '/manifest.json']` (never `'/'` or `'/passbook'`). Bypass `/__gate/` and `supabase.co` and all HTML (`request.mode === 'navigate'`) caching—on navigation, always `fetch(request)` (`cache: 'no-store'`), and on network catch return `caches.match('/offline.html')`.
- Replace `public/favicon.svg`, `public/icon.svg`, and PWA PNG icons (`icon-192.png`, `icon-512.png`, `icon-maskable-192.png`, `icon-maskable-512.png`, `apple-touch-icon.png`) with a clean neutral emerald/slate geometric bar-chart/wallet emblem (generate valid PNGs cleanly via pure Node `zlib` script or minimal PNG writer and delete temporary script if not needed, or keep in `scripts/`).
- Update `src/app/layout.tsx` metadata (`title: "Finance"`, `applicationName: "Finance"`, `description: "Personal & Business Finance"`, `appleWebApp.title: "Finance"`).
- Update `src/components/NetworkStatusBanner.tsx` and `src/context/BackNavigationContext.tsx` copy from `"Chit Funds Manager"` to `"Finance"`.

- [ ] **Step 4: Run test to verify it passes**

Run: `& "C:\Program Files\nodejs\node.exe" --test src/utils/swConfig.test.mjs`
Expected: PASS (3/3 tests pass).

- [ ] **Step 5: Commit**

```bash
git add public/ src/app/layout.tsx src/components/NetworkStatusBanner.tsx src/context/BackNavigationContext.tsx src/utils/swConfig.test.mjs
git commit -m "feat(pwa): rebrand app shell to Finance and enforce online-only service worker"
```

---

### Task 7: Secret-Hash Helper Script, Full Verification & Deployment Runbook

**Files:**
- Create: `scripts/generate-lock-secrets.mjs`
- Create: `docs/superpowers/runbooks/emergency-lock-deploy.md`

**Interfaces:**
- Consumes: `sha256Salted` algorithm (`${salt}:${code}`) matching `calculator-trigger/src/calc-core.ts`

- [ ] **Step 1: Create `scripts/generate-lock-secrets.mjs`**

Accepts `--lock <code> --unlock <code>` (or prompts interactively via `node:readline/promises` without printing secrets back to disk), generates a random 32-byte hex `CODE_SALT`, computes `LOCK_CODE_HASH` and `UNLOCK_CODE_HASH` using the exact `${salt}:${code}` SHA-256 format from `calc-core.ts`, and prints ready-to-run `wrangler secret put` instructions.

- [ ] **Step 2: Create `docs/superpowers/runbooks/emergency-lock-deploy.md`**

Plain-English, step-by-step commands for:
1. Creating the single shared D1 database (`npx wrangler d1 create lock-state-db`) and applying `cloudflare/d1-schema.sql`.
2. Setting `LOCK_STATE_DB` binding on both `chitfund-manager` (Cloudflare Pages dashboard / `wrangler.jsonc`) and `calculator-trigger/wrangler.jsonc`.
3. Generating and uploading `CODE_SALT`, `LOCK_CODE_HASH`, and `UNLOCK_CODE_HASH` secrets to `calculator-trigger`.
4. Deploying `calculator-trigger` (`npx wrangler deploy` inside `calculator-trigger/`) and deploying the main app (`npm run build` / Cloudflare Pages).
5. Testing Lock → checking `chitfund-manager.pages.dev` returns 404 & wipes phone → testing Unlock → verifying normal restore.
6. Re-installing `"Finance"` on staff phones and installing `"Calculator"` **only** on trusted organizer/backup devices (never on staff phones).

- [ ] **Step 3: Run all unit tests, linter, and full Next.js production build**

Run:
```powershell
$env:PATH = "C:\Program Files\nodejs;$env:PATH"
node --test cloudflare/gate-core.test.mjs calculator-trigger/src/calc-core.test.mjs calculator-trigger/src/pwa.test.mjs src/utils/masterLock.test.mjs src/utils/swConfig.test.mjs src/utils/auctionAnalytics.test.mjs src/utils/reminderTracking.test.mjs src/utils/reportReliability.test.mjs
npm run lint
npm run build
```
Expected: All test suites PASS (0 failures), `npm run lint` exits 0, `npm run build` exits 0 generating `./out`.

- [ ] **Step 4: Commit**

```bash
git add scripts/generate-lock-secrets.mjs docs/superpowers/runbooks/emergency-lock-deploy.md
git commit -m "docs(runbook): add secret generator helper and emergency lock deploy guide"
```

---

## Self-Review Check (Completed)

1. **Spec coverage:**
   - Main app rename to `"Finance"` & neutral icons → Task 6.
   - Strictly online-only `sw.js` + de-branded `offline.html` → Task 6.
   - Fail-closed `MasterLockGate` + self-wipe (`localStorage`, `sessionStorage`, caches, SW, IndexedDB, Supabase local signOut) + all roles/routes locked → Task 5.
   - `chitfund-manager.pages.dev` preserved + instant Cloudflare D1 edge gate (`functions/` + `cloudflare/gate-worker.ts`) → Tasks 1 & 2.
   - Standalone Disguised Calculator PWA + server-side salted secrets + lock-never-blocked rate limiting → Tasks 3 & 4.
   - ₹0 cost + deployment instructions + secret generator → Task 7.
2. **Type consistency:** `D1DatabaseLike`, `GateState` (`'live' | 'locked'`), `handleGateRequest`, `handleCalcEval`, `fetchGateStatus`, `wipeLocalAppData` match across all Tasks 1–7.
3. **Review Focus coverage:** Every listed failure mode has an explicit test in Tasks 1, 4, 5, and 6.
