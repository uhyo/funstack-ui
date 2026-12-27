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
- jsdom printed React's "called use() to suspend in a previous render but did not call use()"
  once in one full run. Not seen in four later full runs here or two on master; not explained.

## Final report

**Open: Grid `sort`.** 16.5 takes `reason` from `details`, and `GridSortChangeDetails` has none.
Asked the lead. Until then `log: undefined` in `grid-root.tsx`, no table row, "not logged" on the
docs page and in the skill. Options: A (recommended) Grid's `log` option names `"activate"`, as a
press of a SortTrigger is the only dispatch; B `reason` in the public details; C stay out. A
needs an optional `reason` in `EventLogOptions`, the row in `event-log-rows.tsx` back (its
`entry` is `{ value: { column: "name", direction: "ascending" } }`), 22 in the inventory test,
the docs row, 16.5.

**Differences from the design as accepted** (amended in the design documents): the emit is after
the props are read; one `typed` function instead of `typed` + `secret`; the mount check runs when
the ref attaches; a cancelled press is read at the `toggle`; the state rows are one shared table.

**Privacy.** `event-log-privacy.test.tsx`: keys absent (own keys compared), text searched for in the
whole entry; resets, mount values, custom text, picks and removed chips of a Combobox, inherited
and switched-off `typedValues`, `type="password"`, the five tokens, a shown password with its
token. 26 of 26 mutations killed (17 on withholding, 9 on the emit and the `<details>` facts).

**Findings to know.**
- A "create new" option (docs recipe) has the query in its `value`: chosen, so logged. Documented.
- `Combobox.Input` overwrites `type` and `autocomplete`: a secret declared there is not seen, and
  `typedValues` + `allowCustomValue` would log it. Documented ("not a place for secrets").
- The class follows `allowCustomValue` at the dispatch: if an app turns the prop off while a
  custom value is selected, a later entry carries that value.
- A click on a text input inside a JS-free summary that toggles it is `"platform"`.

**Behaviour change for apps with a provider**: entries for `value`, `checked`, `pressed`,
Collapsible's and Tree's `open` (an array), chosen values included; Combobox and MultiSelect picks
log `value` besides `open`; JS-free Accordion and Collapsible get listeners.
