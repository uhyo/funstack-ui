# #308: a popover hide that gets no `toggle` still ends (plan for the developer)

Rules: conventions 3.9.2.1 ("A hide that ends without a `toggle`", two table rows), 3.9.2.3
("A dialog is not blocked by the platform, and the library holds its own"), `popover.md` 2.5,
`dialog.md` 2.5, `nested-popups.md` 3. Changelog entry "2026-12-09, #308". Probes and a
prototype: `memo/architect/probes-308/` (`output.txt`, `prototype.diff`, the probe files as
`.txt`; Chromium and Firefox, WebKit cannot start on this machine). Builds on #307
(`memo/architect/307-plan.md`).

## What happens (measured)

Platform, library-free (the first rows of `probe-library-and-platform`, Chromium and Firefox): inside a popover's closing
`beforetoggle`, `dialog.showModal()`, `dialog.show()` or `hidePopover()` on a popover around it
hides that popover at once ("hide all popovers until"). No second `beforetoggle`, and when the
outer hide resumes it finds the popover hidden and returns: **no `toggle` is queued**.

Library, master (the same file, 16 rows per engine: Popover and Menu, uncontrolled and
refused, a library Dialog modal and not, click outside and Escape; plus a plain `<dialog>`):
`onOpenChange(false)` that mounts a Dialog open or calls `showModal()` leaves `awaitingClose`
set for good. The Popover or Menu never opens again (all rows; Firefox Escape passes only
through the Playwright key artefact). Since #295: before it the handler ran at the `toggle`.

## Decision: two parts

