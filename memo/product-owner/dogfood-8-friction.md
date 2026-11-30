# Pressroom: friction log for `@funstack/ui` 0.1.0-beta.5

Stack: React Router 8.5.3 framework mode, SPA (`ssr: false`), React 19.3.1, Vite 8.4, TypeScript 5.9.
Playwright 1.65.1 (Chromium, Firefox, WebKit builds 1255 / 1572 / 2388), axe-core via `@axe-core/playwright`.

Fake API: `app/lib/api.ts` (500–1500 ms, 10 % failures; `?fail=always|never|random`, `?latency=1500`,
the Developer menu, or `window.__pressroom.setApiConfig`). Every control saves through an awaited
action prop with `details.reject()` rollback (`app/lib/autosave.ts`).

Severity scale: blocker / bug / docs / DX / nit. "Docs" means the docs say something wrong or
miss something I needed; "bug" is wrong library behaviour.

## Findings

(Filled in as I go; numbered in the order found.)

### 1. Docs recipe "AlertDialog opened from a menu" waits for every pending save — docs (high)

- **Doing:** row Menu → "Delete…" → controlled `AlertDialog`, exactly as
  `components/alert-dialog.md` → Recipes → "Controlled, opened from a menu":
  `<Menu.Item action={() => setConfirming(true)}>Delete…</Menu.Item>`.
- **Expected:** the confirm opens on click, as in Radix/Base UI (an `onSelect` that sets state).
- **Happened:** with another row's Publish save pending (1.5 s), the menu closed and nothing showed
  until the save settled. Measured input → dialog open: idle 123–131 ms, **save pending 1514–1517 ms
  (Chromium), 1514–1526 ms (Firefox)**. The `setConfirming(true)` runs in the item's transition, so
  React holds it.
- **Docs:** the skill (item 3) and `concepts/action-props.md#urgent-open` say to open your own
  overlay with an urgent `setOpen(true)` — but the AlertDialog recipe does the opposite, and no
  page says how to make an urgent update from a `Menu.Item` (it has no `onClick` in its props).
- **Workaround:** no `action`; put the handler on the render element:
  `<Menu.Item render={<button onClick={() => setConfirming(article)} />}>Delete…</Menu.Item>`
  (`app/routes/articles.tsx`). Opens in 134–141 ms with a save pending; focus lands on Cancel and
  returns to the row's ⋯ button on Escape, in both engines. Same fix for File → "Command palette…"
  (1546 ms → 84 ms) and `Menu.Item render={<Link to=…/>}` for navigation items.
- **Ask:** fix the recipe, and say in `menu.md` that an item that opens something must not set
  state in `action` (or give `Menu.Item` a documented urgent hook).

### 2. Command palette: picking a command does nothing visible for the length of any pending save — DX (high)

- **Doing:** palette = controlled Dialog + Combobox, per `components/combobox.md` → "A command
  palette". Background save pending (1.5 s), Ctrl+K, type "go to settings", Enter.
- **Expected:** the palette closes and the app navigates at once (cmdk, Raycast-style).
- **Happened:** opening (36–41 ms) and the results list (31–38 ms) are fast, as the docs promise.
  But Enter → dialog closed + navigated took **1474–1489 ms (Chromium), 1436–1473 ms (Firefox)**;
  idle 77–103 ms. The recipe's `startTransition(() => setOpen(false))` (and my first version,
  `setOpen(false)` in the action's synchronous part) and `navigate()` are transition updates.
- **Docs:** predicted ("Picking an option is held while another save is pending"), but the recipe
  code still produces the held close, and gives no way out.
- **Workaround:** run the command from a timer, outside the action's transition:
  `valueChangeAction={(id) => { setTimeout(() => { setOpen(false); run(id); }); }}` → 54–75 ms.
  It works, but it is exactly the kind of "escape React's transition" trick a library that says
  "transitions by default" should not make me discover. `app/components/CommandPalette.tsx`.

### 3. `combobox.md` says the listbox open waits for a pending save; it does not — docs

