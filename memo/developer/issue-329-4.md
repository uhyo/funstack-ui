# #329 step 4: one callback for a controlled overlay

What is not obvious from the code, for step 5 and later work.

- **A fact and a promise.** `async (open) => { await save(); setOpen(open) }` as the only callback also
  hears Escape. Re-opening at once, as for `onOpenChange`, would flash the popup for the length of
  the save. `factUnanswered` (`use-overlay-root.ts`) keeps it hidden with its content mounted.
  Reporting the fact as adopted instead would have unmounted the content of a parent that refuses.
- **Two transitions have no order.** React 19.3 renders the lanes of transition updates one at a time,
  lowest first, and hands ten out in turn: on the wrap, the later update commits first. A
  `startTransition` that must not overtake the app's own needs a deferred value (a lower lane), as
  the end of that wait has. The bug showed in one run of CI and never locally, because the lane
  depends on how many transitions ran before. The rows move the lane on purpose; do that for any
  rule about the order of two transitions.
- **`told` counts as in flight.** With `onOpenChange` alone nothing is dispatched, so without it a popup
  found open at hydration was told twice under StrictMode, and hidden before the parent answered.
- **`wouldAsk` needs `isActionPending()`.** Without it, a request that React holds for a reason that
  the library cannot see (the app's own async transition) is asked twice. Only the row "not while
  React holds an answer the library cannot see coming" fails without it.
- **`wasShown`.** A popup that was shown reports its hide through its own event; one whose content was
  still loading never will.
- **HoverCard "heard twice"** in the prototype was an open and a fact, not one fact twice.
- A mutation script must read stderr: vitest writes its FAIL lines there. My first run read only
  stdout and called every mutant a survivor. Restore the source also when the script is killed.

Seen, not changed:

- A router-owned `open` whose callback returns no promise may still flash after Escape (3.9.4).
- `slider-readonly` ("readOnly turned on while a step is pending cancels nothing") and
  `use-form-reset` ("sees React's automatic reset") failed once in a full run under load. They passed
  in 7 isolated runs and in every later full run. The cause is not known.
