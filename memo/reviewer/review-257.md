# Review: dev/257 (two-step mount of a closed Popup, #257)

Reviewed 2026-12-01 at origin/dev/257 ee0d4035 (4 commits on deecf6d2).

**Verdict: acceptable with minor fixes.** The mechanism is sound and the rows are real
(they fail without the fix). One should-fix: a development check silently lost for the
most common case. No blocker.

## What was checked

- `useTwoStepMount` (`internal/overlay/overlay-popup.tsx`) and the six callers
  (`useDialogPopup`, Popover, HoverCard, Menu, Combobox, MultiSelect).
- Every reader of `popupRef` / `getElementById(ids.popup)` in Root, Trigger and Popup code,
  sorted into handlers (fine: they only run after an event), effects that run on every commit
  (fine: the apply effect, Menu's move effect), callback refs (fine: listeners attach in
  step two) and effects with stable deps (one found, below).
- react-dom 19.3 source: `commitDeletionEffectsOnFiber` runs `HookInsertion` destroys
  unconditionally (also for a hidden subtree), so the `popupsInStepOne` count cannot leak on
  unmount; StrictMode does not double-invoke insertion effects; the layout-effect re-run under
  StrictMode calls `setRendered(true)` twice, idempotent.
- Render-time switch `if (!rendered && opening) setRendered(true)`: own-state update during
  render, derived from props/state, no side effect, idempotent, terminates. Discarded with the
  render if the render is thrown away, which is correct (it is recomputed).
- Hydration (`useHydratedMount()` in the initialiser), JS-free (`isLibrary`), open at mount,
  hidden `<Activity>`, StrictMode, `keepMounted`, `transition` toggling after mount (once
  `rendered` is true it stays true; toggling is the pre-existing remount), #247 layer gate
  (apply effect runs every commit, so step two picks the element up), CSP path #231 (client
  mounts never withhold), aria-controls #236/#241 (List presence, independent of the Popup
  element), `commandfor` / `popovertarget` / `interestfor` (id references; only the
  view-transition window can see them dangling).

Runs (scratch worktree): jsdom `two-step-mount.test.tsx` + `transition-boundary.test.tsx`
143/143; full jsdom green apart from `directives.test.ts` (needs a build); Chromium
`two-step-mount`, `transition-boundary`, `popover` browser files 219 passed; Chromium
dialog/popover/menu/hover-card/alert-dialog/internal browser files 565 passed; Firefox
`two-step-mount.browser.test.tsx` 123/123.

Mutation checks:
- Initialiser forced to `true` (old behaviour): jsdom 50 of 112 rows fail; Chromium: every
  "closed, placed by ... : no view transition" row fails. Good.
- `popupsInStepOne.current++` removed: the 5 Trigger / ContextTrigger rows fail. Good.
- Render-time switch removed: only the 8 jsdom "controlled open under a hidden <Activity>"
  rows fail. The browser rows "a mount commit that runs a view transition of its own" pass in
  Chromium **and** Firefox without it (see should-fix 2).

## Should-fix

### 1. AlertDialog's "no description" development warning is lost for a two-step Popup

`packages/ui/src/internal/use-name-warning.ts:157-197` (`useShownDescriptionWarningDev`),
called from `alert-dialog/alert-dialog-popup.tsx:70` with `ctx.popupRef`.

The effect reads `element.current` once and its deps are `[element, message]`, both stable.
In a two-step mount its passive effect runs in step one (React flushes the mount commit's
passive effects before the step-two sync render; the jsdom rows log `effect:null`), finds
`null`, returns, and never runs again. So the `toggle` / `close` listeners that judge the first
showing are never attached.

Scenario: `<AlertDialog.Root defaultOpen={false}><AlertDialog.Trigger/><AlertDialog.Popup
transition="fade"><AlertDialog.Title/>...<AlertDialog.Cancel/></AlertDialog.Popup>` without a
Description, mounted on the client (Testing Library `render` is enough). Open, Cancel: no
"AlertDialog.Popup: the alert dialog has no description" error. Same tree without
`transition`: logged. Probe (jsdom, a copy of the existing "library mode: not before the first
showing; logged when it ends" row with `transition="fade"`): fails with `expected [] to have a
length of 1`; passes with the initialiser forced to `true`.

Why it matters: this is the APG check for alert dialogs, and `transition` + mounted closed on
the client is the typical case (the #245 table row). Fix: key the effect on the element (the
`dialog` state `useDialogPopup` already keeps, or a callback ref), and add the row above to
`alert-dialog.test.tsx` or `two-step-mount.test.tsx`. Worth a sweep rule in conventions 5.1
"For implementers": "an effect that reads the popup element must not have deps that stay
equal from step one to step two".

### 2. The browser row for "an open asked for in step one" does not exercise the switch

`internal/overlay/two-step-mount.browser.test.tsx:345-390` and the CHANGELOG implementation
entry ("Browser row: ... a Trigger click ... (after the update callback, before step two)").

With the render-time switch deleted, all three rows (Dialog, Popover, Menu) still pass in
Chromium and Firefox. The click's discrete-event flush processes the pending sync step-two
update in the same render, so `rendered` becomes `true` by the state update, not by the
switch. The only row that needs the switch is the jsdom hidden-`<Activity>` one. The row is
still useful (no warnings, the popup opens), but the comment and the changelog claim coverage
it does not provide, and conventions 5.1 presents the view-transition window as the main way
an open reaches step one. Fix: reword the row's comment and the changelog note to say the row
checks that a click in the window opens the popup (whatever path ends step one), and that the
switch is pinned by the hidden-`<Activity>` jsdom row. Optional: say in 5.1 that outside a
hidden `<Activity>` the switch is defensive (the sync step-two update is always in the same
batch as an open's first render).

## Nits

- `menu/menu-context-trigger.tsx:198-203` and the CHANGELOG say the step-one window is "a
  frame at most". Under a hidden `<Activity>` it lasts until the reveal (the jsdom row at
  `two-step-mount.test.tsx` "Menu.ContextTrigger ..." uses exactly that). Before #257 the
  right-click there was `preventDefault`ed and opened a popover inside a hidden subtree (nothing
  visible); now the browser menu shows. Arguably better; say it in the comment.
- TransitionsPage `#closed-popups` and SKILL.md: "a callback ref, which is called once with the
  element". In development StrictMode React 19 calls a ref callback attach/detach/attach on
  mount; the StrictMode row checks one element, not one call. "is called with the element once
  it exists" would be exact.
- Conventions 5.1 "Mounts that still start a view transition" does not list `transition`
  changing from `undefined` to a value on a mounted Popup inside a transition (the remount
  places a boundary). Pre-existing and documented on the prop ("remounts the element"), but the
  table claims to be the list.
- `hover-card-popup.tsx`, `menu-popup.tsx`, `multi-select-popup.tsx`: the
  `useTwoStepMount` import is inserted out of the file's import grouping. Cosmetic.
- Every client-mounted closed Popup with `transition` now costs one extra synchronous render +
  commit after its mount (batched across Popups of one commit). Fine, but worth a line in the
  release note for a list of hundreds of rows each with an AlertDialog.

## Docs

`#closed-popups`, component `transition` texts (Dialog, AlertDialog, Drawer, Popover,
HoverCard, Menu, Combobox, MultiSelect) and SKILL.md match the behaviour, apart from the
callback-ref nit. Anchors `#input`, `#closed-popups`, `#background-updates` exist.
