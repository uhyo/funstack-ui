# #285: docs findings from dogfood run 10

2026-12-06, branch `docs/285`. Source: `memo/product-owner/dogfood-10-friction.md`. F7 is not mine (#281).

## Done

- **F11** HoverCard: new `browser-notes` section (between Recipes and Not included, per
  page-standards.md 1) on the `disabled` + `experimental_interestFor` Chromium bug (#273). The prop
  cell now links to it. `concepts/experimental` has a new "Known engine bugs" table (prop, engine,
  bug, where it is documented). Verified against hover-card.md 2.3 and the browser row
  `hover-card.browser.test.tsx` "disabled true then false while the link has interest".
- **F14** Combobox: the chips anatomy code renders names from an app map (`countryNames[code]`)
  and not `label ?? code`. The "Combobox.Chips" bullet now says when `label` is `undefined`
  (defaultValue, a value set from outside before its option rendered) and that the default content
  then shows the raw value. The Chip `children` default cell links there. MultiSelect.Value
  `children` cell: the default shows raw values until the listbox has shown the options, and always
  in the server HTML (multi-select.md "Labels come from the label cache"). The live example
  `ComboboxTags` is fine as it is: its values are the labels.
- **F19** Dialog "Controlled, opened by your app": a close and reopen in one handler commits
  nothing, so initial focus does not run again. A `setTimeout(…, 0)` gap may not be enough either,
  because the Popup applies the deferred committed `open` (use-overlay-root `deferred`). Also:
  don't natively disable the focused button (the Button page already states the Chromium/Firefox
  focus move).
- **F20** AlertDialog "Focus after a delete" (How it works, h4 `focus-after-delete`): the focus
  return order (opener, then Trigger, then `<body>`; dialog.md "Focus return" gap 1). The app
  places focus after the close, because the page is inert while a modal is open. Use the
  `<body>` check for late removals. I dropped a code sample: the order of the app's effect and the
  library's `close` listener is not something I could verify, and a sample that checks
  `activeElement === body` might run while focus is still inside the closed dialog.
- **F3** Skill: "Start here" reading order (Mental model openings, the general items, items by
  task, then the component page). Item numbers are unchanged (dogfood notes and messages cite
  them). The Combobox and MultiSelect index lines got the F14 label note.

## Not documented: reported to the PO as possible bugs

- **F8** (#286): the submenu hover open passes React's `onPointerEnter` `nativeEvent`, which is a
  `pointerout` (or a `pointerover`) because of React's EnterLeave plugin. The design says
  `pointerenter`. The hover close has the same problem (`pointerout`, not `pointerleave`). Files:
  menu-submenu-trigger.tsx:169-174, menu-popup.tsx:407-410.
- **F15** (#287): the first pick's value commit and listbox close wait for the results for `""`. The
  close hold keeps the List mounted, and a non-urgent render gives `useDeferredValue` the new
  `query=""`, so the List suspends inside a visible boundary. A jsdom probe reproduced it with a
  controlled value, a sync action, and plain uncontrolled. Probe:
  scratchpad `tw-285/zz-probe-f15.test.tsx.txt` (not committed).

## Other discrepancy noticed

- Tooltip.Trigger with `experimental_interestFor` also removes `interestfor` when `disabled`
  (tooltip-trigger.tsx:87, 100-104), so #273 probably affects it too. No test pins it and the docs
  don't say it. I did not document it because I couldn't verify it.
