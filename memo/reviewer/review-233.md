# Review: docs/233 (a10ffbae), React Router framework-mode guide + dogfood 4 recipes

2026-11-29. Diff `origin/master...origin/docs/233`. Paths below are on the branch.

**Verdict: acceptable with fixes.** Nothing blocking. The fetcher, revalidation, string-action
and JS-free claims hold up against the library source and React Router 7.18.7. The should-fix
items are one claim that is wrong (the Vite meta), a few gaps in the recommendations, and stale
design text.

Checks run: `pnpm format:check` and `pnpm lint` pass (one existing warning in combobox-root.tsx),
`pnpm --filter docs typecheck` passes, and the docs build produces `concepts/react-router.md` and an
`llms.txt` entry. The Combobox anchor approach was probed in Playwright: Chromium and Firefox place
the popup under the whole field and make it the field's width. WebKit could not launch on this host.

## Verified claims

- `fetcher.submit` resolves only after revalidation: `handleFetcherAction` awaits
  `callLoadersAndMaybeResolveData` before returning (react-router 7.18.7
  dist/development/chunk-Z7SQORRT.mjs ~2627-2877). Correct. `fetcher.data` is already set during
  the `loading` phase (`getLoadingFetcher(submission, actionResult.data)`).
- `useTransitions`: CHANGELOG 7.10.0 adds `unstable_useTransitions` and 7.15.0 stabilises it.
  Correct. The bullet list matches reactrouter.com/explanation/react-transitions.
- `useNavigate()` returns a promise in framework mode that resolves when the navigation completes
  (React Router docs). Correct.
- React's SSR action string is `javascript:throw new Error('React form unexpectedly submitted.')`
  (react-dom server build). Correct.
- What a string `action` loses: with a string action, `FormStatusWatcher` is not rendered
  (form-root.tsx:276), so there is no settle, hence no focus, announcement or autoReset.
  Field.Root's `formPending` comes from `useFormStatus` (field-root.tsx:206), which a fetcher's
  submit never starts, so `settles` never advances and an edited field's error stays hidden
  (use-server-error-visibility.ts:56-77). All three bullets are correct.
- `shouldRevalidate` and the nonce: the reasoning is right, and the RR docs confirm that the root
  still revalidates after `fetcher.submit` unless it opts out. `future.v8_middleware`,
  `<ServerRouter nonce>`, `loadContext.get(...)` and `Route.MiddlewareFunction` all exist in 7.18.7.
- Every internal anchor the page links resolves.
- Skill item 21 overlays: Dialog, AlertDialog, Drawer (modal only, drawer.md:147), Popover and
  NavigationMenu (per Item, navigation-menu.md:37) are JS-free before hydration. Tooltip needs
  interestFor + hint in Chromium. Menu, Menubar, ContextMenu, HoverCard, Combobox, MultiSelect and
  Toast need hydration. All match their pages' Before-hydration summaries.
- Drawer recipe: `data-open` on the Trigger follows `toggle` in JS-free mode (dialog-trigger.tsx:140-155).
  `close()` is correct. Library-mode content is not in the server HTML (Dialog page).
- Combobox: the library sets no inline `position-anchor` (combobox-popup.tsx:168-171; the anchor is
  implicit from `showPopover({ source })`), so a stylesheet `position-anchor` takes effect.
  `position-area` and `anchor-size(width)` follow the default anchor. Nothing in docs/examples
  still uses the inline style.
- Menu selector: `[role^="menuitem"]` covers menuitem, menuitemcheckbox and menuitemradio. Content
  stays mounted until the exit ends (menu-popup.tsx:290), so the rule does not cut the CSS exit
  short.

## Should-fix

