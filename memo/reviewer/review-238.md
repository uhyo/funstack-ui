# Review: docs/238 (56aa8b9a), issue #238

2026-11-30. Scope: `git diff origin/master...origin/docs/238` (CSP page framework table and
TanStack Start example, the Vite `csp-nonce` wording, the Getting Started Vite-dev note, Direction
and locales + Menubar RTL, the Combobox locale note, skill items 20 and 22).

**Verdict: acceptable with minor fixes.** Nothing blocks. Every framework claim checks out against
the shipped source. The trimmed TanStack `src/server.ts` typechecks, builds and puts the nonce on
the library's `<style>`. Fix S1 and S2 before merging; S3, S4 and the nits are small.

Gates on the branch: `format:check`, `lint`, `typecheck` and the docs build pass. The generated
`content-security-policy.md` renders the new table, with its fragment links.

## Should fix

**S1. The CSP page still tells TanStack Start users to add the Vite meta. The new TanStack section says it does not help.**
`packages/docs/src/pages/ContentSecurityPolicyPage.tsx:537`: "with Vite and a per-response nonce
(React Router framework mode, TanStack Start), render `<meta property="csp-nonce" nonce={nonce} />`".
At :677-683 the page then says that a second meta "does not reliably help" in TanStack Start, and
that you should let the policy allow what Vite inserts. Friction finding 2 asked for exactly this to
be avoided: a TanStack user who reads the first paragraph adds the meta. Drop TanStack Start from
the parenthetical, or add "(TanStack Start: see [below](#tanstack-start))".

**S2. TanStack Start already reads the nonce back on the client, so the `documentNonce()` browser branch is redundant.**
`ContentSecurityPolicyPage.tsx:654-670`. "In the browser, read it back from the page, so the client's
`CSPProvider` gets the same value" presents this as a step the app must do. Start's client hydration
already does it:
`@tanstack/router-core` 1.171.39 `dist/esm/ssr/load-client.js:1123`, in `hydrate()` (called by
`start-client-core`'s `hydrateStart`), runs
`router.options.ssr = { nonce: document.querySelector('meta[property="csp-nonce"]')?.content }`,
which replaces whatever `getRouter()` passed.
- Verified in the dogfood app copy under `vite dev` (Chromium). I made `documentNonce()` return `""`
  in the browser and logged `useRouter().options.ssr?.nonce` in the shell. The client still saw the
  server's nonce, and there was no hydration warning.
- Suggest: create the nonce on the server only. For example,
  `ssr: { nonce: typeof document === "undefined" ? createNonce() : undefined }`, or keep the code.
  Either way, say that Start's hydration restores `options.ssr.nonce` from its own meta's `content`,
  so `useRouter().options.ssr?.nonce` is the same value on both sides. The reason to mention the
  meta's `content` stays: it explains the next paragraph.

**S3. "It leaves out two things the default does" leaves out more than two things.**
`ContentSecurityPolicyPage.tsx:615-617`. Compared with `renderRouterToStream`
(`@tanstack/react-router` 1.170.46 `dist/esm/ssr/renderRouterToStream.js`), the trimmed handler
also drops:
- the early `signal.aborted` check;
- `router.serverSsr?.cleanup()` when the render throws;
- the `onAbort` hook that tears the renderer down;
- the `onError` filter that ignores errors after an abort.

React's default `onError` still logs, so nothing is silently lost. But "two things" is not true. A
reader copying this into production should know that the error-path cleanup is gone. Say "among
other things, …" and name the cleanup, or put the `try { … } catch { router.serverSsr?.cleanup(); throw }`
back in (two lines).

**S4. A lazily loaded route does not normally trigger the re-optimisation.**
`packages/docs/src/pages/GettingStartedPage.tsx:89-90` ("an import you just added, a lazily loaded
route") and `packages/ui/skills/funstack-ui-knowledge/SKILL.md:46` ("a new import, a lazy route").
Vite's dependency scan follows literal `import()`s when the server starts, so a lazy route's
subpaths are found up front.
- Verified in the dogfood app with an empty `node_modules/.vite`, using client navigation to
  `/search`, `/trips/…` and `/checkout/…` (lazy routes that import 20+ subpaths). Vite logged no
  "new dependencies optimized", and there was no extra reload.
- Adding `@funstack/ui/popover` to `deals.tsx` while the server ran did reproduce it: "dependency
  optimized: @funstack/ui/popover … optimized dependencies changed. reloading", and one extra
  navigation.
- Keep "an import you just added". Replace the lazy-route example with something the scan cannot
  see (an import in a file the scan does not reach), or drop it.

## Nits

- **N1.** `packages/docs/src/pages/MenubarPage.tsx:214` and `:219`. "(swapped under `direction: rtl`)"
  sits after the first sentence. It reads as if only the bar move swaps, while the SubmenuTrigger
  open key and the submenu close key in the same cells swap too (`menu-submenu-trigger.tsx:115`,
  `use-menu-keyboard.ts:47`). The new paragraph at :240-247 covers it, so this is wording only:
  put the parenthetical at the end of the cell.
- **N2.** `ContentSecurityPolicyPage.tsx:548`: "on every dynamic `import()`". The helper reads the
  meta only when that import has preload deps (`deps.length > 0`). Harmless; "on every dynamic
  `import()` that preloads" is more exact.
- **N3.** `ContentSecurityPolicyPage.tsx:682-688`. The paragraph explains that `style-src 'self'`
  covers the linked CSS, but not what admits the JS `modulepreload`s that Vite inserts without a
  nonce (`'strict-dynamic'`, which is in the checked policy). One clause would help.
- **N4.** `SKILL.md:48` (item 22) says what Next.js passes, but not what to do there. An agent may
  try to force the nonce. Add "(Next.js: allow the `STYLE_SHA256` hashes and render `CSPProvider`
  without `nonce`)".
- **N5.** Optional: the Next.js page (`NextjsPage.tsx`) never mentions CSP. One line linking to
  `#framework-nonce` would help readers who arrive there first.

## Verified (no action)

- **TanStack Start 1.170 passes a string.**
  - `renderRouterToStream` passes `nonce: router.options.ssr?.nonce` to both
    `renderToReadableStream` and `renderToPipeableStream`. Start's `defaultStreamHandler`
    (`@tanstack/react-start-server` 1.167.52) wraps `StartServer`, as the example does.
  - A production build with the default handler wrote `<style data-precedence="fsui-inline">`
    without a nonce, while its scripts had one.
- **The trimmed `src/server.ts` works.**
  - All imports resolve. `createServerEntry`, `createStartHandler`, `defineHandlerCallback` and
    `StartServer` come from `@tanstack/react-start/server`.
  - `createSsrStreamResponse`, `getSsrStatus` and `transformReadableStreamWithRouter` come from
    `@tanstack/react-router/ssr/server`, which re-exports `@tanstack/router-core/ssr/server`. That
    avoids the direct `router-core` dependency the dogfood needed under pnpm.
  - Pasted verbatim from the page into a copy of the dogfood app: `tsc` clean, `vite build`
    succeeds, and `vite preview` serves `<style nonce=… data-precedence="fsui-inline">` with the
    CSP header set.
  - Start resolves `src/server.*` as its server entry (`start-plugin-core` `planning.js`,
    `defaultEntry: "server"`). Start creates the router per request (`createStartHandler`).
- **TanStack's `HeadContent`** renders `property: "csp-nonce"` with `content`
  (`react-router` `headContentUtils.js:51`).
- **Meta order.** With a meta of your own before `<HeadContent />`, the server HTML has yours first.
  After hydration in Chromium, the DOM has TanStack's first. The page's "does not reliably help" is
  right.
- **React Router.** The defaults in `@react-router/dev` 7.18.7 (`entry.server.node.tsx`) and 8.5.3
  (`entry.server.node.tsx`, `entry.server.web.tsx`) pass no `nonce`. `react-router reveal
  entry.server` exists in the 8.5 CLI.
- **Next.js 16.4.6** reads the nonce from the request headers:
  - `parse-request-headers.js:30` calls `getScriptNonceFromHeaders`. That checks
    `content-security-policy`, then `-report-only`; within the policy, `script-src`, then
    `default-src`.
  - `app-render.js` passes it to Fizz as a string (`fizzOptions.nonce`). Nothing in it builds
    `{ script, style }`.
  - The hash advice matches the page's own rules ("Without a nonce there are no value rules"; React
    drops the nonce of a precedence `<style>` when the render nonce has no `style`).
