# FUNSTACK UI 0.1.0-beta.0 dogfood: "Studio" on Next.js 16.4.6 — friction log

Setup: `create-next-app@latest` (Next.js 16.4.6, Turbopack, App Router, `cacheComponents: true`
by default), `react@19.3.0`, `@funstack/ui@0.1.0-beta.0` from npm, skill installed with
`SKILL_INSTALL_PATH=.claude/skills pnpm dlx --package @funstack/ui funstack-ui-skill-installer`.
Browsers: Playwright 1.65.1, Chromium 159.0.8154.6, Firefox 159.0. WebKit could not launch.

Severity: **blocker** / **bug** / **docs** / **DX** / **nit**.

---

## F-01 React version: the peer range is satisfied on paper, but App Router runs a canary (nit)

- Doing: checking whether Next.js meets `react >=19.3.0`.
- Found: `create-next-app` installs `react@19.3.0` / `react-dom@19.3.0` (peer satisfied, no pnpm
  warning). But the App Router does not use them: it runs its vendored
  `next/dist/compiled/react` = `19.3.0-canary-278794d7-20261002`. By semver a `19.3.0-canary-…`
  is _lower_ than `19.3.0`, so strictly the code that actually runs is outside the peer range.
  In practice it is newer than 19.3.0 and everything worked.
- Docs: `getting-started.md` says "React 19.3 or later"; nothing about Next.js at all (no Next
  page, no note that App Router ignores the installed React). Server-components.md mentions Next
  only in passing ("Next.js App Router and Waku also boot a client runtime").
- Workaround: none needed. Would be good to state "Next.js 16.x App Router: works; it uses its
  own React canary".

## F-02 Skill installer via `dlx` downloads a second copy of the package (nit)

- Doing: installing the skill as the README says (`pnpm dlx --package @funstack/ui
  funstack-ui-skill-installer`).
- Found: it works, but it resolves `@funstack/ui@latest` again into the dlx cache (with its own
  `react@19.3.1`), and installs the skill _from that copy_, not from the version in my
  `node_modules`. If `latest` moves ahead of my lockfile, the skill would describe a different
  version than the bundled docs it points to (the skill itself says "trust the bundled docs (they
  match the installed version)").
- Expected: `pnpm exec funstack-ui-skill-installer` (the bin is already installed locally) as the
  first suggestion after `npm install`.
- Workaround: none needed today (both are beta.0).

## F-03 Element-form `render` from a Server Component: wrong SSR HTML and a hydration mismatch under `next dev` (bug)

- Doing: a formatting toolbar written as a Server Component:
  `<Tooltip.Trigger render={<ToggleGroup.Item value="bold" className="tool" />}>`, and
  `<Tooltip.Trigger render={<Toggle defaultPressed={…} pressedChangeAction={serverFn} />}>`.
