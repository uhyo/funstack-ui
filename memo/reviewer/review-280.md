# Review: dev/280 (9cfcf5db), #280 create-new option text wiped

Verdict: **FIX FIRST** (small: one docs/design caveat, one test row, one wording fix). The code
change is correct and minimal.

## Method

Detached worktree on origin/dev/280. jsdom combobox suite: 500/500. lint, format:check, ui
typecheck pass. A scratch probe file (not committed) ran 13 parent shapes against the branch and
against master's `combobox-root.tsx`; seven mutations of the new code against `src/combobox`.

## Correctness

The root cause is the rename of the pick's rollback record to the consumer's text: once renamed,
`textRef === record.text` holds, so the "not adopted" rollback fires (transition: a spurious
`("Zed","dismiss")`; urgent: the text was learnt for `new:Zed`, the id had none, rollback wrote
`""`). The new branch (value changed + consumer text + committed non-null) drops the record and
lets the existing value-changed learn write the entry. With no pick pending the outcome is the
same as before (both paths end with `labels[committed] = text`). Branch vs master on the probes:
only the issue shapes changed, plus one lost no-op `dismiss` write (parent echoing the text in a
transition, value alone). Not a behaviour change elsewhere; the design edit is a clarification of
the 2.2-row-3 vs 2.3 conflict.

Misfire checks:
- Parent echoing `onInputValueChange` urgently: `answersWrite` excludes it (M6 kills 10 rows).
- Refusal with a text: value unchanged, so the old path runs (unchanged from master).
- Parent echoing the text in a transition: the echo lands with the value commit after the
  optimistic commit consumed the write count, so it reads as consumer text. Value-alone then keeps
  "Create ..." instead of rolling back; master shows the same final text (it wrote it back as a
  `dismiss`). Pre-existing, and that parent shape already breaks typing (conventions 2.6).
- Pre-existing, not in scope: answering a pick with `null` plus a text rolls back to `""` urgently
  but keeps the text in a transition (same on master).

## Findings

