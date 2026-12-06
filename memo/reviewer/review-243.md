# Review: dev/243 (merged refs tolerate React-18-style callers)

Commits 912e1569, 7097c1da. Verdict: **needs a fix before merge** (one blocking finding; the
rest is minor).

## Runs

- jsdom (both projects): 145 files, 6572 passed, 1 skipped.
- Browser, Chromium + Firefox: drawer, popover, hover-card, navigation-menu: 8 files, 275 passed,
  17 skipped.
- Drawer file alone: Chromium 5/5 green (18 passed), Firefox 2/2 green (16 + 2 skipped).
- Pre-fix sources (master's `merge-props.ts`, `use-merged-refs.ts`, `trigger-ref.ts`) with the new
  tests: 28 of 44 fail. Only `use-merged-refs.ts` reverted: the Avatar/Progress/... sweep row and
  the coverage row fail. Only `trigger-ref.ts` reverted: nothing fails.
- Type-level sweep: deleting `"Popover.Trigger"` from `RENDER_PARTS` fails `tsc` (TS2741). No
  part is a `memo`/`forwardRef` object, so `AcceptsRender` sees every part.

## Blocking

B1. A cleanup that is deferred runs after another instance's setup and undoes it
(`internal/merge-props.ts`, `releaseLater` / `acquire`). The "one microtask late" cost in the
CHANGELOG is not harmless. Coordination is per inner ref, and a remounted part has new inner refs.
So when a Trigger rendered through an old-style ref is remounted while its Root stays (a `key`
change, or a conditional swap of two Triggers), this happens:
mutation phase `old(null)`, which is deferred; layout phase, the new Trigger's real setup; then the
microtask runs the old cleanup. Reproduced in jsdom with `OldStyleRef` and a keyed
`HoverCard.Trigger`:
  - a false "a second HoverCard.Trigger mounted" warning (the same for `Popover.Trigger`), which
    the issue's acceptance explicitly excludes;
  - the old cleanup's unconditional `setTriggerElement(null)` (`hover-card-trigger.tsx:136`)
    clears the Root's `trigger` state. The new Trigger has **0** listeners afterwards (a host `<a>`
    has 9), so the card never opens from it.
  The same class hits any shared-state ref with an unguarded cleanup. One example is
  `useState` setters passed as refs (`setElement` in `multi-select-popup.tsx`, `menu-popup.tsx`),
  whose `() => ref(null)` cleanup lands after the new element. It also covers a part whose inner
  ref changes identity while the element stays: the new ref's setup runs before the old one's
  late cleanup, on the same node, and `registerTrigger`'s cleanup then sees
  `triggerRef.current === element` and clears it. I instrumented `acquire` across the sweep and
  old-style rows and found no such same-node identity change there, but nothing prevents one.
  Suggested fix: keep React's "every detach of the commit before any setup" order. Before
  `acquire` performs a *real* setup (no existing entry), flush all pending releases.
  Re-attaches still cancel (they never reach a real setup). The cost is that a part re-rendering
  in the same commit as a new mount gets one cleanup+setup cycle, which is what React 19 itself
  does for a changed ref. That cannot loop: the follow-up render only re-attaches. A narrower
  variant flushes only pending nodes with `isConnected === false`, but it misses the same-node
  identity case. Add the keyed-swap rows (HoverCard: no warning, listeners on the new Trigger;
  Popover: no warning) to `old-style-ref.test.tsx`. The repro is in the scratchpad
  (`repro-243-swap.test.tsx`).

## Should-fix

S1. A throwing cleanup in `flushPendingReleases` drops the rest of the batch.
`pendingReleases` is swapped out before the loop, so the releases after the throwing one are
lost: their entries keep `deferred > 0` and `count > 0`, their listeners stay attached, and the
`WeakMap` keeps their nodes alive. Run every release and rethrow the first error at the end, as
React does for a commit's cleanups.

S2. Missing lifecycle rows. Nothing pins StrictMode, Activity hide/show, a Suspense re-suspend or
the unmount-in-the-microtask-window under `OldStyleRef`. I checked them by hand (HoverCard,
listener counts match a host `<a>` and no warnings) and they behave, but B1 shows the timing is
where the risk is.

## Nits

N1. `acquire` with several inner refs: if inner ref k throws, refs 0..k-1 stay acquired but
`current` is never set, so nothing ever releases them. Rare (a throwing ref), but it is a leak.

N2. The `registerTrigger` same-element guard (`trigger-ref.ts:22`) has no test: reverting it
fails nothing, because the coalescing in `mergeRefs` makes it unreachable. Either add a unit row
or note that it is defensive.

## Checked and fine

