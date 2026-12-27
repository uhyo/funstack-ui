# #293 notes: the event log beyond the overlays

Design written 2026-12-27, status proposed: conventions 16 (decision 15, 16.1 to 16.5, 16.7,
16.8), `internal-hooks.md` 3.4, `testing.md` 10.1, CHANGELOG "2026-12-27, #293". Five
questions for the user are at the end of the changelog entry.

## How the inventory was made

- `grep "default[A-Z]...?:"` over `packages/ui/src` lists every uncontrolled state: Accordion
  value (+ Item `defaultOpen`, JS-free only), CheckboxGroup, Checkbox, Collapsible, Combobox
  (inputValue, open, value), Dialog family, Grid (sort, value), HoverCard, Listbox,
  Menu.CheckboxItem, Menu.RadioGroup, Menu, MultiSelect (value, open), NavigationMenu.Item,
  NumberField, OTPField, Popover, RadioGroup, Select, Slider, Switch, Tabs, TextField,
  ToggleGroup, Toggle, Tree (open, value).
- Every non-overlay one except OTPField `value` and Combobox `inputValue` (urgent owners)
  goes through `useControllableAction`, directly or via `useMultipleSelection`,
  `useCheckableInput`, `useStepCommit`.
- `useStepCommit`: steps run through `useActionTrigger.run`, the commit through
  `useControllableAction.dispatch`. So "commit only" needs no code in Slider or NumberField.

## Things found in the code that the plan depends on

- The hook's `T` is not always the public value (`ValueSet` in `useMultipleSelection` and
  Tree's open state, Accordion's `OpenSet`): the entry's `value` needs a mapping, lazily.
- `text-field.tsx` returns before `dispatch` for an invalid draft with no action
  (`if (!hasAction) { markUnsaved(true); return; }`), so that commit would be missed by an emit
  inside `dispatch` unless the component calls `dispatch` anyway.
- The JS-free Trigger of Accordion and Collapsible owns `onClick` only while disabled ("a
  render element keeps its own `onClick` in JS-free mode"), so the "activate" record of 16.8
  is a `click` listener on the `<details>`, not a Trigger handler.
- `useOverlayRoot` calls `useControllableAction` too: it must not get a `log`, or opens are
  logged twice.
- TextField passes `type` through (`password` does not warn), so a password TextField exists.
- Combobox has `allowCustomValue` (`details.custom`): its `value` can be typed text. The first
  version of the design missed it (a case-sensitive grep for `customValue`); corrected the same
  day, the whole Root is typed when the prop is set.

## Thinking kept out of the documents

- Class by "who wrote the value" beats class by "is it a form control": Toggle, Tabs, Tree
  selection and Grid rows are not form controls but are the same kind of data as a RadioGroup's
  value, and the form-control line would put a Slider next to a TextField.
- For a later trigger kind: `component` + an app-given name is the likely shape; keeping
  `state` required in today's type means that kind is a union member, which only breaks
  consumers that read `state` without checking `kind`.
- If the user picks "no value on form controls by default" (question 1), 16.7's table gets a
  fourth class (form values) and `typedValues` would better become a `values` union.
