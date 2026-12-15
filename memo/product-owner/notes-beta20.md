## What's Changed

### Breaking Changes

- **`selectionMode` replaces `multiple` on `Combobox.Root` and `Listbox.Root`** (#319). Use `selectionMode="multiple"` (default `"single"`). The library now names the mode of every component that holds a selection with `selectionMode`; Accordion and ToggleGroup keep `exclusive`, which controls open or pressed items rather than a selection.
  - The old `multiple` prop still works through the beta as a deprecated alias: it compiles (marked `@deprecated`), still narrows `value` to an array, and logs one development warning per Root. If both are given, `selectionMode` wins. It will be removed before 1.0.

### Features

- **Add `TagGroup`** (`@funstack/ui/tag-group`, #319): a list of removable tags. Parts: `Root`, `Label`, `List`, `Tag`, `Remove`, `Empty`.
  - The app renders its tags; `removeAction(value, details)` on the Root removes one. The tag disappears at once (optimistic) and comes back if the action fails; `data-pending` shows while removals run.
  - Each `Remove` is a real button and a Tab stop. After a removal, focus moves to the next tag's Remove, else the previous one, else the List, and the removal is announced (overridable with `announceRemoved`).
  - `Empty` shows when no tags remain and describes the List for screen readers. Server HTML is complete.
  - The removal itself does not animate (React applies optimistic updates outside a view transition); a tag that returns after a failure animates with your own `<ViewTransition>`.

### Fixes

- `Listbox.Empty` now appears on a client mount even when the List also contains elements of your own (#319).
- Combobox and MultiSelect run on the shared collection base, with less work per keystroke in long lists (no visible change).

### Testing

- Field: with jsdom 31.1 or later, `:user-invalid` works in jsdom tests and no setup stub is needed. Only jsdom 31.0.x still needs the stub from the Field page's "Testing in jsdom" section (#268).

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.19...0.1.0-beta.20
