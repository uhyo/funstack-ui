# #319 step 1: collection base + Listbox (dev/319)

Worktree /home/uhyo/repos/funstack-ui-319, branch dev/319 (push branch only, not master).

## Done
- internal/collection/: use-collection-registry.ts, use-real-focus.ts, list-navigation.ts,
  range-selection.ts; layer added to scripts/check-internal-layers.mjs.
- listbox/: root (single via useControllableAction, multiple via useMultipleSelection),
  label (div), list (validity element, Field control), option, group/grouplabel/status/empty,
  keyboard factory.
- Shared tweaks: useFormOwnerEvent falls back to closest("form"); Field.Label click focuses a
  role=listbox control; focusTargetOf returns a listbox control.
- Sweeps updated: render-sweep (render + unavailable rows), directives, action-naming.

## Findings
- React suppresses its event dispatch during commit (mutation phase): focus moved in a layout
  cleanup does not reach React onFocus. Use native listeners.
- Layout cleanups of a deleted subtree run before removeChild; parent function component first,
  host ref detach next, then children. Container ref null => skip repair on whole unmount.
- jsdom here: a committed Suspense fallback never reveals after resolve (even plain Suspense);
  use prop swaps in jsdom, real Suspense in browser tests.
- Mutation: base-before vs base-after toggle is unobservable (anchor always in range).

## Mutations (jsdom)
- repair off: 4 fail; anchor not set by toggle: 1 fail (after adding the "anchor is last
  toggle" row); entry ignores memory: 1 fail; entry ignores selected: 5 fail; no tabindex -1:
  1 fail.

## Later (2026-12-13)
- Empty moved after the List (axe aria-required-children on a non-busy List); dev warning inside.
- Option split into a context subscriber + memo view (17.8). 3,000 options, dev React, toggle:
  local Chromium ~40-60 ms, Firefox ~700-800 ms (bare 3,000-consumer context change ~350 ms
  in Firefox dev); CI run 48998464141: chromium 36 ms, firefox 239 ms, webkit 34 ms; arrow 2-4 ms.
- Suspense in jsdom: render inside `await act(async () => ...)`; a sync act schedules no retry.
- CI 48998464141 green on all engines at 3cb0e265.

## Review rework (2026-12-13)
- react-dom restores focus to the pre-commit focused element after mutations when it is still
  connected (restoreSelection): a value change on the same element never needed our refocus.
- Repair now: item -> container in cleanup, nearest survivor in the tick re-render.
- Production 3,000 options (esbuild + Playwright, scratchpad prod-bench): toggle Chromium
  ~4-5 ms, Firefox ~9-14 ms; arrow 1-3 ms.
- Validate without `required` has no validity slot (same as MultiSelect): Field validate on a
  Listbox only blocks with required.
