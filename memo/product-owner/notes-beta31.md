## What's Changed

A DateField, a DatePicker, and forms that submit what they show. Typed text, clicks and messages no longer get lost when something on the page changes at the wrong moment.

### Breaking Changes

**Forms**

- **After a successful save, a form that the user has edited since the submit is no longer reset** (#363). What they typed meanwhile stays, and the next submit sends it. The form of a dialog that closes is reset as before.
  - In a form that creates a record, the next submit then creates a second one. Show that the first one was saved, or go to the new record.
  - To empty a field at every submit, clear it in `onSubmit`, as in the [message box recipe](https://ui.funstack.work/components/field#message-box).
- Code that submits the same data again after every save needs `autoReset={false}` (#369).

**Combobox** (#364)

- A form is refused while the Input shows a search text that isn't the selection, with the browser's own "select an item" message. It used to submit the old selection. With `allowCustomValue`, the typed text is submitted.
- Emptying the Input clears the selection. The text used to go back to the selected option.

**NumberField** (#362)

- While the user types, the form already has the typed number. So the `validate` of a Field gets it at every key, and can show an error for `1` on the way to `12`.
- In your tests, give the input the focus before you type.

**Tests with real clicks**

- A second click at the same place, within 500 ms of the one that closed a popup, dialog or toast, does nothing (#371, #373). If an end-to-end test needs that click, [wait or use the keyboard](https://ui.funstack.work/concepts/browser-owned-state#double-click).

### Features

- **[DateField](https://ui.funstack.work/components/date-field)** (#356): a text field that reads a date as the user types it, in the order, the month names and the digits of their language. A text that it can't read for certain is refused, not guessed.
- **[DatePicker](https://ui.funstack.work/components/date-picker)** (#356): a DateField with a calendar in a popover. A typed and a picked day are one value and call one action. A pick closes the calendar at once, and the save goes on in the field.

Both need `Temporal`, as the Calendar does: on a server that renders them, Node 26 or a polyfill. Ranges of dates come next.

### Improvements

- **A form submits what its fields show, or it is refused** (#362, #364). This also holds for Ctrl+S and `requestSubmit()` while the user is still typing.
- **A press on Save is no longer lost when an error appears or disappears** (#354). Errors wait until the mouse button or the finger is up, so the layout doesn't move under the press.
- **The second click of a double click no longer presses what is under a popup that has just closed** (#371). For toasts, it no longer dismisses the next toast or runs its action (#373).

### Fixes

- A `keepMounted` Dialog, Drawer or Popover that is opened again during its save shows at once. It used to wait for the save (#372).
- A submit right after the previous one has settled is no longer taken for its success (#369).
- A NumberField without a `name` no longer keeps the form after a submit from inside the field (#375).
- TextField keeps the typed text if the user leaves the field during a save that then fails.
- A pick in a Combobox inside a `<label>` is no longer cleared, and a click on text in a popup no longer reaches the Trigger (#361).
- In WebKit, Tab leaves a Calendar inside a popup.
- If a tab change is refused because of an invalid field, screen readers are told every time.
- On the docs site, links to a section scroll to it.

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.30...0.1.0-beta.31
