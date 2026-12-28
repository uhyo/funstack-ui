# #329 step 3: the event path

What is not obvious from the code, for steps 4 and 5.

- **How to see React's scope in a test.** `useOptimistic` set outside a transition logs "An
  optimistic state update occurred outside a transition or action" only when no async scope is
  open. `react-event-path.browser.test.tsx` uses that as an exact detector: it proves that the count
  drops with no gap before the scope ends. A fixed wait for the render made that row flaky; it polls.
- **Set-valued state needs dispatch order.** An item added by a pending save and then removed at
  once came back when the save resolved. `Internal = { value, base, changes }` keeps the order for
  written and resolved changes. `event-path-order.test.tsx` checks 300 random sequences against a
  model.
- **A wrapper must not become async.** Use `chainAction`. `dispatch-paths.test.tsx` has a row per
  action prop (`action-prop-rows.tsx`), which fails when a synchronous action ends up awaited.
- **A refused request on the event path renders nothing**, so native inputs keep what the browser
  wrote. `writes` in the CheckboxGroup and RadioGroup contexts is for that.
- `vitest.setup.ts` resets the count after each test. Without it, an action that a test leaves
  pending puts the next test on the event path.
- When testing by forcing the event path everywhere, check first that the switch reaches the
  project under test: one run "passed" because the variable never arrived.

Measured in the trial app (tag phase1, production build, 3 s requests, action made about 0.3 s after a
save started; time until the result is visible, before and after):

| | Chromium | Firefox |
| --- | --- | --- |
| Sort: header arrow or loading state | 2753 ms, 47 ms | 2752 ms, 58 ms |
| Row menu, Edit details: Drawer open | 2715 ms, 79 ms | 2727 ms, 92 ms |
| Saved view selected | 2775 ms, 63 ms | 2782 ms, 65 ms |

With nothing pending the times did not change. The cost: the sort shows the fallback during the
load, so a tick on a row or a press on Next right after it finds no control. That is no lost
update: the browser fired no `change` event.

Size, minified and gzip, React external: Button 6015 to 6391 bytes, Grid 19865 to 21048 bytes. The
kept request (review, finding 1) is 391 of Grid's and 434 of Toggle's 7937.

Seen, not changed:

- An awaited `Button action` on a `Dialog.Trigger` with a controlled Root holds the open: the open is
  dispatched first, when nothing is counted yet.
- A controlled Menu opened by `ContextTrigger` whose parent adopts late is placed at the trigger.
- A Button whose synchronous `action` starts a navigation during a save shows no `data-pending`: the
  library cannot tell it from an action that is done.

A test that raises the count by hand (`describeOnBothPaths`) cannot show anything that React holds.
That is how the review found that a parent with a router got no feedback. Use a real pending save
(`held-request.test.tsx`) for everything about time.
