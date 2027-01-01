# #345: a form is pending for its own work. Measurements

2027-01-01, on `36d1e49c` (after 0.1.0-beta.29), Chromium, real timing outside `act`. The test
files were temporary and are not in the repository; the harnesses are described here.

## 1. Today, with the library

A `Form.Root` with one `Field`, a `Form.Submit` and an app component that reads
`useFormStatus()`. The form's action awaits 200 ms. Next to the form, a `Button` whose `action`
awaits 1500 ms ("the other save"). Polled every 10 ms from the click on Submit; times in ms.

The result is written in five ways: `urgent` (`setErrors` after the `await`), `wrapped`
(`startTransition(() => setErrors(…))` after the `await`), `early` (`setErrors` before the
`await`), `actionState` (`useActionState`), `none` (no `errors` prop, success only).

| Other save | Result | Root, Submit, Field `data-pending` end | App's `useFormStatus` ends | Error shown, field focused | Reset (success) | `Dialog.Form` closed |
| --- | --- | --- | --- | --- | --- | --- |
| no | any of the five | 209 to 219 | the same | the same | the same | 219 |
| pending | `urgent`, fails | 1481 | 1481 | 1481 | | |
| pending | `wrapped`, fails | 1479 | 1479 | 1479 | | |
| pending | `early`, fails | 1482 | 1482 | 1482 | | |
| pending | `actionState`, fails | 1483 | 1483 | 1483 | | |
| pending | `urgent` / `none` / `actionState`, succeeds | 1487 | 1487 | | 1487 | |
| pending | `none` in a `Dialog.Form`, succeeds | 1480 | 1480 | | 1480 | 1480 |

So today everything of a form waits for the other save, whichever way the result is written. The
Field shows an `errors` entry at the settle, not when the prop arrives, so nothing is shown half.

## 2. React alone

A plain `<form onSubmit>` that does what `Form.Root` does (`preventDefault()` and an async
`startTransition`), a sibling `startTransition(async …)` of 1500 ms as the other save, and an
urgent `setOver(true)` at the end of the action, standing for a library write made when the
action's promise has settled. `returned` stands for a result that the library holds as its own
state and writes there.

| Other save | Result | Result on screen | In the commit of `over` | `useFormStatus` ends |
| --- | --- | --- | --- | --- |
| no | any | 216 | yes | 216 |
| pending | `urgent` | 216 | yes | 1479 |
| pending | `wrapped` | 1488 | **no** | 1488 |
| pending | `early` | 1485 | **no** | 1485 |
| pending | `actionState` | 1478 | (no `over`) | 1478 |
| pending | `returned` (the library's own state) | 216 | yes | 1478 |

What follows:

- React's form status ends with the last pending action, always. It cannot be ended earlier.
- A result written in a transition (before the `await`, in `startTransition`, `useActionState`)
  is held with it. At the commit that follows the action's settle it is not there, so a form
  that settled then would reset although its errors are still to come.
- A write made urgently when the promise has settled is on screen at once, with everything else
  written urgently there. A result the library holds itself is such a write.

## When the reset happens (2027-01-01, after the review of dev/345)

Prototype in plain React (temporary browser test, deleted), Chromium 160 and Firefox 162, the same
in both. A form that intercepts its submit, runs the action in a transition and keeps its own
pending as urgent state; the action takes 200 ms; another component's action of 1.5 s is pending
or not; a second Save is pressed 600 ms after the first. "Settings": `defaultValue={saved}`, and
the action sets `saved` in a transition (a revalidation). "Composer": the default is empty.

| Form | Other action | Reset at the settle (as built) | A: pending ends at the settle, reset at React's commit | P: a success stays pending until React's commit |
| --- | --- | --- | --- | --- |
| settings | pending | "new", then **"old"** from 242 ms; second Save **sends "old"** | "new" throughout; second Save sends "new" | "new", pending until 1522 ms; second Save ignored |
| settings | none | "old" for one frame (227 to 250 ms), then "new" | "new" throughout | "new" throughout |
| composer | pending | empty at 216 ms; second Save sends "" | "hello" until 1476 ms; second Save **sends "hello" again** | pending until 1482 ms, then empty; second Save ignored |
| composer | none | empty at 230 ms | empty at 224 ms | empty at 220 ms |

- As built, the reset runs before React has shown what the submission brought, so it resets to
  the old defaults. With nothing else pending it is still one frame of the old value.
- A never shows old data, but a form whose content is of a finished submission is live: the
  composer's message can be sent twice.
- P has no wrong value and no second send in any row. Its cost is the time: with another action
  pending, a success is pending as long as before #345.
- With nothing else pending, A and P are the same.
