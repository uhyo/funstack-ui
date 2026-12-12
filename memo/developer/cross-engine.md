# Developer memo: cross-engine browser tests (2026-10-16, issue #23)

Engines: Playwright 1.64.1 = Chromium 156.0.8078.4, Firefox 157.0, WebKit 27.2 (trunk build;
not the same thing as Safari 27.0). Vision targets latest stable (Firefox 158 per the research
doc); Playwright's Firefox lags one release.

Since 2026-12-12 (#316): Playwright 1.66.0 = Chromium 160.0.8195.19, Firefox 162.0, WebKit
build 2405. Version numbers quoted below are from when each note was written.

Local runs: Chromium and Firefox, 9 consecutive full runs green (57 passed, 3 skipped across
both). WebKit could not be launched on this machine (host libraries, see `browser-mode.md`), so
the WebKit column below is reasoning plus CI, not a local run.

| Area | Chromium | Firefox | WebKit | What the tests do |
| --- | --- | --- | --- | --- |
| `interestfor` native path | native | absent → JS path | absent → JS path | Native suite `skipIf(!supportsInterestFor)`; new fallback test `runIf(!supportsInterestFor)` asserts the attribute stays, the engine ignores it and the library's `showPopover` opens/closes it. |
| `popover="hint"` | yes | yes (157) | unknown in PW 27.2; absent in Safari 27.0 | `.popover` reflection asserted as `"hint"` or `"manual"` by `supportsPopoverHint`; Escape and stacking tests have the same expectations either way (a `manual` popover never closes an `auto` one, and the JS path handles Escape). Environment test pins hint=true for Chromium/Firefox and logs WebKit's value. |
| CSS anchor positioning (`anchor()`, `anchor-size()`, implicit anchor from `showPopover({ source })`) | yes | yes | expected (Safari 26+) | Unchanged. Gecko's missing `anchor()` interpolation is not exercised: no test animates an anchored value. |
| `<details name>` exclusivity, summary Enter/Space, `toggle` as `ToggleEvent` | yes | yes | expected (Safari 17.2+) | Unchanged; environment test asserts `name` on `HTMLDetailsElement`. |
| Focus on mousedown for buttons | yes | yes | Linux builds yes; macOS WebKit no | Tabs pointer test now records whether focus preceded the click and expects `focusin` (automatic) only then, else `click`. "Exactly once" holds either way. Menu Trigger row (#110) likewise accepts either on WebKit. |
| Tooltip delay timing | ok | flaky: `sleep(50)` overran the 150 ms delay once under three-engine parallel load | n/a | Replaced "still closed after 50 ms" with timestamps: `beforetoggle` time minus `pointerenter` time >= 145 ms. Test-only flake, not a library bug. |

Library bugs found: none. Every failure seen was a test assumption (timing, `.popover` reflection,
Chromium-only focus/interest behaviour).

Things to watch on the first WebKit CI run:
- Escape inside a modal `<dialog>` / `popover="auto"` menu: relies on WebKit not issuing a close
  request for a keydown the library `preventDefault()`s.
- Accordion "form controls in summary" clicks a `<select>`; if WebKit opens a native menu that
  blocks, that is a Playwright limitation (skip with a comment), not a library bug.
- `userEvent.tab()` onto a button (Tooltip keyboard test) depends on WebKit's tab-focus setting.
- `details` `toggle` being a `ToggleEvent` (Accordion platform-path test).

## WebKit native radio arrows (2026-10-17, RadioGroup)

The `browser (webkit)` job failed since RadioGroup landed: two keyboard rows. Genuine WebKit
behaviour, not ours (RadioGroup installs no key handler, vision: native platform first):
`RadioInputType::handleKeydownEvent` (WebKit main) maps Down/Right to "next" and Up/Left to
"previous", walks `NodeTraversal::next/previous` for a same-name focusable radio, focuses and
clicks it, and simply stops at the end. Comment in the source: "even for RTL, left still means
previous radio button" (matching old WinIE). So in WebKit:
- no wrap at either end (pressing past the end does nothing and dispatches nothing);
- no RTL mirroring of Left/Right.
Upstream: WebKit bug 145687 (2015 patch to cycle in the group, never landed). Not reported by us.

Tests branch on `browserName !== "webkit"` (`arrowsWrap`, `arrowsMirrorRtl` in
radio-group.browser.test.tsx) and assert the degraded sequence, including that the end press
does not dispatch ("once per press" still holds for every press that moves). Docs page notes it.
design/components/radio-group.md sections 5 and the keyboard table claim wrap + RTL in all
engines; reported to the architect rather than edited.

## `focusgroup` native path (issue #43, 2026-10-17)

`Tabs.List experimental_focusgroup` never took the native path: the check was
`"focusgroup" in HTMLElement.prototype`, always false; the IDL attribute is `focusGroup`
(Chromium 156 reflects it as a token list, e.g. `{0:"tablist",1:"inline",2:"wrap"}`).
`supportsFocusgroup` in `src/__tests__/engine.ts` now pins it (true only in Chromium).

Fixing only the check made things worse: probing Chromium 156 showed an element with an explicit
`tabindex="-1"` is left out of the focusgroup, so with roving tabindex the JS handler stepped
aside and the browser moved nothing. Fix: List detects with useSyncExternalStore (server snapshot
false, so hydration matches; replaces the ref-in-effect, which oxlint flags as set-state-in-effect
once it became state) and provides
`TabsListContext`; on the native path unselected Tabs render no `tabindex`. Also added `nomemory`
to the focusgroup value and `focusgroupstart` on the selected Tab (rendered with the flag, inert
elsewhere): without them Chromium re-enters on the last focused item, which in manual activation is
not the selected tab (APG says the selected one). Probe results: `tablist inline wrap nomemory` +
`focusgroupstart` on B -> Tab enters B, Shift+Tab back in enters B. Browser test
"Tabs.List experimental_focusgroup" asserts the native path by `defaultPrevented === false` at a
document keydown listener (JS path prevents). design/components/tabs.md and conventions.md section
8 still describe roving tabindex unchanged on the native path; reported, not edited.

## Combobox (2026-10-17, #50)

- Implicit form submission on Enter: Firefox 157 submits before React's scheduled flush of a
  `useOptimistic` update made in the keydown (Chromium 156 after). Anything the key's default
  action must see has to be flushed with `flushSync` in the handler.
- Logical `position-area` keywords on a top-layer popover resolve against the root's direction:
  `dir="rtl"` on a container does not flip them in Chromium; Firefox misplaces. Page-level RTL is
  fine in both. Details in combobox.md.
- Escape hides an auto popover synchronously but its `toggle` is a task: key handlers that run
  in between must read `:popover-open`, not the library's intended state.
- Firefox keeps keyboard focus in a removed iframe; restore `window.focus()` after iframe rows.

## Issue #49 test cleanups (2026-10-17)

- Menu submenu rows no longer force `side={null}` on WebKit: the default-placement WebKit row
  passed on CI (302008 did not hang), so all submenu rows, the inline-flip row included, use the
  shipped `flip-inline` placement everywhere. The WebKit-only 302008 row stays as a named guard
  (opens twice under a 15 s timeout). Not runnable locally (WebKit host libs missing): the first
  CI WebKit run must confirm the anchoring row (`s.left === m.right`) and the flip row on WebKit.
  Popover's nested rows (`innerSide`) still use `side={null}` on WebKit; untouched (out of scope).
- CheckboxGroup VT row: a view transition commits in its callback, after `act` returns; WebKit
  logged the act() warning. The click and wait now run with `IS_REACT_ACT_ENVIRONMENT = false`,
  as the Popover / Menu VT rows do.
- Dialog browser rows: `settle(check)` loops `flush()` until the check passes (2 s cap), so a slow
  `close` task under load no longer fails a row; `openWithTrigger()` waits for the deferred open.
  Negative checks (still closed / still open) keep a single `flush()`.
- Still in the WebKit CI log, not addressed: act() warnings from several Combobox rows and the
  Menu "Tooltip on an item" row.

## Issue #56 test cleanups (2026-10-17)

- The Combobox act() warnings were not WebKit-only: Chromium and Firefox CI logged the same 25
  (WebKit 26, the extra one from the WebKit-only 302008 row). Locally they only show with
  `--reporter=default --silent=false` (the agent-run reporter hides passing tests' console).
  Cause: four rows called `userEvent.clear` directly, outside `act`. `user.clear` now wraps it
  (`src/__tests__/browser-user.ts`). The 302008 row's `expect.poll` after Escape became a
  `settle()` loop of `act` flushes, as in the Dialog rows.
- The Combobox VT rows' `Plain` List got `aria-label` (it logged the no-accessible-name warning).
- The Menu "Tooltip on an item" row logs no act() warning in the current CI log; it logs the
  Tooltip dev warning "trigger is not focusable" because a roving Menu.Item has tabIndex -1.
  That is a library false positive (tooltip-root.tsx checks `tabIndex < 0`), not a test problem:
  left as is, reported to the caller.
- Popover nested rows: `innerSide` removed, the inner Popup uses `side="right"` everywhere and the
  flip row runs on WebKit too. Not runnable locally: the first WebKit CI run must confirm the
  nested rows and the flip row (`p.right ≈ t.left`).

## Slider (2026-10-18, #54 review)

- Native `input[type=range]` keys under RTL: Chromium and Firefox mirror ArrowLeft / ArrowRight
  on a horizontal range; WebKit does not (`RangeInputType::handleKeydownEvent` maps Left to
  −step, Right to +step, no direction check; CI on 6cef8e7 showed '49' for '51'). The Slider now
  handles both keys from `keydown` when the input's computed `direction` is `rtl` (horizontal),
  as it already did for vertical (Firefox decreases a vertical range on ArrowRight). WebKit's
  `isVertical` is only `appearance: slider-vertical`, so for our writing-mode vertical input it
  does Up +, Down −; the JS normalisation covers Left / Right.
- #62 (Firefox flakes in Combobox, CheckboxGroup, Checkbox, Tooltip, RadioGroup, Popover,
  Dialog, Slider drag): cause found by the reviewer. Headless Firefox shares one mouse /
  pointer-capture state between the browser's pages, so another file's Playwright pointer input
  is delivered into the running file's document (a foreign `pointerup` ends our drag). Fix:
  `fileParallelism: false` on the Firefox instance in `vitest.config.ts`. The Slider drag row is
  strict again (75, no "warn and accept"). Local, Firefox only: before 35 s / 50 s wall with
  3 failing files each run; after 60 s / 58 s / 69 s (wall 63 / 60 / 70 s), 16/16 files green
  in all three runs.
- Slider rollback row (CI on 330ba8c, WebKit: no `transitionstart`). Diagnostic run: WebKit gets
  Playwright's `dragAndDrop` as one `pointermove` and the `pointerup` in the same frame; the
  move's render is not even committed before the release, so the dragged state is never painted.
  With a commit that settles at once (no action) the release (80%, not dragging) and the rollback
  (20%) can both land before the next style update: no transition (WebKit), or two starts when a
  frame falls between them (seen once in Chromium). Not a library defect: a real drag paints the
  dragged value, and the rollback runs from it. The row now holds the save on a promise (held
  value painted, asserted `80` + `data-pending`), drags with `steps: 5`, asserts no start while
  `[data-dragging]`, then counts only the starts after the save settles: exactly one.

## Progress / Meter (2026-10-18, #68)

- Native `<meter>` region at the boundaries differs: Chromium (`GetGaugeRegion`) puts a value
  exactly at `low` (optimum < low) or exactly at `high` (optimum > high) in `optimum`; Firefox
  (`:-moz-meter-*` pseudo-classes, read with `matches()`) puts it in `suboptimum`. The library
  follows Chromium as designed; `meter.browser.test.tsx` asserts Gecko's operators for Firefox
  (`geckoRegion`). Chromium oracle: `getComputedStyle(meter, "::-webkit-meter-*-value")` reports
  the same width for all three pseudo-elements (useless), so the row screenshots a meter whose
  three value pseudo-elements have distinct colours (`appearance: none`) and reads a pixel.
  WebKit: attributes only (not runnable locally; WebKit has the same pseudo-elements, so the
  screenshot oracle could be tried there later).
- CDP `Accessibility.getFullAXTree` reports `valuetext: ""` for `aria-valuetext` on every
  role (progressbar, meter, slider, native progress); only `input type=range` reports its own
  value. Assert `aria-valuetext` on the attribute, not on the CDP node.
- `prefers-reduced-motion` is emulated through a custom browser command
  (`emulateReducedMotion`, Playwright `page.emulateMedia`) registered in `vitest.config.ts`;
  `withReducedMotion()` in `src/__tests__/browser-commands.ts` restores it in `finally`.
- Toolbar / ToggleGroup `focusgroup` (#66): Chromium's native `focusgroup="toolbar inline wrap"`
  and the JS engine agree on every row tested (one stop with memory, wrap, Home / End, RTL,
  `disabled` skipped, `aria-disabled` reached, a text input keeps its arrows and Tab / Shift+Tab
  from it move to the next / previous item, Shift+Tab from a button leaves). Standalone group
  with `nomemory` + `focusgroupstart` re-enters on the pressed Item on both paths. Playwright
  refuses to click an `aria-disabled` button in every engine. WebKit (no click focus) only on CI.
- Toolbar review follow-up (#66 fixes): the parity claim above was limited to the rows tested. Two
  divergences were found by the reviewer: (1) first entry on an `aria-disabled` first item (native
  enters it; JS skipped it) - fixed, JS now enters it too, browser row on both paths; (2) native
  radios inside a toolbar keep their arrows under native focusgroup but not on the JS path - open,
  #74. New rows on both paths: vertical `block nowrap`, Menu.Trigger in horizontal and vertical
  toolbars.
- Native radios in a Toolbar (#74, row 27, CI run 39115153067): WebKit's own radio-group arrow
  navigation does not wrap (ArrowRight on the last radio of a group stays there); Chromium and
  Firefox wrap. Not the toolbar's doing (it leaves radio arrows alone on every path); the browser
  row branches on `browserName === "webkit"` for that one step.

## Load-sensitive browser rows (2026-10-18, #71)

- transition-boundary "not delayed" rows (Firefox): reproduced at once, 5 of 10 runs of the file
  failed with 20 CPU burners (51-116 ms against the 50 ms bound) while `calls` was 0, i.e. no
  view transition existed at all: the delay was plain main-thread starvation, and `bestOf(3)`
  did not help because the load is not bursty. Restated from the mechanism: react-dom 19.3 holds
  a transition commit exactly when `document.__reactViewTransition` is set at commit readiness
  (`waitingForViewTransition` in react-dom-client, waits for `.finished`). The rows sample it
  (and `document.activeViewTransition` where present) at the second click and at the second
  commit and expect both false plus `calls === 0`; the `transition="none"` Tabs rows assert the
  probe is true at the second click (positive control). Delays are still logged. After: 12/12
  runs (Chromium + Firefox) with 20 burners.
- Exit-animation rows (Menu x2 in Chromium, Popover x2, Dialog x2): the rows checked "content
  still mounted" after a 300 ms CSS exit with several Playwright round trips (`user.keyboard`,
  `flush()`) in between; under load those exceed 300 ms, the exit finishes, the library releases
  correctly and the check fails. Also `seen.count` was set in a `toggle` / `close` task the row
  only hoped one `flush()` had run. Fix: `heldExitStyle()` - instant enter, 60 s exit; the row
  awaits the exit animations from the `toggle` / `close` event (a promise, inside `act`), checks
  the content is held, calls `finish()` on them and expects the release. The `sleep(350)` enter
  waits are gone. Chromium additionally asserts it found exit animations, so the held branch
  cannot pass vacuously. The #64 baseline rows keep the 300 ms fade (they poll for the release).
  Not reproduced locally by load alone (4 full Chromium runs, 24 burners); confirmed by injecting
  a 400 ms main-thread block after the Escape in the dismissal row: the old row fails with
  "expected null not to be null" (the reported failure), the new row passes.
- Master CI failures in the last 40 runs: four, all known (the Dialog.Form jsdom row b2fc473,
  the NumberField wheel row 509c87f, twice each).

## Button (#79, wave 8)

- Chromium AX tree (CDP): a Button with `aria-disabled="true"` while pending reports the
  `disabled` property `true`; name unchanged; the property is gone after settle (row 26).
- Playwright's `click()` refuses an `aria-disabled="true"` element ("element is not enabled") in
  every engine; the re-entry row passes `{ force: true }` for the click while pending.
- Focus stays on a pending (aria-disabled, not natively disabled) Button after two animation
  frames in Chromium and Firefox (row 21); WebKit via CI.

## NumberField touch hold (#82)

- Master CI (run 39695447820, Chromium) failed the CDP touch-hold row with "expected 9 to be less
  than or equal to 8". The row stamped `downAt` after `await session.send(touchStart)`, i.e. after
  the CDP round trip through the vitest server, while the repeat timers (400 ms, then a chained
  60 ms timeout) start inside the pointerdown dispatch; `upAt` likewise trailed the touchEnd round
  trip. When the first round trip is the slower one the measured hold is shorter than the
  component's. Not reproduced by 24 CPU burners (10/10 passed); reproduced exactly (9 > 8) by a
  150 ms block in a document pointerdown bubble listener (after React's root handler started the
  timer). Fix: stamp both ends in capture listeners on the button (as the mouse hold row did), and
  assert the hold >= 650 ms. Rule: for CDP-driven rows, never stamp time after `session.send`.

## Avatar and the Scroll areas recipe (#171)

- Playwright's Firefox (157, Playwright 1.64.1) computes `scrollbar-width: none` for every
  element, including one with an inline `scrollbar-width: thin !important`: the test harness
  hides scrollbars. `CSS.supports("scrollbar-width: thin")` is true. The recipe test branches on a
  probe element (`scrollbarsForcedNone`).
- That Firefox predates scroll-driven animations (shipped in 159): `CSS.supports("animation-timeline:
  scroll()")` and `timeline-scope` are false. Without an `@supports` guard, the fade animations ran
  on the document clock with `both` fill and kept their end values (a fade over the top for ever);
  the recipe now guards. With `firefoxUserPrefs: { "layout.css.scroll-driven-animations.enabled":
  true }` (temporary vitest config change) every fade row passes in Gecko.
- An SVG data URL with no width/height/viewBox: `naturalWidth` 300 in Chromium 156 and Firefox
  157 (default object size), `complete` false right after `src` is set, `decode()` resolves. A
  blob of non-image bytes: `naturalWidth` 0, `decode()` rejects. Blob URLs load asynchronously in
  both (needed for the commit-wait row: without React's wait the image is not complete at commit).
- react-dom 19.3.1 under `<ViewTransition>` + `startTransition`: an `<img>` without `onLoad` is
  `complete` when its ref attaches (the commit was held for `decode()`); with `onLoad` it is not.
  Chromium and Firefox; WebKit via branch CI.
- WebKit (branch CI run 45832566374): every Avatar browser row passes, including the commit wait
  and the no-script paint. The recipe's fade at `scrollTop = 10` computes `9.999999px` in WebKit
  (exact `10px` in Chromium and pref-on Gecko): the test rounds to whole pixels.

## Strict CSP and `<select>` in WebKit (#231)

- Under `style-src 'nonce-…'` (a `<meta http-equiv>` in a `doc.write`n iframe), WebKit reports one
  `style-src-attr` violation per `<select>`, also when the element has no `style` attribute
  (CI run 46271949796: logged on `<select data-fsui-style="visually-hidden">`; a bare
  `<select><option>` reports it too, run 46273113343). Chromium 156 and Firefox 157 report none.
  The engine's own rendering of the control, not library markup.
- `csp-strict.browser.test.tsx` measures it (`bareSelectViolations()`, a probe iframe with two
  bare selects) and excuses exactly that many violations on `SELECT` targets; every other
  violation still fails the rows. No engine-name branch: a WebKit that stops doing it makes the
  rows exact again.
- The first diagnostic run also logged one `style-src-elem` on `#document` (line 5, column 30 of the
  written HTML) in the default and the switched row, after the switched row's first assertion;
  not seen in the next runs. The switched row now asserts no non-`<select>` violation at its
  end too, and every violation assertion prints the element or the HTML around the position, so
  a recurrence names its source.
## View transition images (2026-11-30, #242)

CI WebKit (Playwright 27.2) failed two #242 rows; a temporary probe (CI run 46347851379, all
three engines) read `getAnimations()` and `getComputedStyle(html, "::view-transition-<kind>(name)")`
at `ready`:

- **An image with no capture.** For a boundary that only exits (old capture, no new) or only
  enters, Chromium and Firefox list no animation for the missing side and report
  `animation-name: none`. WebKit lists an animation for it and reports the class's
  `animation-name`. In all three the missing side's computed size is the UA default
  (`width: 100%`, `height: auto`): the pseudo-element is not generated, so nothing is painted.
  Not visible. Rows that ask which images animate filter with `imageGenerated(pseudo)`
  (`__tests__/browser-helpers.ts`: `height !== "auto"`), no engine branch.
- **An unchanged named boundary (a kind map on a parent `Menu.Popup`, a submenu opens).**
  Chromium and Firefox run the class on both images (old 1→0, new 0→1). WebKit generates both
  images (170×66) and reports the class's `animation-name` on both, but runs only the new one:
  `getAnimations()` has no animation for the old image and its computed opacity is 1 at
  `ready`. The old image stays opaque under the new one fading in. With identical images (an
  unchanged parent) that looks the same as the cross-fade; with different images the old one
  shows through until the end instead of fading. A WebKit difference in a map's behaviour on
  an unchanged boundary, not the library's (the string case does not name the parent). The
  menu row branches on `browserName === "webkit"` (no feature check fits).
- This matches the older note in `overlay-browser-suite.tsx` ("WebKit lists the animation of
  its group under `::view-transition-new`"): WebKit's per-image animation bookkeeping differs,
  so image-level assertions there stay Chromium/Firefox-only or go through `imageGenerated`.

## WebKit: a dialog's show() hides open popovers with no events (#308, 2026-12-10)

Measured on branch CI (Playwright WebKit; WebKit cannot start locally), diagnostics branch run
48565412807: with an auto popover open, `dialog.show()` or `dialog.showModal()` hides it with
neither `beforetoggle` nor `toggle`. Chromium and Firefox fire both. Cause in WebKit source:
`HTMLDialogElement::show()` / `showModal()` call
`document->hidePopoversForTopLayerElement(*this, FireEvents::No)`, while HTML (dialog `show()`
step 10, "show a modal dialog" step 19) runs "hide popovers until" with fireEvents `true`.

- The library never hears that hide: a popover part open when any dialog is shown stays open in
  state (`data-open`, `aria-expanded`) and hidden. Design: conventions 3.9.2.1 table row.
- Since #311 (2026-12-12) a library Dialog hides the library popover parts itself, with
  `hidePopover()`, right before every `showModal()` / `show()` it calls, in every engine
  (`internal/overlay/dialog-show-hides.ts`, conventions 3.9.2.4). WebKit's silent hide then
  finds nothing shown. Rows: `dialog/dialog-popover-hide.browser.test.tsx` (H1 to H11); R6 lost
  its engine branch.
- What is still left to WebKit's silent hide: a consumer's own `<dialog>`, the JS-free modal
  Dialog's `show-modal` command, and a library part above a consumer's own `auto` popover around
  the dialog (the walk stops there). `dialogShowFiresPopoverEvents` in `src/__tests__/engine.ts`
  stays for H8 and H9, which pin that gap.
- Before #311, R6's outcome in WebKit was order-dependent (Popover's re-show vs the Dialog's held
  show); with the pre-hide both end shown.
- Worth an upstream WebKit report (human task); a repo issue draft is in
  `memo/developer/issue-308.md`. No WebKit bug found for it (287055 and 252297 are related only).
