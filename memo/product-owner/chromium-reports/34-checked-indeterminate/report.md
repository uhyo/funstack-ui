# #34 (Chromium part): `:checked` does not match a checked + indeterminate checkbox

Repro: [`memo/platform-researcher/chromium-reports/34-checked-indeterminate/repro.html`](../../../platform-researcher/chromium-reports/34-checked-indeterminate/repro.html)

## Verdict

**Don't file.** The specs conflict and the question is open at the CSS working group (CSSWG):
https://github.com/w3c/csswg-drafts/issues/9706, opened by a Chromium engineer and discussed in
July 2026 without a resolution. Chromium already knows: its copy of the WPT has a
failure baseline. Follow the issue; if anything, add our use case there.

## In one sentence

When a checkbox is both `checked` and `indeterminate`, Chromium matches only `:indeterminate`,
while Firefox and Safari also match `:checked`.

## What happens

`cb.checked = true; cb.indeterminate = true;` → Chromium: `:checked` false, `:indeterminate`
true. Firefox 157: both true. WebKit (source): both true since WebKit PR #21157. Chromium code
(`selector_checker.cc`) excludes indeterminate on purpose, with a comment citing the CSS spec.

## What should happen, and why

- HTML says match: `:checked` matches "input elements whose type attribute is in the Checkbox
  state and whose checkedness state is true"
  (https://html.spec.whatwg.org/multipage/semantics-other.html#selector-checked). WPT
  `html/semantics/selectors/pseudo-classes/checked-indeterminate.window.js` expects both.
- The CSS Selectors 4 draft says the opposite (§12.2.1,
  https://drafts.csswg.org/selectors-4/#checked): the three states "are mutually exclusive"
  and "being indeterminate wins over being checked/unchecked". Tab Atkins (spec editor)
  favours exclusivity; Anne van Kesteren (HTML) says Gecko/WebKit are correct per HTML.
  CSSWG minutes 2026-07-29: "Need to bring HTML and a11y and UX people into this discussion."

## Why it matters

Styling a "select all" checkbox: `:checked` alone misses the mixed state in Chromium only.
Our library recommends `[data-checked]`, which is the same in every browser.

## Steps to reproduce

Open `repro.html`. Chromium: ":checked = false … FAIL". Firefox: PASS.

## Paste-ready crbug fields

None: don't file while CSSWG #9706 is open.

## Notes for us

- Probe `probes/22-chromium-reports/repros.cjs`.
- Keep recommending `[data-checked]`.
- The jsdom part of #34 and the react-dom radio comment are separate and not covered here.
