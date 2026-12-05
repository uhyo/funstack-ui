# Review of #271 + #269 follow-ups (dev/271, 5df00f40)

Reviewed 2026-12-05 against issue #271, `memo/reviewer/review-269.md`, popover.md 2.5 / 2.9,
hover-card.md 2.5, the CHANGELOG entry and `memo/developer/issue-271.md`.

## Verdict

**Acceptable with one minor fix before merge (docs only).** The code change is correct and the
new rows fail without it. The fix: the "Chromium finding" in the CHANGELOG entry (and the
HoverCard row's comment) blames the wrong thing. The cause is the library's own HoverCard.Trigger
removing `interestfor` while the link has interest, combined with a Chromium bug; `display: none`
is not the cause (S1). The CHANGELOG is append-only, so correct the entry before it lands. The
same mechanism gives a new user-facing bug of the #271 kind on the Trigger side. It needs its own
issue (S2) and does not block this branch.

## What I ran (scratch worktree, 5df00f40)

- `pnpm format:check`, `pnpm lint`, `tsc --noEmit`: clean.
- Browser, Chromium + Firefox: `src/internal/overlay`, `src/popover`, `src/hover-card`,
  `src/tooltip`, `src/menu`, `src/combobox`: 46 / 46 files, 1951 pass.
- New and #269 rows (`-t "inline ref|refused|accepted"`, Chromium): 8 / 8, four runs in a row.
- **Reverts** (scratch):
  - `attach` without the same-element early return: both inline-ref rows fail (Popover,
    HoverCard).
  - Pre-#269 behaviour (`closes.hide` calls `noteClosed`, `handleHidden` clears always): the
    HoverCard refused-close row fails.

## Code (`use-interest-dismiss.ts` `attach`, `use-popover-popup.ts` `setElement`)

- **Same vs different element.** `attach` runs in `setElement` right after `popupRef.current =
  element`. For the same element it keeps the invoker, the pending hide task and the hide mark.
  For a different element it clears all three. StrictMode's mount detach/attach is the same
  element, so nothing is lost. Correct.
- **Pending hide holding the old element.** A remount means a different element, so `attach`
  cancels the timer. A plain unmount no longer cancels it. When it fires, `isPopoverOpen(old)`
  is false, because a removed popover is hidden, so it does nothing. Under an `<Activity>` hide
  the `afterDisconnect` microtask hides (or closes) the popup before any timer can run. A
  same-element re-attach keeps the timer, and its `toggle` reaches the re-attached listeners,
  which read the mark. Correct.
- **#159 replay.** The new element's `attach` runs before `flags.attach` schedules the replay
  task, so the replay still sees the mark dropped, the same as the old detach `reset()`. The
  comment is updated. Correct.
- **Nit: a stale invoker after an `<Activity>` hide.** The popup's listeners are detached when
  Chromium fires `loseinterest` inside the boundary's hide. `interestInvoker` therefore keeps
  a button whose interest has ended, where the old detach `reset()` forgot it. I found no
  observable effect: each reader re-checks (a lost interest must come from that button again,
  and an interest show is preceded by `interest`). One theoretical case: a button that is both
  `interestfor` and `commandfor` / `popovertarget`, clicked without hovering, would count as an
  interest open. popover.md 2.9 says an `<Activity>` hide and reveal "keeps all of it", which is
  true of the state but not of the platform's interest. Optional wording.

## L1 argument (not fixed, documented)

**Agree.** When the parent's accept and re-open land in one batch, or the Root is inside the
same boundary, the Popup cannot see a `false`. The result is then the same as a refusal, and
calling it one is defensible. With the Root outside the boundary and the two updates in
separate commits, the Root's effects would see the edge (a close counter on the Root). That
case is narrower still, and the documented consequence (one extra close reported to the parent
at the next hide) is mild. Documenting it is the right call.

## Findings

### S1 (should-fix before merge, docs): the Chromium finding is misattributed

CHANGELOG entry "#271 and the #269 review", L2 bullet, and the comment on the HoverCard
refused-close row: "with the link itself inside the hidden `<Activity>`, Chromium grants the
link no interest again (pointer or keyboard focus) while the card is shown".

The probes below were plain DOM and library, Chromium, in throwaway files. Each scenario:
hover the link (interest), act, then hover out, in and out again.

| Scenario | Interest events afterwards |
|---|---|
| `display: none` on the link's wrapper, `hidePopover()`, reveal, `showPopover({ source })` | `I L I ... L`: interest comes back normally |
| `interestfor` removed while the link has interest, then re-added (with or without hiding or re-showing the popover) | **none** in two full rounds (~1.5 s): the link is dead for interest |
| Library: HoverCard Trigger inside the hidden `<Activity>` | `interestfor` is **null** while hidden (the Trigger's ref cleanup removes it, `hover-card-trigger.tsx:134`), restored at reveal, then no `interest` / `loseinterest`. Matches the developer's observation |

So the cause is the library removing `interestfor` from a link that has interest, plus a Chromium
bug (removing the attribute in that state leaves the element unable to gain interest again, and
no `loseinterest` fires). Hiding the link does not cause it. The entry should say that, and the
row's comment too. The Chromium bug should be recorded for an upstream report (a GitHub issue in
this repo; filing upstream is a human task). Minimal repro: `<a interestfor=p
style="interest-delay:0s">` and `<div id=p popover=manual>`; hover, then `removeAttribute`,
`setAttribute`, hover out and in: no events.

### S2 (new issue, not blocking): HoverCard.Trigger has the #271 bug, made worse by S1

`hover-card-trigger.tsx:126-141`: the Trigger's callback ref removes `interestfor` in its
cleanup and writes it again on attach. An inline consumer `ref` on `HoverCard.Trigger` (a new
merged ref every render) detaches and re-attaches the link at every re-render.

Probe: `experimental_interestFor`, hover, re-render, hover elsewhere, wait 1 s.
- Without an inline ref: `I open true L change false loseinterest open false`.
- With one: `I open true open true`. The card never closes on leaving (only Escape or a press
  closes it), and the link never gains interest again.

The same happens when an `<Activity>` hides the Trigger while the link has interest, and when
`disabled` turns true while the link has interest and later turns false again. Fix direction:
remove `interestfor` only when it should really go (`native` turns off, or the Trigger unmounts
or a different element attaches), not at every detach of the same element, as `attach` now does
for the Popup. The `disabled` case still hits the Chromium bug, so it needs a row that asserts
the platform's degraded behaviour.

### Nits

- The HoverCard inline-ref row is not gated on `supportsInterestFor`. Elsewhere the JS path
  closes the card anyway, so it passes there without exercising #271. Fine (no skip), but the
  name could say "Chromium" the way the closes-when-hidden row now does.
