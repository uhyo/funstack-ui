# #357: buttons that must not run together. Recipe against a small API

2027-01-01, on `36d1e49c`, Chromium, real timing outside `act`. The test file was temporary.

Evidence: `memo/product-owner/dogfood-13-b-clinic.md`, "Mark arrived / Mark done": the second
button could be clicked while the first ran, two requests on the same rows, the end state
depended on which came back last. The app's fix was a `useOptimistic` flag and `disabled`.

## 1. Measured: two `Button`s with an action of 400 ms

"Other save": a third Button's action of 1.5 s (which the library sees), or the app's own
`startTransition(async …)` of 1.5 s (which it does not). Reject is clicked 100 ms after Approve,
or in the same task.

| Code | Other save | Reject clicked later | Same task | Reject shows disabled | 600 ms after the click (Approve's work ended at 400) |
| --- | --- | --- | --- | --- | --- |
| nothing | any | **runs** | runs | never | |
| `useOptimistic` flag + `disabled` on both | none | not run | runs | after 4 ms | enabled again |
| the same | the library's | not run | | after 5 ms | **still disabled** (until 1.5 s) |
| the same | the app's | not run | | after 4 ms | **still disabled**, Approve still pending |
| `useState` flag + `disabled` on both | none | **runs** | runs | never | |
| the same | the library's | not run | | after 4 ms | enabled again |
| the same | the app's | **runs** | | never | |

While it runs, with the `useOptimistic` recipe: Reject is natively `disabled` with
`data-disabled`; Approve has `data-pending` and `data-disabled`, `aria-disabled="true"`, no
native `disabled`, and keeps the focus. A failure of Approve enables both again.

## 2. What the recipe costs

1. Three things to know: optimistic state and not `useState`; set it at the start of every
   action; `disabled` on every button.
2. The `useState` version looks right only while something else is pending. It is the version
   a developer writes first.
3. With another save pending the pair stays disabled after its own work has ended, until that
   save ends: React ends an optimistic value with the last pending action. Since beta.29 every
   control's own pending ends with its own work; this would be the exception, in app code.
4. The running button is disabled as well, so it gets the disabled look on top of the pending
   one, unless the app writes one condition per button.

## 3. The small API

`<ExclusiveActions>` around the triggers (conventions 2.5.2). No state and no prop at the call
site. The other button is `aria-disabled="true"` with `data-disabled`, focusable, for as long as
the running one ignores its own repeat: it ends with the promise. The guard is a ref, so the
same-task row is one run too. Cost: one export, one rule (which parts are members).

## 4. Recommendation

The API, with the recipe documented next to it for triggers that no parent can wrap. Reasons:
points 2 and 3 above are not a matter of wording, and the library already has the state that
the recipe cannot reach from outside (the urgent end of a trigger's own guard).
