# #311: a library dialog hides the popover parts before its show (dev/311)

Design: conventions 3.9.2.4 (architect commit 22da9181), plan `memo/architect/311-plan.md`.

## Implemented

- `internal/overlay/dialog-show-hides.ts`: `registerPopoverPart(element, source)` (module Map),
  `hidePopoversForDialogShow(dialog)` (ancestor walk over `parentElement` + registered
  `source()`, a foreign listed popover stops it; then plain `hidePopover()` on each registered,
  connected, listed, not kept part; listed re-read per element, so parts hidden by an earlier
  call are skipped).
- `use-popover-popup.ts` `setElement`: registers with `shown.source`, unregisters in the cleanup.
- `dialog-popup.tsx` `openDialog`: after the `popoverHideRunning()` hold. After it: a
  disconnected dialog returns `false` (nothing waits), a dialog a handler opened returns `true`.
- `dialog-trigger.tsx` JS-free non-modal `show()`: the same call before it.
- `layer-gate.test.tsx` "no library-mode hidePopover() outside the helper": the new file is
  listed (1 call), with 3.9.16.2.2 as the reason.

## Tests

`dialog/dialog-popover-hide.browser.test.tsx` H1 to H11 (H1/H2 table: Popover, Menu, Combobox,
NavigationMenu panel, each modal and non-modal; H3 modal and non-modal; H4 modal and non-modal).
R6 in `fact-order.browser.test.tsx` lost its engine branch.

- H7: the submenu element unmounts with the menu content, so the row reads it with
  `queryByTestId`.
- H8: added an outer library Popover around the consumer popover. Without it the mutation "a
  foreign popover does not stop the walk" (`return` -> `continue`) changes nothing observable
  in Chromium/Firefox (the platform hides the same part with the same events); with it, the
  mutated walk keeps nothing and hides the outer Popover, which takes the consumer popover with
  it, in every engine.
- H10 by keyboard (focus + Enter on the Dialog Trigger): a pointer press would light-dismiss
  the Popover before the click.

## Mutations (Chromium + Firefox, local)

| Mutation | Failed |
| --- | --- |
| no hide before the show | H1/H2 (all: the fact runs with the dialog open), H3 (all), H7 |
| walk ignores `source` | H5 |
| walk ignores DOM containment | H4, H5, H6, H8 |
| foreign popover does not stop the walk | H8 |
| `manual` parts not excluded | H11 |
| hide made with the library marker | H1/H2, H6, H7 (nothing told) |

H10 and H6's hide only discriminate the "no hide" mutation in WebKit (CI).

## Review fixes

- Walk in the flat tree (`flatTreeParent`, now exported from `outside-press.ts`); shadow-root row
  (fails with `parentElement`). Design 3.9.2.4 amended + changelog entry.
- `openDialog`: a dialog a handler opened during the hide takes `quietNextShow` (not tested: no
  realistic path opens it there).
- Rows: AlertDialog and Drawer (fail with no hide, Chromium/Firefox), HoverCard
  `experimental_hint` (fails with no hide where `hint` exists), H10 records `dialog.open` at
  the closing `beforetoggle` (fails with no hide in Chromium/Firefox now).
- Docs: "a dialog opening" in the dismiss lists of Combobox, MultiSelect, Menu, NavigationMenu,
  HoverCard (hint); Dialog page's manual-popup wording.
