# #241: a Tab names its Panel only while the Panel is mounted

Design: conventions 1.1.1 "Tabs `aria-controls`", tabs.md decision 1 / anatomy / 6 / 9.1,
internal-hooks.md, CHANGELOG "2026-11-30, #241".

## Implementation

- `internal/use-part-presence.ts`: `useKeyedPartPresence()` -> `{ has, register }`. Counts per key
  in a ref Map; state is `"every-key"` until the owner's first commit (its own layout effect),
  then a `Set`. A `scheduledRef` holds the last set handed to `setPresent`, so only a change of
  the set schedules. `has` is memoised on the state (identity changes only with the set).
- Note: the first commit always moves `"every-key"` -> a concrete set, so a client mount always
  gets one settling render, even when every Tab has a mounted Panel (until-found). The design's
  cost line says "when any Panel is unmounted"; avoiding it would need `has` to record which
  keys were asked during render. Not worth it: the render is Tabs only.
- `TabsPanelPresenceContext` (`(value) => boolean`) read by `Tabs.Tab` only; `registerPanel`
  goes in `TabsContext` (stable, so it adds no context change).
- `PanelElement` registers from `useLayoutEffect`; every keepMounted mode renders through it.
- `Tabs.Tab` spreads `aria-controls` only when `has(value)`; the key is omitted otherwise.

## Tests

- `internal/use-part-presence.test.tsx` (new): keyed hook unit rows.
- `tabs.test.tsx`: roles row now asserts unselected tabs have no `aria-controls`; `panelOf`
  derives the panel id from the tab id.
- `part-references.test.tsx`: Tabs section (14 rows). 13 fail with the old always-on
  `aria-controls`; the until-found row passes either way (expected).
- `tabs.browser.test.tsx`: axe settled / pending / after, and `Panel transition` at `ready`.
  Both leave the act environment (the VT commit runs the settling setState outside act). The
  existing "committed switch passes fsui-tabs" row now also calls `leaveActEnvironment()`: the
  presence settle in the VT commit logged "update to TabsRoot not wrapped in act".
- CSP default-mode snapshots unchanged (server HTML has every tab's aria-controls).
- csp-strict browser row logs "Detected multiple renderers concurrently rendering the same
  context provider" 118 times on master, 120 with the new provider: pre-existing noise.

## Review follow-up (review/241)

- S1: presence moved into `TabsPanelPresence` (tabs-root.tsx), around the Root's element;
  `register` via `TabsPanelRegisterContext`. Render-count rows (element / function children)
  in part-references; the function row failed before (mount ["a","a"]).
- N2: a functional updater comparing with current state does NOT work: React's eager state
  computes the updater at call time (counts mid-commit), so the first of two updates sees `{}`.
  Instead `has` is memoised on a content signature (sorted JSON of the keys).
- N1: CHANGELOG entry "2026-11-30, #241: implementation notes (`review/241`)".
- N4: Activity-around-Tabs row added.

- WebKit could not launch locally (missing host libraries); Chromium and Firefox run.
