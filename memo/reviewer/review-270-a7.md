# Review of refactor/270-a7 (head 48ca66f7, base de68891f): listbox core

Reviewed 2026-12-06 against `memo/developer/refactor-270-a7.md`, architect audit rank 7.

## Verdict

**Merge.** It is behaviour-preserving (same hook and effect order in both Roots and both Options,
same bodies), the public API is identical (export lists and declaration text of all 436 public
names, built from both trees), the lint-disable moves are correct, and it merges onto current
master without conflict. Neither surviving mutation is a gap worth a row now (reasons below).

## Checks

- tsc, format: clean. Lint: the branch has 65 findings against the base's 67. It removes two
  (the `revertText` read-before-init in `combobox-root.tsx`, the misplaced `react/refs` in
  `multi-select-root.tsx`) and adds none.
- Full `test:jsdom`: 7653 pass. Browser (Chromium + Firefox) combobox, multi-select, field: 308
  pass.
- `merge-tree` against current master: no conflict.
- LC2 (the joined-label `learn` removed): the two new rows fail. Without them it survived, as
  the memo says.

## Public API

Built both trees (`pnpm --filter @funstack/ui build`). From every `dist/**/*.d.mts`, I collected
the entry export lists (`export {…}`, `export type {…}`, `export declare …`; 37 entry files) and
the declaration text of every name (JSDoc and `import(…)` qualifiers stripped, whitespace
normalised).
- Export lists: identical in all 37 entries; combobox 39 names, multi-select 25.
- Declarations: all 436 public names identical, including the Combobox props/state/details
  types now declared in `combobox-root-types.d.mts`.

(TypeScript 7 here has no JS API, hence a text comparison rather than a checker one.)

## Hook and effect order

Sequence of `use*` calls, base → branch, with the new hooks expanded in place:

- **Combobox Root**: … `useComboboxText`, `useState`, [`useLabelCache`: `useState`,
  `useCallback`], `useCallback`, … `usePartPresence`, [`useLearnJoinedLabels`: the layout
  effect, at the old effect's place], `useActiveOption`, … `useDevWarning`,
  [`useComboboxChips`: `useState` ×2, `useCallback` ×3, the focus-repair `useLayoutEffect`],
  [`useListboxPopup`: `useEffectEvent`, the read-only `useLayoutEffect`, `useDeferredLeave`].
  The base had exactly these hooks in the same order, so the layout effects run in the same
  order.
- **MultiSelect Root**: the same pattern (`useLabelCache` where the cache was,
  `useLearnJoinedLabels` after `usePartPresence`, `useListboxPopup` where the read-only effect
  and `useDeferredLeave` were).
- **Options**: `useDevWarning`, `useCallback` (ref), `useLayoutEffect` (registration), in both
  versions.

## Bodies

- `useListboxOption` is the old Option body with `ctx.accept` / `ctx.toggle` passed as `pick`
  and `ctx.ids.optionPrefix` as `optionPrefix`. The `disabled = false` default stays at each
  Option.
- `useListboxPopup`: `hide` is the old `hideListbox` (`dismissShown` + clear the edge). The
  read-only close is the old `closeForReadOnly`; Combobox's `revertText` is now `onReadOnly`,
  read through `useEffectEvent`.
- MultiSelect's `leave` is now `pendingEdge = null; if (disabled) return; hide(event)`; the
  extra clear inside `hide` is a no-op.
- Combobox's `leave` uses the `hide` argument; the chip `focusIn` uses the returned `hide` (no
  render-time use, no TDZ).

## Lint disables

- `multi-select-root.tsx`: the `react/refs` disable sat above a comment line, so it suppressed
  nothing. It now sits directly above `createMultiSelectKeyDown(…)`.
- `createChipKeyDown` gets the same disable. The factory receives only callbacks
  (`orderedChips`, `focusInput`, `removeValue`) and booleans, and reads no `.current` until a key
  is pressed. The finding is the rule's false positive on refs captured by callbacks passed
  during render.

Both are harmless.

## The two survivors

- **LP3 (`hide` keeps the pending edge): not worth a row.** The edge is cleared anyway by
  `useActiveOption`'s revalidation effect on the next commit whenever the popup is committed
  closed and not intended. A shown list that `hide` dismisses becomes exactly that. The only
  window the clear in `hide` adds is focus leaving while an open is still pending, where the edge
  would apply if that open later shows. Whether a Combobox should let a pending open complete
  after focus left is a question about the leave rule, not about this line.
- **LO4 (the Option's press `preventDefault`): equivalent inside a Popup.** `Combobox.Popup` and
  `MultiSelect.Popup` both `preventDefault()` `pointerdown` / `mousedown` on the whole popup
  (`combobox-popup.tsx:167`, `multi-select-popup.tsx:152`). A real-browser probe (Chromium +
  Firefox) counted the surface's `blur` events across an option click: 0 with and without the
  Option's own handlers, focus still on the Input / Trigger. The Option-level guard only matters
  for an Option outside a Popup, which is a dev-warned, unsupported layout (combobox.md: "a List
  outside a Popup" warns). Keep it as defence; no row.
