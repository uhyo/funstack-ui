# Review: docs/252 (79b5253a, c1d2dc39), dogfood 8 docs fixes

Verdict: **acceptable with minor fixes**. No blocking findings. Two should-fix items (the React
Router page now contradicts itself; the new AlertDialog/Dialog recipes open urgently but their
Cancel/Close still waits, unsaid) and a few nits.

Checks run on the branch (worktree): `pnpm format:check`, `pnpm lint`, `pnpm typecheck`,
`pnpm build` (docs included; `components/menu.md` has the `#open-from-item` section) all pass.

## Verified against source

### React Router 8.5.3 (dogfood8 app node_modules)

- `RouterProvider` (`lib/components.js:155-161`): `flushSync` option -> `flushSync`; else
  `useTransitions === false` -> plain `setStateImpl`; else (`undefined` **and** `true`)
  `React.startTransition`, plus `setOptimisticState` only when `=== true`. Same in the
  view-transition path (`:236-241`). `HydratedRouter` forwards `props.useTransitions` unchanged
  (`dom-export/hydrated-router.js:168`). RR's own JSDoc (`lib/components.d.ts:204-221`) documents
  the three modes: "When left `undefined`, all state updates are wrapped in
  `React.startTransition`". Branch claim correct.
- `<Link>` / `<Form>` wrap the navigate call itself in `startTransition` only when
  `useTransitions` is truthy (`lib/dom/lib.js:496, 634`): that is what `true` adds (a long async
  transition for the whole navigation), besides `useOptimistic`.
- `completeNavigation` (`lib/router/router.js:343`) pushes history **before** `updateState`, so
  the URL changes before the route renders. Correct. The post-loader call (`:589`) passes no
  `flushSync`; `flushSync` is reset to false after an action (`:582`) and only reaches the
  "loading" state update (`:795`), hash-only and 404 commits, and the no-loader short circuit,
  which is skipped whenever `init.dataStrategy` is set (framework mode always sets one).
- **Reconciliation.** The writer-240 measurement ("For" bullet: without the flag `fetcher.state`
  stays old until the action settles) is right: with the prop omitted, fetcher state updates are
  `startTransition` updates, held by the pending Form.Root action. The old sentence "React Router
  8 still leaves it off by default" is the wrong one: the default is a third mode, not `false`.
  The branch added the correct paragraph but kept the old sentence, so the page now contradicts
  itself (S1).

### Urgent patterns (library source)

- Render merge: element handlers run first (`internal/merge-props.ts:287-288`, `layer` with
  `overFirst`). Menu item keyboard: Enter/Space `preventDefault` then `currentTarget.click()`
  (`menu/use-menu-item.ts:58-68`), so the `render` element's `onClick` runs for keys. Correct.
- Disabled: the click path cancels after the element's handler ran (`use-menu-item.ts:47-52`);
  the key path returns **before** `click()` (`:63`), so the handler runs on a disabled item for a
  pointer click only (N2).
- `queueMicrotask`: callback runs after the `startTransition` scope returned; probe confirms
  (close at 0 ms in both engines). `toast()` claim matches `ToastPage.tsx` How it works.
- Combobox Enter: `combobox/combobox-keyboard.ts:161-166` accepts the active option from the
  input's keydown; no option click. Claim correct.

### Probe (re-run, Chromium + Firefox, in a branch worktree; removed afterwards)

| Scenario | Chromium | Firefox | Docs say |
|---|---|---|---|
| Menu item `action` -> AlertDialog (click / Enter) | 1400 / 1383 ms | 1388 / 1372 ms | ~1.4 s |
| Menu item render `onClick` (click / Enter) | 17 / 0 ms | 17 / 0 ms | within 20 ms |
| Focus to Cancel, Escape back to Trigger | yes | yes | yes |
| Palette, close in sync part of action | 1299 ms | 1283 ms | ~1.4 s (N3) |
| Palette, `setTimeout` / `queueMicrotask` | 15 / 0 ms | 0 / 0 ms | within 20 ms |
| Collapsible: Button action / plain button | 1411 / 11 ms | 1441 / 5 ms | 1.4 s / <20 ms |
| Generated text names (Chromium) | `"✓Serif"` vs `"Serif"`; `"Email *"` vs `"Email"` | not probed | |
| axe, scroll on Popup / List (Combobox, MultiSelect) | violation / none | violation / none | as said |
| Select.Trigger without base-select (Firefox) | n/a | in DOM, 0 rects, axe `button-name` | as said |

Reviewer's extra probe: the AlertDialog recipe as written, **Cancel** clicked while a 1.5 s save
is pending: closes after 1371 ms (Chromium), 1363 ms (Firefox). See S2.

