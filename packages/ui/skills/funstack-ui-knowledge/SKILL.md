---
name: funstack-ui-knowledge
description: Use this skill when you write, review or debug code that uses `@funstack/ui` (FUNSTACK UI, the headless React component library your app uses). Its API differs from other headless libraries (action props instead of onX handlers, transitions by default, `render` instead of `asChild`), so read this before using any of its components.
---

# FUNSTACK UI Knowledge

**FUNSTACK UI** (`@funstack/ui`) is a headless React component library built on actions, transitions, Suspense and `<ViewTransition>`. It is in beta, so trust the bundled docs, which match the installed version, over your memory.

Requirements: `react` and `react-dom` `>=19.3.0`, ESM, the latest stable Chrome/Edge, Safari and Firefox.

**Read the component's page before you use it.** The docs are Markdown files at `node_modules/@funstack/ui/dist/docs/<route>.md`; `index.md` lists them. A component page starts with its Anatomy and a full example with CSS. Without the package, use https://ui.funstack.work/llms.txt. Paths below are relative to the docs root.

## The rules

1. A prop named `action` or `fooAction` is called when the user acts. Set state in it, or `await` a save.
2. While it runs, the component shows the new value and `data-pending`. Its content stays until the new content has loaded.
3. If it throws, the component goes back, typed text stays, and the error goes to `ActionErrorProvider`. Render one at the root, and show a toast there. A caught error counts as success: to show your own message, catch the error and call `details.reject()`.
4. One control makes one call at a time. A button or form ignores a repeat. Elsewhere a newer value waits, so `await save(next); setValue(next);` is right.
5. Compute new state with a function: `setTags((tags) => tags.filter(…))`. Give a control or form that switches to another record `key={item.id}`.
6. Control an overlay with `open` and `openChangeAction={setOpen}`.
7. Only the control itself changes at once. Other UI that reads your state waits for the action, and for content that loads. If that is too late, first set the value in `useOptimistic` too.
8. Load your own content from `useDeferredValue(query)`, not from `query`: the old content stays meanwhile. To refresh, change a number in the query; do not clear the cache.

`concepts/action-props.md` explains each rule.

## Setup

```tsx
import { ActionErrorProvider } from "@funstack/ui/action-error";
import { Toast, toast } from "@funstack/ui/toast";

<ActionErrorProvider onError={(error) => toast({ type: "error", title: messageOf(error) })}>
  <App />
  <Toast.Viewport>{/* components/toast.md */}</Toast.Viewport>
</ActionErrorProvider>;
```

- **Import from subpaths**: `import { Tabs } from "@funstack/ui/tabs"`. Shared types come from `@funstack/ui/types`.
- **Vite dev server**: list the subpaths you use in `optimizeDeps.include`, or the page can fail with "Invalid hook call" until it reloads. With React Server Components (`@vitejs/plugin-rsc`, FUNSTACK Static), set `optimizeDeps: { exclude: ["@funstack/ui"] }` instead. `getting-started.md`, `concepts/server-components.md`
- **Next.js**: `concepts/nextjs.md`. **React Router**: `concepts/react-router.md`. **A strict CSP**: `concepts/content-security-policy.md`.

## Mental model

