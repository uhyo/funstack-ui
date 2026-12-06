# #289: Tooltip experimental_interestFor and Chromium bug #273

- Reproduced in Chromium (Playwright build, 2026-12-07): `disabled` true -> false while the
  trigger is hovered, leave, re-hover: nothing opens. Contrast without the round trip re-opens.
  `trigger.focus()` (programmatic) after it gave no `:interest-source` either, but programmatic
  focus is not focus-visible interest, so that was not taken as evidence; the row drives the pointer only.
- No code change: HoverCard's #274 fix was about its Trigger writing `interestfor` through the
  ref (removed on detach). Tooltip renders `interestfor` as a prop, React writes only on value
  change, so an inline ref / Activity hide does not touch it. A Chromium row pins "inline ref
  re-render while shown writes nothing" as a guard.
- Review F1 (review-289.md): "no workaround" was wrong. Keeping `interestfor` while disabled and
  preventDefault on the opening `beforetoggle` works in Chromium (rev-289's probe). Not done here
  (design decision for Tooltip and HoverCard): follow-up #294. Docs say "does not work around it
  yet". F2: the design text moved out of the "verified platform behaviours" list.
- Degraded row + docs (Tooltip Browser
  notes, Known engine bugs table), tooltip.md 2.1 bullet, CHANGELOG entry.
- Firefox/WebKit row: same round trip, JS path re-opens. WebKit not launchable locally (host
  deps); ran Chromium + Firefox. jsdom suite failed under load avg ~79 with a different set of
  unrelated failures each run (Combobox, Dialog, Select); no ui source changed.
