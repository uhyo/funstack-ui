# Review of #270 A4 (`92fcd38b` on `refactor/270-a6`): step-out state in the gate, `quietNextShow`

Scope: this commit only (A6 above it reviewed separately). Re-done from scratch after the earlier
attempt was lost to a reboot.

## Verdict

**Merge.** Behaviour preserved: every former read and write of `link.current.{connected, open,
returning}`, the gate's `stepped` / `open` and `refusedFact` maps one-to-one onto the new API.
The only differences are in two cases no caller can produce (Info 1 and 2). The LG8 removal is
equivalent. The new `afterShow` check cannot suppress a legitimate show. Every safety-net
mutation is still killed in both engines. The five survivors are untested paths: they predate
this commit and none of them blocks the merge (gaps G1 and G2 below are worth rows later). Two
documentation nits.

## Checks (worktree at 92fcd38b)

- tsc, lint (design refs, layering), format:check: clean.
- jsdom overlay and component dirs: 2278 tests, 2277 pass, 1 skipped. The full jsdom run fails
  only `directives.test.ts` without a build, which is expected.
- Browser, Chromium + Firefox, internal/overlay + menu, popover, dialog, hover-card,
  navigation-menu, menubar, combobox, multi-select, drawer, alert-dialog: 2300 pass, 40 skipped.

## 1. Trace of the state (old -> new)

| Old | New | Same? |
|---|---|---|
| effect: `shared.connected = true` (both modes), cleanup `= false` | `setEffectsConnected(true/false)`, before the mode branch as before | yes |
| effect: `shared.open = deferred`; `gate.setOpen(deferred)` | `gate.commit(deferred)` sets `open` and `committed` | yes; `adopt` / `see` / `setOuter` between them are pure (`registry.adopt` only prunes) |
| `!deferred`: `factAdopted()`, `returning = false`, `gate.shown()` (stepped = false) | `commit(false)` clears `stepped` and `returning`; `clearQuiet()` | yes |
| driver `stepOut` wrapper: `stepOut(el); if (open) returning = true` | gate `stepOut`: after `driver.stepOut`, `stepped = true; if (open) returning = true` | yes; `driver.current.stepOut` has no other caller, and the early returns match |
| boundary check: `gate.stepOut(false); if (open) returning = true` | `gate.stepOut(false); markReturning()` | yes |
| `close` / unmount check: `if (open && ...) { open = false; report() }` | `stillOpen()` / `reportClosed()` | yes |
| `closedOrRemoved` read the gate's `open` (never cleared by a report) | reads `committed` (never cleared by a report) | yes; keeping it separate from `open` is right, as the dev note says |
| `showNow`: `markFact` if quiet; `returning = false`; show; `gate.shown()` | `markQuiet` if quiet; show; `gate.shown()` (stepped and returning) | see Info 1 |
| `markFact` (Dialog close fact, Popover toggle fact, no-event report), `takeRefusedFact`, `factAdopted` | `markQuiet`, `takeQuiet`, `clearQuiet` | pure rename |

`gate.shown()` has one caller (`showNow`), so the extra `returning = false` in it reaches
nothing else.

**Info 1 (not a finding).** `returning` is now cleared after `show(element)` rather than before.
It differs only (a) when `show` throws, where `returning` stays set but `stepped` stays set in
both versions; or (b) if this popup were stepped out synchronously inside its own show. In (b)
the new code is the more consistent one. Nothing reads `returning` during the show: only this
popup's own effect, `rejoin` and queued callbacks read it.

## 2. LG8

