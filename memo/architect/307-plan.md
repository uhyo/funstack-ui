# #307: a popover show the platform blocks is made a task later (plan for the developer)

Rules: conventions 3.9.2.3 (new, `design/overlay-open-state.md`), 3.9.2.1 ("What it means for a
handler"), `popover.md` 2.5, `nested-popups.md` 3, `toast.md` 4.1, `tooltip.md` (the JS path's
"Open means"). Changelog entry "2026-12-09, #307". Probes and a working prototype:
`memo/architect/probes-307/` (`output.txt`, `prototype.diff`, the probe files as `.txt`;
Chromium and Firefox, WebKit cannot start on this machine). Inputs:
`memo/reviewer/review-304.md` F1, `memo/developer/issue-304.md`,
`memo/platform-researcher/upstream-303-304.md`.

## The issue is wider than its title, and not contrived

The issue describes one path (a parent's step out, then a reveal). The cause is general: **any
`showPopover()` the library makes in a commit that lands inside another popover's hide throws**.
Since #295 a fact is told at the closing `beforetoggle`, so `onOpenChange(false)` runs inside the
browser's hide, and the state it sets commits there too (`beforetoggle` is a discrete event for
React: `window.event` is still set in the microtask checkpoint after the listener, so the update
is synchronous). Measured on master, outside `act` as well (`probes-307/output.txt`):

