# Review: dev/239 (head 6e52ed42), the Combobox label cache learns the consumer's text

Design: combobox.md 2.3 (rewritten), 2.2 fourth row, 5.3, 15.1; multi-select.md B.7; CHANGELOG
"2026-11-30, #239". Developer notes: memo/developer/issue-239.md.

**Verdict: acceptable with minor fixes.** No blocking finding. One should-fix (a regression
against master for one parent pattern; a doc sentence and a test are enough).

## What I ran

- `vitest --project jsdom src/combobox src/multi-select`: 5 files, 549 passed; jsdom-isolated
  for the same dirs: 8 passed. `pnpm --filter @funstack/ui typecheck`, `pnpm lint`,
  `pnpm format:check`: pass.
- The branch's tests against master's `combobox-root.tsx`, `use-combobox-text.ts`,
  `use-option-registry.ts`: exactly 7 of the 14 new rows in combobox.test.tsx fail (the repro;
  typed text with the option filtered out; switch while typed; value and text together; pending
  pick then reject; allowCustomValue leave; allowCustomValue Enter). The other 7 and the 3 rows
  in combobox-multiple / multi-select pin behaviour master already had. Matches the claim.
- Probe rows (scratch, not committed), controlled value + text, options filtered so none mount:
  - StrictMode, switch, type, leave: new name kept. OK.
  - `startTransition(() => setValue("cai")); setText("Cairo")`: see S1.
  - `setText("par")` from outside with `dxb` selected, type, leave: reverts to "par" (by design).
  - Parent that ignores `"dismiss"` writes, then a switch: no crash; the edge the developer noted.

## Heuristic review

- Typed-text transforms in the handler: the transform commits with the write; the counter
  differs, so it is not learnt. Test covers it. OK.
- Batching: a discrete-event write and the parent's `setText` commit together (SyncLane); the
  Root's own transitions (open, value) commit later with an unchanged `inputValue`. The rollback
  write after `await undefined` commits at DefaultLane before the transition ends, so it still
  counts as answering. OK.
- StrictMode: the layout effect's mount double-run sees equal counts and an equal previous
  `inputValue`; the Option's double registration sees `previous === label` the second time.
  Probe passes. OK.
- Pending / rejected picks: the record's text is replaced (id, settled kept), so the rollback
  compares against the renamed text; on success the committed branch keeps the entry. OK.
- `multiple`: excluded in both writers; chips refresh through `learnChipLabels`. OK.
- `""`: excluded; test covers it. OK.
- Controlled parent ignoring a write: the counter stays ahead until the next Root commit (N1).
- Option refresh: `optimisticRef` is a `useLatest` (insertion effect), so the Option's layout
  effect sees this commit's selection; `textRef` too. When the consumer rewrites the text in the
  same commit, `textRef !== previous`, so no shown text, and the Root's effect (after the
  Options') writes the consumer's text. Ordering is as the design says. OK.
- allowCustomValue: `commitText` and `leave` skip only while the count is unchanged since the
  refresh; one keystroke re-enables the custom commit (test "after one typed character").
  Escape-closed reverts to the new label. No regression found.

## Findings

### Should-fix

**S1. A text set ahead of its value renames the old selection (regression).**
`packages/ui/src/combobox/combobox-root.tsx:768-777`. The rule names `selection.optimistic` of
the commit in which `inputValue` changes. A parent that sets the value in a transition and the
text urgently (`startTransition(() => setValue("cai")); setText("Cairo")`, a natural shape in
this library), or the text and then the value in two updates, commits the text first with the
old value: `labels.set("dxb", "Cairo")`. Probe: after that, `setValue("dxb")` alone, type, leave
-> the input shows "Cairo" for dxb. Master shows "Dubai". The Root cannot see the parent's
pending transition, so a code fix is not obvious; at minimum say it:
- design/components/combobox.md:271 ("A `value` the parent changes together with the text"):
  "together" means the same update (same lane); a text committed before its value is read as the
  old selection's new name.
- the `inputValue` JSDoc (combobox-root.tsx:160-166) and the docs props row
  (packages/docs/src/pages/ComboboxPage.tsx:349): "set `value` and `inputValue` in the same
  update".
- a jsdom row pinning the documented behaviour.

### Nits

**N1. The counter-ahead edge is only in the developer memo.** combobox-root.tsx:761-766 and
combobox.md:263. A write that causes no Root commit (a controlled parent that ignores it, with
nothing else re-rendering the Root) leaves the count ahead, and the next commit's rename is not
learnt. Rare and self-limiting (the parent that ignores dismiss writes never shows a revert), but
one sentence in the comment and in 2.3 saves the next reader the analysis.

**N2. CHANGELOG test list location.** design/CHANGELOG.md:18582 says "`combobox.test.tsx`
unless noted"; the `multiple` rows are in `combobox-multiple.test.tsx`. Also the implementation
task 1 says "a flag ... cleared in the layout effect"; the counter replaced it. The entry is not
on master yet, so it can be corrected before the merge.

**N3. Docs: the revert needs its qualifier.** packages/docs/src/pages/ComboboxPage.tsx:267
"focus leaving reverts edited text to it": without `allowCustomValue` (with it, edited text is
committed). The old paragraph had the qualifier.

**N4. Docs: "since the previous render".** ComboboxPage.tsx:269-270: the list omits Clear and a
form reset (design 2.3 lists them), and "render" is "commit" in the code. "no change of the text
by the library (typing, a pick, a revert, Clear, a reset) since the previous render" reads
complete.

**N5. External prefill renames the selection (by design).** Probe: `setText("par")` from
outside with a selection, type, leave -> "par". The JSDoc covers it in general; one example in
`#locale-switch` ("filling the input from outside while a value is selected renames it; set
`value` to `null` with it for a search") would make the cost concrete.
