# Review of refactor/270-small (head 897dc85c, based on b7297de9)

Reviewed 2026-12-05 against `memo/developer/refactor-270-small.md`, field-form.md 7.5 and the
design sections the new comments cite.

## Verdict

**Merge, after resolving one trivial CHANGELOG conflict.** A8 is behaviour-preserving (traced
and mutation-checked), the unexported values are used nowhere else (docs and example
included), the combobox split keeps every row and title, and the hook placement is right.
Two comment-formatting nits from the reflow.

## Merge onto current master

17 commits on master since b7297de9. Files changed on both sides: `design/CHANGELOG.md` and
`navigation-menu-item.tsx`.
- `navigation-menu-item.tsx` **auto-merges**: the result keeps #276's `!hiddenBeforeToggle()`
  and its `(#276; …)` comment, and takes the branch's `#259` → `conventions 3.9.16`.
- `design/CHANGELOG.md` **conflicts**: both sides appended an entry at the end. Resolve by keeping
  both, master's entries first and the branch's A8 entry after (the file is append-only). A
  rebase is the cleanest way.

On a scratch merge (CHANGELOG resolved by keeping both):
- `pnpm typecheck` (all 4 packages), `pnpm lint`, `format:check`: clean.
- Full `test:jsdom` after build: 7647 pass.
- Browser field, combobox, number-field, multi-select, text-field, select (Chromium + Firefox):
  409 pass.

## A8: Field internals

**Behaviour-preserving**, traced line by line:
- `validityTarget(r)` is exactly `r.validityElement?.() ?? validityElementOf(r.element)`, the
  expression `writeSlot` and `validateNext` had.
- `validateInput(el, name, patch)` is the old inline code. In `writeSlot` it gets `patch =
  null` and a non-null `el`, so `el?.form ?? null` equals the old `el.form`.
- The outside-`invalid` listener changed from `validityElementOf(element) === null ?
  control?.validityElement?.() ?? null : null` to `… && control !== null ?
  validityTarget(control) : null`. Equal: `element` is `control.element`, so inside that branch
  the fallback `validityElementOf(control.element)` is the `null` just tested.
- `nextValidity.native(el)` is `next(el === null || nativeValid(el), null)`. All six replaced
  call sites had that form with `patch` null (checkable input, RadioGroup, TextField, Select,
  NumberField x2). Identity stays stable (`useMemo` on `validateNext`, as the old
  `useCallback`).

Mutations (scratch, jsdom field / checkbox(-group) / multi-select / number-field / text-field /
select / radio-group: 1509 rows):
- `validateInput` without `patch?.(formData)`: 3 fail.
- `validityTarget` without `validityElement?.() ??`: 9 fail in jsdom. In the browser (Chromium,
  `src/field`): the FD2 row and two NumberField rows fail.
- `native` as `next(true, null)` (no native half): 57 fail.

The field-form.md 7.5 amendment and its CHANGELOG entry match the code.

## A9: exports and citations

- **Unexported values: safe.** I derived the 22 names from the commit's `-export` lines. In the
  merged tree none is referenced outside its own file anywhere in `packages/ui/src`, none is
  re-exported from an `index.ts`, and `packages/docs` and `packages/example` mention none.
  `pnpm typecheck` of all packages passes.
- **Citations: 10 spot-checked, all state the rule they replace:**

| Replaced tag | New citation | What that section says |
|---|---|---|
| #150 | conventions 3.3 | the reducer replays resolved dispatches in dispatch order; rejected ones skipped |
| #152 | conventions 2.4 | the latest rejection once the owner is unmounted or hidden (Activity, Suspense fallback) |
| #96/#148 | conventions 2.1 | "the handler rule" |
| #148 | 3.9.5 | a fact while a request is in flight supersedes it |
| #217/#218 | conventions 1.1.1 (x3), field-form.md 4.2 | referenced only while mounted |
| #177 / settle | conventions 15 rule 4 | decides last, settling earlier Escapes |
| #146 review F1 | conventions 2.5.1 | the library step only if the latest run resolved |
| #151 | checkbox-group.md 5.4 | a reset in a burst; repeated resets stay one dispatch |
| #206 S2 | internal-hooks.md 3.4 | the companion transition on the urgent path |
| #259 | conventions 3.9.16 | the nested-popup step out |

- **Nit: two JSDoc bullets lost their continuation indent in the reflow.**
  - `internal/action/report-dropped.ts`: "… no render reads it (conventions 2.4)." then
    " * Hidden counts" at column 3 instead of 5.
  - `internal/types.ts`: "(conventions" / " * 3.9.5).".

  Both render as a new paragraph in TSDoc. Re-indent with the bullet's continuation.

## Test split and hook placement

- **Rows and titles.** JSON reporter, base b7297de9 vs branch: `combobox.test.tsx` (base)
  against the 7 split files, plus `tooltip.test.tsx` and `hover-card.test.tsx`. 624 rows on
  both sides, an identical multiset of full names, all pass.
- **`isolate: false` placement: correct.**
  - `combobox-harness.tsx` registers no hooks and holds no module-level mutable state.
  - Each of the 7 split files has its own top-level `afterEach(vi.useRealTimers)`, as the
    original file's top level had. The nested `afterEach` blocks moved with their describes
    (the titles prove it).
  - `interest-helpers.ts` has no top-level hooks. `stubFocusVisible()` registers its
    `beforeEach` / `afterEach` when called, and both `tooltip.test.tsx:87` and
    `hover-card.test.tsx:91` call it at file top level, so each file gets its own. Fake-timer
    cleanup is not in a shared module hook: each file's own `afterEach` calls
    `restoreRealTimers()`.
  - The `matches` spy is restored by the setup's `vi.restoreAllMocks()`, as before.
