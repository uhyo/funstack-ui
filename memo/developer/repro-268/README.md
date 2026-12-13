# jsdom 31: `CSS.supports` claims `:user-invalid`, the selector never matches

Repro for funstack-ui #268, with no FUNSTACK UI or React: plain jsdom. It pins jsdom 31.0.1 (`jsdom`)
and 30.1.3 (`jsdom30`, an npm alias) and runs the same checks in both. This folder is not part of the
pnpm workspace (`pnpm-workspace.yaml` lists `packages/*` only); use npm here.

```sh
cd memo/developer/repro-268
npm install
node repro.mjs   # exit code 1 while jsdom claims support it does not have
```

## Outcome (2026-12-13): fixed in jsdom 31.1.0

jsdom/jsdom#4484 ("Implement `:user-invalid` / `:user-valid`") closed 2026-12-10; jsdom 31.1.0
(release note: "Added support for `:user-valid` and `:user-invalid` after a submit button is
activated or `form.requestSubmit()` is called") and 31.2.0 pass every required row of `repro.mjs`
(checked with npm aliases for 31.0.1, 31.1.0 and 31.2.0 side by side: 31.0.1 fails 3 of 5, 31.1.0
and 31.2.0 fail 0 of 5; the synthetic type-clear-blur row stays `false`, n/a). The draft upstream
issue below was never needed. `packages/ui` moved to jsdom `^31.2.0` (branch `dev/268`): the
`CSS.supports` stub left `src/__tests__/vitest.setup.ts`, the fallback rows moved to
`src/field/field-fallback.test.tsx`, and the Field docs page tells jsdom 31.0.x users to upgrade
(the stub stays there for those who cannot). This folder still pins 31.0.1 to keep the repro.

## What it checks

A document with a `required` `<input>` in a `<form>` (plus a submit button and an
`input:user-invalid { color: red }` rule):

1. `CSS.supports("selector(...)")` for `:user-invalid`, `:user-valid`, `:invalid`, `:popover-open`
   and a made-up pseudo-class (the control: it is `false`, so `selector()` is not blanket `true`).
2. How the selector APIs treat `:user-invalid`: `matches()`, `closest()`, `querySelector()`,
   `querySelectorAll()` (they parse it and return false / null / 0; none throws, unlike a made-up
   pseudo-class, which throws `SyntaxError`).
3. The states where HTML sets the element's user validity to true, comparing `:invalid`,
   `:user-invalid` and `:user-valid`. Every row also checks that `querySelector()`, `closest()` and
   the computed style of the rule agree with `matches()` (they do in both versions).

What can and cannot be simulated in jsdom:

- **Submission attempt: simulated, deterministic.** `form.requestSubmit()` and a submit button's
  `click()` both run the form submission algorithm, whose step "For each element field in the list
  of submittable elements whose form owner is form, set field's user validity to true" comes before
  interactive validation. jsdom runs that validation (one `invalid` event fires), so it is in the
  algorithm, and the input must match `:user-invalid` afterwards. These are the FAIL rows.
- **Typing, then leaving the field: cannot be simulated.** HTML sets user validity when the user
  agent commits a value change on the user's behalf (and fires `change`). jsdom has no user input;
  script-dispatched `input` / `change` events (what `@testing-library/user-event` sends) are
  untrusted, and the spec does not require them to set the flag (browsers ignore them too). The row
  is printed as `n/a` for information only.
- `form.reset()` sets user validity back to false; it is checked as a PASS row in between.

Not checked: `<select>` and `<textarea>` (same flag, same matcher), `:user-valid` / `:user-invalid`
in `@supports selector()` rules in a stylesheet.

## Output (Node 26.9.0, 2026-12-05)

```

=== jsdom 31.0.1 ===

CSS.supports:
┌─────────┬─────────────────────────────┬─────────┐
│ (index) │ query                       │ result  │
├─────────┼─────────────────────────────┼─────────┤
│ 0       │ 'selector(:user-invalid)'   │ 'true'  │
│ 1       │ 'selector(:user-valid)'     │ 'true'  │
│ 2       │ 'selector(:invalid)'        │ 'true'  │
│ 3       │ 'selector(:popover-open)'   │ 'true'  │
│ 4       │ 'selector(:no-such-pseudo)' │ 'false' │
└─────────┴─────────────────────────────┴─────────┘
Selector APIs on a fresh required, empty input (all false/null is correct here):
┌─────────┬────────────────────────────────────────────┬──────────────────────┐
│ (index) │ call                                       │ result               │
├─────────┼────────────────────────────────────────────┼──────────────────────┤
│ 0       │ 'input.matches(":user-invalid")'           │ 'false'              │
│ 1       │ 'input.closest(":user-invalid")'           │ 'null'               │
│ 2       │ 'document.querySelector(":user-invalid")'  │ 'null'               │
│ 3       │ 'querySelectorAll(":user-invalid").length' │ '0'                  │
│ 4       │ 'input.matches(":no-such-pseudo")'         │ 'throws SyntaxError' │
└─────────┴────────────────────────────────────────────┴──────────────────────┘
User validity scenarios (required <input> in a <form>), expected = :user-invalid / :user-valid:
┌─────────┬────────────────────────────────────────────┬──────────┬───────────────┬─────────────┬─────────────────┬────────┐
│ (index) │ step                                       │ :invalid │ :user-invalid │ :user-valid │ expected        │ result │
├─────────┼────────────────────────────────────────────┼──────────┼───────────────┼─────────────┼─────────────────┼────────┤
│ 0       │ 'initial (empty, required)'                │ true     │ false         │ false       │ 'false / false' │ 'PASS' │
│ 1       │ 'type, clear, blur (synthetic events) [1]' │ true     │ false         │ false       │ 'true / false'  │ 'n/a'  │
│ 2       │ 'form.requestSubmit() (invalid events: 1)' │ true     │ false         │ false       │ 'true / false'  │ 'FAIL' │
│ 3       │ 'form.reset()'                             │ true     │ false         │ false       │ 'false / false' │ 'PASS' │
│ 4       │ 'submit button .click()'                   │ true     │ false         │ false       │ 'true / false'  │ 'FAIL' │
│ 5       │ 'then value = "ok"'                        │ false    │ false         │ false       │ 'false / true'  │ 'FAIL' │
└─────────┴────────────────────────────────────────────┴──────────┴───────────────┴─────────────┴─────────────────┴────────┘
[1] untrusted script events: the spec does not require them to set user validity (n/a).
querySelector(), closest() and a `input:user-invalid { color }` rule agree with matches() in every row.

=== jsdom 30.1.3 ===

CSS.supports:
┌─────────┬─────────────────────────────┬─────────┐
│ (index) │ query                       │ result  │
├─────────┼─────────────────────────────┼─────────┤
│ 0       │ 'selector(:user-invalid)'   │ 'false' │
│ 1       │ 'selector(:user-valid)'     │ 'false' │
│ 2       │ 'selector(:invalid)'        │ 'false' │
│ 3       │ 'selector(:popover-open)'   │ 'false' │
│ 4       │ 'selector(:no-such-pseudo)' │ 'false' │
└─────────┴─────────────────────────────┴─────────┘
Selector APIs on a fresh required, empty input (all false/null is correct here):
┌─────────┬────────────────────────────────────────────┬──────────────────────┐
│ (index) │ call                                       │ result               │
├─────────┼────────────────────────────────────────────┼──────────────────────┤
│ 0       │ 'input.matches(":user-invalid")'           │ 'false'              │
│ 1       │ 'input.closest(":user-invalid")'           │ 'null'               │
│ 2       │ 'document.querySelector(":user-invalid")'  │ 'null'               │
│ 3       │ 'querySelectorAll(":user-invalid").length' │ '0'                  │
│ 4       │ 'input.matches(":no-such-pseudo")'         │ 'throws SyntaxError' │
└─────────┴────────────────────────────────────────────┴──────────────────────┘
User validity scenarios (required <input> in a <form>), expected = :user-invalid / :user-valid:
┌─────────┬────────────────────────────────────────────┬──────────┬───────────────┬─────────────┬─────────────────┬────────┐
│ (index) │ step                                       │ :invalid │ :user-invalid │ :user-valid │ expected        │ result │
├─────────┼────────────────────────────────────────────┼──────────┼───────────────┼─────────────┼─────────────────┼────────┤
│ 0       │ 'initial (empty, required)'                │ true     │ false         │ false       │ 'false / false' │ 'PASS' │
│ 1       │ 'type, clear, blur (synthetic events) [1]' │ true     │ false         │ false       │ 'true / false'  │ 'n/a'  │
│ 2       │ 'form.requestSubmit() (invalid events: 1)' │ true     │ false         │ false       │ 'true / false'  │ 'FAIL' │
│ 3       │ 'form.reset()'                             │ true     │ false         │ false       │ 'false / false' │ 'PASS' │
│ 4       │ 'submit button .click()'                   │ true     │ false         │ false       │ 'true / false'  │ 'FAIL' │
│ 5       │ 'then value = "ok"'                        │ false    │ false         │ false       │ 'false / true'  │ 'FAIL' │
└─────────┴────────────────────────────────────────────┴──────────┴───────────────┴─────────────┴─────────────────┴────────┘
[1] untrusted script events: the spec does not require them to set user validity (n/a).
querySelector(), closest() and a `input:user-invalid { color }` rule agree with matches() in every row.

Summary (Node v26.9.0):
┌─────────┬──────────┬─────────────────────────────────────────┬───────────────────────┬─────────────────────────────────────┐
│ (index) │ jsdom    │ CSS.supports("selector(:user-invalid)") │ required rows failing │ consistent?                         │
├─────────┼──────────┼─────────────────────────────────────────┼───────────────────────┼─────────────────────────────────────┤
│ 0       │ '31.0.1' │ true                                    │ '3 of 5'              │ 'NO: claims support, never matches' │
│ 1       │ '30.1.3' │ false                                   │ '3 of 5'              │ 'yes'                               │
└─────────┴──────────┴─────────────────────────────────────────┴───────────────────────┴─────────────────────────────────────┘
```

jsdom 30.1.3 is consistent: its `CSS.supports` answers `false` for every `selector()` query (even
`:invalid`), and jsdom 26 to 29 have no `CSS.supports` at all (checked 26.1.0, 27.4.0, 28.1.0,
29.1.1). jsdom 31 parses `selector()` and answers from its parser, so `:user-invalid` became
"supported" without a matcher behind it.

## Why (from reading the jsdom 31.0.1 source)

- `lib/jsdom/living/css/match/support.js`: a `<supports-selector-fn>` condition returns `true` as
  soon as it parses.
- `lib/jsdom/living/css/values/pseudos.js` lists `user-invalid` and `user-valid` among the form
  pseudo-classes, so they parse.
- `lib/jsdom/living/css/match/selector.js`, `matchPseudoClassSelector`: the `switch` has cases for
  `invalid`, `valid` and the other form pseudo-classes, but none for `user-invalid` /
  `user-valid`; they reach `default: return false`.

Other names in the same situation (in `pseudos.js`, no case in `selector.js`), **from source
reading only, not exercised by the repro** except `:popover-open`: `autofill`, `popover-open`,
`visited`, `hover`, `active`, `interest-source`, `interest-target`, `stalled`, `volume-locked`,
`snapped*`, `current`, `future`, `past`, `animated-image`, `target-after`, `target-before`,
`target-current`, `xr-overlay`, `first-of-page`, `last-of-page`, `start-of-page`, and the functions
`nth-col()`, `nth-last-col()`, `nth-of-page()`, `current()`, `state()`. Several of those describe
states jsdom never enters (no pointer, no layout, no media), where `false` is the right answer for
`matches()` but `CSS.supports` still says yes. Verified for `:popover-open` only: jsdom 31 has no
Popover API (`showPopover` is undefined) yet `CSS.supports("selector(:popover-open)")` is `true`
(row 3 above). `:user-invalid` / `:user-valid` differ from those: jsdom does run the submission
algorithm that sets the flag, so it could match them.

## Existing upstream reports (checked 2026-12-05, read-only)

`gh search issues --repo jsdom/jsdom` for `user-invalid`, `user-valid`, `":user-invalid"`,
`"CSS.supports"`, `CSS.supports selector`, `userInvalid`: **no existing report** of this bug.
Related but different:

- jsdom issue 3721 (open): "Implement popover attribute and related APIs".
- jsdom issue 3851 (open): "Implement `:modal` pseudo-class".
- jsdom issue 2898 (closed): "form submitted despite required input" (interactive validation; the
  algorithm now validates, as row 2's `invalid` event shows).

## Draft upstream issue (for a human to file; not filed)

**Title:** `CSS.supports("selector(:user-invalid)")` is true in jsdom 31, but `:user-invalid` /
`:user-valid` never match

**Body:**

> ### Basic info
>
> - jsdom version: 31.0.1 (30.1.3 is not affected: `CSS.supports` returns `false` there)
> - Node.js version: 26.9.0
>
> ### Minimal reproduction case
>
> ```js
> const { JSDOM } = require("jsdom");
> const { window } = new JSDOM(`<form><input required><button>Go</button></form>`);
> const { document, CSS } = window;
> const form = document.querySelector("form");
> const input = document.querySelector("input");
> form.addEventListener("submit", (e) => e.preventDefault());
>
> console.log(CSS.supports("selector(:user-invalid)")); // true
>
> form.requestSubmit(); // fires "invalid" on the input
> console.log(input.matches(":invalid"));      // true
> console.log(input.matches(":user-invalid")); // false, expected true
>
> input.value = "ok";
> console.log(input.matches(":user-valid"));   // false, expected true
> ```
>
> ### How does similar code behave in browsers?
>
> In Chrome, Firefox and Safari, `requestSubmit()` (or clicking the submit button) sets the input's
> user validity, so it matches `:user-invalid` while empty and `:user-valid` once filled.
>
> Per HTML, the form submission algorithm sets "user validity" to true for every submittable
> element before interactive validation
> (https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#form-submission-algorithm,
> the step "For each element field in the list of submittable elements whose form owner is form,
> set field's user validity to true"), and `:user-invalid` / `:user-valid` match elements whose
> user validity is true
> (https://html.spec.whatwg.org/multipage/semantics-other.html#selector-user-invalid,
> https://html.spec.whatwg.org/multipage/semantics-other.html#selector-user-valid). The flag is
> defined at https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#user-validity
> and reset by the reset algorithm.
>
> ### What happens in jsdom
>
> `:user-invalid` and `:user-valid` parse (they are listed in `lib/jsdom/living/css/values/pseudos.js`),
> so `CSS.supports("selector(:user-invalid)")` is `true`, but `matchPseudoClassSelector` in
> `lib/jsdom/living/css/match/selector.js` has no case for them and returns `false` for every
> element, in `matches()`, `querySelector()`, `closest()` and the cascade (`getComputedStyle`).
>
> The combination breaks feature detection: code that checks
> `CSS.supports("selector(:user-invalid)")` and falls back to its own "has the user tried to submit"
> tracking when it is unsupported now trusts a selector that never matches. jsdom 30 answered
> `false`, so the fallback ran. (Found through a UI library whose form fields stopped showing
> validation errors in jsdom 31 tests.)
>
> Possible fixes, either of which would help: implement the user validity flag (set by the form
> submission algorithm and by `form.reset()`, which jsdom already runs, and match the two
> pseudo-classes from it), or make `CSS.supports` return `false` for pseudo-classes the matcher does
> not implement.