| Consumer code in a Popover's `onOpenChange(false)` | master, Chromium and Firefox (click outside) |
| --- | --- |
| `setConfirm(true)` with `{confirm && <Popover.Root defaultOpen>…}` (or `open`) | `InvalidStateError` from the layout effect; no error boundary: **the whole root unmounts** |
| `toast({ title: "Closed" })` | no error (the Viewport's `catch` swallows it) and **the toast never appears**: the region stays `display: none` while the toast's timer runs |
| hide an `<Activity>` around the parent, reveal in a microtask (#307 as filed) | `InvalidStateError` (the reviewer's matrix B, 9 of 12 flash rows) |
| `setOtherOpen(true)` on a mounted, controlled Popover | fine: the Popup follows the deferred value, which commits in a later task |
| mount a `Dialog` open (`defaultOpen`), modal or not | no error, the dialog shows; but see "Related finding" |

So I recommend fixing it, and at normal priority: the first two rows are ordinary code.

## Decision: catch at the call, retry through a commit a task later

`tryShowPopover(element, options): boolean` (new, `internal/overlay/popover-show.ts`,
directive-free, DOM helper layer next to `popover-open.ts`): calls `showPopover`, returns
`false` when it threw `InvalidStateError` and the element is connected, has `popover`, is hidden
and is not an open `<dialog>`; rethrows anything else. All three library call sites use it.

Why not a document-level "a hide is running" record (the reviewer's first option):

| | Record (set at a closing `beforetoggle`, cleared in a task) | Catch at the call |
| --- | --- | --- |
| Knows a hide is running | Only hides whose `beforetoggle` it hears: needs a document capture listener for popovers that are not the library's | Exact: the browser says so |
| Knows when it ends | No event at the end of a hide. "Next task" is late for a script hide, which ends when `hidePopover()` returns: Menu's move (`reshow`: hide then show in one call) and the toast re-raise would have to be exempted by bracketing the library's own calls, and a consumer's `el.hidePopover()` followed by a synchronous library show would be deferred for nothing | Not needed |
| A show inside another popover's *show* (`showing popover`, an opening `beforetoggle` listener) | Not covered without a second record | Covered: the same throw |
| Engine differences (Chromium's check order, the Playwright Firefox key artefact, an older Safari without the throw) | The record defers where the engine would have allowed the show | Follows the engine: no throw, no deferral |
| State | Module or per-document, shared by every popup | None shared; one timer per Popup |

The retry is a commit, not a replayed call: the apply effect is the one place that decides a
show (settled, `awaitingClose`, the enclosing layer shown or queued on it, quiet or not), and it
decides again a task later from whatever is committed then. A direct re-call would need its own
copy of those conditions (the `rejoin` closure is close, but assumes the layer was just shown).

## Changes

1. `internal/overlay/popover-show.ts`: `tryShowPopover` as above. Add it to the `internal/`
   listing of `design/internal-hooks.md` in the same commit (the design lint refuses a file name
   that does not exist yet, so I left the listing alone).
2. `use-apply-open-state.ts`: the driver's `show` returns `boolean | void`; `showNow` returns
   right after a `false` (no `gate.shown()`, no `flush`, no `rejoinNested`). `stepOutNested(true)`
   has run by then: harmless, those popups are returning and come back with the show that
   succeeds.
3. `use-popover-popup.ts` `showPopup`: returns `false` for a blocked show. Then: put
   `quietNextShow` back when this call took it (`flags.markQuiet()`), and arm one timer
   (`setTimeout(…, 0)`, a ref; cleared when it fires) that calls a `commitBlockedShow` reducer
   when the Popup is still mounted (`useMountedRef`, moved up). Count blocked shows in a row
   (a ref, reset by a show that returns `true` and by a commit with committed `false`); the
   third is rethrown (3.9.2.3: a `showPopover()` that always fails must not loop).
   `shownSource` may stay written (the next show writes it again). `reshow` needs nothing: its
   show half goes through `showPopup`, and the commit shows the popup the hide half hid
   (`flags.endClose()` already runs after it).
4. `toast-viewport.tsx`: both `region.showPopover()` calls go through `tryShowPopover`; blocked,
   one timer and a reducer commit, as in 3. Keep the `try` for a render element without popover
   support, with its comment.
5. `use-tooltip-interaction.ts` `show`: blocked, `timers.open(0, show)` and return before
   `listenDocument(true)`.
6. Dialog: no change (`showModal()` / `show()` are not blocked).

`prototype.diff` has 1 to 5 without the counter. With it: the reviewer's matrix B passes 24 of
24 in Chromium and Firefox (9 of 12 flash rows threw before), the two mounted-open rows show the
popover a task later with no error, the toast row shows the region; jsdom suites pass
(8208 tests, only the built-files check fails without a `dist`); the browser files of
`internal/overlay`, `popover`, `menu`, `toast` and `tooltip` pass in Chromium (981) and Firefox
(950). The other browser files and WebKit were not run. The prototype is on d83c8622, before
#306; #306 (the outside-press registry) touches none of the show call sites.

## Behaviour changes

- No `InvalidStateError` from a library show inside a popover's show or hide; the popup is
  shown a task after the hide (usually before that hide's `toggle`: `probe-order`, `t1` before
  `toggle` in 14 of 18 runs). Focus: the hide's focus return runs first, then the show's
  initial focus (better than a show inside the hide would have been).
- A toast added from `onOpenChange(false)` appears.
- Nothing changes for a show outside a hide: the call is the same call.
- Not told to anyone: no fact, no `onOpenChange`, no new state field. For one task
  `data-open` / `aria-expanded` say open while the popup is hidden, as they do today between an
  open's commit and a queued show.

## Tests (browser; all three engines)

Gesture: **a click outside** in every row (inside the hide in every engine). Add the Escape
variant only as a second gesture of the same row: in Playwright's Firefox it passes without the
fix (key dispatch defers microtasks), so it pins nothing there. Trap `window` `error` as the
#304 rows do, and run each row outside `act` too where the row's point is the production timing
(the mounted-open rows; `leaveActEnvironment`).

`internal/overlay/fact-order.browser.test.tsx`, next to the #304 rows:

| Row | Asserts |
| --- | --- |
| R1 `onOpenChange(false)` mounts a Popover with `defaultOpen` | no error, the root still rendered, the new popover `:popover-open` after settling, the dismissed one closed and openable again, told once |
| R2 the same with a controlled `open` | the same |
| R3 the same, and the handler unmounts it again in a microtask (`setConfirm(false)`) | no error, nothing shown, no timer left that throws (the retry finds the Popup unmounted) |
| R4 #307: nested Popover, `<Activity>` around the parent, the child's fact hides it and reveals it in a microtask; child uncontrolled / adopted / refused | no error; the parent shown again with no parent fact; focus not moved into the parent by its return (the active element is what it was before the return); refused: the child shown again; else closed and opens again; child told once |
| R5 R4 with a non-modal Dialog open inside the parent (it steps out with the parent and returns with it) | no error; the Dialog is not `open` while the parent is hidden, and is `open` again once the parent is shown; neither told a fact; focus as in R4 |
| R6 Menu's `onOpenChange(false)` mounts a Popover open (a `"closes"` popup as the hiding one) | as R1 |
| R7 unit (jsdom, `popover-show.test.ts`): `tryShowPopover` returns `false` for an `InvalidStateError` on a connected, hidden element with `popover`; rethrows for a disconnected element, for one without `popover`, for an open `<dialog popover>`, and for a `TypeError` | the classification |
| R8 jsdom, `use-popover-popup` level with the popover shim made to throw `InvalidStateError` N times: 1 and 2 throws end shown with one `showPopover` success; 3 throws rethrow | the counter (make the shim's throw a test-local wrapper of `showPopover`, not a shim feature) |
| R9 jsdom, the same wrapper: a controlled Popover that refuses a dismissal, the re-open blocked once | the show that succeeds moves no focus (the popup is `inert` during the call, the active element is unchanged): `quietNextShow` was put back. R4 does not pin this: there the retry is quiet through `gate.returning()` |

`toast/toast.browser.test.tsx`:

| Row | Asserts |
| --- | --- |
| T1 `toast()` from a Popover's `onOpenChange(false)`, click outside | the region `:popover-open` and the toast visible after settling, no error |
| T2 the same with a toast already shown (the re-raise path) | the region shown, both toasts in it |

`tooltip/tooltip.browser.test.tsx`: one jsdom-or-browser row at the hook level is enough (the
real sequence, a focus return inside a hide while another tooltip shows, was not reproduced:
the Tooltip row in `probe-dialog-in-hide` shows the tooltip after its delay with no error). Wrap
`showPopover` to throw once: the tooltip is shown after a zero timer, and a `pointerdown` before
it cancels it.

Mutations (each must fail the rows named):

| Mutation | Fails |
| --- | --- |
| `tryShowPopover` rethrows everything | R1, R2, R4, R6 (Chromium, Firefox, WebKit, click outside) |
| `showNow` ignores the `false` (runs `gate.shown()`, the flush and the `rejoin`s) | R5 (the Dialog is shown inside the hidden parent); R4 focus assertion (`returning` was cleared, so the retry is an open with initial focus) |
| `quietNextShow` not put back | R9 |
| no retry commit | R1, R2 (never shown), T1 with mutation in the Viewport |
| retry not guarded by mounted | R3 is the row; if React's no-op makes it pass anyway, say so in the changelog and keep the guard |
| no counter | R8 |
| Viewport shows with a bare `showPopover()` | T1, T2 |

If R5 or the focus assertion of R4 cannot be made to fail by its mutation, report it rather
than weakening the mutation: it would mean the gate state I describe above is not what decides.

## Related finding: a dialog shown inside a popover's hide leaves that popover stuck (new issue)

Not #307, and not fixed by it. Measured on master (`probe-dialog-in-hide`, Chromium and Firefox,
click outside; Chromium also Escape):

- `onOpenChange={(open) => { if (!open) setConfirm(true); }}` with
  `{confirm && <Dialog.Root defaultOpen>…}` (modal or not), or
- `onOpenChange={(open) => { if (!open) dialogRef.current.showModal(); }}` (a plain `<dialog>`):

the dialog shows, and **the Popover can never be opened again**. `showModal()` / `show()` run
"hide all popovers until" inside the popover's hide; the popover is hidden by that nested hide
and the outer hide returns early: **no `toggle` is ever fired**. `awaitingClose` stays set, so
the apply effect waits forever. 3.9.2.1's "the `toggle` event follows a task later" is false
here. Before #295 the handler ran at the `toggle`, outside the hide.

It needs its own issue and plan. Sketch, so the two fixes are not designed against each other:
the same-element replay of #295 M1 (`PopupFlags.attach`, `ended`) already does the work of a
`toggle` that reached nobody and tolerates a late real `toggle` (`takeReplayed`). Arm it at
every closing `beforetoggle` heard, not only at a re-attach, two nested zero timers later
(`probe-order`: the first timer runs before the `toggle` in 14 of 18 runs, the second after it
in 18 of 18), when the hide still waits and the popup is hidden. That covers the consumer's own
`showModal()` too, which no deferral of library shows could. Deferring the library's Dialog
shows is not needed then, and I advise against it: a dialog shown from `onOpenChange(false)`
should take focus in that gesture.

## Open questions for the user

1. Priority. The issue says contrived and low; the measured triggers (a popover mounted open, a
   toast, both from `onOpenChange(false)`) are ordinary. Recommendation: fix now, with the scope
   above.
2. The related finding: file it as a new issue (recommended: yes, same priority; I can write
   the plan).
3. The root of both is that `onOpenChange(false)` runs inside the hide (#295's decision, for the
   order of facts). Recommendation: keep it. The alternative, telling the fact in a task after
   the hide, gives up the engine-independent order #295 bought, and a consumer's own
   `beforetoggle` listener would still meet both problems.
