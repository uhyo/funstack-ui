# #70 (b): typing "1,5" in a number input gives 15 (English UI)

Repro: [`memo/platform-researcher/chromium-reports/70-number-comma/repro.html`](../../../platform-researcher/chromium-reports/70-number-comma/repro.html)

## Verdict

**Don't file.** Chrome deliberately filters out keystrokes that aren't number characters for the
UI locale, and the spec lets browsers restrict what the user can type. The result is visible
(the field shows "15"), not silent as our issue said.

## In one sentence

With Chrome's UI in English, the comma key does nothing in `<input type=number>`, so "1,5"
becomes 15.

## What happens

In an en-US UI, Chrome drops the "," keystroke (and a pasted ","). Typing `1,5` leaves `15` in the
field, value "15", not invalid. `1,234` becomes `1234` (what an English user wants). With a German
or French UI the comma is the decimal separator and you get 1.5. Firefox keeps the comma, shows
`1,5` and sets `validity.badInput`. Code: `NumberInputType::FilterBeforeTextInserted` →
`Locale::StripInvalidNumberCharacters`.

## What should happen, and why

The spec doesn't say. HTML only requires that the value never becomes an invalid number string
(https://html.spec.whatwg.org/multipage/input.html#number-state-(type=number)); how input is
localised and filtered is up to the browser. Firefox flags it instead (badInput); Chrome's
filtering is a design choice.

## Why it matters

A user who types a European decimal ("1,5") in an English-UI Chrome gets 15 without an error.
Our NumberField parses text itself and rejects `1,5` under English, so it isn't affected.

## Steps to reproduce

1. Set Chrome's UI language to English (US). Open `repro.html`.
2. Type `1,5` in the field. The field shows `15`; the result line says FAIL (Firefox: PASS).

## Paste-ready crbug fields (only as a feature request, if you disagree with the verdict)

- **Title:** <input type=number> drops a typed comma in an English UI, turning "1,5" into 15 without any validity error
- **Component:** Blink>Forms>Number
- **Chrome version tested:** 160.0.8195.7 (also 156.0.8078.4)
- **OS:** Linux
- **Description:**

```
Steps: Chrome UI in English (US); open repro.html; type 1,5.
Expected: like Firefox, keep "1,5" and set validity.badInput, so the page can tell the user.
Actual: the comma keystroke is discarded; value "15", valid.
```

## Notes for us

- Probe `probes/22-chromium-reports/number-comma.cjs` (output .txt). Chromium does fire
  `beforeinput` with data "," but no `input` for it.
- Our wave6 research and #70 said "silently parsed"; wave6.md is corrected.
- Firefox bug 1398528 asks Firefox to filter like Chrome does, so the browsers disagree on purpose.
