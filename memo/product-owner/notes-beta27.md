## What's Changed

This release is about **good behaviour by default** (#329). An action that saves and sets state should give a good result without extra props, guards or hooks. Many defaults changed for this, so please read the upgrade steps. Most of them let you delete code.

### Upgrading

**1. Render an `ActionErrorProvider` at the root of your app.** The error of a failed action goes there, and no longer to an Error Boundary:

```tsx
import { ActionErrorProvider } from "@funstack/ui/action-error";

<ActionErrorProvider onError={(error) => toast({ type: "error", title: messageOf(error) })}>
  <App />
</ActionErrorProvider>;
```

Without a provider, errors go to `reportError`, and a development warning tells you so. To keep the old behaviour, throw the error again in `onError`.

**2. Compute new state from the current state.** A call that waits uses the action from the render in which the user acted, so its variables can be old by the time it runs:

```tsx
removeAction={async (tag) => {
  await removeTag(tag);
  setTags((tags) => tags.filter((t) => t !== tag)); // not setTags(tags.filter(…))
}}
```

**3. Give a control or form that switches to another record a `key`**, such as `key={item.id}`. A change that still waits is then saved for the record it was made on.

**4. Go through the breaking changes below**, and delete the guards, queues and `valid` checks that you no longer need.

### Breaking Changes

**Actions**

- **A failed action no longer reaches an Error Boundary** (step 1 above). The component goes back to the last value. TextField and NumberField keep the typed text, and a popup with a failed action stays open. To go back to the saved text, call `details.reject()`. Navigation errors of Next.js (`redirect()`, `notFound()`) still pass through.
- **A component makes one call at a time.**
  - A button ignores a click while its action is pending, and a form ignores a second submit of the same data. If every click must run, set `whilePending="run"`.
  - For a single value, the newest change waits, and a change that it replaces is never sent.
  - Changes to a set of values, tag removals and submissions with other data are all sent, in order.

**Overlays**

- **One callback is enough for a controlled overlay:** `open` with `openChangeAction={setOpen}`. `openChangeAction` is now called for Escape and a click outside too. If your action does work for every `false`, check `details.reason`.
- `onOpenChange` without an `openChangeAction` is now called with `true` too, when a Trigger asks for an open.

**Forms**

- **`valueCommitAction` and `completeAction` are never called with an invalid value**, and their `details` have no `valid`. Delete the check. A refused value stays in the field and is saved once it is valid. If the action must hear invalid text, remove the constraint, and check the text in the action.
- **A NumberField without a `step` accepts every number.** For whole numbers, set `step={1}`.
- **A server error in `Form.Root errors` blocks the form only until the user edits something in it**, and not until the edit of its own field. The message stays visible until its own field is edited, or until the next result. Style `[data-invalid]`, not `:invalid` or `:user-invalid`, because the control can be valid for the browser while the message shows. If you returned such errors as `error` only to keep the form usable, you can use `errors` again.
- A Form that mounts again does not show the errors of the last submission.

**Combobox**

- **Enter picks the first match of the typed text**, because `autoHighlight` is on by default. A value that you pass always wins. Enter waits for results that are still loading. ArrowDown after typing goes to the second match. For a list that does not filter by the text, set `autoHighlight={false}`.
- **If your list keeps the old options while it loads new ones**, read the results with `use(search(query))`, or render a `Combobox.Status` in the List. Otherwise Enter can pick an old option.
- It stays off by default for a single value with `allowCustomValue`, where Enter keeps the typed text as before.
- With `autoHighlight`, opening the listbox without typing no longer makes the first option active.
- In a tag picker, Enter on a tag that is already there keeps it, and a second Enter no longer removes the tag that was just added. With `allowCustomValue`, Enter adds the typed text only when nothing matches.
- In every Combobox, a held Enter key acts once, and a fast Enter right after typing no longer submits the form.

**Toast**

- **A toast with `type: "error"` or `priority: "high"` shows at once** and does not wait behind other toasts. Up to `limit` of them show in addition to the others, so leave room for twice the `limit`, or let the Viewport scroll. The [Toast page](https://ui.funstack.work/components/toast) has the CSS.
- A smaller `limit` no longer hides toasts that are already visible.

**Buttons and keys**

- **A button that is disabled while it has the focus keeps the focus**, with `aria-disabled` instead of `disabled` until the focus leaves. Style `[data-disabled]`, not `:disabled`.
- An `onKeyDown` of yours around a Grid now sees an Escape before the Grid prevents its default (#328).

### Features

- **`ActionErrorProvider`** (`@funstack/ui/action-error`): one place for the errors of all actions, with the component they came from.
- **An action no longer waits for an unrelated action.** A change made while another component saves shows at once. Content that has to load can then show its fallback, unless you read it through `useDeferredValue`; the [Actions page](https://ui.funstack.work/concepts/action-props) explains how.
- `onOpenChange` and `openChangeAction` may be async, and may use a router's setter or `startTransition`.
- `Dialog.Form`, `Drawer.Form` and `AlertDialog.Form` show field errors and pending state like a `Form.Root`.
- `validate` of a TextField, NumberField, Slider or OTPField works outside a form.

### Fixes

- **An old value could come back for a moment after a save, and the next change could then save it again.** It happened when an action ended while React rendered the data reloaded by the previous one, in every control that shows a value before it is saved. 0.1.0-beta.26 has this bug, so we recommend upgrading. React's own `useOptimistic` does the same (#336).
- In Firefox, a Slider did not save when a key brought it back to the value of its last commit.
- The focus returns to the Trigger of an overlay, also if the Trigger was disabled in the meantime.
- A Tooltip or HoverCard no longer opens over the open popup of its own Trigger.
- Leaving a Combobox or MultiSelect right after typing or opening no longer leaves its listbox open.
- A popup inside a row, option or tag keeps its own keys, Escapes and clicks (#328).
- A MultiSelect or Listbox that is not `required` shows the errors of its Field (#334).

### Documentation

- The concept pages are about a third of their former length, and eight rules at the top of the [Actions page](https://ui.funstack.work/concepts/action-props) cover what you need to start.
- The agent skill shrank from about 6,200 to about 2,000 words.
- New examples and recipes: a message box, buttons that exclude each other, a retry of a one-time code, and a search with fewer requests.

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.26...0.1.0-beta.27
