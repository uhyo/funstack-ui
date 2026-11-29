# Review: docs/240 (26881a77), the React Router guide targets v8

Only packages/docs/src/pages/ReactRouterPage.tsx changed. Claims checked against
`react-router@8.5.3` / `@react-router/dev@8.5.3` in the writer's scratch app
(`scratchpad/rr8/node_modules`), and the v7 default entry from `@react-router/dev@7.18.7`
(unpkg).

**Verdict: acceptable.** No blocking or should-fix finding; nits optional.

## Claims verified

- **Middleware always on.** `@react-router/dev/dist/typegen-B69hc7Cq.js:303`: a config with
  `future.v8_middleware` (or `unstable_middleware`) is rejected, "middleware is now always
  enabled". Page :483-486 correct.
- **`useTransitions` opt-in.** `react-router/dist/development/lib/components.js:128-162`
  (`RouterProvider`) and `lib/dom-export/hydrated-router.js:168`: the prop is passed through,
  default `undefined`; only `=== true` adds `useOptimistic` router state, and `<Link>`/`<Form>`
  wrap the navigation in `startTransition` only when it is truthy (`lib/dom/lib.js:496, 634`).
  Page :78 correct.
- **4xx skip and `defaultShouldRevalidate`.** `lib/router/router.js:2092`
  (`shouldSkipRevalidation = actionStatus >= 400`), :2114-2120 and :2156-2159: a boolean call-site
  value is checked first, so it overrides the 4xx rule; :2215-2219 the route's
  `shouldRevalidate` receives it and its boolean wins. Fetcher actions pass their result's status
  (:986). Page :258-271 correct.
- **entry.server snippet.** The v8 default (`@react-router/dev/dist/config/defaults/
  entry.server.node.tsx`) types `loadContext: RouterContextProvider`, returns the HEAD response
  before the Promise, and keys the callback by `readyOption`. The snippet sets the header before
  the HEAD branch and the render (so the HEAD response carries it too, harmless) and keeps
  `[readyOption]()` "unchanged". The v7.18.7 default types `AppLoadContext` with a
  `RouterContextProvider` comment, as page :536-539 says. `react-router reveal entry.server`
  exists in the v8 CLI (`cli/index.js:203, 237`).

## Page standards

- Description present and updated; headings and ids unchanged; links to existing pages.
- oxfmt check passes on the file. The docs typecheck in my worktree failed only on unbuilt
  `@funstack/ui` imports (environment), not on this file.
- Measurements say which version produced them (Combobox row kept on 7.18.7). The CSP concept
  page already lists "React Router framework mode (7.18, 8.5)" (ContentSecurityPolicyPage.tsx:584),
  consistent.

## Nits

**N1.** ReactRouterPage.tsx:485-486 "(the flag is removed in 8)": in 8 the flag is a config
error, not ignored. "(React Router 8 rejects the flag: remove it when you upgrade)" helps a
migrating reader.

**N2.** ReactRouterPage.tsx:20-25 says "The one difference is middleware"; the entry's
`loadContext` type is a second, though it follows from the flag and is in the same section.
"The one difference is middleware (and the entry's `loadContext` type that goes with it)" or
leave as is.
