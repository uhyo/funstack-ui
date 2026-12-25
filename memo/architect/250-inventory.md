# #250: inventory of every development message (2026-12-25)

Audit of `packages/ui/src` at `1b5130f5` (0.1.0-beta.23) against the rule of conventions 9.5
(first bullet). The rule and its first application are from 2026-12-01 (`dev/250`, commit
`62f5184a`, released in 0.1.0-beta.7; the developer's grouped inventory is
`memo/developer/issue-250.md`). This file lists every call site, one row each, so the rule can
be checked mechanically, and covers what was added since (Listbox, Tree, TagGroup, Grid, Meter,
`selectionMode`, `CSPProvider`).

## The rule

- `console.error`: misuse. The part cannot do what was asked, or the result is broken or
  inaccessible for a user of the shipped page.
- `console.warn`: advice. The part works for its users as rendered.
- In doubt: does a user of the shipped page meet a problem? If so, error.

Mechanical reading, in this order:

1. A deprecated name that still works: warn.
2. A prop that changed after it was read once (`useMountFixed`), or a controlled / uncontrolled
   switch: error, whatever the prop.
3. A prop or call that is ignored, or has no effect where it is given, and the part renders
   and behaves as it would without it: warn. Exception: the author asked for a restriction and
   the user is not restricted (`Field.Control` `readOnly`): error.
4. A value the library replaces to keep working (`step` 0 "using 1", a non-finite `value`
   "rendered as `min`"): error. The value is invalid, and what the user sees is not what the
   author wrote.
5. A missing name or description, a wrong element, a part in the wrong place, a missing or
   duplicated part whose duplicate conflicts: error. A duplicate that is simply not rendered
   (a second `Toast.Viewport`): warn.

## Result

198 call sites (some log two or three messages): 175 `console.error`, 23 `console.warn`.
**No message changes level.** Every site already has the level the rule gives it.

Borderline rows, kept as they are (the reason is the test above):

| Site | Level | Why |
| --- | --- | --- |
| `Tabs.Root` with neither `value` nor `defaultValue` | error | No panel is shown. |
| `Slider.Root` `max` off the step grid | error | The end of the range cannot be reached. |
| `Slider.Root` value off the grid ("the browser sanitises it") | error | Invalid value (step 4). |
| `OTPField.Root` controlled `value` outside `charset` ("rendered as ...") | error | Invalid value (step 4). |
| NumberField locale differs from the page `lang` | error | Users see another locale's number format. |
| `NumberField.Input` `name` | error | The form posts the formatted text. |
| `Accordion.Item` `defaultOpen` in library mode | warn | Ignored prop (step 3); the Root's value decides. |
| `NumberField.Input` `render` of type `number` | warn | The library renders type text; the field works. |
| `Slider.Root`: `required` on the Field | warn | No effect (step 3). |
| `CSPProvider` `inlineStyles` changed after mount | error | Step 2. |
| `Combobox.Root` / `Listbox.Root` `multiple` | warn | Step 1. |

Not development messages, so outside the rule:

- `internal/action/report-dropped.ts:25`: the `console.error` fallback of `reportError`, in
  every build.
- `internal/action/action-details.ts`: a write to `details.event` / `reject` / `keepDraft`
  throws a `TypeError` in development (a throw, not a log).
- `bin/skill-installer.ts:15`: the CLI's `console.log`.
- A part outside its Root throws in every build (9.5, second bullet).

## How the list was made

