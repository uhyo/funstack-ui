# Review: `dev/255` (#255, an unavailable part runs no click handler)

Reviewed `origin/dev/255` at `96c53dd9` (includes the #254 merge) against conventions 3.6.2 as
amended on master by `c950c9ff` (rule 7, `ignoresNow`), testing.md "Unavailable click (sweep)",
the #254/#255 CHANGELOG entries, `memo/architect/254-255-notes.md` and
`memo/developer/issue-255.md`.

**Verdict: acceptable with fixes.** The mechanism is small and correct: one `soleOnClick` in
`mergeProps`, one `unavailable` / `ignoresNow` in `renderElement`, every part's own guard removed.
The sweep is real. There is one regression the sweep does not see (S1), and it needs fixing
before merge.

## Gates (run in a worktree of `96c53dd9`)

- build, typecheck, lint (including design refs and layers), format:check: pass.
- `test:jsdom`: 135 files, 7084 passed, 1 skipped (ui).
- Browser, Chromium and Firefox, the overlay, menu, button, tabs, accordion, collapsible,
  combobox, multi-select, number-field, toast, toggle-group, toolbar, tooltip, form,
  not-held and escape files: 56 files, 1507 passed, 38 skipped, 1 failed. The failure was
  `escape-last.browser.test.tsx` "a non-modal Dialog inside a non-modal Dialog" in Chromium,
  under load. Run alone it passed 3/3 on dev/255 and 3/3 on master. It is a keyboard Escape timing
  row with no click path, so it is a flake unrelated to this change.
- Sweep on master: copying `render-sweep.test.tsx` and `render-parts.ts` onto master
  `c950c9ff` gives **322 failed / 104 passed** of 426 (the developer's notes say 325, on
  `66ad5e6e`). The rows that pass on master are the natively disabled cases (`none` / `host` /
  submit-type `component`, source `prop`), where the platform already stops the click. So
  "every part row fails" means every non-native case fails, which is the point. Nit: correct
  the number and the wording in the notes.

## Should fix (S1, needed before merge)

### S1. The `data-disabled` preservation marks enabled parts under a disabled Tooltip / HoverCard

`packages/ui/src/internal/merge-props.ts:313-317` (`OUTER_MARKS`). An inner part now keeps a
`data-disabled` from its own props whenever it computes none. But `Tooltip.Trigger`
(`tooltip/tooltip-trigger.tsx:99`), `HoverCard.Trigger` (`hover-card-trigger.tsx:152`) and
`Menu.ContextTrigger` write `data-disabled` for a disabled **Root**. 3.6.2 exempts exactly that
disablement ("turns an overlay off and leaves the element the consumer's").

Probe (jsdom, same code on master for comparison):

```tsx
<Tooltip.Root disabled>
  <Tooltip.Trigger render={<Button>Save</Button>} />
  …
</Tooltip.Root>
// dev/255: <button aria-describedby=… data-disabled="" type="button">Save</button>
// master:  <button aria-describedby=… type="button">Save</button>
```

- **Styling.** An enabled, clickable Button now matches `[data-disabled]`, so any stylesheet that
  dims disabled buttons dims it. `<Tooltip.Root disabled={!truncated}>` around a Button is a
  common pattern.
- **Menus.** `<Tooltip.Trigger render={<Menu.Item>New</Menu.Item>} />` under a disabled Tooltip
  Root renders `data-disabled=""` on an enabled item. `menu/menu-dom.ts:25` `isDisabledItem` keys
  on `data-disabled`, so `edgeItem` (open focus) now skips the item.
- **Contradictions.** This contradicts rule 4 ("`data-disabled` when either is disabled": the
  Tooltip.Trigger is not disabled in the 3.6.2 sense). It also contradicts the CHANGELOG's own
  reason for rejecting "reading `data-disabled` from an outer part".

The sweep's exemption rows (`render-sweep.test.tsx:1937-1979`) use host elements only, so they
cannot see this.

Suggested fix: preserve the marks only when the inner part is unavailable, that is only under
`soleOnClick`. An outer part's real disablement always reaches the inner part as `disabled`
(native branch) or `aria-disabled` (focusable branch), which makes it unavailable, so nothing
of rule 4 is lost. A Tooltip's bare `data-disabled` then goes, as before. An alternative is to
preserve `data-disabled` only alongside a preserved `aria-disabled` or an incoming `disabled`.
Add an exemption row: a disabled Tooltip.Root around `render={<Button />}` and around a
`Menu.Item`, asserting no `data-disabled` and that the item is not skipped.

## Should fix (lower)

### S2. Keyboard and pointer guards of some parts still read `disabled`, not `unavailable`

Rule 2 says the part's own key and pointer handlers "still refuse". `Tabs.Tab`, the menu items
(`use-menu-item.ts:66`) and `MultiSelect.Trigger` were switched to `unavailable`. These were not:

- `menu/menu-trigger.tsx:174` (ArrowDown / ArrowUp open) and `:212` (Menubar hover switch);
- `menu/menu-submenu-trigger.tsx:117`, `:129` (ArrowRight open, hover open);
- `number-field/use-step-button.ts:77`, `:153` (press-and-hold on pointerdown steps).

Probe: `<Menu.Trigger {...{"aria-disabled": "true"}}>` refuses the click and still opens on
ArrowDown. This is the same on master, so it is not a regression. With the new rule 4, an outer
part's `aria-disabled` (a focusable-disabled `Dialog.Trigger`, an ignoring Button) is meant to
make these parts refuse. Either use `avail.unavailable` in those guards, or say in rule 2 that
an outer part's mark refuses only the click.

### S3. The release-note list of behaviour changes is incomplete

The CHANGELOG's "Behaviour changes for consumers" should also say:

1. **The accepted rule-7 edge.** `<Button whilePending="ignore" action render={<Popover.Trigger />}>`
   under an unrelated pending action: master counts 3 clicks, dev/255 counts 1, because the inner
   Trigger refuses on the Button's held `aria-disabled`. This is measured, and it is a behaviour
   change in an existing composition, not only a design note.
2. **`Tabs.Tab render={<button disabled />}`.** It used to render a natively disabled (unfocusable)
   tab; now it is a focusable `aria-disabled` Tab.
3. **Rule 5 removes consumer-written `commandfor` / `command` / `popoverTarget`** from a disabled
   Tab, menu item, option or Toggle in the focusable branch (they were live before).
4. **NumberField Increment / Decrement at the bound.** "Disabled" includes the bound, so a
   `render` element's `onClick` no longer runs at min / max.
5. **A `render` element's `onClick` on a disabled `<summary>` Trigger** (Accordion,
   Collapsible) no longer runs, including for clicks on nested controls that bubble to it.
