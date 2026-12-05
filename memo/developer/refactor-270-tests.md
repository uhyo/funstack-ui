# #270 step 2: safety-net tests before the overlay and controls refactors

Branch `dev/270-tests` (from origin/master 101f256d). Tests only, no library source change.
Sources: memo/reviewer/refactor-audit-2.md section 3 (mutation ids AO*, LG*, SC*, FD*, VA*),
memo/architect/refactor-audit-2.md (B2), user decisions on #270 (2026-12-05).

## Method

- Mutations applied one at a time with a scratch script (replace one exact snippet, run, restore
  the file), never committed. Snippets below are what was removed or changed.
- Browser rows: Chromium and Firefox locally (WebKit's host libraries are missing on this machine;
  CI runs it). jsdom where jsdom can see the behaviour.
- Reachability first: before writing rows for AO2, AO3, AO9, AO10 and LG8 I instrumented each
  branch with a `console.warn` and ran the whole jsdom and Chromium suites (`--silent=false`;
  vitest 5 hides console output of passing browser tests otherwise). Result on master: AO2, AO3
  and LG8 were never reached by any test; AO9 was reached in ~400 rows but always with nothing
  inside to re-join; AO10 actually stepped something out in one row only (the "non-modal Dialog
  inside a Popover dismissed by a press outside" row), where the later boundary hide masks it.

## Rows added and what they kill

| Mutation | Row (file) | Result |
| --- | --- | --- |
| LG1 `stepOut` without `stepOutNested(popoversOnly)` | 3 levels Popover > Popover > Popover in a container closed by state, 4 variants (keepMounted x CSS exit) (`internal/overlay/step-out-branches.browser.test.tsx`) | killed, 4 rows + the AO9 row, Chromium |
| LG2 `popoversOnly` filter off | non-modal Dialog in a Popover whose press-outside dismissal the parent refused: no `close` event on the dialog (same file) | killed (2 rows) |
| LG3 `stepOut` does not set `stepped` | Popover opened by its Trigger, stepped out with a Collapsible panel, then a foreign `interestfor` button gains and loses interest: no `openChangeAction(false)`, no `onOpenChange` (same file; Chromium only, `supportsInterestFor`) | killed |
| AO1 (bonus) own show without `stepOutNested(true)` | the AO9 row below | killed |
| AO2 no step out when shown inside a hidden layer | Popover in a keepMounted Dialog whose element a script `close()`s while the Popover re-renders in the same task: out of the top layer before the `close` event's commit (same file) | killed |
| AO9 `rejoin` does not pass through a shown popup | Popover in a non-modal Dialog in a modal Dialog that a script closes and the parent refuses: the popover's step out and return coalesce, no `toggle` to closed (same file) | killed (needed the toggle assertion: without it the popover's own re-render after its `toggle` masks the branch) |
| AO10 trailing walk removed | non-modal Dialog in a Popover dismissed by a press outside, checked during the Popover's CSS exit (content still mounted) (same file) | killed |
| SC8 `takeEdit` does not consume | controlled NumberField in a Form: + press dismisses server error A, next settle shows B, the parent's own `value` change keeps B (`number-field/number-field.test.tsx`) | killed |
| SC11 stateless rejection ignores `seq` | kept draft S typed while a + hold is held, the hold's release commits W (the draft stays), S rejects, W resolves: no `"dismiss"` (same file) | killed |
| SC9 `commitStateless` without `setLive` | invalid draft after a rejected + press, while its action pends: `state.value` is 5 (same file) | **survives**: see below |
| FD2 Field's mirror onto the surface removed | NumberField with a cross-field `validate`, one keystroke in the other field ("10" → "1") makes it invalid: visible input `:user-invalid`, error shown (`field/field.browser.test.tsx`) | killed, Chromium and Firefox (the error is not shown; a two-keystroke edit masked it, the NumberField's own re-render mirrors later) |
| VA1 `nativeValid` ignores `badInput` | `TextField type="number"`, "1e" typed: `badInput`, `details.valid` false (`field/details-valid.browser.test.tsx`) | killed, Chromium and Firefox |
| VA3 no named-member preference | CheckboxGroup with a Parent first in a Field with `validate`: the slot is on the first named Item, not the Parent (`field/field.test.tsx`, jsdom) | killed |
| VA4 no checked-radio preference | RadioGroup with the second radio checked, a server error at a settle: focus on the checked radio (`field/field.test.tsx`, jsdom) | killed |
| EX1 `visible` without `exit.held` (use-popover-popup) | shared exit rows for MultiSelect (Trigger close, Escape) and HoverCard (lost hover, Escape with focus inside) (`multi-select/multi-select.browser.test.tsx`, `hover-card/hover-card-exit.browser.test.tsx`) | killed, 4 rows |
| ESa `isComposingKey`: `event.isComposing \|\| event.keyCode === 229 \|\| …` → without `event.keyCode === 229 \|\|` | escape-layer suite (`__tests__/escape-layer.test.tsx`) | killed in all 8 drivers |
| ESb `createEntry`: `cancelLate = afterDispatch(event, run);` → `cancelLate = () => {};` (no late path) | same | killed in the 4 recorded layers |
| ESc `createEntry`'s `dispose`: the line `win?.removeEventListener("keydown", onWindow);` deleted (the decision leaves the per-event window listener in place; the reviewer's variant, no window listener at all, kills the same 4) | same | killed in the 4 recorded layers |
| ESd `isRequest`: the line `!event.defaultPrevented &&` deleted | same | killed in all 8 drivers |

