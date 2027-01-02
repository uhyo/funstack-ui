# #382, #383, #386: reset and kept drafts (2027-01-03)

- Rules: conventions 3.3.1 rules 10 and 11. Code: `save(..., valid)` in the three text controls,
  `useStepCommit.commit` for NumberField and Slider, `internal/form/use-left-draft.ts` for rule 11.
- `writeAfterReset` (`use-native-group-reconciliation.ts`): an action that refuses a reset in the same
  event changes no prop, so react-dom does not write the DOM back.
- jsdom: a synchronous `rerender` after a transition can leave `useDeferredValue` one render behind
  for good ("A component suspended inside an `act` scope"), so `pending` stays true. Use
  `await act(async () => rerender(...))`.
- The browser test page is an iframe of 414 by 896: a `mouse.click` outside it hits vitest's page.
- Clear during a pending save that fails brings the text back as an unsaved draft (rule 11 as written).
- #386: the text is read from the rendered `Field.Error` (`shown-text.ts`). CSS `::before` text is not in it.
