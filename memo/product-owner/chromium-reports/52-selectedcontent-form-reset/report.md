# #52: `<selectedcontent>` is not refreshed by `form.reset()`

Repro: [`memo/platform-researcher/chromium-reports/52-selectedcontent-form-reset/repro.html`](../../../platform-researcher/chromium-reports/52-selectedcontent-form-reset/repro.html)

## Verdict

**Don't file: already fixed in Chrome 158.** Chrome 156 and 157 have the bug. Chrome 159 and 160 (current stable) do not.

## In one sentence

In Chrome 156, resetting a form put a customizable `<select>` back on its `selected` option, but the select's button still showed the option picked before.

## What happens

The page has a customizable select (`appearance: base-select`) with `<button><selectedcontent></selectedcontent></button>`. The `Apple` option has the `selected` attribute. Pick `Cherry`, then reset the form. `select.value` goes back to `"apple"`, but `<selectedcontent>` still contains "Cherry", so the user sees the wrong value. It only happens when some option has `selected` (or `defaultSelected = true`); with none, the button is refreshed correctly.

## What should happen, and why

The button should show "Apple". The HTML spec's [reset algorithm for `select`](https://html.spec.whatwg.org/multipage/form-elements.html#the-select-element:concept-form-reset-control) ends with "Update a select's descendant selectedcontent elements given selectElement", every time.

- Chrome 159 and 160 show "Apple"; Chrome 156 shows "Cherry" (tested).
- Safari: WebKit's `HTMLSelectElement::reset()` ends with `updateSelectedContentIfEnabled()` on every reset (WebKit `main` source), so it should be correct. Not run here.
- Firefox 157/159: customizable select is still off (prefs `dom.select.customizable_select.enabled` + `layout.css.appearance-base.enabled`); the repro says "not supported".

## Why it matters

A Reset button, or a framework that resets forms after submit (React 19 `<form action>`), left the visible value out of sync with the real value. Our Select component works around it with a `reset` listener.

## Steps to reproduce

1. Open `repro.html` in Chrome.
2. Pick "Cherry" (or click "Pick Cherry by script, then reset").
3. Click "Reset".
4. Chrome 156/157: FAIL ("Actual: Cherry"). Chrome 158+: PASS.

## Paste-ready crbug fields

Not needed: fixed upstream. For reference:

- Fix: Chromium commit `772c80d437` "Improve edge cases with `<selectedcontent>` updating" (2026-10-15, `refs/heads/main@{#1719267}`, bug 40078978): "Updates `<selectedcontent>` on form.reset()". Implements [whatwg/html#12263](https://github.com/whatwg/html/pull/12263); tests in [wpt#62242](https://github.com/web-platform-tests/wpt/pull/62242).
- M157 branched at 1717349, M158 at 1727472, so the fix shipped in Chrome 158.

## Notes for us

- The repo's Playwright still ships Chromium 156, so keep the `Select.Value` reset workaround (deviation 1 in `memo/developer/select.md`) until the Playwright bump; then remove it with a browser test that resets to a `defaultSelected` option, after checking WebKit CI.
- The `:user-invalid` question in #52 is settled (spec-conformant, reviewer's comment).
- #52 can be closed as "fixed upstream in Chrome 158" once the workaround decision is made.