Also added: MultiSelect in `describeOverlayOpenState` (98 rows, all pass; not mutation-tested
beyond the existing AO/LG kills, it is coverage of a missing member).

## Not reachable / equivalent (not deleted; for the caller to decide)

- **LG8** (`steppedOut` ignores `isShown()`): equivalent today. All four `isSteppedOut` callers
  (`use-interest-dismiss.ts`, `use-hover-card-interest.ts`, `menubar.tsx` `closeMenu`,
  `navigation-menu-item.tsx` focusout) consult it only in the `else` of
  `isPopoverOpen(popup)`, on the same element the gate reads (`popupRef.current`, connected), so
  `!isShown()` is always already true there. Instrumentation: never reached with `stepped &&
  isShown()` in the whole jsdom + Chromium suites. A simplification candidate (B only if a
  future caller reads it while shown).
- **AO3** (`closedByStepOut`): not observable today. The line keeps a popup that a step out
  *closed* (closes-when-hidden kinds) from being queued on the container's show. The only way
  the queue could run before that popup's close commits is a container shown in the same commit
  (a refused fact of the container). In that commit the popup's `rejoin` (set by its last run,
  which still says committed open) re-shows it anyway, so the queue is redundant there. That
  re-show is itself a **bug**: the closed popup flashes (`beforetoggle` closed, open, closed)
  until its close commits. Row kept as `it.fails` in step-out-branches.browser.test.tsx ("a
  manual HoverCard in a Popover a script hides, refused by the parent"), Chromium and Firefox.
  Suggested issue: "a closes-when-hidden popup closed by its container's re-show is shown again
  by its rejoin before its close commits (flash)". Fixing it (the rejoin checking `shared.open`
  as `closedByStepOut` does) would make AO3 observable or redundant; decide there.
- **SC9** (`commitStateless` without `setLive`): near-equivalent. `live` only differs from the
  shown value when the optimistic value changes without a step, and every NumberField path that
  changes it writes `live` (steps, the platform reset's step, the rollback's `"dismiss"` step,
  which runs while the commit still holds and so is never skipped as equal). With `held` true,
  `shownRef` already is `live.value`. The row stays as an outcome guard.
- **LG3 scope**: `stepped` from `stepOut` is only read through Popover's interest rule: Menu,
  Combobox, MultiSelect, HoverCard and NavigationMenu are closes-when-hidden (their `stepped`
  comes from `closeWith`, LG11), Dialog has no `isSteppedOut` caller. So the LG3 row is
  Chromium-only (`interestfor`).

## B2 (architect audit): confirmed for NavigationMenu

