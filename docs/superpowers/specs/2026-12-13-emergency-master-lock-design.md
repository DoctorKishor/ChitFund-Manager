# Emergency Master Lock & Disguised Calculator Trigger — Design Specification

**Date:** 2026-12-13  
**Status:** Updated with User Decisions & Reviewer Check (Ready for Implementation Plan)  
**Target Cost:** ₹0 / $0 (100% Cloudflare Free Plan — Pages/Workers + D1 Free Plan & existing Supabase Free Plan)

---

## 1. Intent & Why

The Chit Funds Manager web app is deployed at `chitfund-manager.pages.dev` and installed as a Progressive Web App (PWA) on staff members' phones. If someone takes a phone from a staff member or organizer and forces them to open the app, the user needs a **remote external master switch** so they can plausibly deny running a chit fund and ensure zero chit details can be seen—even if:
- The organizer does **not** have their own phone or Chit Fund login credentials at the time of the incident (triggering must work from any borrowed phone or computer).
- The person holding the phone switches on **Airplane Mode / cuts internet** before or after opening the app.
- The person opens the installed PWA or visits `chitfund-manager.pages.dev` in a fresh browser.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. **External Trigger Without App Login:** Flip the master switch from any browser on any device via a completely separate, innocent-looking **Disguised Calculator** web app (also installable as a standalone PWA with a genuine Calculator icon).
2. **Instant Lock Propagation (No 60s Delay):** Use **Cloudflare D1 (Free Plan)** as the shared strongly consistent state store so locking takes effect immediately (no 60-second edge read cache delay).
3. **Zero-Clue Lockdown:** When locked, both fresh website visits and already-installed staff PWAs show only a dead page (real HTTP `404 Not Found` from Cloudflare, or a Chrome-style `"This site can't be reached"` / `404 Not Found` screen inside an already-open PWA), with **no** logos, **no** chit-fund text, and **no** hidden "Admin Access" or recovery buttons.
4. **Lock Everyone Equally:** Locking applies to **all** users—including `admin`, `manager`, and `subscriber` accounts.
5. **Local Data Self-Wipe:** On lock detection, installed PWAs immediately clear saved session tokens, `localStorage`, `sessionStorage`, IndexedDB, and Service Worker caches so zero data remains on the device.
6. **Strictly Online-Only (Fail-Closed):** Remove offline app shell caching so cutting internet / Airplane Mode cannot reveal cached chit data—instead showing a natural Chrome offline / unreachable page.
7. **Neutral App Branding & Existing Domain Preserved:** Keep the existing `chitfund-manager.pages.dev` address unchanged (preserving printed passbook QR codes), while renaming the installed PWA from `"Chit Funds Manager"` / `"ChitFunds"` to `"Finance"` with a neutral icon and removing `"Chit Funds Manager"` text from offline/error barriers.
8. **Manual-Only Control:** The lock stays active until explicitly unlocked with a separate, longer secret code on the Disguised Calculator (no automatic dead-man's timer).
9. **Zero Cost:** Must stay entirely within Cloudflare's Free Plan (100,000 Worker requests/day; D1 Free Plan: 5,000,000 row reads/day, 100,000 row writes/day) and existing Supabase Free Plan.

### Non-Goals
- Changing the `chitfund-manager.pages.dev` domain name or buying a custom domain (user explicitly chose to keep `chitfund-manager.pages.dev`).
- Renaming an already-installed PWA icon remotely without user action (staff will uninstall the old `"ChitFunds"` icon and install `"Finance"` once).
- Keeping the app usable offline (explicitly sacrificed in favor of fail-closed security).
- Adding panic gestures on staff phones (explicitly rejected as too obvious under observation).

### Anti-Goals (Failure Even If Technically Working)
- Any visible clue on the locked/offline screen mentioning *"Chit Funds"*, *"Maintenance"*, *"Locked by Admin"*, or offering an *"Admin Login"* button (like the current [`MaintenanceScreen.tsx`](file:///d:/Projects/Antigravity/Chit%20Funds%20Manager/src/components/MaintenanceScreen.tsx) or [`offline.html`](file:///d:/Projects/Antigravity/Chit%20Funds%20Manager/public/offline.html)).
- Letting wrong guesses or casual 6-digit calculator entries block the emergency **Lock** code (cooldown applies **only** to Unlock checks).
- Triggering a lock simply by visiting a URL (`GET` request) without entering a PIN—WhatsApp/Telegram link previews or browser prefetching could accidentally lock the whole system.
- Storing lock/unlock PINs in frontend JavaScript where "View Page Source" could expose them.
- Relying on Cloudflare Dashboard 2FA login during an emergency.

---

## 3. Constraints & Current Architecture Findings

- **Hosting:** Static Next.js export (`output: "export"` in [`next.config.ts`](file:///d:/Projects/Antigravity/Chit%20Funds%20Manager/next.config.ts)) served at `chitfund-manager.pages.dev` (Cloudflare Pages serving `./out`, plus `wrangler.jsonc` for Workers compatibility).
- **PWA & Caching Today:** [`public/sw.js`](file:///d:/Projects/Antigravity/Chit%20Funds%20Manager/public/sw.js) precaches `/`, `/offline.html`, and static assets, and [`public/offline.html`](file:///d:/Projects/Antigravity/Chit%20Funds%20Manager/public/offline.html) currently displays *"Chit Funds Manager requires an active network connection to safeguard treasury vaults, live auction bidding, and encrypted member ledger synchronization."*
- **Auth Persistence Today:** [`src/context/AuthContext.tsx`](file:///d:/Projects/Antigravity/Chit%20Funds%20Manager/src/context/AuthContext.tsx) persists sessions via Supabase `localStorage` keys plus `cf_passbook_token_session` and `cf_phone_subscriber_session`.
- **Existing Maintenance Switch:** [`src/context/MaintenanceContext.tsx`](file:///d:/Projects/Antigravity/Chit%20Funds%20Manager/src/context/MaintenanceContext.tsx) defaults to `false` (fail-open), skips `admin` role, and uses Supabase `system_settings`. It stays untouched for planned maintenance, while the new **Emergency Master Lock** sits *above* it and governs all routes (including `/` and `/passbook`).

---

## 4. Approaches Considered

1. **Approach 1: Cloudflare Edge Gate + Shared D1 Database + Disguised Calculator PWA *(Selected)***
   - Cloudflare Pages Functions (`functions/_middleware.ts` + `functions/__gate/status.ts`, sharing core logic with a `wrangler.jsonc` Worker entry `cloudflare/gate-worker.ts`) sit in front of `./out`, backed by a shared **Cloudflare D1** database (`LOCK_STATE_DB`).
   - Why **D1** instead of **KV**: Cloudflare KV caches reads at edge nodes for up to ~60 seconds; D1 reads/writes directly with strong consistency so locking takes effect within seconds, still at ₹0 (5M row reads/day, 100k row writes/day free).
   - When `LOCKED`, Cloudflare intercepts requests at the edge and returns a real HTTP `404 Not Found` (`Cache-Control: no-store`) so the Chit Fund HTML/JS is never sent.
   - An in-app fail-closed gate verifies `/__gate/status` before rendering any app UI (blocking offline/Airplane Mode and wiping local storage/caches on lock).
   - A second standalone Cloudflare Worker hosts the **Disguised Calculator** PWA on an unrelated `*.workers.dev` URL bound to the same `LOCK_STATE_DB` D1 database, verifying Lock/Unlock codes against server-side Cloudflare Secrets.
   - **Trade-off:** Adds Cloudflare Pages Functions / Worker layer and a second small Worker deployment, but delivers instant edge-level invisibility and zero leakage of Chit Fund code when locked.

2. **Approach 2: App-Level Gate Only via Separate Status Endpoint**
   - **Trade-off:** Rejected because the Chit Fund JS/HTML bundle remains downloadable at the URL if anyone inspects the site in a normal browser.

3. **Approach 3: Cloudflare Dashboard / 2FA Toggle Only**
   - **Trade-off:** Rejected because it requires Cloudflare account credentials and 2FA on the user's primary phone, which violates the emergency constraint.

---

## 5. System Design (Parts Decided)

```
┌──────────────────────────────────┐       POST /api/calc (Lock or Unlock Hash)
│  Disguised Calculator PWA        │ ────────────────────────────────────────────┐
│  (Separate *.workers.dev domain) │                                             ▼
│  • Works as real calculator      │                                  ┌───────────────────────┐
│  • Installable PWA ("Calculator")│                                  │  Shared Cloudflare D1 │
│  • Secret codes in CF Secrets    │                                  │  (LOCK_STATE_DB)      │
└──────────────────────────────────┘                                  │  state: live | locked │
                                                                      └───────────────────────┘
                                                                                 │
┌──────────────────────────────────┐       Edge check + GET /__gate/status       │
│  Main App ("Finance" PWA)        │ ◀───────────────────────────────────────────┘
│  • chitfund-manager.pages.dev    │
│  • Cloudflare Edge Gate (D1)     │
│  • Fail-closed React Gate        │
│  • Online-only + Self-wipe       │
└──────────────────────────────────┘
```

### Part A: Main App Rename & De-Branded Shell ("Finance")
- Update [`public/manifest.json`](file:///d:/Projects/Antigravity/Chit%20Funds%20Manager/public/manifest.json):
  - `name`: `"Finance"`
  - `short_name`: `"Finance"`
  - `description`: `"Personal & Business Ledger"`
  - Replace PWA icons (`icon-192.png`, `icon-512.png`, `icon-maskable-*.png`, `apple-touch-icon.png`, `favicon.svg`, `favicon.ico`, `icon.svg`) with neutral geometric/ledger `"Finance"` icons.
  - Update manifest `shortcuts` names to neutral labels (`"Overview"`, `"Entries"`, `"Accounts"`, `"Statements"`).
- Update [`src/app/layout.tsx`](file:///d:/Projects/Antigravity/Chit%20Funds%20Manager/src/app/layout.tsx) metadata (`title: "Finance"`, `applicationName: "Finance"`, `appleWebApp.title: "Finance"`, neutral description).
- Replace [`public/offline.html`](file:///d:/Projects/Antigravity/Chit%20Funds%20Manager/public/offline.html) and update [`src/components/NetworkStatusBanner.tsx`](file:///d:/Projects/Antigravity/Chit%20Funds%20Manager/src/components/NetworkStatusBanner.tsx) and [`src/context/BackNavigationContext.tsx`](file:///d:/Projects/Antigravity/Chit%20Funds%20Manager/src/context/BackNavigationContext.tsx) exit prompt so no `"Chit Funds Manager"` text appears on offline/error/shell chrome.

### Part B: Strictly Online-Only & Fail-Closed Client Gate (`MasterLockGate`)
- **Service Worker ([`public/sw.js`](file:///d:/Projects/Antigravity/Chit%20Funds%20Manager/public/sw.js)):**
  - Bump cache version (`finance-pwa-v2`) and **remove** `/`, `/passbook`, and HTML navigation caching.
  - Never cache `/__gate/*` or HTML documents.
  - On navigation failure (offline), serve the Chrome-style `"This site can't be reached"` `offline.html` (zero Chit Fund branding).
- **Fail-Closed `MasterLockGate` (top-level wrapper in [`src/app/layout.tsx`](file:///d:/Projects/Antigravity/Chit%20Funds%20Manager/src/app/layout.tsx) above `AuthProvider`):**
  - Initial state on mount is `"checking"` (renders only a minimal neutral blank screen—never flashes login or dashboard before verification).
  - Fetches `GET /__gate/status` with `cache: 'no-store'` and a 4-second timeout.
  - **Only if** HTTP 200 and `{ state: "live" }` is returned, renders `children`.
  - **If offline (`!navigator.onLine`), fetch fails, or times out:** Immediately transitions to `"offline"` and renders a realistic Chrome-style `"This site can't be reached / ERR_INTERNET_DISCONNECTED"` dead screen (`document.title` set to `window.location.host` or `"This site can't be reached"`, zero app UI).
  - **If `{ state: "locked" }` (or HTTP 404/403):**
    1. Immediately sets state to `"locked"` and renders a plain `"404 Not Found"` dead screen (`document.title = "404 Not Found"`, zero buttons, zero links, zero branding).
    2. Executes **Local Self-Wipe**:
       - `localStorage.clear()` (clears Supabase tokens, `cf_passbook_token_session`, `cf_phone_subscriber_session`, etc.)
       - `sessionStorage.clear()`
       - Delete all Cache Storage entries (`caches.keys()` → `caches.delete`) and unregister Service Workers.
       - Call `supabase.auth.signOut({ scope: 'local' })` silently.
       - Attempt deletion of IndexedDB databases via `indexedDB.databases()` where supported.
  - **Continuous Enforcement:** Re-checks `/__gate/status` on window `focus`, `document.visibilitychange` (`visible`), `online` event, and a **12-second** polling interval while visible; immediately shows `"offline"` screen on `offline` event.

### Part C: Cloudflare Edge Gate (`chitfund-manager.pages.dev` + D1)
- Shared D1 schema (`cloudflare/d1-schema.sql`):
  - `gate_control (id INTEGER PRIMARY KEY CHECK (id = 1), state TEXT NOT NULL CHECK (state IN ('live', 'locked')), updated_at TEXT NOT NULL)` seeded with `(1, 'live', ...)`
  - `unlock_rate_limit (id INTEGER PRIMARY KEY CHECK (id = 1), failed_attempts INTEGER NOT NULL DEFAULT 0, locked_until TEXT)` seeded with `(1, 0, NULL)`
- Shared pure gate handler (`cloudflare/gate-core.ts`) used by both:
  - **Cloudflare Pages Functions** (`functions/_middleware.ts` and `functions/__gate/status.ts`) for `chitfund-manager.pages.dev`
  - **Cloudflare Worker gate** (`cloudflare/gate-worker.ts` referenced by `wrangler.jsonc` if `wrangler deploy` is also used)
- Behavior:
  - Query `SELECT state FROM gate_control WHERE id = 1` from `env.LOCK_STATE_DB` (default `"live"` only if row is missing).
  - **`GET /__gate/status`**: Always return HTTP `200` `{ "state": state }` with `Cache-Control: no-store, no-cache, must-revalidate`.
  - **When `state === "locked"`** (all paths other than `/__gate/status`): Return HTTP `404` with a generic `404 Not Found` HTML document (for navigation/HTML requests) or empty 404 (for non-HTML assets), always with `Cache-Control: no-store, no-cache, must-revalidate`.
  - **When `state === "live"`**: Pass through to static `./out` assets (`context.next()` on Pages / `env.ASSETS.fetch(request)` on Workers), setting `Cache-Control: no-store` on HTML (`text/html`) responses so browsers never cache unlocked HTML across a lock flip.

### Part D: Disguised Calculator PWA & External Trigger Worker
- Separate, self-contained Cloudflare Worker directory in the repository (`calculator-trigger/`) with its own `wrangler.jsonc` deployed to an unrelated `*.workers.dev` subdomain, bound to the **same** `LOCK_STATE_DB` D1 database.
- **PWA & Disguise:**
  - Serves `manifest.json` (`name: "Calculator"`, `short_name: "Calculator"`, `display: "standalone"`), genuine calculator icon, and an offline-capable Service Worker for the calculator UI itself.
  - Standard calculator (`0–9`, `.`, `+`, `-`, `×`, `÷`, `%`, `+/-`, `C`, `⌫`, `=`) with zero references anywhere in HTML/CSS/JS/manifest to chit funds, finance, locks, or `chitfund-manager.pages.dev`.
- **Code Verification & Lock-Safe Rate Limiting (Server-Side Only):**
  - Salted SHA-256 hashes stored in Cloudflare Worker Secrets (`wrangler secret put`): `CODE_SALT`, `LOCK_CODE_HASH`, `UNLOCK_CODE_HASH`.
  - Client JS evaluates normal math locally. Only when `=` is pressed on a **pure numeric entry of 6+ digits** (no operators), it sends `POST /api/calc` with `{ "expr": "<digits>" }`.
  - **Important Minor Call (Lock Never Blocked):**
    1. Server always hashes `CODE_SALT + ":" + expr` and checks **`LOCK_CODE_HASH` FIRST** using constant-time comparison—**never** blocked by any cooldown! On match, sets `gate_control.state = 'locked'`, resets `unlock_rate_limit`, and returns `{ "result": "0.00" }`.
    2. Next, server checks `unlock_rate_limit`: if `locked_until` is in the future (after 5 unmatched non-lock attempts, 15-minute cooldown), skip `UNLOCK_CODE_HASH` verification and return `{ "result": expr }`.
    3. Otherwise compare against `UNLOCK_CODE_HASH`: on match, set `gate_control.state = 'live'`, reset `unlock_rate_limit`, and return `{ "result": "1.00" }`.
    4. On no match: increment `failed_attempts` (setting `locked_until = now + 15 minutes` when `failed_attempts >= 5`) and return `{ "result": expr }` so normal calculator behavior is preserved without leaking clues.

---

## 6. Calls Made & What's Left to the Builder

### Calls Made (Highlighted for User Review)
1. **Lock code bypasses rate-limit cooldown:** Casual 6-digit numbers or guessing attempts on the calculator can temporarily pause **Unlock** attempts (15-minute cooldown after 5 wrong guesses), but **never** block your emergency **Lock** code.
2. **D1 over KV:** Uses Cloudflare D1 (Free Plan) instead of KV so locking propagates within seconds instead of up to 60 seconds.
3. **Dual Cloudflare Pages + Workers gate support:** Shared gate core wired for `functions/` (for `chitfund-manager.pages.dev`) and `cloudflare/gate-worker.ts` (for `wrangler.jsonc`) so whichever deployment path runs, the edge gate works identically.

### Left to the Builder
- Generating neutral PNG/SVG icon files for `"Finance"` (replacing Chit-branded icons in `public/`) and `"Calculator"` (in `calculator-trigger/`).
- Exact HTML/CSS matching Chrome's `"This site can't be reached"` and generic `"404 Not Found"` screens.
- Automated unit/integration tests and `npm run build` / TypeScript verification.
- Step-by-step CLI deployment instructions (`wrangler d1 create`, secret generation helper script, deploying `calculator-trigger` and `chitfund-manager`, and PWA reinstall steps).
