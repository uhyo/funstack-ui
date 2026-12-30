## What's Changed

A bug fix release. We recommend it to everyone on 0.1.0-beta.27.

### Upgrading

- **If you copied `::view-transition { pointer-events: none }` from our docs, replace it.** With it, a click on an animating element activates what lies behind that element. The [Transitions page](https://ui.funstack.work/concepts/transitions) has the new version. Only Firefox needs it, and only when the whole page takes no clicks during a transition.
- **If you close a dialog in an `onClick` on its own empty area:** a click on the dialog during a view transition now counts as such a click.

### Fixes

**Failed changes**

- **A click right after a failed save could save the refused value again.** For a few milliseconds, the control still held that value, and the next change was computed from it. All controls that show a value before it is saved were affected.
- A failed change goes back at once, also while another component is saving (#335). A Trigger no longer looks open after its popup failed to open. Text that the user typed stays, as before.
- After a failed save, a Combobox no longer shows the text of another option, and a Slider no longer goes back too far.
- A Slider saves again when the user returns to a value that failed. A failed save no longer interrupts a drag, or a held button of a NumberField.

**Popups**

- **A press on a popup during a view transition no longer closes it** (#333). The press ends the transition, also one that your app started. With a mouse, the first click only does that, and the next one reaches the item. A tap that ends while your app still updates the page for its own transition can still close a popup.
- Tab from the last element of a page or a dialog now closes a Menu, Menubar and NavigationMenu, and the list of a Combobox or MultiSelect (#338, #340).

**Combobox**

- Tab from the last field of a page or a dialog adds the typed tag, or saves the typed text (#338).
- In a tag picker with `autoHighlight={false}`, an Enter pressed before the list appears adds the tag (#337).

**Buttons**

- A click on a button whose action is still pending no longer takes the focus (#339). Text in the field that has the focus is then saved when the user leaves it, and not by that click.

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.27...0.1.0-beta.28
