# #259: nested popups vs. what hides around them

Architect notes, 2026-12-01. Design on `design/259`: the rule is conventions 3.9.16
(`design/overlay-open-state.md`), the mechanism `popover.md` 2.5 ("after the enclosing layer"),
the decision record and test plan the `#259` entry of `design/CHANGELOG.md`. This file keeps
what led there.

## Probes

`probes-259/`: `raw.browser.test.tsx` (platform only), `library.browser.test.tsx` (the library,
today and with the prototype), `prototype.diff` (against `use-apply-open-state.ts` at 0be3eb5a),
`output-raw.txt`, `output-off.txt` (unchanged behaviour), `output-on.txt` (prototype),
`suite-with-prototype.txt`. To re-run: apply the diff, copy the two test files into
`packages/ui/src/__probe259/`, then
`VITE_P259=off|on FUNSTACK_BROWSERS=chromium,firefox npx vitest run --project browser src/__probe259/`.
Each file reports through a failing `report` row. Chromium and Firefox gave the same lines
except where noted. WebKit not run (host libraries missing locally).

The prototype has two changes only: the apply effect's hide steps out the popups inside for a
popover container too (the `!hiddenByLayerShow` condition dropped), and a cleanup that schedules
a microtask which steps the popup out when its effects are still disconnected and its element is
still in the document (marking `refusedFact` so the next direct show moves no focus).

## Platform facts (raw)

- A1/A6: `outer.hidePopover()` hides the nested `auto` popover first; its `beforetoggle` fires
  before the outer's, and it is already hidden when the outer's `beforetoggle` runs. Nothing to
  intercept from the outer's events.
- A2: inner hidden by script first, then the outer: focus (which was in the inner) still returns
  to the outer's invoker. Same as without the step.
- A3: a popover whose ancestor becomes `display: none` stays `:popover-open` (width 0) and takes
  Escape. (Both closed on one Escape here: close watchers created without user activation are
  grouped. Not a nesting fact.)
- A3b / A8: a press inside the outer popup, or on the outer's invoker, light-dismisses the inner
  only.
- A4: `hidePopover()` of an `auto` popover leaves a `manual` popover inside it shown.
- A5: a press outside hides inner then outer, a `toggle` each.
- A9: `show()` of an `inert` non-modal dialog: Chromium blurs the focused element (focus on
  `<body>`), Firefox leaves it. `showModal()` blurs in both.
- A10: a popover inside a `<details>` that closes, or inside `hidden="until-found"`: stays
  `:popover-open`, `checkVisibility()` false, takes Escape. Both engines.
- A7 is not a fact about `close()`: the row's `n.show()` hid the popover first. Ignore it.

## The library today (output-off)

- B1, Popover in a Popover closed through `open={false}`: `keepMounted` without `transition`:
  inner `onOpenChange(false, dismiss)`, state closed, not back on reopen. `keepMounted` with
  `transition`: no call, state open, back on reopen. Without `keepMounted`: a call without
  `transition`, none with it; the inner remounts from `defaultOpen` either way.
- B2, `keepMounted` Tabs panel switched away (on the page, in a Dialog, in a Popover): the
  inner Popover / Dialog stays shown (width 0), a modal Dialog stays `:modal`. An Escape then
  hides the invisible popover with no callback (its listeners are detached), so state says open
  and the DOM says hidden.