- **State has three props.** `x` (controlled), `defaultX` (uncontrolled) and `xChangeAction(next, details)`. If you do not set your state to `next`, the control goes back. `undefined` means uncontrolled, so pass `null` for "nothing selected". Several values are an array.
- **Triggers show what the user asked for, content shows what is ready.** `data-pending` is on the trigger and on the part that holds the state, never on a panel. You place every `<Suspense>`: inside a panel or popup, it opens at once with a fallback; without one, the old content stays. Do not suspend in a trigger. `concepts/pending-and-optimistic.md`
- **An overlay closes in two ways.** A Close part or the Trigger asks: the overlay waits for your action. Escape or a click outside has already closed it when your action is called, with `details.kind: "fact"` instead of `"request"`. If your action saves on `false`, check the kind. Close by going back in the history with `return navigation.back().finished`, not `history.back()`. `concepts/browser-owned-state.md`
- **JS-free mode.** Without any open prop, a modal Dialog, AlertDialog or Drawer, a Popover, a NavigationMenu, an Accordion and a Collapsible work without JavaScript and before hydration. With one, such as `defaultOpen={false}`, they are in library mode: pending state, content that loads, and `transition`. Other overlays and lists need hydration.
- **A pending action never blocks another component**, but React holds your own transitions, such as a navigation, until it has settled. Do not return a promise that the UI need not wait for: `(v) => { save(v).catch(report); }`.
- **Validation.** `valueCommitAction` (TextField, NumberField, Slider), `completeAction` (OTPField) and the `valueChangeAction` of a DateField or a DatePicker get only valid values. The change actions of the other form controls get every value: before an inline save, write `if (!details.valid) return;`. `concepts/action-details.md`
- **`transition` prop.** It wraps a part in a `<ViewTransition>`. A string animates the part's own changes. For a change by your own code, pass a map (`{ "fsui-dialog-open": "fade", default: "none" }`), always with `default: "none"`, and call `addTransitionType` in your `startTransition`. Animate triggers with CSS. Give every popup a CSS exit too, because Escape starts no view transition. `concepts/transitions.md`
- **Headless.** Style `data-*` attributes, which are absent when false, and `:hover`, `:focus-visible` and `:active`. `className`, `style` and `children` accept a function of the state.
- **One Escape closes one layer.** `preventDefault()` on the `keydown` keeps a layer open.

## Things agents get wrong

1. **No `onClick`, `onChange` or `onValueChange`.** Use the action prop. There is no `onOpenChange`: `openChangeAction` is also told a dismissal. The only `on*` props report what has already happened: `onInputValueChange` (Combobox), `onValueChange` (only OTPField), `onMonthChange` (Calendar) and `onClose` (toast). A DOM handler that a part does not accept goes on its `render` element.
2. **No extra machinery around an action.** Write no `startTransition` around it, no `useOptimistic` or pending flag for the control's own value, no double-click guard, no queue and no check for old responses. If every click of an async action must run, set `whilePending="run"`.
3. **No `asChild`, no `as`.** Use `render={<MyButton />}`, a component that accepts `ref` and spreads its props. `concepts/render.md`
4. **Never set `display` on the class of a Popup.** It shows the closed popup. Write `.card:popover-open { display: grid }`, or `:open` for a `<dialog>`.
5. **Render a Popup right after its Trigger, never inside a `<p>`.** The HTML parser closes the paragraph, and hydration fails. In running text, give Tooltip.Popup or HoverCard.Popup `render={<span />}`.
6. **Style `[data-disabled]`, not `:disabled`.** A button that is disabled while focused keeps the focus with `aria-disabled`. Select an open Trigger with `[data-open]`, not `[aria-expanded]`.
7. **Call `details.reject()` before the action settles.** `void save().catch(() => details.reject())` is too late. In a TextField, NumberField or DateField, `details.keepDraft(message)` keeps the text and shows the message in the Field. A Server Function passed directly has neither: let it throw.
8. **A `Form.Root` or `Dialog.Form` action returns its errors**: `return { errors: { email: "Taken" } }`, or `{ error: "Try again." }`. Messages are strings: an error object, as in `{ data, error }`, goes to the `ActionErrorProvider`, and the form shows nothing. No state is needed. Use `useActionState` with the props `errors={state.errors} error={state.error}` only if the errors must show before JavaScript has loaded: such a form waits for every other pending action. Do not do both. In an action that is not a form's, call a `useActionState` dispatch in `startTransition`.
9. **`errors` is for what the user can correct.** It blocks a submit of the same values, until the user edits anything in the form. Put a failed request in `error`, shown by `<Form.Error />`. If you pass `state.errors`, pass it as it is, not a copy. Give every control a `name`. `components/field.md`
10. **No Error Boundary for failed actions.** It gets rendering errors only.
11. **Combobox: Enter picks the first match**, because `autoHighlight` is on by default. In single mode with `allowCustomValue` it is off, and Enter uses the typed text. A tag picker adds the typed text only when no option matches. Pass `autoHighlight={false}` for a list that does not filter by the text. While options load, suspend or render a `Combobox.Status`, or Enter can pick an old one. Without `allowCustomValue`, a form is refused while the text is a search, so do not call `requestSubmit()` on every `input`: save in `valueChangeAction`, which gets `null` when the user empties the text and leaves.
12. **Do not add an action to log.** Wrap the app in `<EventLogProvider onEvent={track}>`. Never put `typedValues` around a Combobox that takes a secret. `concepts/event-log.md`
13. **Load no data in `openChangeAction`.** Read it with `use()` in the popup's content.
14. **A Close part with an `action` does nothing before hydration.** For work without JavaScript, use `Dialog.Form` with a Server Function.
15. **No casts on `next`.** A `value` of a declared union types it. A literal `defaultValue` gives `string`, so name the type: `<RadioGroup.Root<Visibility>>`. `concepts/action-details.md`
16. **No polyfills, no provider for direction or locale.** Use the `dir` attribute and the `locale` prop. `experimental_*` props may do nothing in some browsers.
17. **A `ref` to a closed Popup with a `transition` is `null` in mount effects.** Read it in a handler.
18. **Dates are `Temporal`, not `Date`.** A date prop takes a `Temporal.PlainDate` or a string such as `"2027-01-15"`, and an action gets a `Temporal.PlainDate`. React cannot send one to a Server Function: write `valueChangeAction={(date) => date && save(date.toString())}` (in a Calendar, `null` comes only from a form reset). A DateField and a DatePicker give `null` when the user empties them: write `(date) => save(date?.toString() ?? null)`. Server rendering needs Node 26. `concepts/dates.md`
19. **`console.error` from the library is a bug in your code; `console.warn` is advice.**

