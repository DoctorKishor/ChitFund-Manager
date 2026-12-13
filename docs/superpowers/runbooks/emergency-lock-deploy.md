# Emergency Master Lock — Deployment & Operations Runbook

This guide walks you through setting up, deploying, testing, and using the **Emergency Master Lock** system on Cloudflare's **₹0 Free Tier** (`chitfund-manager.pages.dev` + the disguised `Calculator` PWA).

---

## Before You Start (What You Need)

1. A **Cloudflare account** where `chitfund-manager.pages.dev` is hosted.
2. **Node.js** installed on your computer (with `npm` and `npx` working).
3. On **Windows PowerShell**, if `node` or `npx` is not recognized, run this once in your terminal window first:
   ```powershell
   $env:PATH = "C:\Program Files\nodejs;C:\Program Files\Git\cmd;$env:PATH"
   ```
4. Pick **two secret numeric PINs** (each **6 to 32 digits**, numbers `0–9` only, and **must be different** from each other):
   - **Emergency Lock PIN** — shuts down the app immediately and wipes phones.
   - **Unlock PIN** — brings the app back online after an emergency.
   - Save both PINs in a private password manager. **Never** write them inside project files or Git.

---

## Step 1: Log In to Cloudflare & Create the Shared Database (D1)

Both the main `"Finance"` app and the `"Calculator"` trigger read and write the same tiny database (`lock-state-db`).

1. Open your terminal inside the project root folder (`Chit Funds Manager`).
2. Log in to Cloudflare (this opens your browser—click **Allow**):
   ```powershell
   npx wrangler login
   ```
3. Create the shared D1 database:
   ```powershell
   npx wrangler d1 create lock-state-db
   ```
4. Look at the terminal output. Cloudflare prints a block with a `database_id` (a long UUID like `a1b2c3d4-1111-2222-3333-444455556666`). **Copy that `database_id`**.
5. Create the tables (`gate_control` and `unlock_rate_limit`) in the live remote database:
   ```powershell
   npx wrangler d1 execute lock-state-db --remote --file=cloudflare/d1-schema.sql
   ```
6. Optional sanity check — verify the initial row is `'live'`:
   ```powershell
   npx wrangler d1 execute lock-state-db --remote --command="SELECT * FROM gate_control;"
   ```
   Expected: row `id = 1`, `state = 'live'`.

---

## Step 2: Connect `LOCK_STATE_DB` to Both Apps

Both apps **must** connect to the exact same `lock-state-db` database using the binding name `LOCK_STATE_DB`.

> **Important:** If `LOCK_STATE_DB` is missing or still has `REPLACE_WITH_D1_DATABASE_ID`, the site **fails closed** and returns **404 Not Found** as a safety measure.

### 2A. Connect `calculator-trigger` (`quickcalc-utility`)

1. Open `calculator-trigger/wrangler.jsonc`.
2. Replace `REPLACE_WITH_D1_DATABASE_ID` with the `database_id` you copied in Step 1:
   ```jsonc
   "d1_databases": [
     {
       "binding": "LOCK_STATE_DB",
       "database_name": "lock-state-db",
       "database_id": "PASTE_YOUR_REAL_DATABASE_ID_HERE"
     }
   ]
   ```
3. Save the file.

### 2B. Connect the Main App (`chitfund-manager`)

Choose the section matching how your main site is hosted:

#### Option 1 (Recommended): Cloudflare Pages (`chitfund-manager.pages.dev` via `functions/`)

When hosted on Cloudflare Pages, `functions/_middleware.ts` handles every request and reads `LOCK_STATE_DB` from the Pages Dashboard:

1. Log in to the **Cloudflare Dashboard** in your browser.
2. Go to **Workers & Pages** → click **`chitfund-manager`**.
3. Open **Settings** → **Functions** (or **Bindings** depending on dashboard layout).
4. Scroll to **D1 database bindings** → click **Add binding**:
   - **Variable name:** `LOCK_STATE_DB` (exact spelling, all caps)
   - **D1 database:** select `lock-state-db`
5. Click **Save** (do this for **Production**, and also **Preview** if you test preview URLs).

#### Option 2: Cloudflare Workers Static Assets (`wrangler.jsonc`)

If you deploy the main app directly with `npx wrangler deploy` from the root folder:

1. Open root `wrangler.jsonc`.
2. Replace `REPLACE_WITH_D1_DATABASE_ID` with the **same** `database_id` you used in Step 2A.
3. Save the file.

*(Tip: Even if you use Cloudflare Pages Option 1, updating `database_id` in root `wrangler.jsonc` keeps both files consistent.)*

---

## Step 3: Deploy the Calculator Trigger & Upload Secret PINs

Your Lock and Unlock PINs are **never** stored in source code or readable browser files. Only a random salt and one-way SHA-256 hashes are uploaded to Cloudflare Worker Secrets.

### 3A. Deploy `calculator-trigger`

From the project root:

```powershell
cd calculator-trigger
npx wrangler deploy
```

Note the live URL printed at the end, for example:
`https://quickcalc-utility.<your-subdomain>.workers.dev`

*(Deploying once first ensures the `quickcalc-utility` Worker exists before uploading secrets.)*

### 3B. Generate the Salt and Hashes

