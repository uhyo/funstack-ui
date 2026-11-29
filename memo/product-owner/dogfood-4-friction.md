# FUNSTACK UI 0.1.0-beta.1 dogfood: "Inbox" on React Router 7 (framework mode, SSR)

Stack: `create-react-router@7.18.7` (React Router 7.18.7, framework mode, `ssr: true`, Vite 8),
React 19.3.1, `@funstack/ui@0.1.0-beta.1`, Playwright 1.65.1 (Chromium, Firefox; WebKit could not run, see the end).

Severity scale: **blocker** / **bug** / **docs** / **DX** / **nit**.

---

## Setup

### S1. React 19.3 with React Router 7: no friction (nit, positive)

- Doing: scaffolding with `npx create-react-router@7.18.7`.
- Expected: having to bump React for the `>=19.3` peer.
- Happened: the template already pins `react@^19.3.1` / `@types/react@^19.3.0`. `pnpm add @funstack/ui` printed no peer warnings.
- Note: `npm view react-router` says `latest` is 8.5.3; I used v7 as the brief asked. Nothing in the funstack docs mentions either version.

### S2. Skill install: smooth (positive)

- `SKILL_INSTALL_PATH=.claude/skills pnpm exec funstack-ui-skill-installer` worked first time, as the README says, and the skill points to the bundled Markdown docs (`node_modules/@funstack/ui/dist/docs`), which is great offline.

### S3. No word on React Router (or any non-RSC SSR framework) (docs)

- Doing: looking for how library action props and `Form.Root` fit React Router loaders/actions (`useFetcher`, `<Form>`, `useNavigation`, revalidation).
- Expected: a guide like the "Next.js App Router" one, or at least a paragraph; Remix/React Router framework mode is the most common SSR React setup that is _not_ RSC.
- Happened: `grep -ri "react router\|remix\|useFetcher" dist/docs` finds only the FUNSTACK Router link. The docs lean hard on Server Functions ("A Server Function can be passed directly to any action prop", "Before hydration the form posts to the Server Function"), which React Router framework mode (non-RSC) does not have. Everything below about bridging (fetchers, `HydratedRouter useTransitions`, refetch timing, progressive enhancement) I had to work out myself.
- Workaround: see C1–C4.

---

## Content Security Policy (strict: per-request nonce, no `'unsafe-inline'` anywhere)

Setup that worked: a React Router middleware generates the nonce into a `RouterContextProvider`
context; `entry.server.tsx` reads it from `loadContext`, sets the header, and passes
`<ServerRouter nonce>` plus `renderToPipeableStream(…, { nonce: { script: nonce, style: nonce } })`;
the root loader hands the same nonce to `<CSPProvider nonce>`; `shouldRevalidate: () => false` on the
root so a revalidation never swaps in another request's nonce. The CSP page was clear about the
`nonce.style` + CSPProvider pairing, and the menu point `<style>` got the nonce: **no `style-src-elem`
violation from the library in either engine.**

### CSP1. Server-rendered `style=""` attributes: blocked, and only partly opt-out-able (DX)
- Doing: serving with `style-src 'self' 'nonce-…'` and no `style-src-attr 'unsafe-inline'` (the brief says no `unsafe-inline`).
- Expected (Radix/Base UI do the same, so not a surprise): violations for positioning styles. The CSP page documents this honestly in a table, and recommends either `style-src-attr 'unsafe-inline'` or "set the same properties in your own stylesheet".
- Happened, first load of the inbox (15 rows): **49 `style-src-attr` violations in Chromium**, from `Menu.Popup` (16: one per row menu, rendered even while closed), `Menu.ContextTrigger` (15, `-webkit-touch-callout:none`), `Popover.Popup`, `Combobox.Popup`, `Drawer.Popup` (`touch-action`).
- Workaround: `side={null}` on every `Menu.Popup` and `Popover.Popup`, and my own CSS for `position-area`, submenus and the context-menu point (`.menu[data-context] { top: calc(var(--menu-point-y) + var(--menu-point-gap)); left: var(--menu-point-x) }`), plus `touch-action` / `-webkit-touch-callout` in CSS. That brings it down to **17 violations per page**, which I cannot remove:
  - `Menu.ContextTrigger` always renders `style="-webkit-touch-callout:none"` (one per row). No prop turns it off; "your `style` wins" but any `style` is still an attribute.
  - `Drawer.Popup swipeDismiss` always renders `touch-action`.
  - `Combobox.Popup` has **no `side={null}`** opt-out at all (`grep "side?" dist/combobox/*.d.mts` finds nothing), unlike Menu/Popover.