## Component index

The import path is `@funstack/ui/<name>`, and the page is `components/<name>.md`, with the name in kebab case.

**Buttons**

- `Button`: `action`, `formAction`, `whilePending`.
- `ExclusiveActions`: put it around buttons that must not run together (Approve and Reject). While one runs, the others are disabled. No `busy` state needed. Buttons without an `action` (Cancel) stay usable. For buttons in a dialog or a menu, put it around the `Root`, not in the `Popup`.
- `Toggle`: `pressed` / `pressedChangeAction`.
- `ToggleGroup`: `Root`, `Item`. `value` is an array, or `string | null` with `exclusive`.
- `Toolbar`: `Root`, `Separator`. Put any focusable element inside. Disabled library buttons stay focusable.

**Disclosure**

- `Tabs`: `Root`, `List`, `Tab`, `Panel`, `Indicator`. `value` / `valueChangeAction`. Size the Indicator with `anchor-size(width)`. A Panel stays mounted, hidden, after its first visit; `keepMounted={false}` unmounts it. In a form around the Tabs, hidden panels are validated and submitted: pass `keepMounted` to every Panel if the form needs the unvisited ones. Hidden panels of a Tabs in a form stay active: they render with every update and their effects run, so keep state that changes while typing inside its panel, and give a panel that loads its own `<Suspense>`. A `keepMounted` Panel is in the server HTML.
- `Accordion`: `Root`, `Item`, `Trigger`, `Panel`. `value` / `valueChangeAction`, `exclusive`. In JS-free mode, style `:open`.
- `Collapsible`: `Root`, `Trigger`, `Panel`. `open` / `openChangeAction`. For a single disclosure.
- `NavigationMenu`: `Root`, `List`, `Item`, `Trigger`, `Popup`, `Link`. Site navigation, without menu roles. The open props are on `Item`. Set `aria-current="page"` yourself.

**Overlays**

