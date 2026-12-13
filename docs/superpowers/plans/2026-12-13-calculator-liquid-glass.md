# Calculator Liquid Glass UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Redesign `calculator-trigger/src/pwa.ts` to an Apple-inspired Dark/Light Liquid Glass UI that is borderless full-screen on mobile PWAs, preserves leading zeros (`031200`), and updates Service Worker caching to `quickcalc-static-v2`.

**Spec:** [`docs/superpowers/specs/2026-12-13-calculator-liquid-glass-design.md`](file:///d:/Projects/Antigravity/Chit%20Funds%20Manager/docs/superpowers/specs/2026-12-13-calculator-liquid-glass-design.md)

### Task 1: TDD Tests & Liquid Glass UI Implementation in `calculator-trigger`
**Files:**
- Modify: `calculator-trigger/src/pwa.test.mjs`
- Modify: `calculator-trigger/src/pwa.ts`

- [ ] **Step 1:** Add tests in `calculator-trigger/src/pwa.test.mjs` asserting:
  1. `buildCalculatorHtml()` includes `100dvh`, `border-radius: 0`, `border: none` mobile rules, `backdrop-filter`, wide zero button (`grid-column: span 2`), `C`, `+/-`, `%`, `÷`, `×`, `-`, `+`, `.`, `=`, and zero forbidden words.
  2. `buildCalculatorServiceWorker()` uses `'quickcalc-static-v2'` and network-first on navigation/root.
  3. Executing the embedded script inside `node:vm` proves:
     - Pressing `0`, `3`, `1`, `2`, `0`, `0`, `=` sends `{"expr":"031200"}` to `/api/calc`.
     - Pressing `4`, `5`, `1`, `3`, `2`, `2`, `7`, `0`, `5`, `2`, `8`, `1`, `=` sends `{"expr":"451322705281"}` to `/api/calc`.
     - Pressing `4`, `9`, `0`, `0`, `+`, `1`, `5`, `9`, `1`, `0`, `=` computes `20,810` locally without calling `/api/calc`.
- [ ] **Step 2:** Run `node --test calculator-trigger/src/pwa.test.mjs` and confirm new tests fail (RED).
- [ ] **Step 3:** Update `calculator-trigger/src/pwa.ts` (`buildCalculatorManifest`, `buildCalculatorIconSvg`, `buildCalculatorServiceWorker`, `buildCalculatorHtml`).
- [ ] **Step 4:** Run all `calculator-trigger` tests and `npx tsc -p calculator-trigger/tsconfig.json --noEmit` and confirm all pass (GREEN).
- [ ] **Step 5:** Deploy `calculator-trigger` (`c`), run live smoke tests (`031200` -> `0.00` -> `404`, `451322705281` -> `1.00` -> `200`), commit and push `main`.
