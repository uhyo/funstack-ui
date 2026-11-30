# Friction log: Tracker on @funstack/ui 0.1.0-beta.4

App: Vite 8.4 + React 19.3.1 + TypeScript 7.0.2 + TanStack Router 1.170.46 (code-based routes), SPA, no SSR.
Skill installed with `SKILL_INSTALL_PATH=.claude/skills npx funstack-ui-skill-installer` (worked first try).
Docs used: the bundled Markdown in `node_modules/@funstack/ui/dist/docs/` plus the `.d.mts` declarations.
Compiled JS of the library: never read.

Engines: Chromium 159 and Firefox 159 (Playwright 1.65), dev server and `vite preview`. WebKit 27.2 could not launch
(host is missing `libgtk-4.so.1`, `libgraphene-1.0.so.0`, `libevent-2.1.so.7`, gstreamer libs); not tested.

Severity scale: blocker / bug / docs / DX / nit. "Bug" means wrong behaviour of the library or of what it
recommends, not my mistakes (those are listed at the end, because the skill or docs covered most of them).

---

## 1. A pending save holds the command palette's results, and every menu, for the length of the save — bug (design-level)

- **Doing:** the board's "Move to" submenu item ran `action={async () => { await api.moveIssue(); startTransition(...) }}`
  (the documented pattern: the item shows `data-pending`, a failure calls `details.reject()` and keeps the menu open).
  Then I pressed Ctrl+K and typed into the palette.
