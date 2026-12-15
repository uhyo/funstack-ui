# #320 collection state by subscription (dev/320, 2026-12-15/16)

- Worktree /home/uhyo/repos/funstack-ui-320, branch dev/320.
- React 19.3.1 facts measured (pure-React probes, jsdom real scheduler + Chromium/Firefox):
  - urgent context change / sync re-render of the <Suspense> creator reaching a dehydrated
    boundary -> client render with fallback.
  - transition or deferred context change reaching it -> no fallback, but the WHOLE transition
    is held until the boundary hydrates (not just a deferred pass).
  - useSyncExternalStore updates in other components don't reach it.
  - React holds a dehydrated boundary's hydration while an async action is in flight.
  - Under RTL act, a transition held on a dehydrated boundary never resumes: use
    `withRealScheduler` + `nativeClick` (src/__tests__/late-hydration.tsx).
  - A store-driven render after a transition commit is a separate sync commit, after the VT
    capture (so state only in the store misses consumer per-item VTs).
- Design path: pure store (b506c927) -> architect's useDeferredValue snapshot in context (failed:
  deferred pass started a VT for TagGroup optimistic removal, rendered all items) -> settled
  snapshot: epoch moved by startTransition inside the action (settleAfter wrapper) +
  useDeferredValue(committed) key for controlled values replaced in a transition.
- Perf trap: several useSyncExternalStore per item with inline selectors doubled the
  action-end cost at 3,000 items (new getSnapshot -> effect + consistency check per hook in
  transition renders). Fix: one read per item, module-level selector + key, packed bits.
- value-action-suite "post-await rule (controlled parent)": records DOM in a microtask, because
  items update one sync commit after the Root's commit (never painted in between).
- Chromium (one engine at least) starts a VT for an urgent-path pick when each Option is wrapped
  in a consumer <ViewTransition>; same on master. Not investigated further.
- Bench: scratchpad bench320 (entries must be copied under packages/example/src to resolve
  @funstack/ui; run scripts copied into packages/ui to resolve playwright; delete after).
