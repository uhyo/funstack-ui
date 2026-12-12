# #51 (part 1): `button.type` is "submit" for the button inside a `<select>`

Repro: [`memo/platform-researcher/chromium-reports/51-select-button-type/repro.html`](../../../platform-researcher/chromium-reports/51-select-button-type/repro.html)

## Verdict

**File it.** No existing crbug found.

## In one sentence

A `<button>` without a `type` attribute that is the first child of a `<select>` reports `type === "submit"` and `willValidate === true` in Chrome; the spec says `"button"` and `false`.

## What happens

With customizable select markup (`<select><button><selectedcontent></selectedcontent></button>…`), the inner button's `type` property returns `"submit"` and `willValidate` is `true` in Chrome 160. Its behaviour is otherwise right: clicking it does not submit the form and it does not match `:default`. Only the reported values are wrong.

## What should happen, and why

- [Spec, submit button](https://html.spec.whatwg.org/multipage/form-elements.html#concept-submit-button): a button with no `type` attribute is in the Auto state, and is a submit button only if "the parent node is not a select element". A button that is not a submit button is barred from constraint validation, so `willValidate` is false.
- [Spec, `type` getter](https://html.spec.whatwg.org/multipage/form-elements.html#dom-button-type): if not a submit button and in the Auto state, return `"button"`.
- Firefox fixed this in [bug 2064013](https://bugzilla.mozilla.org/show_bug.cgi?id=2064013) (Firefox 156); Firefox 157 and 159 return `"button"` / `false` (tested).
- WebKit `main`: `HTMLButtonElement::computeType()` returns Button when the parent is a select.

## Why it matters

Code that checks `button.type === "submit"` (form libraries, analytics, tests) misclassifies this button. Our library renders `type="button"` explicitly to avoid it.

## Steps to reproduce

1. Open `repro.html` in Chrome. The checks run on load.
2. Chrome 160: FAIL ("type submit, willValidate true"). Firefox: PASS.

## Paste-ready crbug fields

- **Title:** `button.type returns "submit" for the button inside a customizable <select> (spec: "button")`
- **Component:** Blink>Forms>Select
- **Chrome version tested:** 160.0.8195.7 (also 156, 159)
- **OS:** Linux
- **Description:**

```
Steps:
1. Open the attached repro.html:
   <form><select><button><selectedcontent></selectedcontent></button><option>Apple</option></select></form>
2. Read button.type and button.willValidate for the button inside the select.

Expected: "button" and false. A button without a type attribute whose parent is a select is not a submit button (https://html.spec.whatwg.org/multipage/form-elements.html#concept-submit-button), so the type getter returns "button" (https://html.spec.whatwg.org/multipage/form-elements.html#dom-button-type) and the button is barred from constraint validation.

Actual: "submit" and true. Clicking does not submit and :default does not match (CanBeSuccessfulSubmitButton() already checks OwnerSelect()); only the IDL value and willValidate are wrong.

Firefox fixed this in bug 2064013 (Firefox 156). WebKit's HTMLButtonElement::computeType() returns Button when the parent is a select. Chromium's HTMLButtonElement::ParseAttribute only special-cases command/commandfor (crbug 419496490). WPT select-button-behaviors.html does not assert .type; a WPT assertion would help.
```

## Notes for us

Confirmed in Chromium 156, 159, 160. Keep rendering `type="button"`; do not assert `.type` in tests.
