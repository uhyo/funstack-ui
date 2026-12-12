# #92: anchored popover keeps an off-screen position after scrolling

Repro: [`memo/platform-researcher/chromium-reports/92-top-layer-anchor-no-refallback-on-scroll/repro.html`](../../../platform-researcher/chromium-reports/92-top-layer-anchor-no-refallback-on-scroll/repro.html)

## Verdict

**Don't file: same bug as crbug 579632116, and fixed in Chrome 159.** Optional: comment on
579632116 that it is fixed in 159.0.8141.0 (it is still listed as NEW).

## In one sentence

An anchored popover with `position-try-fallbacks: flip-block` did not flip when a scroll pushed it
off screen, because popovers get `inset: 0` from the browser's default styles.

## What happens

In Chrome 158 and earlier, the popover stays above its anchor at `top: -20px`. A non-popover
anchored element in the same page flips correctly. crbug 579632116 found the cause: a non-auto
inset on the block axis stops Chrome from re-checking the fallbacks on scroll, and every popover
has `inset: 0` by default. `bottom: auto` (or `inset: auto`) works around it.

## What should happen, and why

css-anchor-position-1
[§6.5](https://drafts.csswg.org/css-anchor-position-1/#fallback-apply): when the box overflows its
inset-modified containing block after a scroll, the fallbacks are chosen again. Firefox and Safari
do this.

## Why it matters

Tooltips and menus stayed off screen after a scroll.

## Steps to reproduce

1. Open `repro.html` and click **Run**.
2. Chrome 158 or earlier shows red ("stays above, off screen"). Chrome 159 or later and Firefox
   show green.

## Paste-ready crbug fields

Nothing to file. Optional comment on crbug 579632116: "Fixed for me between 159.0.8139.2 and
159.0.8141.0. Fails in 156.0.8078.4 and 158.0.8127.107; passes in 159.0.8154.59 and
161.0.8215.0."

## Notes for us

- Measured 2026-12-12 with `repro.html` and the repro from 579632116. Both fail on 156.0.8078.4,
  158.0.8127.107, 159.0.8129.0, 159.0.8136.0 and 159.0.8139.2. Both pass on 159.0.8141.0,
  159.0.8142.0, 159.0.8154.33, 159.0.8154.59, 160.0.8195.7, 161.0.8215.0 and Firefox 159.
- The default `inset: 0` of popovers is unchanged in 159; the fix is in layout.
- Why our Popover scroll test row always flipped in Chromium: it sets `inset: "auto"`
  (`popover.browser.test.tsx:1305`), which is the workaround. The `topLayerAnchorReChoosesOnScroll`
  probe keeps the default inset.
- Follow-up for us: once the browser tests run on Chromium 159 or later, the probe returns true
  there, and the scroll rows can assert the flip in every engine.
