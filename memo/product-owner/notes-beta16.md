## What's Changed

### Behaviour changes

- **Popover, Menu, Combobox, MultiSelect, HoverCard, NavigationMenu: a close is reported at the browser's closing `beforetoggle`, innermost first in every engine.** When one gesture closes several popups (a Popover or Menu inside a Dialog, a submenu and its menu), the innermost reports first, and before the Dialog, in Chromium, Firefox and Safari alike. Chromium used to report the Dialog first and could lose the inner popup's close entirely (#295). What you may notice:
  - `onOpenChange(false, …)` runs a moment earlier, while the popup is still `:popover-open` and before the browser restores focus.
  - `details.event` of a browser-initiated close is the `beforetoggle` `ToggleEvent` (same `newState` and `source`) instead of the `toggle`.
  - A Trigger that is not a `<button>` (already a development warning), pressed while its popup is open, now reports `"dismiss"` like any outside press.
  - The click that ends a press which light-dismissed a popup opens nothing, including a Combobox `openOnClick` input reached through its `<label>`.
  - A parent that closes inside `startTransition` may see the popup simply end closed rather than re-open and close; writing state directly is still the advice.
  - A Dialog's own close is unchanged.

### Features

- **`details.keepDraft(message?)` for TextField and NumberField.** When a save in `valueCommitAction` fails, call `return details.keepDraft("Couldn't save")` instead of `reject()`: the user's text stays as an unsaved draft (`data-unsaved`, `state.unsaved`), Enter retries, Escape goes back to the saved text. Inside a `Field.Root` the message shows in `Field.Error` while the field is unsaved (it never blocks form submission). `reject()` still means "roll back" everywhere. A refused NumberField draft shows the formatted number (`12.0` comes back as `12`). See the TextField page (#300).
- **Event log: JS-free overlays are logged after hydration.** A Popover, Dialog, AlertDialog, Drawer or NavigationMenu Item in JS-free mode (no open-state props) now logs its opens and closes as facts (`kind: "fact"`, `value: true` / `false`, `"activate"` or `"dismiss"`) once the page has hydrated, and stays JS-free. A popup already open at hydration logs one `"platform"` open. You no longer need `defaultOpen={false}` just to log one (#299).

### Fixes

- A JS-free Popover's Trigger or `popovertarget` close, and a followed JS-free `NavigationMenu.Link`, now record `"activate"` (#299).
- A popup hidden by an `<Activity>` (or a Suspense fallback) in the middle of its close no longer gets stuck unable to open again (#295).

### Docs

- Event log: submenus are labelled with an `id`-only `EventLogProvider` around the submenu's `Menu.Root` (#299).

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.15...0.1.0-beta.16
