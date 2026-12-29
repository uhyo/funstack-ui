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
- **A refusal and a held answer look the same.** `openChangeAction` was called, returned nothing and
  `open` did not change: "no", or a router's transition behind a save. An earlier version asked again
  there (`wouldAsk`); with `history.back()` two clicks on Close went back two pages. Only
  `details.reject()` can tell them apart.
- **`history.back()` in Firefox.** The `navigate` event comes 10 to 25 ms after the call, in Chromium
  1 to 9 ms. On a page that renders for 60 ms the popup came back for about 140 ms (Popover, Menu).
  A wait of 100 ms fixed every row and broke 262 others, and was not taken (team lead's decision,
  2026-12-29). `navigation.back().finished` is the documented form.
- **A synchronous `act(() => ...)` can strand the end of the wait.** Its last step is a deferred render
  that an effect starts. React left that render in the queue of the finished `act` for good, and the
  popup did not come back. `await act(async () => ...)` and code outside `act` are fine.
- **Test cleanups are not awaited.** An `onCleanup` that resets the URL after a `sleep` runs in the
  next test and closes its popup. `history.replaceState` there must be synchronous.
- **The guards in `menu-trigger.tsx`** look redundant (`requestOpen` has its own). They stop an ignored
  key from leaving its focus target behind for the next open that a script makes.
- **`wasShown`.** A popup that was shown reports its hide through its own event; one whose content was
  still loading never will.
- **HoverCard "heard twice"** in the prototype was an open and a fact, not one fact twice.
- A mutation script must read stderr: vitest writes its FAIL lines there. My first run read only
  stdout and called every mutant a survivor. Restore the source also when the script is killed.

Seen, not changed:

- FUNSTACK Router uses `intercept()` with its default focus reset, so after a routed dismissal of a
  Dialog or Drawer the focus is on `<body>`, not on the Trigger. A Close part has the same effect.
- `slider-readonly` ("readOnly turned on while a step is pending cancels nothing") and
  `use-form-reset` ("sees React's automatic reset") failed once in a full run under load. They passed
  in 7 isolated runs and in every later full run. The cause is not known.
