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
