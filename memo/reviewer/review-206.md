# Review: #206 option (d), branch `dev/206` (head f11c7ea7)

Verdict: **acceptable with minor fixes**. No blocking findings. The urgent path in
`useControllableAction` is correct. The reader audit is complete. The not-held behaviour works
and is tested on both paths. What needs fixing: one regression in `pending` for controlled
owners whose value is not memoised (Slider), component design docs that contradict the new Close
behaviour, user docs that overclaim for the library-wrapper gap, one missing suspending-content
test, and gaps in the release-note list.

## Runs (reviewer)

- jsdom, full (`jsdom` + `jsdom-isolated`): 147 files, 6698 tests, all passed. The
  `directives.test.ts` rows need a build first.
- Browser, Chromium + Firefox: not-held, escape-last, popover, dialog, alert-dialog, menu, menubar,
  tabs, accordion, collapsible, hover-card, navigation-menu, combobox, drawer and button. 36 files,
  1192 passed, 28 skipped (the existing engine skips).
- `not-held.browser.test.tsx` copied onto master's code (Chromium): 27 failed, 25 passed. Every
  busy row fails (the four run 7 rows and the "unrelated action pending" view-transition rows).
  The idle rows pass, as expected.

## Should fix

S1. **`pending` flashes on a controlled owner whose value has a new identity each render.**
`packages/ui/src/internal/action/use-controllable-action.ts:213`
(`pending = transitionPending || !Object.is(committed, deferred)`). On an urgent re-render of the
parent, `committed` is a new object and `useDeferredValue` returns the old one, so `pending` is
true for one commit. A deferred render follows. Probe (jsdom): a controlled
`<Slider.Root value={[20, 80]} valueChangeAction={() => {}}>` next to a text input. Each keystroke
in the input makes the Slider Root's `data-pending` go on, then off (MutationObserver:
`["data-pending=", "data-pending=null"]`). On master: none. Slider passes the prop straight
through (`slider/slider-root.tsx:417`, `controlled: value`), and `value={[a, b]}` built from two
states is a common pattern. In the same hook `pending` also feeds `held` in `use-step-commit.ts`.
Every other set-valued owner goes through `useValueSet`, which is keyed on JSON, so they are
safe. Possible fixes: normalise Slider's array the way `useValueSet` does, or give the hook an
`equals` option for the lag comparison. Add a row: an urgent re-render of the parent with an
equal value sets no `data-pending`.

S2. **Component design docs still describe a Close part without `action` running in its own
transition, and the Cancel as held.** Conventions 4.3 and 2.3 (master) and the code say
otherwise. Per CLAUDE.md, `design/` holds current rules only. Stale passages:
- `design/components/alert-dialog.md` walkthrough 4 (about lines 478–492). It says the Cancel's
  close is entangled "so the dialog stays open … until the action settles", "A rejection still
  reaches the boundary", and "every Close part runs in its own transition, conventions 4.3".
  That is true only on the awaited path now. On the urgent path the dialog closes at once and a
  rejection goes to the owner-gone route, as in walkthrough 3.
- `design/components/menu.md:349-350`: "An Item without `action` … runs through the item's
  transition all the same … inside that transition".
- `design/components/dialog.md:826-828`: "always from inside the part's own transition … without
  `action`, `run(() => requestClose(...))`". Also row 266, "`openChangeAction(false)` awaited;
  committed `false` commits", which does not cover the urgent path.
- `design/components/popover.md:796-800`: "every click runs in the part's own transition, without
  `action` too". Also row 276, "with or without `action` … awaited in the Close's own
  transition".

S3. **AlertDialog Cancel while the confirm runs (urgent path): consistent, but it will surprise
users. Document it more strongly.** It matches the vision (nothing to await, not held). It also
matches walkthrough 3: Escape already lets the dialog leave while the work runs. But for a
destructive confirm the user now sees the dialog close on Cancel while the delete goes on. If the
delete fails, the error goes to `reportError` only, so the app shows nothing.
`packages/docs/src/pages/AlertDialogPage.tsx:139` says the dialog closes at once. It should also
say:
- the work is not cancelled;
- a later failure reaches no Error Boundary;
- recipe 9.3 (`disabled={deleting}` with `useOptimistic`) is the way to keep the user in the
  dialog.