- `components/combobox.md` line 368 ("Typing is urgent…"): "Opening the listbox while a save is
  pending is a transition, so it waits for the save". `concepts/action-props.md` says the opposite
  (uncontrolled listbox with no `openChangeAction` is not held). Measured: listbox open on typing
  with a save pending 37–38 ms (Chromium), 42–45 ms (Firefox). The concept page is right; the
  component page is stale.

### 4. Combobox listbox stays open for the whole save after a pick — DX

- **Doing:** Author combobox, type "gra", Enter.
- **Expected (Radix/Base UI/React Aria):** the listbox closes on selection; the save shows pending on
  the input.
- **Happened:** text becomes "Grace Hopper" at once (10–24 ms), but the listbox stays open with the
  option `data-pending` until the save settles: **1539–1570 ms even with nothing else pending**.
  Documented ("When it settles the listbox closes in the same commit"), so not a bug, but with
  autosave-on-pick a 1.5 s hanging listbox reads as "my click didn't work". A prop to close on
  accept and show pending on the input would help.

### 5. Combobox Trigger "Show all …" shows only the selected option — docs / DX

- **Doing:** Author combobox with a selected author; click the `Combobox.Trigger`, labelled
  "Show all authors" (the Anatomy uses `aria-label="Show all countries"`).
- **Happened:** the List gets `query` = the input text = the selected author's name, so my filter
  shows exactly one option. Base UI and React Aria show the full list when the text equals the
  selection.
- **Docs:** silent; the Anatomy label suggests the opposite.
- **Workaround:** in the List, `AUTHORS.some(a => a.name === query) ? AUTHORS : filter(...)`.
  A `query` that is `""` when opened by the Trigger (or a state flag "text equals selection")
  would fix it.

### 6. NavigationMenu "With a router" recipe uses `href` — docs

- `components/navigation-menu.md` → Recipes → "With a router" renders
  `<NavigationMenu.Link href={to}>`: with React Router that is a full document load. The props
  table (line ~306) says `render={<Link to="/" />}`, which is what works
  (`app/routes/shell.tsx`). The recipe should use `render`.

### 7. Docs' `menu.css` puts "✓" into checked items' accessible names — docs (a11y)

- The page's stylesheet uses `[data-checked]::before { content: "✓" }` (and `::after` "…" /
  "›"). Generated content is part of the accessible name: Playwright's
  `getByRole("menuitemradio", { name: "Serif", exact: true })` failed because the name was
  "✓ Serif"/"• Serif", and screen readers read it too. Fix in the docs CSS:
  `content: "✓" / "";` (alt text). I copied the pattern and hit it.

### 8. axe `scrollable-region-focusable` on a scrolling Combobox/MultiSelect popup — nit / docs

- With `overflow: auto` on `Combobox.Popup` (the natural place: it is the box), axe reports
  `scrollable-region-focusable [serious]` on the popup `div`. Moving the scroll to the
  `[role=listbox]` (the List) clears it. The docs' CSS examples don't say where the scroll goes.

### 9. Combobox in a palette: `getByRole("option")` also matches every hidden native `<option>` — nit (testing)

- Not the library's fault, but worth a line in the testing docs: a page with a `Select` (real
  `<select>`) and a Combobox has two kinds of "option"; my axe script waited on the Select's
  hidden `<option>` for 30 s. Scope queries to the listbox.

### 10. RadioGroup / Menu.RadioGroup / Select values are plain `string`: every action needs a cast — DX

- `valueChangeAction={(next) => save(next as Visibility)}` and
  `(next) => savePref("density", next as Prefs["density"])` (`app/routes/article.tsx`,
  `app/components/AppMenubar.tsx`). `RadioGroup.Root`'s action is typed
  `ChangeAction<string | null, …>`, so the cast also hides the `null` case (a form reset to no
  selection). `Slider.Root` is generic over its value; the string-valued groups are not. Radix and
  Base UI are no better here, but a `RadioGroup.Root<Visibility>` generic would remove four casts.

