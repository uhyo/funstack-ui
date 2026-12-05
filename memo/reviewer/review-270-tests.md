# Review of dev/270-tests (head 262dcb9b): #270 safety-net tests

Reviewed 2026-12-05 against `memo/reviewer/refactor-audit-2.md` section 3 and
`memo/developer/refactor-270-tests.md` (mutation table). Tests only; no library source change on
the branch (confirmed by the diffstat).

## Verdict

**Merge.** Every kill I re-ran holds, the extraction keeps the rows and titles exactly, and both
`it.fails` rows fail at the intended assertion and flip cleanly under a candidate fix. The
LG8 equivalence holds; the SC9 near-equivalence is plausible and survives the browser rows too.
Two low items about rows that can pass vacuously on a slow machine (no false failures).

## What I ran (scratch worktree, 262dcb9b; Chromium + Firefox unless noted)

- format, lint, tsc: clean. Full `test:jsdom` (after build): 7631 pass.
- Determinism: the new browser files (step-out-branches, double-report, hover-card-exit,
  multi-select, field, details-valid) 3 runs in a row: 120 pass / 4 expected fail / 4 skipped,
  identical each time. The new jsdom files (escape-layer, number-field, field, multi-select) 3
  runs: 721 / 721 each.
- **Mutations re-run** (scratch script: replace one exact snippet, run, restore):

| Mutation | Snippet changed | Result |
|---|---|---|
| LG1 | `layer-gate.ts` `stepOut` without `stepOutNested(popoversOnly)` | 5 rows fail (4 three-level variants + the AO9 row), Chromium |
| LG2 | without `if (popoversOnly && !driver.current.hiddenByLayerShow) return;` | 2 fail |
| LG3 | `stepOut` without `stepped = true` | 1 fail (Chromium, interest row) |
| AO2 | apply effect without `gate.stepOut(true)` (shown inside a hidden layer) | 1 fail |
| AO9 | `rejoin` without the `else if (isShown(element))` pass-through | 1 fail |
| AO10 | trailing `if (!isShown(element)) { stepOutNested / closeNested }` removed | 1 fail |
| SC8 | `takeEdit` without `lastReason.current = null` | 1 fail (jsdom) |
| SC11 | stateless rejection without `stateless.seq === commitSeq.current` | 1 fail (jsdom) |
| SC9 | `commitStateless` without `setLive(current)` | survives jsdom (231) and browser number-field + field (59): as claimed |
| VA3 | without the named-member `find` in `validityElementOf` | 1 fail (jsdom) |
| VA4 | without `checkedRadio ??` | 1 fail (jsdom) |
| VA1 | `nativeValid` without `v.badInput` | 2 fail (Chromium, Firefox) |
| FD2 | Field's surface mirror (`surface.setCustomValidity`) removed | 2 fail (Chromium, Firefox) |
| EX1 | `visible = ctx.deferred` (no `exit.held`) | 4 fail (MultiSelect x2, HoverCard x2), Chromium |
| ESa | `isComposingKey` without `keyCode === 229` | 8 fail (all drivers) |
| ESb | no `afterDispatch` late path | 4 fail (recorded layers) |
| ESc | no window `keydown` listener for the decision | 4 fail |
| ESd | `isRequest` ignores `defaultPrevented` | 8 fail |

All match the developer's table.

## `describeExitRows` extraction

Ran dialog, menu, popover and navigation-menu browser files (Chromium) with the branch's
`overlay-browser-suite.tsx` and with master's, JSON reporter: 272 rows each, **identical full
titles**, identical statuses (270 pass, 2 skipped), 20 exit rows. (`vitest list` is not usable
for this: it does not expand the suite's generated rows.)

## The two `it.fails` rows

Run as plain `it` (Chromium + Firefox), both fail at the intended assertion and nowhere else:
- #277 (AO3 / rejoin flash), `step-out-branches.browser.test.tsx:302`:
  `['closed', 'open', 'closed']` vs `['closed']`.
- #276 (NavigationMenu double report), `double-report.browser.test.tsx:90`:
  `['openChangeAction', 'onOpenChange']` vs `['onOpenChange']`.

Flip check with candidate fixes (scratch, not committed):
- NavigationMenu focus-leave rule plus `&& !context.hiddenBeforeToggle()` (Menubar's check);
- the apply effect's `rejoin` show condition plus `shared.open &&` (as `closedByStepOut`).

With both, the two rows pass as plain `it` in both engines, so `.fails` would report "expected
to fail" and flip cleanly. The same two changes keep Chromium overlay, hover-card, popover,
navigation-menu and menu browser files green (924 pass) and jsdom navigation-menu + overlay
(496). Useful starting points for #276 / #277; not reviewed beyond that.

`it.fails` passes on any throw, so a broken setup would also "pass". Both rows have settle
steps that throw on setup problems too. Acceptable for two rows tied to open issues; the
issues should say to remove `.fails` in the fixing commit.

## LG8 and SC9

- **LG8 equivalent: agree.** All four `isSteppedOut` callers (`use-interest-dismiss.ts:90`,
  `use-hover-card-interest.ts:180`, `menubar.tsx:88`, `navigation-menu-item.tsx:143`) reach
  it only in the `else` of `isPopoverOpen(popup)`, with `popup` read from the same `popupRef`
  the gate reads (null guarded), and every gate behind them uses `isPopoverOpen` as `isShown`
  (all `usePopoverPopup`; Dialog's `element.open` gate has no caller). So `!isShown()` is
  already true there.
- **SC9 near-equivalent: plausible.** Only NumberField calls `commitStateless`. The mutation
  survives jsdom and browser alike. The row stays as an outcome guard, which is right.

## Findings

### Low

- **T1. The LG3 row can pass vacuously.** `step-out-branches.browser.test.tsx` LG3 row: all its
  assertions after the hover are negative (`not.toHaveBeenCalledWith(false…)`, no
  `onOpenChange`). If the `interest` / `loseinterest` pair does not land inside the `flushFor(50)`
  / `flushFor(100)` windows on a slow runner, it passes without exercising the branch. Add a
  positive anchor: an `interest` listener on the popup and an expectation that it fired (and,
  if observable, a `loseinterest`).
- **T2. The AO10 row's 300 ms window.** The row relies on still being inside the CSS exit after
  `userEvent.click` plus a `settle`. The comment says "Where an engine runs no exit ... the row
  holds trivially", and that is also what a slow runner gets. A longer exit in `EXIT_CSS` for
  this row (or an assertion that the content is still mounted, with a long enough exit that it
  cannot flake) would keep the kill from depending on speed.

### Nits

- Same pattern, milder, in the double-report guard row (`flushFor(600)` then negative checks):
  an anchor that the interest open happened would help.
- The developer memo says ESc is "decision leaves the window listener"; I mutated "no window
  listener at all" and got the same 4 kills. Name the exact snippet in the memo's table so the
  next auditor can repeat it.
