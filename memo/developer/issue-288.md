# #288 v1: the event log (`EventLogProvider`)

Branch `dev/288` (from `docs/288` eda69ef5). Rules: conventions 16; plan: `memo/architect/288-plan.md`.

## Where it hooks in

- Everything goes through `internal/overlay/use-overlay-root.ts`: `send` (request, right after the
  details are built, before generation / onDispatch / dispatch) and `notifyClosed` (fact, after
  `adoptFact(false)`, right before `onOpenChange`). All nine owners call one of these two; no
  owner-specific emit was needed. Checked bypasses: Dialog's close wrapper goes through `send`;
  the `factOnly` (3.9.14) close goes through `notifyClosed` only, so one fact; its dropped open
  returns before `send` builds anything, so no entry. Combobox / MultiSelect value hooks do not
  touch the overlay hook, so no value entries.
- Component name: `part.slice(0, part.indexOf("."))` of the hook's `part` option. All Roots pass
  `"<Namespace>.Root"` (NavigationMenu passes `"NavigationMenu.Item"`); AlertDialog / Drawer pass
  their own namespace through `dialog-root.tsx`'s `${namespace}.Root`.
- The context node lives in `internal/action/event-log.ts`, not a flat module as the plan said:
  flat modules cannot import `action/` (9.1) and the emitter reuses `callUrgentHandler`.

## Tests

- Shared suite: `__tests__/overlay-event-log-suite.tsx`, called at the end of
  `describeOverlayOpenState` (8 owners; HoverCard is not on the shared suite, its rows are in
  `hover-card.test.tsx`). The harness got a `log` prop that wraps the Root in a provider.
- `event-log/event-log-provider.test.tsx`, `event-log/event-log-owners.test.tsx`,
  `event-log/event-log.browser.test.tsx`.
- WebKit cannot launch locally here (browserType.launch error); Chromium + Firefox locally, all
  three in CI.

## Flake found on the way

`select.test.tsx` failed once in a full `pnpm test:run` (passed in `test:jsdom` alone):
`takeSelectedContentWarning` expected React's once-per-graph `<selectedcontent>` warning on the
first warm-up of a worker's graph, but other files render a Select.Value without the warm-up
(render-sweep, part-references, field rows). New files changed the worker's file order. The
warm-up now accepts the warning or nothing on its first call.

## Avoid

- `git stash` is shared across worktrees (refs/stash). Don't use it in a worktree others share.
