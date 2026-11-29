# #239: the label cache learns the consumer's text

Design: combobox.md 2.3 (rewritten), 2.2 fourth row, 5.3; multi-select.md B.7; CHANGELOG
"2026-11-30, #239". Branch `dev/239` (from `design/239` + master).

## Implementation

- `use-combobox-text.ts`: `writeCountRef`, bumped by every `writeText`. One counter serves two
  purposes: "a library write since the previous Root commit" (compared with `writesAtCommit` in
  the Root's layout effect) and the validity of the refreshed label's shown text (stored with the
  count of its moment; any later write makes it stale). The design said "a flag"; the counter is
  the same thing without a separate reset.
- `use-option-registry.ts`: `onLabel(value, label, previous)`.
- `combobox-root.tsx`:
  - layout effect: controlled `inputValue` changed, no write since the last commit, single,
    not `""`, optimistic non-null -> `labels.set(optimistic, text)`, forget shown text, a
    pending `textRecord` takes the new text (object replaced, `id`/`settled` kept). Runs before
    the rollback branch of the same effect. The committed-value branch drops `!labels.has` when
    this happened.
  - `onLabel`: single, value is the optimistic selection, `previous !== label`, text ===
    previous -> `shownText = { text: previous, writes }`.
  - `commitText` returns false for the shown text; `leave` with `allowCustomValue` writes the
    label instead of committing when the text is the shown text.

## The allowCustomValue bug

Reproduced before the fix (tests under "an Option refreshes the label" / "with
allowCustomValue"): leave dispatched `valueChangeAction("Dubai", custom)` and Enter (listbox
closed) did too. jsdom note: Escape does not close the popup in jsdom (no close watcher), so the
rows dismiss with `hidePopover()`; with Escape the listbox stayed open and Enter accepted the
active option instead.

## Known edge (not in the design)

A library write that causes no Root commit (a controlled parent that ignores the write and
nothing else re-renders the Root) leaves the count ahead until the next Root commit; if that
commit is a genuine rename it is read as answering the write and not learnt. Rare; same as
the design's flag.

## Review (review/239)

S1: a text committed before its value (value in a parent transition) renames the old
selection. Documented (2.3, JSDoc, props row, #locale-switch) and pinned; no cheap fix, the
parent's transition is invisible to the Root. N1-N5 done; N2 as an appended changelog
correction (the #239 entry is the architect's).

## Tests

- combobox.test.tsx: describe "Combobox: the label cache learns the consumer's text (#239)".
- combobox-multiple.test.tsx (not combobox.test.tsx as the changelog list says, since the
  file holds the `multiple` rows): two rows.
- multi-select.test.tsx: "labels[i] follows an Option that mounts again with a new label".
