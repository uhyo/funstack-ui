# #58 (Chromium part): vertical range input, ArrowRight direction

Repro: [`memo/platform-researcher/chromium-reports/58-vertical-range-arrows/repro.html`](../../../platform-researcher/chromium-reports/58-vertical-range-arrows/repro.html)

## Verdict

**Don't file to Chromium.** Chromium already does what the ARIA guidance says (ArrowRight
increases). No spec defines the keys. Firefox is the outlier; reporting to Firefox would be a
separate decision.

## In one sentence

On a bottom-to-top vertical slider, ArrowRight increases the value in Chromium (and WebKit) but
decreases it in Firefox.

## What happens

Slider A (`writing-mode: vertical-lr; direction: rtl`, max at top), value 50:

- Chromium 156/160: Right 51, Left 49, Up 51, Down 49.
- Firefox 157: Right **49**, Left **51**, Up 51, Down 49.
- WebKit (source, not run): Right increases, Up increases.

Slider B (top-to-bottom, `direction: ltr`): Chromium Up 49 / Down 51 (moves the thumb the way
the arrow points); Firefox Up 51 / Down 49. Chromium maps "increase" to the inline-end or
line-over side (`RangeInputType::HandleKeydownEvent`), so ArrowRight always increases a vertical
slider.

## What should happen, and why

- HTML does not specify keyboard UI for controls; whatwg/html#9846 (vertical number input keys)
  was closed as up to the browser.
- WAI-ARIA APG Slider: "Right Arrow: Increase the value", "Up Arrow: Increase the value"
  (https://www.w3.org/WAI/ARIA/apg/patterns/slider/). Chromium follows that for slider A.

## Why it matters

Keyboard users get opposite results across browsers. Our library handles Left/Right itself on
vertical sliders.

## Steps to reproduce

Open `repro.html`, focus slider A, press ArrowRight. Chromium: PASS; Firefox: FAIL.

## Paste-ready crbug fields

None.

## Notes for us

- Probe `probes/22-chromium-reports/repros.cjs`.
- If anything is reported, report it to Firefox (Core > Layout: Form Controls): ArrowRight
  decreases a bottom-to-top slider. No existing Firefox bug found in a quick Bugzilla search.
- Slider B shows a second difference (Up on a top-to-bottom slider). Nobody agrees on it and
  APG says Up increases, which Firefox does, so it isn't worth filing anywhere.
- The React form-reset and Firefox ariaNotify items of #58 are not covered here.
