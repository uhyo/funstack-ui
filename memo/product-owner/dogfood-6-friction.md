# FRICTION.md: building "Admin" on @funstack/ui 0.1.0-beta.3

Setup: Vite 8.4.0 (`create vite` react-ts template, which now ships TypeScript 7.0.2), React 19.3.1,
react-router 8.5.3 (declarative `<BrowserRouter>`), Playwright 1.65.1, axe-core via
`@axe-core/playwright`. Node 26.9.

Severity scale: **blocker** / **bug** (wrong library behaviour) / **docs** / **DX** / **nit**.

---

## Verification (final code)

| Check | Result |
| - | - |
| `tsc -b` (TS 7.0.2), `vite build` | pass (one 594 kB chunk-size warning) |
| `node e2e/run.mjs` — 25 keyboard+mouse scenarios incl. failure paths, mobile 390×844 pass | Chromium dev 25/25, Chromium preview 25/25, Firefox preview 25/25, Firefox dev 24/25 |
| Firefox flake | "menubar density radio" failed in 2 of 4 full Firefox runs (the Compact click left `data-density` unset), 0 of 9 isolated reruns; not attributed |
| axe-core (Chromium, every page with popups open, 18 states) | 0 violations after fixing my own contrast and the bell badge (Firefox skipped: Playwright 1.65.1) |
| Console, all four runs | no errors, no React warnings, no library dev warnings |
| WebKit | not runnable (missing system libraries, F13) |

## Findings

### F1. `NavigationMenu.Link` and `HoverCard.Trigger` crash with `render={<Link />}` from react-router — **bug** (near-blocker for SPA users)

- **Doing:** the NavigationMenu page's props table says, for `NavigationMenu.Link`'s `render`:
  "A router's link component: `render={<Link to="/" />}`". I did exactly that with react-router 8.5.3's
  `Link`, and the same on `HoverCard.Trigger` (a user mention linking to the profile).
- **Expected:** works, as `asChild`/`render` with a router Link does in Radix / Base UI.
- **Happened:** every page threw on the first re-render and the whole app went to the root error
  boundary:
  ```
  TypeError: Cannot read properties of null (reading 'addEventListener')
      at @funstack_ui_navigation-menu.js:148   (NavigationMenuLink's ref callback)
      at attachRef (render-element-*.js:227)
      at react-router.js:8671                  (react-router's mergeRefs)
      at safelyDetachRef (react-dom_client.js)
  ```
  and for the HoverCard:
  ```
  TypeError: Cannot read properties of null (reading 'tabIndex')
      at isFocusable (@funstack_ui_hover-card.js:395)
  ```
  plus 14 copies of the dev warning _"HoverCard.Trigger: a second HoverCard.Trigger mounted for the
  same popup"_, which is false (there is one Trigger; it is the same ref being re-attached).
