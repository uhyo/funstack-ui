# #298: dev message follow-ups

Branch `dev/298`. Rules: conventions 9.5 (closed-popup bullet amended, new Tabs.Indicator bullet),
tabs.md 10; changelog 2026-12-07 #298.

- Dedupe: `warnOnce("closed-display:<part>:<style|stylesheet>:<display>")`; element `WeakSet`
  kept to skip re-reads. `warnOnce` is reset per test by vitest.setup.ts.
- Toast twice = hydration only (inline region in the hydration render, then a new portalled
  `<section>`). Browser probe: plain 1, StrictMode 1, hydrated 2. Fixed by the per-cause key.
- Paused animation: filter `playState === "running"` (mutation-checked in the browser).
- Tabs.Indicator: detectable cheaply in a browser with layout; jsdom has none (no `CSS.supports`
  there, so the check is off). Conditions in conventions 9.5. Advice level, once per page.
  Known misses: wrong-place but visible indicator, unstyled static span, hidden at attach then
  shown (no re-check on reveal; would need a ResizeObserver, not worth it).
- Chromium and Firefox both report `CSS.supports("anchor-name: --a")` true here. WebKit can't
  launch locally.