- **Expected (Radix / Base UI / React Aria):** a save in one card never delays a popup somewhere else.
- **Happened:** the palette Dialog opened at once (I open it urgently, as `concepts/action-props.md` "Open your own
  controlled overlay urgently" says), but the Combobox listbox inside it opened **1816 ms (Chromium) / 1848 ms
  (Firefox)** after the first keystroke with a 1.5 s save pending. Same for everything the library opens in a
  transition: a Collapsible 1554/1529 ms, the NavigationMenu panel 1833/1855 ms, a Menubar menu 1834/1858 ms (measured
  with a 1.5 s `Select` save pending; `tests/held.mjs`, `tests/held2.mjs`). At the brief's 300–1000 ms latency
  every save delays every menu in the app by up to a second.
- **Docs:** the general rule is documented well (`concepts/action-props.md` "Pending actions hold other transitions",
  skill item 3). But the palette recipe (`components/combobox.md` "A command palette") only covers the Dialog's
  urgent open; nothing says the listbox inside it is still held, and there is no way to open a Combobox listbox
  urgently.
- **Workaround:** made the card move a background save: `action={() => { void runMove(); }}` with my own
  `data-moving` flag, toast on failure. The menu now closes at once and the palette's listbox opens in 65 ms. Cost:
  no `data-pending` on the item, no `details.reject()`, my own rollback and error UI. In practice "await only when
  the UI must wait" means "almost never await" in an app with popups, which defeats much of the action-prop model.

## 2. Keystrokes are lost when a background update moves a `<ViewTransition>` boundary while the user types — bug (React + docs)

- **Doing:** typing into the palette's Combobox (controlled `inputValue` + `onInputValueChange`) while a card-move
  save finished behind the modal and moved the card (wrapped in React's `<ViewTransition name share update enter exit>`,
  every map ending in `default: "none"`).
- **Expected:** no lost characters.
- **Happened:** one character lost per move: Chromium 6/6 runs, Firefox 3–4/6 (25 ms key delay;
  `tests/lost.mjs move`). Example: typed `go to settings and open tr-105 quickly`, got
  `go to settings and pen tr-105 quickly`. My `startViewTransition` counter shows React **does** call
  `document.startViewTransition` (with no types) for these commits, even though every class resolves to `"none"`
  and I skipped `addTransitionType("card-move")` while a text field was focused. Bisected: a bare
  `<ViewTransition name share={{ "card-move": "card-move", default: "none" }} default="none">` around a plain `<li>`
  reproduces it (4/6 Chromium, 2/6 Firefox); the same card without the boundary loses nothing (0/6); library parts
  alone (a `Menu.Popup` with `transition="pop"` or `"none"` mounting in the move) lose nothing.
- **Docs:** `concepts/transitions.md` "Input during a view transition" point 3 names the symptom, and line 23 says any
  value including `"none"` starts a document view transition when a library part mounts. But the advice "do not
  start view transitions while the user types" is not actionable when the transition comes from an async completion
  the user did not trigger, and nothing connects "`"none"` still starts one" with "and that eats keystrokes". The
  Accordion "siblings" recipe (`move` map with `"auto"` on every Item) is the kind of thing that will hit this.
- **Workaround:** the board renders the cards **without** any `<ViewTransition>` boundary while the palette is open
  (a context from `Layout`); 0/6 lost after that in both engines, dev and prod. A focus-based version
  (`focusin`/`focusout`) broke the board's menus in Firefox because closing a `<dialog>` fires no `focusout` there,
  so the remount happened on the next click and closed the menu it opened.

## 3. `getting-started.md` still describes the pre-beta.4 `transition` semantics — docs

- `getting-started.md` line 116 ("What the components share"): "`transition` ... forwarded to the part's
  `<ViewTransition default>`". `concepts/transitions.md` lines 13–21 and 137–147 say a string now answers only this
  instance's own dispatches and mount/unmount, and is not passed as `default`. The skill's mental model (line 21)
  matches transitions.md. A reader who starts at Getting started gets the old model.

## 4. Router-driven changes never animate, and there is no TanStack Router guidance — docs

- **Doing:** Tabs controlled by `?tab=` (the "Controlled by a router" recipe, `valueChangeAction={(next) => navigate(...)}`),
  Panels with `{ "fsui-tabs-next": "slide-left", "fsui-tabs-prev": "slide-right", default: "none" }`.
- **Happened:** clicks and arrow keys slide (the library's dispatch carries the types). Browser Back/Forward switches the
  panel with no animation (0 view transitions). TanStack Router updates are urgent (a tab switch took 45–98 ms while a
  1.5 s save was pending, so they are not transitions at all), so there is no transition to `addTransitionType` into.
- **Docs:** concept guides exist for FUNSTACK Router, React Router framework mode and Next.js; TanStack is mentioned only
  for Start + CSP. A paragraph "TanStack Router SPA: navigation is urgent, so controlled parts do not animate on
  Back/Forward and are never held by pending actions" would have saved me an hour.
- **Workaround:** accepted it.

## 5. `Dialog` has no light dismiss by default — nit

- Clicking the palette's backdrop did nothing; Radix and Base UI close on an outside click by default. Documented in the
  Dialog props table (`lightDismiss`, default `false`, follows `<dialog>`). Added `lightDismiss`. Worth one line in
  the skill's "Things agents get wrong", since every agent coming from Radix will assume it.

## 6. A Button's `transition` string does not animate its unmount when an ancestor element is removed — docs

- **Doing:** "Close issue" `<Button transition="fade">` inside `<div className="close-issue">`; on success the whole div is
  replaced by "This issue is closed."
- **Happened:** 0 view transitions on success (the failure path, which only changes the label, animates: 1 VT with
  `fsui-button`). This is React's rule (an exit plays only for a boundary at the top of the removed subtree), but
  `components/button.md` ("and the Button's own mount and unmount") and `concepts/transitions.md` line 17 ("its own
  mount and unmount, whatever caused them") read as if it always animates.

## 7. Toast `limit` (3) hides an Undo toast behind success toasts — DX

- After three "TR-10x moved" toasts, a "TR-106 deleted / Undo" toast was queued and invisible; my test could not find the
  Undo button. Documented (`components/toast.md`: "`limit` (default 3) ... nothing is dropped"). Rendering `queued`
  ("+N more") is my job; I added it. Suggestion: let `priority: "high"` or a toast with an `action` jump the queue, or
  say in the Undo recipe that low-value toasts can starve it.

## 8. Focus lands on `<body>` after a keyboard "Move to" — nit

- Moving a card with Enter in the submenu remounts it in another column; the menu returns focus to its Trigger, which no
  longer exists, so focus goes to `<body>`. App's responsibility, but the context-menu page could mention that an item
  whose action removes or moves the region must place focus itself.

## 9. Dev warnings use `console.error` — nit

- `NavigationMenu.Popup: \`transition\` has no effect in JS-free mode ...`(logged 4 times on page load, StrictMode) and`Drawer.Popup: a press in a vertically scrolling element of this side drawer did not start a swipe ...`were both
  **excellent** messages that told me the exact fix, but`console.error`makes them look like crashes in a test log
  that fails on console errors.`console.warn` would fit a hint.

## 10. Headless parts render nothing usable until you copy the docs' CSS — DX

- Slider (`--slider-value`, `--slider-start`, `--slider-end`), Progress (`--progress-value`) and `Tabs.Indicator`
  (anchor positioning) show a thumb stuck at 0 / an invisible fill / no indicator until you copy the page's stylesheet.
  Documented ("Nothing is positioned by the library"), and the skill says to read each page, but the Anatomy blocks do
  not show the one or two CSS lines that make each part appear. I guessed `--progress-percentage` first.

## 11. A pending `Menu.Item` keeps its menu open — DX

- Documented ("closes when it settles"), and right for Delete with a confirm. For "Move to" it means the menu sits open
  with "Moving to Done…" for up to a second, and holds the rest of the app (item 1). I wanted "close now, show pending on
  the region": no prop does that. `Menu.ContextTrigger` carries `data-pending` only while an _open_ is in flight.

## 12. Things I got wrong and the docs/skill caught (for completeness, not library bugs)

- `transition` on a JS-free `NavigationMenu.Popup` (skill item 21 says it; the dev warning told me again). Fixed with
  `defaultOpen={false}` on the Item.
- Drawer list without `overflow-x: hidden` (the starter stylesheet has it; the dev warning caught it).
- My `.label` class for board pills collided with my form labels; my avatar colours failed contrast and my
  `aria-label` on the avatar button did not contain its visible initials (axe). All fixed; axe is now clean.
- Firefox "swipe did not close the drawer": my Playwright drag went to negative x; Firefox clamps it. A drag inside the
  viewport closes the drawer in both engines.

---

## What was pleasant

- **The action model is coherent.** `details.reject()` + a toast gave me rollback without Error Boundaries in Select,
  MultiSelect, Switch, RadioGroup, CheckboxGroup, Slider, Toggle, ToggleGroup, TextField and the Toast Undo; every one
  rolled back correctly in both engines.
- **View transitions just worked where the library owns the change:** Tabs slide left/right from `fsui-tabs-next/prev`,
  Accordion open with siblings moving via the `"auto"` map, Collapsible fade, Menu/HoverCard/MultiSelect/NavigationMenu
  pops, palette close via `addTransitionType("fsui-dialog-close")`. Zero unexpected `startViewTransition` calls in
  every "should not animate" scenario (see report).
- **The palette recipe** (one-Escape handler, `autoHighlight`, urgent open) was copy-paste correct.
- **Clicks during and right after transitions** landed on their targets in both engines (thanks to the documented
  `::view-transition { pointer-events: none }`).
- **No console noise:** zero errors or warnings in the final dev and prod runs in both engines; axe-core found 0
  violations on 12 page/popup states once my own CSS was fixed.
- TypeScript 7 typechecked the whole thing with no friction; `onKeyDown` missing from `Combobox.Input`'s type pushed
  me to the `render` element exactly as documented.

## How the skill felt

Dense but accurate; it is the best agent skill I have used for a UI library. "Things agents get wrong" pre-empted at
least six mistakes (no `onClick`, no `startTransition` around actions, `details.valid`, `whilePending="ignore"`,
`optimizeDeps.include`, `useOptimistic` for "Preparing…"). Two gaps: it presents "a pending save holds every menu"
as an item among 22 rather than as the central design constraint it turns out to be, and it says nothing about
keystroke loss from boundaries that resolve to `"none"`. It is also long: item 21 alone is 120 words.

## Top 5 changes I'd want

1. A way to keep library popups responsive while an unrelated action is pending (an urgent-open option for
   Combobox/Menu/Popover, or a documented per-component escape hatch), or at minimum a warning on the palette recipe.
2. Document, prominently, that any `<ViewTransition>` boundary that enters/exits/moves starts a document view
   transition even at `"none"`, that it can eat a keystroke, and a recipe for background updates while typing.
3. Fix `getting-started.md` line 116 to the beta.4 `transition` semantics.
4. A TanStack Router (SPA) guide: urgent navigation, Back/Forward not animating, `Link` as `render` (which worked
   everywhere: NavigationMenu.Link, HoverCard.Trigger).
5. Show the minimal positioning CSS in the Anatomy of Slider, Progress and Tabs.Indicator; log dev hints with
   `console.warn`.

## Verdict

Not yet for production: the components themselves behaved correctly in every test, but "any pending save delays every
popup" and "background updates can eat keystrokes" force an app with frequent saves to give up most of the action-prop
benefits (pending, rollback) to stay responsive.
