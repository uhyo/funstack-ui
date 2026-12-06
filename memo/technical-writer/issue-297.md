# Issue #297: docs batch from dogfood run 11

Source: `memo/product-owner/dogfood-11-friction.md` F2, F7, F8, F9, F16, "How the skill felt".
F6 (submenus in the event log) left alone: waits on the decision in #299.

## Sources checked

- F7 / F8: `design/conventions.md` 16.2 item 2 (one entry per call the library makes or would make),
  16.4 ("JS-free mode emits nothing"); `design/overlay-open-state.md` 3.9.11 (which components have
  a JS-free mode, and when) and 3.9.2 ("`onOpenChange` is never called for a change the consumer
  made through the `open` prop").
- F9: Toast is not among the nine covered owners (conventions 16.5); `toast({ onClose })` gets
  `{ id, reason }` for every close.

## F2: plugin-rsc "inconsistently optimized" (verified)

Copied the dogfood-11 app (FUNSTACK Static 1.3.5, `@vitejs/plugin-rsc` 0.5.41, Vite 8.4.1,
`@funstack/ui` 0.1.0-beta.14 tarball) to my scratchpad and ran `vite dev` with the documented
`optimizeDeps: { exclude: ["@funstack/ui"] }`.

- 31 warnings after loading `/index.html` and `/events.html`. Reproduced.
- Cause: FUNSTACK Static's `configEnvironment` (`plugin/clientPackages.mjs`, `findClientPackages`)
  pushes every direct dependency with a `react` peer dependency into the client environment's
  `optimizeDeps.include`, so the root entry `@funstack/ui` is pre-bundled despite the exclude.
  plugin-rsc warns (`warnInoncistentClientOptimization`) when a Server Component reaches a
  `"use client"` file in `node_modules` whose path is in the optimizer metadata
  (`_metadata-rsc.json` lists all the library's dist files, from the root-entry bundle).
- Harmless while no client component imports the root entry: Playwright (Chromium) recorded
  0 requests for `.vite/deps/@funstack_ui.js`, 324 unbundled library files, no console error.
- Changing one client component to `import { NavigationMenu } from "@funstack/ui"`: the pre-bundle
  is loaded and the library's "parts from two copies" error is logged. So that error is the signal.
- `environments.client.optimizeDeps.exclude: ["@funstack/ui"]` as well: still 31 warnings.
- Not documented: a plugin that removes `@funstack/ui` from the client include. It would silence
  the warning but undoes what FUNSTACK Static does on purpose (single optimizer pass, its #128
  / #124), and I did not test the consequences. Possible upstream report for FUNSTACK Static:
  skip packages the user put in `optimizeDeps.exclude` in `findClientPackages`.

## Changes (branch docs/297)

- `concepts/event-log` "What is logged": a list after the table: (1) a change the app makes through
  `open` has no entry, opens and closes; dismissals and part closes of that overlay still are;
  (2) JS-free mode logs nothing, with all five components and the condition, and the two ways to
  log one. Tooltip and Toast added to "Not logged".
- `components/toast` (Undo and onClose): the event log does not cover Toast; log in `toast()` /
  `onClose`.
- `concepts/server-components#vite-dev`: the warning, why, harmless unless the two-copies error,
  per-environment exclude does not silence it; versions checked.
- `ComboboxTags` example: id values (`"ts"`) with a names map; chips render `nameOf(id)`; free-text
  tags show their text. Page text points at `ts` vs TypeScript.
- SKILL.md: "Top rules" (10 one-line rules pointing at items), Start here adjusted; item 20 gets the
  warning sentence; Component index event-log line gets the no-entry cases.
