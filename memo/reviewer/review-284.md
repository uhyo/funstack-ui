# Review: dev/284 (163cb061), closed popup shown by an author `display`

Verdict: **MERGE**. No blocking or medium findings.

## Checked

- **Dev-only.** Same `isDev ? dev : noop` export as `useElementCheck` / `useDevWarning`. A Vite
  library bundle of Popover, Dialog, Tooltip and Toast with `NODE_ENV=production` contains no
  trace of the check (message, `runningExits`, `MAX_WAITS`, `warned`); the dev bundle has it.
- **Coverage.** `usePopoverPopup` covers Popover, Menu (and so ContextMenu, Menubar, submenus),
  Combobox, MultiSelect, HoverCard, NavigationMenu; `useDialogPopup` covers Dialog, AlertDialog,
  Drawer; Tooltip.Popup and Toast.Viewport wired by hand. Select has no popup element. Nothing
  else in `src/` sets `popover` or renders a `<dialog>`.
- **No false positives** (browser probes, Chromium + Firefox, not committed): allow-discrete
  fade exit on Popover, Menu (Escape) and Dialog; re-open mid-exit then close; `@keyframes` exit
  holding `display`; infinite animation on the popup with an open-state rule (and it still
  warns with a closed-state rule); nested Popover closed with its parent (both fading); Activity
  hide/show of an open popup; StrictMode double attach (one error); `transition` close in a view
  transition (branch row). Popover.Popup has no `data-open`, so a `[data-open]` display rule is
  not a concern.
- **Cost.** No render-time work; listeners removed in the ref cleanup; pending waits end with
  the animation (cancel on removal settles `allSettled`) and re-check `isConnected`.
- **#250.** `console.error`, justified (the shipped page shows a closed popup). Message style
  matches the other `${part}: ...` dev messages and names the fix.
- **Design.** conventions 9.5 bullet, internal-hooks.md index line, toast.md 10.4 starter CSS
  fix, CHANGELOG entry appended only (no existing entry edited).
- **Mutations.** Dropping the close listener, the `warned` dedupe, the detached-attach
  microtask: each fails a jsdom row. Dropping the animation wait: the branch's exit row fails in
  Chromium (and six of my probes). Dropping `event.target !== element`: nothing fails (see 2).
- **Runs.** lint, format:check, typecheck pass. jsdom: 179 files / 7964 tests pass. Browser
  (Chromium + Firefox): 140 files / 3433 tests pass, no unexpected error printed. WebKit cannot
  start on this machine: not run.

## Minor (optional)

1. `closed-display-check.ts` `runningExits`: a finite animation that is paused (or has a very
   long delay) counts as an exit, so the check waits on it and never reads `display`. A probe
   with `.ps { display: grid; animation: p 1s paused }` logs nothing (false negative, no
   leak beyond the animation's life). Filtering on `playState === "running"` would fix it; rare
   enough to leave.
2. `onClose`'s `event.target !== element` guard is dead (`toggle` and `close` do not bubble), so
   no test can pin it. Harmless.
3. The task summary said the check "skips view transitions"; the code does not special-case
   them, it relies on a view transition not holding the element's `display` (as the rule says),
   and the branch's browser row confirms that. Wording only.
