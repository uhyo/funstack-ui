## What's Changed

Tabs keep what the user did in them, menus close at once, and one component's save no longer holds up another. This release also fixes several ways in which a form could save the wrong value, so we recommend it to everyone.

### Breaking Changes

**Tabs keep their content**

- **A tab that the user has visited stays mounted, hidden.** Drafts, state and scroll position are there when the user comes back. For the old behaviour, set `keepMounted={false}` on the panel.
- Hidden panels use React's `<Activity>`: their effects are cleaned up, and run again when the tab is shown.
- **If a form surrounds the Tabs, hidden panels stay active instead**, so that Save always submits current values:
  - They render with every update. If typing gets slow, keep state inside the panel, use `memo`, or set `keepMounted={false}` on a heavy panel without fields.
  - Their effects go on, and don't run again when the user comes back. Content that measures itself when it mounts gets a width of 0: use a `ResizeObserver`.
  - A hidden panel that loads data needs a `<Suspense>` inside it, or an update in a transition. Otherwise your fallback covers the page, or the page freezes until the data is there.
- `keepMounted` panels are now in the server HTML. If such a panel loads data on the server, the page waits for it: put a `<Suspense>` inside the panel.
- An `id` that two visited panels share now clashes. In one form, native radio buttons with the same `name` in different panels are one group.

**Menus close when an item is chosen**

- **A Menu no longer waits for the item's `action`.** The Trigger has `data-pending` until the action has settled, so give it a style for that.
- A failed action, or `details.reject()`, no longer keeps the menu open. To close it only after the work, see [Close the menu when the work has succeeded](https://ui.funstack.work/components/menu#close-after-work).
- A context menu starts with new items each time it opens or moves, also with `keepMounted`. Control its checkbox and radio items, or they lose their value.

**Forms that call `reportValidity()` or `checkValidity()` themselves**

- After a refused Save, your own `reportValidity()` now shows the browser's message and moves the focus, as in a plain form. An error that the Field already shows stays. For a Listbox or MultiSelect it returns `false` and shows nothing.
- In a form with `noValidate`, check at the start of `onSubmit`. After an `await`, the errors show, but the focus doesn't move to them.
- In tests with jsdom, `checkValidity()` still moves the focus after a refused submission, because jsdom can't tell the two apart.

### Improvements

- **Save shows an error in a hidden tab:** it selects the tab, moves the focus to the field and shows the message.
- **A control is pending only for its own work.** `data-pending` used to last until every save on the page had ended, so a new tab panel could stay dimmed. Forms still follow React's form status (#345).
- An uncontrolled control with an async action no longer waits for another component's save (#342).
- If a menu is reopened during the save, the chosen item is shown as pending and doesn't run twice.

### Fixes

**Forms**

- **A value that `validate` refuses is no longer submitted when your app had set it** (#349), in state or through a ref. The same goes for a rule that reads another field. This affected native controls in a `Field.Control`. `validate` now runs at every submission and can run more than once, so it must be pure.
- **Typed text no longer lands in another field** (#352). After a refused Save, an app that called `checkValidity()` while the user typed moved the focus to the invalid field.

**Other components**

- Holding Enter or Space no longer runs a second menu item, or opens and closes a dialog again and again.
- A Slider or NumberField that is hidden during a drag, or while its button is held, saves its last value. The Slider used to save 0.
- After a failed removal, a tag is back at once, and a tag that your app puts back shows at once.
- Hidden content no longer speaks to screen readers. Toasts still do.

### Known Issues

- React doesn't show a hidden `<Activity>` again while a transition that began inside it is pending (#344). In Tabs without a form around them, this can hold up the return to a tab in which your own code started a transition while it was hidden.

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.28...0.1.0-beta.29
