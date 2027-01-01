# #364 and #363: proposals, not accepted, nothing built

Measured on master at `16540662` (beta.30) in Chromium and Firefox (WebKit does not launch on this
machine). The prototypes were temporary browser tests and temporary patches of the library, all
removed.

## #364 Combobox: what a form posts while the text is not the selection

### Today (same in both engines)

`requestSubmit()` with the focus in the input, after the text was replaced. "Blur" is what a click
on a submit button would post, because the blur comes first.

| Combobox | Text | Passes validation | Posted | After the blur: text, posted |
| --- | --- | --- | --- | --- |
| single, selection `a` | `zz`, `Banana` | yes | `a` | `Apple`, `a` |
| single, selection `a` | empty | yes | `a` | `Apple`, `a` |
| single, `required`, no selection | `zz` | **yes** | `""` | empty, `""` |
| single, `required`, selection `a` | empty | no | | `Apple`, `a` |
| single, `allowCustomValue`, selection `a` | `zz`, `Banana` | yes | **`a`** | `zz`, `zz` (`Banana`, `Banana`) |
| single, `allowCustomValue`, selection `a` | empty | yes | **`a`** | empty, `""` |
| single, `allowCustomValue`, `required`, none | `zz` | yes | **`""`** | `zz`, `zz` |
| multiple, no chip | `zz` | yes | nothing | empty, nothing |
| multiple, `required`, no chip | `zz` | **yes** | nothing | empty, nothing |
| multiple, `allowCustomValue`, no chip | `zz` | yes | **nothing** | empty, `zz` (a chip) |
| native `<input list>` | `zz` | yes | `zz` | |

The issue's table says the text of an emptied default Combobox stays empty after the blur. Here it
went back to `Apple`; the posted value is the same.

### Others (read in the published source, not run)

- React Aria (`react-aria-components` 1.23.0, `react-stately` 3.52.0): a hidden input with the
  selected key; with `allowsCustomValue` the text input itself has the `name`. An emptied input
  clears the selection at once (single).
- Base UI (`@base-ui/react` 1.10.0): the hidden input has the value and `required`, so `required`
  is about the selection. An emptied input clears the selection at once. Free text is another
  component, Autocomplete, whose input is the form's value.
- Headless UI (`@headlessui/react` 2.2.10): an emptied input clears the selection (minified source).
- I found no rule in them that refuses a form for a search text.

### Proposal

The sentence of `field-form.md` 7.6 holds, with one reading per kind of text:

1. **Single with `allowCustomValue`: the text is the value.** The hidden input follows it at every
   `input` event, and a submission commits it as Enter does, leaving the text alone. Nothing new
   is refused.
2. **Single without it: the text is a search, and a search is no value.** While the text is not the
   selection's, the form is refused with a message of the Combobox's own (a new built-in string,
   "Select an option from the list."), as an unfinished text of 7.1: no error while typing, the
   error after a refused submission, until the next edit or pick. A click on a submit button is
   as today: the blur puts the selection's text back first, so the screen and the post agree.
3. **An emptied input is no selection, in both single modes.** Today it reverts at the blur without
   `allowCustomValue`, so a keyboard user cannot clear a Combobox that has no `Combobox.Clear`. The
   hidden input is empty from the `input` event on; `null` is dispatched at the blur, Enter or a
   submission. `required` then refuses it natively, as it does today.
4. **Multiple: the chips are the value, the text is visibly not one.** Without `allowCustomValue`
   the chips are posted and the search is posted nowhere, as today. With it, the text would be a
   value at the blur, so it is posted as one more value; it becomes a chip at the blur or Enter as
   today, not at the submission (an autosave at every key would add `z`, `zz`, `zzy`).
5. **`required` is about the selection in every mode.** Point 2 gives that for single. Multiple needs
   the validity on the selection, as MultiSelect has it with its hidden validity element.

What the user sees when the form is refused: in a Field, the message in `Field.Error`; without a
Field, the browser's bubble on the input with that message. This is the mechanism of DateField's
own message, which dev-356 ran in the three engines. Not run for Combobox.

### The strongest case against

