# #190: renderer crash, view transition during a popover exit transition in an iframe

Repro: [`memo/platform-researcher/chromium-reports/190-view-transition-popover-exit-iframe-crash/repro.html`](../../../platform-researcher/chromium-reports/190-view-transition-popover-exit-iframe-crash/repro.html)

## Verdict

**Don't file: already reported and already fixed.** Public duplicates crbug 588009504 and
588305519 are closed as duplicates of crbug 583122300, which is restricted. The fix is in Chrome
159 Stable (159.0.8154.59) and in 160+.

## In one sentence

Inside an iframe, `document.startViewTransition()` crashed the tab while a composited animation
was running, for example a popover's opacity fade-out.

## What happens

Chrome 159.0.8143.0 to 159.0.8154.33, and 160 before 160.0.8170.0, crash ("Aw, Snap!", error
code 5). The same code in a top-level page works. A plain `transition: opacity` on a div crashes
too, so the popover is not needed.

## What should happen, and why

The view transition runs and the fade finishes, as in Chrome 158, Firefox and Safari.

## Why it matters

Test runners like Vitest browser mode run tests in an iframe, so the whole test run crashed. That
is why the FUNSTACK UI repo pinned Playwright.

## Steps to reproduce

1. Open `repro.html` in an affected Chrome and click **Run**. The tab crashes.
2. In Chrome 159.0.8154.59 or later, the result line turns green.

## Paste-ready crbug fields

Nothing to file. Optional: star crbug 588009504.

## Notes for us

- 2026-12-12: `repro.html` crashes 3 out of 3 runs on 159.0.8154.33 and 159.0.8143.0. It passes
  on 156.0.8078.4, 159.0.8154.59 (current Stable), 160.0.8195.7, 161.0.8215.0 and Firefox 159.
  `memo/developer/repro-190/index.html` gives the same results.
- Chrome for Testing has no 159 build between .33 and .59, so the merge is somewhere in that range.
- Playwright 1.66.0 (released 2026-12-10, Chromium 160.0.8195.19) is past the fix. The
  `playwright ~1.64.1` pin can go.