- Ask: one switch (a `CSPProvider` prop such as `inlineStyles={false}`, or `side={null}`-like opt-outs on every part) that renders no server `style` attribute, with the CSS to copy. With 1 row = 1 violation the console is unusable for spotting real CSP problems.

### CSP2. Firefox: blocked style attributes become a React hydration mismatch (bug / docs)
- Doing: same page in Firefox (dev build).
- Expected (CSP page, "Inline styles in server-rendered HTML"): "A blocked `style` attribute stays in the DOM, but the browser ignores its declarations. Hydration does not write it again: React adopts the server's attributes as they are."
- Happened: true in Chromium (`getAttribute("style")` keeps the text). **In Firefox the attribute is left empty** (`getAttribute("style") === ""` on `.combobox-popup`, `.message-row`, `.drawer`), and React logs on every page load:
  ```
  A tree hydrated but some attributes of the server rendered HTML didn't match the client properties. This won't be patched up. …
    <ComboboxPopup className="combobox-p...">
      <div ref={function} className="combobox-popup" style={{
  +       positionArea: "self-block-end span-self-inline-end"
  +       positionTryFallbacks: "flip-block"
  +       minWidth: "anchor-size(width)"
  ```
  The Combobox one is the first React reports; it is exactly the one with no opt-out (CSP1). The docs' statement is Chromium-only.
- Workaround: none for Combobox; filtered out of my console assertions.

### CSP3. Every engine: no violations for hoisted `<style>`, scripts or Vite's dev styles (positive)
- `<meta property="csp-nonce" nonce>` in dev is Vite's mechanism, not the library's; worth one line on the CSP page for Vite users (the library says it does not read that meta, which is right, but a Vite dev server does).

---

## Drawer

### D1. The starter stylesheet has no `inline-start` closed position (nit)
- The "starter stylesheet" lists `bottom` and `inline-end` only, while the navigation example uses `side="inline-start"`. I wrote the `:dir(ltr)`/`:dir(rtl)` pair and the `@starting-style` line myself; easy, but it's the side a navigation drawer uses.

### D2. Firefox: a mouse drag that starts on a link never swipes (bug or docs)
- Doing: a navigation drawer full of `<NavLink>`s; mouse drag from a link toward the edge (Playwright, Firefox; the docs say the swipe works with "mouse, pen or touch").
- Expected: the drawer follows the pointer, as it does from the drawer's padding.
- Happened: nothing moves, no `data-swiping`; the drawer stays open. From the empty part of the same drawer the swipe works. Links are natively draggable, so Firefox starts a link drag-and-drop and the pointer stream ends. The "A press that never drags" table does not mention links/`draggable`.
- Workaround: `draggable={false}` on the drawer's links; after that the Firefox mouse swipe from a link works. Worth either handling (`dragstart` → `preventDefault` while a swipe candidate is pressed) or a row in that table, since "a nav drawer of links" is the second example on the page.

