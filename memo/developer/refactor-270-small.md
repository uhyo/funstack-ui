# #270 step 3, first batch (`refactor/270-small`)

Branch from origin/master b7297de9. Four commits:

1. `refactor(ui): one validity element and one validate input in Field` (A8)
   - `field-root.tsx`: module functions `validityTarget(registration)` and
     `validateInput(el, name, patch)` (`{ formData, value }`); used by `writeSlot`,
     `validateNext` and the outside-`invalid` listener (`validityElementOf(element) === null &&
     control !== null ? validityTarget(control) : null`, same as before).
   - `useNextValidity()` now returns `NextValidity`: the old function plus `.native(element)`
     (`next(element === null || nativeValid(element), null)`), built with `useMemo` +
     `Object.assign` (stable per `validateNext`). Five callers switched (checkable input,
     RadioGroup, TextField, Select, NumberField x2); their `nativeValid` imports dropped.
   - The hook's signature is written in field-form.md 7.5, so the doc block was amended and a
     changelog entry added (same commit).
2. `refactor(ui): drop unused exports, cite design sections instead of issues` (A9)
   - Exports dropped (22): rootPartOf; drawer-swipe SWIPE_X/Y/PROGRESS, SWIPING,
     swipeDirectionOf, swipeExtent, isSwipeCandidate; findOption, readResetValue,
     applySelection; hasAnyError; cssPropertyName, cssValue, importantDeclarations;
     SWIPE_DISMISS_FRACTION/FLICK_VELOCITY/REVERSAL_VELOCITY/VELOCITY_WINDOW, swipeVector;
     MENU_POINT_TOUCH_GAP; useStepButton. Scan script: exported values referenced in no other
     file of `src` (tests included).
   - "Exported for tests only." on the test-only exports (decimalsOf, implicitDefault,
     paragraphBrokenBy, getNumberFormat, collectItems, TYPEAHEAD_RESET_MS, MENU_POINT_X/Y/GAP/
     FALLBACKS, stepBy, boundValue, slug); `itemsOf` (a wrapper only tests call) "Tests only:".
     The reset helpers already said so. No `@internal`: no `stripInternal` in the build, and the
     repo's convention is the "Tests only" sentence.
   - Issue tags: 230 -> 121 in non-test source. Rules: a tag next to a design citation in the
     same parentheses is dropped; #217/#218/#236 -> conventions 1.1.1 (field-form.md 4.2 in
     field/ and internal/form/); #150 -> conventions 3.3; #152 -> 2.4; #146 review F1 -> 2.5.1;
     #195 -> conventions 15 rule 4; #151 -> checkbox-group.md 5.4; #259 -> conventions 3.9.16;
     #148 -> 2.1 / 3.9.5; #206 review tags dropped (the sentence states the reason; S2 ->
     internal-hooks.md 3.4). Comment lines this lengthened were reflowed.
   - Left alone: everything under `internal/overlay/` (off limits this batch, 51 of the tags are
     in layer-gate / use-apply-open-state) and `dialog/dialog-popup.tsx` (rank 6 will rewrite it;
     #156, #159, #258, #272 there); platform / React bug pointers (#193, #215, #226, #227 without a
     section, #268, #273, #274, #180 in use-step-button, React #418); #154, #161, #182, #185 (no
     section found quickly). Not done from the memo: the `use-popover-popup.ts` 314-322 comment
     rewrite and moving `OverlayRootRefs.popupsInStepOne` (both overlay internals).
3. `test(ui): split combobox.test.tsx by topic`
   - 370 rows into combobox (67), -open-state (142, the shared suite), -keyboard (40),
     -focus-loss (25), -close (41), -forms (14), -label (41). Sorted full names identical
     (checked from vitest JSON before/after). Harness: `src/__tests__/combobox-harness.tsx`.
     Each file keeps its own `afterEach(vi.useRealTimers)` (a module's top-level hook would run
     for the first importing file only, `isolate: false`).
   - `invokers.test.ts` (internal/overlay) says "component rows are in combobox.test.tsx": the
     foreign `popovertarget` invoker rows stayed there, so the pointer holds.
   - Why slow: no dominant pattern. Profile (inspector in the worker, combobox file alone): 8.9 s
     sampled, React dev (jsxDEV/createElement owner stacks) ~2.8 s, jsdom ~1.6 s, idle (timers)
     1.3 s, user-event 0.45 s. Rows: p50 53 ms, max ~250 ms under load. `flushTasks(2)` at 228
     sites is a few ms each. The shared overlay suite is ~40% of the file.
   - Timings (full `pnpm test:jsdom`, machine shared with other agents, load 10-16):
     before 38.6 / 38.8 / 40.4 s (combobox.test.tsx 33.3 / 32.7 / 24.8 s, the long pole);
     after 33.0 / 35.8 / 34.8 s; longest combobox file now combobox-open-state at 11-13 s; the
     long pole is menu.test.tsx (~21 s), then popover (~21 s), alert-dialog (~17 s).
   - Next lever: the shared overlay suite costs ~8-12 s per component (menu, popover, dialog,
     alert-dialog...). Splitting the menu and popover files (or the suite) is the next step.
4. `test(ui): share the jsdom interest helpers of Tooltip and HoverCard`
   - `src/__tests__/interest-helpers.ts`: `stubFocusVisible()` (registers hooks for the calling
     file; returns `keyboard()` / `pointer()`), `fakeTimeouts`, `restoreRealTimers`, `timerUser`,
     `escape`, `renderAsync`. `pointer` and `advance` differ between the files and stay.

Scripts used (scratchpad, not committed): export scan, tag replacement, comment reflow, test
split and import pruning by oxlint output.

## `refactor/270-small-2`

- `2f3bc397`: re-indented the two bullet continuations the reflow broke (report-dropped.ts,
  types.ts), review nit.
- `73d3c7be`: menu.test.tsx (307 rows) -> menu, -open-state, -items, -checkable, -submenu;
  popover.test.tsx (333 rows) -> popover, -open-state, -close-part, -invokers, -focus. Harnesses
  `src/__tests__/menu-harness.tsx`, `popover-harness.tsx`. Sorted full names identical (JSON
  reporter). Same scripts as the combobox split (generic `split2.cjs` with a per-file config).
  menu.md's pointer to "whilePending (#146)" now names menu-items.test.tsx (+ changelog).
  Pointers left alone: `internal/overlay/invokers.test.ts` and `use-popover-hooks.test.tsx`
  (overlay dir, another developer) still say menu.test.tsx / popover.test.tsx; both still hold
  (the menu foreign-invoker rows stayed in menu.test.tsx; "Popover's own behaviour" is general).
- Timings (full test:jsdom, shared machine): before 38.3 / 69.2 (load 29) / 32.6 / 32.3 s;
  after 32.1 / 32.5 / 33.4 s. The longest file went from menu (~20-23 s) to alert-dialog
  (~15.6 s), but the wall did not move in the comparable runs: at ~32 s the run is bound by the
  total work over 16 workers, not by one file. Further splits will not shorten it much; less
  work per row (or fewer shared-suite instances) would.
