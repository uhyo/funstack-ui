# Friction log: "Trips" on TanStack Start + @funstack/ui 0.1.0-beta.2

Stack: TanStack Start 1.170.0 (`@tanstack/cli create --blank`), React Router 1.170.46, Vite 8.4,
React 19.3.1, TypeScript 6, strict nonce CSP with `style-src-attr 'none'`, English (LTR) and
Arabic (`<html dir="rtl">`). Playwright 1.65 in Chromium and Firefox, against `vite dev` and
`vite preview` (production build). WebKit could not launch on this host.

Severity scale: blocker / bug / docs / DX / nit.

TanStack Start was usable. I did not need the Vite + React fallback.

---

## 1. TanStack Start's stream handler gives React a string nonce, so the library's `<style>`s lose it (docs, DX)

- **What I was doing:** following `concepts/content-security-policy.md` for
  `<CSPProvider nonce inlineStyles="after-hydration">` under a strict policy.
- **Expected:** a framework that supports `router.options.ssr.nonce` would handle it.
- **What happened:** `@tanstack/react-router`'s `renderRouterToStream` calls
  `renderToReadableStream(children, { nonce: router.options.ssr?.nonce })`, the string form. The CSP
  page says that with the string form React writes hoisted `<style>` elements **without** a nonce.
  That would mean the stand-in stylesheet and the per-part value rules were blocked. I found this
  by reading TanStack's compiled code (not the library's).
- **Docs:** the CSP page explains the `nonce: { script, style }` rule very well, and shows React
  Router framework mode and plain `renderToReadableStream`. It does not say "check what your
  framework passes", and it does not mention TanStack Start. The skill (item 22) does not either.
- **Workaround:** a custom `src/server.ts` that re-implements the stream handler with
  `nonce: { script: nonce, style: nonce }`. That needed `@tanstack/router-core` as a direct
  dependency (for `createSsrStreamResponse` / `getSsrStatus`) under pnpm.
  `src/router.tsx` creates the nonce per request on the server and reads it back from TanStack's
  `<meta property="csp-nonce" content>` on the client, so `CSPProvider` gets the same value. With
  that, Chromium and Firefox reported **zero CSP violations and zero hydration warnings** on every
  page, in dev and in production.