Open a terminal in the **project root** (or run from `calculator-trigger` using `../scripts/...`):

- **Interactive mode** (prompts you for the two PINs):
  ```powershell
  node scripts/generate-lock-secrets.mjs
  ```
- **Or direct flags mode** (replace with your own private 6–32 digit PINs):
  ```powershell
  node scripts/generate-lock-secrets.mjs --lock YOUR_LOCK_PIN --unlock YOUR_UNLOCK_PIN
  ```

The script prints 3 lines (`CODE_SALT`, `LOCK_CODE_HASH`, `UNLOCK_CODE_HASH`) in memory only—nothing is written to disk. Keep that terminal window open so you can copy-paste each value in the next step.

### 3C. Upload the 3 Secrets to `quickcalc-utility`

Run these 3 commands from inside `calculator-trigger/`:

```powershell
cd calculator-trigger
npx wrangler secret put CODE_SALT
npx wrangler secret put LOCK_CODE_HASH
npx wrangler secret put UNLOCK_CODE_HASH
```

When each command asks `Enter a secret value:`, paste the matching value from Step 3B and press **Enter**.

---

## Step 4: Deploy the Main `"Finance"` App (`chitfund-manager.pages.dev`)

1. From the **project root**, run a local production build check first to verify everything compiles cleanly:
   ```powershell
   npm run build
   ```
   This builds the static site into `./out`.
2. Deploy to Cloudflare Pages (`chitfund-manager.pages.dev`):
   - **If connected to GitHub:** commit your changes (never secrets!) and push to `main`. Cloudflare Pages automatically builds (`npm run build`, output directory `out`) and deploys `functions/_middleware.ts`.
   - **Or manual deploy from terminal:**
     ```powershell
     npx wrangler pages deploy out --project-name=chitfund-manager
     ```
   - *(If using Option 2 Workers Static Assets instead of Pages, run `npx wrangler deploy` from the project root.)*
3. If you just added the `LOCK_STATE_DB` Pages binding in Step 2B, trigger one fresh deployment so the binding takes effect on Production.

---

## Step 5: End-to-End Verification (Lock → Wipe → Unlock → Restore)

Perform this drill right after deploying so you know everything works before an actual emergency.

### 5A. Verify Normal Operation
1. Open `https://chitfund-manager.pages.dev` — confirm the app loads normally (`Finance`).
2. Open your Calculator URL (`https://quickcalc-utility.<your-subdomain>.workers.dev`).
3. Test normal math (for example `12 + 34 =`) — confirm it displays `46` like an ordinary calculator.

### 5B. Test Emergency Lock
1. In the **Calculator** app, enter your **Emergency Lock PIN** and press `=`.
2. Confirm the display quietly changes to **`0.00`** (there is no banner or popup).
3. On a test phone or browser window where `chitfund-manager.pages.dev` was open:
   - Within a few seconds (or on switching back to the tab), the app detects `'locked'`, wipes `localStorage`, `sessionStorage`, Cache Storage, Service Workers, IndexedDB, and signs out Supabase locally, then blanks/locks the screen.
4. Refresh `https://chitfund-manager.pages.dev` (or open it in a fresh incognito tab):
   - Confirm the server responds with **HTTP 404 Not Found** (`"404 Not Found / The requested URL was not found on this server."`).

### 5C. Test Unlock & Recovery
1. In the **Calculator** app, enter your **Unlock PIN** and press `=`.
2. Confirm the display quietly changes to **`1.00`**.
3. Reload `https://chitfund-manager.pages.dev` — confirm the app loads normally again.
4. Sign in again (since the lock drill wiped local phone sessions, as designed).

### Rate-Limit Behavior to Know
- Typing **5 wrong 6–32 digit codes** into the Calculator triggers a **15-minute cooldown** on **Unlock** attempts (during cooldown, wrong or right unlock codes just echo back as normal numbers).
- Your **Emergency Lock PIN is NEVER blocked** by that cooldown—it always works immediately, even during a cooldown.

---

## Step 6: Installing the Apps on Phones (Strict Device Separation)

### Staff & Regular User Phones — Install `"Finance"` ONLY
1. Open `https://chitfund-manager.pages.dev` in Chrome (Android) or Safari (iPhone).
2. **Android (Chrome):** Tap the `⋮` menu → **Add to Home screen** / **Install app**.
3. **iPhone (Safari):** Tap the **Share** button → **Add to Home Screen**.
4. Confirm the home-screen icon says **`Finance`** (no chit-fund branding, no offline cache).

> **CRITICAL:** **NEVER** install `"Calculator"` (`quickcalc-utility`) on staff phones, and **NEVER** share the Calculator URL or PINs with staff.

### Trusted Organizer / Backup Devices ONLY — Install `"Calculator"`
1. Only on your personal trusted phone(s) or backup device, open `https://quickcalc-utility.<your-subdomain>.workers.dev`.
2. **Android (Chrome):** Tap `⋮` → **Install app** / **Add to Home screen**.
3. **iPhone (Safari):** Tap **Share** → **Add to Home Screen**.
4. Confirm it installs cleanly as **`Calculator`**. Keep your Emergency Lock PIN and Unlock PIN memorized or inside a locked password manager.