Put it in the release notes as a behaviour change of AlertDialog specifically. The
current line is buried in the Close-part bullet.

S4. **The library-wrapper gap: the rule is consistent, but the user docs overclaim.** Under "any
action prop means awaited", a wrapper that is always passed counts as an action. That keeps
these on the awaited path: Combobox's value (`runValueAction`), the commits of Slider and
NumberField (`runCommit`), and Menu checkbox and radio items. The design records this
(`internal-hooks.md` 3.4, CHANGELOG correction 4). The public docs do not:
- `packages/docs/src/pages/ActionPropsPage.tsx:421` "Not held: an uncontrolled part with no action
  prop".
- `packages/docs/src/pages/ActionPropsPage.tsx:612-613` "Parts inside the overlay that are
  uncontrolled with no action (the Combobox in a command palette) are not held either". The
  palette's *listbox* is not held, but picking an option is: the committed value (the form
  value, `data-pending` on the Root) waits for any unrelated save.
- `SKILL.md` item 3 makes the same blanket claim.

Either add the exceptions in one sentence on each of these pages, or close the gap. Closing it
looks feasible, and a follow-up issue in this repo should cover it:
- the Menu checkable items' wrapper exists only to run the deferred close (`after`), which an
  urgent write could run directly;
- Combobox's wrapper does rollback and close, and there is nothing to roll back on the urgent
  path.

Slider and NumberField commits have no content region, so for them the cost is only a
`data-pending` that belongs to someone else's save.

S5. **No suspending-content row on the urgent path for Tabs.** `testing.md` 10.1 says "The
suspending-content row above runs on both paths". The Tabs Harness always passes
`valueChangeAction` (`packages/ui/src/tabs/tabs.test.tsx:104`), so the "suspending content" rows
(`tabs.test.tsx:824`) cover only the awaited path. The overlay suite has the urgent and the
controlled-plain-`setState` rows, which is good. My probe passed: an uncontrolled Tabs with no
action whose new panel suspends keeps the old panel, shows no fallback, has `data-pending` on the
Root, and switches when the panel resolves. Add that row to `tabs.test.tsx` (or the value suite)
so the guarantee is not left to chance. Accordion and Collapsible always render their panel
content, so they cannot suspend on open and need no such row.

S6. **The release-note list in the CHANGELOG (line ~19503 on), additions:**
- A **controlled** owner whose value changes urgently (a plain `setState`, an external store)
  now shows `data-pending` for one commit and renders once more in the deferred render. With S1
  unfixed, this also happens on every urgent parent render for an unmemoised Slider value.
- The content of such an urgent controlled change now commits in a deferred render, and a
  deferred render is view-transition-eligible. So the **consumer's own** `<ViewTransition>`
  (`default` class) around it now animates where it did not before. The list mentions only the
  part's own type map.
- The exceptions of S4: a Combobox value, Slider and NumberField commits, and Menu checkable
  items are still held without a consumer action.
- An action-less Close part and closing `Menu.Item` now show the Root's `pending` (on the urgent
  path, for one deferred render) rather than a transition of their own.
- The AlertDialog item of S3, as a bullet of its own.

## Nits

N1. **A fact's deferred lag can skip the deferral of the next urgent write.**
`use-controllable-action.ts:202`: `deferred = deferredEpoch === epoch ? deferredCommitted :
committed`. If an urgent-path write lands before the fact's deferred render has committed,
`deferredEpoch !== epoch`, so `deferred` is the new `committed` in an urgent render. Content that
suspends then mounts urgently and shows a fallback. The window is normally sub-frame. But React
shares one deferred lane per render, so if other deferred work spawned in the fact's render
suspends, the window stays open. That is rare (an Escape followed by a quick re-open with
suspending content). It could be closed by returning `committed` only while it still equals the
value the fact adopted.

