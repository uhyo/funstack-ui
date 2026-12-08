# #303: a dialog's `close` is always heard (dev/303)

Plan: `memo/architect/303-plan.md`. Only `packages/ui/src/dialog/dialog-popup.tsx` changed in source.

## What changed

- One `close` listener per Popup instance (`useState`), outside the ref's listener list. Ref
  cleanup keeps it on the element while `flags.awaitingClose()` (`kept`), else removes it. Attach
  removes it from a kept *other* element (remount: the #159 replay takes over) and adds it (no-op
  on the same element).
- `onClose(element, event)` takes the element from `currentTarget`; the step-out tag is checked
  before a kept listener is removed; detached (`popupRef.current !== element`) it removes itself.
- `handleClose(element, event, attached)`: focus work (6.2 rule 1) only when attached.

## jsdom notes

- `act(async () => ...)` runs queued tasks too (the shim's `close` is a `setTimeout(0)`): to let
  only microtasks run between two renders, await `Promise.resolve()` outside `act`.
- An urgent controlled close (`setOpen(false)` in a sync `act`) after a Trigger open is held in
  jsdom until a later tick (`data-pending` on the Trigger): the deferred render needs an async
  `act`. Not a library bug as far as I saw (async `act` closes it). Row 4 uses
  `startTransition` to keep the close and the hide in one task.
- Row 7 focus: rule 1 leaves focus that is outside the dialog alone, so "a field outside stays"
  cannot tell attached from detached; the row blurs to `<body>` instead (attached: Trigger;
  detached: stays on body).
- Row 8 (JS-free + Activity) fails with the old code: `jsFreeHide` did not log the close there.

## Browser notes

- The Popover's `details.event` in the stack rows is the `beforetoggle` (#295), not the press.
- Row 9 (right click, keepMounted Popover): the Popover's right-click close steps the dialog out
  (`hideLayer`) inside the same `contextmenu` dispatch, before the Dialog's own listener: no
  Dialog fact, the dialog comes back when the Popover opens again. Measured in Chromium and
  Firefox; the row pins it. Plan expected two facts.
- Row 10 (touch, Chromium): both facts, Popover then Dialog with the `close` event.
- Row 6 (Menu with a Dialog in its popup): skipped, as the plan allows.
- Old code in Firefox: rows 1, 2, 3, 4, 5, 7, 8 fail; Chromium passes them (close before toggle).

## Row locations

The plan put the browser rows in `internal/overlay/fact-order.browser.test.tsx`. They are in
`dialog/dialog-close-kept.browser.test.tsx` instead (lead's decision, to stay out of
`internal/overlay` while #304 works there); only the old #303 row was deleted from fact-order.
The CHANGELOG entry "2026-12-08, #303 implemented" records the move.
