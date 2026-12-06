# #291 / #292: test gaps from the #286 and #281 reviews (branch dev/291)

## #291 rows and mutations

| Row | Mutation | Result |
| --- | --- | --- |
| jsdom `menu-submenu.test.tsx` "a touch `pointerleave` from the SubmenuTrigger or the submenu does not close it" | `listenHover` leave without the touch filter | killed |
| Chromium `menu.browser.test.tsx` "touch (Chromium, CDP)" / "a pan started in the open submenu does not close it" | same | killed (3/3 runs); unmutated 5/5 green |
| Chromium "a tap on the SubmenuTrigger opens the submenu and it stays open" | same | survives (by design, see below) |
| jsdom "leaving the top-level Popup closes nothing" | `listenHover` on every Popup (`submenu ? ...` -> always) | killed (only after moving focus out: see below) |

Why the tap row cannot kill the touch-leave mutation in Chromium: event order for a tap on the
SubmenuTrigger is pointerdown, pointerup, pointerout, pointerleave (touch), mousemove,
mousedown, click. The leave comes before the click opens the submenu, and Chromium keeps `:hover`
on the tapped element, so `scheduleHoverClose`'s `:hover` recheck keeps it open anyway. The pan
row works because a pan fires `pointercancel` + touch `pointerleave` with the finger still down,
and once lifted (`touch.lift`, within the 150 ms) nothing is `:hover`. The touch start focuses the
item it lands on (inside the submenu), so the row re-parks focus on the SubmenuTrigger after the
pan, before the close timer runs. Added `touch.pan` / `touch.lift` to `browser-commands.ts`.

Top-level row: with focus inside the menu (any pointer or keyboard open) `scheduleHoverClose`
keeps it open, so the reviewer's plain row survives. The row `blur()`s to <body> first (does
not close the menu). In real use the mutation would only bite with focus outside an open menu.

`PopoverTriggerHandlers`: dropped `onPointerEnter` / `onPointerLeave` (nothing passes them).

## #292

- Hydration source (survivor 1): jsdom cannot hydrate a portal, so the row reaches the same
  attach path on the client: a sibling `<span ref>` before the portaled Popup (refs attach in
  order, before the Popup's) calls `showPopover({ source: Trigger })` before the library
  listens. Mutation "drop `shownSource.current = triggerRef.current` at attach": killed.
- `interestfor` naming another id (survivor 2), Popover and NavigationMenu: mutation "attribute
  path accepts any non-empty id": killed (2).
- Browser row title fixed.

### Native behaviour measured (no library, real presses; `outside-press.browser.test.tsx` "the platform")

| | Chromium | Firefox | WebKit |
| --- | --- | --- | --- |
| auto popover, right-click outside | open | closed | closed |
| auto popover, middle-click outside | open | closed | closed |
| modal `closedby="any"`, right / middle | open / open | closed / closed | closed / closed |
| non-modal `closedby="any"`, right / middle | open / open | closed / closed | closed / closed |

Preventing `contextmenu` / middle `mousedown` / `auxclick` changes nothing in either engine.
WebKit cannot launch locally (missing GTK4/GStreamer libs, no sudo): measured on CI via
`gh workflow run ci.yml --ref dev/291` (run 47669597223, all green). The WebKit column is
inferred from the rows passing with `closesNatively = browserName !== "chromium"` and from the
skip count (32 tests, 2 skipped = the two `supportsInterestFor` rows, so the four
`supportsDialogClosedBy` rows ran): Playwright's WebKit has `closedBy`, Safari 27.0 does not.
3.9.17's WebKit middle-click claim is right; no fix needed beyond citing the rows.

### Dialog decision (PO: consistency first)

Firefox closes `closedby="any"` dialogs on right/middle, Chromium does not -> extended.
`listenDialogOutsidePress` (dialog-dismiss.ts), window bubble listeners while open. First
version listened on the dialog (modal) / document (non-modal): a Popover inside a non-modal
Dialog then lost its fact in both engines (the dialog closed first). Window bubble runs after
`outside-press.ts`'s document listeners.

Pre-existing, not fixed: in Chromium a Popover inside a lightDismiss Dialog closed together with
it (left click too) never reports: Chromium fires the popover `toggle` after the dialog `close`;
the Dialog fact unmounts the content first. Log (left click, Chromium): pointerdown, mousedown,
focusout@inner, pointerup, beforetoggle@inner:closed, cancel@popup, beforetoggle@popup:closed,
close@popup, OUTER fact, inner removed, inner toggle (disconnected). Firefox: toggle@inner before
close@popup, both reported. Worth an issue.

Process note: never `git checkout <file>` to undo a mutation on a file with uncommitted work
(lost dialog-dismiss.ts once; rewritten). Back up with `cp`.

## Review 291 follow-ups

- F1: non-modal outside test is `composedPath().includes(dialog)`. jsdom rows for open and closed
  shadow roots; with the old `contains(composedPath()[0])` the open one fails, while the closed
  one passes under both (the target is retargeted to the host at the window). Known limit, not
  covered: a dialog that is itself inside a closed shadow root cannot tell inside from outside
  at the window (the path stops at the host).
- F2: Windows right-drag clause added to dialog.md 7 and the Dialog docs page.
- Rebased onto origin/master after dev/284. The CHANGELOG conflict was EOF-only: master's
  entries are kept first, then mine.
