# #308: a popover hide that gets no `toggle` still ends

Branch `dev/308`, worktree `../funstack-ui-dev308`. Plan `memo/architect/308-plan.md`; changelog
"2026-12-09, #308 implemented".

- Part A as the prototype: `PopupFlags.watchClose`, armed at the closing `beforetoggle` after
  `beginClose()`. `attach` lost its `ended` argument; a same element attached again returns
  at once. The old unit rows were rewritten against `watchClose` (one timer is not enough, two
  are: `advanceTimersToNextTimer` twice).
- Part B: `running-hides.ts` module set; `noteOpening` is the first thing in the opening branch,
  so a routed open that is then cancelled still forgets it. Dialog `openDialog` checks it
  before `takeQuiet()`.
- R5: Dialog.Close is the library's own close, so no `onOpenChange(false)` to unmount on; the
  row waits for the dialog to be closed instead.
- The #304 microtask rows with Escape fail in Firefox when the check is not armed: they relied
  on the removed same-element replay, and now on `watchClose`.
- "check ignores hidden()": no browser row in overlay/popover/menu/context-menu notices.
- Mutation runner: scratch `mutate308.py` (string replace, run, restore).

## Takeover (2026-12-10): the WebKit R6 failure

- Branch CI 48321557099 failed R6 non-modal on WebKit only. Diagnostics branch `dev/308-diag`
  (instrumented R6, CI narrowed to that row; run 48565412807; branch deleted after) traced it:
  WebKit's dialog `show()` / `showModal()` hide the open popover with no events (WebKit source
  passes `FireEvents::No`; HTML says fire). The refused Popover is re-shown when its hide ends,
  then the Dialog's held show hides it silently: open in state, hidden. Chromium and Firefox:
  same order, but with events, so refused again and shown again (two facts in both, not only
  Chromium as the old comment said).
- The order of the Popover's re-show and the Dialog's held show is not defined (the first CI run
  had WebKit modal pass), so R6 asserts "popup shown" only where `dialogShowFiresPopoverEvents`,
  and everywhere the Trigger's `data-open`, the stable fact count, <= 2 facts.
  The previous uncommitted draft asserted "hidden" in WebKit for both variants: would have been
  flaky.
- Not a #308 bug, and the library cannot hear it. Possible workaround (architect): a library
  Dialog hides the other open popover parts with `hidePopover()` (events fire) before its show.
- Repo issue: creating it was denied to this agent by the permission classifier; the draft is
  below for the lead / user to file.

### Draft repo issue

Title: WebKit: a dialog's show()/showModal() hides open popovers with no beforetoggle/toggle;
library popover parts stay open in state

In WebKit, `HTMLDialogElement.show()` and `showModal()` hide the open `auto` popovers with
neither `beforetoggle` nor `toggle` (`Source/WebCore/html/HTMLDialogElement.cpp`:
`document->hidePopoversForTopLayerElement(*this, FireEvents::No)`). HTML (`show()` step 10,
"show a modal dialog" step 19) runs "hide popovers until" with fireEvents true; Chromium and
Firefox fire both. Effect: a library popover part open when any dialog is shown is hidden and
never told; the Root keeps `open`. Documented in conventions 3.9.2.1; feature check
`dialogShowFiresPopoverEvents`. To do: upstream WebKit report (human); architect decision on a
workaround.

Draft WebKit bug: "`<dialog>` show()/showModal() hide open popovers without firing
beforetoggle/toggle". Repro: `<div id=p popover>` + `<dialog id=d>`, listeners for
`beforetoggle`/`toggle` on `p`, `p.showPopover(); d.show();`. Expected (spec, Chrome,
Firefox): `beforetoggle closed`, then `toggle closed`. Actual: no events, `p` hidden.

## review-308 fixes (2026-12-10)

- S1: `running-hides.ts` records are now dropped a timer task after the closing `beforetoggle`
  (token per record). Design 3.9.2.3 "Inside its hide" amended. No retry limit added to the
  Dialog wait: each wait now needs a fresh closing `beforetoggle` of a still-shown part. jsdom
  rows + mutations (no drop timer: 3 rows fail; untokened drop: 1 row).
- "no noteOpening" mutation re-checked: 0 browser rows fail now (bounded record; only an
  extra 0 ms Dialog wait). Recorded in the changelog entry.
- N1 correction entry, N2 R6 `data-open` dropped (the first attempt removed it from the
  uncontrolled row at ~1187 instead; restored there), N3 `mounted` comment, N4 wraps.
- The repo issue drafted above was filed by the lead as #311.
