# #271 + #269 review items (2026-12-05)

Branch `dev/271` from master aaa8ff84. Review: `memo/reviewer/review-269.md`.

## #271

- `useInterestDismiss.reset()` (called at the Popup element's detach) -> `attach(element)`
  (called in `setElement` right after `popupRef.current = element`). Same element: keep invoker,
  pending hide task, hide mark. Different element: forget them. `interestOpen` kept as before.
- Rows: popover.browser "an inline ref and a re-render while shown: lost interest still hides
  it"; hover-card.browser flagged describe, same. Both fail without the change (3 / 3 for
  Popover).

## L1 (not fixed, documented)

Parent re-open under a hidden boundary is not a request, and React may render the hidden
subtree once with the final value: the pair accept+reopen looks exactly like a refusal to the
Popup and to a Root in the same boundary. Documented in popover.md 2.5 + CHANGELOG.

## L2

HoverCard refused close-when-hidden row. Chromium finding: if the *link* is inside the hidden
`<Activity>` (display:none while it had interest), it gains no interest again (hover or
keyboard focus) while the card is shown. Row keeps only the card inside the boundary. Fails
with pre-#269 behaviour (closes.hide + handleHidden clearing).

## Release note

An interest-opened Popover or HoverCard (`interestfor` / `experimental_interestFor`, Chromium)
with an inline `ref` on its Popup now still closes when interest is lost after a re-render
(#271).

## Round 2 (review-271: S1, S2 = #274, nit)

- S1: CHANGELOG L2 bullet corrected (cause is the Trigger removing `interestfor`, Chromium bug
  #273, not `display: none`); the row's comment too; L2 row now keeps the link inside the boundary.
- #274: `hover-card-trigger.tsx` tracks `attributed` (element carrying the attribute). No removal
  in the ref cleanup; removed when the flag turns off or moved to a different element. Also
  **never re-set to the same value**: measured that a same-value `setAttribute` while the link has
  interest ends that interest without `loseinterest` (card stays open after leaving), but unlike
  a removal the link gains interest again when the pointer comes back (re-review R1) (MutationObserver: one record, old == new;
  `:interest-source` false after). Worth adding to #273's upstream report.
- Rows (Chromium): Trigger inline ref + re-render; `<Activity>` hide of the Trigger; disabled
  true->false degraded row (attribute back, opens nothing). Old Trigger: the first two plus L2 fail.
- Nit "inline-ref row not gated": it is inside `describe.runIf(supportsInterestFor)` already;
  renamed it "on the Popup" to tell it from the Trigger row.

## Release note (#274)

HoverCard with `experimental_interestFor` (Chromium) no longer stays open after the pointer
leaves when its Trigger has an inline `ref` and re-renders, or when an `<Activity>` hid the
Trigger; the link keeps opening the card (#274).

## Round 3 (re-review of b22528a2: R1, R2, nit)

- R1 wording fixed (hover-card.md 2.3, trigger comment, CHANGELOG #274 bullet, this memo).
- R2: `writeInterestFor` no longer removes from the target when the flag is off; only the
  element the library wrote (`attributed`) loses it. jsdom rows: consumer `interestfor` kept
  (flag never on, disabled toggled; fails with the old code), flag on -> off removes.
- Nit: degraded `disabled` row comment says only the pointer is driven.
