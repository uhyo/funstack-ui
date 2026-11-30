# Issue #243: internal refs and React-18-style ref mergers

Branch `dev/243`. Dogfood run 6, F1.

## Root cause (confirmed)

- react-router 8.5.3 `Link` (`lib/dom/lib.js`): `ref: mergeRefs(forwardedRef, prefetchRef)`.
  `mergeRefs` (`lib/dom/ssr/components.js`) returns `(value) => refs.forEach(...)`: a new function
  every render, no cleanup. So React detaches it with `null` and attaches it again on every commit.
- Our merged ref (`mergeRefs` in `internal/merge-props.ts`) forwarded `null` to every inner ref,
  and the library's cleanup-style callbacks dereference the node. The cleanups the merged ref
  returned were dropped by the caller, so every re-attach also ran setup again (listeners added
  again, `registerTrigger` saw its own earlier element: false "second Trigger" warnings).
- Much wider than the three reported parts: before the fix 16 of the 19 sweep rows failed
  (Button crashed on `compareDocumentPosition`, Avatar.Image on `addEventListener`, ...).
- `Avatar.Image` was a second path: `useMergedRefs` returned a single callback ref unwrapped, and
  it went into `renderElement` directly.

## Mechanism

`mergeRefs` now tracks, per inner ref, a `Map<node, {count, deferred, cleanup}>` (WeakMap keyed
by the ref). Merged callback:
- `node` already attached by this merged ref: no-op (returns the same cleanup);
- `null`: `releaseLater` (deferred count, one shared microtask flush);
- new node: acquire. Same node already attached (possibly with a pending release) only bumps
  the count (the flush then decrements it). A *real* setup (no entry) first flushes ALL pending
  releases (review B1: keyed remount under the same Root — old cleanup ran after the new
  setup and cleared `setTriggerElement`, false "second Trigger"). Per-ref flush removed.
- returned cleanup (React 19 path): release at once.
- Errors: flush and merged cleanup run everything, rethrow first; a setup's flush rethrows in a
  microtask; a throwing inner ref releases the earlier ones (review S1, N1).
- Review S2 lifecycle rows (StrictMode, Activity, Suspense re-suspend, unmount in the window)
  pass; Suspense in jsdom keeps listener counts at 9/9/9 for host and old-style alike, so that
  row compares with the host rather than asserting a detach.

Why not a synchronous detach and re-attach: every setup would run on every render, and some set
state (HoverCard `setTriggerElement`), which risks render loops.

`useMergedRefs` wraps a single callback ref too (an object ref still passes through).
`registerTrigger` skips the warning when the element is the one already registered.

## Audit

- Every part with `render` goes through `useRender` (memoised `mergeRefs`) or, for directive-free
  parts, `renderElement` with `mergeRenderRef` (no library ref) or `useMergedRefs`
  (`Avatar.Image`, the only direct `renderElement` caller with a library ref).
- Direct `ref={...}` in JSX: hidden inputs (`hidden-values.tsx`, `combobox-root`,
  `number-field-input`, `multi-select-trigger`, `slider-thumb`) and the Toast anchor `<div>`; all
  host elements, where React 19 honours the cleanup. Safe.
- `mergeRenderRef` single pass-through: a consumer or element ref on a part with no library ref;
  left as is (wrapping unmemoised would re-attach the consumer's ref on every render).
- `mergeProps`' `ref` layer uses `mergeRefs` too, so it gets the same behaviour.

## Tests

- `src/__tests__/old-style-ref.tsx`: `OldStyleRef` (faithful fake), `trackListeners`.
- `src/__tests__/old-style-ref.test.tsx`: targeted rows + real react-router `Link` row
  (react-router added as devDependency of packages/ui).
- `src/__tests__/render-sweep.test.tsx` + `render-parts.ts`: every part with `render`, typed
  list from the exports, coverage row.
- `internal/merge-props.test.ts`: transition rows.

Not done: TanStack Router / Next `Link` rows (would need more devDependencies).

Repro: copy of the dogfood app in the scratchpad, `chrome.tsx` switched back from `AppLink` to the
real `Link`, fixed `dist` copied in: no page error, no false warning; NavigationMenu, HoverCard
mention hover, Popover Trigger all work.