All four `isSteppedOut` callers (`use-interest-dismiss.ts:88`, `use-hover-card-interest.ts:178`,
`navigation-menu-item.tsx:139`, `menubar.tsx:82` through `isOpenStillPending`) reach it only when
`isPopoverOpen(popup)` is false. `popup` is the element the gate reads (`popupRef.current`, or
HoverCard's state element, re-attached when it changes). Every gate behind them is a
`usePopoverPopup` gate whose `isShown` is `isPopoverOpen`. **Equivalent.**

**Info 2.** In theory the two could differ if `popup` were a stale element while the gate's
current element is shown by the platform without `showNow`. HoverCard re-attaches on a change of
element, so this does not happen.

## 3. The queued `afterShow` check

An entry is queued only by a run with committed open whose `stillOpen()` was true. `stillOpen()`
then becomes false only through `reportClosed()`, and a report always leads to a commit that
re-runs the effect: an uncontrolled close re-renders, and a controlled refusal re-runs it
(conventions 3.9.4). That re-run's cleanup cancels the entry, then decides again with
`commit(true)`. So the check can only skip a show that the pending re-run would decide anyway.
**It cannot suppress a legitimate show.** As the changelog says, no row can reach it (AS1
survives).

## 4. Mutations (one at a time; jsdom overlay and component dirs, browser internal/overlay; all runs complete)

| Id | Mutation | jsdom | Chromium | Firefox |
|---|---|---|---|---|
| LG1 | `stepOut` without `stepOutNested` | 1 | 5 | 5 |
| LG2 | without the `popoversOnly && !hiddenByLayerShow` return | 1 | 2 | 2 |
| LG3 | without `stepped = true` | 2 | 1 (interest row) | 0 (interest is Chromium-only, as documented) |
| LG13 | `closeNested` without `else layer.stepOut(false)` | 0 | 4 | 4 |
| AO2 | without `gate.stepOut(true)` | 0 | 1 | 1 |
| AO3 | `closedByStepOut = false` | 0 | 0 | 0 |
| AO9 | `rejoin` without the pass-through | 0 | 1 | 1 |
| AO10 | trailing step out / close walk removed | 0 | 1 | 0 (as before, T2) |
| RET1 | gate `stepOut` without `if (open) returning = true` | 0 | 15 | 15 |
| RET2 | boundary check without `markReturning()` | 0 | 0 | 0 |
| RET3 | `commit(false)` without `returning = false` | 0 | 0 | 0 |
| RET4 | `shown()` without `returning = false` | 0 | 0 | 0 |
| STP1 | `commit(false)` without `stepped = false` | 0 | 0 | 0 |
| RET5 | `returning()` always false | 0 | 24 | 24 |
| Q1 | `showNow` without `markQuiet()` | 0 | 25 | 25 |
| Q2 | effect without `clearQuiet()` | 4 | 0 | 0 |
| Q3 | `takeQuiet` does not clear | 1 | 0 | 0 |
| Q4 | Popover toggle fact without `markQuiet()` | 3 | 0 | 0 |
| REP1 | `reportClosed` does nothing | 0 | 1 (AO3 row) | 1 |
| AS1 | `afterShow` without `stillOpen()` | 0 | 0 | 0 |
| AS2 | `afterShow` quiet without `returnsQuietly() && returning()` | 0 | 8 | 8 |

The survivors (AO3, RET2, RET3, RET4, STP1, AS1) were also run against the Chromium browser files
of internal/overlay, menu, popover, dialog, hover-card, navigation-menu, menubar, combobox,
multi-select and drawer: 1152 tests each, 0 fail. The AO3 + AS1 double mutant also survives
(Chromium + Firefox, internal/overlay).

What the survivors are:

- **AO3 + AS1: guards with no row that can reach them.** `closedByStepOut` keeps the entry from
  being queued, and the new `afterShow` check would skip it anyway. Either way, the report's
  commit cancels the entry first (section 3). The behaviour the AO3 row covers is held by the
  `rejoin`'s `stillOpen()` (REP1 kills). Not blocking.
- **RET4: equivalent in practice.** A stale `returning` after a show is read only at a later
  `showNow`. Before one, either `commit(false)` clears it or a step out sets it again. A refused
  fact's re-show is quiet anyway. A modal dialog ignores quiet, and HoverCard is always quiet.
- **G1 (RET3, STP1): a real but untested path, present before this commit.** A popup closed in
  state while stepped out, then opened again while its container is shown. Without the clear:
  - RET3 makes that open a quiet show (no initial focus);
  - STP1 makes `isOpenStillPending` treat the pending open as stepped out, so the
    focus-leave / lost-interest / supersede closes skip it.

  This is review of #259 S1. It has no browser row. Worth one row per mutation; not blocking,
  because the code is unchanged in substance from master.
- **G2 (RET2): a real but narrow path, present before this commit.** A boundary hides a popup
  that is committed open but not shown at that moment (waiting on a queue, or its close event
  still to come). Without `markReturning()`, its later show takes initial focus instead of
  returning quietly. No row. Low.

## 5. Docs

nested-popups.md (4.1, 6.3) and conventions 3.9.16.x (`overlay-open-state.md`) still read right:
"returning" is defined there, and "the refused re-open's" show in 6.3 is the concept, not the
flag. 3.9.4, popover.md 2.5, dialog.md 2.5 and internal-hooks.md were renamed consistently. No
stale `refusedFact`, `markFact`, `setOpen` or `link.current` remains in source or design.

- **D1 (nit).** The writers of `quietNextShow` are described inconsistently:
  - `overlay-show.ts` (the `markQuiet` doc) says "Marked by its three writers" and then lists
    two kinds: a fact, and the apply effect's return show;
  - the CHANGELOG entry and the commit message count HoverCard's `quietShow` as a writer, but
    `quietShow` is OR'd in at the read (`use-popover-popup.ts` `showPopup`) and never marks the
    flag.

  Say "set by a fact hide (Dialog close, Popover toggle, the no-event report) and by the apply
  effect's quiet show; HoverCard's `quietShow` is applied at the read". The CHANGELOG entry
  cannot be edited, so fix the comment and, if wanted, add a one-line correction entry.
- **D2 (nit).** `effectsConnected` / `setEffectsConnected` is apply-effect lifecycle that the
  gate stores but never reads. It widens `OwnLayerGate` for "one owner" tidiness. Acceptable;
  a `useRef` in the hook would have been just as clear.

## Follow-ups (not blocking)

- Rows for G1 (RET3 and STP1 each) and G2 (RET2).
- D1 comment fix.
