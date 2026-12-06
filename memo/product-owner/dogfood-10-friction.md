# FRICTION.md — Helpdesk on @funstack/ui 0.1.0-beta.12

App: Vite 8.4 + React 19.3.1 + TypeScript 7 + @funstack/router 1.6.0 + @funstack/ui 0.1.0-beta.12.
Browsers (Playwright 1.65): Chromium 159 (headless shell), Firefox 159, WebKit (see Verification).

Severity scale: **blocker** / **bug** (wrong library behaviour) / **docs** / **DX** / **nit**.

(Log written as I went; findings are numbered in discovery order. The summary at the end ranks them.)

---

## Setup

### F1. Installation and skill: smooth (positive)

- `npm i @funstack/ui@0.1.0-beta.12`, then `SKILL_INSTALL_PATH=.claude/skills npx funstack-ui-skill-installer` worked first time, no prompt.
- The README tells you exactly where the bundled Markdown docs are (`node_modules/@funstack/ui/dist/docs`). Having the docs version-locked to the installed package is great.
- `tsc` passed almost first try: one error in ~900 lines of app code (F2).

### F2. `render` prop needs a typed element (DX)

- Doing: a wrapper `IconTip({ children: React.ReactElement })` passing `children` to `<Tooltip.Trigger render={children} />`.
- Got: `Type 'ReactElement<unknown>' is not assignable to type 'RenderProp<…ButtonHTMLAttributes…>'`.
- Expected (Base UI): same, actually; Base UI also types `render`. Fix: `React.ReactElement<React.ComponentProps<"button">>`.
- Docs: `concepts/render.md` doesn't show a wrapper that forwards an element. Severity: **nit**.

### F3. The skill is very dense; docs pages are huge (DX)

- `SKILL.md` is ~10k words of mostly single-paragraph bullets; item 3 alone is ~400 words. It is accurate (everything I checked held), but it reads like a spec, and I had to re-read several bullets 2–3 times ("an urgent `setOpen(false)` of your own still closes a controlled overlay at once while its request is held").
- `components/combobox.md` is 90 KB, `menu.md` 64 KB, `field.md` 63 KB. Each prop description is a paragraph; `transition` on every Popup is a ~250-word cell. I wrote a tiny `awk` filter to drop CSS blocks so I could read them.
- What helped most: the "How it works" close tables (HoverCard, NavigationMenu, Context menu "Moving and closing"), the Anatomy blocks, and the "Things agents get wrong" list.
- Severity: **DX**.

### F4. Vite: the `optimizeDeps.include` advice (positive)

- Skill item 20 told me up front to list every subpath in `optimizeDeps.include`. I did, and never saw "Invalid hook call". Good preventive docs.

---

## Analytics panel and "log every call"

### F5. Logging every `*Action` conflicts with the docs' advice (docs/DX)

- Doing: an analytics panel that logs every `onOpenChange` and `openChangeAction` from every popup.
- The docs say repeatedly "Don't add an action prop only to log: even a synchronous one makes the part wait for every pending action in the app" (and for Combobox: an `openChangeAction` makes a pick wait for the save before the listbox closes). So logging requests _changes the behaviour being logged_.
- The suggested alternatives ("log in an action the part needs anyway, in an `on*` handler, or in a handler on the `render` element") can't observe a request close (Trigger click, item activation) — `onOpenChange` is facts only.
- Measured (`scratch/held.mjs`, Chromium): with a 0.4–1.2 s row save pending, opening another row's menu took **1082 ms** with the logging-only `openChangeAction`, **273 ms** without it. The docs are right, and the cost is real.
- Workaround: `?requests=0` URL switch; with it on (default) every popup gets a sync `openChangeAction` logger.
- Wanted: an observe-only callback (e.g. `onOpenChangeRequest`/`onOpenChangeComplete`) that sees requests without becoming an action. Severity: **DX**.

### F6. `onOpenChange` may be called inside React's commit (positive docs, but a trap)

- Docs say a hide-with-surroundings close calls `onOpenChange` inside React's commit. My external analytics store notified subscribers synchronously; I switched to `queueMicrotask` notification pre-emptively. No warning seen. Severity: **nit**.

---

## Close reasons (component × close way)

