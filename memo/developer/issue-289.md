# #289: Tooltip experimental_interestFor and Chromium bug #273

- Reproduced in Chromium (Playwright build, 2026-12-07): `disabled` true -> false while the
  trigger is hovered, leave, re-hover: nothing opens. Contrast without the round trip re-opens.
  `trigger.focus()` (programmatic) after it gave no `:interest-source` either, but programmatic
  focus is not focus-visible interest, so that was not taken as evidence; the row drives the pointer only.
- No code change: HoverCard's #274 fix was about its Trigger writing `interestfor` through the
  ref (removed on detach). Tooltip renders `interestfor` as a prop, React writes only on value
  change, so an inline ref / Activity hide does not touch it. A Chromium row pins "inline ref
  re-render while shown writes nothing" as a guard.
- `disabled` has to remove the attribute, so no workaround: degraded row + docs (Tooltip Browser
  notes, Known engine bugs table), tooltip.md 2.1 bullet, CHANGELOG entry.
- Firefox/WebKit row: same round trip, JS path re-opens. WebKit not launchable locally (host
  deps); ran Chromium + Firefox. jsdom suite failed under load avg ~79 with a different set of
  unrelated failures each run (Combobox, Dialog, Select); no ui source changed.