1. **ReactRouterPage.tsx:460-461, 473-479: the Vite `csp-nonce` meta is not dev-only.** Vite's docs
   say the meta "will be used by Vite whenever necessary during both dev and after build". The build's
   preload helper reads `meta[property=csp-nonce]` to put the nonce on the `<link>`s it inserts for
   dynamic imports (vite 8.4 dist/node/chunks/node.js ~28375). Gated on `import.meta.env.DEV`, a
   production `import()`/`React.lazy` chunk's CSS preload has no nonce and the strict `style-src`
   blocks it. Render the meta always, and reword the comment and the closing paragraph ("in
   development and for the chunks a production build preloads").
2. **ReactRouterPage.tsx:49-97: "Turn on `useTransitions`" is unconditional, but the page itself
   names its cost.** With the flag, every `<Link>`/`<Form>` navigation is an async transition, so a
   slow navigation holds every menu, tab and dialog open (line 95). Without the flag the library
   behaves the same (line 89). Present it as a trade-off: turn it on to read
   `fetcher.state`/`useNavigation()` during library actions, at the price of opens waiting for
   navigations. Or recommend it with that cost stated next to the heading.
3. **ReactRouterPage.tsx:221-232: "To shorten the wait" leaves out the two cheapest options.**
   - Call-site `defaultShouldRevalidate: false` on `fetcher.submit`. Stable since 7.15
     (CHANGELOG line 156), and the shouldRevalidate docs recommend it for one submission.
   - Returning validation errors with a 4xx status (`data({ errors }, { status: 400 })`). After an
     action with status >= 400, revalidation is skipped by default (chunk-Z7SQORRT.mjs:4403-4404).
     A failed validation then holds the UI for the action alone.
4. **ReactRouterPage.tsx:424-433, 440-444: the middleware and the server entry are described but
   not shown.** The snippet imports `nonceContext`/`nonceMiddleware` from a file the page never
   shows, and the `entry.server.tsx` wiring (`loadContext.get`, header, `<ServerRouter nonce>`,
   `nonce: { script, style }`) is prose only. This is the part dogfood 4 had to work out. Add the
   roughly 8-line `nonce.server.ts` (`createContext`, a `MiddlewareFunction` that sets it) and the
   relevant `entry.server.tsx` lines. The root snippet also lacks imports for `Links`, `Meta`,
   `Scripts`, `ScrollRestoration`, `useRouteLoaderData` and `Route`.
5. **ComboboxPage.tsx:1086-1093: the CSP rationale is half true.** Only the consumer's own rule
   leaves the server HTML. The library's own inline `position-area`, `position-try-fallbacks` and
   `min-width` are still attributes, and strict CSP blocks them (dogfood CSP1/CSP2; Combobox has no
   opt-out). Under that CSP the listbox is still unplaced. Either drop the CSP sentence, or make the
   recipe robust: put all four declarations in the stylesheet rule (`position-anchor`,
   `position-area: self-block-end span-self-inline-end`, `position-try-fallbacks: flip-block`,
   `min-width: anchor-size(width)`), so it works whether or not the inline style is applied.
   combobox.css could do the same.
6. **design/components/combobox.md:1004-1006 and 1475-1477 still prescribe the inline `style`
   recipe** (`position-anchor` + `min-width: anchor-size(--group width)` through `style`). The
   design docs are current rules. Update them to the stylesheet recipe, with a CHANGELOG entry. If
   that is the architect's job, hand it over.
7. **SKILL.md:47 (item 21): "Any open prop means library mode, whose content is not in the server
   HTML" is wrong for Accordion and Collapsible.** The sentence just before names them. In library
   mode their content is in the HTML (native `<details>`, reconciled with `"platform"`; find-in-page
   works, dogfood M1). Scope the sentence to the overlays. Also say that Select works before
   hydration (a native `<select>`, SelectPage before-hydration), or an agent will read the list as
   "Select needs hydration".

## Nits

- ReactRouterPage.tsx:88-90: "the patterns below behaved the same with and without the flag".
  Dogfood C3 measured that only for the navigate() pattern. Narrow it to what was measured.
- ReactRouterPage.tsx:218-219: "every menu, tab and dialog opened in that time waited as long" is
  presented as measured on the settings form. The measurement (tab at 706 ms) came from a Switch
  autosave. Say "as React holds them", or cite the autosave measurement.
- ReactRouterPage.tsx:178 + 196: `required` on the Field makes the server's empty-name branch
  unreachable from the UI. Use a server-only check (a name that is taken).
- ReactRouterPage.tsx:250-255: with `useTransitions`, `fetcher.data` is surfaced during the
  `loading` (revalidation) phase, so "Settings saved" may toast while the form still says
  "Saving…". Consider gating on `fetcher.state === "idle"`, after checking it in the test app.
  `String(data.error)` comma-joins an array `FieldErrorValue`.
- ReactRouterPage.tsx:287-290: the stated reason for marking the row busy (a rejection going to
  `reportError`) applies to a thrown error, but the example calls `reject()`. The real reason is
  that removing the row unmounts the open Menu, which `reject()` would otherwise keep open. Say
  that.
- MenuPage.tsx:819-830: the rule also hides a hydrated menu that has no items (all filtered out).
  One clause would cover it. By page-standards §1, CSS recipes go under Recipes, but a note inside
  the Before-hydration section is defensible.
- PopoverPage.tsx:501: "to the first focusable element" leaves out the `initialFocus` target and
  the fallback to the popup. The cross-reference to Initial focus covers it, but "the initialFocus
  target, else the first focusable element" would be exact.
- The dogfood asked for two lines on the CSP page (CSP3, C5). The page has neither: it still says
  only that the library ignores the meta (ContentSecurityPolicyPage.tsx:217). Add a link to
  `/concepts/react-router#csp-nonce`, plus the Vite note from should-fix 1.
- Getting Started (GettingStartedPage.tsx:34-35) and packages/ui/README.md:18 link the Next.js
  guide but not the new one.

## Consistency with the Next.js guide

Same shape: page-intro with measured versions, h3 sections, ConceptExample blocks, terms defined
before use. The terms list as a `<ul>` of `Term` is fine (Next.js defines them inline). Good.
