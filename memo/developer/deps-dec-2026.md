# Dependabot #264, #265, #266 (branch deps/dec-2026, 2026-12-05)

One commit per PR on top of origin/master 9dab91c2. Not pushed to master: the user merges.

## #264 dev-dependencies group (CI: browser chromium + firefox crashed)

- Both failures are `VITEST_BROWSER_CONNECTION_CLOSED` page crashes from `playwright` 1.64.1 -> 1.65.1:
  - Chromium 159.0.8154.6 (build 1255): the shared overlay row "a dismissal's CSS fade keeps
    running through an unrelated view transition" crashes the renderer (#190; reproduced locally
    in Menu's and Popover's run of the row; passes with playwright 1.64.1 and everything else
    bumped). A plain top-level Playwright page with the same popover + view transition does not
    crash (iframe needed, as #190 says).
  - Firefox 159.0 (build 1572): page crash late in the run (55 of 62 files), the axe /
    `ariaLabelledByElements` two-world crash of #237 (fixed in Firefox 163, Playwright 1.66).
- Playwright 1.65.2 (current `latest`) ships the same Chromium 1255 and Firefox 1572: no help.
  1.66.0 is still alpha (`next`).
- Decision: commit the other 8 updates and keep `playwright` at `~1.64.1` (the #190 pin). The
  lockfile is Dependabot's resolution with the `playwright@1.65.1` / `playwright-core@1.65.1` /
  `@vitest/browser-playwright@5.1.2(playwright@1.65.1)` entries removed by hand and vitest's
  optional peer pointed at 1.64.1. `pnpm install` leaves it unchanged.
- Dependabot will keep #264 open (rebased to the playwright bump only) after master has the rest.
  No `ignore` entry added (needs the user's agreement); suggested: ignore `playwright` versions
  `<1.66` or `1.65.x`.
- Local full Chromium + Firefox run: 1 failure, `escape-last.browser.test.tsx` "a non-modal Dialog
  inside a non-modal Dialog", passed 3/3 alone. Known load flake (issue-231.md, issue-206.md).

## #265 @testing-library/jest-dom 8.0.0 (CI green)

- Only breaking change: vitest < 5 dropped (peer `>=5 <6`). Nothing to change.

## #266 jsdom 31.0.1 (CI: 58 jsdom failures + 1 uncaught error)

jsdom 31 replaced its CSS engine (selectors, cascade, computed style, serialisation) and added
`reportError` and an asynchronous focus fixup. Causes, all test-environment only:

1. **`:user-invalid` (39 rows: Field, Form, every control's Field rows).** jsdom 31's parser knows
   `:user-invalid` / `:user-valid`, so `CSS.supports("selector(:user-invalid)")` is true, but its
   matcher (`lib/jsdom/living/css/match/selector.js`, the pseudo-class switch) has no case for them
   and answers false. `supportsUserInvalid()` (internal/form/validity.ts) then turns off the
   fallback, and the Field reads every `invalid` as a `checkValidity()` call: no error shown, the
   bubble not cancelled, no focus move. Fix: vitest.setup.ts answers `false` for those two
   `CSS.supports` queries in jsdom (as jsdom 30 did).
   **Consumer impact (not fixed, library code):** an app testing its forms with jsdom 31 gets the
   same broken Field (errors never shown on submit). Options: detect support by behaviour, or
   document it. A jsdom bug worth reporting upstream (human task): `CSS.supports` claims a selector
   the matcher never matches.
   **Decided (#268, 2026-12-05): docs only.** Field page "Testing in jsdom" gives a `CSS.supports`
   Proxy stub (verified: a consumer-style Field test fails without it, passes with it, on jsdom
   31.0.1); pure-jsdom repro and draft upstream issue in `memo/developer/repro-268/`.
   **Fixed upstream (2026-12-13):** jsdom 31.1.0 matches `:user-invalid` after a submission
   attempt; bumped to `^31.2.0`, stub removed from vitest.setup.ts, fallback rows in
   `src/field/field-fallback.test.tsx`. jsdom 31.1 also added `setPointerCapture` (never sets
   capture, throws `NotFoundError` for pointer ids other than 1), so `pointer-capture-shim.ts`
   now overrides it in jsdom.
2. **`position-area` serialisation (16 rows).** jsdom 31 prints it in grammar order (inline-axis
   keyword first: `span-self-x-end bottom`), as the engines do. The rows compared the written
   keyword order. New helper `serializedStyle(property, value)` (src/__tests__/helpers.tsx) gives
   the environment's serialisation; the rows compare against it. The library's parser already
   takes both orders.
3. **`outline: none` prints as `outline: medium`** (use-inline-style.test.tsx). Same helper.
4. **`reportError` exists** (multi-select.test.tsx "a rejection rolls back that pick only"). The
   superseded rejection went to `console.error` under jsdom 30 (silenced); jsdom 31's real
   `reportError` reports it as an uncaught error. The row now stubs `reportError` and asserts the
   one report (stronger than before).
5. **UA sheet `[popover] { overflow: auto }`** (drawer.test.tsx "a press in a nested dialog or an
   open popover"): the closed popover is now a scroll container, so the "closed: part of the
   drawer" contrast press was refused as a scroller. The test popover gets `overflow: visible`.
6. **Focus fixup** (popover.test.tsx "the popup itself when nothing inside is focusable"): jsdom 31
   moves focus off an element that stops being focusable at its next rendering update. The shim
   lent the `<dialog>` a `tabindex` only for the `focus()` call; now it keeps it while the dialog
   has focus and returns it on blur or hide (`hasLentTabIndex` export). The row checks the
   attribute is the shim's and gone after the hide.

Lockfile: a fresh `pnpm install` (smaller than Dependabot's: no tough-cookie / tldts bumps;
undici 8.14.1 instead of 8.14.0).
