## What's Changed

### Features

- **Add `Listbox`** (`@funstack/ui/listbox`, #319): an inline listbox with single or multiple selection. Parts: `Root`, `Label`, `List`, `Option`, `Group`, `GroupLabel`, `Status`, `Empty`.
  - Real keyboard focus with a single Tab stop (also in server HTML); arrow keys, Home/End, PageUp/PageDown, typeahead, and in multiple mode Shift+Arrow / Shift+click range selection and Ctrl/Cmd+A. Arrow keys reach disabled options, which are announced as unavailable.
  - Selection through `valueAction` with transitions and optimistic, pending state; a multiple value keeps pick order. Re-picking the selected option does not clear a single selection.
  - Form participation (`name`, `required`, form reset) and `Field` integration.
  - Suspense-friendly: a `Status` inside the List keeps it `aria-busy`; `Empty` renders after the List and describes it. Server HTML is busy and never empty until hydration settles, also for a Suspense boundary inside the List.
  - If the focused option is removed, focus moves to the next option, then the previous, then the List, in one move.
  - Selection changes re-render only the changed options' content (production build, 3,000 options: about 5 ms per toggle in Chromium, 9–14 ms in Firefox).
- The library is built on a new internal collection base that upcoming TagGroup and Tree will share.

### Behaviour Changes

- A multi-thumb `Slider` inside a `Field` now reacts to its form's reset, submit and edits like other Field controls (#319).

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.18...0.1.0-beta.19
