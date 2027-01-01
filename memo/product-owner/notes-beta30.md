## What's Changed

A Calendar, buttons that can't run together, and forms that show their errors without waiting for the rest of the page. Every overlay now has one callback instead of two.

### Breaking Changes

**`onOpenChange` is removed from every overlay**

`openChangeAction` is the one callback. It is asked before an open or a part's close, and told when the user dismisses the popup (Escape, a click outside, a swipe). The new `details.kind` is `"request"` or `"fact"`. TypeScript reports every use of the old prop; in JavaScript, a development message does.

```tsx
// Controlled: rename the prop.
<Dialog.Root open={open} openChangeAction={setOpen}>

// Dismissals only.
<Popover.Root openChangeAction={(open, details) => { if (details.kind === "fact") onDismiss(details); }}>
```

- If you passed both props, write one function that checks `details.kind`. If your `openChangeAction` does work for every `false`, it now also runs after Escape.
- Calls don't overlap: a dismissal during an open's own action is told when that action has settled. So don't await long work in `openChangeAction` after the popup is open. Start it separately.
- An overlay with `open` but no `openChangeAction` is read-only.
- A Close part can wait for a transition of your own, such as a navigation. If a close must not wait, use your own button with `onClick={() => setOpen(false)}`.
- For logging, use the [EventLogProvider](https://ui.funstack.work/concepts/event-log).

**Forms**

- **The value that a `Form.Root` action returns now has a meaning.** An object with a non-empty `errors` or `error` is a failed submission: the form isn't reset, and its dialog stays open. If the form can't show the error, it goes to the `ActionErrorProvider`. If you return these names for another purpose, return another object.
- A second submit with the same data is ignored as long as the form is pending. Before, it could run again while the form waited for another action.
- `Form.Submit` can end before React's `useFormStatus()`, which waits for every pending action. Use `Form.Submit`, or the `pending` of the `Form.Root`.

### Features

- **[Calendar](https://ui.funstack.work/components/calendar)** (#356): one month of days, from which the user picks one. Dates are [Temporal](https://ui.funstack.work/concepts/dates) dates or ISO strings. A month can load its data, and shows busy days meanwhile.
  - It needs `Temporal` in the browser, and on a server that renders it: Node 26, or a polyfill. The other components don't.
  - Gregorian calendar and single days only for now. Ranges, a date field and a date picker are planned.
- **[ExclusiveActions](https://ui.funstack.work/components/exclusive-actions)** (#357): put it around buttons that must not run together, such as Approve and Reject. While one runs, the others are disabled and keep the focus. Put it around the Root of a dialog, not inside the Popup.
- **A form's action can return its errors** (#345): `{ errors, error }`. Most forms then need no `useActionState`.

### Improvements

- **Returned errors show as soon as the form's own action has settled**, and no longer wait for other saves on the page (#345). A form that succeeded still waits for them before it resets or closes its dialog, so that an old value never comes back.

### Fixes

**Holding a key** (#347)

- Holding Enter or Space picks, toggles or removes once. It used to remove several tags, or switch a Toggle again and again. Buttons and the steps of a NumberField still repeat.
- A key that is still held when a popup opens or closes no longer presses what gets the focus.

**Popups**

- A click on a Trigger right after the popup has closed opens it again (#348).
- In a `<label>`, a Combobox no longer opens again after a pick, and a MultiSelect no longer closes at each pick (#358).

**Forms and Tabs**

- A `validate` that throws no longer takes the page down (#351). The error is reported, and the form can be sent.
- If your app checks fields in `onBlur`, a refused Save moves the focus only once (#353).
- In nested Tabs, a refused field is no longer announced twice (#350).

### Known Issues

- Text that the user types while a form is still pending is lost if the form then resets (#363). `autoReset={false}` prevents it.
- If a successful submit is still loading its new data, the errors of the next submit wait for that data. If the user edits the field meanwhile, they don't show at all (#363).
- A NumberField submits its last committed number if your code submits the form while the user is still typing (#362), for example with a Ctrl+S shortcut. Saving with a click or Enter is not affected.
- React doesn't show a hidden `<Activity>` again while a transition that began inside it is pending (#344). In Tabs without a form around them, this can hold up the return to a tab.

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.29...0.1.0-beta.30
