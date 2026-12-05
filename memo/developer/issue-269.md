# #269: a refused close keeps an interest open (2026-12-05)

Branch `dev/269`. From review-263 R1. Design: popover.md 2.5 "Closes when hidden" (when an
interest open ends), CHANGELOG entry of 2026-12-05 (#269).

## Fix (`use-popover-popup.ts`)

- `closes.hide` no longer calls `interest.noteClosed()`.
- `handleHidden` clears the flag only for a fact (`!echo`); the library's own hides leave it.
- New layout effect: committed open -> closed edge clears the flag (ref, so a close committed
  under `<Activity>` is seen at the reveal). Edge only: a routed interest open sets the flag at
  `beforetoggle` while committed closed, and pending renders must not clear it.

## Findings

- Chromium fires `loseinterest` inside the popup's hide and the button loses
  `:interest-source`. After the reveal the pointer on the button holds no interest: losing
  interest only works after the pointer leaves and comes back. Row does hover outside -> hover
  button -> hover outside.
- Tried keeping `interestInvoker` across `reset()` (scoped to the element): not needed, reverted.
  Separate untested nit: a consumer ref change re-runs the callback ref while shown and
  `reset()` forgets the invoker, so a shown interest popover would then not hide on lost interest.
- Controlled Popover in tests needs `openChangeAction` for the open request (onOpenChange is
  facts only).
- Load-bearing check: no echo guard -> 3 panel rows fail; no commit clearing -> 3 Trigger-open
  rows fail (incl. the #263 one); original code -> all refused rows fail.

## Release note

A Popover opened by interest (`interestfor`) whose controlled parent refuses the close when its
surroundings hide is now still an interest open when it comes back: losing interest hides it,
and the next hide of its surroundings closes it again instead of stepping it out (#269).
