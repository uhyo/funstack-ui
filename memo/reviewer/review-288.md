# Review: dev/288, EventLogProvider (#288 v1)

Branch `dev/288` at 0f3e22ad (same as `docs/288`). Reviewed 2026-12-06 in a detached worktree.

## Verdict: FIX FIRST (small; the code is correct, no rework)

Two test gaps on rules the lead asked about (scope, "outside any transition") let a wrong
implementation pass, and the docs page contradicts itself on "one entry". Each fix is a few lines.

## Runs

- `pnpm test:jsdom` (after `pnpm --filter @funstack/ui build`): 178 files, 7932 passed, 1 skipped.
- Browser, `FUNSTACK_BROWSERS=chromium,firefox`: `not-held.browser.test.tsx`,
  `event-log.browser.test.tsx`, `popover.browser.test.tsx`: 6 files, 269 passed, 15 skipped
  (engine-gated rows), exit 0.

## Code vs conventions 16

One chokepoint, `internal/overlay/use-overlay-root.ts`: `send` (the request, line 436, before
`onDispatch` / `dispatch`) and `notifyClosed` (the fact, line 499, before `onOpenChange`).
`dispatch` and `adoptFact` are not exported from the hook, so no owner can bypass them; all
nine owners (Popover, Menu incl. submenu and ContextTrigger, Combobox, MultiSelect, Dialog,
AlertDialog, Drawer via `${namespace}.Root`, HoverCard, NavigationMenu.Item) go through it.
`component` = the part's namespace; checked per owner by the shared suite (`config.name`) and
the owners test (submenu, context menu = "Menu").

- Dropped requests (intended, disabled, 3.9.14 open) return before `send`: no entry.
- 3.9.14 close: `requestClose` hides without `send`; the `toggle`/`close` fact reaches
  `notifyClosed` once: one `"fact"`, reason `"activate"`. No double report.
- Overtaken close (3.9.5): request then fact, as 16.5 says.
- JS-free: `requestOpen`/`requestClose`/`notifyClosed` return on `!isLibrary`. SSR: no effects.
- Provider never touches the owner's mode or action: `use(EventLogContext)` is read only into
  `callbacks`, not into `useControllableAction` or the mode decision.
- `emitEventLog` builds the entry lazily (only once a handler exists), one object shared by all
  providers, `scope` = the innermost node's frozen array, errors through `callUrgentHandler`.
- Provider: context value memoised on parent, parentScope, id, handler ref; `onEvent` via
  `useLatest` (initial ref value set at mount, so the hydration mount-effect entry is heard).
- Close parts call `requestClose` outside their own transition scope (use-overlay-close.ts), so
  `onEvent` runs outside a transition on that path too.

## Mutations (jsdom; overlay dirs + event-log + action-naming, 2928 tests)

| # | Mutation | Result |
|---|---|---|
| M1 | drop request emit | 154 fail |
| M2 | drop fact emit | 69 fail |
| M3 | add a request emit on the 3.9.14 close (double report) | 12 fail ("no double report") |
| M4 | request emitted as `"fact"` | 110 fail |
| M5 | `value: !next` | 110 fail |
| M6 | fact reason forced to `"dismiss"` | 12 fail |
| M7 | `component` = full part name | 14 fail |
| M8 | deliver `onEvent` in a microtask | 33 fail (order rows) |
| M9 | outermost-first bubbling | 1 fail |
| **M10** | **`scope: current.scope` (listener's scope, not the owner's)** | **survives** |
| M11 | scope order reversed | 1 fail |
| M12 | new entry object per provider | 1 fail |
| M13 | no `useMemo` on the node | 1 fail (re-render row) |
| M14 | provider gives the owner a no-op action (mode/path change) | 12 fail (zero-delay rows, all 8 suite owners) |
| **M15** | **call `onEvent` inside `startTransition`** | **survives** |
| M16 | emit before the `intended()` drop check | 121 fail |
| M17 | call `onEvent` without `callUrgentHandler` | 9 fail |
| M18 | fact emitted only with `onOpenChange` | 8 fail |
| M19 | id ignored on an id-only provider | 1 fail |

## Findings

1. **Medium (test). The documented main use of `scope` is unpinned.**
   `packages/ui/src/event-log/event-log-provider.test.tsx:69` has a listener on the innermost
   provider, so the entry is built at the owner's node either way; `:87` (listener outside,
   `id="row:1"` innermost) asserts only frozen + shared identity, which the empty `EMPTY` array
   also satisfies. M10 (taking `scope` from the listening provider) passes everything, and it
   would give `scope: []` for the 16.3 example (`<P onEvent><P id="orders"><P key id="row:…">`).
   Fix: in the `:87` row also `expect(scopes[0]).toEqual(["row:1"])` (verified: passes on the
   branch, fails under M10).

2. **Minor (test). "Outside any transition (a `setState` in it is urgent)" (16.1, docs props
   table) is unpinned.** M15 survives. Fix: a row with an unrelated `startTransition` pending,
   `onEvent={() => setN(n => n + 1)}`, open the popover, expect the count rendered before the
   unrelated action settles (verified: passes on the branch, fails under M15).

3. **Minor (docs). `packages/docs/src/pages/EventLogPage.tsx:111`** "One entry per change. A
   close is a request or a fact, never both." contradicts `:148` ("A part's close that a
   dismissal overtakes is two entries, a request and then a fact") and 16.2 item 2, which says
   one entry per call. Given #282's history this is the sentence a reader will check. Suggest
   "One entry per call: a close the library asks for is a request, one the browser performed
   is a fact, and the 3.9.14 close is one fact. Only a part's close a dismissal overtakes is
   two entries, because two calls were made."

4. **Nit.** `use-overlay-root.ts:373` `part.slice(0, part.indexOf("."))` would cut the last
   character of a part name without a dot (`indexOf` -1). Every current part has one; a dev
   assertion or `part.split(".")[0]` would make it robust.

5. **Nit.** `packages/docs/src/examples/EventLogRows.tsx:50` `key={entries.length - i}`:
   once the list is capped at 6 the keys are positional (6..1 every time). Harmless for a log
   of `<code>` text; a counter id per entry would be cleaner.

## Checked and fine

- Entry shape: exactly six keys, JSON round-trip, no event (shared suite, first row).
- `reportError` for throw and rejection, the next provider still called.
- id-only / new-`onEvent` re-renders nothing (render counter); changed `id` re-renders.
- SSR (`renderToString` with `defaultOpen`) and JS-free Popover/Dialog log nothing.
- HoverCard (not on the shared suite) has its own rows: order request/action/fact/handler,
  cancelled delay logs nothing; real hover in the browser file.
- Docs page, recipe (batching via `sendBeacon`, guarded module-scope listeners), ActionProps
  cross-link, `ACTION_WAITS`, SKILL.md item 3 and the exports line match section 16.
- `select.tsx` warm-up relaxation is narrow (at most one call, only the known warning).
