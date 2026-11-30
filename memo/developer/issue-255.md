# #255: an unavailable part runs no click handler

Branch `dev/255` (worktree), from master `66ad5e6e`. Design: conventions 3.6.2, 1.2, 3.6;
testing.md "Unavailable click (sweep)"; CHANGELOG entry "2026-11-30, #254 and #255".

## Mechanism

- `mergeProps(part, element, library, { soleOnClick })`: drops `onClick` from the part and element
  layers. Always: `aria-disabled` / `data-disabled` in the part's own props survive an owned
  `undefined` (an outer part's marks), the element's do not.
- `renderElement` options:
  - `unavailable: boolean | handler`: `true` makes `cancelClick` the only `onClick`; a function is
    the only `onClick` (the two `<summary>` Triggers pass `cancelSummaryClick`, which leaves a
    nested control's click alone). While set and the merged `disabled !== true`,
    `popoverTarget` / `commandfor` / `command` are owned as `undefined` (rule 5), for every part,
    not only the `disabledButton` ones (Tabs.Tab, menu items, options).
  - `ignoresNow: () => boolean`: the pure-trigger guard, read at the click. When true, the click
    runs no `onClick` and is cancelled; otherwise the merged handler runs.
- `availability(props, render, { disabled })` -> `{ disabled, unavailable }`: own/owner `disabled`,
  the render element's `disabled === true`, an incoming `disabled === true`; `unavailable` adds an
  incoming `aria-disabled` true / "true".
- `disabledButton(render, availability | boolean, options)`: `invoker` is
  `!(unavailable && (focusable || !disabled))`.

## Deviation: pending "ignore" is read at the click, not from the render

3.6.2 lists "a pure trigger that ignores while pending" as unavailable, and the design sketched it
as `availability(..., { ignoring })`. Taken from the rendered `pending`, that drops clicks in the
held-commit window, which button.md 5.2 / conventions 2.5.1 explicitly keep accepting (the guard
is the in-flight counter; "+1 clicked three times under an unrelated pending action" must count
3). Two existing Button tests pin that. So `ignoresNow` (`useActionTrigger().ignoresNow`, and for
Button's function `formAction` the form status) decides at the click: while it ignores, no
`onClick` runs (element, pass-through, composed Trigger, own) and the click is cancelled; in the
held window the click runs everything, as before. `availability` has no `ignoring` option.
Consequence: rule 5 (invoker attributes) is not applied during pending (post-hydration only, the
click is cancelled anyway).

Composition edge: an outer ignoring Button's `aria-disabled` (rendered while pending, including in
the held window) makes an inner part refuse statically, so in that window
`<Button whilePending="ignore" render={<Dialog.Trigger />}>` refuses while a plain Button would not.

## Other choices

- Tabs.Tab now owns `disabled` as `undefined` (it is always the `aria-disabled` branch), so a
  `render={<button disabled />}` disables the Tab and stays focusable.
- MultiSelect.Trigger: `disabledButton(render, avail, { handlesClick: false })`: native wherever
  the element may be a button (as before for host and component), `aria-disabled` on a link; its
  `onKeyDown` refuses while unavailable.
- Combobox.Trigger: React Compiler lint (`preserve-manual-memoization`) flagged the ref callback
  once `invoker` came from `availability`'s object; `const disabled = avail.disabled === true` and
  the boolean form of `disabledButton` fix it.
- Accordion / Collapsible Triggers: unavailable = the item's / root's disabled only (no
  `availability`: they have no `disabled` prop).
- Exempt (asserted): Tooltip.Trigger, HoverCard.Trigger, Menu.ContextTrigger.

## Tests

- `render-sweep.test.tsx` second half: 426 cases with the #243 rows (`UNAVAILABLE_ROWS` x element
  form x source; `PENDING_ROWS`; composition rows; server-HTML row; exemptions).
  `UNAVAILABLE_PARTS: Record<DisabledPart, ...>` (render-parts.ts) fails the type check for a new
  part with `disabled`.
- On master source (tests kept): 322 of 426 fail (reviewer's count on `c950c9ff`; my first count,
  325 on `66ad5e6e`, was off). The 104 that pass are the natively disabled cases (`none` / `host`
  / submit-type `component`, source `prop`), where the platform already stops the click; every
  non-native case and every composition row fails.

## Review fixes (memo/reviewer/review-255.md on review/255)

- S1: the outer marks (`aria-disabled`, `data-disabled` in the part's own props) survive only
  under `soleOnClick`, i.e. while the inner part is unavailable. A disabled Tooltip / HoverCard
  Root's bare `data-disabled` no longer marks the enabled Button or Menu.Item it renders (which
  `isDisabledItem` / `edgeItem` skipped). Rows: "a disabled Tooltip or HoverCard Root does not
  mark the part it renders".
- S2: `Menu.Trigger` (ArrowDown / ArrowUp, Menubar hover switch), `Menu.SubmenuTrigger`
  (ArrowRight, hover open) and NumberField's step buttons (press-and-hold) refuse on
  `unavailable`, not only `disabled`. Rows: "an unavailable part's own key and pointer handlers
  refuse too".
- The 5 new rows fail without the two fixes.

## Release notes: behaviour changes (#255)

1. While a part is disabled and focusable (`aria-disabled`), or ignoring a pending action
   (`whilePending="ignore"`), a click no longer runs the `render` element's `onClick` or one
   passed to the part; the click is cancelled.
2. Positive: a disabled `Button` / `Menu.Item` rendering a router `<Link>` no longer navigates on
   the client (the Link's own `onClick` used to run first and saw no `defaultPrevented`).
3. A disabled `Tabs.Tab` that is a link no longer navigates.
4. `Tabs.Tab render={<button disabled />}` used to render a natively disabled, unfocusable tab; it
   is now a focusable `aria-disabled` Tab.
5. A `disabled` on the `render` element (`render={<button disabled />}`, `<Menu.Item disabled />`,
   `<Button disabled />`) disables the part; before, the part re-enabled the element.
6. In a composition `disabled` on either part stops both (no open, no inner action, no
   `commandfor`). A Trigger rendering an ignoring Button does not react while the action is in
   flight (a Popover does not toggle).
7. Accepted edge of the held-commit window (conventions 3.6.2 rule 7):
   `<Button whilePending="ignore" action render={<Popover.Trigger />}>` under an unrelated pending
   action counts one click where it used to count three: the inner Trigger refuses on the Button's
   still-rendered `aria-disabled`.
8. A disabled part that is not natively disabled renders no `commandfor` / `command` /
   `popovertarget`, including ones the consumer wrote on a disabled Tab, menu item, option or
   Toggle in the focusable branch (they were live before).
9. NumberField Increment / Decrement at min / max count as disabled: a `render` element's
   `onClick` no longer runs there.
10. A `render` element's `onClick` on a disabled Accordion / Collapsible `<summary>` Trigger no
    longer runs, also for clicks on nested controls that bubble to it (the nested control's own
    behaviour and handlers are unchanged).
11. A hyphenated `aria-disabled="true"` written on a part stays rendered and makes the part refuse
    the click, and its own keys (Menu.Trigger ArrowDown, a submenu's ArrowRight and hover, a
    NumberField step press).
12. `MultiSelect.Trigger` rendered as a link gets `aria-disabled`, not a `disabled` attribute.
- Pending rows must settle their actions (`afterEach(settleAll)`): a never-settling action in the
  shared jsdom worker entangles every later transition and broke other files' `data-pending`.
- Gates: build, typecheck, lint, format:check, test:jsdom (7113 passed), browser Chromium +
  Firefox locally (one Drawer touch-drag flake under load, passes alone), CI run 46438586268 on
  `c7e60d47` green in all three engines.
- Updated: button row 1 (a hyphenated `aria-disabled` now stays and refuses), Form.Submit link
  (`onClick` no longer runs), Toggle element-form (`render={<button disabled />}` now disables).
