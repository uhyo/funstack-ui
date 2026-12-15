## What's Changed

### Features

- **Add `Tree`** (`@funstack/ui/tree`, #319): a hierarchical list (ARIA tree). Parts: `Root`, `Label`, `List`, `Item`, `Row`, `Indicator`, `Group`, `Status`, `Empty`.
  - Nesting in JSX is the hierarchy; `aria-level` and `aria-expanded` are in the server HTML.
  - Open state with `open` / `defaultOpen` / `openChangeAction`. The Row flips at once (`data-open`); the Group follows, so a branch whose children suspend stays closed under `data-pending`, or shows a `Tree.Status` skeleton if you add one. `keepMounted` keeps and preloads closed children.
  - Selection with `selectionMode`: `"none"` (default), `"single"` or `"multiple"`, with Listbox's rules; ranges cross levels over the shown items. A click on a branch row selects; the Indicator and arrow keys open and close.
  - The full APG keyboard (arrows, Home/End, typeahead, `*`), mirrored under `dir="rtl"`. One Tab stop; if the focused item's branch closes or it is removed, focus moves in one step.
  - Link rows for navigation trees (`<Tree.Row render={<a href>}>`).
  - `transition` on `Tree.Group` animates opening and closing with `<ViewTransition>`.
  - No JS-free mode; the docs show a nested `<details>` outline recipe for that.
- The docs sidebar has a new "Collections" group: Listbox, TagGroup and Tree.

### Fixes

- `Listbox`: an element of your own with `role="none"` alone in a Suspense boundary inside the List no longer keeps the List busy forever. `Listbox.Status` now renders a `data-fsui-status` marker inside the List.

### Known issues

- A Suspense boundary inside a Listbox or Tree whose server HTML has not hydrated yet can be replaced by its fallback if the collection's state changes during that window (for example a Listbox whose options sit in your own component, or a click in a Tree while a branch is still hydrating) (#320).

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.20...0.1.0-beta.21
