# FRICTION.md: Booker on @funstack/ui 0.1.0-beta.14 (+ unreleased fixes)

Stack: FUNSTACK Static 1.3.5 (multiple entries, `ssr: true`), FUNSTACK Router 1.6.0 (`ssr={{ path }}`),
React 19.3.1, Vite 8.4.1, TypeScript 7.0.2. Fake API in `src/lib/api.ts` (400–1200 ms, 10% write
failures, switch in the top bar: random / always / never).

Severity: **blocker** / **bug** / **docs** / **DX** / **nit**. "Expected" names the library I
compare with (Radix, Base UI, React Aria).

---

## Setup

### F1. Skill install, three ways to spell it (nit)

- Doing: installing the agent skills of the three FUNSTACK packages.
- Expected: one convention. `@funstack/ui` says `pnpm exec funstack-ui-skill-installer`
  (installed package, so the skill matches the lockfile: good); `@funstack/static`'s README only
  shows `pnpm --package @funstack/static dlx ...` (downloads the latest, may not match the lockfile).
- Docs: the UI README explains _why_ exec beats dlx. Helpful.
- Workaround: none needed. `SKILL_INSTALL_PATH=.claude/skills` worked for all three.

### F2. Vite RSC warning floods the dev log even with the documented `optimizeDeps.exclude` (DX)

- Doing: `vite dev` with `optimizeDeps: { exclude: ["@funstack/ui"] }` exactly as the skill (item 20)
  and `concepts/server-components.md#vite-dev` say.
- Happened: 31 lines of
  `(rsc) warning: client component dependency is inconsistently optimized. It's recommended to add the dependency to 'optimizeDeps.exclude'.`
  each naming a `@funstack/ui/dist/<part>.mjs?v=d61e5d4d` file (event-log-provider, navigation-menu-item,
  popover-root, tooltip-_, collapsible-_...). The advice is to do what I already did. No runtime
  problem observed: no "parts from two copies" error in the browser, the NavigationMenu link closes
  its panel.
- Docs: silent about this warning. A line saying "plugin-rsc may still print 'inconsistently
  optimized' for parts rendered by Server Components; it is harmless when ..." would save time, or
  the docs should give the config that silences it (if it is per-environment `optimizeDeps`).
- Workaround: ignored it.

---

## Styling

### F3. The "closed but displayed" dev error is excellent (praise, DX)

- Doing: wrote `.menu { display: flex }`, `.popover { display: grid }`, `.dialog { display: flex }`,
  `.toasts { display: flex }` the way I would for Radix/Base UI (where a Portal unmounts the closed
  content, so `display` on the class is harmless).
- Happened: 25 `console.error`s on first load, e.g.
  `Menu.Popup: the element is closed but still displayed, because a stylesheet rule (display: flex; a class?) overrides the browser's 'display: none' for a closed popover. Users see it while it is closed. Set 'display' on the open state only, for example '.popup:popover-open { display: flex; }'.`
  and for dialogs `... for a closed <dialog> ... '.popup:open { display: flex; }'`. Toast.Viewport too.
- Helped: the message names the part, the cause and the fix. Fixed all of them in 2 minutes
  (`styles.css`, the "FIX:" comments).
- Small gripe (nit): one line per instance (4 rows x Menu/HoverCard/Popover = 25 lines), and
  `Toast.Viewport` logs it twice. One line per part name + rule would be enough.

### F4. Combobox: Tab from the input lands on the scrolling listbox, which then never closes (bug)
- Doing: keyboard-only use of the attendee picker (`Combobox multiple`, async search) in the
  booking dialog. Type "a" (10 results), press Tab.
- Expected (React Aria, Base UI, and this library's own Keyboard table, `combobox.md` line ~889:
  "Tab / Shift+Tab ... Focus moves on and the listbox closes"): focus goes to the next field and
  the listbox closes with `onOpenChange(false, dismiss)`.
- Happened, Chromium **and** Firefox: the first Tab focuses the scroll container inside the
  popup (engines make a scroller with no focusable content a Tab stop). The listbox stays open,
  `aria-expanded="true"`, nothing logged. The second Tab moves focus to the next field
  (the MultiSelect) and the listbox **still** stays open over it; no `onOpenChange`, no event-log
  fact. It is left open until something else light-dismisses it.
