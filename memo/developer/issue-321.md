# #321 shared per-part cost (branch dev/321)

- P1 useStyleWithheld returns before useSyncExternalStore unless after-hydration; CSPProvider
  inlineStyles via useMountFixed. P2 useRender: host element (render undefined) passes one ref
  through / none gives undefined; render element or function keeps mergeRefs (Link calls with null).
  P4 mergeProps(elementProps undefined) skips the copy layer.
- Bench: scratchpad bench321/bb.sh <entry> <out> (copies entry into packages/example/src and
  runner into packages/ui temporarily, removes them). Machine is noisy: alternate before/after
  bundles 3x (grid-before.js, lb-before.js kept). Numbers in the CHANGELOG entry.
- Counting useSyncExternalStore needs vi.mock("react") → isolated file
  (use-inline-style-hooks.test.tsx, listed in __tests__/isolated-files.ts); filter calls by
  the exported `subscribeNever`.
- Hydrated stand-in stylesheet stays in the container (renderToString), so query `document`, not
  `document.head`.