Full raw output: `scratch/close-chromium.txt`, `scratch/close-firefox.txt` (script `e2e/close-reasons.mjs`).
Summary table in the final report. Overall: **every reason and event type I could compare matched the docs** (Menu `onOpenChange` table is especially precise: `focusout` for Tab, `ToggleEvent` for Escape / a press that moves no focus, `contextmenu` for right-click, `scroll` for a context menu). Deviations:

### F7. Right-click outside: Menu/Combobox/MultiSelect/HoverCard close, Popover/NavigationMenu don't (Chromium only) (DX)

- Chromium: right-click outside closes Menu, Menubar, ContextMenu (library-handled `contextmenu` close), Combobox and MultiSelect (via `focusout`), HoverCard (`pointerdown`), but a **Popover** and a **NavigationMenu** panel stay open (no callback).
- Firefox: all of them close (Firefox light-dismisses on right-click: Popover/NavigationMenu report `toggle`; Combobox/MultiSelect report `toggle` instead of `focusout`).
- The Menu docs explain why menus close on right-click ("Chromium's light dismiss alone would leave it open"), but the Popover and NavigationMenu pages never mention right-click. The same app behaves differently per engine for one gesture.
- Expected: consistency (Radix/Base UI close popovers on any outside pointerdown). Severity: **DX** (doc gap + engine divergence).

### F8. Submenu hover-open reports `details.event` = `pointerout` (nit)

- `openChangeAction(true, { reason: "activate" })` for a submenu opened by hovering its SubmenuTrigger carries a `pointerout` event (Chromium and Firefox). I expected `pointerenter`/`pointermove`. Docs don't say which event. Severity: **nit**.

### F9. `details.event` for a context-menu scroll close: `Event` in Chromium, `UIEvent` in Firefox (nit)

- Engine difference in the scroll event's constructor; `event.type === "scroll"` in both. Doc says "the `scroll`", fine. Severity: **nit** (only matters if you `instanceof`).

---

## Interest (HoverCard, interest Popover)

Script `e2e/interest.mjs`, Chromium (JS path and `experimental_interestFor`), Firefox (JS path).

### F10. HoverCard survives row re-renders and an inline callback ref (positive)

- Row re-renders every second ("updated 3s ago"); the Trigger has an inline `ref={(el) => …}` (React calls it 6× in 2.5 s: null/element pairs). The card stayed open while hovered and while focused, and closed on pointer leave (`pointerleave`) / focus leave (`blur`), both paths, both engines. With `experimental_interestFor` the events are `beforetoggle` (open) and `loseinterest` (close), as documented.

### F11. `disabled` on/off while hovering breaks `experimental_interestFor` for good (bug, documented)

- Repro (Chromium 159): `<HoverCard.Trigger experimental_interestFor>`; hover → card opens; set Root `disabled` → card closes with `onOpenChange(false, { reason: "dismiss", event: undefined })` (as documented); set `disabled={false}` while the pointer is still on the link; move away and hover again → **the card never opens again**. JS path (no flag): it opens again after a fresh hover.
- The docs did warn me, in the `experimental_interestFor` prop cell: "Known Chromium bug: if `disabled` turns on and off again while the pointer or focus is on the Trigger, the link opens nothing afterwards." Credit for that. But it's buried in a table cell; it should be in the HoverCard "Browser notes" and in `concepts/experimental.md`.
- Severity: **bug** (upstream/flagged, documented).

### F12. A Popover opened by interest needs the Popup's id, which is owned (DX/docs)

- Docs (Popover "Other ways to open and close"): "a `<button interestfor>` of your own naming the Popup". But `Popover.Popup` owns `id`, and there is no example, no `useId`-style prop, no `Popover.Root id`.
- Workaround: `ref={(el) => setPopupId(el?.id ?? null)}` on the Popup, then render `{...{ interestfor: popupId }}` on my button (an extra render, and the button is inert until then). React 19.3's types don't know `interestfor` (spread to bypass).
- Behaviour once wired was right: opens on hover/focus (`beforetoggle`), closes on lost interest (`loseinterest`, an `InterestEvent`), survives re-renders. Severity: **DX**.

---

## Combobox / MultiSelect / form

