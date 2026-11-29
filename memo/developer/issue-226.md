# #226: lazy-wrapped `render` element (dogfood3 F-03)

- Repro copy: `scratchpad/repro226/app` (copy of dogfood3 app, `"use client"` removed from
  `src/components/FormatToolbar.tsx` so the toolbar is a Server Component again). `/lab2` alone
  did not reproduce on this machine; `/` with the Server Component toolbar did, on every cold
  `next dev` start: SSR HTML `<button aria-labelledby="…">`, browser "attributes didn't match".
- Confirmed with a log in the copy's dist: the part receives `$$typeof: react.lazy` in SSR
  (`typeof window === "undefined"`), chunk status already `fulfilled`.
- `use()` in React 19.3 rejects lazy objects (only thenables, contexts, `REACT_RECOVERABLE_TYPE`).
  `Children.forEach` resolves lazy nodes (`mapIntoArray` calls `_init(_payload)`) and passes the
  resolved node itself (key intact) to the callback; `Children.map`/`toArray` rewrite keys, so
  not those. Pending: the Flight `readChunk` throws the chunk (a thenable); pass it to `use()`.
- Test harness: a part suspending in testing-library's sync `render` (sync act) is never
  retried; wrap in `await act(async () => render(...))`.
- Streamed SSR + client in one graph logs "Detected multiple renderers" per context: filtered in
  the hydration helper of `render-lazy-ssr.test.tsx` (file is isolated).
- Hydration check script: `scratchpad/repro226/app/e2e/hydr226.mjs` (BASE env, default :3226).