- `Tooltip`: `Root`, `Trigger`, `Popup`, `Arrow`. No open props.
- `HoverCard`: `Root`, `Trigger` (a link), `Popup`. Extra content only, because touch cannot open it.
- `Popover`: `Root`, `Trigger`, `Popup`, `Close`, `Title`, `Description`. `open` / `openChangeAction`. In JS-free mode, style `[data-open]`.
- `Dialog`: `Root`, `Trigger`, `Popup`, `Close`, `Form`, `Title`, `Description`. `Dialog.Form` closes after its action, unless that returns `{ errors }` or `{ error }`.
- `AlertDialog`: `Root`, `Trigger`, `Popup`, `Title`, `Description`, `Cancel`, `Action`, `Form`. The `action` of `Action` does the work, and the dialog closes when it succeeds.
- `Drawer`: the parts of Dialog, on an edge with a swipe. `Popup` takes `side`. Copy the swipe CSS of its page, and render a `Close`.
- `Menu`: `Root`, `Trigger`, `Popup`, `Item`, `CheckboxItem`, `RadioGroup`, `RadioItem`, `Group`, `GroupLabel`, `Separator`, `SubmenuTrigger`, `ContextTrigger`. A `Root` in a `Popup` is a submenu. An uncontrolled `CheckboxItem` loses its state when the menu closes. The menu closes when an item is chosen, without waiting for its `action`; the `Trigger` has `data-pending` until the action settles, so style it.
- `Menubar`: one element around `Menu.Root`s, for application menus. Needs an `aria-label`.
- `Toast`: `toast()`, `toast.promise`, `toast.update`, `toast.dismiss`, `Viewport`, `Root`, `Title`, `Description`, `Action`, `Close`. Render the Viewport once.

**Forms**

- `Field` and `Form` (both on `components/field.md`): `Field.Root`, `Label`, `Control`, `Description`, `Error`; `Form.Root`, `Submit`, `Error`. A textarea is `<Field.Control render={<textarea />} />`. Do not disable fields while submitting: style `form[data-pending]`. A successful submit resets the form, but not if the user has edited it since; for a settings form, pass `autoReset={false}`. To empty a chat box at the send, clear it in `onSubmit`. Use `Form.Submit`, not `useFormStatus()`, which can stay pending after the form has finished.
- `Checkbox`, `Switch`: `checked` / `checkedChangeAction`. Checkbox has `indeterminate`.
- `CheckboxGroup`: `Root`, `Label`, `Item`, `Parent` (select all). `value` is an array.
- `RadioGroup`: `Root`, `Label`, `Item`.
- `Select`: a native `<select>` for one value. `Root`, `Trigger`, `Value`, `Option`, `Group`, `GroupLabel`, `Separator`.
- `MultiSelect`: `Root`, `Label`, `Trigger`, `Value`, `Popup`, `List`, `Option`, `Group`, `GroupLabel`, `Empty`, `Status`. Render your own labels in `Value`.
- `Combobox`: `Root`, `Label`, `Input`, `Trigger`, `Clear`, `Popup`, `List`, `Option`, `Group`, `GroupLabel`, `Empty`, `Status`; with `selectionMode="multiple"` also `Chips`, `Chip`, `ChipRemove`. You filter the options: `List` takes a function of `{ query }`. The text is `inputValue` / `onInputValueChange`. Render chip text from your own data. For a "create new" option, set `value` and `inputValue` in one update.
- `TextField`: one element that saves itself on blur or Enter, with `valueCommitAction`. For a plain input, use `<input>` or `Field.Control`.
- `NumberField`: `Root`, `Label`, `Input`, `Increment`, `Decrement`. `value` is `number | null`. Without `step`, every number is valid.
- `Calendar`: `Root`, `Previous`, `Heading`, `Next`, `Grid`, `Weekdays`, `Month`, `Days`, `Day`. `Grid` without children renders the days. To load data for a month, call `use()` in a component inside `Month`, which is the `<Suspense>` boundary: add none. Cache one promise per month. In a server-rendered page, pass `today` and `locale`. `selectionMode="range"`: the value is `{ start, end }`, the action runs after the second pick, and a form needs `startName` and `endName`.
- `DateField`: `Root`, `Label`, `Format`, `Input`, `Value`. A text field that reads a typed date on blur and Enter, in the order of `locale`. Render a `Format`, and put it in a `Field` with a `Field.Error`: a text that is not a date stays, with an error, and no action is called. `valueChangeAction` saves. For a date of birth, pass `max={today}`. A form is not submitted while the text is not a whole date. `selectionMode="range"`: two inputs, `<DateField.Input range="start" aria-label="From" />` and `range="end"`; the value is `{ start, end }`, and a form needs `startName` and `endName`. One date alone is not saved.
- `DatePicker`: the parts of DateField, with `Trigger`, `Popup` and `Calendar`. Inside `DatePicker.Calendar`, write the parts of `Calendar`. Put `value`, `min`, `max`, `locale` and `valueChangeAction` on `DatePicker.Root` only. A pick closes the popup without waiting for the save: do not control `open` for that. Give the `Trigger` an `aria-label` in the language of the page. `selectionMode="range"` goes on the Root, with the two inputs of a DateField range; the action runs after the second pick.
- `Slider`: `Root`, `Label`, `Track`, `Indicator`, `Thumb`, `Value`. Save in `valueCommitAction`, which runs once for a drag.
- `OTPField`: `Root` (`length`), `Input`, `Slot`. `completeAction` runs for a complete code. For a wrong code, show a message, and do not throw.
- `FileUpload`: `Root`, `Trigger`, `DropZone`, `List`, `Item`, `Remove`, `Retry`, `Image`. The Root holds the files: `List` takes a function of `{ items }`, and you render an `<FileUpload.Item item={item}>` for each. Without `uploadAction` the files go with the form. With it, each file is uploaded at once: return the id, which the form submits, and pass `signal` and `reportProgress` on. `fetch` reports no upload progress: copy the `XMLHttpRequest` function of the page. A `Form.Root` waits for running uploads by itself: do not disable its submit button. Put it in a `Field` with a `Field.Error`, which shows refused files. Files that a record already has are your own list: see "An edit form" on the page. A `<form>` posted before hydration sends `File`s, so the form's action takes both.
- Every form control has `readOnly`: style `[data-readonly]`.

