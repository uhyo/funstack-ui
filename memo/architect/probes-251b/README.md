# Probes for the #251 follow-up (two view transitions per pick)

Run against `origin/dev/251` (98e73797) with `prototype.diff` applied, the two test files
copied into `packages/ui/src/__tests__/` (import paths adjusted), Chromium and Firefox. The
files report through a failing `report` row.

- `vt.output.txt`: first run, the companion's variants (`state` is dev/251; `empty` adds types
  without a state update; `none` adds no companion) and the order of the close and the value
  dispatch in the pick (`closeFirst`). In this run the test file's first loop variable was the
  companion mode; `pick.browser.test.tsx` as kept here is the later version, whose first loop
  variable is the gate.
- `gate.output.txt`: both files with the change gate of conventions 5.1 ("The string is live
  for one commit") off, reset in a passive effect, and reset in a layout effect.
- `sticky.output.txt`: `sticky.browser.test.tsx` before the gate existed: a Popover opened
  before or during a pending save, then another `startTransition` in the app.
- `prototype.diff`: the gate in `useTransitionBoundary` (passed by `Popover.Popup` and
  `Combobox.Popup` only), plus the two switches of the first run.