Script `e2e/editor.mjs` (+ `scratch/lag2.mjs`, `scratch/repro.mjs`).

### F13. "Create new" option: the parent's explicit `inputValue` is overwritten with `""` (bug)

- Doing: the usual "Create agent “Zed”" option. Pick → `valueChangeAction("new:Zed")` → `await createAgent()` → `startTransition(() => { setValue(newId); setText("Zed"); })`.
- Expected (React Aria / Base UI / Downshift): the input shows "Zed" and the value is the new id.
- Got (Chromium and Firefox, deterministic): value = new id, but right after my transition the library calls `onInputValueChange("", { reason: "dismiss", event: undefined })`, and the field is empty. Minimal repro: `src/Repro.tsx` `CreateRepro`, route `/repro`; console shows
  ```
  [create-repro] onInputValueChange "Mango" reason=activate event=keydown
  [create-repro] onInputValueChange "" reason=dismiss event=undefined
  ```
- Why (my reading of the docs): "A parent that refuses a value gets the text and the selection reverted". Adopting a _different_ value counts as refusing, and the revert overrides an `inputValue` I set in the same transition, although the docs also say text set "together" with the value counts as its label.
- Docs: no create-new pattern anywhere in `combobox.md`.
- Workaround: make the create option's `value` the id the new record will get (`agent-zed`), so the parent adopts `next` unchanged: `src/TicketEditor.tsx` `NEW_PREFIX`/`slug`. Works in both engines.
- Severity: **bug** (or at least an undocumented trap with a silent data/UI mismatch).

### F14. Values set from outside: right labels only if you set the text too (docs OK, DX)

- Single Combobox: "Assign to me" sets `value` and `inputValue` in one update → correct label, survives blur, and ArrowDown then shows the full list (`query` is `""`). Exactly as documented.
- `Combobox multiple`: a chip added from outside before the listbox ever opened has `label === undefined` → the docs' own example (`label ?? code`) renders the raw id ("me"). After the listbox showed that option once, the chip relabels itself. Documented, but the docs example invites the bug; it should use an app label map.
- `MultiSelect.Value` with no children shows raw values ("bug, urgent") until the listbox has been opened once, then "Bug, Urgent!". Documented; but the default is a visible glitch on first paint of every edit form. Severity: **DX**.

### F15. A pick's committed value waits for the (closing) listbox's Suspense (nit)

- Controlled single Combobox with async results (`use()` under `<Suspense>`). First pick (Enter): the text updates at once, but the controlled `value` commits only after ~490 ms; later picks ~30 ms. It's the search for the new `query` (`""` after a pick) that suspends; the value transition is held by it even though the listbox is closing. `data-pending` stays on the Input meanwhile, so the hidden input is right; but a `value`-derived UI ("Assigned to Priya") lags. Severity: **nit**.

### F16. My own mistake worth a doc line: `<output>` inside a form is reset by the form (nit)

