# #319 step 3: TagGroup (dev/tag-group)

- Design: design/components/tag-group.md; implementation notes in the CHANGELOG entry
  "2026-12-13, #319: TagGroup, implementation notes".
- React 19.3 renders useOptimistic updates in SyncLane (dispatchOptimisticSetState, lane 2): the
  optimistic hide never starts a view transition. A consumer <ViewTransition> around the Tag
  animates the return after a rejection and app-side drops. So the Tag `transition` prop went.
- jsdom: never use `new Promise(() => {})` as an action in tests. React entangles pending async
  actions globally (shared module graph, isolate:false), so one never-settling action keeps the
  later tests' rollbacks from committing. Use `deferred()`; the setup settles them.
- Overlap: a rejected tag returns only when every overlapping removal settled (entanglement).
- Server HTML keeps aria-labelledby without a Label (part presence assumed until first commit,
  conventions 1.1.1); hydration removes it.
- VT browser rows: React clears view-transition-name after the start; record names with a
  MutationObserver on `style`.
- Mutation checks: see the CHANGELOG entry.
- Follow-ups: Empty does not describe the List (no aria-describedby); SyncLane optimistic = no
  exit animation (could be raised with React by a human).
- Review fixes: 17.9 scan now only on a hydrating mount and only for content inside a server
  Suspense boundary (comment markers `$`/`/$`) with no registered item. Residue: a boundary
  whose server HTML holds only consumer `<li>`s and no tag stays unsettled (no DOM signal that
  it hydrated; React's `__reactFiber$` key would tell, but it is internal).