- **Suggestion:** add a framework table to the CSP page ("Next.js: …, React Router: …, TanStack
  Start: the default handler passes a string; use a custom handler"). Also add one line to the
  skill.

## 2. TanStack's csp-nonce meta uses `content`, but the CSP page says Vite reads `nonce` (docs, nit)

- The CSP page says to render `<meta property="csp-nonce" nonce={nonce} />` for Vite. TanStack's
  `HeadContent` renders `<meta property="csp-nonce" content={nonce}>` instead. It did not bite here:
  CSS is linked, and `'strict-dynamic'` covers preloaded modules. But a TanStack user who follows
  the page would add a second meta. Worth a sentence.

## 3. Combobox and MultiSelect: `aria-controls` points at a listbox that is not in the DOM while closed (bug, a11y)

- **What I was doing:** running axe-core 4.14.1 (`@axe-core/playwright`) on `/search`.
- **What happened:** axe reports **`aria-valid-attr-value` (critical)** on `Combobox.Trigger`:
  `<button aria-label="Show cities" tabindex="-1" aria-controls="_R_56cq_-list" popovertarget=…>`.
  The id `…-list` does not exist while the popup is closed, because the List is not rendered.
  The same dangling reference is on `Combobox.Input` and `MultiSelect.Trigger`, but axe exempts
  those: a collapsed `role="combobox"` may reference a missing element. A plain button gets no such
  exemption.
- **Docs:** `combobox.md` lists `aria-controls` as owned by the Trigger and says the Input's points
  at "the List". It does not say the reference dangles while closed.
- **Workaround:** none that is clean (the attribute is owned). The test stays red on purpose: the
  8 failing axe tests in both runs are this one issue.
- **Suggestion:** render `aria-controls` on the Trigger only while the List is mounted, or point it
  at the Popup, which is always in the DOM.

## 4. Firefox tab crash: axe with a Tooltip, HoverCard or Combobox popup open (bug, cause unknown)

- **What I was doing:** running axe with popups open, in Firefox (Playwright's build).
- **What happened:** `frame.evaluate: Page crashed`. It is the content process crashing, not an
  exception. It happens every time with a Tooltip (`provides="name"`), a HoverCard, or a Combobox
  listbox open. It does not happen with a NavigationMenu panel, a Menu, a MultiSelect listbox, a
  Dialog or an AlertDialog open. I narrowed it to single axe rules: `button-name` alone crashes it,
  and other rules do as well. A static copy of the same Tooltip DOM and CSS, shown with
  `showPopover({ source })`, does **not** crash. That points at the live page: possibly the
  library's listeners reacting while axe walks the tree. Chromium is fine.
- **Workaround:** those 3 states are scanned in Chromium only (6 tests skipped in Firefox).
- **Severity:** a page crash is ultimately a Firefox bug, but real users with AT-like tools could hit
  it. It deserves a minimal repro in the library repo.

## 5. Vite dev: the first page that imports a new subpath sometimes gets two Reacts (DX)

- **What I was doing:** adding `@funstack/ui/drawer` to a page while `vite dev` was running.
- **What happened:** the first load failed with "Invalid hook call … Cannot read properties of null
  (reading 'useState')" in `useMountFixed` → `useOverlayRoot` → `DrawerRoot`. The optimized chunk
  hashes were mixed (`@funstack_ui_drawer.js?v=cd12df4b` next to shared chunks `?v=cc7ac07c`).
  Vite logged "dependency optimized: @funstack/ui/drawer … optimized dependencies changed.
  reloading". After the reload it worked.
- **Why it hits this library:** every component is its own subpath, and the subpaths share chunks.
  So each newly used component triggers a re-optimisation, and the transient state mixes copies.
- **Docs:** the skill's item 20 covers `optimizeDeps.exclude` only for RSC setups.
- **Workaround:** reload. (`optimizeDeps.include` with the subpaths in use, or excluding the
  package, should avoid it.)

## 6. Menubar's arrow keys mirror in RTL, but the direction table does not list Menubar (docs)

- `concepts/direction-and-locales.md` "What mirrors" lists Tabs, ToggleGroup, Toolbar, Slider,
  Menu, Combobox, Drawer, and others. Menubar is not in the table, and `menubar.md` never mentions
  RTL. I tested it: ArrowLeft moves to the next menu under `dir="rtl"`, which is correct (APG).
  The docs should say so.

## 7. Roots that render no element break grid and flex layouts (DX, nit)

- `Combobox.Root` and `MultiSelect.Root` render no DOM, so `Label`, the input and the popup become
  separate grid items in my `.filters` grid. The labels ended up beside their inputs, as seen in
  the first RTL screenshot. The fix is a wrapper `<div>`. The docs say this ("Owned: none: the Root
  renders no element"). Still, Radix and Base UI habits make you expect a wrapper. Every one of
  these Roots needed one.

## 8. A server-rendered `defaultInputValue` does not follow a locale switch (DX)

- The Combobox shows the city's name in the current language through `defaultInputValue`. After
  switching to Arabic (`router.invalidate()`), the input still shows "Dubai". This is as
  documented ("it never derives the text from value"). An i18n app needs a controlled
  `inputValue`, or a `key` on the locale. A note in the Combobox page's i18n or direction section
  would help.

## 9. Scaffold friction: React 19.2 out of the box (nit)

- `@tanstack/cli create` writes `"react": "^19.2.0"`. pnpm resolved 19.3.1 anyway (latest), so the
  peer range was met. I still pinned `^19.3.1` and `@types/react@^19.3`. No peer warning was shown
  for a fresh install. A project with a lockfile on 19.2 would get one.

## 10. Test-authoring notes (not library bugs, but they cost time)

- `getByRole('listbox')` is the `List`, not the `Popup`, so its box is inset by the popup's padding.
  Placement checks must use the popup element (`.listbox:popover-open`).
- High-priority toasts are `role="alertdialog"`, so `getByRole('alertdialog')` also matched the
  error toast that appeared over my cancel AlertDialog. That is correct per the docs. The toast
  correctly moved into the modal dialog's top layer.
- The slider's role is on a native range input: assert `toHaveValue`, not `aria-valuenow`.
- Firefox in Playwright drops pointer events once the mouse leaves the viewport. A Drawer swipe
  that runs past the edge never gets its `pointerup`. That was my test, not the Drawer.

---

## What was verified and worked first time

- **Strict CSP** (`script-src 'nonce' 'strict-dynamic'`, `style-src 'self' 'nonce' + STYLE_SHA256`,
  `style-src-attr 'none'`): no violations, no hydration warnings, in Chromium and Firefox, dev and
  production, both locales. With JavaScript disabled, the stand-in stylesheet places the
  NavigationMenu panel correctly in both directions. The nonce'd value rules size the Progress
  fill before hydration. Accordion and Collapsible work without JS.
- **RTL**, by keyboard and geometry in both engines:
  - Toolbar, ToggleGroup, Tabs and Menubar mirror ArrowLeft and ArrowRight.
  - The Slider's min thumb sits on the right; in RTL ArrowLeft increases the value and
    ArrowRight decreases it.
  - The listboxes, the NavigationMenu (`align="start"`) and the Menu (`align="end"`) line up with
    the correct edge.
  - The `inline-end` Drawer sits on the left in RTL, and swiping left closes it.
  - The Meter and Progress fills grow from the right in RTL.
  - NumberField shows Arabic-Indic digits with `locale="ar-EG"`.
- **Async:** every search control drives the URL through `navigate()` returned from the action. The
  control shows `data-pending`, and the results dim through the router's `isLoading`. The Back
  button restores the controlled state. The Reviews tab keeps the old panel while it suspends.
  The OTPField's `completeAction` treats a wrong code as a message, not an error. A failed cancel
  uses `details.reject()` and a toast, and the AlertDialog stays open. Pay is a
  `whilePending="ignore"` Button, and the failure toast has a Retry action.
- **Forms:** browser validation focuses the first field. The server field error
  (`taken@example.com`) is focused and `aria-invalid`. A request failure goes to `Form.Error`, the
  values are kept, and the retry succeeds.
- **Reduced motion:** with `prefers-reduced-motion: reduce`, no animations ran during a tab switch
  (view transition) or a popup open, in either engine. Without it, the view transition and the CSS
  transitions ran. As documented, the library has no `matchMedia` check; my stylesheet's
  reduced-motion block does it. One more thing: `transition` on `Tabs.Panel` also runs the
  250 ms root cross-fade (documented).
- **Library dev warnings:** none were logged during the whole suite.

## What was pleasant

- The docs are exceptional. Every question I had (which element, which attribute, RTL, before
  hydration, CSP) had a precise answer on the component page. Most components worked the first time
  from the Anatomy and props tables alone.
- Action props compose naturally with a router: `valueChangeAction={(v) => navigate({ search })}` gives
  pending UI for free, with no `useTransition` of my own.
- No direction provider: `<html dir>` drove everything, including popups and the Slider.
- `inlineStyles="after-hydration"` is a real solution for `style-src-attr 'none'`. No other library
  I know of offers it.

## How the skill felt

Short, dense and accurate. The "Things agents get wrong" list prevented real mistakes:

- **#4 `details.reject()`:** I first wrote the AlertDialog action without catch and reject, which
  would have sent the failure to the root Error Boundary. The skill made me fix it before running.
- **#19 a Popup in a `<p>`:** my HoverCard byline started inside a `<p>` holding a `<div>` card.
- **#12 subpaths** and **#2 `startTransition` after `await`** were also on target.

What it did not prevent:

- the framework nonce issue (#1);
- the Vite optimizer issue (#5);
- needing wrappers around Roots that render no element (#7).

The component index's one-liners ("Toolbar: any focusable descendant is an item") were enough to
write most code before opening a page.

## Top 5 changes I'd want

1. Fix the dangling `aria-controls` on `Combobox.Trigger`, and on the Input and `MultiSelect.Trigger`
   while closed (#3).
2. A "framework checklist" on the CSP page, covering TanStack Start's string nonce, plus a skill line (#1, #2).
3. Investigate the Firefox crash with a manual popover open under axe (#4).
4. Document the Vite dependency-optimizer behaviour with per-component subpaths for non-RSC Vite apps,
   with an `optimizeDeps.include` recipe (#5).
5. Add Menubar to the RTL "What mirrors" table, and add an i18n note on Combobox
   `defaultInputValue` (#6, #8).

## Components not used

Popover (standalone), context menu (`Menu.ContextTrigger`), CheckboxGroup, RadioGroup, Switch,
ScrollArea (recipe). Separator is used only inside OTPField. WebKit was not exercised: Playwright's
WebKit needs `libgtk-4`, `libgraphene`, gstreamer and other libraries missing on this host
(`playwright install webkit` refuses, and so does launch).
