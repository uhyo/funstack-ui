# #320 notes (architect)

Design: `design/collection.md` 17.11; decisions, plan and rows in `design/CHANGELOG.md`
("2026-12-15, #320").

Probe: `memo/architect/probes-320/` (`app.jsx`, `client.jsx`, `server.jsx`, `run.mjs`,
`output.txt`). Run from `packages/ui`:

    node ../../memo/architect/probes-320/run.mjs [dev] [--trace] [--chromium] [scenario...]

`dev --trace` patches the development bundle to log React's decisions about the boundary.

Where React decides (react-dom 19.3.1, `react-dom-client.development.js`):

- `propagateContextChanges`: a dehydrated boundary (`fiber.tag === 18`) on the way gets the
  render lanes, as if it read every context.
- `updateDehydratedSuspenseComponent`: `didReceiveUpdate || lanes` leads to
  `getBumpedLaneForHydration` (throws `SelectiveHydrationException` once, to hydrate first at a
  higher priority), then `retrySuspenseComponentWithoutHydrating` when that did not help
  (the content is still suspended). For a transition lane React waits instead.

Open ends:

- With a reader of the changed context before the boundary, a sync change left the boundary
  alone and it failed hydration later (418). Looks like a React inconsistency; if it is worth
  reporting upstream, that is a human task (record in a repo issue first).
- Not probed: whether a store-driven re-render right after a view-transition commit is inside
  the new snapshot (first check of implementation step 2).
- WebKit could not start here; CI covers it.
