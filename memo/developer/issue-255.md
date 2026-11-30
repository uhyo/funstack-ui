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
- On master source (tests kept) 325 cases fail: every part row, every composition row.
- Pending rows must settle their actions (`afterEach(settleAll)`): a never-settling action in the
  shared jsdom worker entangles every later transition and broke other files' `data-pending`.
- Gates: build, typecheck, lint, format:check, test:jsdom (7113 passed), browser Chromium +
  Firefox locally (one Drawer touch-drag flake under load, passes alone), CI run 46438586268 on
  `c7e60d47` green in all three engines.
- Updated: button row 1 (a hyphenated `aria-disabled` now stays and refuses), Form.Submit link
  (`onClick` no longer runs), Toggle element-form (`render={<button disabled />}` now disables).