### 11. Firefox logs "The execution of microtasks on this page was reordered to avoid unsafe execution." on every page load — nit (unattributed)

- `[JavaScript Warning: "The execution of microtasks on this page was reordered to avoid unsafe
  execution." {file: "http://localhost:5182/settings" line: 0}]`, in dev and production, Firefox
  only, once per document load. No stack; I could not tell whether it is React, React Router or
  the library. Listed so the team can check whether it is theirs.

### 12. Six "Cannot update a component while rendering a different component" errors in the Vite log — unconfirmed

- During my first measurement runs (with HMR updates of the route modules happening while pages
  were open), Vite's forwarded browser console logged:
  `Cannot update a component (\`ToastViewport\`) while rendering a different component (\`Shell\`)`,
  the same with `NavLink`, `Link`, `EditPanel`, and `Cannot update a component (\`Toggle\`) while
  rendering a different component (\`Editor\`)`, `(\`ToggleGroupRoot\`) while rendering
  (\`SliderRoot\`)`. The targets are library state owners. I could not reproduce them in four later
  full runs (both engines, dev and production) that capture the console of every page, so I
  suspect HMR replacing modules under pending actions. Severity: none until reproduced; noted
  because the targets are library components.

### 13. WebKit could not be tested — environment

- `browserType.launch: Host system is missing dependencies to run browsers. Missing libraries:
  libgtk-4.so.1 libgraphene-1.0.so.0 libevent-2.1.so.7 libopus.so.0 libgstallocators-1.0.so.0 …`
  (WSL2, no root). Not the library's problem.

### 14. Things I got wrong (not library bugs, for the record)

- `pattern="[a-z0-9-]+"` on the slug TextField: Firefox logs `Unable to check <input
  pattern='[a-z0-9-]+'> because '/[a-z0-9-]+/v' is not a valid regexp` (the `v` flag). My bug; fixed
  with `[a-z0-9\-]+`.
- My own `.select-btn` styles inside a base-select `<select>` gave a double border in Chromium
  (`screenshots/mobile-chromium-dev-03-editor.png`, Section). Mine.
- My first measurement of "row menu open while a save is pending" said 1998 ms. It was Playwright
  waiting for the first row's still-open menu (it covered the target row) to go away, not the
  library. Re-measured on an uncovered row: 62–65 ms.

### 15. Firefox page crash: axe `button-name` on a ToggleGroup.Item named by `Tooltip.Root provides="name"` while another popover is open — bug? (Firefox, needs upstream triage)

- **Doing:** axe-core on the editor in Firefox (production build) with the NavigationMenu panel,
  the author listbox or a tooltip open.
- **Happened:** `frame.evaluate: Page crashed`, 100 % (3/3 runs, three different open popups).
  Bisected (`e2e/probe-ffbisect.mjs`, `e2e/probe-ffctx.mjs`): only the `button-name` rule, only on
  `.tgroup > button` (a `ToggleGroup.Item` rendered through `Tooltip.Trigger` with
  `Tooltip.Root provides="name"`, so `aria-labelledby` points at the closed `popover="manual"`
  tooltip), and only while another popover is shown. The Spellcheck Toggle (tooltip as
  description) does not crash; with no popover open nothing crashes. The individual DOM reads I
  tried by hand (`getComputedStyle`, `getClientRects`, `innerText`, `checkVisibility`, ranges) do
  not crash. Chromium is fine. Most likely a Firefox bug, but the trigger is the library's
  "tooltip provides the name" pattern, so worth a reduced test case upstream.
- **Workaround:** run axe in Chromium only (the task asked for that anyway).

### 16. Firefox + axe: `button-name [critical]` on `Select.Trigger` — nit

- In Firefox (no customizable select), axe reports `button-name [critical]` on
  `#section > .select-btn`: the `<button>` the Trigger renders stays in the DOM and
  `<selectedcontent>` is never filled. Firefox does not expose the select's children, so a screen
  reader never meets it, but an axe run in Firefox CI fails. The docs (`select.md`) say "Engines
  without customizable select do not render it"; they do render it, they just don't show it.

