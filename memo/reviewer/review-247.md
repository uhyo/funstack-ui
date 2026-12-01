# Review: dev/247 (b0e9e539), nested popup shown after its container (#247)

Reviewed `git diff 5bd9f4c6 b0e9e539`. Verdict: **acceptable with minor fixes**. The mechanism is
small, correct for the cases the issue names, and the new browser test discriminates (all 90
Chromium rows fail with the gate bypassed; I checked by forcing the direct-show branch). No
blocker. Two should-fix items: one latent hole in the gate, one uncovered variant of the very
symptom #247 reports.

## Verified

- `nested-open-on-mount.browser.test.tsx`: 90/90 Chromium, 90/90 Firefox. WebKit not runnable on
  this machine (host deps); CI must confirm.
- jsdom `layer-gate.test.tsx` 6/6. Typecheck, lint (design refs, layering), format clean. Full
  Chromium browser suite: one failure in the Drawer touch-drag row (#232), which passes on
  rerun (gesture timing under load, unrelated). Full jsdom: only `directives.test.ts` fails
  because `dist/` was not built in the scratch worktree (unrelated).
- Probes (scratch tests, not committed), all Chromium + Firefox where noted:
  - StrictMode, Dialog > Combobox both `defaultOpen`: shown, no callback (the double effect
    queues, cancels, re-queues; the flush runs the live entry).
  - Close and reopen a controlled container in one task (`flushSync` x2, the container
    `awaitingClose` when the inner queues): the inner is shown once the close event re-renders
    the container. Dialog and Popover containers.
  - Outside click on an open Popover > Popover stack, both controlled and refusing: both
    re-shown, one callback each (the container's refused re-show flushes the inner's).
  - Inline consumer `ref` on an open container while a parent update opens the inner: shown
    directly (the merged ref is stable; no detach in that commit).
  - Dialog initial focus vs a nested Menu `defaultOpen`: see N1.

## Should-fix

### S1. The gate reads the container's `popupRef`, which is null during a Suspense reveal; the queued show then depends on an unrelated re-render

`layer-gate.ts:40` (`isShown` reads `popupRef.current`) with `use-apply-open-state.ts:89` and
`:95-99`. On a Suspense reveal React re-runs layout effects children first and re-attaches a host
ref after its children's effects. The container's `setElement` detach nulled `popupRef`, so a nested
apply effect that runs in the reveal commit sees `outer.isShown() === false` even though the
container `<dialog>` / popover is still open, and queues. The container's own apply effect then
finds itself shown and never calls `showNow`, so nothing flushes the queue.

Scenario (instrumented, Chromium): `<Suspense>` around an open `Dialog` or `Popover` container
(`defaultOpen`); an urgent update suspends a sibling inside it (fallback shown, content hidden);
while hidden, the inner `Popover`/`Dialog` (modal or not) gets `open={true}`, or a new
`defaultOpen` Combobox/Popover mounts; then the data resolves. Log: `QUEUED inner` in the reveal
commit, the container shows nothing, then `CANCEL inner` / direct show in a *following* render of
the inner Popup. In every variant I tried (8) such a render came and the popup ended up shown, but
I could not identify what causes it, and nothing in the gate guarantees it. The apply effect's own
doc says "Do not rely on an unrelated render to re-apply state". Without that render the popup stays
hidden while committed `open` is `true` (Trigger `data-open` set, the Combobox Input's
`aria-expanded` mirror false): the "stuck closed, reported open" state.

Fix (cheap, closes the class): flush the gate at the end of *every* run of the container's apply
effect, not only after its own show. `flush()` is already a no-op when the container is hidden or
the queue is empty, and the effect runs in the reveal commit after the ref is attached. Alternatively,
have the queued branch check the container's element through a value that survives the detach.
Add a Suspense-reveal row to the browser test either way.

### S2. Uncovered variant of the same symptom: `keepMounted` Dialog reopened with a nested popup still open

Not a regression; the gate's path is never reached because the inner is still `:popover-open`.
But it is #247's symptom exactly, and the changelog's "Not covered" list omits it.

Scenario (Chromium and Firefox): controlled `Dialog.Root` with `<Dialog.Popup keepMounted>`
containing `<Popover.Root defaultOpen onOpenChange={spy}>`. Set the dialog's `open` to false:
`close()` does not hide popovers, so the inner stays `:popover-open` inside the closed dialog (and
the hidden `<Activity>`), with no callback. Set `open` back to true: `showModal()` runs "hide all
popovers until", the inner closes, and `spy(false, { reason: "dismiss" })` is called. The user
did not dismiss anything. (Popover container with `keepMounted`: `hidePopover()` closes the
inner at close time and reports `dismiss` then. That is the documented stack behaviour, so it is
less surprising.)

Also, between the close and the reopen there is an invisible open `auto` popover on the stack,
which the next outside click dismisses, reporting `dismiss`.

Ask: either cover it (when the container is about to show, re-queue nested popups that are shown
but whose container is hidden; or hide them with the library-hide marker when the
dialog closes and let the gate re-show them on reopen), or at least list it under "Not covered" in
the CHANGELOG entry and file a follow-up issue.

## Nits

### N1. The focus outcome changes and is neither documented nor tested

Dialog with `initialFocus="#name"` containing `<Menu.Root defaultOpen>`: focus ends on the Menu's
first item, not `#name`, because the Menu's show now runs after `showModal()`. That is reasonable
(the topmost layer takes focus, as for a Menu opened later), and AlertDialog's default Cancel focus
is overridden the same way. Combobox keeps focus in its input, which is fine. Say in dialog.md 2.5 /
popover.md 2.5 "after the enclosing layer" that the nested popup's initial focus wins, and pin it with a
row (Dialog > Menu `defaultOpen`: `document.activeElement` is the first item).

### N2. The gate captures the first render's `isShown`

`use-apply-open-state.ts:66`: `useState(() => createLayerGate(popupRef, isShown))` freezes the
driver from the first render. Both drivers today are render-independent (`isPopoverOpen`, the inline
`(element) => element.open` in `dialog-popup.tsx`), so nothing is wrong now. State that requirement on
`ApplyOpenStateOptions.isShown`, or read it through a latest-ref, so that a future driver that
depends on props (for example `modal`) does not go stale without anyone noticing.

### N3. Test gaps

- `layer-gate.test.tsx`'s `createLayerGate` rows are thin. Nothing tests cancellation through
  the real hook: the inner closes or unmounts while queued, then the container shows, and the inner
  must stay hidden. The S1 Suspense setup is a natural way to make the queue observable.
- No StrictMode row (my probe passes; worth pinning, since the double-effect queue/cancel/re-queue
  is exactly what the cleanup handles).
- `nested-open-on-mount.browser.test.tsx` only checks the Combobox and MultiSelect rows'
  `aria-expanded`; the other parts check only `:popover-open`. Checking the Trigger's `data-open`
  (or `aria-expanded` where rendered) in `expectBothOpen` would catch a state/DOM split.
- `flushFor(50)` before the negative assertion is a fixed wait. It is acceptable because the
  `toggle` is one task later and the assertion is a "no callback" check, but on a loaded Firefox
  runner it can pass vacuously if the task is late. A `settle`-style wait for two tasks would be
  more honest.

### N4. Docs nit

popover.md 2.5's new bullet says the queued show "re-checks that the popup is still connected,
hidden and not `awaitingClose`". It does not re-check committed state. That is correct, because a
state change re-runs the effect and cancels the entry, but say so explicitly, since that is the
invariant the cancel relies on.

## Checked and fine

- Cancellation: an entry is cancelled by the next effect run's cleanup, by unmount, and by a
  `keepMounted` container hiding (Activity disconnects layout effects). At most one entry per
  Popup.
- Three-level chains: the inner `showNow` flushes its own gate, and the jsdom row pins the order.
- JS-free: a JS-free Popup provides `null` (it resets the context, so a library popup inside a
  JS-free popup inside a library popup does not wait for the outer one; acceptable, since the
  middle one's show is the browser's).
- The container refusing (controlled `open={false}`, Trigger clicked): content never renders,
  nothing queues.
- No leak: the queue holds closures only while the nested effect is mounted.
- There is no observable `aria-expanded` / `data-open` split in the normal path: the deferral
  happens inside one layout phase, before paint and before any event.
- The changelog claim "every row fails with the fix disabled" is confirmed for Chromium.
