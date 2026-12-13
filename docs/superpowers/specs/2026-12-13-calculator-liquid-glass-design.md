# Calculator Liquid Glass UI & Borderless Mobile PWA — Design Specification

**Date:** 2026-12-13  
**Status:** Approved by User  
**Target File:** `calculator-trigger/src/pwa.ts` (and `calculator-trigger/src/pwa.test.mjs`)

## 1. Intent & Why
Replace the boxed calculator UI at `https://c.kishorrock13158.workers.dev` with an Apple-inspired **Liquid Glass** design (auto Dark/Light frosted glass keys, glossy orange operator column, open display, wide `0` button), **completely borderless and full-screen on mobile/PWA**, while fixing a leading-zero bug that stripped the leading `0` from `031200`.

## 2. Design Decisions
- **Pure CSS + HTML + Safe JS in `calculator-trigger/src/pwa.ts`:** Zero external libraries, zero network fonts, zero forbidden words (`chit`, `finance`, `pages.dev`, `supabase`, `unlock`, `maintenance`, `admin`).
- **Borderless Mobile / Standalone PWA:** On `max-width: 540px` or `(display-mode: standalone)`, `.calc-shell` fills `100vw × 100dvh` with `border: none`, `border-radius: 0`, `box-shadow: none`, and safe-area insets (`env(safe-area-inset-top)` / `env(safe-area-inset-bottom)`).
- **Auto Dark & Light Liquid Glass + Top-Left Theme Pill:** Follows `prefers-color-scheme` automatically, with a subtle top-left Sun/Moon frosted pill toggle (replacing any decorative mic icon).
- **Apple 5×4 Keypad:** `C | +/- | % | ÷`, `7 | 8 | 9 | ×`, `4 | 5 | 6 | -`, `1 | 2 | 3 | +`, wide `0` (span 2) `| . | =`.
- **Display & Gestures:** Faint expression history above, large tabular-nums output below with comma grouping (`20,810`), auto-scaling text for long 12-digit inputs, and swipe left/right on the display to delete one digit (`Backspace` also works on keyboard).
- **Leading-Zero Fix:** Track exact digit sequence (`rawEntry`) when no operators/decimals were entered so `031200` displays cleanly and sends `"031200"` verbatim to `POST /api/calc`.
- **Cache Update:** Bump Service Worker `CACHE_NAME` to `'quickcalc-static-v2'` and use network-first (cache fallback) for `/` so installed phones automatically pick up UI updates.
