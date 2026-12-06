# Review: dev/289 (a73755aa), Tooltip experimental_interestFor and Chromium bug #273

Verdict: **FIX FIRST** (docs/design wording only; tests are good).

## What I ran (private worktree, origin/dev/289)

- `tooltip.browser.test.tsx`, Chromium + Firefox: 78 passed, 10 skipped. WebKit not run (host deps
  missing on this machine). lint, format:check, `@funstack/ui` typecheck pass. CHANGELOG diff is
  append-only.
- Degraded row is real #273, not a timing artefact: with a 1000 ms gap between leaving and
  re-hovering (so interest is surely lost) the trigger still opens nothing.
- Mutation A (attribute kept while disabled, see below): the degraded row fails (tooltip opens) -
  it does detect the "fixed" state.
- Mutation B (ref re-sets `interestfor` to the same value on every attach): the inline-ref guard
  row fails on its MutationObserver assertion. Guard row works.

## Findings

### F1 (medium) "No workaround" is not true: `disabled` need not remove the attribute

tooltip.md 2.1 new bullet, TooltipPage Browser notes, CHANGELOG entry and the memo all say
"`disabled` must remove the attribute (otherwise the browser could open a disabled tooltip), so
this has no workaround". The premise is wrong: Tooltip already attaches a `beforetoggle`
listener to the popup on both paths (`use-tooltip-interaction.ts:57-65`), and an interest open
can be cancelled there. Probe (Chromium, scratchpad diff `workaround-probe.diff`):

- `tooltip-trigger.tsx:103` `interestfor: popupId` while the flag is on (not `native ? ... `);
- in `onBeforeToggle`: `if (opening && disabled) { event.preventDefault(); return; }`.

Results: hovering a disabled trigger opens nothing; Tab-focusing it opens nothing; `disabled`
true -> false while hovered, leave (wait for interest loss), re-hover: opens; the full round trip
while open by interest, then leave and re-hover: opens. Only the existing row asserting that
`disabled` removes `interestfor` fails (it pins the current rule).

Costs to weigh (a design decision, not the developer's to take in this issue): the disabled
trigger still matches `:interest-source` while hovered (consumer CSS), Chromium keeps the
platform relation from the attribute (the Trigger already keeps `aria-describedby` when
disabled, so little changes for AT), `interest-delay-*` styles/marker handling while disabled,
and design 2.1's "disabled flipped to true while open removes `interestfor`" bullet changes.
The same applies to HoverCard (its `allowOpen` `beforetoggle` interception already exists,
hover-card.md 2.3/2.4), so the right shape is one follow-up issue for both components.

Fix first: reword the claim in all four places to what is true - "the library does not work
around it (keeping the attribute and cancelling the open while disabled is a possible fix,
tracked in #<new issue>)" - instead of "has no workaround" / "must remove". Not blocking on
implementing it; ask the lead/architect to open the follow-up issue.

### F2 (low) design 2.1 bullet sits under a header that no longer describes it

tooltip.md ~145: "Two platform behaviours differ ... Verified in Chromium 153 by the reviewer:"
now heads four bullets (it was already three). The new bullet was not verified in 153 by the
reviewer and is a browser bug, not a "platform behaviour documented, not corrected" by PO
decision. Move it after the list as its own paragraph, or fix the lead-in.

### F3 (low) Docs claim more than the rows show

TooltipPage: "hovering or focusing the trigger shows nothing afterwards" and "an `<Activity>`
hiding the trigger leave[s] the attribute alone". The rows drive the pointer only (the memo
says programmatic focus was inconclusive), and there is no Tooltip Activity row. Both are
plausible (HoverCard's wording is the same, and its Activity row exists), but either say
"hovering" only, or add the rows. Acceptable to keep if the HoverCard parity is the intent.

### Nits

- The Firefox/WebKit row is fine; it would be marginally stronger with a wait for the popup to
  close after hovering "Elsewhere" (like the contrast row) so it does not depend on the JS path's
  timing, but it passes reliably.
- The design bullet's "`interestfor` is a rendered prop, so React writes it only when its value
  changes" is correct and the guard row pins it.

## Consistency with HoverCard

Wording, docs structure, Known engine bugs table row and the degraded/contrast/guard row set
mirror HoverCard's #274 rows; F1 applies to HoverCard's docs equally.