1. (Medium, docs/design) The fix keys on the `inputValue` prop *changing*. A create option whose
   text equals the name (`<Option value="new:Zed" label="Zed">` or children `Zed` with a badge) has
   the library write "Zed" at the pick; the parent's `setText("Zed")` is a no-op, the commit looks
   like value-alone, and the text is still wiped to `""` (probe, both shapes; same on master). The
   library cannot tell this from value-alone, so document it: in the recipe
   (`ComboboxPage.tsx` #create-option), `combobox.md` 2.2 / 5.5 and SKILL.md: the create option's
   text must differ from the name, or the parent must also make the name known some other way
   (e.g. render the created Option). Record in the CHANGELOG entry.
2. (Minor, tests) Mutation M1 (keep `textRecord.current = null` out of the new branch) survives
   all 500 rows: the created record's Option teaches the cache "Zed", masking that in the urgent
   shape the record blocks the learn. A row with no Option for the created id (urgent: blur after
   an edit must revert to "Zed") kills it; verified with a probe.
3. (Minor, tests) The value-alone row only asserts the last reason is `dismiss`; assert the text
   (`""`, the documented result for an id with no entry).
4. (Minor, design wording) `combobox.md` 2.2 paragraph: the inserted sentences sit between "The
   library never writes the text because the value prop changed" and "Then the text is what the
   consumer passes ...", so "Then" now follows the value-alone rollback and reads wrong; the long
   line is not rewrapped. Move the insertion after the `itemToString` sentence or its own
   paragraph.
5. (Nit, tests) M4 (drop `selection.committed !== null`) and M5 (drop `shownText.current = null`
   in the new branch) survive. Both are defensive; fine without rows.

## Mutations

| Mutation | Result |
| --- | --- |
| M1 keep the record | survives (finding 2) |
| M2 old path | killed by both #280 single rows |
| M3 no `consumerText` flag | killed (#239 "together replaces an older entry") |
| M4 no null guard | survives |
| M5 no `shownText` reset | survives |
| M6 ignore `answersWrite` | killed (10 rows) |
| M7 learn `""` | killed |

## Docs recipe

Matches the behaviour for the shown code (children `Create “{query}”`): text kept in both shapes,
query `""` after, blur reverts to it, value alone gives `""`. "Make sure the new record is in the
results" is advice, not required for the text (the probe without the Option keeps "Zed"). Needs
the caveat of finding 1.

## Re-review: 347a86c8

Verdict: **FIX FIRST** (tests and docs; plus a decision for the lead on finding R1). The code is
correct for refusals and null commits.

Change: the settle rollback writes only a text the cache has for the committed value, skips a
write equal to what is shown, and with no entry for a non-null committed value keeps the shown
text as its entry (2.3 "value changed alone"). This fixes my finding 1 (`label={query}` create
option) in code; rows added for both shapes.

Probes (scratch file, not committed; branch vs 9cfcf5db vs master):
- Refusal from `null`: rolls back to `""` (all three). Refusal from a cached value: rolls back to
  it. Answer `null`: `""`. Unchanged.
- **R1 (Medium, decision).** Normalise to an *existing* record whose label is not cached (no Option
  for it has rendered, e.g. a paginated list or a dedupe on the server): user picks Mango (a1),
  the parent answers `a9` alone. Branch: input shows "Mango", learnt as a9's label, kept after a
  blur, never refreshed (no a9 Option). Master and 9cfcf5db: `""`. Same for a value set from
  outside while a pick is pending, then the pick refused: "Mango" under a9. The Root cannot tell
  this from the `label={query}` create option (both: uncached value committed alone, the pick's
  text shown), so it is a trade-off, not a bug to fix: a silently wrong name vs an empty field.
  It is consistent with 2.3 for outside sets. If accepted: say it explicitly in 2.2 and on the
  docs page ("answering with another existing record: set its text, or the picked text stays as
  its label"), and pin it with a row.

Mutations on the new code (jsdom combobox, 505 rows):

| Mutation | Result |
| --- | --- |
| N1 no "unknown value" branch | killed (3 rows) |
| N2 no `markLabel` in it | survives |
| N3 no `labels.set` in it | survives (transition shape learns later anyway; urgent shape masked by the created Option) |
| N4 always write (no skip of an equal text) | survives |
| N5 no `markLabel` in the equal-text case | survives |
| N6 drop the `committed !== null` guard | **survives**: a refusal from `null` would keep the pick's text; no row covers a controlled refusal / null answer from a `null` value |
| M1 (first review) keep the record | still survives |

Earlier findings: 2 not addressed (M1 survives; the urgent no-Option row would kill M1 and N3);
3 addressed (value-alone row with a known text asserts "Mango"); 4 not addressed (2.2 paragraph
still ends "...served by this case. Then the text is what the consumer passes as", line not
rewrapped).

To fix: rows for refusal from `null` (text `""`, one `dismiss`), the urgent create with no Option
for the new id (blur after an edit reverts to "Zed"), a no-extra-write assertion for the
equal-text skip; the 2.2 wording; R1 documented and pinned if the lead accepts it.

## Re-review 2: c9d7070b (R1 decided: empty field)

Verdict: **MERGE.**

- **Code matches the rule.** The settle rollback writes `labelFor(committed)` (`""` when unknown)
  unless the input already shows it; the first fix (value + changed text in one commit drops
  the pick's record) stays. Probe: after the `""` rollback (value alone, `label={query}` in a
  transition and urgent, redirect to an uncached `a9`), an edit + blur reverts to `""`. The later
  value-changed learn sees the written `""`, not the picked text, so the picked text never
  becomes a label.
- **Mutations (jsdom combobox, 509 rows):** M1 killed (2 rows), M2 killed (3: urgent shapes; the
  transition shape is also covered by the equal-text skip, so M2 is redundant there, harmless),
  N4 "always write" killed by its row, "keep the picked text for an uncached value" killed (4),
  "no rollback" killed (8). M4 (`committed !== null` guard of the first fix) and M5 (`shownText`
  reset) still survive: defensive, accepted as nits in the first review.
- **The equal-text skip is justified** by "a refusal whose pick showed the kept value's own
  text": without it a spurious `("Mango","dismiss")` reaches `onInputValueChange` (the same
  kind of spurious write #280 reported); the row also pins that the text is a label again (6.2).
- **Earlier findings:** 2 (urgent no-Option row), 3 (assert the text), 4 (2.2 wording, now its
  own paragraph after the `itemToString` example) all addressed; the null-refusal gap (N6) has
  its row.
- **Consistency:** 2.2 row 3 and paragraph, 5.5, the docs recipe ("the option's text must differ
  from the name"), the "update on success" paragraph, SKILL.md and the R1 CHANGELOG entry (which
  says it replaces the follow-up entry) agree. No contradictions found.
