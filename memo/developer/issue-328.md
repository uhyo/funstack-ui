# #328: a popup inside a collection item

- Cause: `createGridKeyDown` ran Escape in the React bubble handler and consumed it unless it was
  prevented. Close watchers act after the dispatch, and Tooltip / HoverCard / non-modal Dialog at
  the window's bubble phase, so nothing had prevented it yet. Focus moving to the `<td>` was the
  second half: Menu, Combobox and MultiSelect close when focus leaves; a Popover stayed open.
- `listenGridEscape` must be a native capture listener on the table. React's delegated capture
  listener runs at the root, before an enclosing non-modal Dialog records, which would let the
  Dialog decide first; React's bubble phase would record nested Grids in the wrong order.
- At the decision React may already have rendered (microtasks run between listeners for a real key
  press): an inline editor that unmounts on Escape leaves focus on `<body>`, which counts as "still
  in the cell".
- `Popover.Popup` is a `<dialog popover>`: its `open` stays false. Test it with `:popover-open`.
- `consumeEscape` prevents the `keydown`, and a prevented one runs no close watcher. That is why the
  snapshot is needed, not only an order.
- Seen, not changed: `tagText` and `itemText` read the text of closed popups that keep their content
  mounted (Popover, Tooltip), so a TagGroup announcement or a typeahead text can include it. Click
  and press handlers of `Combobox.Chips` still take presses from a popup inside a chip (they focus
  the Input); its keys act on the chip element only and are right.
- `<select>` with `appearance: base-select`: the picker is neither a popover nor a dialog, and in
  Chromium a prevented Escape leaves it open. Opened with Space in a test without the
  `::picker(select)` rule it hid the bug; the row now opens a real picker.
- Playwright's WebKit does not open a select from the keyboard; a press opens the base-select one.
