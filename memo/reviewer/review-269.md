# Review of #269: a refused close keeps a Popover's interest open (dev/269, 61b5ae4e)

Reviewed 2026-12-05 against issue #269, review-263 R1, popover.md 2.5 "Closes when hidden",
overlay-open-state.md 3.9.16, the CHANGELOG entry and `memo/developer/issue-269.md`.

## Verdict

**Merge.** The three changes are small, correct in every path I traced, and each is
load-bearing (verified by revert). No blocker, no should-fix. Two low items and a few nits;
the side note about consumer refs is real and deserves its own issue (separate from #269).

## What I ran (scratch worktree, branch head 61b5ae4e)

- `pnpm format:check`, `pnpm lint` (design refs, internal layers), `tsc --noEmit`: clean.
- jsdom (after `pnpm build`): 159 / 159 files on the second run. The first run had one failure,
  `popover.test.tsx` "a Trigger inside a hidden popover is not focused (the outer stack
  closed)"; it passes alone (2 / 2) and in the full rerun. Unrelated to this change: jsdom has
  no `interest` events, so `interestOpen` is always false there and the new code is a no-op.
  A shared-window flake worth watching.
- Browser, Chromium + Firefox (WebKit lacks host libraries on this machine), `src/internal/
  overlay`, `src/popover`, `src/hover-card`, `src/tooltip`, `src/menu`, `src/navigation-menu`,
  `src/combobox`: 47 / 48 files, 2029 tests pass. The one failure is Firefox
  `two-step-mount.browser.test.tsx` "40 tries: every trusted click ...", which passes alone
  (123 / 123): load flake, unrelated.
- **Reverts, Chromium, `closes-when-hidden.browser.test.tsx`** (scratch, not committed):
  - echo guard removed (`handleHidden` clears always): 3 rows fail (the refused rows for the
    panel; the boundary's toggle is unheard, as the memo says).
  - commit-edge effect removed: 3 rows fail (#263 "opened by its Trigger after an interest
    open closed with a boundary" plus both "accepted close" rows).
  - `closes.hide` calling `noteClosed` again: 6 rows fail (all refused rows, both places).
  Matches the CHANGELOG's load-bearing claim.

## Correctness walk

- **Order in the close commit.** The apply effect (registered first) hides with the echo
  marked; the new layout effect then sees deferred true -> false and clears. Before the fix the
  same echo's `toggle` cleared it one task later; now it is cleared synchronously in the commit.
  No reader runs between (`whenHidden` is read at a step out request, `onLoseInterest` in an
  event).
- **Refused close.** `closes.hide` (echo) leaves the flag, the report's commit is refused so
  `deferred` never leaves true, the edge never fires: the flag survives. Correct.
- **Routed interest open.** `noteOpen` runs at `beforetoggle` while committed closed; the edge
  is open -> closed only, so the following commits (pending, then open) cannot undo it.
- **Facts** (Escape, lost interest, light dismiss) still clear at the `toggle`. A refused fact
  comes back as a non-interest open, as before; 2.5 now states it.
- **StrictMode.** The effect has no cleanup; the double mount run sees no open -> closed edge.
  The strict ref detach/attach at mount only resets the invoker of a popup not yet shown.
- **`<Activity>` / Suspense hide-reveal.** Effects are disconnected while hidden, the ref
  survives, and the reveal run sees a close committed while hidden (row "accepted close" in the
  boundary variant covers it).
- **Controlled vs uncontrolled.** Uncontrolled: `closes.report` -> committed false -> cleared.
  Controlled accepting: same. Controlled refusing: kept (the fix).
- **Other users of the hook.** Only Popover passes `closesWhenHidden: "interest"`; Menu,
  Combobox, MultiSelect, NavigationMenu, HoverCard pass `true`, so `isInterestOpen` decides
  nothing for them. The flag still gates `onLoseInterest`, which matters for HoverCard's
  flagged (`interestfor`) path only; Tooltip does not use this hook. See L2.

## Findings

### Low

- **L1. A close and a re-open both committed while a boundary hides the popup leave a stale
  flag.** `use-popover-popup.ts:378-382`. Interest-opened Popover inside an `<Activity>`; the
  boundary hides it (closed, reported, parent accepts), then the parent sets `open` back to
  true while still hidden. At the reveal the effect sees committedOpen true and `deferred` true:
  no edge, the flag stays, so this parent-driven open is treated as an interest open and the
  next boundary hide closes it instead of stepping it out. Before the fix `closes.hide` cleared
  it. Narrow (needs a programmatic re-open under a hidden boundary; lost interest is not
  affected because the detach's `reset()` forgot the invoker). Acceptable as is; if wanted,
  key the flag to an open generation (`ctx.nextOpenGeneration` / `epoch`) instead of a
  committed edge. Not worth blocking.
- **L2. HoverCard behaviour change not recorded.** A controlled HoverCard (flagged path,
  Chromium) whose parent refuses the close-when-hidden now comes back still an interest open,
  so a later lost interest hides it; before, it stayed. Consistent with the new rule and
  probably desirable, but neither the CHANGELOG entry nor hover-card.md mentions HoverCard, and
  no row covers it. One sentence in the changelog entry would do.

### Nits

- `design/components/popover.md` 2.5: the new sentences leave one line far past the wrap width
  ("... ends it at once. When its own step out before its layer's show closes it, that run of
  its"), and "(Chromium ends the button's interest inside the hide, so the next interest lost
  after the pointer comes back to the button)" has no verb; e.g. "so what hides it is the next
  loss of interest, after the pointer comes back to the button". "A fact's hide (2.9: ...)"
  cites 2.9 for facts; 2.3 is where the fact table is.
- `closes-when-hidden.browser.test.tsx:5-7`: the header comment was edited by hand and now breaks
  after "a HoverCard hidden while its"; reflow it.
- The third row's name ("an accepted close still ends the interest open") is only half true
  outside Chromium, where it drives the Trigger part alone. Fine (no skip), but the name could
  say so or the non-Chromium half could be a separate row.

## Developer's side note: consumer ref change while shown

**Real.** `useRender` memoises the merged ref on the consumer's `ref`, so an inline callback ref
gives a new merged ref each render; React runs the old ref's cleanup (`resetInterest()` in
`setElement`, `use-popover-popup.ts:583`) and attaches again, and `interestInvoker` is null
from then on. `onLoseInterest` then returns at `source !== interestInvoker.current`.

Probe (Chromium, throwaway file): uncontrolled Popover, `interestfor` button with
`interest-delay: 0s`, `<Popover.Popup ref={(el) => {...}}>`; hover the button (interest open,
shown), re-render the Popup (state change in its parent), hover outside, wait 1 s. Log:
`ref el | interest | --bump | ref cleanup | ref el | --out | loseinterest | shown true`, 5 / 5
runs (two early runs with a 200 ms wait were mixed, so the issue should use a generous wait).
Without the inline ref the popup hides.

Worth an issue: inline callback refs are common, and any re-render while shown (the parent's
state, the Root's own pending flag settling) is enough, so an interest-opened Popover (and
HoverCard on its flagged path) can stay open after the pointer leaves until Escape or light
dismiss. Fix direction: forget the invoker only when the element really goes (a different
element attaches, or none by the next task), the "scoped to the element" variant the developer
tried and reverted as not needed for #269. Same applies to `interestHideTask`, which the reset
also cancels: a re-render between `loseinterest` and its one-task hide drops the hide.
