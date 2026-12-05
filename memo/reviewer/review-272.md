# Review of #272: flaky jsdom focus rows (dev/272, 488e1d4a + c3a05e17)

Reviewed 2026-12-05 against issue #272, `memo/developer/issue-272.md`, dialog.md 6.2,
popover.md 6.2 and the CHANGELOG entry.

## Verdict

**Merge.** The cause is confirmed and the Dialog fix is right; it also matters in real
browsers. No blocker. One low item (the step-out clear has no row) and a few nits, including one
overstated claim about the Popover row.

## Cause: confirmed

- Code: jsdom 31.0.1 `Document-impl.js` `_clearStyleCache` -> `Window.js` `_requestFocusFixup`
  -> one `setInterval(1000/60)` that runs `focusFixup` on its next tick. A tick scheduled
  earlier can expire before the shims' `setTimeout(0)` `toggle` / `close` task. This matches the
  developer's notes.
- Flake rate: master's Popover row run alone failed 1 / 8. The branch row passed 8 / 8.
- **Stress mode (deterministic).** In the scratch worktree I swapped in a copy of jsdom's
  `Window.js` (new inode; the pnpm store's hardlink untouched) whose `_requestFocusFixup` also
  runs the fixup in a microtask. The fixup then always runs before any queued task.
  - Master's Popover row and master's Dialog row "focus returns to the Trigger when the opener
    was removed and focus is left inside": both fail, 3 / 3 runs.
  - **The whole branch jsdom suite: 7478 / 7478 pass.** So no other jsdom row depends on the old
    order (fixup after the event). That answers "scan other jsdom tests" more strongly than a
    grep could. I also checked library reads of `activeElement` at queued events: the deferred
    leave check (`use-deferred-leave.ts`) treats `<body>` after a fixup as focus that left,
    which is correct. Toast and HoverCard read synchronously. Dialog's `close` listener was the
    only order-dependent site.
  - Worth keeping as an opt-in test switch (an env var in the vitest setup that patches
    `_requestFocusFixup`)? It turns this class of flake into deterministic failures. Optional.

## Checks

- format, lint, tsc: clean. Full `test:jsdom` twice, normal timing: 7478 / 7478.
- Reverting the Dialog condition to `active inside` only: the new Dialog fixup row fails. The
  "began with focus outside" row passes either way (it guards against over-correction).

## Popover test change

Not weakened. The stylesheet keeps the hidden popovers rendered, so the fixup cannot run and
the library's own `blur()` is what moves focus to `<body>`. That is now asserted, deterministic,
and possible because jsdom 31 honours `blur()` on a hidden element.

- **Nit: "strengthens" is overstated.** I mutated `canFocus` to `() => true` in
  `use-popover-popup.ts:217`. The **old** row on master also failed, 4 / 4, through
  `expect(blur.mock.contexts).toContain(close)`. Only its `not.toHaveFocus` line was vacuous.
  The gain is determinism plus the `<body>` assertion, not mutation coverage.
- **Nit:** the Popover fixup-first path (`toggle` sees `<body>`, record set,
  `returnFocusToTrigger` with a Trigger that cannot be focused does nothing) is no longer
  driven by any row. A companion row like the Dialog one (`blur()` inside the `act` right after
  the hides; assert the Trigger is not focused and `<body>` is) would cover it cheaply.

## Dialog fix in real browsers

A throwaway browser file, Chromium + Firefox (WebKit lacks host libraries here). Opened by a
Trigger click with the chosen "opener" focused first. "Fixup" means `blur()` right after
`close()` inside the same `act`.

| Case | Branch | Master |
|---|---|---|
| modal / non-modal, Trigger is the opener, focus inside, fixup off / on | focus on Trigger, 1 focus event | same |
| modal / non-modal, separate opener present, focus inside, fixup off / on | focus on the opener (platform), Trigger gets 0 focus events | same |
| modal / non-modal, opener removed, focus inside, **fixup on** | focus on Trigger, 1 focus event | **fails** (focus stays on `<body>`), both engines |
| non-modal, opener removed, fixup **off** | pass | **failed once in Firefox** in the full-file run (passed 3 / 3 alone) |
| non-modal, focus outside at the close | nothing moves, Trigger 0 | same |

- No double focus move: `returnFocusToTrigger` returns when focus is elsewhere (the opener),
  and every case shows at most one focus event on the Trigger.
- The Firefox master failure without a forced fixup suggests a real browser running a rendering
  update between `close()` and the `close` event under load. That is exactly the race the fix
  covers, so the fix is not only for jsdom.
- **Step out (Dialog inside a `keepMounted` Popover that closes):** the Dialog's Trigger gets
  one focus event on master and on the branch alike. That is the platform: the non-modal
  `close()` with focus inside restores the previously focused element, which was the Dialog
  Trigger (the Popover's initial focus). It is not this change.

## Findings

### Low

- **L1. The step-out clear is untested.** `dialog-popup.tsx` (the `stepOut` hide: `focusWasInside.current
  = false`). Removing that line leaves every Dialog and overlay jsdom and browser test passing
  (626 jsdom, 1321 browser). To observe it: a step out where focus is on `<body>` (or still
  inside) at the `close` event and the Dialog's Trigger is focusable. For example
  `Dialog.Trigger` outside a `keepMounted` Popover container that holds `Dialog.Popup`, with the
  opener gone or a `blur()` standing in for the fixup. Without the clear, the Trigger would
  take focus from the container. Add a row, or accept it with a note.

### Nits

- dialog.md 6.2 rule 1 vs popover.md 6.2 rule 2: Dialog acts when "the record is set **or**
  focus is still inside"; Popover requires the record. The extra disjunct is the old rule kept
  as a fallback and is harmless (focus cannot move into a closed `display: none` dialog). Say
  why in one clause, or drop it, to match Popover. Popover also skips a Trigger inside a hidden
  popover (`canFocus`) and Dialog does not. That difference predates this change; mention it if
  the rules are meant to be "the Popover 6.2 rule".
- dialog.md 6.2 rule 1 now opens with "a rendering update that runs before the queued `close`
  event moves it to `<body>`", which reads as if that always happens. "may move it" would be
  more accurate.