### D3. Chromium touch: a touch drag that starts on a link or a button does not swipe (bug?, needs a device check)
- Doing: `Input.dispatchTouchEvent` through CDP (Chromium, `hasTouch`), dragging 216 px toward the edge, all points inside the viewport.
- Happened: from the empty lower part of the drawer it swipes and closes. Starting on a nav link, on its badge, or on the `Drawer.Close` button: `pointerdown`, `pointermove`s, `pointerup` all arrive, nothing moves, no `data-swiping`, the drawer stays open. Mouse drags from the same spots work in Chromium (and in Firefox with D2's fix).
- I read `dist/internal/swipe.mjs` (last resort, logged): a `gotpointercapture` on another element marks the press `capturedElsewhere`, with an exemption only when the capture target is the press target. My guess is that touch's implicit capture lands on a different element (the `<a>` vs a child span) and the swipe is refused. On a phone the natural place to grab a nav drawer is anywhere, mostly links, so this matters if it reproduces on a device.
### D4. What worked well
- Escape closes and focus returns to the Trigger; open focuses inside; the `transition` map on the Popup plus the CSS `translate` transition gave a slide in both engines; `onOpenChange={setOpen}` + `openChangeAction={setOpen}` for a controlled Root was exactly as the skill said. Closing on link click with a plain urgent `setOpen(false)` works.
- Trade-off I hit (D5, DX): a navigation drawer that works **before hydration** must be JS-free (no open-state props), and then it has **no `transition` prop and no callback**, so a React Router client navigation leaves it open. I ended up with `onClick={(e) => e.currentTarget.closest("dialog")?.close()}` on the links. The page explains both modes well, but a "nav drawer + client router" recipe (close on navigation, keep the JS-free Trigger) would have saved the back-and-forth; my first version was library mode (controlled, `transition` slide) and did nothing without JS.

---

## React Router integration (C = "connecting the two")

### C1. Form.Root + a React Router route action: works through `useFetcher` (positive, but undocumented)
```tsx
const fetcher = useFetcher<typeof action>();
<Form.Root autoReset={false} errors={fetcher.data?.errors} error={fetcher.data?.error}
  action={async (formData) => { await fetcher.submit(formData, { method: "post" }); }}>
```
- Server field errors land on the right `Field.Error`, focus moves to the field, `aria-invalid="true"`, the next edit dismisses it, the form-level `error` shows in `Form.Error`, `data-pending` on form/Submit/Fields: all as documented, in both engines, dev and prod.
- Surprise: `fetcher.submit()`'s promise includes React Router's **automatic revalidation of every loader on the page**, so the Form stays pending for action + revalidation (here 2 × 300–1000 ms), and per "Pending actions hold other transitions" so does every menu/tab in the app. Measured elsewhere: a tab click made 37 ms into an unrelated Switch autosave switched its panel at 706 ms. That's the documented React behaviour, but a React Router user won't connect "my form is slow" to it without a note.
- DX: the Form's `action` return value is ignored, and `fetcher.data` is only readable on the next render, so to **toast the outcome** I needed a `useEffect` on `fetcher.data` with a ref to avoid duplicates. A `Form.Root` callback with the settled result (or a documented pattern) would help; with `useActionState` this is natural, with a router's fetcher it isn't.

### C2. No progressive-enhancement path for Form.Root outside Server Functions (docs / DX)
- With a client function `action`, the server HTML is `<form action="javascript:throw new Error('React form unexpectedly submitted.')">` (React's), so with JS off or before hydration the settings form cannot be submitted. Expected and React's behaviour, but the docs present "the form posts to the Server Function before hydration" as the story, and React Router has no Server Functions.
- I tried `Form.Root action="/settings?index" method="post" render={<fetcher.Form />}`: after hydration the field errors still route (nice), but **`data-pending` disappears from the form and `Form.Submit`** (it is not a React form action, so `useFormStatus` sees nothing), and before hydration the post-back's result arrives in `useActionData()`, not `fetcher.data`. Reverted. A paragraph saying "string `action` = navigating form: you lose pending; here is how to feed post-back errors to `errors`" would help.

### C3. Action props + router navigation: excellent (positive)
- `checkedChangeAction={(next) => navigate(`?unread=1`, { replace: true })}` (returning the navigate promise) keeps the Switch optimistic + `data-pending` until the filtered list has rendered: measured pending from 54 ms to 928 ms, list updated at 928 ms, no flash. Same for `Combobox valueChangeAction` → `?from=`. It behaved the same with and without `<HydratedRouter useTransitions>`; I kept `useTransitions` on. Neither the docs nor the skill mention this pattern or React Router's `useTransitions` flag; it is the best part of the integration and deserves a recipe.

### C4. Refetch timing + optimistic lists: works, some boilerplate (DX)
- Mutations go to a resource route with `fetch`; on success `startTransition(() => setPatches(...))`, then `setTimeout(() => revalidator.revalidate())` as "Start refetches after the action" says. Between the action settling and the revalidation the row would reappear, so I keep a committed "patches" state plus a `useOptimistic` layer over the loader data (~40 lines). Not the library's job (the list is mine), but every router app will write this; a short recipe next to the refetch advice would help.

### C5. CSP nonce via React Router middleware: fine, one gotcha (nit)
- Root loader revalidation would send a *new* nonce for a page whose header carries the old one, so `CSPProvider` would stamp a nonce the page refuses. `shouldRevalidate: () => false` on the root fixes it. Not the library's fault; one sentence on the CSP page ("the nonce must stay the document's for its lifetime") would prevent it.

---

## Message list

### L1. Context menu: very good (positive)
- Right-click opens at the pointer; Shift+F10 on a focused row link opens it with the first item focused; Escape returns focus to the link; "Move to" submenu by hover; items show "Archiving…" via `pending`; `details.reject()` after a failed write kept the menu open and rolled back. All in Chromium and Firefox.
- The Playwright note on the context-menu page ("Shift+F10 fires `contextmenu` in Chromium only; dispatch it yourself in Firefox/WebKit") saved me real time: the docs anticipate test tooling.
- With `side={null}` (for CSP), the point placement is mine; the docs list the variables (`--menu-point-x/-y/-gap`) and it took 5 lines of CSS. I lose the edge flipping (documented).

### L2. Select-all in the mixed state: good (positive)
- `Checkbox checked={all} indeterminate={some}` → `data-indeterminate` and the DOM `indeterminate` property in both engines; clicking it selected all. The checkbox.css from the docs ("`[data-checked]` rather than `:checked` because Chromium does not match `:checked` on a box that is both checked and indeterminate") is the kind of detail I'd never have found myself.
- `CheckboxGroup.Parent` gave the same on the settings page with zero state code.

### L3. AlertDialog with a failing action: good (positive)
- `AlertDialog.Action action={async (details) => { … details.reject(); }}` stayed open, showed "Deleting…", Cancel focused on open, then a retry closed it. The skill's item 4 ("a caught error counts as success; call `details.reject()`") prevented the obvious mistake. I had to remember `startTransition` around `setError` after the `await` (skill item 2 again).

### L4. Popover focus on open (nit)
- `Popover.Popup` is a `<dialog>`, so opening it focuses the first Switch. Coming from Radix (focus the content) my test assumed the Trigger kept focus. Native behaviour, fine, but one line in Keyboard & ARIA ("open focuses the first focusable, like `<dialog>`") would help.

### L5. Combobox: good, with two docs nits
- `autoHighlight` + typing "gra" + Enter picked Grace Hopper (skill item 13 is right: without it Enter picks nothing). Async options with `use()` under `Suspense` + `Combobox.Status` worked first time.
- Docs nit: the main example widens the popup with an inline `style={{ positionAnchor, minWidth: "anchor-size(...)" }}`, a pattern that a strict CSP blocks in SSR (CSP1). Showing it as CSS (`anchor-name` on the field wrapper) costs nothing.
- `Combobox.Popup` cannot opt out of its inline placement (CSP1/CSP2).

### L6. Without JavaScript, `Menu.Trigger` opens an empty box (nit, documented)
- The Menu page says so ("opens the (still empty) menu natively"). In practice an empty bordered popover under every "⋯" looks broken before hydration; I'd rather the Trigger did nothing, or the docs suggested `.menu:not(:has([role=menuitem])) { display: none }`.

---

## Message view

### M1. Accordion + find-in-page: works in both modes and both engines (positive)
- Library mode (`defaultValue`, several open) and JS-free mode (no value props) on the same page. A text fragment (`#:~:text=periwinkle`) opened the closed library-mode item and it stayed open; the JS-free one too; Chromium and Firefox. Arrow keys between Triggers, Space toggles.
- My own mistake the skill could not prevent: my Trigger showed a 60-char snippet of the body while closed, which contained the search word, so the fragment matched the summary and nothing opened. Not a library issue.

---

## Settings

### T1. Tabs: good (positive)
- Arrow keys / Home / End / wrap, `aria-selected`, panel slide via the `transition` type map (`fsui-tabs-next/prev`) in Chromium and Firefox. `Tabs.Indicator` anchored with my CSS (`.tab[data-selected] { anchor-name }`) because the inline anchor styles are blocked (CSP1); after the first switch the library's CSSOM writes take over.

### T2. TextField in a Form, NumberField and RadioGroup in Fields: worked first time (positive)
- `Field.Root name="displayName" required` + `TextField` posted, got the server error, focused; `NumberField` posted a plain number via its hidden input and is labelled by `Field.Label`; `RadioGroup` took its `name` from the Field. Under strict CSP the NumberField's hidden `<input type=number>` becomes visible (its hiding style is inline): fixed with my own CSS, as the CSP table says.

### T3. Autosave Switch / CheckboxGroup with rollback + toast: good (positive)
- `checkedChangeAction` with `try { await save } catch { toast(); details.reject(); }`: optimistic flip, `data-pending`, rollback, error toast. CheckboxGroup: persisting `details.added` / `details.removed` exactly as the skill (item 3 of "Mental model") says.

---

## SSR, hydration, dev warnings, engines

### H1. Before hydration (slow client bundle, 2.5 s delay on every script): impressive (positive)
- A row checkbox ticked before hydration is reconciled into my **controlled** selection state ("1 selected", select-all mixed); text typed into the Combobox is kept; a library-mode Accordion item opened before hydration stays open. JS-free Drawer, Popover and Accordion work with JavaScript disabled in both engines.

### H2. Library dev warnings: none fired (positive)
- Across the whole suite in dev, Chromium logged nothing from the library; Firefox only the CSP2 hydration mismatches. I expected at least one warning (I was braced for "Drawer without Close" etc.), but I had followed the skill.

### H3. Firefox, intermittent: "Encountered a script tag while rendering React component" (unattributed)
- 1 in ~4 runs of "archive via menu, then `page.goto('/settings')`" in Firefox dev. Most likely React Router's revalidation racing the unload (it disappears when I wait for `networkidle`), not the library. Noted for completeness.

### H4. View transitions also animate in Firefox (positive / brief mismatch)
- The brief expected Firefox to degrade. Firefox here supports same-document view transitions: the archive row's `row-out` exit (`<ViewTransition exit="row-exit">` per row) and the Tabs slide ran in **both** Chromium and Firefox (checked via `getAnimations()` on `::view-transition-*`). Every library transition also cross-fades `root` for 250 ms (documented under "The transition prop"); I left it.

### H5. WebKit could not run (environment)
- `pnpm exec playwright install webkit` downloads, but launching fails: "Host system is missing dependencies to run browsers. Missing libraries: libgtk-4.so.1, libgraphene-1.0.so.0, libevent-2.1.so.7, libopus.so.0, libgstallocators-1.0.so.0 …". No sudo here, so WebKit is untested (including the Safari 27 Tab-order and `border-radius` contextmenu notes in the docs).

---

## Mistakes the skill did not prevent
1. Assuming `Popover.Trigger` keeps focus on open (L4).
2. Building the nav drawer in library mode first, then discovering it does nothing before hydration (D5). The skill says "without open props it needs no JavaScript" for Popover, not for Drawer.
3. Using a function `action` on `Form.Root` and expecting progressive enhancement (C2).
4. Expecting the Combobox's popup placement to be switchable off like Menu/Popover (`side={null}`) for CSP.
5. Not anticipating that a draggable link kills the Firefox mouse swipe (D2).

## Mistakes the skill did prevent
`onChange`/`onCheckedChange` habits (none written), `startTransition` around actions, forgetting `details.reject()` after catching, persisting `next` instead of `added/removed` in CheckboxGroup, Combobox Enter without `autoHighlight`, `onOpenChange` + `openChangeAction` on a controlled overlay, `whilePending="ignore"` on the bulk Archive button, Popups inside `<p>`.

---

## What was pleasant
- Action props + `details.reject()` make "optimistic, pending, roll back, toast" a 6-line pattern that was identical across Checkbox, Switch, Menu.Item, AlertDialog.Action and CheckboxGroup.
- Returning a router navigation promise from an action gives pending-until-rendered for free (C3).
- Platform-first parts mean real progressive enhancement: JS-free Drawer/Popover/Accordion, reconciliation of pre-hydration input.
- The docs are long but precise; the bundled Markdown plus the skill meant zero web lookups. Several notes (Chromium `:checked` + indeterminate, Playwright and Shift+F10, `details.event` not being an own property) are hard-won knowledge.
- `tsc` passed on the first try with ~600 lines of library usage; the types matched the docs everywhere I looked.

## How the skill felt
Dense and high-signal: 85 lines, and nearly every "Things agents get wrong" item applied to this app. It made me read pages before using components, which is right. Gaps: nothing on routers other than Next.js/RSC, nothing on strict CSP beyond naming `CSPProvider` (the SSR inline-style consequences are the biggest surprise of the run), and nothing on which overlays are JS-free (Drawer and Dialog are, Menu is not).

## Top 5 changes I'd want
1. **A no-inline-style SSR mode for strict CSP** (CSP1/CSP2): opt-outs on `Combobox.Popup`, `Menu.ContextTrigger`, `Drawer.Popup`, `Tabs`, `NumberField`, ideally one switch on `CSPProvider`, with the CSS to paste. And fix the CSP page's claim that blocked attributes stay in the DOM (false in Firefox, which turns into a hydration-mismatch error per page).
2. **A React Router (framework mode) guide**: fetcher + `Form.Root` (C1), navigation promises in actions (C3), `useTransitions`, revalidation timing and optimistic lists (C4), progressive enhancement without Server Functions (C2), nonce lifetime (C5).
3. **Drawer swipe from links and buttons** (D2, D3): handle native link drag in Firefox and touch capture on interactive children, or document both.
4. **A recipe for a JS-free navigation drawer that closes on client-side navigation** (D5), and the `inline-start` side in the starter stylesheet (D1).
5. **A way to get a Form submission's result in code** (C1), e.g. a settled callback, so toasts don't need an effect on router state.

## Components I didn't get to
Toggle, ToggleGroup, Toolbar (my list toolbar should have been one), Collapsible, NavigationMenu, Tooltip, HoverCard, Dialog (plain), Menubar, Select, MultiSelect, Slider, OTPField, Progress, Meter, Avatar.

---

## Verification (final run)
- `pnpm typecheck` (`react-router typegen && tsc`): pass. `pnpm build`: pass.
- `pnpm exec playwright test` (13 specs × Chromium, Firefox) against `pnpm dev` (:5173): **26/26 pass**; against `pnpm start` production (:3000): **26/26 pass**.
- Console across all specs: the only CSP violations are `style-src-attr` from server-rendered `style` attributes (133 per run in Chromium, 127 in Firefox; CSP1). No `script-src` / `style-src-elem` violations. Firefox dev adds the CSP2 hydration-mismatch errors (10 per run). Zero library dev warnings. WebKit: not runnable here (H5).
