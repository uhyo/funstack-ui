# #290: flaky docs test:jsdom under load

## Failing tests

`packages/docs/src/markdown/htmlToMarkdown.test.tsx`, whichever test first paid shiki's cold costs:

- "prints a component page's Anatomy before its hero example" (first test rendering a `CodeBlock`)
- "replaces a repeated stylesheet with a reference to the first" (first tokenization of
  DialogConfirm.tsx, DialogProfile.tsx and the 3.5 KB dialog.css)

Reproduction (2026-12-07): three `vitest run --project jsdom --project jsdom-isolated` in
packages/ui in the background, then `vitest run --reporter=verbose` in packages/docs, 4 runs, load
average 40-75 on 16 cores (swap nearly full: other agents' suites were running too). 4 of 4 failed:

```
 × ... prints a component page's Anatomy before its hero example 8530ms
   → Test timed out in 5000ms.
 × ... prints a component page's Anatomy before its hero example 5501ms
 × ... prints a component page's Anatomy before its hero example 6716ms
 × ... replaces a repeated stylesheet with a reference to the first 6564ms
```

Same tests on an idle machine: 506 ms and 320 ms. With one ui suite alongside (roughly the real
gate): 1.6-1.9 s and 1.0-1.2 s, i.e. not much margin left for other agents' load.

## Cause

CPU-bound one-time costs charged to individual 5 s tests, not vitest overhead (plain `node` shows the
same numbers at the same load):

- shiki: engine, theme, grammar load and the first tokenization per file (regexes compiled and
  JIT'd on first use). Idle node: cold tsx 137 ms, dialog.css first 141 ms vs 17 ms second time.
  Under load average ~45: cold tsx 700 ms, dialog.css 640-800 ms first vs ~118 ms second.
- React's server renderer and the converter (hast/mdast) on first use: first conversion of the
  two-Dialog page 464 ms, then 100-150 ms.
- Every test re-highlights the same example files from scratch.

## Fix

- `htmlToMarkdown.test.tsx`: a `beforeAll` (60 s budget, commented) renders and converts a page with
  every example file and language the tests use, so the warm-up is out of the tests' 5 s budget.
- `CodeBlock.tsx`: highlighted HTML cached per (language, code) per process. Tests then re-render
  examples for free (render of the two-Dialog page: 433 ms first, 1-2 ms after); the site build
  also stops tokenizing a shared stylesheet once per example (dialog.css appears 5 times).

A warm-up without the cache still failed once at load ~82 (13 s for the repeated-stylesheet test,
probably swap stalls). With both: 8 heavy runs at load 56-88 passed, slowest test 1.7 s; root
`pnpm test:jsdom` 3x passed.

Not changed: turbo concurrency (running docs tests after the ui suite would lengthen the gate) and
the global test timeout.
