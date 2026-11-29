# #231: strict CSP and server-rendered `style` attributes

Design: `design/placement.md` 12.1; changelog entry "2026-11-29, #231".

## Probes (`probes-231/`)

- `run.mjs` (+ `app.tsx`, `client.tsx`, `server.tsx`): serves three pages under
  `default-src 'none'; script-src 'nonce-abc'; style-src 'nonce-abc'` through Playwright
  routing, holds the hydration bundle back to read the DOM first. Run with
  `REPO=<checkout with node_modules> node memo/architect/probes-231/run.mjs` from `packages/ui`.
  Output: `output.json` (console texts cut; `cspViolations` is the count).
- `iframe-meta.mjs`: an iframe document written with a `<meta>` policy gives a vitest browser
  row a strict CSP without a response header; parent-side `securitypolicyviolation` listener
  works when added between `open()` and `write()`. Chromium and Firefox agree.
- WebKit: not launched here (libgtk-4 and others missing).

## Things I got wrong on the way

- First probe hydrated `#root` with a tree the server had rendered inside `<html>`: `useId`s
  differed, which gave Chromium a mismatch too. The client must hydrate the same tree.
- A script added with `page.addScriptTag` has no nonce and is blocked; use `bootstrapModules`
  and hold the route.

## Why not a provider-level "hydrated" flag

Selective hydration: a Suspense boundary hydrates after the provider's effect ran. The part
would render `style` against server HTML without it. `useSyncExternalStore` reads the server
snapshot whenever *that component* is hydrating.

## Not probed

- The whole combination (mark + stand-in + removal at hydration) in one page; its three
  primitives were (rows C1/C2 and D of `run.mjs`).
- A Flight-delivered element reaching the client wrapper of `Progress.Root` as a lazy node.
- `anchor-scope` support for the Tabs follow-up.

## Round 2: values in the first paint

- `run2.mjs` (+ `app2.tsx`, `client2.tsx`, `server2.tsx`), output `output2.json`:
  - per-instance `<style href precedence nonce>` keyed by a `data-fsui-style` id token: applied
    before hydration in the shell and in a boundary streamed after it; mark removed at
    hydration, rule stays and matches nothing (value removed later: property unset);
  - `use(browser())` from `react-dom` 19.3.1: fallback in the HTML, `onBrowserBailout` on the
    server, client render with no recoverable error; fatal without a boundary.
- Mistake: the first version awaited `allReady`, so the "late" boundary was in the shell. The
  streamed variant must not await it.
- `browser` is in stable react-dom 19.3.1 although react.dev shows the Canary banner.
- Not probed: a hash-based policy with value rules (by design there are none), WebKit.
