## What's Changed

### Upgrading an app that uses `EventLogProvider`

- **Your `onEvent` receives more entries.** The event log now covers every component that owns state, not only the overlays (see below).
- **Check what you send.** Entries carry the values the user chose, such as the option, the row or the checked box. If some must not leave the page, filter them in `onEvent` by `scope`. An option whose `value` your code builds from typed text, such as a "create new" option, is logged too.
- **If you count opened popups with `value === true`, change the check**, or you will also count checked boxes and pressed Toggles:

  ```ts
  entry.state === "open" && entry.value === true && entry.component !== "Collapsible"
  ```

Apps without an `EventLogProvider` are not affected.

### Features

- **The [event log](https://ui.funstack.work/concepts/event-log) covers every component that owns state** (#293): Accordion, Checkbox, CheckboxGroup, Collapsible, Combobox, Grid (selection and sort), Listbox, Menu's checkbox and radio items, MultiSelect, NumberField, RadioGroup, Select, Slider, Switch, Tabs, TextField, Toggle, ToggleGroup and Tree, next to the overlays.
  - One entry per change, with or without an action prop. Logging never makes a change wait. Slider, NumberField and TextField log once per commit, not per movement or key press.
  - Components with several values also log `added` and `removed`.
  - Accordion and Collapsible in JS-free mode log what the browser did.
  - Not logged: OTPField, the text typed into a Combobox, and parts that run a task, such as a Button's `action`.
- **Typed text stays out of the log by default.** Entries of a TextField, a NumberField and a Combobox with `allowCustomValue` say that the value changed, without the value. To log the text of one field, such as a search box, put an `<EventLogProvider typedValues>` around it.
  - The value of a TextField or NumberField that is recognised as a secret is never logged, even with `typedValues`: `type="password"`, or an `autocomplete` token for a password, a one-time code or a payment card (`cc-*`). A password shown as plain text without its token cannot be recognised.
- Grid's `sortChangeAction` receives `details.reason`, like every other change action. It is always `"activate"` for now.

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.25...0.1.0-beta.26
