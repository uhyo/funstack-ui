# #293 the event log beyond the overlays (branch dev/293)

Design: conventions 16.5, 16.7, 16.8. Measurements and amended rules: the CHANGELOG entry
"#293 ... implemented".

## Working notes

- `emitRequest` (`internal/action/event-log.ts`) is the only place a value is withheld. A new
  typed state passes `typed: () => input` in `log`; nothing else is needed.
- A new state: `log` is a required key, `event-log-inventory.test.ts` wants a row in
  `__tests__/event-log-rows.tsx` (or an exclusion with a reason).
- `use-details-log.ts` lives in `action/` because of the layering (it emits). The press is kept as
  the event and `defaultPrevented` is read at the `toggle`: React's root listener runs later.
- Mutation script and benchmark: session scratchpad `bench293` (`mut.py`, `entry.tsx`, `run.mjs`).
  Browser failures are on stderr, so a script that reads only stdout reports false survivors.
- React's "called use() to suspend in a previous render" in the jsdom output is from a suspending
  test of `tree.test.tsx`, on master too. The default local reporter hides console output; run
  through turbo to see it.

## Final report

**Grid `sort`** (lead's decision): `GridSortChangeDetails` gained `reason`, always `"activate"`
today, and the state logs like the others.

**The "create new" recipe keeps `new:${query}`.** Tried a constant `new` with the text read from the
controlled input text, single and multiple. The same: the active option as the query changes, the
pending label, a rejected create, a second create after the first. Worse: a second create while
the first is being saved. Single: it is already the intended value, so nothing is dispatched; the
Input shows `Create "Cat"`, only Bob is created and Bob ends up selected. Multiple: the pick
toggles the pending `new` off, so Bob's chip goes and Cat is never created.

**Differences from the design as accepted** (amended in the design documents): the emit is after
the props are read; one `typed` function instead of `typed` + `secret`; the mount check runs when
the ref attaches; a cancelled press is read at the `toggle`; the state rows are one shared table.

**Privacy.** `event-log-privacy.test.tsx`: keys absent (own keys compared), text searched for in the
whole entry; resets, mount values, custom text, picks and removed chips of a Combobox, inherited
and switched-off `typedValues`, `type="password"`, the five tokens, a shown password with its
token. 26 of 26 mutations killed (18 on withholding, 8 on the emit and the `<details>` facts).

**Findings to know.**
- A "create new" option (docs recipe) has the query in its `value`: chosen, so logged. Documented.
- `Combobox.Input` overwrites `type` and `autocomplete`: a secret declared there is not seen, and
  `typedValues` + `allowCustomValue` would log it. Documented ("never put it around a Combobox that takes a secret").
- A Combobox that has had `allowCustomValue` stays typed after the prop is turned off (a latch per
  Root). A remounted Root starts anew.
- A click on a text input inside a JS-free summary that toggles it is `"platform"`.

**Review of 3819be05**: all five should-fix items and the three nits are taken (CHANGELOG "review
fixes"). 10 of 10 further mutations killed (copies, wrapper, `<textarea>`, `cc-`, latch, an
unlogged owner). The cost table was not measured again: the extra work is one copy of `added` and
`removed` per logged change.

**Behaviour change for apps with a provider**: entries for `value`, `checked`, `pressed`,
Collapsible's and Tree's `open` (an array), chosen values included; Combobox and MultiSelect picks
log `value` besides `open`; JS-free Accordion and Collapsible get listeners.

**CI**: the run ids are in the reply to the lead; run 52117624180 (7f571502, before Grid sort) was green.
