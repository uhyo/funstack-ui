# #319 Grid (dev/grid, 2026-12-16)

- Worktree /home/uhyo/repos/funstack-ui-grid, branch dev/grid (rebased on master after the
  acceptance commit; pushed with --force-with-lease).
- WebKit focus-guard probe: plain DOM, passed on CI run 49699653330 (all three engines); the
  probe file is gone, the Grid's own browser rows replace it.
- Focus: use-grid-focus.ts (internal/collection) wraps the registry: head rows + ordered() body
  rows + foot rows; cells are (row element, column index) from `row.cells` and spans.
  Cell repair: cellRef cleanup moves focus to the table, a layout effect refocuses.
- jsdom: a Suspense test inside a sync `act` never retried; use `await act(async () => render)`
  and a tracked promise (status set before resolve).
- VT: a `<ViewTransition>` keyed per Row wrapping the `<tr>` animates in Chromium and Firefox
  (tr captured fine, border-collapse too). The consumer's setSort after an await must be in
  startTransition or the reorder is urgent (no VT): the first browser run missed that.
- Firefox: a scroll container is a Tab stop; give the scroller tabIndex=-1 in tests that Tab in.
- Chromium AX: a one-row table with no th is a LayoutTable; give the static test a header.
- Prod bench: scratchpad prod-bench-grid (entry.tsx copied under packages/example/src to
  resolve @funstack/ui, esbuild native binary, run.mjs/prof.mjs copied under packages/ui to
  resolve playwright). Numbers in the CHANGELOG entry "Grid, implementation notes".
  The first arrow after mount pays a compareDocumentPosition sort of 3,000 sibling tr (20 ms
  Chromium); a warm pick is propagateContextChanges through ~33k fibers (#320 cost x10 cells).
  Mount ~6x a plain table. Possible follow-ups.
- Dev-mode browser row (3,000x10): Chromium mount 957 ms, arrow 5, pick 108, two sorts 2,254;
  Firefox mount 5,600, arrow 6, pick 458, two sorts 14,000 (test timeout 90 s).