- In Firefox, after a form reset, my debug `<output>` showed stale text (form reset resets `<output>` to its default value behind React's back). I first logged this as a Combobox reset bug; it was mine. Not a library issue.

### F17. Form/Field: errors behave as documented (positive)

- `validate` → message shown after submit attempt with focus moved; server `errors.subject` shown and focused; `error` → `Form.Error`, retry allowed, cleared by next success; required Combobox after Clear → "Please fill out this field." with focus on the combobox (`aria-invalid="true"`); native reset dispatches `reason: "platform"` / `reset` event to Combobox, `Combobox multiple` and MultiSelect and restores labels. Keyboard-only flows (type, wait for async results, `autoHighlight` + Enter; Backspace removes last chip; MultiSelect ArrowDown/Space/Escape) all worked in Chromium and Firefox.

---

## Dialogs, toasts, drawer

Script `e2e/dialogs.mjs`, `scratch/reopen.mjs`.

### F18. Controlled Dialog close-and-reopen from code works (positive)
- Quick-view Dialog (`open` + `onOpenChange` only, as the "Controlled, opened by your app" recipe says). "Next" sets `null` then the next id in the same handler, or `null` then `setTimeout(…, 0)`: the `<dialog>` is never closed (no `close` event, no `open` attribute change), content swaps, focus stays put. With a 50/200/500 ms gap: `close` fires, then `showModal()` again, focus lands inside the dialog. Identical with `transition="dialog-fade"` on the Popup, Chromium and Firefox. No `onOpenChange` for code-driven closes (correct: not a fact).

### F19. My "Save & open next" lost focus to `<body>` (my bug; a doc hint would help) (nit)
- I disabled the focused "Save & open next" button while saving; since the dialog never actually closed (F18), nothing re-ran initial focus and focus fell to `<body>` inside an open modal. Not a library bug; a line in the Dialog recipe ("a reopen in the same tick does not move focus") would have saved me a debug session.

### F20. AlertDialog delete + Undo toast: as documented (positive), focus falls to `<body>` (docs)
- Initial focus on Cancel; failure → `details.reject()` keeps it open with my message; success closes; `toast({ action: { label: "Undo", action } })` with an Error Boundary around `Toast.Action` works; Undo shows `Undoing…` (pending) and closes with `onClose({ reason: "activate" })`.
- After deleting, the row (and the menu trigger the dialog would return focus to) is gone, so focus lands on `<body>`. The Context menu page explains this case well ("An item whose action removes or moves its own region must place focus itself"); the AlertDialog page, where it's most common, doesn't. Severity: **docs**.

### F21. Escape in a Combobox inside a Dialog: three presses to leave (positive, but surprising)
- Type "T-10" in the merge dialog's combobox: Escape #1 closes the listbox, Escape #2 reverts the edited text (consumed: the dialog stays), Escape #3 closes the dialog. All documented in the keyboard table; it's the APG behaviour. My first axe script assumed two.

### F22. Merge dialog: `Dialog.Form render={<Form.Root errors error />}` (positive)
- Field error ("closed ticket") keeps the dialog open and focuses the combobox; success closes it via `openChangeAction(false, { reason: "activate", event: SubmitEvent })`. Exactly the documented recipe.

### F23. Drawer: Apply/Cancel/backdrop/swipe behave as documented (positive)
- `Drawer.Close action` → `openChangeAction(false, activate)`; backdrop → `onOpenChange(false, dismiss, close)`; touch swipe down (Chromium CDP) → `onOpenChange(false, dismiss, pointerup)`.

---

## Development messages

### F24. Dev errors are excellent (positive), with one gap (DX)
Deliberate mistakes on `/mistakes` (Chromium dev). Every message names the part, the consequence and the fix:
- `Dialog.Root: \`open\` is set without \`onOpenChange\`. The browser can close this dialog without asking … Pass \`onOpenChange={setOpen}\` …`
- `Dialog.Root: an open was requested, but \`open\` is controlled and there is no \`openChangeAction\` to ask. …` (same for Menu.Root)
- `Combobox.Root: \`value\` / \`defaultValue\` is set but neither \`inputValue\` nor \`defaultInputValue\` is …`
- `Popover.Popup: rendered inside a <p>. The HTML parser closes the paragraph …`
- `HoverCard.Trigger: the trigger is not focusable …`, `Tooltip.Trigger: … not focusable`
- `Combobox.List / Dialog.Popup / Popover.Popup: … has no accessible name …`
- Gap: `style={{ display: "grid" }}` (or a class with `display`) on a Popup makes the **closed** popup visible; the skill warns about it, but there is no dev warning, although the library could check `getComputedStyle(popup).display` on a closed popover. Severity: **DX**.
- `Dialog.Close` rejects `onClick` at the type level (skill item 1). Good.
- In the real app (no deliberate mistakes): **zero** console errors/warnings in dev in Chromium and Firefox through every script.

---

## Mobile pass (Chromium, Pixel 7 emulation) — `screenshots/mobile-chromium-*.png`

### F25. Touch behaviour matches the docs (positive)
- Tap opens Menu, Menubar submenus (tap on SubmenuTrigger), MultiSelect, Combobox, Dialog. HoverCard and the interest Popover never open on tap (documented: supplementary content, nothing on touch). Long-press on a row opens the context menu at the finger (`openChangeAction(true, activate, pointerdown)`). Drawer swipe-to-dismiss works.
- The inline layout of 9 controls per row wraps badly on a phone — my CSS, not the library.

### F26. WebKit not testable here (env)
- `webkit.launch()`: "Host system is missing dependencies … libgtk-4.so.1, libgraphene-1.0.so.0, libevent-2.1.so.7, libopus.so.0, libgst*" (no sudo to install). Safari behaviour (e.g. `popover="hint"`, Tab order notes) is unverified.

---

## More probing

### F27. Menubar keyboard model (positive)
- Enter / Space / ArrowDown on a bar Trigger open with the first item focused (`click` / `keydown` events); ArrowLeft/Right between closed Triggers only moves focus; ArrowRight on a SubmenuTrigger opens the submenu (`keydown`), ArrowLeft closes it (`openChangeAction(false, activate, keydown)`), Enter on it opens it (`click`). Checkbox/radio items keep the menu open and flip `aria-checked` at once. Chromium and Firefox.
- One scary-looking log during my exploration (Enter on a Trigger opened and closed a menu in the same keystroke, and Enter then activated "New ticket") was my script: the pointer was resting where a menu appeared, so a submenu opened by "hover" under a stationary pointer. Not a bug.

### F28. Popups whose row is re-sorted under them (positive)
- "Live update" re-sorts the list so the row with an open popup moves to the top (keyed reorder). Row Menu and context menu stay open (the anchored menu follows its button); a HoverCard closes with `pointerleave` because the link moved out from under the pointer, and the card of the row that slid under the pointer opens. Sensible. No console output. Chromium and Firefox.

### F29. NumberField in a Field (positive)
- ArrowUp clamps at `max`; typing 9 keeps the draft with "Value must be less than or equal to 5." on blur; "abc" reverts; empty + submit → "Please fill out this field." with focus on the visible input; the hidden `type=number` input carries the form value.

---

## Verification summary

| Check | Chromium 159 | Firefox 159 | WebKit |
| - | - | - | - |
| `tsc -b` + `vite build` | pass (one 521 kB chunk warning) | | |
| Close reasons (`e2e/close-reasons.mjs`, 70 cases), dev + prod preview | all as documented | all as documented (right-click differs, F7) | not run (F26) |
| Interest (`e2e/interest.mjs`), dev + prod | JS path ok; `experimental_interestFor` ok except F11 | JS path ok | – |
| Combobox / MultiSelect / Form (`e2e/editor.mjs`), dev + prod | pass after F13 workaround | pass after F13 workaround | – |
| Dialog close & reopen, merge, delete+Undo, drawer (`e2e/dialogs.mjs`, `scratch/reopen.mjs`), dev + prod | pass | pass | – |
| axe-core with 19 popup states open (`e2e/axe.mjs`) | **0 violations** in every state | – | – |
| Console, real app, dev + prod | **0** errors / warnings | **0** | – |
| Console, `/mistakes` page | dev: 12 precise errors (F24); prod: silent | – | – |
| Mobile (`e2e/mobile.mjs`, screenshots in `screenshots/`) | Pixel 7 emulation: touch, long-press, swipe ok | 412×839 touch viewport ok | – |

## Close reasons (what the app received; identical in dev and prod)

`fact` = `onOpenChange(false, …)`, `request` = `openChangeAction(false, …)`. Format: reason / `details.event.type`.

| | Escape | Tab out | Click focusable outside | Click blank outside | Right-click outside | Other |
| - | - | - | - | - | - | - |
| Menu (button) | fact dismiss / toggle | fact dismiss / focusout | fact dismiss / focusout | fact dismiss / toggle | fact dismiss / contextmenu | Trigger: request activate / click; item: request activate / click + submenu fact dismiss / toggle; page scroll: stays open (documented) |
| Context menu | same | same | same | same | same | page scroll: fact dismiss / scroll; right-click another row: moves to that row's menu |
| Menubar | same | same (focus moves past the bar) | same | same | same | ArrowRight switch: old fact dismiss / focusout, new open activate / keydown; hover switch: old focusout, new activate / pointermove |
| NavigationMenu (library mode) | fact dismiss / toggle | Tab past last link: fact dismiss / focusout | fact dismiss / focusout | fact dismiss / toggle | **Chromium: stays open, no call**; Firefox: fact dismiss / toggle | Trigger: request activate / click; link: request activate / click |
| HoverCard | fact dismiss / keydown | fact dismiss / blur | fact dismiss / pointerdown | fact dismiss / pointerdown | fact dismiss / pointerdown | pointer leave: fact dismiss / pointerleave (`loseinterest` with the flag); `disabled`: fact dismiss / undefined |
| Popover (Trigger) | fact dismiss / toggle | (Tab stays inside) | fact dismiss / toggle | fact dismiss / toggle | **Chromium: stays open**; Firefox: fact dismiss / toggle | Trigger, Close: request activate / click |
| Popover (interest) | fact dismiss / toggle | lost interest: fact dismiss / loseinterest | | fact dismiss / toggle | | pointer leave: fact dismiss / loseinterest |
| Combobox | fact dismiss / toggle | fact dismiss / focusout | fact dismiss / focusout | fact dismiss / toggle | Chromium focusout / Firefox toggle | pick (click / Enter): request activate / click / keydown |
| MultiSelect | fact dismiss / toggle | fact dismiss / focusout | fact dismiss / focusout | fact dismiss / toggle | Chromium focusout / Firefox toggle | Trigger: request activate / click; pick: stays open (documented) |
| Dialog (controlled, `onOpenChange` only) | fact dismiss / close | (modal) | – | backdrop (`lightDismiss`): fact dismiss / close | – | Close part: fact **activate** / click (documented "nothing waits" shape); `Dialog.Form` submit (with `openChangeAction`): request activate / submit |

Every cell matches the component page's table or prop description, except where the docs are silent (F7 right-click on Popover/NavigationMenu; F8 submenu hover-open event).

---

## What was pleasant

- **The docs are right.** I checked about 100 documented behaviours (close reasons, event types, focus return, Escape layering, reset reasons, pending/rollback) and only found the F13 gap. The close tables on HoverCard, NavigationMenu and Context menu read like test specs, and they pass.
- **Dev messages** (F24) are the best I've seen in a headless library: part name, consequence, fix.
- **Accessibility out of the box**: zero axe violations with every popup open, correct focus return, APG keyboard models, no ARIA to write myself.
- **Action props + `details.reject()`** made "optimistic, roll back on a 10% failure, show a toast" a 5-line pattern everywhere (menu checkbox/radio, items, AlertDialog, toast Undo, TextField).
- **Platform-first**: popovers, `<dialog>`, anchor positioning; no portals, so everything is in the DOM where I put it, and the row re-sort case just worked.
- Zero console noise in a ~1.2k-line app across two engines, dev and prod.

## How the skill felt

Accurate, and it pre-empted real mistakes (`optimizeDeps`, `display` on popups, `Dialog.Close` with no `onClick`, open a dialog from a menu item via `render={<button onClick>}`, `useActionState` inside the Dialog). But it is a wall: 24 numbered "things agents get wrong", several of them 300+ words, plus a dense "Mental model". I read it twice and still went back to the component pages for every popup. It would be more usable as (1) a 1-page "rules" core and (2) per-topic sections (overlays, forms, combobox) the agent loads on demand. It says nothing about "create new" combobox options (F13) or interest popovers (F12), the two places I got stuck.

## Top 5 changes I'd want

1. **Combobox: let a controlled parent replace the value and text together after an async create** (F13), and document a "Create “…”" recipe.
2. **An observe-only open/close callback** that sees requests (Trigger, item, Close) without becoming an action that waits behind every pending save (F5).
3. **Consistent right-click-outside behaviour**: close Popover and NavigationMenu panels on right-click in Chromium too, as Menu already does, or document it on those pages (F7).
4. **Interest popovers: a supported way to wire `interestfor`** (an `id` prop on the Popup, or a `Popover.InterestTrigger`), plus an example (F12). And surface the `experimental_interestFor` + `disabled` Chromium bug in Browser notes, not only in a prop cell (F11).
5. **Labels for values set from outside**: an `itemToLabel`/`getLabel` on Combobox multiple and MultiSelect (or fix the docs example that renders raw ids), and a dev warning for `display` on a Popup (F14, F24). Plus a shorter, layered skill (F3).

## Verdict

Yes for an internal tool. For a customer-facing app I'd want one more beta: the create-new Combobox trap (F13) is the only real blocker I hit, and it has a clean workaround; WebKit/Safari is unverified here.
