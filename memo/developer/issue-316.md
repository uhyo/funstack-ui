# #316: Playwright 1.66 (Chromium 160), fixed-bug workarounds dropped (2026-12-12)

Branch `dev/316` (worktree `/home/uhyo/repos/funstack-ui-316`), not merged by me.

Engines in Playwright 1.66.0: Chromium 160.0.8195.19 (headless shell build 1259), Firefox 162.0
(build 1586), WebKit build 2405. WebKit still cannot launch locally (missing host libraries, no
sudo): checked on branch CI (`gh workflow run ci.yml --ref dev/316`).

## Done

- Pin `~1.64.1` -> `~1.66.0`; Dependabot `ignore` of 1.65.x removed. #190 (iframe VT crash) and
  #237 (Firefox two-world aria reflection crash under axe) both gone: full Chromium and Firefox
  suites green, axe guard rows pass on Firefox 162.
- #52: Select.Value's `useFormReset` refresh removed. Plain-DOM probe
  (`scratchpad p316/reset.mjs`, same as select.md deviation 1): Chromium 156 leaves "Cherry",
  159 and 160 show the restored option synchronously after `form.reset()`. Firefox 162 still has
  no `HTMLSelectedContentElement`. New browser row: React's automatic reset after `<form action>`.
- #92: `topLayerAnchorReChoosesOnScroll` probe + environment row removed; Tooltip scroll row
  asserts "bottom", Popover scroll row lost its `inset: auto` (the very workaround from crbug
  579632116) and asserts "top". The previous master CI already logged WebKit re-choosing.
- Mutation check technique: a temporary `provider: playwright({ launchOptions: { executablePath
  } })` in vitest.config.ts pointing at `~/.cache/ms-playwright/chromium_headless_shell-1248`
  (Chromium 156) runs a row on the old engine. All three new/changed rows fail there. Reverted.

## #178 re-probe on Chromium 160.0.8195.19 (probes copied to the scratchpad, path patched)

- `memo/architect/probes-166/interest-rules.mjs`: output identical to 156 apart from the
  version line. In particular B2 (Escape, then script `focus()` on the invoker) still re-grants
  interest, so HoverCard's "no open until fresh interest" flag is still needed; re-shown
  (intercepted) cards still get `loseinterest` without a platform hide.
- `hovercard.mjs` / `ax-focus.mjs`: **rich interest targets now map to role `tooltip`** (156:
  `group`); a `<button interestfor>` with a rich target now exposes `expanded=true` while open
  (a link exposes none, as links cannot). `details` relation unchanged. An explicit
  `role=dialog` card stays `dialog`.
- `timing.mjs`: default `interest-delay-start` is now ~250 ms (156: ~503 ms). The library writes
  explicit `interest-delay-*` on both Tooltip and HoverCard flagged paths, so no change.
- `ax-focus.mjs` "card open" after tabbing past the card is now false (156: true): consistent
  with the shorter default lose-interest delay; Tab order itself unchanged.
- HoverCard / Tooltip / Popover browser files: all pass on Chromium 160 (including the rows
  #178 names).