- **Cause** (had to read compiled JS in `node_modules/.vite/deps`, logged as last resort #1):
  react-router's `Link` merges the forwarded ref with its own through a React-18-style `mergeRefs`
  that returns no cleanup and is a new function on every render, so React calls it with `null` on
  every re-render. The library's internal ref callbacks are React-19-cleanup-style and never expect
  `null` (`element.addEventListener(...)` with `element === null`). Calling a callback ref with
  `null` is still legal in React 19, and many third-party components do it.
- **Docs:** misled. The documented integration is exactly the one that crashes, and the skill says
  nothing. The stack trace points into react-router, which sends you the wrong way.
- **Workaround:** my own `AppLink` (`useHref` + `useLinkClickHandler`, renders a plain `<a ref={ref}>`),
  used as `render={<AppLink to="/users" />}` (`src/lib.tsx`). Note that `Drawer`'s recipe uses
  `<NavLink onClick>` directly as a child, which is fine because no library ref goes through it.
- **Scope** (`/probe?rrlink`, `e2e/probe27.mjs`): `Menu.Item render={<Link/>}` and
  `Tooltip.Trigger render={<Link/>}` are fine. `Popover.Trigger render={<Link/>}` (an odd choice,
  the library rightly warns that only a `<button>` is an invoker) crashes in JS-free mode with
  `TypeError: Cannot read properties of null (reading 'toggleAttribute')` in
  `use-popover-trigger`, and in library mode logs the same false "a second Popover.Trigger mounted"
  warning. So it's the shared trigger/link ref code, not one component.
- **Fix wanted:** guard every internal callback ref against `null` (or test `render={<Link/>}` with
  react-router, TanStack Router and Next's Link in CI).

### F2. `Collapsible.Root transition` is a no-op unless the Root is in library mode — **docs** (dev warning helped)

- **Doing:** `<Collapsible.Root transition={{ default: "fade" }}>` because the skill says
  "`transition` prop = `<ViewTransition>`. Parts that show committed state take it (… `Collapsible.Root`)".
- **Happened:** console error _"Collapsible.Root: `transition` has no effect in JS-free mode; the
  browser toggles the <details> outside any React transition. Animate `::details-content` with CSS
  instead."_ The message is excellent; the skill's list of `transition` parts doesn't mention the
  mode condition (the same is presumably true for Accordion.Item, Dialog/Popover/Drawer popups).
- **Workaround:** `defaultOpen={false}` to select library mode (guessed from the Dialog docs'
  "`defaultOpen={false}` selects library mode"; the Collapsible error message doesn't say how to opt in).

### F3. HoverCard.Popup inside a `<p>` — my mistake, the dev warning caught it — **nit**

The skill (item 19) warns about it and I still did it (a "reports to @Grace" mention inside the
profile header's `<p>`). The dev warning _"HoverCard.Popup: rendered inside a <p>. … render it as a
<span> (`render={<span />}`), or render the Popup after the <p>"_ is clear. In an SPA (no SSR) the
"hydration fails" reasoning doesn't apply, but React's own `<div> cannot be a descendant of <p>`
error does. Fixed by making the line a `<div>`.
### F4. `Combobox.Input` drops keystrokes — **bug**, caused by F9 (a closed Dialog's `transition`)

- **Doing:** Playwright typing "settings" into the command palette's `Combobox.Input`.
- **Expected:** "settings".
- **Happened:** characters vanished: `"sttings"`, `"settns"`, `"settin"`, `"settigs"`, `"setting"`, …
  at every key delay I tried (0 to 150 ms), in **Chromium and Firefox**, in dev and in the
  production build. A bare `Combobox.Root` on `/probe` (sync filtered list, no Dialog around it, no
  Suspense) dropped keys too, with and without `autoHighlight`, `defaultOpen`, or a controlled
  `inputValue`; a plain and a React-controlled `<input>` on the same page never did.
  ```
  control            0:ok 0:ok 20:ok 20:ok 50:ok 50:ok 80:ok 80:ok 120:ok 120:ok
  plain (Combobox)   0:s  0:se 20:ok 20:sttings 50:settins 50:ok 80:ok 80:setting 120:ok 120:settigs
  ```
- **Cause, found late:** the app shell renders the (closed) command palette with
  `<Dialog.Popup transition={{ default: "fade" }}>`. With it, every Combobox keystroke (which
  dispatches a transition) starts a document view transition (F9), and keystrokes that land while
  one is running are lost. Same page, same Combobox, 10 tries each (`e2e/probe26.mjs`, `?plainvt`
  switches the palette back to the plain class):
  ```
  chromium (type-map palette) ok ok ok ok ok ok ok ok ok ok
  chromium ?plainvt           ok settins ok ettigs seting ettigs seting ok setings settigs
  firefox  (type-map palette) ok ok ok ok ok ok ok ok ok ok
  firefox  ?plainvt           ok ettings ok ok ok ok ok ok ok settngs
  ```
  `NumberField.Input` also lost text typed within ~10 ms of a `+` click while the plain class was
  there, and never after.
- **Why it's still a library bug:** the trigger is one prop on a component that is not even open,
  on another part of the page, and the symptom (lost keystrokes in an unrelated text field) points
  nowhere near it. I spent more time on this than on anything else and first blamed the Combobox.
  The run that would have caught it, dev warnings, said nothing.
- **Workaround:** see F9 (type maps with `default: "none"`).

### F5. Selection state set from a Checkbox action lags behind the checkboxes while any save is pending — **DX**

- **Doing:** row selection in the users table: `<Checkbox checked={selected.has(id)} checkedChangeAction={(next) => setSelected(...)} />`
  and a "Suspend selected…" `Button` that reads `selected`.
- **Happened:** the boxes flip at once (optimistic), but `setSelected` runs inside the Checkbox's
  transition, which React holds while any other action is pending. Measured: "1 selected"
  appeared 347 ms after the click when idle and 596 ms after while a role save was in flight
  (`e2e/probe11.mjs`). My e2e test checked two rows and pressed "Suspend selected…": the
  AlertDialog said **"Suspend Ada Lovelace?"** (one user) while two boxes were ticked. A real user
  who ticks rows while a save runs and then hits a bulk action gets the wrong set.
- **Skill/docs:** item 3 ("A pending save holds every menu, tab and dialog") explains the
  mechanism, but nothing says that purely local UI state (selection) set from an action prop is
  also held. The Checkbox page's "select all" example happens to use `useOptimistic` for this,
  without saying why it matters for anything that reads the selection.
- **Workaround:** keep the selection in `useOptimistic(committed)` and set both in the action
  (`src/pages/Users.tsx`). Radix/React Aria `onCheckedChange` would just be an urgent `setState`.

### F6. `Menu.RadioItem` and `Menu.CheckboxItem` keep the menu open by default — **nit**

Documented (`closeOnActivate` defaults to `false`), APG-compatible, but differs from Radix (closes
on select). My "Developer > Always fail" and "View > Density" radios left the menu open; I only
noticed because the tests waited for the menu to close. Fine once known.

### F7. An error shown on blur moves the submit button between mousedown and mouseup — **nit** (my CSS)

Empty "Full name", then click "Save profile": the blur shows `Field.Error` above the button, the
button moves down, the mouseup lands elsewhere, and the click's target is the `<form>`: nothing is
submitted and no focus moves (`e2e/probe10.mjs` shows `click:FORM`, no `submit`/`invalid`). Not
the library's fault (any blur-validation does this), but `Field.Error` renders only while invalid,
so the docs' stylesheets invite the layout shift. Fixed by reserving the error line
(`.field { padding-bottom }`, error absolutely positioned). A Styling note in the Field page
would help.

### F8. Progress updates inside a long `Button` action stay frozen until it ends — **docs/DX**

- **Doing:** an "Export audit log" `Button` whose async `action` steps a `Progress` 0 → 100. Per the
  skill (item 2: "a `setState` after your own `await` is outside the transition, so wrap that one
  in `startTransition`") I wrapped each step in `startTransition`.
- **Happened:** the bar went straight from 0 to 100 at the end (values seen while polling
  `aria-valuenow` for 3.5 s: `0,100`). Every `startTransition` update is held until the Button's
  own action settles, the same mechanism as F5.
- **Skill:** item 2 gives the rule and its reverse trap for the *first* state, but the advice "wrap
  it in `startTransition`" is exactly wrong for progress-style intermediate updates.
- **Workaround:** `useOptimistic` for the "Preparing…" first state, plain (urgent) `setState` for
  the steps after each `await` (`src/pages/Settings.tsx`, `Usage`).

### F9. A plain-class `transition` on an always-mounted, closed Dialog makes every action in the app run a page-wide view transition that eats clicks and keystrokes — **bug** (the worst finding)

- **Doing:** the command palette (`Dialog.Root open={…}` in the app shell) had
  `<Dialog.Popup transition={{ default: "fade" }}>`, the form the skill and the Transitions page
  suggest (`transition="fade"`).
- **Happened:** while the palette was **closed**, any unrelated action anywhere (a Slider click on
  Settings, a Toggle) started `document.startViewTransition()`: two of them per Slider click
  (change + commit), ~330 ms each. During them `document.elementFromPoint` over the page returns
  `<html>` and real clicks are swallowed in Chromium and Firefox; my "drag the slider" and "click
  the track" tests failed silently until I found it (`e2e/probe19.mjs`). Minimal repro on
  `/probe?vtdialog` (`src/pages/Probe.tsx`, `e2e/probe20.mjs`): one closed `Dialog` with
  `transition={{ default: "fade" }}` and an unrelated `Toggle` → 1 view transition per toggle; with
  no dialog → 0; with a type map `{ "fsui-dialog-open": "fade", "fsui-dialog-close": "fade", default: "none" }` → 0.
  The same happens for an open `Accordion.Item transition` whose panel holds a Slider (arguably
  React's "update" semantics, but the effect is the same: every step cross-fades the page and blocks input).
- **Keystrokes too:** the same view transitions are what made the Combobox lose typed characters (F4).
- **Docs:** the Transitions page warns about the cost on *mount or reveal* and mentions
  `::view-transition { pointer-events: none; }` "in Firefox"; it does not say that a closed popup
  boundary animates on other components' commits, and Chromium blocks clicks too.
- **The documented CSS doesn't fix the clicks:** with `::view-transition { pointer-events: none; }`
  (computed style confirmed), `elementFromPoint` over a button during the transition returns the
  root `<div>`, not the button, in both Chromium and Firefox (`e2e/probe22.mjs`:
  `BUTTON,BUTTON,BUTTON,HTML,DIV,DIV,…`). So a click during any view transition reaches the app
  root, not the control. Combined with F5 (transitions held by pending saves commit later), an
  `Accordion.Item`'s own open animation can start at an arbitrary later moment and swallow a drag
  (my slider test flaked this way after opening two sections while saves were pending).
- **Workaround:** type maps with `default: "none"` everywhere (`src/vt.ts`), and keep `transition`
  off containers whose content holds live controls. I kept `::view-transition { pointer-events: none; }`
  anyway.

### F10. Three Escapes to leave the command palette — **nit**

Combobox in a Dialog: Escape 1 closes the listbox, Escape 2 clears the text (APG combobox), Escape 3
closes the dialog. Correct per APG and "one Escape closes one layer", but for a palette users expect
1. No prop to skip the "clear" step; I left it.

### F11. The context menu in a table row works well, with one setup caveat — **nit/docs (positive)**

`<Menu.ContextTrigger render={<tr />}>` with the Popup inside the last `<td>` (as the Context
menu page says) worked first time: right-click opens at the pointer, Shift+F10 on a focused link
in the row opens it in Chromium, Escape closes, and focus goes to the first item. Shift+F10 in
headless Firefox opened nothing; I could not tell whether Playwright's Firefox sends a
`contextmenu` event for it, so I'm not counting it.

A false lead worth noting: at 390 px the row menu rendered off-screen to the right, without
flipping. The cause was my own `.sr-only` span escaping the `overflow-x: auto` table wrapper, which
made the layout viewport 608 px wide under Chromium's mobile emulation, so the anchor fallback
thought the menu fit. Fixed with `position: relative` on the wrapper. Not the library's fault.

### F12. Tooltip on top of another trigger: `render={<Popover.Trigger />}` just works — **positive**

`<Tooltip.Trigger render={<Popover.Trigger … />}>` (and the same with `Drawer.Trigger` and a plain
`<button onClick>`) gave a bell button that opens a popover and is named by its tooltip
(`aria-labelledby`). The Tooltip page only shows Toggle/ToggleGroup.Item as the `render`; one line
saying that any library trigger composes this way would have saved me a guess.

### F13. Environment: WebKit not runnable here; axe skipped in Firefox — **n/a**

- `webkit.launch()` fails: *"Host system is missing dependencies to run browsers. Missing
  libraries: libgtk-4.so.1, libgraphene-1.0.so.0, libevent-2.1.so.7, libopus.so.0, …"*. No root
  to install them, so WebKit/Safari is untested.
- Playwright is 1.65.1, so per the brief axe-core runs in Chromium only (Firefox skipped on
  1.65.x).
- Once during the first broken runs (before the F9 workaround) Chromium logged
  `[warning] A flushSync update cancelled a View Transition because it was called while the View
  Transition was still preparing` and an uncaught `[pageerror] Transition was aborted because of
  invalid state. Viewport size changed` (during the mobile-viewport step). Neither came back after
  I replaced the plain-class `transition`s, so I couldn't attribute it; it suggests a
  `ViewTransition.finished`/`ready` promise somewhere has no rejection handler.

### F14. Docs volume — **DX**

The bundled Markdown docs are 1.2 MB (Combobox 74 KB, Field 60 KB, Menu 52 KB, Dialog 50 KB). They
are precise, and the "Anatomy first, then Props" layout is right, but an agent (or a person) can't
read them whole. What worked: the skill, then each page's Anatomy code block, then the Props table
of the part I was writing (`awk '/^## Props/'`). The skill's component index is the most useful
page in the package. A per-component "gotchas" block of 5 lines at the top of each page would
help more than another paragraph.

### Mistakes the skill did not prevent (mine)

- F3 (`HoverCard.Popup` in a `<p>`): the skill does warn about it; I still did it. The dev warning caught it.
- `className` on `MultiSelect.Root`, which renders no element: `tsc` caught it at once
  (`Property 'className' does not exist on type 'IntrinsicAttributes & MultiSelectRootProps'`). Good typing.
- `NumberField.Label` + `name` inside a `Field.Root`: the Field page's recipe uses `Field.Label` and
  no `name`; the skill's index doesn't say. Nothing warned (it worked, with two labels' worth of markup).
- Typing my own `render`-forwarding helper: `trigger?: ReactElement` is rejected by `render`
  (`Type 'ReactElement<unknown>' is not assignable to type 'RenderProp<…ButtonHTMLAttributes…>'`);
  `ReactElement<Partial<ComponentProps<"button">>>` works. Fair, but a `TriggerElement` type
  export would help wrappers.
- F8: I followed the skill's "wrap a `setState` after `await` in `startTransition`" literally for a
  progress bar.

## What was pleasant

- **`details.reject()`** is the best API in the library. Every save in the console (role,
  plan, permissions, flags, team, retention, row menu items, alert dialog) is "try, toast, reject",
  and the control rolls back with no Error Boundary and no state of my own. Menus and the
  AlertDialog stay open on a rejected action without extra code.
- **The `errors` / `error` split on `Form.Root`.** Field errors focus the field and block resubmitting
  the same value; the 503 goes to `<Form.Error>` and the same values can be retried. Native
  messages ("Value must be less than or equal to 500.") come for free, also for the NumberField's
  hidden number input.
- **Native elements everywhere.** Select is a real `<select>` (`base-select` picker in Chromium,
  native in Firefox), Checkbox/Switch/Radio are real inputs, Accordion/Collapsible are `<details>`,
  Dialogs are `<dialog>`, popups use the Popover API and anchor positioning. Keyboard and AT
  behaviour was right in both engines without me doing anything; axe-core is clean on every page
  with every popup open (Chromium).
- **Pending UI in CSS only.** `data-pending` on the thing that was pressed (menu item, switch, select,
  Popover.Close, AlertDialog.Action, Form, OTP root) and `({ pending }) => …` children covered every
  "Saving…" label; I wrote no `isLoading` state.
- **Toasts:** `toast()` from anywhere, `type`, `priority: "high"`, an Undo action with its own
  pending state, F8 to focus, `+N more` queue. The Undo flipping a controlled Switch back worked first time.
- **Composition:** Tooltip over a Popover/Drawer trigger, ToggleGroup items with tooltips inside a
  Toolbar (one Tab stop, arrows cross separators and reach the Menu trigger, Toggle and Button).
- **The context menu on a `<tr>`** (F11) and the **Drawer navigation recipe** (`NavLink onClick` →
  `dialog.close()`) both worked exactly as documented.
- **Dev warnings** are specific and actionable (F2, F3), and in the final build the console is
  clean in both engines, dev and production.
- TypeScript 7.0 (the new `create vite` default) had no trouble with the declarations.

## How the skill felt

Dense, accurate and worth reading first; it is a list of the 22 traps an agent falls into, and
most of them are real (without it I'd have hit 4, 5, 8, 13 and 20; I hit 19 anyway). Its weakness is that it
teaches rules, not consequences: item 3 ("a pending save holds every menu, tab and dialog") is the
key to F5 and F8, but I only understood what it means for my own state after measuring it. Item 2
reads like a recipe and is wrong for intermediate progress (F8). The `transition` bullet presents
`transition` as a free nicety on popups and panels, with nothing about type maps, which is how I
walked into F9/F4. The one integration it is silent on (router `Link` as `render`) is the one that
crashed (F1). The component index is the most useful page in the package; I kept it open all day.

## Top 5 changes I'd want

1. **F9/F4:** a closed popup's `transition` must not start view transitions for unrelated commits
   (or the prop should default to animating only its own `fsui-*` types). At minimum, warn in
   development when a plain class is used, and fix the docs' claim that
   `::view-transition { pointer-events: none }` keeps clicks working.
2. **F1:** guard every internal callback ref against `null`, and test `render={<Link />}` with
   react-router (and TanStack Router / Next.js `Link`) in CI, since that is the documented pattern.
3. **F5/F8:** a short "Local UI state and long actions" section in the skill and the Action props
   page: selection/progress set from an action is held by every other pending action; use
   `useOptimistic` for what must show now and urgent `setState` for progress. Or offer an urgent
   change callback (`onCheckedChange` as a fact) for purely local state.
4. **Transitions docs:** make the type-map form (`{ "fsui-dialog-open": …, default: "none" }`) the
   first example everywhere, say when a container `transition` (Accordion.Item, Tabs.Panel) will
   cross-fade on every inner action, and say how to opt a Collapsible into library mode in its
   dev warning (F2).
5. **Docs size:** a 5-line "gotchas" header per component page, and a router-integration page
   (react-router `Link`/`NavLink`, `useNavigate` in actions, `useSearchParams` for Tabs) for the
   most common setup.

## Verdict

Not yet for production: the library's own behaviour is careful and accessible, but one innocent
`transition` prop silently broke typing and clicking app-wide (F9/F4) and the documented
react-router `Link` integration crashed (F1); with those two fixed (and F5/F8 documented) I would
ship an internal admin console on it.
