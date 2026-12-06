# #280: Combobox create-new option, parent's text wiped

Branch `dev/280`. Source: dogfood 10 F13.

## Cause

`combobox-root.tsx` layout effect (label learning + pick rollback):

- Transition shape (`startTransition(() => { setValue(id); setText("Zed") })` after the await):
  the settle commit saw a consumer text, learnt it for `selection.optimistic` (= the new id at
  that point) and *renamed the pick's rollback record* to "Zed"; then the "not adopted"
  rollback ran because `committed !== record.value` and `text === record.text`. Wrote
  `("Zed", "dismiss")`: visible as a spurious write only.
- Urgent shape (both setters urgent while the action is still pending): the text committed while
  `optimistic` was still `new:Zed`, so "Zed" was learnt for `new:Zed`, the id had no entry
  (prevCommitted branch skips learning while a record exists), and the rollback at settle wrote
  `labelFor(id) === ""`. That is the dogfood wipe.

## Fix

In the layout effect: if this commit changes the committed value AND carries a consumer text
(not answering a write, not ""), drop the rollback record; the existing "value changed" branch
then learns the text for the committed value. Otherwise the old path (rename pending pick).

## Design

Clarified 2.2 row 3 + paragraph, 2.3 bullet, 5.5; CHANGELOG entry 2026-12-06 #280.
Multiple / MultiSelect: no text rollback exists there; regression row only.

## Tests

- combobox-label.test.tsx "#280" (3 rows), combobox-multiple.test.tsx "#280" (1 row). Both
  single rows fail without the fix (urgent: ""; transition: extra dismiss write).

## Follow-up (dogfood CreateRepro)

The real repro has `label={query}` on the create option: pick writes "Zed", parent's
`setText("Zed")` is invisible (inputValue unchanged), so the first fix did not trigger and the
rollback wrote `labelFor(newId) === ""`. Second part of the fix: the settle rollback writes only a
*known* label for the committed value, and skips a write equal to the current text; a non-null
committed value with no entry learns the input's text (2.3 "value changed alone"). Both parts
needed (verified by reverting each: master 7/8 rows fail, first fix alone 3 fail).

## R1 decided by the user: empty field (2026-12-06)

Reverted the "unknown value keeps the text" branch: rollback writes `labelFor(committed)` (""
when unknown) unless equal to the shown text. The `label={query}` create shape is wiped again
(accepted, documented: create option text must differ from the name). Rows pin "" for value
alone, label={query} (transition, urgent), and redirect to an uncached existing record.