### `content: "…" / ""`

BCD `css.properties.content.alt_text`: Chrome 77, Firefox 128, Safari 17.4: inside the support
policy; an unsupporting engine would drop the whole declaration, but none in policy does. The
docs make no version claim, which is fine. Names verified in Chromium only (the probe's AX helper
is CDP); Firefox/WebKit follow the spec and BCD.

## Should-fix

**S1. React Router page contradicts itself and frames the trade-off as two modes.**
`packages/docs/src/pages/ReactRouterPage.tsx:79` still says "React Router 8 still leaves it off by
default, as React Router 7 did", directly before the new paragraph (`:99-109`) saying that leaving
it out is not `false`. Also:
- `:121-130` ("Against"): "With the flag, ... and a pending action holds the navigation" puts the
  hold on the flag. Per the source a pending action holds the route commit with the prop omitted
  too; what only `true` adds is the long transition around the whole navigation (the tab at
  799 ms vs 133 ms).
- `:111-119` ("For") and `:133-137`: the advice is "turn it on / leave it off", but there are
  three settings. `false` also makes `fetcher.state` / `useNavigation()` read correctly while an
  action is pending (plain `setState`, not held), and is the only setting whose new route is not
  held. The page should say what `false` costs (no transition: a suspending route shows its
  fallback, RR's caveat about wrapping your own navigations), or at least present it.
- `:102-103` "(the `flushSync` navigation option aside)": overbroad. After loaders the commit has
  no `flushSync` (`router.js:582, 589`), so with any loader the option only flushes the "loading"
  state. Say that, or drop the aside (the Combobox page's "only way around it" is then accurate).
Fix: replace `:79` with "React Router 8 does not set it by default; leaving it out is a third
mode..." (or merge with `:99`), and make the trade-off list the three values.

**S2. The new controlled-overlay recipes open urgently but close in a held transition, unsaid.**
`AlertDialogPage.tsx:607-618`: `openChangeAction={setConfirming}` makes `AlertDialog.Cancel` a
request, so with a save pending elsewhere Cancel takes ~1.37 s (measured above); only Escape (a
fact) is urgent. The added measurement paragraph (`:613-617`) mentions open and Escape, not
Cancel, which reads as "this recipe is now immune". The same holds for the Dialog controlled
recipe (`DialogPage.tsx:871-880`) and Popover's Trigger-less one (`PopoverPage.tsx:806-812`) the
branch touched. This is exactly the issue's audit criterion ("closes ... from an action").
Fix: one sentence in each (or in the concept paragraph `ActionPropsPage.tsx:622-638` with links):
a Close/Cancel part of a Root with `openChangeAction` asks in a transition and waits; Escape and
outside click do not. Whether to recommend an urgent Cancel (`render={<button onClick={() =>
setConfirming(false)} />}`) is a design call; at minimum state the wait.

## Nits

**N1.** `TabsPage.tsx:405-425` "Controlled by a router" navigates from `valueChangeAction` and
says whether a pending action holds it "depends on how the router renders a navigation", then
describes only TanStack Router. Add one line for React Router (held unless
`useTransitions={false}`, link `#use-transitions`) so the audit covers it.

**N2.** `MenuPage.tsx:1008-1010`: "The handler also runs on a disabled item, before the item
cancels the click." True for a pointer click only; Enter/Space on a disabled item never reach
`click()`. "on a click on a disabled item" is exact; the advice stays the same.

**N3.** `ComboboxPage.tsx:1163`: "Enter took about 1.4 s" — re-run measured 1.28-1.30 s (the
menu/collapsible cases are ~1.4 s). "about 1.3 s" or "until the save settled".

**N4.** `examples/menu.css:80`: comment shows the name as `"✓ Serif"`; Chromium computes
`"✓Serif"` (no space). Cosmetic.

**N5.** `ComboboxPage.tsx:1241` snippet: `runCommand(command).catch(showError)` throws
synchronously if a command is not async; the comment says it returns a promise, fine, but
`Promise.resolve().then(() => runCommand(command)).catch(showError)` or an `async` wrapper would
make the snippet robust to sync commands. Optional.

## Page standards

Links resolve (`#urgent-update` is a Term id on the concept page; `#open-from-item`,
`#how-it-works`, `#browser-notes`, `/concepts/render`, `/components/toast#how-it-works` exist).
Measurements name engines and conditions. Skill item 3 addition is accurate (with S1's caveat
that it says "unless `useTransitions={false}`", which matches the source). Select note and the
axe exclude snippet match the probe; the `CSS.supports("appearance", "base-select")` gate is the
right proxy (Chromium without base-select styling still fills `<selectedcontent>`; axe clean).
