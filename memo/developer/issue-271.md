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
