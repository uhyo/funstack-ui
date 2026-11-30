# Review: docs/244 (784e01e6), dogfood 6 guidance

2026-11-30. Diff `origin/master...origin/docs/244`, 12 files. Findings F2, F5, F6, F7, F8, F10, F12
of `memo/product-owner/dogfood-6-friction.md`.

**Verdict: acceptable with minor fixes.** No blocking findings. Fix S1 and S2 before merging; S3
and S4 are framing and sequencing calls for the lead.

## Verified

- **React claims** (writer's `held.mjs`, react 19.3.1, re-run): a `setState` inside a sync
  transition stays at the old value while an unrelated async action is pending, and commits when
  it settles. The `useOptimistic` copy shows at once and holds until then. A `startTransition` step
  after an `await` is held to the end (`tp=0` until the end, then 60). A plain `setState` after an
  `await` paints each step (`up=20,40,60`). A `setState` before the first `await` is held
  (`first=preparing` only at the end), and `useOptimistic` shows it at once. The library matches:
  `use-controllable-action.ts:255-262` calls the action synchronously inside `startOwnTransition`,
  before its first `await`, so the consumer's synchronous part is in the transition and whatever
  runs after the consumer's own `await` is not.
- **The urgent `onChange` route works**: `mergeProps` (`internal/merge-props.ts:126-162`) runs a
  `render` element's handler first on every part. Checkbox and Switch say so in their Props facts
  (`CheckboxPage.tsx:166`, `SwitchPage.tsx:113`), so "the part's Props section says so" holds.
- **Library-mode selection rules match the source.** Collapsible needs `open`, `defaultOpen` or
  `openChangeAction` (`collapsible-root.tsx:171`). Accordion needs `value`, `defaultValue` or
  `valueChangeAction`, and an exclusive `defaultValue` is `string | null`
  (`accordion-root.tsx:136,169,288`). An Item with no Root is static (`accordion-item.tsx:112`).
  Popover, Dialog, AlertDialog and Drawer (through `useDialogRoot`) select it with any of those
  four, `onOpenChange` included (`use-overlay-root.ts:265`). NavigationMenu selects it per Item.
  Menu, Combobox, MultiSelect and HoverCard are always in library mode and are rightly not
  listed.
- **The palette's preventDefault route is a documented contract**, not an accident. Conventions
  15 rule 2 (an Escape prevented by a handler inside is no request for any outer layer, and no
  close request for a close watcher) and `BrowserOwnedStatePage.tsx:264-268` ("To keep a layer
  open on Escape, call `preventDefault()`") both state it. The Combobox revert honours it:
  `combobox-keyboard.ts:241` goes through `isEscapeRequest`.
- **A browser probe of the recipe**, in Chromium and Firefox
  (`scratchpad/palette-244.browser.test.tsx`; run it from a `packages/ui/src/<dir>` of a worktree).
  Without the handler: text `co`, listbox open, then Escape 1 closes the listbox and keeps the text,
  Escape 2 empties the text, Escape 3 closes the Dialog. With the handler, one Escape closes the
  Dialog. Selecting with Enter runs the command and closes the Dialog.
- Menu Radix callout: `closeOnActivate` defaults to `false` (`menu-radio-item.tsx:65`, checkbox
  item likewise). Tooltip composition: Tooltip.Trigger owns only the aria relation and
  `data-disabled` (`tooltip-trigger.tsx:69-73`), so the claim holds. Field: the MDN description of
  the click target is right.
- Page standards: Combobox `recipes` sits between `styling` and `browser-notes`; Field's new h4 is
  in Styling. The order matches the table. `pnpm lint` and `pnpm format:check` pass on the branch.

## Should-fix

**S1. The palette recipe's `defaultOpen` does nothing: the listbox is dismissed as the Dialog opens.**
`packages/docs/src/pages/ComboboxPage.tsx:1153`. Probe, Chromium and Firefox: after the shortcut
opens the Dialog, `Combobox.Root onOpenChange` is called with `(false, "dismiss")`, and the
input then has `aria-expanded="false"` with no listbox shown. Same on a second open. The listbox
opens on mount and is then hidden, probably by `showModal()`'s "hide all popovers", which runs
after the child's apply effect. So the code shows a prop that has no effect, and it fires a
spurious dismissal fact.
- Fix: drop `defaultOpen` from the recipe. The steps list already assumes the user typed.
- Record a library issue in this repo: "Combobox `defaultOpen` inside a modal Dialog's content is
  dismissed when the dialog opens". It needs either a fix (show the listbox after the enclosing
  dialog opens) or a documented limitation.

**S2. The IME guard in the recipe is incomplete for WebKit.**
`ComboboxPage.tsx:1166` and `:1181`. Conventions 15 rule 1 (`isComposingKey`,
`internal/escape-key.ts:18-20`): in WebKit, `compositionend` fires before the key that ends the
composition, so the Escape that cancels a composition has `isComposing === false` and
`keyCode === 229`. With the recipe's check, a Safari user who presses Escape to cancel IME input
closes the whole palette.
- Fix the check to
  `const n = event.nativeEvent; if (n.key === "Escape" && !n.isComposing && n.keyCode !== 229)`,
  or add `n.key !== "Process"` as the library does.
- Reword the closing sentence to match.

**S3. The urgent `onChange` route is presented as an equal alternative, not as the escape hatch.**
`ActionPropsPage.tsx:478-489` ("one of two ways"), `:510-517`; `SKILL.md:32` ("... or set it with a
plain `setState` from an event handler ..."). Vision principle 3 makes action props the library's
API. The same page's "What about native handlers?" (`ActionPropsPage.tsx:871-880`) calls the raw
event the platform's API, reached through `render`. The section should:
- recommend `useOptimistic`;
- call the `render` `onChange` the fallback ("If you need a plain `useState` ...");
- name what it gives up. The selection has no pending state. It does not roll back when the
  Checkbox's action rejects: the box reverts, the selection keeps the row. And it does not fire
  for a click the library cancels (read-only).
- say whether `checkedChangeAction` stays. The sentence "with a `select` that calls a plain
  `setState`" leaves the reader to guess whether the action is dropped or kept, and keeping both
  setters would double-set.

The skill should carry the same ranking in one clause.

**S4. Sequencing with #242: the new guidance moves users from a safe no-op into the #242 bug.**
`SKILL.md:21` and `internal/overlay/overlay-popup.tsx:169-172`. In JS-free mode a Popup's
`transition` does nothing. The new text tells users to select library mode to make it work. With
the plain-class form the docs show (`transition="fade"`), #242 (open; design on `design/242`)
then gives a closed, mounted Dialog's boundary a page-wide view transition on every unrelated
action, and those transitions swallow clicks and keystrokes (F9, F4). Two ways out:
- land #244 after the #242 fix;
- or add a one-line caveat until then: "use a type map with `default: "none"` (#242)".

The lead should choose. Don't ship beta.4 with this text and without #242.

## Nits

- **N1. The warning strings use three styles.** `collapsible-root.tsx:200` writes
  "(or `open` / `openChangeAction`)", `overlay-popup.tsx:171` writes
  "(or `open`, `openChangeAction` or `onOpenChange`)", and `accordion-item.tsx:133` writes
  "`defaultValue={[]}` (...), `value` or `valueChangeAction`". Pick one: the comma list reads best.
  The `keepMounted={false}` warning next door (`overlay-popup.tsx:175-179`) has the same cause and
  the same cure but no opt-in hint. No test asserts the new hints: one row per family that checks
  that the message names `defaultOpen={false}` / `defaultValue={[]}` would keep them from
  drifting (`popover.test.tsx:2233` only matches the prefix).
- **N2. The "held" wording is loose.** `ActionPropsPage.tsx:363` says "held until the action
  settles". Strictly it is held until every pending action settles (the linked `#what-waits`
  says so), and that matters when two actions overlap. The "first state" bullet
  (`:367-377`) is about code before the `await`, but it sits under "After an `await`". Fine,
  since it is labelled, but one could add "(the reverse case)".
- **N3. Duplicate Field advice.** `FieldPage.tsx:93-95` already says "reserve the error's space if
  that matters". Link it to `#reserve-error-space` instead of keeping two wordings.
- **N4. Stale anchor id.** `TooltipPage.tsx:534`: the id `toggle-trigger` no longer matches the
  heading "Another library part as the Trigger". Keeping the id for existing links is fine; if
  nothing links to it, rename it (`library-part-trigger`).
- **N5. The APG wording.** `ComboboxPage.tsx:1132`, "puts the text back (as the APG combobox
  pattern allows)": the APG allows *clearing* the combobox, and the library reverts to the
  committed text, which is "" with no selection. Say "puts the committed text back (the APG
  pattern allows clearing it)".
- **N6. The recipe's departure from the rule.** The recipe deliberately breaks "one Escape closes
  one layer" for the palette. A short note would set expectations: it uses the documented
  `preventDefault()` contract, it fits a Dialog whose only content is the palette, and the
  Combobox's own steps are still APG-conformant.
- **N7. An unnamed Checkbox in the example.** The Checkbox in `ActionPropsPage.tsx:507` has no
  accessible name, so a copied snippet logs the library's name warning. Add
  `aria-label={`Select ${user.name}`}`.

## Follow-up issue to record (in this repo)

- Combobox `defaultOpen` inside a modal `Dialog.Popup` is dismissed (`onOpenChange(false,
  "dismiss")`) when the dialog opens (S1). Reproduce with `palette-244.browser.test.tsx`.
