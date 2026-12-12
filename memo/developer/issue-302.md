# #302: WebKit Shift+Tab stays on the MultiSelect Trigger (branch dev/302)

Root cause: WebKit bug 316027 (https://bugs.webkit.org/show_bug.cgi?id=316027), fixed in WebKit
trunk 327454@main (commit 047de20f11af, 2026-11-20); Playwright 1.66's WebKit build 2405 does not
have it. Not MultiSelect-specific and not about the open popover: any button pressed on its
content (text, span), where the press focuses it, then Shift+Tab does nothing.

- EventHandler::handleMousePressEvent runs after the mousedown dispatch (which focused the
  button) and calls setFocusNavigationStartingNode(hit node).
- Document::focusNavigationStartingNode returns that node because it is inside the focused
  element; the backward search finds the ancestor button first = the focused element; old
  FocusController code returned it as "wrapped around".
- #296 misread it: its probes used `focus()` for the plain popover and the closed MultiSelect,
  and a click for the open MultiSelect.

CI probe (run 48948275206, WebKit; temporary file zz-probe-302, removed):
plain-text t->t, plain-span t->t, plain-padding ->b0, plain-refocus (blur+focus) ->b0,
plain-mousedown-prevent+focus ->b0, plain-selection collapse t->t, plain popover t->t,
ms-value stuck, ms-padding ->b0, ms-escape (closed after click) stuck, ms-focus+ArrowDown ->b0.
Chromium and Firefox: every case ->b0.

No library workaround (multi-select.md B.4): resetting the starting point needs a focus change
(blur/refocus would trip the leave rule) or prevented mousedown + focus() (covers only the
opening press, kills Firefox :active). Every button in the library has the same bug.

Test: feature check `backwardTabStuckAfterContentPress()` in src/__tests__/engine.ts; the click
row branches on it; new keyboard-open row asserts the close everywhere.
Repro: memo/developer/issue-302-repro.html.
