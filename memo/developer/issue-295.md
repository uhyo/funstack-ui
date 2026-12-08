# #295: popover part fact at closing beforetoggle (dev/295)

- Design: overlay-open-state 3.9.2.1, 3.9.2.2, 3.9.3, 3.9.16.2.1; nested-popups.md; conventions 16.6.
  Plan: memo/architect/295-plan.md.
- Core: use-popover-popup.ts (closing beforetoggle tells the fact; toggle ends the hide with a
  Popup-local forced commit), overlay-show.ts (noteBefore/takeBefore, replay told flag),
  use-apply-open-state.ts (awaitingClose guard), use-popover-trigger.ts (hiddenBeforeToggle guard),
  combobox-root.tsx (inputClick guard, not in design).
- jsdom: the shim fires beforetoggle sync and toggle via setTimeout(0); an async act runs the
  toggle, so "between beforetoggle and toggle" assertions need a sync act.
- Mutation harness: scratchpad m295/mut.py. Mutation 5 (no forced commit) survived the first rows,
  also the browser refused + CSS exit row: other commits re-show it anyway.
- 3.9.4 startTransition late-adoption: popover parts may end closed with no re-open (the
  transition can commit before toggle). Reported to lead; suite row asserts outcome only.
- HoverCard #273 browser row: rerender commit lands outside act now -> expect.poll.
- Gates: typecheck, lint, format:check, build, jsdom (8187), browser Chromium+Firefox (3592) green.
- After the architect's 3.9.4 amendment: row "a refused fact on a popup hidden before the toggle
  of its show" (show, box read, hidePopover in the microtask after the opening beforetoggle,
  60 s exit). Catches mutation 5 in Chromium; Firefox has no popover exit, passes either way.
  The Popup write stays. flushSync(setOpen(true)) alone does not show synchronously (the content
  renders deferred), hence the beforetoggle + microtask.
- Review M1 (rev-295): an Activity hiding the Popup between beforetoggle and toggle lost the
  toggle; same-element attach returned early and awaitingClose stuck. Fix: PopupFlags.attach's
  `ended` path (timer, hide counter, `takeReplayed` guard for a late toggle) + `endLostHide` in
  use-popover-popup.ts. Dialogs untouched (one `close` event; could they lose it the same way?
  not checked). Mutations 12 (no same-element path) and 13 (no late-toggle guard) caught.
- m4 Menubar switch log row in menubar.test.tsx; fails with the fact moved back to toggle.