- **FUNSTACK Static 1.3.5.** The build calls `prerender` with no nonce. In dev, `renderEntryToResponse`
  calls `renderHTML` without `nonce` (`dist/rsc/entry.mjs`).
- **The React warning** quoted on the page matches `react-dom-server` 19.3.1 verbatim (including
  React's "a nonce attributes").
- **Vite 8.4.0.**
  - The dev client (`client.mjs:697`, and `bundledDevClient.mjs`) reads
    `querySelector("meta[property=csp-nonce]")?.nonce` once, at module load.
  - The preload helper (`node.js` `preload()`) reads `.nonce || getAttribute("nonce")` each call.
  - Neither reads `content`, and both take the first match.
- **Vite dev and `optimizeDeps`.** The baseline reproduced the reload. With
  `optimizeDeps: { include: ["@funstack/ui/popover"] }`, or with `exclude: ["@funstack/ui"]`, the
  same mid-session import caused no re-optimisation and no reload. Excluding the bare name also
  covers its subpaths.
- **TanStack `create` template.** `@tanstack/create` 0.71.15 (used by `@tanstack/cli` 0.72.16)
  writes `"react": "^19.2.0"`.
- **Menubar RTL.**
  - Between Triggers, the roving engine reads the root's computed direction
    (`use-roving-focus.ts:319`).
  - From items, `menu-popup.tsx:240-246` uses `bar.rtl()`, the Menubar element's computed
    direction (`menubar.tsx:183-186`), read on each key.
  - A SubmenuTrigger keeps its forward arrow (`aria-haspopup` check), which is the inline-end one
    of its parent popup (`menu-submenu-trigger.tsx:115`).
  - The jsdom tests cover both swaps (`menubar.test.tsx:289`, `:406`).
  - The new "What mirrors" row is right, and so is "Read from: the Menubar".
- **Combobox locale note.**
  - `defaultInputValue` feeds `useState` once (`use-combobox-text.ts:50`).
  - The label cache is seeded once from it (`combobox-root.tsx:514-518`) and updated only by an
    Option registering, an activation or a commit (`:690`, `:972`, `:1021`).
  - With no `allowCustomValue`, `leave()` writes `labelFor(selection.optimistic)` (`:1149-1150`).
  - I ran the writer's scratch test on the branch:
    - no `key`: stays "Dubai";
    - `key`: "دبي", and it stays after focus/leave;
    - controlled `inputValue`, listbox never shown: "دبي", then "Dubai" after focus/leave;
    - controlled, with the listbox shown after the switch: "دبي" stays.

    All of these match the note.
- **Page standards.** Key spelling and the "(swapped under `direction: rtl`)" form are right.
  - The Menubar paragraph's `dir` mention describes how to get `direction: rtl`, so it is not the
    forbidden `dir="rtl"` key note.
  - `#locale-switch` is an h4 under How it works (allowed). Section order is unchanged.
  - The skill's `getting-started.md` path matches the `/getting-started` route.