`internal/overlay/double-report.browser.test.tsx`:
- NavigationMenu.Item opened by its parent while a button outside the nav has focus, focus moved
  to a link in the panel, Escape: the close watcher hides the panel and the platform moves focus
  back to that button at once; the `focusout` leaves the item before the `toggle` task; the
  focus-leave rule finds the panel hidden and intended open and calls `requestClose`. Reports:
  `["openChangeAction", "onOpenChange"]` in Chromium and Firefox. Kept as `it.fails`.
  Locally adding `!context.hiddenBeforeToggle()` to the rule (the Menubar's check) made the row
  pass (one `onOpenChange`); not committed.
- use-interest-dismiss: the window was not reached. Chromium fires `loseinterest` from inside a
  light-dismiss hide while the popup still reads as shown, so the rule takes its first branch. A
  passing guard row (interest open, press outside, one report) stays.
- Per the user's decision this is a bug fix (B2 confirmed): fix in its own branch, flip `.fails`.

## Not done

- **HoverCard in `describeOverlayOpenState` (jsdom)**: not added. The suite opens through
  `user.click(trigger())` in 64 places and needs at least one part close; a HoverCard opens on
  hover / focus after a delay and has no part close (hover-card.test.tsx says so in its header and
  covers the equivalents). Adding it means generalising the suite's open gesture and making
  `partCloses` optional, row by row (Trigger-click semantics, `data-pending` on the Trigger, the
  cancelled click). Left for a decision. HoverCard got the exit rows instead.
- The per-file Escape rows (dialog-escape, tooltip, hover-card) were not replaced by the new
  suite: the suite is additive; folding the duplicates is a later cleanup.

## Notes

- Test infra change: `describeExitRows` extracted from `describeOverlayInBrowser` (same rows,
  same titles) so MultiSelect and HoverCard can run them.
- `.vitest/attachments` failure screenshots from mutation runs are untracked; not committed.

## Follow-up: #276 and #277 fixed, review items (branch `dev/276-277`)

- **#276** fix: `navigation-menu-item.tsx` focus-leave rule adds `!hiddenBeforeToggle()`. The
  double-report row is a plain `it` now; removing the check fails it in Chromium and Firefox.
- **#277** fix: the `rejoin` in `use-apply-open-state.ts` shows only while `shared.open`.
  Why that is the condition and not just one that passes: `shared.open` is written to the run's
  committed `open` at every run (each run also replaces the `rejoin`), and is cleared only when
  this popup itself reported a close (a closing walk's `closeWithLayer`, or `afterDisconnect`,
  which runs after the `rejoin` was cleared). So within one `rejoin`'s life it turns false
  exactly when "closed and reported, the report's commit not yet run", the state in which the
  Root has been told closed and showing would contradict it. A refused report re-runs the
  effect with `open` true, which sets `shared.open` again and leaves a new `rejoin`. The same
  meaning `closedByStepOut` gives the queue. I first added the check to the queued
  `afterShow` show too; no row could tell (mutation R277q survived), and by the AO3 analysis
  that entry is never live after a report (queued only while hidden; walks report a hidden popup
  only when its layer is closing, and the next run cancels the entry), so it was left out.
  Removing `shared.open` from the `rejoin` fails the AO3 row in Chromium and Firefox.
- Design: `popover.md` 2.5 ("The container's next show brings them back") and
  `navigation-menu.md` 3.2 ("Focus leaving the Item") amended; CHANGELOG entry appended.
- T1: the LG3 row now waits for `interest` and `loseinterest` at the popup before its negative
  checks (still killed by LG3); the double-report guard row asserts the interest open
  (`interest` heard, first `openChangeAction` is `true`) and the `loseinterest`; the
  NavigationMenu row asserts the `focusout` left the Item while the panel was already hidden.
- T2: the AO10 row has its own 60 s exit (instant enter), asserts in Chromium that the exit runs
  and the content is still mounted, then finishes the exit by hand (still killed by AO10).

### Release notes

- NavigationMenu: an Escape that closes a panel and returns focus outside the Item (a panel
  opened while focus was elsewhere) is reported once, to `onOpenChange(false, { reason:
  "dismiss" })`; it no longer also called `openChangeAction(false)` (#276).
- Nested popups: a popup that closes when what is around it hides (Menu, Combobox, MultiSelect,
  HoverCard, NavigationMenu panel, a Popover opened by interest) no longer flashes open for a
  moment when its container is shown again right after hiding (a container whose dismissal the
  parent refused) (#277).
