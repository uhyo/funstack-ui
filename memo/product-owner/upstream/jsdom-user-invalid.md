### Basic info

- jsdom version: 31.0.1 (30.1.3 is not affected: `CSS.supports` returns `false` there)
- Node.js version: 26.9.0

### Minimal reproduction case

```js
const { JSDOM } = require("jsdom");
const { window } = new JSDOM(`<form><input required><button>Go</button></form>`);
const { document, CSS } = window;
const form = document.querySelector("form");
const input = document.querySelector("input");
form.addEventListener("submit", (e) => e.preventDefault());

console.log(CSS.supports("selector(:user-invalid)")); // true

form.requestSubmit(); // fires "invalid" on the input
console.log(input.matches(":invalid"));      // true
console.log(input.matches(":user-invalid")); // false, expected true

input.value = "ok";
console.log(input.matches(":user-valid"));   // false, expected true
```

### How does similar code behave in browsers?

In Chrome, Firefox and Safari, `requestSubmit()` (or clicking the submit button) sets the input's user validity, so it matches `:user-invalid` while empty and `:user-valid` once filled.

Per HTML, the form submission algorithm sets "user validity" to true for every submittable element before interactive validation (https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#form-submission-algorithm, the step "For each element field in the list of submittable elements whose form owner is form, set field's user validity to true"), and `:user-invalid` / `:user-valid` match elements whose user validity is true (https://html.spec.whatwg.org/multipage/semantics-other.html#selector-user-invalid, https://html.spec.whatwg.org/multipage/semantics-other.html#selector-user-valid). The flag is defined at https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#user-validity and reset by the reset algorithm.

### What happens in jsdom

`:user-invalid` and `:user-valid` parse (they are listed in `lib/jsdom/living/css/values/pseudos.js`), so `CSS.supports("selector(:user-invalid)")` is `true`, but `matchPseudoClassSelector` in `lib/jsdom/living/css/match/selector.js` has no case for them and returns `false` for every element, in `matches()`, `querySelector()`, `closest()` and the cascade (`getComputedStyle`).

The combination breaks feature detection: code that checks `CSS.supports("selector(:user-invalid)")` and falls back to its own "has the user tried to submit" tracking when it is unsupported now trusts a selector that never matches. jsdom 30 answered `false`, so the fallback ran. (Found through a UI library whose form fields stopped showing validation errors in jsdom 31 tests.)

Possible fixes, either of which would help: implement the user validity flag (set by the form submission algorithm and by `form.reset()`, which jsdom already runs, and match the two pseudo-classes from it), or make `CSS.supports` return `false` for pseudo-classes the matcher does not implement.
