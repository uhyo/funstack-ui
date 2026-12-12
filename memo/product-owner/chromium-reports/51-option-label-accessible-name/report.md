# #51 (part 2): option accessible name ignores `label` when the option has element children

Repro: [`memo/platform-researcher/chromium-reports/51-option-label-accessible-name/repro.html`](../../../platform-researcher/chromium-reports/51-option-label-accessible-name/repro.html)

## Verdict

**Don't file what #51 describes; file the related bug below.**

- #51 as written ("an option is named after its `label` while the select's button shows the option's content") is what the spec requires: "the selectedcontent element will not reflect the content of the label attribute" ([spec](https://html.spec.whatwg.org/multipage/form-elements.html#the-selectedcontent-element)). The picker renders the label ([option contents slot](https://html.spec.whatwg.org/multipage/rendering.html#option-contents-slot)), so the option name "L1" matches what is shown, and the combobox value "Content1" matches the visible button.
- The real bug: when an option has a `label` attribute **and** element children, Chrome renders the label but builds the accessible name from the hidden children.

## In one sentence

`<option label="B-label">B <b>bold</b></option>` is shown as "B-label" but announced as "B bold".

## What happens

A text-only option with `label` gets the label as its name (correct). As soon as the option contains any element (`<b>`, `<span>`), Chrome ignores `label` and names the option from its children, which are not rendered because the label replaces them. This happens with both base-select and native appearance: on a native select the combobox value is "B-label" while the option is named "B bold". Cause: `AXNodeObject::NativeTextAlternative` uses `DisplayLabel()` only when `HasOneTextChild()`, otherwise it falls through to name-from-contents without checking the `label` attribute.

## What should happen, and why

The name should be "B-label". The spec's [option label](https://html.spec.whatwg.org/multipage/form-elements.html#concept-option-label) is the `label` attribute when it is not empty, `option.label` returns "B-label", and the rendering section says the children are not shown when `label` is set. The accessible name then differs from the visible text (WCAG 2.5.3 Label in Name; voice-control users cannot say what they see). Caveat: this markup is non-conforming (with `label`, the content model is Text, or Nothing if `value` is also set), but browsers render it, and the name should match the rendering. Firefox: customizable select is off, no comparison. WebKit: not checked.

## Why it matters

Screen-reader users hear option text that differs from what sighted users see. Our guidance tells people not to put `label` on rich options for this reason.

## Steps to reproduce

1. Open `repro.html` in Chrome and open the select: the picker shows A-label, B-label, C-label, D-label.
2. DevTools, Elements panel: select each `<option>`, open the Accessibility tab (or use chrome://accessibility, or a screen reader).
3. B, C and D are named "B bold", "C in a span", "D bold with value". A (text only, the control case) is "A-label".

## Paste-ready crbug fields

- **Title:** `Option accessible name ignores the label attribute when the option has element children`
- **Component:** Blink>Accessibility
- **Chrome version tested:** 160.0.8195.7 (also 156)
- **OS:** Linux
- **Description:**

```
Steps: open the attached repro.html, open the select, and inspect each option's accessible name (DevTools Accessibility pane or chrome://accessibility).
<option label="B-label">B <b>bold</b></option>

Expected: name "B-label". The picker renders the label attribute (https://html.spec.whatwg.org/multipage/rendering.html#option-contents-slot) and option.label is "B-label" (https://html.spec.whatwg.org/multipage/form-elements.html#concept-option-label).
Actual: name "B bold", taken from children that are not rendered. Text-only options are correct.

Same with native appearance: the combobox value is "B-label" but the option is named "B bold".
Cause: AXNodeObject::NativeTextAlternative uses DisplayLabel() only when HasOneTextChild(); otherwise it falls through to name-from-contents without checking the label attribute.
The markup is non-conforming (the content model is Text or Nothing when label is set), but the name should still match what is rendered.
```

## Notes for us

- Verified with CDP `Accessibility.getFullAXTree` in Chromium 156 and 160 (scratch probes `sel/ax2.mjs`, `sel/ax3.mjs`).
- `docs/research/select-combobox.md` §2: mark the "label vs content" observation as spec behaviour; the "rich content + label" sentence there is this bug.
- A screen-reader check would confirm what is announced, but the AX tree is already clear.