- It happens with my first CSS (`overflow: auto` on `Combobox.Popup`) **and** with the CSS the
  docs recommend (`combobox.md` Styling: "Put the scroll on the List (`[role="listbox"]`), not on the
  Popup", line ~1048), as soon as the list is long enough to scroll. The docs only discuss the axe
  `scrollable-region-focusable` side of it.
- Minimal repro:
  ```tsx
  <Combobox.Root>
    <Combobox.Label>Person</Combobox.Label>
    <Combobox.Input />
    <Combobox.Popup>
      <Combobox.List>{() => names.map((n) => <Combobox.Option key={n} value={n}>{n}</Combobox.Option>)}</Combobox.List>
    </Combobox.Popup>
  </Combobox.Root>
  <button>Next</button>
  /* css */ [role="listbox"] { max-height: 10rem; overflow: auto; }   /* 20+ names */
  ```
  Type a letter, Tab: focus is on `div[role=listbox]`, listbox open. Tab again: focus on Next,
  listbox still open.
- Workaround: `<Combobox.List tabIndex={-1}>` (accepted by the types). Then Tab goes to the next
  field and the close is logged as `fact Combobox false dismiss` with `event=focusout`.
  The library should write `tabindex="-1"` on the List (and on a scrolling Popup) itself, or at
  least close when focus leaves the Root's parts.

### F5. axe `scrollable-region-focusable` on the Combobox popup (docs, my CSS)
- axe in Chromium with the listbox open: `scrollable-region-focusable (serious)` on the Popup.
  The combobox page does warn about it (Styling), but the warning lives far below the anatomy
  example, which I copied first. After F4's `tabIndex={-1}` axe reports 0 there.

### F6. Event log: a submenu and its parent menu are indistinguishable (DX)
- Doing: row menu > "Report an issue" (submenu) > "Projector".
- Got: `request Menu true` (root), `request Menu true` (submenu), then on activation
  `request Menu false activate` + `fact Menu false dismiss`, all with the same
  `scope: ["rooms","room:atlas"]`. Which entry is the submenu? The entry has no depth or
  "submenu" flag. The docs say "Two menus in one scope are told apart by one more provider",
  so the fix is an `id`-only provider around each submenu Root, but nothing on the Menu page
  or the event-log page says that submenus are the common case of it.
- Expected: `component: "Menu"` with a `submenu: true` or the SubmenuTrigger's text, or a
  sentence in the event-log page about submenus.
- Workaround: none applied (would need a provider per `Menu.Root` submenu).

### F7. Event log: JS-free overlays log nothing, and the doc names only two of them (docs)
- Doing: AlertDialog per booking (`<AlertDialog.Root>` with no props, as the AlertDialog anatomy
  shows). Opened, pressed Escape, Cancel, Action.
- Got: **zero** entries for every way, in every engine. Correct per the rule ("a Popover or Dialog
  in JS-free mode logs nothing", `concepts/event-log.md`, "What is logged"), but the sentence names
  Popover and Dialog only, and the table above it lists AlertDialog and Drawer as logged. AlertDialog,
  Drawer and NavigationMenu Items have the same JS-free mode. I expected AlertDialog to log because
  it is in the list.
- Bigger point (DX): analytics and progressive enhancement pull in opposite directions. To log a
  Popover, Dialog, AlertDialog, Drawer or NavigationMenu panel I must add `defaultOpen={false}`,
  which drops the JS-free mode, so before hydration these popups open **empty** (verified with JS
  disabled: the Preview popover and the Events nav panel open as empty boxes). There is no "JS-free
  but logged after hydration" option, even though hydration could attach `toggle` listeners (the docs
  even suggest "listen to `toggle` on a `ref` there" for the app to do itself).
- Workaround: `defaultOpen={false}` on everything I wanted in the log.

### F8. Event log: an overlay the app opens itself logs no open (docs)
- The booking dialog and the notes panel are controlled (`open` + `onOpenChange`, opened from a
  menu item, a toolbar button and a store, as the skill recommends for "an overlay your app opens
  itself"). Their opens produce no entry; their closes do (`fact Dialog false dismiss`, and a
  Close part gives `fact Dialog false activate`). Consistent with "every open a *part* asks for",
  but my funnel ("dialog opened → booked") is missing its first step unless I log the open by
  hand. One sentence on the event-log page would set the expectation.

### F9. Event log does not cover Tooltip, Toast, Select picker or Accordion/Collapsible (docs: correct)
- Covered (verified): Menu (row, context, submenu, Menubar), HoverCard, Popover (Trigger and
  interest), NavigationMenu, Dialog (modal and non-modal), AlertDialog (only in library mode,
  F7), Drawer, Combobox, MultiSelect.
- Not covered: Tooltip (page says: listen to `toggle` through a `ref`), Toast (use
  `toast({ onClose })`; the Toast page does not mention the event log at all), the native Select
  picker, Accordion/Collapsible/Tabs (the event-log page lists these as "not logged (yet)").
  The docs set this expectation correctly. For "one place that logs every popup", Tooltip and
  Toast need hand wiring; a Tooltip `ref` per instance in a Server Component is not possible, so
  I left Tooltips out.

### F10. A failed TextField save erases what the user typed (DX)
- Doing: notes panel, `TextField render={<textarea/>}` with `valueCommitAction` that catches,
  toasts and calls `details.reject()` (as the skill item 4/5 tells me).
- Happened: the text rolls back to the saved value (`""`), so a failed save loses the user's
  note. Documented ("`return details.reject();` puts the saved value back"), but for free text
  React Aria/Base UI users would keep the draft and mark it unsaved. The docs do not show how to
  keep the draft *and* report the failure (not rejecting counts as success).
- Workaround: none; would need a controlled TextField and my own draft state.

### F11. WebKit not runnable here (environment)
- `webkit.launch()` fails: "Host system is missing dependencies to run browsers" (libgtk-4,
  libgraphene, gstreamer...). No WebKit results in this report.

### F12. Dialog dismissal with nested popups: works; order of facts differs by engine (nit)
- Booking dialog (modal, `lightDismiss`, controlled with `onOpenChange`), with the "Room rules"
  Popover or the "Templates" Menu open inside it, then a left/right/middle click on the backdrop,
  and Escape:

  | nested | way | Chromium (dev + prod) | Firefox (dev) |
  | - | - | - | - |
  | Popover | left click | Dialog fact `event=close`, then Popover fact `event=toggle`; both closed | same entries, Popover first |
  | Popover | right click | Dialog `contextmenu`, Popover `contextmenu` | same, Popover first |
  | Popover | middle click | Dialog `pointerdown`, Popover `pointerdown` | same, Popover first |
  | Popover | Escape | Popover only (`toggle`); dialog stays open | same |
  | Menu | left click | Dialog `close`, Menu `focusout` | same, Menu first |
  | Menu | right click | Dialog `contextmenu`, Menu `focusout` | same, Menu first |
  | Menu | middle click | Dialog `pointerdown`, Menu `pointerdown` | same, Menu first |
  | Menu | Escape | Menu only (`toggle`); dialog stays open | same |

  All match the Dialog and Popover pages (one Escape = one layer; right/middle click outside
  closes). The known issue "a Popover inside a light-dismissed Dialog reports no close in
  Chromium" did **not** reproduce here (my Popover has `defaultOpen={false}` + `onOpenChange`).
  Only the order of the two facts differs between engines: an analytics consumer cannot rely on
  "inner first". Severity nit.

### F13. Tabs.Indicator is invisible with "normal" CSS, silently (nit)
- I wrote `position: absolute; bottom: 0; height: 2px` and got nothing (no width). The Indicator
  needs `left: anchor(left); width: anchor-size(width)`. Documented in the Tabs anatomy; no dev
  message, unlike the popup `display` check. Fine, but the only silent styling trap I hit.

### F14. No-JS / before hydration (expected per docs, DX)
- JS disabled, Chromium and Firefox, production build: all text content, the Accordion and
  Collapsible (native `<details>`), plain links and router links work. Library-mode overlays
  (all my Menus, the Preview Popover, the Events nav panel) open as **empty** boxes on click;
  Tooltip does nothing (no `experimental_interestFor`). Exactly what skill item 21 says, but
  combined with F7 the result is that every popup I wanted in analytics is an empty box before
  hydration. No hydration warnings in any engine, dev or prod; nothing visibly flashes.
- Find-in-page: the Accordion's "zeppelin" text in a closed item opens it through a text
  fragment (`/#:~:text=zeppelin`) in Chromium and Firefox. (`window.find()` finds it but does
  not open the `<details>`, which is the platform.)

### F15. FUNSTACK Router: Server Component routes can't know the current path (nit, router)
- NavigationMenu leaves `aria-current="page"` to me. The nav is a Server Component and route
  components rendered as nodes get no route props, so I needed a client `NavLink` with
  `useLocation()` wrapping `NavigationMenu.Link`. Works in SSR (the `ssr.path` is used) and
  after client navigation.

### F16. Copying the docs' chip code shows raw ids for values set from outside (docs, avoided)
- The Combobox `multiple` example renders `{label ?? language}`; with id values set by my
  "Templates" menu before the listbox had shown them, that renders `u2`. The skill warns about it
  (Component index, Combobox), and so does MultiSelect.Value (default content = raw values: I got
  "projector, mic" before fixing). After rendering names from my own map both are right. The
  example under "Multiple selection" uses language names as values, which hides the problem; an
  id-valued example would teach it.

---

## Verification summary

| check | Chromium | Firefox | WebKit |
| - | - | - | - |
| typecheck (tsc 7) | pass | | |
| production build (`vite build`, 3 entries, SSR) | pass | | |
| dev: console errors/warnings after CSS fix | 0 | 0 (React perf `timeStamp` noise only) | not run (F11) |
| prod: console errors/warnings | 0 | 0 | not run |
| hydration warnings | none | none | |
| client navigation (Navigation API), back | ok | ok | |
| analytics matrix (`e2e/matrix.mjs`) | dev + prod | dev | |
| forms (`e2e/forms.mjs`), keyboard-only | ok | ok | |
| optimistic/rollback (`e2e/actions.mjs`) | ok | not run | |
| axe-core, every page and popup open | 0 violations after my fixes (before: heading-order, mine; scrollable-region-focusable, F4/F5) | n/a | |
| mobile 390x844 | screenshots in `screenshots/` | | |

Rollback checks (forced failures): ToggleGroup view mode flips at once with `data-pending`, rolls
back, toast; Menu CheckboxItem shows "saving…", rolls back, menu stays open; a submenu item's
failed action keeps both menus open; AlertDialog.Action shows "Cancelling…" with
`aria-disabled`, stays open, error toast appears **above** the modal (the Toast viewport moved
into the dialog by itself: nice); OTP wrong code → message, right code → accepted; Form
server field errors focus the first field and keep the dialog open; a form-level error shows in
`Form.Error`; Reset clears controlled Select/Combobox/MultiSelect through their actions.

---

## What was pleasant

- The development messages. Every misuse I made (`display` on popups) was caught on first load
  with a message that named the fix. Zero other warnings in normal use.
- The event log is the right design: one provider, plain data, `id`-only providers for scope,
  nothing waits. It covered 10 components with one line of wiring.
- Right/middle-click outside, nested popups in dialogs, Escape layering: all behaved as documented
  in both engines.
- `details.reject()` + toast is a clean failure pattern; optimistic state and `data-pending`
  needed zero code.
- Dialog.Form rendered as Form.Root: field errors, form-level errors, focus, reset-on-success,
  dialog stays open on error, all for free.
- Server Components: the whole rooms list, HoverCards, Popovers, Accordions, NavigationMenu and
  Tabs are server-rendered; only rows' menus and forms are client components.

## How the skill felt

Accurate and dense. It warned me about almost every trap before I hit it (display on popups,
optimizeDeps, chip labels, event log instead of logging actions, `whilePending`). But it is a wall
of 300-word bullets; the "Start here" reading order helps, yet item 3 alone is a page. I still
wrote `display: flex` on popups because the rule is one sentence at the end of the "Headless"
bullet. A short "10 rules" list at the top with links into the details would read faster. It
never misled me.

## Top 5 changes I'd want

1. Fix F4: write `tabindex="-1"` on a scrollable Combobox List/Popup (and MultiSelect), or close
   the listbox when focus leaves all of the Combobox's parts.
2. Event log for JS-free overlays after hydration (attach `toggle` listeners), so analytics does
   not cost progressive enhancement (F7, F14).
3. A way to tell submenus apart in the event log (F6), and a sentence about controlled overlays
   opened by the app (F8).
4. Document (or silence) the plugin-rsc "inconsistently optimized" warning under the recommended
   FUNSTACK Static config (F2).
5. Deduplicate dev messages per part + rule (F3), and add a dev hint for an Indicator with no
   anchor positioning (F13).

## Verdict

Would ship an internal app on this beta today, with `tabIndex={-1}` on Combobox lists; for a
public app the blocker is only F4 (keyboard users get a stuck listbox with the docs' own CSS) and
the analytics-vs-no-JS trade-off.
