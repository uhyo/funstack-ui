# #250: console.error vs console.warn for development messages

Branch `dev/250`. Rule in conventions 9.5 (first bullet), changelog entry 2026-12-01 #250.

## Release note (for the next CHANGELOG / release notes)

Development messages now have two levels. `console.error` stays for misuse that breaks
behaviour or accessibility (missing accessible names, wrong `render` elements, misplaced or
missing parts, invalid prop values, mode switches after mount, API misuse, hydration hazards).
Advice, where the component still works as rendered, is now logged with `console.warn`, so a test
suite that fails on `console.error` no longer trips on it. Moved from `console.error` to
`console.warn`:

- `transition` has no effect in JS-free mode: Accordion.Item, Accordion.Panel, Collapsible.Root,
  Collapsible.Panel, and the Popups of Dialog, AlertDialog, Drawer, Popover and NavigationMenu
  (`useJsFreePropWarnings` in `internal/overlay/overlay-popup.tsx`).
- `keepMounted={false}` cannot be honoured in JS-free mode (the same Popups).
- Accordion.Item: `defaultOpen` is ignored in library mode.
- The `id` prop of a form control inside a Field.Root is ignored (Field.Control, Checkbox,
  Switch, Select, TextField, ... every control using the shared Field hook).
- Select.Root: `multiple` is not supported; it is ignored.
- Slider.Root: `required` on the enclosing Field.Root has no effect.
- ToggleGroup.Root inside a Toolbar.Root: `orientation`, `loop`, `experimental_focusGroup` are
  ignored.
- Menu.Root: `delay` and `closeDelay` only apply to a submenu.
- NumberField.Input: a `render` element with `type="number"` is rendered as type text.
- Toast.Viewport: another Toast.Viewport already renders this manager.
- `toast.update`: no toast with that id; the update is ignored.
- The inline-style value rule refused an id or a value (CSPProvider; values applied at
  hydration instead).
- Drawer.Popup: a press in a vertically scrolling element of a side drawer did not start a swipe.

## Inventory (2026-12-01, `packages/ui/src`, non-test)

Helpers: `useDevWarning` / `useDevAdvice` (`internal/use-dev-warning.ts`), `warnOnce` /
`adviseOnce` (`internal/dev-warn.ts`), `useMountFixed`, `useModeWarnings`, `useElementCheck`,
`useNameWarning`, `useShownNameWarning`, `useShownDescriptionWarning`, `useSelectPartRef`
(select-dom), `useItemOrder` duplicate message, and direct `console.error` inside `if (isDev)`.
Script used to list them: an AST walk over every dev callee (same list as
`production-bundle.test.ts`), about 170 call sites.

Everything not in the release note list above stays `console.error`. Groups:

- Element checks (all `useElementCheck`, `select-dom`, details/summary, fieldset, native input):
  error.
- Accessible name / description checks (`useNameWarning`, `useShownNameWarning`,
  `useShownDescriptionWarning`, MultiSelect.Trigger, OTPField.Input, Slider group, multi-thumb
  names, step button `aria-label=""`, Tooltip focusable / interactive content / double name,
  HoverCard focusable): error.
- Misplaced or missing parts (GroupLabel outside a group, List outside Popup, Option outside
  List, Chips without `multiple`, Menu trigger kinds, nested Field.Root, no control in a Field,
  Trigger without Popup, ContextTrigger without Popup, Slider without Track, NavigationMenu
  Popup not after Trigger, Popup inside `<p>`, second trigger, second Popup, Toast.Viewport in a
  Dialog, Drawer without Close, Drawer scrolling itself): error.
- Invalid or contradictory values (NaN, min > max, step, length, charset, duplicates of
  option values / thumb indexes / slot indexes / item values, off-grid values, `max` off grid,
  unsorted thumbs, value/defaultValue both set, `validate` without `name`, Field name mismatch,
  Combobox value without inputValue, Tabs no selection / unknown value, NumberField
  formatter warnings, locale mismatch): error.
- Mode switches after mount (`useMountFixed`, `useModeWarnings`, transition boundary
  undefined <-> value, Slider shape): error.
- API misuse (`details.reject()` after settle, `preventDefault()` on change, `toast()` on the
  server, controlled open request without `openChangeAction`, `open` without `onOpenChange`,
  invalid `render` prop, Button `action` + `formAction` / `type`, Dialog.Form without action,
  `initialFocus` unresolved, Field.Control `readOnly` on a non-text control, NumberField.Input
  `name`): error.
- Environment: two library copies, RadioGroup partial hydration: error.
- `report-dropped.ts` (`console.error` fallback for `reportError`) is not a dev message: it
  reports a dropped action error in every build. Unchanged.

## React's practice

React 19 logs misuse with `console.error` (missing `key`, controlled <-> uncontrolled switch,
`value` without `onChange`, strict-mode `UNSAFE_*` lifecycles, legacy context) and keeps
`console.warn` for messages that do not break anything: the "componentWillMount has been
renamed" deprecations (`packages/react-reconciler/src/ReactStrictModeWarnings.js`).