- Expected: same HTML in SSR and on the client (the skill says "render={<MyButton />}", and
  `concepts/server-components.md` says "A Server Component can render every FUNSTACK UI part
  directly").
- Happened (dev server only): the server HTML is a bare `<button aria-labelledby="…">` with no
  `type`, `class`, `aria-pressed`, `data-pressed`, `data-orientation`; the client renders the
  real ToggleGroup.Item. React logs
  `A tree hydrated but some attributes of the server rendered HTML didn't match the client
  properties. This won't be patched up.` with the diff `+ type="button" - type={null}`,
  `+ className="tool" - className={null}`, `+ aria-pressed={true} - aria-pressed={null}` …
  Because React does not patch attributes, the buttons stay unstyled and without
  `aria-pressed` until they re-render.
- Repro (`src/app/lab2/page.tsx`): in a Server Component under `<Suspense>` + `await
  connection()`, render one `Tooltip.Trigger render={<ToggleGroup.Item/>}` inside a
  `ToggleGroup.Root`, then another `Tooltip.Trigger render={<Toggle/>}` after it. The _second_
  one is rendered as the default `<button>` in SSR. With the whole toolbar, every one of them is.
  A static page (`/lab`) and the production build (`next start`) are fine.
- Cause (read the compiled JS, last resort: `dist/internal/render-element.mjs`):
  `renderElement` does `if (isValidElement(render)) cloneElement(...) else
  createElement(defaultElement, …)`. In the dev Flight stream an element prop whose chunk is
  still blocked (dev debug info: owner/stack references) arrives as a **lazy wrapper**
  (`$$typeof: react.lazy`), which `isValidElement` rejects, so the part silently drops the
  `render` element and renders its default. On the client the chunk has resolved, so it is a
  real element.
- Docs/skill: silent. No dev warning from the library either (it could warn when `render` is
  neither an element, a function nor `undefined`).
- Workaround: made `FormatToolbar` a Client Component (`"use client"`); it still passes the
  Server Functions directly to the action props.

## F-04 Composing Tooltip with Toggle / ToggleGroup.Item is not documented (docs)

- Doing: a tooltip on each toolbar toggle (Radix: `<Tooltip.Trigger asChild><Toggle/>`).
- Docs: the Tooltip page's toolbar example uses plain `Tooltip.Trigger` buttons, not Toggles;
  `concepts/render.md` shows only design-system buttons and a function render. The only
  part-into-part composition I found is `<Dialog.Trigger render={<Menu.Item closeOnActivate={false} />}>`
  in a bullet of the Menu page. I guessed `<Tooltip.Trigger render={<ToggleGroup.Item value="bold" />}>`,
  and it does work on the client (roving focus, `aria-pressed`, `aria-labelledby` from
  `provides="name"` all merge correctly).
- Want: one sentence on the Tooltip page: "a Toggle or ToggleGroup.Item as the Trigger:
  `render={<ToggleGroup.Item value="bold" />}`", and which part owns which props in that case.

## F-05 Menu has no story for keyboard shortcuts (docs)

- Doing: showing "Ctrl+S" etc. in menu items (Radix has no part either, but Base UI/React Aria
  docs show a `Keyboard` slot / `aria-keyshortcuts` pattern).
- Docs: `menu.md` and `menubar.md` never mention shortcuts, `aria-keyshortcuts`, or that the
  shortcut text becomes part of the item's accessible name and typeahead text.
- What I did: `<kbd aria-hidden="true">Ctrl+S</kbd>` inside the item plus
  `aria-keyshortcuts="Control+S"` on the item (it passes through), and my own `keydown` listener
  for the shortcuts. Typeahead still matches the item because the text starts with the label.
- Want: a "Shortcuts" recipe: hide the hint from the name, `aria-keyshortcuts`, `label` for
  typeahead, and "the library does not bind shortcuts".

## F-06 Uncontrolled `Menu.CheckboxItem` state is lost on close; the skill does not say so (docs)

- The Menu page has a callout ("Uncontrolled state lives with the items … Control them, or give
  the Popup `keepMounted`"). The skill's Menu line does not, and the Menubar example on the
  Menubar page uses controlled state without saying why. It is the kind of thing an agent gets
  wrong: `defaultChecked` + a save looks right and silently reverts at the next open, unless
  (as here) the server re-renders the page with the saved value.

## F-07 Slider: a `number[]` parameter in my Server Function gives a misleading overload error (DX)

- `valueCommitAction={saveSizeFilter}` with `saveSizeFilter(next: number[])` and
  `defaultValue={[10, 400]}`:
  `Type '(next: number) => void' is not assignable to type 'ChangeAction<SliderValue,
  SliderValueChangeDetails>'` on the _other_ prop (`valueChangeAction`) and
  `Argument of type 'number' is not assignable to parameter of type
  'SetStateAction<readonly number[]>'`. The real problem is `number[]` vs `readonly number[]`
  in the commit action; TypeScript fell through to the single-thumb overload and reported every
  prop against it. Changing the parameter to `readonly number[]` fixed all three errors.
- Want: the docs' "Several thumbs" bullet to say the value type is `readonly number[]` (so a
  Server Function must accept `readonly number[]`).

## F-08 Server Functions cannot be called during the server render (Next.js, docs gap)

- Doing: a Tabs panel whose content `use()`s a promise from a Server Function (`getVersion`), as
  the docs' Suspense examples do with a client `fetch`.
- Happened: `Error: Server Functions cannot be called during initial render. This would create a
  fetch waterfall.` (Next.js) for the initially selected panel, which renders during SSR.
- Docs: the library's examples use client-side fake APIs, so nothing warns about this. Not a
  library bug, but a Next-specific note ("the first panel's data comes from the Server
  Component; later panels may load through a Server Function") would help.
- Workaround: the Server Component passes the first panel's body as a promise prop; other
  panels call the Server Function when their tab is chosen.

## F-09 Server Functions as data loaders in client render: Router warnings and lost transition types (docs, Next-specific)

- Doing: on the client, `use(getProfile(id))` (HoverCard content) and `use(getVersion(id))`
  (Tabs panels), with the promise cached per id, i.e. a Server Function standing in for the
  docs' `fetch`.
- Happened: `Cannot update a component (Router) while rendering a different component
  (ProfileCard)` and the same for `VersionBody` (calling a Next Server Function dispatches into
  the router). Worse, the Tabs view transition then ran with **no types** (`types: []`
  recorded on `document.startViewTransition`), so my
  `transition={{ "fsui-tabs-next": "slide-left", …, default: "none" }}` map fell through to
  `none` and the panels did not slide. After switching the reads to a Route Handler
  (`fetch("/api/data?…")`) the same click recorded `["fsui-tabs","fsui-tabs-next"]` and slid.
- Docs: nothing (the examples use client fake APIs). One line in `concepts/server-components.md`
  would do: "Load data that a part renders on demand with `fetch` (or a promise passed from the
  Server Component); in Next.js a Server Function is for writes."

## F-10 The library calls `flushSync`, which cancels a menu's view transition (bug; docs contradict the code)

- Doing: File > Export as > PDF by keyboard, with `transition="menu-pop"` on the menus.
- Happened (Chromium, dev, every run): `A flushSync update cancelled a View Transition because
  it was called while the View Transition was still preparing. To preserve the synchronous
  semantics, React had to skip the View Transition.` The top-level menu's close does not
  animate.
- Cause (compiled JS, last resort: `dist/internal/overlay/use-resolved-placement.mjs`): the
  resolved placement of a popup is written with `flushSync(() => setResolved(next))`. A submenu
  defaults to the logical `side="inline-end"`, which the docs say "costs one render on show and
  one on hide" — that hide render is the `flushSync`, and it lands inside the activation's view
  transition.
- Docs contradiction: `concepts/transitions.md`, "Rules the library follows for you": "It never
  calls `document.startViewTransition` and never uses `flushSync`."
- Workaround: `side="right"` (physical) on the submenu `Menu.Popup`; the warning disappeared in
  repeated runs. Fine for an LTR-only app, wrong for RTL.

## F-11 `Button action` has no urgent "before the action" moment; a progress UI's first state never paints (docs)

- Doing: an upload button: `setPhase("preparing")`, `await sleep()`, then chunk progress, all in
  `<Button action>`.
- Happened: the indeterminate "preparing" phase never showed (Playwright saw the Progress mount
  directly at `aria-valuenow="0"`). The `setPhase` in the action's synchronous prefix is a
  transition update, held until the whole action settles; only the writes after an `await` are
  urgent.
- Docs: the Progress page's example explains exactly this, but its fix is "reset before the
  action, outside it" in a plain `onClick` + `useTransition`. With the library `Button` there is
  no such place (`onClick` is owned and not in the props type). The skill's item 2 covers "a
  setState after your own await", not "a setState before your first await is held".
- Workaround: `useOptimistic(phase, (cur) => cur === "sending" ? cur : "preparing")` and
  `startPreparing(null)` in the sync prefix. Works in both engines, but it took a while.
- Want: either a recipe on the Button page ("progress inside a Button action: useOptimistic for
  the first state"), or a skill line.

## F-12 Passing Server Functions directly + Next's serial action queue = menus that wait (DX)

- Measured (Chromium dev, `e2e/concurrency.mjs`):
  - Click "Track changes" (a Toggle with a Server Function, 300–1000 ms), then click "View" at
    once: the View trigger gets `data-open` immediately, but the menu appears **1350 ms** later,
    exactly when the toggle's save settles.
  - Five quick clicks on Italic / Underline: optimistic state is right at once, and the final
    state is right on the server, but the ToggleGroup is `data-pending` for **3.7 s**: Next.js
    runs Server Functions one at a time, so five ~700 ms saves are queued back to back.
- Docs/skill: the holding is documented (skill item 3: "A pending save holds every menu, tab and
  dialog in the app … for a background save write `valueChangeAction={(v) => { void save(v); }}`").
  But that advice cannot be combined with the headline feature ("Server Functions pass
  directly"): a Server Function passed directly is always awaited. Neither the README, the skill
  nor `concepts/server-components.md` connects the two, and Next's serial queue makes it much
  more visible than the docs' fake APIs.
- Want: a "Server Functions in practice" note: pass directly when the UI should wait (a
  checkbox in a settings menu); wrap `(v) => { void serverFn(v); }` for toolbars and frequent
  toggles; Next.js serialises calls.

## F-13 A thrown Server Function error is redacted in a production Next build (docs)

- With a Server Function passed directly, the docs say "A Server Function refuses a change by
  throwing (the nearest Error Boundary)". In `next start` the boundary receives
  `Minified React error #441` (the Flight "error omitted in production" message), so the user
  sees that text; in dev they see my message. Both engines.
- Docs: a sentence that production frameworks redact the message, and that a user-facing
  failure needs a client wrapper that returns/rejects with your own text
  (`details.reject()`), would save a surprise at deploy time.

## F-14 Slider PageUp/PageDown on a multi-thumb slider is not "± 10 % of the range" (nit)

- Two thumbs `min=0 max=500 step=10`, lower thumb at 40. Upper thumb: End (500) then PageDown
  gives **460**, not 450: the native input's range is the neighbour-limited `[50, 500]`, and
  10 % of 450 snapped to the step is 40. Reasonable behaviour, but the keyboard table says
  "± 10 % of the range."

## F-15 `toast.promise` + `Dialog.Form`: works, but the composition is mine to discover (docs)

- Want: Share dialog, Server Function, `toast.promise` for the result, dialog open on failure.
- Gotchas: `toast.promise` with an `error` option **resolves** on failure (documented in the
  table), so a `Dialog.Form` action that just returns it would close the dialog on a failure;
  and my Server Function returns `{ ok: false, error }` (thrown errors are redacted, F-13), so
  `toast.promise` sees a fulfilment. Solution: inside a `useActionState` action, turn a failed
  result into a rejection for the toast, capture `errors`/`error`, and return them to
  `Dialog.Form render={<Form.Root errors error />}` so the dialog stays open, the field error is
  focused, and `Form.Error` shows the form-level message.
- Pleasant once there: field error ("Only one person can become the owner") and form-level
  error ("The sharing service is unavailable") behaved exactly as the Field page says, the toast
  region moved into the modal dialog so the toasts were visible above the backdrop, Escape on the
  MultiSelect listbox closed only the listbox, and a reopen started clean.
- Want: one example combining them (it is the most common "save in a dialog" shape).
- Also noted (nit): the success close's view transition carries
  `["fsui-dialog","fsui-dialog-close","fsui-multi-select","fsui-multi-select-deselect","fsui-select"]`:
  the form reset's MultiSelect/Select dispatches join the dialog's close transition.

## F-16 WebKit could not be tested (environment)

- `pnpm exec playwright install webkit` printed "Host system is missing dependencies to run
  browsers" (libgtk-4.so.1, libgraphene-1.0.so.0, libevent-2.1.so.7, gstreamer libs, …) and
  `webkit.launch()` failed. `--with-deps` needs root. Logged and skipped; the docs' Safari notes
  (WebKit bug 302008 for popovers with fallbacks inside a dialog, relevant to the MultiSelect in
  the Share dialog) are therefore unverified here.

## F-17 Next.js defaults that bit, not the library (nit, for context)

- `create-next-app` now enables `cacheComponents: true`: reading the module-level fake store
  needs `await connection()` inside a `<Suspense>`; a `GET` Route Handler with no request access
  (`/api/reset`) was prerendered as static at build time until it awaited `connection()`.
- `next dev` rewrites `AGENTS.md` with Next's agent rules ("This is NOT the Next.js you know").
  The two skills did not conflict.

---

## Mistakes I made that the skill did not prevent

1. Element-form `render` with library parts in a Server Component (F-03): nothing says it is
   different from a Client Component, and it only breaks under `next dev`.
2. A Server Function called during render for `use()` (F-08, F-09).
3. A `setState` in a Button action's synchronous prefix for a progress UI (F-11).
4. Passing Server Functions directly to toolbar toggles, which then hold every menu (F-12). The
   skill warns about holding, but the README pushes the direct pattern.
5. `defaultChecked` on a `Menu.CheckboxItem` with a save (F-06). It only works here because the
   Server Function calls `refresh()` and the item remounts with the new server value.

The skill did prevent: `onClick`/`onCheckedChange` habits, wrapping actions in
`startTransition`, `asChild`, persisting `next` instead of `details.added/removed` (I persisted
the delta on the server), the Popup-inside-`<p>` trap, `useActionState` outside the Dialog
Popup, `whilePending="ignore"` on the reorder Buttons, and a catch-without-reject.

## What was pleasant

- **Server Functions directly on action props** worked on every component I tried:
  `Menu.CheckboxItem`, `Menu.RadioGroup`, `ToggleGroup` (multiple and `exclusive`), `Toggle`,
  `Collapsible`, `Select`, `Slider valueCommitAction`, and bound ones on `Button` and
  `Menu.Item`. The server logs show clean `details`: `{"reason":"activate","added":["italic"],"removed":[]}`,
  `{"reason":"activate","thumb":0,"valid":true}`.
- `refresh()` in the Server Function plus a **controlled** `checked` from the Server Component:
  no flicker back to the old value between the optimistic flip and the refreshed props (sampled
  every 50 ms).
- The Menubar keyboard model (Arrow keys between menus, into a submenu, Home/End, Escape returns
  focus) was flawless in Chromium and Firefox, with no tuning.
- An Error Boundary **inside** a `Menu.Popup` shows a failed checkbox save inside the open menu
  and rolls the check back. Next's `catchError` works as that boundary.
- View transitions with types worked in **Chromium 159 and Firefox 159**: Tabs
  (`fsui-tabs-next` slide), Dialog open/close, Collapsible open/close, and my own named
  `<ViewTransition>` rows for a server-driven reorder.
- NavigationMenu library mode did exactly what the page says: trigger `data-pending`, panel
  hidden until the suspended list arrived, a `next/link` via `render` closed the panel, and the
  log shows `openChangeAction(false, activate)`.
- Avatar: `idle` / `loading` / `loaded` / `error` were right for a no-src user, a 1.5 s image,
  a normal image and a 404.
- OTPField: wrong code → resolve with a message, clear, retype → a Next `redirect()` from the
  Server Function navigated from inside `completeAction`.
- `Meter.Root` with function props in a Server Component; `getAriaValueText` ran on the
  server ("4.1 GB, getting full").
- The bundled Markdown docs are precise and complete; almost every question had an exact answer
  in a props table or a "How it works" section. No hydration warnings and no library dev
  warnings in the final app, in either engine, dev or prod.

## How the skill felt

Short, dense and accurate: items 2–4 (no `startTransition`, pending holds everything, caught
error = success) are exactly the traps of this API, and the component index made picking parts
fast. It treats the library in isolation, though: it says nothing about Next.js or Server
Components beyond item 17/20, and the gaps I hit were all at that seam (F-03, F-08/09, F-12,
F-13). The pointer to `node_modules/@funstack/ui/dist/docs/<route>.md` is the best part: I
never needed the website.

## Top 5 changes I'd want

1. **F-03**: accept a lazy-wrapped `render` element from a Server Component (or at least warn in
   development) instead of silently rendering the default element.
2. **F-10**: no `flushSync` for the placement write while a library view transition is
   preparing (or fix the "never uses `flushSync`" rule in the docs).
3. **A Next.js page**: App Router's React canary (F-01), Server Functions are serial and hold
   every transition (F-12), redacted errors in production (F-13), no Server Functions in render
   (F-08/09), toasts from Server Function results (F-15).
4. **F-11**: a documented way to show the first state of a long `Button` action (progress,
   "preparing"), e.g. a recipe with `useOptimistic`.
5. **Recipes**: Tooltip on a Toggle / ToggleGroup.Item (F-04), menu keyboard shortcuts
   (F-05), `toast.promise` + `Dialog.Form` (F-15).

## Components I didn't get to

Accordion, AlertDialog, Drawer, Popover, Combobox, CheckboxGroup, Checkbox, Switch, RadioGroup
(the standalone one), NumberField, TextField, `Menu.ContextTrigger`, `CSPProvider`. Used only
lightly: Separator (inside the OTP field), Field/Form (Share dialog and sign-in).

## Verification

- `pnpm exec tsc --noEmit`: pass. `pnpm build` (Next 16.4.6, Turbopack): pass.
- `node e2e/studio.mjs` (16 scenarios per engine), dev server (`next dev`) and production
  (`next start`): **Chromium 159: 16/16 dev, 16/16 prod. Firefox 159: 16/16 dev, 16/16 prod.
  WebKit: not runnable** (F-16).
- Console in the final runs: only the intended ones (a deliberate 404 avatar, the forced 500 of
  the failure test and the boundary's log of it, Firefox's dev-only "microtasks were
  reordered" warning). No hydration warnings, no FUNSTACK dev warnings.
- `node e2e/concurrency.mjs`: F-12 numbers.
- Screenshots: `screenshots/` (`dev-*`, `prod-*`, `smoke-*`).