## Responsiveness while saves are pending (main measurement)

Method (`e2e/measure.mjs`): fresh page per sample, `?latency=1500&fail=never`. "Pending" = a
1.5 s awaited save started first (the Featured Switch; a row's Publish item on the list page;
"Show word count" inside the open View menu for the menu-item rows), then the input at once.
Time = from the Playwright input call to the visible change, polled every animation frame
(includes ~10–40 ms of Playwright round trip; Firefox's round trip is slower). Medians of 3
(production) / 2 (dev) samples. Full tables: `results/table.md`, raw: `results/*.tsv`.

| Component (visible change) | Chromium prod idle / pending | Firefox prod idle / pending | Waited for the save? | Docs predicted? |
| - | - | - | - | - |
| Menubar menu opens | 56 / 58 | 66 / 80 | no | yes (uncontrolled, no action) |
| NavigationMenu panel opens | 34 / 50 | 72 / 76 | no | yes |
| Tabs: tab selected | 52 / 50 | 75 / 74 | no | yes |
| Tabs: panel switched | 57 / 61 | 64 / 71 | no | yes |
| Accordion item (library mode, `defaultValue`) | 53 / 73 | 65 / 67 | no | yes |
| Collapsible (JS-free) | 22 / 33 | 51 / 63 | no | yes |
| Palette opens (Ctrl+K, urgent `setOpen`) | 21 / 41 | 35 / 32 | no | yes |
| Palette results list | 17 / 34 | 29 / 38 | no | yes |
| Palette pick → closed + navigated, **docs recipe** | 52 / **1464** | 43 / **1472** | **yes** | yes ("picking is held") |
| Palette pick, my `setTimeout` workaround | 50 / 40 | 54 / 38 | no | no (not documented) |
| Palette from File menu `Menu.Item action` (first version) | 70 / **1546** (dev) | 120 / **1568** (dev) | **yes** | implicitly (any action) |
| … with `render={<button onClick>}` | 65 / 59 | 83 / 79 | no | no |
| Row Menu opens (other row's Publish pending) | 53 / 73 | 66 / 75 | no | yes |
| Context menu opens | 45 / 72 | 97 / 83 | no | yes |
| AlertDialog from Menu item, **docs recipe** | 118 / **1505** | 154 / **1506** | **yes** | **no** (recipe; contradicts urgent-open advice) |
| … with `render={<button onClick>}` | 124 / 139 | 154 / 144 | no | no |
| Select value (optimistic) | 18 / 13 | 20 / 22 | no | yes |
| Combobox pick: input text | 11 / 10 | 15 / 13 | no | yes |
| Combobox pick: listbox closes | **1522 / 1520** | **1528 / 1531** | own save, always | yes (closes with the action's commit) |
| Combobox listbox opens on typing | 17 / 41 | 29 / 26 | no | concept page yes, `combobox.md` **no** (#3) |
| Slider ArrowRight (shown value) | 15 / 14 | 23 / 22 | no | yes (optimistic; commit held) |
| NumberField increment | 40 / 50 | 61 / 80 | no | yes |
| Menu checkbox item (aria-checked) | 40 / 39 | 63 / 55 | no | yes (optimistic; commit held) |
| Menu radio item (aria-checked) | 42 / 36 | 66 / 71 | no | yes |
| Switch | 36 / 49 | 59 / 62 | no | yes |
| Toggle | 37 / 51 | 64 / 79 | no | yes |
| ToggleGroup item | 30 / 51 | 60 / 82 | no | yes |
| Drawer opens (390 px, JS-free) | 33 / 52 | 69 / 79 | no | yes |

Summary: every trigger flips optimistically and every uncontrolled, action-less popup opens in
under 100 ms while a 1.5 s save is pending, in both engines, dev and production, exactly as
`concepts/action-props.md` says. The only waits are where **my code** (following two docs
recipes) set state or navigated inside an action, plus the Combobox listbox that stays open for
its own save.

## Other verification

- `tsc` (`npm run typecheck`) and `npm run build` pass; the app typechecked on the first try.
- Smoke flows (`e2e/smoke.mjs`, 22 steps: menus, context menu, AlertDialog + Undo toast,
  Menubar, NavigationMenu, palette, every editor control, failure rollback with toast): all pass in
  Chromium and Firefox, dev and production.
- Lost keystrokes (`e2e/keystrokes.mjs`): 60-character strings typed at 12 ms/key into the title,
  slug, body textarea and palette while five saves settle (success, failure with rollbacks and
  error toasts, success toasts): **0 lost in 96 runs** (6 scenarios × 4 rounds × 2 engines × dev and production).
  Typing on in a TextField whose own save then fails keeps the new draft (as
  documented). No `transition` props in the app, so the documented view-transition hazard was not
  exercised.
- axe-core, Chromium, 17 states with popups open (row menu, context menu, AlertDialog, toast,
  Menubar + submenu, NavigationMenu, MultiSelect, Combobox, HoverCard, Tooltip, palette, Tabs,
  Accordion, mobile Drawer): **0 violations** after fixing my own issues (missing `h1`; #7; #8).
  Firefox: #15, #16.
- Console: Chromium: nothing at all, dev and production (no React warnings, no library dev
  warnings). Firefox: only #11. Plus the unconfirmed #12.
- Mobile (390×844, touch, `e2e/mobile.mjs`): no horizontal overflow; JS-free Drawer opens, closes
  on client navigation with the documented `closest("dialog").close()` recipe; listboxes flip
  above the input when there is no room; Slider tap-to-position; long-press context menu opens
  (Chromium; Firefox has no touch long-press in Playwright). Screenshots in `screenshots/`.
- WebKit: not run (#13).

## What was pleasant

- The skill is the best onboarding doc I have used for a UI library: 90 lines, and every "things
  agents get wrong" item was something I would otherwise have got wrong (`details.reject()`,
  `details.valid`, persist `added`/`removed`, `whilePending`, Vite `optimizeDeps`, urgent
  `setOpen` for a palette). The whole app typechecked on the first `tsc`.
- Pending UI is free: `data-pending` on the right element, rollback on `reject()`, and the menu
  staying open with "Publishing…" while the item's save runs is exactly what a CMS wants.
- The measurements matched the docs to within tens of milliseconds. Being told *in advance* which
  changes are held (and by how much, from the docs' own test app) is rare and valuable.
- Native-first parts (Select is a real `<select>`, Accordion/Collapsible are `<details>`, the
  drawer is a `<dialog>`) worked on phones with no extra code.
- TextField's draft/commit model is right for autosave; no keystroke was ever lost.

## How the skill felt

Dense but accurate. Item 3 ("a pending save holds every transition") is the most important idea
in the library and the skill puts it up front. What it lacks is the consequence for *imperative
follow-ups*: anything you do inside an action (open a dialog, close a palette, navigate) inherits
the hold, and the only escapes are a DOM handler on `render` or a timer. Two of the docs' own
recipes (#1, #2) fall into that.

## Top 5 changes I'd want

1. Fix the AlertDialog-from-menu and command-palette recipes (#1, #2), and document (or add) an
   urgent "after activation" hook on `Menu.Item` / `Combobox` for opening, closing and navigating.
2. An option for Combobox to close the listbox on accept and show the save as pending on the input
   (#4).
3. Combobox Trigger "show all": a `query` of `""` (or a flag) when the listbox opens from the
   Trigger with the selection's text (#5).
4. Fix the stale/incorrect docs: `combobox.md` hold paragraph (#3), NavigationMenu router recipe
   (#6), `menu.css` generated content in names (#7), where to put the scroll (#8).
5. Generic value types for RadioGroup / Menu.RadioGroup / Select / ToggleGroup (#10).

## Verdict

Yes, I would ship a production autosave app on this beta: nothing blocked me, no keystroke was
lost, the console was clean and every control stayed responsive during slow saves — but only after
auditing every action that opens, closes or navigates, because the docs' own recipes for those hold
the UI for the length of any pending save.