**A. Every closing `beforetoggle` arms the end of its hide** (the fix; covers every cause,
the consumer's own `showModal()` included). Two nested zero timers after the `beforetoggle`,
when that hide still waits, the element is the same and the popup is hidden, the Popup does
the `toggle`'s work (`endLostHide`, as the #295 M1 replay does today). Timer order
(`probes-307/output.txt`, `probe-order`): the first timer ran before the `toggle` in 14 of 18
runs, the second after it in 18 of 18. The order need not hold: the existing `takeReplayed`
mark makes a late `toggle` only mirror.

This replaces the same-element replay at re-attach (`PopupFlags.attach`'s `ended`): that one
is the same check armed later, at the attach. With A armed at the `beforetoggle` it has nothing
left to do (prototype with the `ended` argument removed: the Chromium browser suite and the
jsdom suites pass, but for the one row below). One mechanism instead of two.

**B. A library Dialog does not show while a library popover part is inside its hide** (the
quality part; reuses #307's blocked-show protocol). With A alone the Dialog shows inside the
hide, the popover's focus return never runs, the dialog remembers an element inside the hidden
popover, and closing the dialog leaves focus on `<body>` (measured, Escape, Chromium). With B
the hide ends normally (its real `toggle`, focus on the Trigger), the Dialog opens a task
later, and closing it returns focus to the Trigger (measured). After a click outside focus is
on `<body>` either way: the platform returns no focus for a light dismiss.

"Inside its hide" is exact for library popover parts without any clearing: closing
`beforetoggle` heard and still `:popover-open`. A module set of elements, added at the closing
`beforetoggle`, removed when found hidden or disconnected by the check and at the next opening
`beforetoggle` (without that last one a refused popover shown again stays in the set and the
Dialog waits forever: I hit this in the prototype).

B can be dropped without breaking A. I recommend keeping it: the pattern it serves
("dismissed, so ask to confirm") is the one that reaches this bug, and it costs one small
module and six lines in `dialog-popup.tsx`.

Rejected: deferring nothing and documenting "open dialogs from a task" (the Popover stuck for
good is not a documentation matter); a longer timeout instead of two zero timers (nothing to
gain: the check is idempotent with the `toggle`); detecting the aborted hide exactly (there is
no event at the end of the `beforetoggle` dispatch, and a microtask is not the end of it).

## Changes

1. `internal/overlay/overlay-show.ts`, `PopupFlags`: a method (the prototype's `watchClose`)
   taking `{ hidden, end }`, called right after `beginClose()`. It captures the hide counter and
   the attached element, and after two nested `setTimeout(…, 0)` does what the same-element
   branch of `attach` does now (guards: `awaitingClose`, same `hide`, same `attached`, not
   `replaying`, `hidden()`; then take `before`, the echo, clear the wait, set `replayed`,
   `end(element, told, echo)`). Remove the `ended` parameter and the same-element timer from
   `attach` (keep its early return for the same element), with their unit tests moved to the new
   method. If any M1 row fails in Firefox or WebKit without it, keep both and say so.
2. `use-popover-popup.ts` `onBeforeToggle`, closing branch: call it after `flags.beginClose()`,
   in both modes, with `hidden: () => !isPopoverOpen(element)` and `end` calling
   `handlers.current.endLostHide` when `mounted.current`. Drop the `ended` argument of
   `flags.attach`. `endLostHide` needs no change (it already handles JS-free mode and the echo).
3. Part B, after #307's change to `use-apply-open-state.ts` (`show` may return `false`):
   - new `internal/overlay/running-hides.ts` (directive-free; add it to the listing in
     `design/internal-hooks.md`): `noteClosing(element)`, `noteOpening(element)`,
     `popoverHideRunning(): boolean` (`prototype.diff` and `running-hides.ts.txt`).
   - `use-popover-popup.ts`: `noteClosing` in the closing branch, `noteOpening` in the opening
     branch (first line, before the routing: a routed open that is cancelled is still not a
     running hide).
   - `dialog-popup.tsx` `openDialog`: when `popoverHideRunning()`, arm one timer that calls the
     existing `decideAgain` reducer (skip when unmounted) and return `false`; `quietNextShow`
     must not be taken before that check. No counter as in #307: the condition is the library's
     own and ends with the hide.
4. Tests of #304 to update: the row "onOpenChange that hides an Activity around the Popover, a
   click outside, the fact refused" (`fact-order.browser.test.tsx`) asserts that the reveal's
   commit does not show the popup. With A the wait has ended while hidden, and the reveal's
   commit shows it (quietly). Turn the assertion round and drop the claim that the row pins the
   step-out guard (it no longer can: the four "reveals in a microtask" rows still do).

Order with #307: **implement #308 after #307, on the same branch or after its merge, by the
same developer.** Both edit `use-popover-popup.ts` (different functions), `use-apply-open-state`
is shared by B, and both add rows to `fact-order.browser.test.tsx`. Part A alone has no
dependency on #307 if it must go first.

## Behaviour changes

- A Popover, Menu, Combobox, MultiSelect, HoverCard or NavigationMenu panel whose hide got no
  `toggle` is usable again two timer tasks later; `data-open` / the `shown` mirror
  (`aria-expanded` of a non-button Trigger) no longer stay stale.
- A library Dialog mounted open from a popover part's `onOpenChange(false)` opens a task after
  the hide instead of inside it; after Escape, closing it returns focus to the Trigger.
- A boundary that stays hidden after the fact: the wait ends while hidden, the reveal's commit
  shows a committed-open Popover at once (before: a timer task after the reveal), and no focus
  is returned to the Trigger at the reveal (before: the replay focused it then, when focus was
  on `<body>`). The #304 N3 case (a script show inside the hidden boundary) is gone: the wait is
  not held, so the reveal's reconciliation reports it.
- A refused dismissal whose handler opens a library Dialog: the Popover is shown again and may
  be dismissed once more by the Dialog's show (a second fact, refused again); Chromium does,
  Firefox does not (task order). It settles with both shown.

## Tests

Browser, all three engines, a click outside in every row (Escape as a second gesture where
focus is asserted; in Firefox it pins nothing, as in #307). Trap `window` `error`.

`internal/overlay/fact-order.browser.test.tsx`:

| Row | Asserts |
| --- | --- |
| R1 Popover, `onOpenChange(false)` calls a plain `<dialog>`'s `showModal()` | the dialog open; told once; after closing the dialog the Trigger opens the Popover again; `aria-expanded` / `data-open` false in between |
| R2 the same with `show()` | the same |
| R3 Menu instead of Popover (R1) | the same |
| R4 a nested Popover whose `onOpenChange(false)` calls `hidePopover()` on the parent's popup element | the child told once and openable again after the parent is opened again |
| R5 Popover, `onOpenChange(false)` mounts `<Dialog.Root defaultOpen>`, modal and not | the Popover's own `toggle` fires (a listener on the popup counts one `toggle` with `newState` `closed`); the Dialog open after settling; told once; Escape: after `Dialog.Close` the active element is the Trigger; click outside: `<body>`; the Popover opens again |
| R6 R5 with the Popover refusing the dismissal | no error, no loop: both shown after settling, at most two facts, the Dialog's timer not rearmed (spy `setTimeout` count stays bounded, or assert stability over a quiet period) |
| R7 R5 with the Dialog inside an `<Activity>` hidden by the same handler in a microtask | the Dialog is not shown, nothing throws when the timer fires |
| R8 the updated #304 row (Changes 4) | shown in the reveal's commit, told once, the active element unchanged by the return |
| R9 JS-free Popover with a consumer `beforetoggle` listener that calls `showModal()` | the Trigger's `data-open` is removed, and a click opens it again |

jsdom (`overlay-show.test.ts`, fake timers): the new method ends a wait after two timers; does
nothing when the `toggle` came (`endClose`), when a new `beginClose` came, when the element
changed, when `hidden()` is false; a late `toggle` after it reads `takeReplayed()` true.
`running-hides.test.ts`: closing and shown is running; hidden is not and is forgotten;
`noteOpening` forgets.

Mutations:

| Mutation | Fails |
| --- | --- |
| the check not armed | R1 to R4, R9 (never opens again) |
| one timer instead of two | none expected (it is idempotent with the `toggle`); do not add a row for it, and say in the changelog that the count is a preference for the real `toggle`, not a guarantee |
| the check ignores `hidden()` | the jsdom row; and a `reshow` row of Menu (context-menu move) if it goes red, name it |
| `popoverHideRunning()` always `false` | R5: no `toggle` on the popup, and the Escape focus assertion (`<body>`) |
| no `noteOpening` | R6 (the Dialog never shows) |
| the Dialog's retry timer missing | R5 (never shown) |
| `attach`'s `ended` kept as well | nothing fails; it is dead code, remove it |

## Measured with the prototype (`prototype.diff`: A, B, `ended` removed)

- The library rows: 32 of 32 end usable in Chromium and Firefox (master: 28 stuck, the 4
  Firefox Escape artefact rows pass); focus after closing the Dialog: Trigger for Escape,
  `<body>` for a click outside, in both engines.
- jsdom suites pass (but the built-files check, no `dist`). Chromium, full browser suite: 1853
  of 1854 pass, the failure is the #304 row of Changes 4. Firefox, the browser files of
  `internal/overlay`, `popover`, `menu` and `dialog`: 1000 of 1001, the same row (that run
  overlapped the edit that removed `ended`, so it is evidence for A and B, less so for the
  removal). WebKit not run.
- JS-free (`probe-js-free`): on master the Trigger keeps `data-open` after the hide (Chromium);
  with the prototype it is removed and the Popover opens again (Chromium and Firefox).

## Open questions for the user

1. Part B (the library Dialog waits for a library popover's hide). Recommendation: yes. It is
   the difference between focus on the Trigger and on `<body>` after "dismissed, confirm?"; the
   cost is a Dialog that opens one task later in that one situation.
2. Nothing else: part A has no visible alternative.
