## What's Changed

### Breaking Changes

- **`CSPProvider`'s `inlineStyles` is fixed at mount** (#321). The provider keeps the value of its first render; a later change is ignored and logs an error in development. Choose the mode once (it describes your page's CSP, which does not change while the page runs). This lets every part skip a `useSyncExternalStore` subscription unless the mode is `"after-hydration"`.

### Features

- **Add `Grid`** (`@funstack/ui/grid`, #319): a table built on native `<table>` elements, the last component of the collection plan after Listbox, TagGroup and Tree.
  - Parts: `Root`, `Table`, `Caption`, `Head`, `Body`, `Foot`, `Row`, `ColumnHeader`, `RowHeader`, `Cell`, `SortTrigger`, `SelectRow`, `SelectAll`, `Status` (`colSpan` required), `Empty`.
  - Static by default: a plain, fully readable table (also without JavaScript), with Tab through its content. Interactive with `cellNavigation` or any `selectionMode`: `role="grid"`, one Tab stop, arrow keys over cells including header rows, Home/End, Ctrl+Home/End, PageUp/PageDown; Enter activates a cell's button, link or checkbox, F2 goes into a cell's controls and Escape comes back.
  - Sorting: `sort` / `defaultSort` / `sortChangeAction` with `{ column, direction } | null`, one column, ascending or descending. Your app sorts the data; the pressed header flips at once, and the old rows stay under `data-pending` until the sorted rows arrive. Sort animations with a keyed `<ViewTransition>` per row (`fsui-grid-sort*` transition types).
  - Row selection: `selectionMode` `"none" | "single" | "multiple"` with `value` / `defaultValue` / `valueChangeAction`, Listbox's range rules, `SelectRow` / `SelectAll` checkboxes, and form submission with `name`.
  - Built for large tables: cells are not registered; 3,000 rows × 10 columns mount in about 140 ms (Chromium, production build) and an arrow key takes about 1–2 ms.
  - Docs recipes: sticky headers (CSS only) and clickable rows (a link stretched over the row).

### Improvements

- Lighter parts for every component (#321): no style-hook subscription without `inlineStyles="after-hydration"`, a single ref passed through without merging, one less props copy. A 3,000 × 10 Grid mounts about 27% faster in Chromium and 20% faster in Firefox.

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.22...0.1.0-beta.23
