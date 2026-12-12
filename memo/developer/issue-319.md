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
