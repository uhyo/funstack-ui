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