- B3: the same for a Suspense fallback shown again.
- B4, Menu or Combobox with focus inside, `keepMounted` container closed by the library: in a
  Dialog no call and back on reopen (#258); in a Popover `dismiss` and closed.
- B5, submenu open, root closed by the library: `dismiss` without `transition`, nothing with it;
  `keepMounted` + `transition`: the submenu comes back on reopen.
- B8: a JS-free Popover in a `keepMounted` Dialog that closes, a hidden Tabs panel, a collapsed
  Collapsible: stays `:popover-open`, not rendered.
- B9: a library Popover / modal Dialog in a Collapsible that closes: stays shown, the Dialog
  `:modal` (page inert, nothing to see). B9b: a `defaultOpen` Popover mounted in a closed
  Collapsible is shown (invisible) at mount.

## With the prototype (output-on)

- B1: all six variants the same: no call, state open, back on reopen.
- B2: hidden with the panel, not `:modal`; back when the panel is selected again, no call. Focus
  stays on the tab for a Popover (both engines) and for a non-modal Dialog in Firefox; Chromium
  moves it to `<body>` (A9), hence the "focus it again" rule. A modal Dialog takes focus.
- B3: stepped out at the fallback, back at the reveal, no focus move. (The reveal in the row is
  a re-render: under Testing Library's `render` the retry of a resolved `use()` did not come,
  the harness trap noted in `257-notes.md`.)
- B4: Menu and Combobox behave like Popover in both container kinds (no call, back on reopen).
- B5: no call in any variant: this is what the Menu exception is for.
- B6 StrictMode `defaultOpen`: one `toggle`, initial focus as before. B7 unmount while open: no
  `beforetoggle`.
- B8, B9: unchanged by the prototype (not covered by it): panels and JS-free popups need the
  parts of the design that were not prototyped.
- Existing suites with the prototype: jsdom all green but one Menu row; browser (Chromium and
  Firefox; `src/internal`, popover, menu, dialog, combobox, hover-card, navigation-menu, tabs,
  menubar, multi-select, drawer, alert-dialog: 1644 tests) 4 failures, all the two Menu submenu
  rows that expect the submenu's `dismiss` when the root closes.

## Decisions and what was weighed

1. One rule for both container kinds: Dialog's (keep, step out, come back). The other uniform
   choice, "a container that closes closes what is inside as `dismiss`", would undo #258 and
   call `onOpenChange` for something the user did not do; the user's stated starting view was
   the first.
2. The library steps out before every hide it makes, fact hides included, not only the apply
   effect's. Leaving the fact hides to the platform would make a `manual` HoverCard keep its
   nested popups and a `hint` one dismiss them, and a non-modal Dialog's JS Escape keep them
   while a Menu's Tab-out dismisses them.
3. Platform hides stay facts for every popup they hide. No way to tell "hidden because the
   container was" from "dismissed" at the `toggle`, and for a press outside the user did press
   outside each.
4. Menu submenus close with the parent menu: the one exception. With the uniform rule a
   `keepMounted` menu reopened with a submenu, focus in the submenu's first item.
5. Combobox, MultiSelect, root Menu, NavigationMenu panels: no exception. Considered: "focus
   leaving while stepped out closes them in state" (their own rule). Dropped: the focus move is
   the container's hide, not the user; #258 already pinned Combobox and Menu coming back in a
   Dialog; the case needs a programmatic close with focus inside. But the existing branches
   for "intended open, not shown" (NavigationMenu's focus-leave `requestClose`, Menubar's
   supersede) must not fire for a stepped-out popup: found by reading
   `navigation-menu-item.tsx`, not probed.
6. Boundary hide: keep open, come back, no focus move. Closing instead would make a transient
   fallback or a tab switch lose state that `<Activity>` exists to keep.
7. Self-detection through a microtask scheduled in the layout cleanup. A cleanup of a
   `[]`-deps effect that hides synchronously cannot tell StrictMode's simulated unmount (not
   measured; by React's documented behaviour), and would hide and re-show a `defaultOpen`
   popup in development.
8. Panels as layers (details, until-found): effects stay connected there, so 7 does not apply.
   Not prototyped.
9. JS-free popups: hidden means closed; no come back (the library never shows a JS-free popup).
   Not prototyped.

## Left open

- JS-free containers (a JS-free Dialog closed by the browser with a popover open inside): the
  same invisible top-layer popup, by plain HTML. Needs a JS-free Popup to act on its own
  `toggle` / `close`; out of this design.
- A9 may also affect the existing refused re-open of a non-modal Dialog (#156) in Chromium:
  `showWithFocus`'s `inert` does not stop Chromium from clearing focus on `show()`. Not checked
  against the existing rows.
- Tooltip inside a hidden boundary or panel: not probed.
- WebKit: nothing here was run in it.
