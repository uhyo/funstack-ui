## What's Changed

### Fixes

- **A Suspense boundary inside `Listbox`, `Tree` or `TagGroup` keeps its server HTML until it hydrates** (#320). Before, a selection, an open, a removal, or (for a Listbox whose options sit in your own component) hydration itself could replace a still-hydrating boundary's server content with its fallback. These components now keep their changing item state in a per-collection store read with `useSyncExternalStore`, and their contexts change only in transitions.
  - While a boundary is still hydrating, the optimistic step (selection, opening, removal) shows at once; the commit that ends the action waits until the boundary has hydrated, with `data-pending` shown meanwhile. No fallback, no hydration errors.
  - View transitions are unchanged: a rejected pick's rollback, `data-pending` clearing, a returning tag, a Tree Group opening, and `disabled`/`readOnly`/`required` changed in a transition all land inside the view-transition capture. An urgent `disabled` change starts no view transition.
- Selecting in a long Listbox or Tree without an action re-renders only the changed items (3,000 items, production build: about 2 ms in Chromium for a Listbox toggle, 7 ms for a Tree pick).

### Docs

- The Suspense page has a new section, "Boundaries that hydrate late", and the Listbox, Tree and TagGroup pages list the two cases the library cannot cover: your own urgent context change or re-render above a boundary, and a boundary created directly in the Root's function `children`.

**Full Changelog**: https://github.com/uhyo/funstack-ui/compare/0.1.0-beta.21...0.1.0-beta.22