**Collections**

- `Listbox`: `Root`, `Label`, `List`, `Option`, `Group`, `GroupLabel`, `Status`, `Empty`. `selectionMode="multiple"` makes `value` an array.
- `TagGroup`: `Root`, `Label`, `List`, `Tag`, `Remove`, `Empty`. You render the tags. Remove the value from your state in `removeAction`. Every `Remove` needs an `aria-label`. To add tags, use Combobox.
- `Tree`: `Root`, `Label`, `List`, `Item`, `Row`, `Indicator`, `Group`, `Status`, `Empty`. Mark an Item with children `branch`. `open` is an array. For links, `render={<a href />}` on the Row.
- `Grid`: `Root`, `Table`, `Caption`, `Head`, `Body`, `Foot`, `Row`, `ColumnHeader`, `RowHeader`, `Cell`, `SortTrigger`, `SelectRow`, `SelectAll`, `Status`, `Empty`. A plain table unless you set `cellNavigation` or `selectionMode`. You sort the rows from `sort` / `sortChangeAction`.

`Status` is the fallback for a `<Suspense>` in the list, and `Empty` goes after the list.

**Display and utilities**

- `Progress`, `Meter`: `Root`, `Track`, `Indicator`, `Label`, `Value`.
- `Separator`: one `<hr>`. Toolbar, Menu and Select have their own.
- `Avatar`: `Root` (`alt` required), `Image`, `Fallback`.
- No ScrollArea: style a native scroller. `components/scroll-area.md`
- `ActionErrorProvider` (`@funstack/ui/action-error`), `EventLogProvider` (`@funstack/ui/event-log`), `CSPProvider` (`@funstack/ui/csp`): see their pages in `concepts/`.