An AST walk (rolldown's `parseAst`, as `src/__tests__/production-bundle.test.ts`) over every
non-test file, collecting calls to `console.error`, `console.warn`, `warnOnce`, `adviseOnce`,
`useDevWarning`, `useDevAdvice`, `useMountFixed`, `useElementCheck`, `useNameWarning`,
`useShownNameWarning`, `useShownDescriptionWarning`, `useSelectPartRef` and `useModeWarnings`,
then a grep for `isDev` to find messages passed through another helper (`useVirtualOption`'s
`outsideListWarning`, `useItemOrder`'s `duplicateMessage`, `paragraphBreakMessage`,
`number-field-format.ts`'s `warning`). The helpers' own `console.*` lines are left out (their
callers are the rows). Texts are cut; `${...}` is the template's expression.

## For release notes

Nothing to add: no level changes in this audit. The change itself shipped in 0.1.0-beta.7 and
its notes list the moved messages. For a consumer whose tests fail on `console.error`: advice
no longer fails them; misuse still does, and should. A suite that fails on `console.warn` too
sees the 23 advice rows below.

## React, for comparison (checked 2026-12-25 on `facebook/react` `main`)

`console.error` / `console.warn` counts: `ReactDOMUnknownPropertyHook.js` 15 / 0,
`ReactControlledValuePropTypes.js` 3 / 0, `ReactDOMInput.js` 2 / 0, `ReactFiberBeginWork.js`
18 / 0, `ReactAct.js` 3 / 0, `ReactStrictModeWarnings.js` 5 / 3. The three `console.warn`
calls are the "componentWillMount / componentWillReceiveProps / componentWillUpdate has been
renamed" deprecations. So React uses `console.error` for almost everything, advice included
(an unknown DOM prop), and `console.warn` for a deprecated name that still works. The
library's `console.warn` is wider on purpose (conventions 9.5, amended today to say so). Not
checked: the rest of React's packages.

## Every call site

"Now" is the level in the source; "Rule" is the level the rule gives.

| Site | Through | Message | Now | Rule |
| --- | --- | --- | --- | --- |
| `accordion/accordion-item.tsx:135` | useDevAdvice | Accordion.Item: `defaultOpen` is ignored in library mode. Use `defaultValue` or `value` on Accordion.Root instead. | warn | warn |
| `accordion/accordion-item.tsx:141` | useDevAdvice | Accordion.Item: `transition` has no effect in JS-free mode; the browser toggles the item outside any React transition. Animate `::details-content` ... | warn | warn |
| `accordion/accordion-panel.tsx:90` | useDevAdvice | Accordion.Panel: `transition` has no effect in JS-free mode; the browser toggles the item outside any React transition. To select library mode, ... | warn | warn |
| `accordion/accordion-root.tsx:307` | useMountFixed | Accordion.Root: the mode changed after mount (`value`, `defaultValue` and `valueChangeAction` were all absent on one render and present on ... | error | error |
| `accordion/accordion-root.tsx:317` | useMountFixed | Accordion.Root: `exclusive` changed after mount. Switching between exclusive and multiple mode is not supported; the accordion keeps the mode it ... | error | error |
| `alert-dialog/alert-dialog-popup.tsx:70` | useShownDescriptionWarning | AlertDialog.Popup: the alert dialog has no description. Render an AlertDialog.Description with the message (or give the Popup an ... | error | error |
| `avatar/avatar-root.tsx:82` | console.error | Avatar.Root: more than one Avatar.Image is rendered in one Avatar.Root. The status follows whichever image reported last; render one Avatar.Image ... | error | error |
| `button/button.tsx:239` | useDevWarning | Button: `action` and `formAction` were both given. One click would run two actions; the Button runs `action` and leaves `formAction` to the form ... | error | error |
| `button/button.tsx:245` | useDevWarning | Button: `action` together with type="${type}". One click would run `action` in a transition and ${type === "reset" ? "reset} the form. Use ... | error | error |
| `checkbox-group/checkbox-group-root.tsx:466` | console.error (via `useItemOrder`) | CheckboxGroup.Item: two Items share one value | error | error |
| `checkbox/checkbox.tsx:192` | useNameWarning | Checkbox: the checkbox has no accessible name. Wrap it in a <label>, associate a <label for>, use Field.Label, or give it aria-label / ... | error | error |
| `collapsible/collapsible-panel.tsx:87` | useDevAdvice | Collapsible.Panel: `transition` has no effect in JS-free mode; the browser toggles the <details> outside any React transition. To select library ... | warn | warn |
| `collapsible/collapsible-root.tsx:181` | useMountFixed | Collapsible.Root: the mode changed after mount (`open`, `defaultOpen` and `openChangeAction` were all absent on one render and present on ... | error | error |
| `collapsible/collapsible-root.tsx:216` | useDevAdvice | Collapsible.Root: `transition` has no effect in JS-free mode; the browser toggles the <details> outside any React | warn | warn |
| `combobox/combobox-chips.tsx:90` | useDevWarning | Combobox.Chips: rendered under a Combobox.Root not in multiple mode. Chips show a multiple selection; add `selectionMode="multiple"` to the Root. | error | error |
| `combobox/combobox-chips.tsx:233` | useDevWarning | Combobox.Chip: rendered under a Combobox.Root not in multiple mode. Chips show a multiple selection; add `selectionMode="multiple"` to the Root. | error | error |
| `combobox/combobox-chips.tsx:239` | useDevWarning | Combobox.Chip: its value ${JSON.stringify(value)} is not in the selection. Render the chips from the `value` that `Combobox.Chips` passes to its ... | error | error |
| `combobox/combobox-chips.tsx:361` | useDevWarning | Combobox.ChipRemove: rendered under a Combobox.Root not in multiple mode. Chips show a multiple selection; add `selectionMode="multiple"` to the Root. | error | error |
| `combobox/combobox-chips.tsx:367` | useNameWarning | Combobox.ChipRemove: the button has no accessible name. Give it an `aria-label`. | error | error |
| `combobox/combobox-clear.tsx:96` | useNameWarning | Combobox.Clear: the button has no accessible name. Give it an `aria-label`. | error | error |
| `combobox/combobox-group.tsx:104` | useDevWarning | Combobox.GroupLabel: rendered outside a Combobox.Group; it names nothing. | error | error |
| `combobox/combobox-input.tsx:119` | useElementCheck | Combobox.Input: rendered <${element.tagName.toLowerCa}${type === "" ? "" : ` type}>. Render an <input> of type "text" or "search": ... | error | error |
| `combobox/combobox-list.tsx:69` | useDevWarning | Combobox.List: rendered outside a Combobox.Popup. The listbox must be inside the Popup, which is the element the library shows and hides. | error | error |
| `combobox/combobox-list.tsx:80` | useNameWarning | Combobox.List: the listbox has no accessible name. Render a Combobox.Label, or give the List an `aria-label` / `aria-labelledby`. | error | error |
| `combobox/combobox-option.tsx:125` | useDevWarning (via `useVirtualOption`) | Combobox.Option: rendered outside a Combobox.List | error | error |
| `combobox/combobox-popup.tsx:152` | useElementCheck | Combobox.Popup: rendered a non-<div> (a <dialog popover> takes focus out of the input) | error | error |
| `combobox/combobox-root.tsx:182` | useMountFixed | Combobox.Root: `selectionMode` changed after mount. Switching between single and multiple selection is not supporte | error | error |
| `combobox/combobox-root.tsx:188` | useDevAdvice | Combobox.Root: "multiple" is deprecated. Use selectionMode="multiple". | warn | warn |
| `combobox/combobox-root.tsx:642` | useDevWarning | Combobox.Root: `value` / `defaultValue` is set but neither `inputValue` nor `defaultInputValue` is: the input will show no text for the selection. ... | error | error |
| `combobox/combobox-trigger.tsx:121` | useNameWarning | Combobox.Trigger: the button has no accessible name. Give it an `aria-label`. | error | error |
| `combobox/combobox-trigger.tsx:125` | useElementCheck | Combobox.Trigger: rendered a non-<button>; only a <button> is the listbox's invoker (`nonInvokerMessage`) | error | error |
| `combobox/use-combobox-text.ts:75` | useModeWarnings | Combobox.Root `inputValue`: both `inputValue` and `defaultInputValue` set; controlled <-> uncontrolled after mount (2 messages) | error | error |
| `csp/csp-provider.tsx:54` | useMountFixed | CSPProvider: `inlineStyles` changed after mount. It is read once; render a new CSPProvider (a different `key`) to switch modes. | error | error |
| `dialog/dialog-form.tsx:231` | useDevWarning | ${namespace}.Form: rendered as a `Form.Root`, it needs a function `action`; without one the form navigates instead of closing the dialog. Render a ... | error | error |
| `dialog/dialog-popup.tsx:337` | useElementCheck | Dialog/AlertDialog/Drawer.Popup: expected a <dialog> element; or the Popup is inside a <p> (`paragraphBreakMessage`) (2 messages) | error | error |
| `dialog/dialog-popup.tsx:771` | useShownNameWarning | ${part}: the dialog has no accessible name. Render a ${namespace}.Title, or give the Popup an `aria-label`. | error | error |
| `dialog/dialog-trigger.tsx:127` | useElementCheck | ${namespace}.Trigger: rendered a <${element.tagName.toLowerCa}> in JS-free mode. Only a <button> runs `command="show-modal"`; this trigger will ... | error | error |
| `dialog/dialog-trigger.tsx:141` | useElementCheck | ${namespace}.Trigger: no ${namespace}.Popup is rendered for this ${namespace}.Root; the trigger opens nothing. | error | error |
| `drawer/drawer-popup.tsx:191` | console.warn | Drawer.Popup: a press in a vertically scrolling element of this side drawer did not start a swipe. `overflow-y: auto` makes `overflow-x` compute ... | warn | warn |
| `drawer/drawer-popup.tsx:219` | console.error | Drawer.Popup: this ${side} drawer scrolls its own content, which touch cannot scroll while the swipe owns the vertical axis (`touch-action: ... | error | error |
| `drawer/drawer-popup.tsx:228` | console.error | Drawer.Popup: the drawer has no Drawer.Close. A swipe is a path-based gesture: give another way to close the drawer (WCAG 2.5.1), which is also ... | error | error |
| `field/field-control.tsx:164` | useElementCheck | Field.Control: expected to render an <input>, <textarea> or <select> but got <${el.tagName.toLowerCase()}>. Validation, labelling and form ... | error | error |
| `field/field-control.tsx:189` | console.error | Field.Control: `readOnly` has no effect on ${describeControl(el)}; HTML's `readonly` applies to text-like inputs and a <textarea> only, so the ... | error | error |
| `field/field-label.tsx:61` | useElementCheck | Field.Label: expected to render a <label> element but got <${el.tagName.toLowerCase()}>. Label activation and the control's accessible name need a ... | error | error |
| `field/field-root.tsx:206` | useDevWarning | Field.Root: nested inside another Field.Root. A control registers with the nearest Field only; give each control its own, sibling Field. | error | error |
| `field/field-root.tsx:212` | useDevWarning | Field.Root: `validate` without `name`. `validate` receives `formData.get(name)`, which is always "" without a name. | error | error |
| `field/field-root.tsx:242` | console.error | Field.Root: two form controls registered in one Field. The first one is the Field's control; give each control its own Field.Root. | error | error |
| `field/field-root.tsx:271` | console.error | Field.Error: two Field.Error parts in one Field.Root. Render one; its function `children` receives `validity` for per-constraint wording. | error | error |
| `field/field-root.tsx:591` | console.error | Field.Root: no form control registered. Render a Field.Control or a FUNSTACK form control (Checkbox, Switch, RadioGroup, CheckboxGroup, Select, ... | error | error |
| `form/form-root.tsx:136` | useElementCheck | Form.Root: expected to render a <form> element but got <${form.tagName.toLowerCase(}>. | error | error |
| `form/form-submit.tsx:72` | useElementCheck | Form.Submit: expected to render a <button> (or <input type="submit">) but got <${el.tagName.toLowerCase()}>. Only a submit button ... | error | error |
| `grid/grid-cell.tsx:72` | useDevWarning | ${part}: `rowSpan` in a Grid.Body is not supported in interactive mode (design/components/grid.md 5); the keys would skip the covered rows' cells. | error | error |
| `grid/grid-cell.tsx:434` | useDevWarning | Grid.SelectRow: the Grid.Root has selectionMode="none", so the checkbox selects nothing. | error | error |
| `grid/grid-cell.tsx:443` | useNameWarning | Grid.SelectRow: the checkbox has no accessible name. Give it an `aria-label` (`aria-label={`Select ${name}`}`): the library ships no text. | error | error |
| `grid/grid-cell.tsx:547` | useDevWarning | Grid.SelectAll: select-all needs selectionMode="multiple" on the Grid.Root. | error | error |
| `grid/grid-cell.tsx:557` | useNameWarning | Grid.SelectAll: the checkbox has no accessible name. Give it an `aria-label` ("Select all rows"): the library ships no text. | error | error |
| `grid/grid-root.tsx:332` | useMountFixed | Grid.Root: `selectionMode` changed after mount. It selects the value type and is read once; render a new Root (a different `key`) to switch modes. | error | error |
| `grid/grid-root.tsx:338` | useMountFixed | Grid.Root: `cellNavigation` changed after mount. The mode is read once; render a new Root (a different `key`) to switch modes. | error | error |
| `grid/grid-row.tsx:119` | useDevWarning | Grid.Row: a Row in a Grid.Body needs a `value` (a string unique within the Grid). | error | error |
| `grid/grid-table.tsx:97` | useElementCheck | Grid.Table: the grid has no accessible name (interactive mode) | error | error |
| `grid/grid-table.tsx:333` | useDevWarning | Grid.Status: rendered outside a Grid.Body. It is the Suspense fallback of a Body's rows. | error | error |
| `grid/grid-table.tsx:397` | useDevWarning | Grid.Empty: rendered inside the Grid.Table. Place Empty after the Table. | error | error |
| `hover-card/hover-card-trigger.tsx:107` | useElementCheck | HoverCard.Trigger: the trigger is not focusable; keyboard users cannot open the card. Render a link with `href` or a button, or set tabIndex={0}. | error | error |
| `internal/action/call-action.ts:91` | console.error | ${part}: `details.${name}()` was called after the action settled, so it has no effect. Call it before the action returns or its promise resolves: ... | error | error |
| `internal/action/call-action.ts:119` | console.error | ${part}: the action called both `details.keepDraft()` and `details.reject()`. The text is kept (`keepDraft()` wins, it loses nothing). Call one: ... | error | error |
| `internal/collection/use-collection-registry.ts:119` | console.error | ${part}: two ${noun} have the value ${JSON.stringify(value)}. Ids are derived from the value, so it must be unique within one ${owner}. | error | error |
| `internal/details-summary.ts:112` | useElementCheck | ${part}: expected to render a <details> element but got <${element.tagName.toLowerCa}>. The platform semantics (${String(semantics)}) need a real ... | error | error |
| `internal/details-summary.ts:127` | useElementCheck | ${part}: expected to render a <summary> element but got <${element.tagName.toLowerCa}>. Only a <summary> toggles its parent <details>. | error | error |
| `internal/form/use-field-control.ts:175` | useDevAdvice | ${component}: the `id` prop is ignored inside a Field.Root; the Field owns the control's id so that Field.Label can point at it. | warn | warn |
| `internal/form/use-field-control.ts:181` | useDevWarning | ${component}: its `name` ("${name}") differs from the Field.Root's ("${field?.name}"). The Field reads server errors and `validate`'s value by the ... | error | error |
| `internal/form/use-fieldset-group.ts:62` | useElementCheck | ${component}: expected to render a <fieldset> element but got <${el.tagName.toLowerCase()}>. The platform semantics (legend naming, disabled ... | error | error |
| `internal/form/use-fieldset-group.ts:81` | useNameWarning | ${component}: the group has no accessible name. Render a ${component.split(".")[0]}.Label (its <legend>) or a Field.Label, or give the Root ... | error | error |
| `internal/form/use-native-checked.ts:75` | useElementCheck | ${component}: expected to render an `<input type="${type}">` but got ${describeElement(el)}; the platform semantics (form participation, labels, ... | error | error |
| `internal/form/use-native-checked.ts:214` | console.error | ${component}: `preventDefault()` on the change event is not supported; it desyncs the input while the action is pending. Use controlled mode to ... | error | error |
| `internal/inline-style-recipes.ts:207` | adviseOnce | FUNSTACK UI: the inline-style value rule refused the id ${JSON.stringify(id)} (a custom `identifierPrefix`?); the part's values are applied at ... | warn | warn |
| `internal/inline-style-recipes.ts:230` | adviseOnce | FUNSTACK UI: the inline-style value rule refused `${name}` (${JSON.stringify(text)}); the part's values are applied at hydration instead ... | warn | warn |
| `internal/overlay/closed-display-check.ts:119` | warnOnce | ${part}: the element is closed but an author `display` (the `style` prop or a stylesheet rule) shows it | error | error |
| `internal/overlay/overlay-popup.tsx:198` | console.error | ${part}: `initialFocus` resolved to no element / is outside the popup (2 messages) | error | error |
| `internal/overlay/overlay-popup.tsx:236` | useDevAdvice | ${part}: `transition` has no effect in JS-free mode; the browser opens and closes the ${noun} itself, with no view transition. Animate it with CSS ... | warn | warn |
| `internal/overlay/overlay-popup.tsx:244` | useDevAdvice | ${part}: `keepMounted={false}` cannot be honoured in JS-free mode; the content is always mounted so that the server HTML is complete. To select ... | warn | warn |
| `internal/overlay/trigger-ref.ts:25` | console.error | ${part}: a second ${part} mounted for the same popup. A popup supports one ${part}: it only follows the last one mounted (its anchor, focus return ... | error | error |
| `internal/overlay/use-overlay-close.ts:105` | useElementCheck | ${part}: rendered a <${element.tagName.toLowerCa}> in JS-free mode without `action`. Only a <button> runs `command="${command}"`; this element ... | error | error |
| `internal/overlay/use-overlay-root.ts:327` | useMountFixed | ${part}: the mode changed after mount (`open`, `defaultOpen`, `open | error | error |
| `internal/overlay/use-overlay-root.ts:339` | useDevWarning | ${part}: `open` is set without `onOpenChange`. The browser can close this ${noun} | error | error |
| `internal/overlay/use-overlay-root.ts:460` | console.error | ${part}: an open was requested, but `open` is controlled and there is no `openChangeAction` to ask. Pass `openChangeAction={setOpen}`, or open it ... | error | error |
| `internal/overlay/use-popover-popup.ts:674` | useElementCheck | ${part} (every popover Popup): expected to render <div> (or the part's elements); or the Popup is inside a <p> (2 messages) | error | error |
| `internal/overlay/use-popover-popup.ts:760` | useShownNameWarning | ${part}: the popup has no accessible name. Render a Title, or give the Popup an `aria-label`. | error | error |
| `internal/overlay/use-popover-trigger.ts:182` | useElementCheck | ${part} (popover Triggers): rendered a non-<button>; only a <button> is the popover's invoker | error | error |
| `internal/render-element.ts:192` | warnOnce | FUNSTACK UI: a part's `render` prop is ${what}, which is neither an element nor a function; the part renders its default <${defaultElement}> ... | error | error |
| `internal/transition-boundary.tsx:59` | useDevWarning | ${part}: `transition` changed between undefined and a value after mount. The part renders a <ViewTransition> only when `transition` is given, so ... | error | error |
| `internal/use-copy-check.ts:53` | console.error | @funstack/ui: parts from two copies of the library are mounted on this page. If parts of the two copies are nested or share a page, they cannot ... | error | error |
| `internal/use-dev-warning.ts:71` | useDevWarning | ${component} (every controllable state, `useModeWarnings`): both `x` and `defaultX` are set | error | error |
| `internal/use-dev-warning.ts:77` | useDevWarning | ${component} (every controllable state, `useModeWarnings`): `x` changed between controlled and uncontrolled after mount | error | error |
| `listbox/listbox-group.tsx:106` | useDevWarning | Listbox.GroupLabel: rendered outside a Listbox.Group; it names nothing. | error | error |
| `listbox/listbox-group.tsx:155` | useDevWarning | Listbox.Empty: rendered inside the Listbox.List. A listbox owns only options and groups; place Empty after the List. | error | error |
| `listbox/listbox-list.tsx:134` | useNameWarning | Listbox.List: the listbox has no accessible name. Render a Listbox.Label (or a Field.Label), or give the List an `aria-label` / `aria-labelledby`. | error | error |
| `listbox/listbox-option.tsx:107` | useDevWarning | Listbox.Option: rendered outside a Listbox.List. Options belong in the listbox. | error | error |
| `listbox/listbox-root.tsx:269` | useMountFixed | Listbox.Root: `selectionMode` changed after mount. It selects the value type and is read once; render a new Root (a different `k | error | error |
| `listbox/listbox-root.tsx:275` | useDevAdvice | Listbox.Root: "multiple" is deprecated. Use selectionMode="multiple". | warn | warn |
| `menu/menu-context-trigger.tsx:126` | useDevWarning | Menu.ContextTrigger: rendered in a submenu. A Menu.Root inside a Menu.Popup is a submenu; a context menu region belongs to a top-level Menu.Root. | error | error |
| `menu/menu-context-trigger.tsx:132` | useDevWarning | Menu.ContextTrigger: `longPressDelay` is negative; it is a number of milliseconds. | error | error |
| `menu/menu-context-trigger.tsx:214` | console.error | Menu.ContextTrigger: a context menu was requested but the Menu.Root has no mounted Menu.Popup; the browser's own menu shows instead. | error | error |
| `menu/menu-group.tsx:99` | useDevWarning | Menu.GroupLabel: rendered outside a Menu.Group or Menu.RadioGroup; it names nothing. | error | error |
| `menu/menu-popup.tsx:333` | useElementCheck | Menu.Popup: rendered a <dialog>; render a <div> | error | error |
| `menu/menu-root.tsx:149` | useDevAdvice | Menu.Root: `delay` and `closeDelay` only apply to a submenu (a Menu.Root inside a Menu.Popup); a top-level menu does not open on hover. | warn | warn |
| `menu/menu-root.tsx:156` | useDevWarning | Menu.Root: rendered inside another Menu.Root but outside its Menu.Popup. A submenu's Root goes inside the parent's Menu.Popup. | error | error |
| `menu/menu-submenu-trigger.tsx:89` | useDevWarning | Menu.SubmenuTrigger: rendered in a top-level Menu.Root. Use Menu.Trigger, or put this Root inside the parent's Menu.Popup. | error | error |
| `menu/menu-trigger.tsx:159` | useDevWarning | Menu.Trigger: rendered in a submenu. Use Menu.SubmenuTrigger, which is also an item of the parent menu. | error | error |
| `menu/use-menu-item.ts:52` | useDevWarning | ${part}: rendered outside a Menu.Popup. | error | error |
| `meter/meter-root.tsx:158` | warnOnce | Meter.Root: `value` is ${given}, which is not a finite number; it is rendered as `min`. | error | error |
| `meter/meter-root.tsx:165` | warnOnce | Meter.Root: `max` (${max}) must be greater than `min` (${min}); the percentage is rendered as 0. | error | error |
| `multi-select/multi-select-group.tsx:111` | useDevWarning | MultiSelect.GroupLabel: rendered outside a MultiSelect.Group; it names nothing. | error | error |
| `multi-select/multi-select-list.tsx:77` | useDevWarning | MultiSelect.List: rendered outside a MultiSelect.Popup. The listbox must be inside the Popup, which is the element the library shows and hides. | error | error |
| `multi-select/multi-select-list.tsx:86` | useNameWarning | MultiSelect.List: the listbox has no accessible name. Render a MultiSelect.Label, or give the List an `aria-label` / `aria-labelledby`. | error | error |
| `multi-select/multi-select-popup.tsx:141` | useElementCheck | MultiSelect.Popup: rendered a non-<div> | error | error |
| `multi-select/multi-select-trigger.tsx:150` | useElementCheck | ${part}: rendered a <${element.tagName.toLowerCa}>. Render a <button>: the popovertarget invoker relationship, which keeps a press on the Trigger ... | error | error |
| `multi-select/multi-select-trigger.tsx:182` | console.error | ${part}: the combobox has no accessible name (its content is its value). Render a MultiSelect.Label (or a Field.Label), or give the Trigger an ... | error | error |
| `navigation-menu/navigation-menu-popup.tsx:187` | useElementCheck | NavigationMenu.Popup: a second Popup mounted in the same Item | error | error |
| `navigation-menu/navigation-menu-popup.tsx:201` | console.error | NavigationMenu.Popup: the Popup does not directly follow its NavigationMenu.Trigger. Render the Popup immediately after the Trigger: Safari puts a ... | error | error |
| `number-field/number-field-input.tsx:106` | useDevWarning | NumberField.Input: `name` belongs on NumberField.Root (it goes to the hidden number input); on the visible input it would post the formatted text. | error | error |
| `number-field/number-field-input.tsx:113` | useElementCheck | NumberField.Input: rendered <${element.tagName.toLowerCa}${type === "" ? "" : ` type}>. Render an <input> of type "text", "search" or "tel": a ... | error | error |
| `number-field/number-field-input.tsx:137` | useNameWarning | NumberField.Input: the input has no accessible name. Render a NumberField.Label (or a Field.Label), associate a <label for>, or give it aria-label ... | error | error |
| `number-field/number-field-input.tsx:192` | useDevAdvice | NumberField.Input: `render` has type="${renderType ?? ""}"; the visible input is rendered as type "text". A number input would re-introduce the ... | warn | warn |
| `number-field/number-field-label.tsx:53` | useElementCheck | NumberField.Label: expected a <label> element but got <${element.tagName.toLowerCa}>. The Label names the input through `for`, which only a ... | error | error |
| `number-field/use-number-field-dev-warnings.ts:29` | useDevWarning | NumberField.Root: `value` / `defaultValue` must be a finite number or `null`; got ${String(value ?? defaultVa}, treated as empty. | error | error |
| `number-field/use-number-field-dev-warnings.ts:36` | useDevWarning | NumberField.Root: `min` (${String(min)}) is greater than `max` (${String(max)}). | error | error |
| `number-field/use-number-field-dev-warnings.ts:40` | useDevWarning | NumberField.Root: `step` and `largeStep` must be positive numbers; using the defaults. | error | error |
| `number-field/use-number-field-dev-warnings.ts:45` | useDevWarning | NumberField.Root: `notation` other than standard cannot be parsed back; `maximumSignificantDigits` makes rounding impossible to state (texts in ... | error | error |
| `number-field/use-number-field-dev-warnings.ts:55` | console.error | NumberField.Root: the page is `lang="${lang}"` but NumberField formats as `${formatter.locale}` (the runtime's locale); pass `locale`. | error | error |
| `number-field/use-step-button.ts:242` | useDevWarning | ${part}: `aria-label=""` leaves the button without a name. Pass the label text instead (the default is "${LABELS[direction]}"). | error | error |
| `otp-field/otp-field-input.tsx:96` | useElementCheck | OTPField.Input: rendered a non-<input> | error | error |
| `otp-field/otp-field-input.tsx:206` | console.error | OTPField.Input: the input has no accessible name. Associate a <label for>, use Field.Label, or give it aria-label / aria-labelledby. | error | error |
| `otp-field/otp-field-root.tsx:295` | useDevWarning | OTPField.Root: `length` must be a positive integer; got ${String(lengthProp)}. | error | error |
| `otp-field/otp-field-root.tsx:318` | useModeWarnings | OTPField.Root `value`: both `value` and `defaultValue` set; controlled <-> uncontrolled after mount (2 messages) | error | error |
| `otp-field/otp-field-root.tsx:323` | useDevWarning | OTPField.Root: the controlled `value` ("${valueProp ?? ""}") holds characters outside `charset` ("${charset}") or more than `length` (${length}); ... | error | error |
| `otp-field/otp-field-root.tsx:663` | console.error | OTPField.Slot: index outside the length; index used by two Slots; no Slot for an index (3 messages) | error | error |
| `popover/popover-interest-trigger.tsx:96` | useElementCheck | Popover.experimental_InterestTrigger: rendered a <${element.localName}>${element.localName === "a"}. `interestfor` applies only to a <button>, an ... | error | error |
| `progress/progress-root.tsx:137` | warnOnce | Progress.Root: `value` is ${given}, which is not a finite number; the bar is rendered as indeterminate. Pass `null` for an unknown value. | error | error |
| `progress/progress-root.tsx:146` | warnOnce | Progress.Root: `max` (${max}) must be greater than `min` (${min}); the percentage is rendered as 0. Pass `value={null}` while the total is unknown ... | error | error |
| `radio-group/radio-group-root.tsx:296` | console.error | RadioGroup.Item: an Item hydrated after its RadioGroup.Root (a Suspense boundary between them). Partial hydration of a radio group is not ... | error | error |
| `select/select-dom.ts:28` | useElementCheck | ${component}: expected to render a <${tag}> element but got <${el.tagName.toLowerCase()}>. The parser, the picker and <selectedcontent> cloning ... | error | error |
| `select/select-group-label.tsx:60` | useSelectPartRef | Select.GroupLabel: expected a <legend>; must be the first child of the Group's <optgroup> (2 messages) | error | error |
| `select/select-group.tsx:64` | useSelectPartRef | Select.Group: expected to render an <optgroup> | error | error |
| `select/select-option.tsx:95` | useSelectPartRef | Select.Option: expected to render an <option> | error | error |
| `select/select-root.tsx:182` | useDevAdvice | Select.Root: `multiple` is not supported; it is ignored. Select is a native single <select>. For several values use MultiSelect ... | warn | warn |
| `select/select-root.tsx:189` | useSelectPartRef | Select.Root: expected to render a <select> | error | error |
| `select/select-root.tsx:209` | useNameWarning | Select.Root: the <select> has no accessible name. Associate a <label for>, use Field.Label, or give it aria-label / aria-labelledby. | error | error |
| `select/select-trigger.tsx:64` | useSelectPartRef | Select.Trigger: expected a <button>; must be the first child of the <select> (2 messages) | error | error |
| `select/select-value.tsx:74` | useSelectPartRef | Select.Value: expected a <selectedcontent>; rendered outside the <select> (2 messages) | error | error |
| `slider/slider-label.tsx:58` | useElementCheck | Slider.Label: expected a <label> element but got <${element.tagName.toLowerCa}>. With one thumb the Label names the input through `for`, which ... | error | error |
| `slider/slider-root.tsx:470` | useDevAdvice | Slider.Root: a range is never empty, so `required` on the enclosing Field.Root has no effect on the slider. | warn | warn |
| `slider/slider-root.tsx:674` | console.error | Slider.Thumb: a pointer press needs a Slider.Track to map the pointer to a value. Without a Track the slider is keyboard-only. | error | error |
| `slider/slider-thumb.tsx:166` | useNameWarning | Slider.Thumb: the slider has no accessible name. Render a Slider.Label (or a Field.Label), or give the Thumb an `aria-label` / `aria-labelledby`. | error | error |
| `slider/slider-thumb.tsx:210` | useDevWarning | Slider.Thumb: `index={${index}}` is outside the value (${ctx.shown.length} ${ctx.shown.length === 1 ? }). The Thumb renders nothing. | error | error |
| `slider/slider-thumb.tsx:216` | useDevWarning | Slider.Thumb: each thumb of a multi-thumb slider needs its own name (`aria-label` or `aria-labelledby`), e.g. "Minimum price"; the thumb at index ... | error | error |
| `slider/slider-thumb.tsx:224` | useDevWarning | Slider.Thumb: its `name` ("${name}") differs from the Field.Root's ("${fieldName}"). The Field reads server errors and `validate`'s value by the ... | error | error |
| `slider/slider-value.tsx:66` | useDevWarning | Slider.Value: a multi-thumb slider has no single value to show. Pass `index` to show one thumb's value, or `children` (a function of the state) to ... | error | error |
| `slider/use-slider-dev-warnings.ts:27` | useDevWarning | Slider.Root: `step` must be a positive number (got ${String(stepProp)}); using 1. | error | error |
| `slider/use-slider-dev-warnings.ts:31` | useDevWarning | Slider.Root: `max` (${max}) is not on the step grid from `min` (${min}) with `step` ${step}: it is unreachable, as on a native range. The last ... | error | error |
| `slider/use-slider-dev-warnings.ts:40` | useDevWarning | Slider.Root: the ${value !== undefined ? "`v} (${givenValues.join(", ")}) is off the step grid or outside `min` / `max`. It is rendered as given ... | error | error |
| `slider/use-slider-dev-warnings.ts:47` | useDevWarning | Slider.Root: the values (${givenValues.join(", ")}) must be in ascending order; the thumbs would be rendered crossed. | error | error |
| `slider/use-slider-dev-warnings.ts:54` | useDevWarning | Slider.Root: the value changed shape between a number and an array after mount. The shape is fixed at mount; remount the Slider (a `key`) to ... | error | error |
| `slider/use-slider-dev-warnings.ts:64` | console.error | Slider.Root: a slider with several thumbs is a `group` and needs a name: render a Slider.Label, or pass `aria-label` / `aria-labelledby` to the Root. | error | error |
| `slider/use-thumb-registry.ts:31` | console.error | Slider.Thumb: two Thumbs have `index={${index}}`. Each value needs exactly one Thumb; give every Thumb a distinct index. | error | error |
| `slider/use-thumb-registry.ts:40` | console.error | Slider.Thumb: the thumbs of one Slider belong to different forms (a Thumb's `form` prop). A form reset is followed through the first thumb's form ... | error | error |
| `switch/switch.tsx:175` | useNameWarning | Switch: the switch has no accessible name. Wrap it in a <label>, associate a <label for>, use Field.Label, or give it aria-label / aria-labelledby. | error | error |
| `tabs/tabs-list.tsx:116` | useDevWarning | Tabs.List: the value ${JSON.stringify(optimistic} matches no Tabs.Tab. No tab is selected; the tablist itself is the tab stop. Pass null to select ... | error | error |
| `tabs/tabs-root.tsx:178` | useDevWarning | Tabs.Root: neither `value` nor `defaultValue` was passed, so no tab is selected and no panel is shown. Pass `defaultValue`, or ... | error | error |
| `tabs/use-indicator-check.ts:98` | adviseOnce | Tabs.Indicator: the indicator has no width / height, so it draws nothing | warn | warn |
| `tag-group/tag-group-empty.tsx:48` | useDevWarning | TagGroup.Empty: rendered inside the TagGroup.List. A list holds only its items; place Empty after the List. | error | error |
| `tag-group/tag-group-list.tsx:68` | useDevWarning | TagGroup.List: rendered inside another TagGroup.List. Render one List per Root. | error | error |
| `tag-group/tag-group-list.tsx:72` | useElementCheck | TagGroup.List: rendered a <${element.tagName.toLowerCa}>. Render a <ul> or an <ol>: the Tags are its <li> items. | error | error |
| `tag-group/tag-group-tag.tsx:97` | useDevWarning | TagGroup.Tag: rendered outside a TagGroup.List. Tags are the items of the list. | error | error |
| `tag-group/tag-group-tag.tsx:137` | useElementCheck | TagGroup.Tag: rendered a non-<li> | error | error |
| `tag-group/tag-group-tag.tsx:266` | useDevWarning | TagGroup.Remove: the TagGroup.Root has no `removeAction`, so a press removes nothing. Pass `removeAction` to the Root, or leave the Remove out of ... | error | error |
| `tag-group/tag-group-tag.tsx:272` | useNameWarning | TagGroup.Remove: the button has no accessible name. Give it an `aria-label` (`aria-label={`Remove ${name}`}`): the library ships no "Remove" text. | error | error |
| `text-field/text-field.tsx:536` | useElementCheck | TextField: type="search" is not supported; or rendered an element / type that is not a text input or <textarea> (2 messages) | error | error |
| `text-field/text-field.tsx:572` | useNameWarning | TextField: the field has no accessible name. Associate a <label for>, use Field.Label, or give it aria-label / aria-labelledby. | error | error |
| `toast/toast-close.tsx:73` | useNameWarning | Toast.Close: the button has no accessible name. Give it text or an `aria-label`. | error | error |
| `toast/toast-viewport.tsx:279` | console.warn | toast.update: no toast with id "${id}"; the update is ignored. | warn | warn |
| `toast/toast-viewport.tsx:487` | useDevAdvice | Toast.Viewport: another Toast.Viewport already renders this manager; this one renders nothing. Use one Viewport per manager, or ... | warn | warn |
| `toast/toast-viewport.tsx:496` | useDevWarning | Toast.Viewport: rendered inside a Dialog. The region would close with the dialog; render the Viewport once near the root of the app (it moves into ... | error | error |
| `toast/toast.ts:248` | console.error | toast(): called on the server. Toasts are client-only; the call does nothing. Return data from the Server Function and call `toast()` on the client. | error | error |
| `toggle-group/toggle-group-root.tsx:280` | useDevAdvice | ToggleGroup.Root: `orientation` is ignored inside a Toolbar.Root; the group follows the Toolbar's orientation. | warn | warn |
| `toggle-group/toggle-group-root.tsx:286` | useDevAdvice | ToggleGroup.Root: `loop` is ignored inside a Toolbar.Root; the Toolbar's `loop` applies. | warn | warn |
| `toggle-group/toggle-group-root.tsx:291` | useDevAdvice | ToggleGroup.Root: `experimental_focusGroup` is ignored inside a Toolbar.Root. A nested focusgroup would split the Toolbar's single Tab stop; set ... | warn | warn |
| `toggle-group/toggle-group-root.tsx:303` | useMountFixed | ToggleGroup.Root: `exclusive` changed after mount. Switching between exclusive and multiple mode is not supported; the group keeps the mode it ... | error | error |
| `toggle-group/toggle-group-root.tsx:388` | console.error (via `useItemOrder`) | ToggleGroup.Item: two Items share one value | error | error |
| `tooltip/tooltip-popup.tsx:121` | useElementCheck | Tooltip.Popup: the Popup is inside a <p> (`paragraphBreakMessage`) | error | error |
| `tooltip/tooltip-root.tsx:144` | console.error | Tooltip.Trigger: provides="name" together with aria-label on the trigger announces the name twice. Remove aria-label. | error | error |
| `tooltip/tooltip-root.tsx:150` | console.error | Tooltip.Trigger: the trigger is not focusable; keyboard users cannot open the tooltip. Render a <button> or a link, or set tabIndex={0}. | error | error |
| `tooltip/tooltip-root.tsx:157` | console.error | Tooltip.Popup: tooltips must not contain interactive content. Use a non-modal dialog or a popover instead. | error | error |
| `tree/tree-group.tsx:90` | useDevWarning | Tree.Group: rendered in a Tree.Item without `branch`; it renders nothing. Mark the Item as a branch. | error | error |
| `tree/tree-group.tsx:262` | useDevWarning | Tree.Empty: rendered inside the Tree.List. A tree owns only items and groups; place Empty after the List. | error | error |
| `tree/tree-item.tsx:124` | useDevWarning | Tree.Item: rendered outside a Tree.List. Items belong in the tree (or in a Group). | error | error |
| `tree/tree-item.tsx:310` | useElementCheck | Tree.Row: a link Row in a Tree with selection on | error | error |
| `tree/tree-list.tsx:90` | useNameWarning | Tree.List: the tree has no accessible name. Render a Tree.Label, or give the List an `aria-label` / `aria-labelledby`. | error | error |
| `tree/tree-root.tsx:252` | useMountFixed | Tree.Root: `selectionMode` changed after mount. It selects the value type and is read once; render a new Root (a different `key`) to switch modes. | error | error |
