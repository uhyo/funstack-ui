# #270 A7: listbox core for Combobox and MultiSelect (`refactor/270-a7`)

Branch from origin/master de68891f (A1 fact-hide and A3 WhenHidden merged).

## What moved

- `internal/use-label-cache.ts`: `useLabelCache(initial?)` -> `{ labels, shown, learn }` (the
  mutable cache, its render snapshot, the no-op-when-equal `learn`), and
  `useLearnJoinedLabels(cache, values, enabled?)` (the "value joined from outside" layout
  effect). Two hooks rather than one so each Root keeps its layout-effect order: the cache is
  created where `labels` was, the effect stays where it was (after the registry and part
  presence).
- `internal/use-listbox-popup.ts`: `useListboxPopup({ popover, pendingEdgeRef, readOnly,
  onReadOnly?, dismiss, surfaceRef, chipsRef?, leave })` -> `{ hide, focusIn, focusOut }`. Owns
  the read-only close (useEffectEvent + layout effect), `hide` (dismiss + drop the pending edge)
  and `useDeferredLeave`. `leave(event, hide)` gets `hide` as an argument (no TDZ use of the
  hook's result). `dismiss` is passed in (`dismissShown` lives in `internal/overlay/`, which a
  flat module may not import; `ListboxPopover` is a structural type for the same reason).
  Combobox: the hook call sits where `useDeferredLeave` was; the read-only effect moved down to
  it, with no hook in between, so the effect order is unchanged.
- `internal/use-listbox-option.ts`: `useListboxOption` -> `{ state, libraryProps, ref,
  unavailable }`; both Option parts are now context read + hook + `useRender`.
- `combobox/use-combobox-chips.ts`: `useComboboxChips(inputRef)` (registry, ChipRemove set,
  `orderedChips`, focus repair effect, `announcedName`) and `createChipKeyDown` (the chip keys).
  Called where the chip block was, so the focus-repair effect keeps its place.
- `combobox/combobox-root-types.ts`: the public props/state/details types, re-exported from
  `combobox-root.tsx` (index unchanged). `use-combobox-text.ts` imports from it.
- `combobox-root.tsx` 1,462 -> 993 lines; `multi-select-root.tsx` 522 -> ~480.
- Design: `internal-hooks.md` file list, `direction-locale.md` (chip arrows file), changelog.
- Lint: the `react/refs` disable in multi-select-root was one line too high (now reported since
  the component compiles further); moved under the comment. Same disable added for
  `createChipKeyDown`.
- Behaviour notes: MultiSelect's leave clears the pending edge before the `disabled` check, the
  Combobox's does not; kept as is (the leave callbacks stay per component).

## Mutations (jsdom, `src/combobox` + `src/multi-select`; failing rows)

| Mutation | Combobox | MultiSelect |
| --- | --- | --- |
| LC1 `learn` copies nothing | 11 | 9 |
| LC2 joined labels not learnt | 0 -> 1 | 0 -> 1 (new rows) |
| LP1 read-only close not requested | 3 | 3 |
| LP2 focus-leave hide does not dismiss | 6 | 1 |
| LP3 `hide` keeps the pending edge | 0 | 0 |
| LO1 Option not registered | 165 | 68 |
| LO2 `aria-selected` always false | 31 | 28 |
| LO3 click does not pick | 114 | 56 |
| LO4 option press does not preventDefault | 0 | 0 |
| LO5 hover does not activate | 1 | 2 |

LC2, LP3 and LO4 also survived the Chromium browser files of both components and the full
jsdom run. LC2 was unpinned before the refactor too: added one row each
("a value set by the parent shows the label an Option showed before" in
combobox-multiple.test.tsx, "a value set from outside shows the label an Option showed before"
in multi-select.test.tsx); both fail under LC2. LP3 (MultiSelect clears the edge in its own
leave anyway; the Combobox window is an open still pending when focus leaves) and LO4 (a press
on an option: user-event's jsdom press and the browser rows do not observe the focus move) are
left as known survivors, unchanged from before the refactor.

Script: scratchpad `mutate.cjs` (MUT_ARGS picks the vitest command).
