## What's Changed

These are the fixes from the eighth dogfooding run, a save-heavy CMS editor. Its verdict was "would ship". The release adds typed values, a single rule for disabled parts, and fewer waits behind pending saves.

### Breaking Changes

**Typed values** (#254, types only). The nine value Roots are now generic over their value: RadioGroup, Menu.RadioGroup, Tabs, Select, ToggleGroup, Accordion, CheckboxGroup, MultiSelect and Combobox.
- A declared union on `value`, `defaultValue` or the action's parameter flows into `next`, `details.added`/`removed` and the function-form `state`. A state setter on its own is enough. Literals still give `string`.
- Item parts accept an explicit check: `<RadioGroup.Item<Visibility> value="…" />`.

New type errors can appear:
- An action that compares `next` with a string outside your union.
- A non-null setter on RadioGroup, an `exclusive` ToggleGroup or Accordion, or Combobox, where `next` can be `null`. TypeScript reports this on `value` first. Fix it by handling `null` (`if (next !== null) setX(next)`), or by making the state nullable.
- `allowCustomValue` beside a narrowed Combobox value.

**Disabled parts swallow clicks** (#255). While a part is disabled (including the focusable `aria-disabled` form), or is a trigger ignoring clicks while its action is pending:
- A click runs no `onClick`: not the `render` element's, not one passed to the part, not the part's action. The click is cancelled.
- Focus, keys and hover still work.

The rule applies to compositions too:
- A `disabled` on the `render` element (`render={<button disabled />}`, `<Menu.Item disabled />`, `<Button disabled />`) now disables the part. Before, the part re-enabled the element.
- In a composition, `disabled` on either part stops both.
- A Trigger that renders an ignoring Button doesn't react while the action is in flight. One edge case: `<Button whilePending="ignore" render={<Popover.Trigger />}>` under an unrelated pending action counts one click where it used to count three.

Effects on specific parts:
- **Router links:** a disabled `Button` or `Menu.Item` that renders a router `<Link>` no longer navigates. A disabled `Tabs.Tab` that is a link no longer navigates either.
- **Tabs.Tab:** `render={<button disabled />}` now gives a focusable `aria-disabled` Tab instead of a natively disabled one.
- **Invoker attributes:** a disabled part that isn't natively disabled renders no `commandfor`, `command` or `popovertarget`, including ones you wrote.
- **NumberField:** the step buttons at min or max count as disabled.
- **Accordion and Collapsible:** a disabled `<summary>` Trigger no longer runs the `render` element's `onClick`.
- **`aria-disabled`:** a hyphenated `aria-disabled="true"` written on a part stays rendered. The part then refuses clicks and its own keys.
- **MultiSelect.Trigger** rendered as a link gets `aria-disabled`, not `disabled`.

**Combobox: a pick closes the listbox at once** (#253).
- **Without `openChangeAction`:** a pick (click, Enter, or Enter on free text with `allowCustomValue`) closes the listbox in its own event. The save shows as `data-pending` on the Input.
  - A rejection, or a controlled `value` that refuses, rolls the text back with the listbox closed.
  - To keep the listbox open until the save settles, control `open` with an `openChangeAction`.
- **With `openChangeAction`:** the pick calls `openChangeAction(false, { reason: "activate", event })` at the pick. Even a synchronous one makes the close wait for a pending save.
- **`query`:** `query` is `""` while the input shows the selection's unedited label, however the listbox was opened, so "Show all" shows everything.
  - An `onInputValueChange` that transforms the text ends this rule.
  - "Together" means value and text set in the same update.

**Controlled overlays without `openChangeAction`** (#256). A controlled overlay with `open` + `onOpenChange` and no `openChangeAction` now responds to closes:
- Close parts, closing menu items, a Trigger click while open, a Combobox pick and `Dialog.Form` submissions now close it at once and call `onOpenChange(false, { reason: "activate" })`. Before, nothing happened.
- Opens requested there (Trigger, keys, hover) are dropped, with a development warning.

### Improvements

- **Library wrappers no longer wait** (#251). With no action of yours on an uncontrolled part, these are written at once and no longer wait behind other saves:
  - a Combobox pick;
  - a Slider or NumberField commit;
  - a `Menu.CheckboxItem` or `Menu.RadioGroup` change.

  A TextField or NumberField draft with no commit action dispatches nothing.
- **The latest intent wins** (#256). For a controlled overlay with `openChangeAction`, an urgent `open` from your code is applied at once, even while the overlay's own request is held. That includes reversing a previous urgent value.
- **One view transition per change.** A string `transition` now applies only in the commit where the part itself changes. A Combobox pick during a save no longer starts a second page-wide view transition when the save settles. This also applies to Popover, Dialog, Tabs, Accordion, Collapsible and Button.

### Documentation

- **Waiting recipes audited** (#252). Recipes that open, close or navigate from inside an action were rewritten to urgent patterns, or now say that they wait:
  - AlertDialog from a menu;
  - a new Menu "open from an item" recipe;
  - the Combobox command palette (`queueMicrotask`);
  - Collapsible;
  - Dialog and Popover.
- **React Router page:** explains all three `useTransitions` settings. Leaving the prop out still runs navigations in a transition.
- **Smaller fixes:**
  - generated `content` no longer leaks into accessible names (`content: "✓" / ""`);
  - the scroll goes on the List;
  - the NavigationMenu router recipe uses `render={<Link />}`;
  - the Select note for Firefox is corrected.
- **New "Typed values" section** on the Action props page.
- **Render page:** a new section on unavailable parts.

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.5...0.1.0-beta.6
