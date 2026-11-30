## What's Changed

This release fixes the blocker from the seventh dogfooding run: a pending save held every popup in the app (#206). It also adds the docs that run asked for.

### Behaviour changes

Read these before upgrading.

- **An uncontrolled part with no action prop no longer waits for other actions** (#206). It writes its value urgently, then renders its content in a deferred render, so Suspense still keeps the old content instead of showing a fallback. With a 1.5 s save pending, a Combobox list, Collapsible, NavigationMenu or Menubar now opens at once instead of about 1.4 s later. Its `data-pending` no longer shows someone else's save.
- **Still held:**
  - any part with an action prop, synchronous or async;
  - every controlled part;
  - your own transitions.

  The library's own value commits also stay held even when you pass no action: Combobox value, Slider and NumberField commits, and Menu checkbox and radio items (#251).
- **A Close part or closing `Menu.Item` with no `action` closes at once,** and shows the Root's pending state.
- **AlertDialog: Cancel no longer waits for a running Action.** The dialog closes, but the work keeps running. If it fails afterwards, the error goes to `reportError` instead of an Error Boundary. To keep the user in the dialog while the action runs, follow the recipe on the AlertDialog page.
- **`Dialog.Trigger render={<Button action={awaited} />}` opens the dialog at once** when the Root has no `openChangeAction`.
- **A controlled overlay opened with a plain `setState`** no longer shows a Suspense fallback.
- **A controlled part changed urgently, for example by a router,** now flashes `data-pending` for one commit and renders its content in a deferred render. A map with a class on `default`, or your own `<ViewTransition>`, animates that render; a string `transition` does not.

### Fixes

- **Slider:** a controlled Slider with a new `value` array on each render no longer flashes `data-pending` (#206 review).

### Documentation

- **Action props, "Pending actions hold other transitions":** rewritten to say what is still held, with the exceptions (#206).
- **Transitions page:** new sections (#249):
  - mount and unmount play only at the top of what is inserted or removed;
  - urgent and store-driven updates, with a TanStack Router worked example: copy the URL value into state inside a transition;
  - keystrokes lost when a background update mounts a boundary, with remedies.
- **Getting Started:** the `transition` text now follows beta.4's rules.
- **Recipes:**
  - the minimum CSS for Slider, Progress and the Tabs indicator;
  - Undo toasts can wait behind `limit`;
  - focus after a menu item moves its own row;
  - a Menu "close now, save in the background" recipe (#249).
- **Combobox:** the command-palette recipe is updated (#206).

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.4...0.1.0-beta.5
