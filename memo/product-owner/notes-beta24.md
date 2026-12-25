## What's Changed

### Fixes

- **A popup that was open but never shown takes initial focus when it first appears** (#278). For example, a `defaultOpen` Popover inside a closed Collapsible, in a tab that was switched away from and back to: when the panel opened, the popup appeared without moving focus into it. It was wrongly treated as a popup coming back.

### Docs

- **The docs are rewritten for clarity** (#267). Nearly every page was revised: one point per paragraph, terms defined before they are used, examples and exceptions marked as such, and no library internals presented as usage. Several inaccurate statements were corrected on the way.
- New on the [Action props](https://ui.funstack.work/concepts/action-props) page:
  - "Several values": multiple values are always arrays, and the order of the arrays you receive is now defined. Accordion, ToggleGroup and CheckboxGroup give document order; Listbox, Combobox, MultiSelect, Tree and Grid keep the value's own order and append new values. This is the existing behaviour.
  - The reason `"platform"` is described correctly: the state changed in the browser and the library saw no user event for it. This includes a click before hydration.
- Getting started has a "Development messages" section: `console.error` is misuse, `console.warn` is advice.
- The bundled agent skill is easier to follow, and no longer recommends the deprecated `multiple` prop of Combobox.

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.23...0.1.0-beta.24
