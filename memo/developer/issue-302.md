# #302: WebKit Shift+Tab stays on the MultiSelect Trigger (branch dev/302)

Root cause (WebKit, current trunk code too): press on text that is the button's LAST content,
press focuses the button -> starting point = that text node. `Document::focusNavigationStartingNode`
for Backward returns `ElementTraversal::next(text)` = next element in tree order. If anything
follows the button, that is outside it; the backward search from it finds the focused button ->
FocusController "wrapped around" -> nothing moves, no events. Bug 316027 / 327454@main
(2026-11-20) recurses only when the starting node is a descendant of the focused element; the
text->next-element conversion escapes that. Playwright 1.66 WebKit build 2405 has 327454 (a span
press with nothing after the button moves back).

Not about the popover or MultiSelect: #296's probes used `focus()` for the plain popover and the
closed MultiSelect, a click for the open MultiSelect.

CI probes (temporary zz-probe-302, removed):
- run 48948275206: plain text/span pressed -> stuck; padding press, blur+focus, prevented
  mousedown + focus() -> back; selection collapse -> stuck; plain popover invoker clicked ->
  stuck; MultiSelect clicked on Value -> stuck (also after Escape closed it); padding press or
  focus()+ArrowDown -> back.
- run 48953061163: span + button after -> stuck; nothing after -> back; div after -> stuck;
  `<span hidden>` after the text inside the button -> back; another span after inside -> back;
  MultiSelect with `<span hidden>` after Value inside the Trigger -> back AND listbox closed.
- Chromium/Firefox: every case back.
- runs 48950776461 / 48951718183: the first feature check (no element after the button) read
  false in WebKit -- that is how the "element after" condition was found.

Decision: no library workaround (multi-select.md B.4 lists why). Candidate if PO wants one: a
`hidden` span appended after the Trigger's children (proved on CI). Would apply to every
button-ish part whose focus stays after a press, so it is a cross-component design call.

Test: feature check `backwardTabStuckAfterContentPress()` in src/__tests__/engine.ts; the click
row branches on it; new keyboard-open row asserts the close everywhere.
Repro: memo/developer/issue-302-repro.html. WebKit report = human task.
