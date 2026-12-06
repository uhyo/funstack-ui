# Issue #283: Popover.Trigger experimental_interestFor

- 2026-12-06: design/components/popover.md 2.9 forbids interestfor on a Trigger that also opens on
  activation (WHATWG author guidance, whatwg/html #11006: the interest relation wins the implicit
  aria-expanded/aria-details mapping). Asked lead: A (keep click + pin-on-click), B (interest-only,
  broken fallback), C (keep 2.9, id/InterestTrigger instead). Recommended A.
- Internals to reuse: HoverCardTrigger's writeInterestFor (#274: write only when differs, keep
  through detach, remove only own attribute); Popup's use-interest-dismiss (#269, #271) already
  handles interest opens / lost interest for any button naming the popup.
- Lead/user chose C. Built `Popover.experimental_InterestTrigger` (part, interest only, no
  disabled). Naming: conventions 8 rule 2 extended (prefix on the namespace key).
- Shared `internal/overlay/use-interest-for-attribute.ts` extracted from HoverCard.Trigger.
- Behaviour change: an interest open shows with the interest source as `source` (anchor + Tab
  order follow the hovered element, as the platform's own interest show). Found via browser test:
  Tab out of an interest-opened popup now lands after the interest button (was after the Trigger).
- Example: docs `PopoverInterest.tsx` uses a `<div>` Popup so a hover open does not steal focus
  (a `<dialog>` Popup runs the dialog focusing steps on every open, hover included).
- 2026-12-06: review MERGE; rebased on #282/#286; follow-ups: dialog focus on hover (3.7, docs note), Tab-order text (1, 6.3, 9), source scope wording, old-element assertion.
