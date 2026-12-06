# Review: dev/298 (08a0aa6b), dev message follow-ups

Verdict: **FIX FIRST** (one small false positive in the Indicator hint; the rest is minor).

## Must fix

1. **Indicator hint false positive on an outline or box-shadow line**
   (`packages/ui/src/tabs/use-indicator-check.ts:610-613`). The check measures the border box,
   so a zero-height Indicator drawn with `outline` or a spread `box-shadow` warns although the
   user sees the line. Probe (Chromium and Firefox, both warn, rect 63x0):
   `.indicator { position: absolute; bottom: 1px; left: anchor(left); width: anchor-size(width);
   height: 0; box-shadow: 0 0 0 1px red }` and the same with `outline: 1px solid red`. The focus
   asked for no false positives; the author cannot silence it. Fix: also bail when
   `boxShadow !== "none"` or `outlineStyle !== "none"` with a non-zero `outlineWidth` (same
   spirit as the pseudo-content guard), and add a row. `border-bottom` on `height: 0` is fine (the
   border box has height).

## Minor

2. **No row for the `height` branch** (`use-indicator-check.ts:612`). Mutating to
   `box.width === 0 ? "width" : null` passes every row. Add a vertical unanchored row
   (`left: 0; width: 2px`, no height) expecting "has no height".
3. **No row for the child-content guard** (`:610`). Dropping `element.childNodes.length > 0`
   passes. Add an Indicator with children (e.g. a text or `<i>` child) on a zero-size box.
4. **`display` in the closed-display key is untested** (`closed-display-check.ts:120`).
   Dropping `:${display}` passes the 35 jsdom rows. Either a row with two rules of different
   `display` on one part, or drop it from the key (the issue asked part + cause).
5. **Infinite animations hold the Indicator check** (`use-indicator-check.ts:592`). It waits on
   every running animation; an infinite one never finishes, so the check never runs (false
   negative; the pending promise lives as long as the animation). The closed-display check
   filters on a finite `endTime`; do the same. Reachable when a selection appears while
   `[data-pending]` runs a pulse (the playground's `.tabs-indicator[data-pending]`).
6. **Dev-only ref churn.** `useIndicatorCheck` deps `[shown]` make the merged ref new when a
   selection appears or goes, so a consumer callback ref on the Indicator is detached and
   re-attached in development only (production passes `undefined`). Harmless, but a dev/prod
   difference; a stable ref plus an effect on `shown` would avoid it.
7. `element.hidden` guard (`:589`) is redundant with the `display === "none"` read (mutation
   passes); harmless.
8. conventions 9.5 closed-popup bullet: one line now runs past the wrap width ("region is
   replaced by its portalled one (#298). The check reads ..."). Cosmetic.

## Checked, no issue

- **No false positives** (browser probes, Chromium + Firefox, not committed): vertical
  documented style (`top: anchor(top); height: anchor-size(height); width: 2px`); `height: 0`
  + `border-bottom`; `transform: scaleX(.8)`; switching tabs with `left`/`width` transitions;
  RTL; `@starting-style` entry with opacity + `scaleX(0)`; Tabs inside a closed `<details>`,
  `hidden="until-found"`, a closed popover and a closed `<dialog>` that open later;
  `content-visibility: auto` offscreen and `content-visibility: hidden`; hydration of an
  anchored Indicator (none) and an unanchored one (one hint).
- **Dev-only.** Same `isDev ? dev : noop` export as `useElementCheck`. esbuild bundle of
  `dist/tabs/index.mjs`: production has no message, no `anchor-name: --a`, no `::before`;
  development has them.
- **#250.** `console.warn` via `adviseOnce` is right: the Tabs work and the selected Tab keeps
  its own styling; only the decoration is missing. Closed-display stays `console.error`.
  Message prefix `Tabs.Indicator: ` and names the fix for both orientations.
- **Dedupe.** Key part + cause + display; second cause and another part are reported (rows,
  and mutation dropping the part fails one). `resetWarnOnce` in `vitest.setup.ts` clears
  between tests. Toast hydration explanation is sound and has a jsdom row.
- **Paused animation** filter and dead-guard removal: as in review-284 points 1 and 2.
- **Mutations.** Dropping the parent-box guard or the `position` guard fails an Indicator row.
- **Design.** conventions 9.5 amended plus a new bullet, tabs.md 10 note, CHANGELOG 35 lines
  appended, 0 removed. Docs pages and SKILL.md updated.
- **Runs.** lint, format:check, typecheck pass; jsdom 179 files / 7988 tests pass; browser
  (Chromium + Firefox) 142 files / 3493 tests pass. WebKit cannot start here: not run.
