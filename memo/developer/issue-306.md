# #306 (dev/306): Dialog in a Popover, right/middle click outside both

- Fix: `listenDialogOutsidePress` (dialog-dismiss.ts) registers the dialog in outside-press.ts's
  registry while open (toggle-driven, as before). Entry options added: `shown`, `outside`,
  `dismiss`. dialog-popup.tsx untouched (dev/305 is there).
- Rejected the narrower alternative (dismiss nested dialogs before `dismissShown` in
  onOutsidePress): it would duplicate the nesting walk and keep two listeners with two notions
  of order.
- Test artifact: an uncontrolled Dialog (`defaultOpen`) in an unmounting Popover comes back on
  reopen by remounting; excluded from the matrix.
- Mutation script: scratchpad dev306/mut.sh (shared scratchpad has a `backup` directory: do not
  name a file `backup` at its top level).
- Not testable here: Windows Firefox, where `contextmenu` follows the release (the popover's
  native light dismiss runs first at pointerup).

## Review 306 (memo/reviewer/review-306.md)

- S1 done: non-modal `outside` is the composed-path test again; the registry's `isWithin` (with
  `source`) only drives the nesting order. Row 14 pins the split composition (Trigger in the
  Dialog, Popup portaled out): every button closes the Dialog.
- F1 (Windows Firefox, `contextmenu` after release): reviewer's reasoning says the Popover's
  native light dismiss at `pointerup` does not step the Dialog out before a later event (as rows
  1-8 show for a left click), so the `contextmenu` still finds the Dialog open. Unverified.
- F2: registry nesting is DOM/source based, the step out (`closeNested`) React-tree based. No
  reachable divergence today (a portaled Dialog.Popup closes its Popover at its own `show()`),
  but a future popup type that is React-nested and DOM-separate without closing its container
  would reopen #306.
