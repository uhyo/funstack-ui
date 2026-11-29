# Issue #231: `<CSPProvider inlineStyles="after-hydration">`

Design: placement 12.1; CHANGELOG "2026-11-29, #231" (+ addendum, addendum 2). Branch `dev/231`.

## Internal API decisions

- `internal/inline-style-recipes.ts` (flat, directive-free): `StyleRecipe { token, style }`,
  the constant recipes, the CSS serialiser and `valueRule` (character guard, `warnOnce`).
- Placement recipes (`areaRecipe`, `FLIP`, `FLIP_INLINE`, `placementRecipes`) in
  `internal/overlay/anchor-position.ts` next to `positionArea` (a flat module cannot import
  overlay/, so the recipes module could not hold them).
- The stand-in text is built in `csp/inline-styles.ts` (outside internal/, so it may import both
  layers); only the provider imports it. 3454 bytes (the design guessed "about 1.5 kB").
- `useRender` options: `libraryStyle` = the entries **no recipe covers** (values) and
  `styleRecipe` = the recipe **constants** (tokens derived from them), not a token string plus
  the full entries. The hook then knows what a recipe covers without a token lookup table (which
  a flat module could not build: the area recipes live in overlay/). Inline style = recipes'
  entries, then `libraryStyle`, then consumer `style`, then render element's `style`.
- OTPField Input / Slot keep their style owned (in `libraryProps`, wins over the consumer's) as
  before, plus `styleRecipe` for the tokens; the withheld rule drops the whole merged style.
- Avatar.Image / Fallback: they return `null` before rendering (a function `render` must not run
  then), which `useRender` cannot follow; they call `useWithheld()` (the same decision) before
  the early return and pass `withheld` to `renderElement`. Placement 12.1 says "none calls
  renderElement directly any more": deviation, behaviour identical.
- Slider.Thumb gained a `useId()` for its value-rule id (it had no id of its own; `thumbId(0)` can
  be the Field's consumer id).
- Tabs.Tab's id token is its `tabId`, the Indicator's `${rootId}-indicator`; Tooltip/HoverCard
  Trigger `${popupId}-trigger`.
- The "value disappears after hydration" row lives in progress.test.tsx (needs a client
  hydration; csp.test.tsx streams, which leaves "multiple renderers" noise for client rows).

## Findings

- jsdom keeps `interpolate-size` in `style`; drops nothing we use.
- Hidden `<Activity>` content is not in server HTML: a submenu Popup appears in SSR only when
  its parent menu is open (`defaultOpen`); the sweep does that.
- `Dialog.Trigger`'s "no Popup" dev check used the global `document`: wrong for a root rendered
  into an iframe; fixed (`element.ownerDocument`).
- The iframe browser row hydrates the whole sweep into the iframe document; React logs
  "Detected multiple renderers" there because Fizz ran in the same realm (filtered, commented).
- `escape-last.browser.test.tsx` "a non-modal Dialog inside a non-modal Dialog" failed once in
  the full Chromium+Firefox run, passed 3/3 alone: load flake, unrelated.

## Review rework (review/231, 8d78eed3)

- B1 (remount after hydration with a nonce): `mayRenderValueRule(csp, styleId)` fixes the
  fragment shape for the part's whole life; the identity rows fail with the old shape (checked
  in jsdom and Chromium by temporarily restoring it).
- S1/S2: `default-mode-html.test.tsx` snapshots (`__snapshots__/*.txt`: `.html` gets reformatted
  by oxfmt) were written by running the same test file on an export of 330c299b.
- WebKit: one `style-src-attr` per `<select>` (see cross-engine.md). Green CI: 46273648314.
- The stand-in recipe/value comparisons sort declarations: values now merge before recipes.

## Dogfood 4 copy (scratchpad dogfood4-231)

Rerun after the rework (same tarball procedure): dev and prod, Chromium and Firefox, 26/26 each,
0 `style-src-attr`, 0 CSP violations of any kind, 0 mismatches, no errors besides the specs'
intended 503s.

Mode on, `side={null}` removed from every Menu/Popover Popup (with `align="end"` for the old
CSS placement) and the CSS placement substitutes deleted; `csp-nonce` meta unconditional.

| run | style-src-attr | hydration mismatch | before (dogfood 4) |
| --- | --- | --- | --- |
| dev Chromium | 0 | 0 | 133 / 0 |
| dev Firefox | 0 | 0 | 127 / 10 |
| prod Chromium | 0 | 0 | 133 / 0 |
| prod Firefox | 0 | 0 | 127 / 0 |

26/26 specs pass in each (first dev run had one Vite "Outdated Optimize Dep" timeout from the
cold cache after the lockfile change; rerun clean).