N2. **`adoptFact` does not clear `urgentIntent`.** A fact in the same task as an urgent write,
before any render, leaves `latestInFlight()` reporting the urgent write instead of the fact. Very
rare. `inFlight.next` is updated only when `count > 0`.

N3. `TransitionsPage.tsx:219`: "This was measured before the Panels read a deferred value". The
table now describes old behaviour. Re-measure it rather than keep a caveat.

N4. Comment lines over the width at `internal/overlay/use-apply-open-state.ts:48` and
`internal/overlay/use-overlay-root.ts:18-19` (oxfmt does not reflow comments).

## Checked and fine

- **The urgent path** (`use-controllable-action.ts:292-324`):
  - It is taken only when the owner is uncontrolled, the dispatch is not stateless and
    `action === undefined`, read from the last committed props.
  - It supersedes in-flight dispatches as an awaited one would. `latest` and `latestWrite` are
    advanced, so a superseded rejection goes to `reportDropped` and a superseded resolution does
    not write. `settle` still counts, so `pending` stays on until they end (mixed burst only).
  - Single-valued: the drop epoch drops the in-flight patches in the urgent commit, and `burst`
    is cleared for `whole`.
  - Set-valued: the in-flight entries are replayed onto the urgent value at the last settle.
  - The S4 hook rows cover this.
- **`deferred` and `pending`:** in a transition render `useDeferredValue` returns the new value,
  so the awaited path is unchanged. After an urgent write `pending` covers exactly the lag, which
  is what the apply effects, Accordion's and Collapsible's re-apply, and Collapsible's
  disabled-toggle branch need: they skip while lagging.
- **The two-counter split** is right. With one epoch, every urgent write would make
  `deferredEpoch !== epoch` and so skip its own deferral. Facts are not deferred, and the hook
  row plus `escape-last` cover it.
- **`latestInFlight()`:** the urgent intent until `committedWritten` (insertion effect) catches
  up. This is what dedupes the StrictMode re-run of the mount reconciliations. The Select fix
  (`use-native-select-value.ts`) is consistent with it.
- **The companion transition:** started after the write, outside any scope, only when there are
  types. The browser rows check one view transition with the types and none at the end of the
  unrelated action, in both engines. The sub-frame caveat is documented (5.1) and is shared with
  the awaited path.
- **The reader audit (S7):** the rename of `OverlayRootState.committed` to `deferred` makes the
  compiler enforce it for overlays. Checked:
  - Popup state `open` and visibility, the close hold, `useShownNameWarning`, the apply effect,
    Dialog Title/Description, Combobox and MultiSelect list presence, the active-option
    revalidation, Combobox's Enter/Escape "open on its way" checks and its announcement, and
    HoverCard `active`: all on `deferred`.
  - `aria-expanded` reads the DOM-observed `shown`.
  - The Tabs Tab, `aria-selected`, roving focus and the Indicator read `optimistic`. The Panel
    `hidden` and `data-selected` read `deferred`, and the `prev` of the Tabs types reads
    `committed`.
  - Accordion and Collapsible alias `deferred` for every content and reveal reader. The mount
    reconciliation runs in the first commit, where the two are equal.
  - Value owners without content regions stay on `committed`.
  - I found no missed reader.
- **`use-owner-request.ts`:** set in the event and dropped by a render-time adjustment once the
  owner is not pending. A Close part without `action` resolves `whilePending` to `"run"`, so it
  has no `aria-disabled`. That matches conventions 2.5.1 and 4.3 and the 1228/1232 rows. Menu.Item
  does the same.
- **The controlled overlay opened with a plain `setState`:** content that suspends keeps the popup
  closed with `data-pending` and no fallback (an overlay suite row, every overlay).
- **Docs:**
  - The Action props section is accurate apart from S4.
  - The Button page and `button.md` row 15 are right: the Trigger's urgent dispatch runs before
    the Button's transition starts.
  - The Menu, Menubar, Tabs, Next.js and React Router timing edits are accurate.
  - The `PendingOptimisticPage` definitions match the new `pending`.