6. **A positive change worth stating:** a disabled `Button` / `Menu.Item` rendering a router
   `<Link>` no longer navigates on the client. Before, the Link's own `onClick` ran first and saw
   no `defaultPrevented`.

## Nits

- `render-element.ts`, `merge` with `ignoresNow`: a new wrapper `onClick` every render, even
  while nothing is in flight. This is fine, but the closure could read `merged.onClick` lazily. No
  action needed.
- `combobox/combobox-trigger.tsx`: the boolean form of `disabledButton` means `invoker` ignores an
  outer `aria-disabled`. The merge's rule-5 strip covers it, and the comment says so. OK as ruled.
- `RenderPage.tsx`, "`disabled` is owned: the element cannot re-enable a disabled part": true
  for the parts of 3.6.2. `Tooltip.Trigger`'s `disabled` is a pass-through. Consider "on a part
  with a `disabled` prop".
- `render-element.ts:441`: rule-5 keys are spread onto the function-form `render`'s props as
  explicit `undefined`s. This is harmless; mention it in the owned-keys JSDoc wording ("removed")
  only if a consumer could observe it.

## Checked and fine

- **`soleOnClick`.** It drops `onClick` from the part and element layers only. Capture, pointer,
  key and focus handlers merge as before. Propagation is not stopped, so outside-press checks
  still see the click.
- **`cancelSummaryClick`.** It delegates to `interceptSummaryClick`. The summary itself is
  cancelled (no toggle). A nested text input's click is cancelled so it does not fall through to
  the toggle, while a nested link, button or checkbox keeps its default. The nested control's own
  `onClick` is on another element and runs. JS-free mode installs it only while disabled, as
  before.
- **Mark preservation for `aria-disabled`.** An outer focusable-disabled or ignoring part's mark
  survives. The `render` element's own values are still removed (`part[key]`, not the element's).
- **Composition in both directions.** These are covered by the 13 composition rows and the
  server-HTML row. Inner re-enabling was the old behaviour of `<Dialog.Trigger disabled
  render={<Button action />}>` (the CHANGELOG's table). It is now refused, as the user decided.
- **Enter / Space.**
  - Menu items go through `element.click()` (the merge refuses it) and `use-menu-item.ts:66` also
    returns on `unavailable`.
  - `Tabs.Tab` keydown returns on `unavailable`.
  - Native `<button aria-disabled>` keys synthesise a click, which is refused.
  - For pending ignore, `use-menu-item` still calls `click()`, and the `ignoresNow` wrapper
    refuses it.
- **`ignoresNow` window.** `useActionTrigger.ignoresNow` reads the same `inFlight` counter `run`
  checks, synchronously, so the wrapper and `run` cannot disagree within one click.
  - The held-commit acceptance is kept: `button.test.tsx` "settled-but-held commit" rows pass.
    For Button with a function `formAction`, `formPending` is render-time form status, the same
    guard as before (design 6.2).
  - Menu.Item, the Close parts (`use-overlay-close.ts`) and Toast.Action pass
    `trigger.ignoring ? trigger.ignoresNow : undefined`.
  - Neither a wrongly refused nor a wrongly run click was found, apart from the accepted rule-7
    composition edge.
- **Sweep.** `UNAVAILABLE_PARTS: Record<DisabledPart, …>` fails the type check for a new
  `disabled` part. It has rows in each element form, owner and element sources, pending ignore
  and run rows, `afterEach(settleAll)` against entanglement, and asserted exemptions.
- **Docs.**
  - Render `#unavailable` matches 3.6.2.
  - The Menu page's "leave the handler out" bullet is replaced.
  - The Button page has the composition paragraph and the pending note.
  - The props rows and skill item 9 are accurate.
