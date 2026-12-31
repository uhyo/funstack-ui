# Developer memo: Tabs (#11), 2026-10-16

Implementation of `design/components/tabs.md` on branch `worktree-agent-a7c499e7dab484afb`
(merged master c66167e first: Accordion + `useControllableAction` `{ next, details }` patches).

## What landed

- `packages/ui/src/tabs/`: `tabs-ids.ts` (no directive), `tabs-context.ts`, `tabs-root.tsx`,
  `tabs-list.tsx`, `tabs-tab.tsx`, `tabs-panel.tsx`, `tabs-indicator.tsx` (all "use client"),
  `index.ts` (no directive). Exported from the root entry and `@funstack/ui/tabs`.
- `internal/use-until-found.ts` ("use client"): returns a `RefObject`; layout effect without deps
  upgrades `hidden` to `"until-found"` while `active`; effect without deps (re)attaches the
  `beforematch` listener calling a `useEffectEvent`.
- `internal/platform-attributes.d.ts`: `focusgroup` on `React.HTMLAttributes`. Typecheck-only for
  now: tsdown does not emit a source `.d.ts`, so it is **not** shipped in `dist` (conventions 7.4
  says it should be). No public prop exposes `focusgroup`, so consumers lose nothing yet.
- Tests: `tabs.test.tsx` (jsdom, 80 tests), `tabs-transition-types.test.tsx` (wraps
  `addTransitionType` via `vi.mock("react")`), `tabs.browser.test.tsx` (Indicator anchored under
  the optimistic tab, Chromium). `directives.test.ts` extended.
- Example: `packages/example/src/tabs-demo.tsx` / `.css`.

## Decisions / gotchas

- `slug` escapes `_` too (`_5f_`), otherwise `"a b"` and `"a_20_b"` collide. Design said "outside
  `[A-Za-z0-9_-]`". Root id from `useId` is used raw in ids and escaped (keeping `_`) in the anchor
  name; with React 19.3 ids (`_r_1_`) anchor name is exactly `--fsui-tab-<tab id>`.
- Direction types: computed in Root's `transitionTypes(next, prev)` by looking both tabs up by id
  in `rootRef.current.getRootNode()` (works in shadow DOM). No need to thread the dispatching
  element through `select`; also works for `reason: "platform"` (dispatched from the panel).
- React's `onFocus` is `focusin`, so automatic-mode `details.event.type` is `"focusin"` (a
  `FocusEvent`), not `"focus"` as the test plan said.
- List focus redirect (value null) only when focus comes from outside the list; otherwise
  Shift+Tab from a tab would bounce back in (a trap in manual mode).
- Panel is split into `TabsPanel` (decides mount strategy) and an inner `PanelElement` holding the
  hooks, so an unmounted panel never resolves its function props.
- jsdom's CSSOM keeps `anchor-name` / `position-anchor`, so the wiring is asserted in jsdom; only
  actual placement is in the browser test.
- `queryByRole("tabpanel", { name, hidden: true })` does not find `hidden`/Activity-hidden panels
  by name; tests look panels up through the tab's `aria-controls`.
- Entanglement bites tests: a test that fails while an action is still pending leaves a global
  pending transition and cascades failures into later tests. Also: while an older dispatch is
  pending, a harness's post-await `startTransition(setCommitted)` is held, so do not assert the
  committed mirror until every dispatch settled.
- Modifier keys (Alt/Ctrl/Meta) are ignored by both arrow navigation and Enter/Space.

## Review fixes (2026-10-16, after memo/reviewer/tabs.md)

- until-found: hook `active = untilFound && !selected && optimistic !== value`. The Panel's boolean
  `hidden` prop stays `!selected`, so React never touches the attribute while pending; the hook
  re-hides once optimistic reverts. A *real* rejection cannot show the re-hide: the error is
  thrown from the Root's render, so the boundary above it replaces the whole Tabs. Tests cover the
  re-hide through a controlled veto and a caught error instead, and the real rejection only up to
  "stays revealed while pending, reaches the boundary". Test helper `reveal()` fires
  `beforematch` first, then removes `hidden` (spec order).
- Unmatched value: List layout effect (deps `[optimistic, children, unmatched]`; oxlint rejects a
  no-deps effect that sets state) reads `tabsOf(list)` for a `tabindex="0"`; state `unmatched`
  makes the List the tab stop. A Tab added by a child that re-renders on its own is only seen on
  the List's next render.
- Automatic focus dispatch: only when `relatedTarget` is inside the tab's own tablist and is not
  the List itself. So the List redirect (value null / unmatched) never selects; design 4.1 updated
  to match (2dc8b5b).
- `rendersButton(render)` in `internal/use-render.tsx`: true for no `render`, an intrinsic
  `<button>` element, and the **function form** (it receives button props and decides; Toggle's
  existing function-form test expects `type: "button"`). Design only says "a button / an `<a>`".
- Reasons: Tabs `"platform"`, Accordion `"activate"`.
- Browser tests: spy on `document.startViewTransition` and call through; React passes
  `{ update, types }`. `userEvent` from `vitest/browser`.
- Example: Tabs demo uses its own `.tabs-demo`, `.tabs-error-box`, `@keyframes tabs-spin`.

## Not done / open

- `platform-attributes.d.ts` not shipped in `dist` (Tooltip developer converting it).
- Example demo verified by `vite build` only, not clicked through in a browser.

## Hidden Fields and pending actions in kept panels (2026-12-31)

- `useMounted`, `useFormOwnerEvent` (rule 11) and the custom validity of a Field depend on undocumented React behaviour:
  an insertion effect's cleanup runs at the unmount only, not when `<Activity>` hides. At an unmount of visible content the
  insertion cleanup runs before the layout cleanup. Pinned in `internal/insertion-effect.test.tsx`; look there first after
  a React upgrade.
- Tabs in a form hides its panels with `hidden` (tabs.md 5.4): refs, effects and Fields in them are live, also in a
  `keepMounted` panel that was never visited.
- `act` around a change holds back a deferred render while a transition is pending (a Slider drag): a Collapsible does not
  close in such a row. Change state outside `act`.
- A row that types right after a hide must yield first: the mount's microtask otherwise does the work under test.
- Settle an async action before its hidden `<Activity>` is unmounted (#331).