A form that saves itself on `input` events (`onInput` → `requestSubmit()`). Every key of a search
is then a refused submission, and the error shows while the user is still choosing. Today such a
save posts the unchanged selection, which harms nothing. The narrower alternative: keep posting
the selection for a search text, and fix only points 1, 3 and 5. Then Ctrl+S with `Banana` typed
and not picked still saves Apple while the screen says Banana.

## #363 Form: text typed while a submission is pending

### Today (action of 400 ms, typing 100 ms after the submit)

| Case | After the success |
| --- | --- |
| Composer in `Form.Root`: `hello` sent, ` world` typed | the field is empty. In one Firefox run the reset came in the middle of the typing: `orld` was left, and the next Send sent it |
| The same in React's own `<form action>` | the field is empty |
| Settings: `name` saved, `yz` typed into `mail` meanwhile | `mail` is back at the saved `m@x` |
| `Dialog.Form` with `Form.Root`: `helo` sent, corrected to `hello` meanwhile | the dialog closes; `helo` is saved |
| Second save returns errors while the first success waits for 1.5 s of data | errors 1.3 s after the second submit; never, if the user types in that time |

### Proposal

**A success resets and closes only a form that still shows what was sent.** At the commit that
would reset or close, the Form compares its entries with the submitted ones (files by name, size
and date). If they differ, it does neither, and the pending ends. No new prop.

With a temporary patch (both engines):

| Case | After the success |
| --- | --- |
| Composer | `hello world` stays; the next Send sends `hello world` |
| Settings | `mail` keeps `m@xyz`; `name` keeps the typed `new ` where the server saved `new` |
| Dialog | stays open with `hello`, not pending; the next Save sends it and closes |

- The whole form, not field by field: a form that is half reset is a state no app designed. The
  cost is the `name` row: a value the server changed is not shown until the next reset.
- With 7.6 a draft is in the entries, so text in a DateField or NumberField counts.
- A `Dialog.Form` without `Form.Root` is React's: React resets it (second row of the first table),
  so it closes as today.

**Errors after a success that waits.** The newest submission ends the wait of an earlier success
also when that one waits for data of its own transition, not only when another action is pending.
With a temporary patch the errors came 114 to 124 ms after the second submit, with and without
the typing (today 1.3 s and never). The patch forced the early end of `useOwnTransition` and
wrote the result as an ordinary update; it is not a design of the code.

### The strongest case against

The composer. `hello` was sent and stays in the field as `hello world`; the user has to delete
`hello`, or sends both. And a stray key in a dialog leaves it open with no word that the save went
through. Against that: today the typed text is gone without a word, and the dialog closes over a
correction the user made.

## #364 after the user's decision: the prototype

Temporary patch of `combobox-root.tsx` and `combobox-input.tsx` on `dev/356-field` (`224fb1ce`),
removed. Chromium and Firefox, the same in both, in a plain `<form>` and in a `Field.Root` inside a
`Form.Root`. `requestSubmit()` with the focus in the input.

| Combobox | Text | Result of the submission | Then |
| --- | --- | --- | --- |
| single, selection `a` | `zz` | refused, nothing posted; in a Field no error before, the message after | blur: `Apple`, `a` |
| single, selection `a` | `Banan` | refused | Tab to Send, Enter: text `Apple`, posts `a` |
| single, selection `a` | `Banan` | refused | Backspace: the error is gone; ArrowDown, Enter: `Banana`, posts `b` |
| single, selection `a` | empty | posts `""`, action `null` | blur: empty |
| single, `required`, selection `a` | empty | refused, "Please fill out this field." | blur: action `null` |
| single, `required`, none | `zz` | refused | |
| single, `allowCustomValue`, selection `a` | `zz` | posts `zz`, action `zz` | |
| single, `allowCustomValue`, selection `a` | empty | posts `""`, action `null` | |
| multiple, none | `zz` | posts nothing | |
| multiple, `required`, none | `zz` | refused | |
| multiple, `allowCustomValue`, none | `zz` | posts `zz` | blur: a chip, action `["zz"]` |

The browser's message of an empty required `<select>`, detached or attached: "Please select an
item in the list." in both engines. Not tried: a mouse press on Send while the error shows (the
open listbox covered the button in the test page), WebKit.
