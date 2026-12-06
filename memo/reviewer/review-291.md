# Review: dev/291 (#291 test gaps, #292 test gaps + Dialog right/middle-click light dismiss)

Branch head b8193438. Private worktree at the head; deps installed offline. Local runs: jsdom
rows, `outside-press.browser.test.tsx` + `menu.browser.test.tsx` in Chromium and Firefox (208,
202 passed, 6 skipped). WebKit: CI only (green per team lead).

## Verdict: FIX FIRST (one small item, F1)

## Findings

### F1 (medium): non-modal Dialog closes on a right/middle-click inside a shadow tree in it

`packages/ui/src/dialog/dialog-dismiss.ts` `listenDialogOutsidePress`, non-modal branch:
`target = event.composedPath()[0]` then `dialog.contains(target)`. `Node.contains` does not cross
shadow boundaries, so a press on content in a (open-mode) shadow root of an element inside the
dialog (a web component, an icon component with shadow DOM) counts as outside: the dialog
closes. Reproduced in jsdom (scratch row: a `<span>` host inside a non-modal `lightDismiss`
Harness, `contextmenu` composed on the shadow `<button>` -> `dialog.open === false`). The
left-click baseline in the same file does not have the bug (document listener: `event.target`
is retargeted to the host, which `contains` finds), and `outside-press.ts` walks the flat tree
(`parentOf`), so this is the only path that gets it wrong. Fix: for the non-modal branch use
`event.composedPath().includes(dialog)` (complete for open shadow roots; for closed ones the path
at the window stops at the host, which is inside the dialog, so also right), plus a jsdom row.
The modal branch is fine (a shadow target is never `=== dialog`).

### F2 (low, docs nuance): "Press only ... so a drag has nothing to protect"

dialog.md 7's new bullet. True where `contextmenu` fires at the press (Linux, macOS). On Windows
it fires at the release, on the element under it, so a right-button drag that starts inside a
non-modal dialog and is released outside closes it, which the `click` path deliberately does
not do. Rare; worth one clause ("on Windows a right-drag released outside closes it") or leave
it, PO's call. Not blocking.

### F3 (info): a consumer `stopPropagation()` on `contextmenu` / middle `pointerdown`

Window bubble listeners do not see an event whose propagation was stopped (also React's
`e.stopPropagation()`, which stops the native event). Same property as Popover's
`outside-press.ts` (document bubble for `contextmenu`), so consistent within the library;
Firefox's native `closedby` closes anyway. No action.

## Checks (Dialog change)

- **Exactly once.** Native `closedby` in Firefox/WebKit closes at `pointerup`; the library's
  close runs at the press (`contextmenu` at press on Linux/macOS, middle `pointerdown`) and
  `requestClose()` closes synchronously, so the native dismissal finds it closed. Windows order
  (contextmenu after release): native closes first, `onPress` sees `!dialog.open` and the
  `toggle` has detached it anyway. Without the flag Firefox has no native dialog light dismiss
  and `click` is primary-only, so only this path closes. Browser rows assert `toHaveBeenCalled`
  once with the press as event on both paths, both buttons, modal/non-modal: they pass in
  Chromium and Firefox locally.
- **Outside.** Modal: `target === dialog` and outside the border box (the `::backdrop`);
  nested popover content, a nested modal dialog's backdrop (targets the inner dialog) and
  inner content never match. Non-modal: not contained, Trigger included (as #116). Except F1.
- **Keyboard context-menu key on a focused modal dialog** (dialog with no focusable content, the
  dialog itself focused): probed in Chromium; the `contextmenu` targets the dialog at a point
  inside its box (244,228 for a dialog at 200,200), so it stays open. Firefox headless fires no
  `contextmenu` for Shift+F10 / ContextMenu. No issue.
- **Innermost first.** `outside-press.ts` listens on the document (`contextmenu` bubble,
  `pointerdown` capture); the dialog on the window, bubble: always later. Nested lightDismiss
  dialogs on the window: inner Popup's effect registers first, so inner closes first. The #295
  Chromium report loss is pre-existing and out of scope; the browser row asserts it per engine
  with a comment.
- **Reporting / event log.** `recordCloseIntent({ reason: "dismiss", event })` then
  `requestClose()`: the same pattern as Drawer's swipe; the `close` fact takes the intent, so
  `details.event` is the press, as for Popover. A stale intent (vetoed close) is cleared by the
  existing `clearLater`. The #288 event log is emitted in the shared fact path with kind `fact`,
  reason `dismiss`, no event: one entry, same as Popover's. No new code needed there.
- **Not prevented**: asserted in jsdom; the browser's context menu still opens (docs say so).
- **Cleanup.** Listeners only while open (`toggle` sync), removed on effect cleanup; the effect
  depends on `lightDismiss` / `modal`, so toggling `lightDismiss` off detaches. AlertDialog does
  not pass `lightDismiss`: row asserts nothing closes. Drawer inherits through `useDialogPopup`.

## Mutation spot-checks (all killed)

| Mutation | Killed by |
| --- | --- |
| Dialog `contextmenu` on document capture instead of window bubble | jsdom "a Popover inside a non-modal Dialog ... closes the Popover first" |
| Modal: drop `outsideBox` (any `contextmenu` on the dialog element closes) | jsdom "a right- or middle-click inside ... still open" (modal) |
| `listenHover` leave without the touch filter (`menu-hover.ts:45`) | jsdom "a touch `pointerleave` ... does not close it" |

Not killable by any row: removing the `!dialog.open` guard in `onPress` (the `toggle` detach
already covers the jsdom "after the close" row; the guard matters only for the Windows Firefox
order). Acceptable: it is a belt-and-braces line.

## #291 / #292 test rows

Read; the dev memo's mutation table matches what I checked. The tap-row explanation (leave
before click, `:hover` kept) is sound; `touch.pan` / `touch.lift` are documented and the pan row
releases via `lift`. Hydration-source row reaches the attach path honestly (sibling ref shows
before the Popup's ref) and says why. `PopoverTriggerHandlers` trim: nothing passes the removed
keys (typecheck green on CI).

## Docs and design

dialog.md 7 table + bullet, 2.3 / 2.7 rows, decision 8, 3.9.17, prop docs and the Dialog/Drawer
pages agree with the code (modulo F2). CHANGELOG: two entries appended at the end, no existing
entry edited (diff is a single hunk at EOF).