- Microtask ordering within one commit: React detaches in the mutation phase and attaches in the
  layout phase, synchronously, so the flush is always after both. StrictMode's
  attach/detach/attach coalesces. Activity and Suspense hiding release and re-setup correctly.
- Leaks: every `null` queues a flush, which runs even if the tree unmounts in the window.
  Nested merges (`useMergedRefs` inside `useRender`) compose: the outer entry's cleanup is the
  inner merged cleanup. Counts balance across two merged refs on one node.
- The React 19 host path is unchanged in effect: the returned cleanup releases immediately.
  `useMergedRefs` wrapping a single callback only adds a layer. So the Drawer flake cannot come
  from deferred cleanup: the Drawer's tests render host elements, which never take the `null`
  path, and the drawer file was green on every repeat. Treat it as the known gesture-timing
  flake.
- The `mergeRenderRef` pass-through is safe: it only carries the consumer's or the render
  element's own ref on a part with no library ref, so the consumer owns both ends. A library ref
  never goes through it (both multi-ref cases use `mergeRefs`).
- devDependency: `react-router@^8.5.3` dev-only, and the lockfile adds only it plus
  `@remix-run/route-pattern` and `cookie-es`. Its `engines` asks for node `>=22.22`; CI uses 24.
- Docs (RenderPage bullet), conventions 1.4 and the CHANGELOG entry match the code (except the
  claim that late cleanup costs nothing more than timing, see B1).

## Round 2 (9dd6ba15, diffed against 7097c1da)

Verdict: **acceptable**. There are no blocking or should-fix findings, and one nit is left.

### Runs

- My B1 repro (keyed HoverCard.Trigger under `OldStyleRef`) now matches a host `<a>`: 9
  listeners on the new Trigger, and no "second Trigger" warning.
- jsdom: 145 files, 6586 passed, 1 skipped. `pnpm typecheck` and `pnpm lint` are clean.
- Browser tests (drawer, popover, hover-card, navigation-menu and menu) in Chromium and Firefox:
  14 files, 495 passed, 21 skipped. The drawer file alone was green 3/3 in Chromium.
- With the first version's `merge-props.ts`, exactly 7 of the new rows fail (4 unit rows and 3
  in `old-style-ref.test.tsx`). That matches the CHANGELOG's claim.

### Previous findings

- B1: fixed. A real setup flushes every pending release first.
- S1: fixed. `forEachThenThrow` runs the whole batch, then rethrows the first error.
- N1: fixed. A failed attach releases the refs it had already acquired.
- N2: pinned by a unit row in `internal/overlay/trigger-ref.test.tsx`.
- S2: rows added. The Suspense row is weak (see N3).

### Can an early flush reorder anything harmful?

I checked the cases one by one:

- **A release that a later re-attach would have cancelled.** It now runs a cleanup and then a
  setup. Both run in the same layout phase, so the state they set (`setTriggerElement(null)`,
  then the element) is batched and the end state is right. Listeners are removed and then
  re-added. This is what React 19 itself does when a ref changes.
- **Effects that run between the two in the layout phase.** They see the part detached for a
  moment. React shows them the same thing when a ref changes, because it detaches in the
  mutation phase and re-attaches at the part's position in the layout phase. That is not a new
  hazard.
- **One merged ref with several inner refs** (`[A real, B re-attach]` or the reverse). The counts
  come out right in both orders: B either survives with count 1 or is set up again.
- **Nested merges** (`useMergedRefs` inside `useRender`). A flush calls the inner merged cleanup,
  which only releases. Re-entering `acquire` meets an empty queue.
- **Re-entrancy.** A cleanup can only release (`releaseNow`); it never queues or acquires.
  Setters called in the layout phase are batched, not rendered synchronously. So the flush cannot
  recurse.
- **Stale microtasks.** The microtask queued earlier finds an empty queue and returns early.

### Error handling

The error handling is sound:

- The merged cleanup throws synchronously to React after releasing every inner ref, so React
  reports it.
- The microtask flush throws in the microtask, where it is reported as an uncaught error, after
  completing the batch.
- When a setup's flush fails, the setup still runs and the error is re-queued. It belongs to
  another part, so this is the right call.
- The rollback swallows its own errors in favour of the setup's error. Acceptable.

### Nit

N3. **The Suspense row cannot see the detach** (`old-style-ref.test.tsx`, "a Suspense re-suspend
hides and restores the Trigger"). The row compares listener counts, and those stay 9/9/9 for the
host case too. The Root is inside the hidden boundary, so its effects, which own those
listeners, keep running. But the refs *are* detached and re-attached: a consumer `ref={vi.fn()}`
on the Trigger records `node, null, node` for the host `<a>` and for `OldStyleRef` alike (I
checked this by hand). Assert that call sequence against the host's to make the row observe the
ref path. Keeping the row as an equivalence check is fine, so this does not block.
