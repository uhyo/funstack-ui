# #300 `details.keepDraft(message?)`: developer notes (branch dev/300)

## Deviations / choices
- field-form.md 7.1: `useFieldControl` returns `reportRefusal(message)` instead of taking a
  `refusalMessage` option. An option could reach the Field only from an effect, one commit after
  `data-unsaved`, so it breaks the "same commit" trap and leaves a dangling `aria-describedby` id
  for one commit. The design and CHANGELOG are amended.
- The restore after a refusal runs in `startTransition` after the await. It is entangled with
  the pending action, so the draft, `data-unsaved`, the message, the end of `data-pending` and the
  optimistic revert all land in one commit. An urgent restore committed while optimistic still
  equalled the draft, so `unsaved` (which needs draft !== optimistic) appeared one commit late.
- `useStepCommit`: on a kept commit, clear `live` (`setLive(null)` in a transition). Without that,
  the later `"dismiss"` step at the draft's end showed `live` (the gesture's 12) instead of the
  saved 1. Found by the disabled / readOnly rows.
- Plan question 7 (a warning when keepDraft leaves nothing unsaved): none added. Edge case: with
  an adopting parent inside a Field, the message still shows.

## Resolved: option A (PO, 2026-12-07): format(next) for typed text too
Was the open question below.

## Open question sent to team-lead
number-field.md 4.1 says "typed text as typed (`1.0` stays `1.0`)" AND "characters do not change".
A typed commit re-formats at dispatch, because `step` clears the draft. So non-canonical text
flickers `12.0`, then `12`, then `12.0`, and the caret moves to the end (measured in Chromium and
Firefox). I proposed option A: format(next) always. The branch implements "as typed" (B), and the
browser row uses canonical `12`. Note that `1200` is non-canonical in en-US (`1,200`).

## Test notes
- jsdom: Escape right after a controlled rerender needs `flushMicrotasks(2)` first (pre-existing;
  same with reject() plus a retyped draft).
- Browser: Enter in a one-field `<form>` submits it and navigates the vitest iframe, so the
  forms need `onSubmit={preventDefault}`.
- The same-commit check uses `<Profiler onRender>`, recording only after mount (at mount the
  description id is listed by design).

## Mutations (all killed)
- TF blur retries: 2 failed. TF key does not retry: 3. TF edit clears unsaved: 7.
- NF dismiss at refusal: 8. TF urgent restore: 1. NF blur retries: 2. NF edit clears unsaved: 4.
- NF live not reset: 2. TF message not withdrawn at dispatch: 5.

## Resolved: edge case (PO, 2026-12-07)
The message is tied to data-unsaved. A layout effect withdraws it when the keep has committed
(`unsavedMark`) and `!unsaved`. Mutation (remove the effect): 2 rows fail.

## Review 300 (FIX FIRST) follow-ups
- Item 2: `Refusal.connected` (from `useConnected`) and connected checks in `useStepCommit`'s kept
  branches. Mutations killed: the TextField checks dropped (4 rows), the `useFieldControl`
  cleanup dropped (1), the NumberField writing-path and stateless checks dropped (2 each).
- Item 3: the seq check dropped (1) and NumberField `onKept` with no message (1), both killed now.
