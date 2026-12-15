# #319 Tree (dev/tree, 2026-12-15)

- Worktree /home/uhyo/repos/funstack-ui-tree, branch dev/tree from master 9b259841.
- jsdom: a context change above a dehydrated Suspense boundary client-renders it (fallback).
  The Root's state context must stay referentially stable when nothing it carries changes
  (registration of a Row above the boundary). Memoized isSelected/isPending/keyDown wrapper.
- Group mounts/unmounts: enter/exit fire for any transition (controlled parent too); the
  unrelated-update helper got `mountsOnShow`.
- `next` vs `first-child` only differ when an open branch has no child item yet; test needs
  a sibling after it.
- Prod bench: scratchpad prod-bench-tree (esbuild native binary at
  node_modules/.pnpm/esbuild@0.28.2/node_modules/esbuild/bin/esbuild, run directly, not via node;
  entry must live under packages/example/src to resolve @funstack/ui).
- Dev numbers (2,901 items): Chromium arrow 2 ms, pick 54, open 78, close 51; Firefox arrow 5,
  pick 118, open 554, close 81.
- Review fix: hasLabel/hasEmpty/empty/unsettled moved to a per-Root store (TreeChrome) read by
  List and Empty via useSyncExternalStore; any context change at first hydration commit
  client-renders dehydrated boundaries (measured by lead in Chromium + Firefox).
- Status scan selector is now [data-fsui-status] (Listbox too).
- Docs sidebar: new "Collections" group (Listbox, TagGroup, Tree) after Forms.
