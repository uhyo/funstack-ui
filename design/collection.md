# @funstack/ui conventions: collections

Part of the API conventions: section 17 of `design/conventions.md`, which keeps the heading as a
stub. Same status and rank as that document (accepted and binding; `docs/vision.md` wins over
it, it wins over a component design), and the same rule for history (`design/CHANGELOG.md`).

Inputs: `docs/research/collection-base.md` (#319), the user's scope decisions of 2026-12-12
(`design/CHANGELOG.md`), `design/components/combobox.md` and `multi-select.md` (the listbox code
that exists), prior art (React Aria collections, Base UI, Ariakit composite).

A section number that is not a heading of this document is a section of `design/conventions.md`.

## 17. Collections

### 17.1 What a collection is

A **collection** is a component whose items are parts with a `value`, where the library moves
focus (or an active mark) between the items and, in most of them, holds a selection.

| Component | Focus strategy (17.4) | Selection (17.6) | Shape |
| --- | --- | --- | --- |
| `Listbox` | real focus | single or multiple | list |
| `Tree` | real focus | none, single or multiple; plus the `open` set | tree |
| `Grid` | real focus on cells, in its interactive mode only (`design/components/grid.md` 2) | none, single or multiple rows; plus the `sort` | rows; cells are not items |
| `TagGroup` (designed after Listbox) | none: each remove button is a Tab stop | none in v1 | list; uses 17.5 only |
| `Combobox`, `MultiSelect` | virtual (`aria-activedescendant`) | as designed | list in a popup |

Not collections, and not changed: Menu, Menubar, Tabs, Accordion, Toolbar, ToggleGroup (items
read from the DOM at the key press, 3.10), Select and RadioGroup (native). Calendar is not one
either: its days are computed, not registered, and its keys are a date grid's
(`design/components/calendar.md` 5). It takes the real-focus rules of 17.4, the repair of 17.5
and the store of 17.11.

The base is **internal**: hooks in `internal/collection/`. There is no public Collection
component, no `items` prop and no render-per-item function. A collection's public API is
compound parts with JSX children, as everywhere else (section 1).

### 17.2 Items

1. **An item is a part with a `value`**: a string, unique within its Root (dev error for a
   duplicate that is mounted at the same time). The item's `id` is derived from the Root's
   `useId` and the value (`optionId`), so it is the same on the server and the client and
   across result sets.
2. **Items are children.** The consumer renders them, from data it owns, behind its own
   `<Suspense>` if they load (section 6). The library never holds the list of items as data.
3. **Only mounted items exist.** A value in the selection whose item is not mounted stays in
   the selection; the library never prunes a value because its item went away.
4. **An item's text** is its `label` prop, else the trimmed `textContent` of its element at the
   moment of use, without the text of the popups inside it (17.12). Typeahead and built-in announcements read it. `textContent`, not `innerText`:
   it does not force layout and reads content that `content-visibility` skips.
5. **Hierarchy comes from context, not from the DOM.** An item that can have child items (a
   Tree item, a Grid row) provides its value to its descendants; an item reads its parent and
   its depth from that context during render. So `aria-level` is in the server HTML, and the
   registry knows each item's parent without a DOM read.

### 17.3 The registry

Each item registers `value → { element, label, disabled, parent }` with its Root in a **layout
effect** and unregisters in its cleanup.

1. **Order is document order**, computed when it is needed (a key press, a range, select-all),
   never during render. The implementation may keep the last sorted list and check it in one
   linear pass before trusting it: a keyed reorder moves elements without any registration
   changing.
2. **Render never reads the registry.** Everything the server HTML needs comes from props and
   context: roles, ids, `aria-selected`, `aria-level`, `tabindex`. The one thing render may read
   is a **count** kept in state (how many items, how many `Status` parts), for `Empty` and
   `aria-busy`.
3. **Registration is safe in any commit.** Items appear and disappear with Suspense, with a
   transition that changes the data, with an optimistic removal and its rollback, and inside an
   `<Activity>` that hides (React runs the layout cleanups, so hidden items are not items).
   None of these moves focus, except as 17.5 says.
4. **The navigation sequence** is the registered items in document order. In a Tree the items
   of a closed branch are not in it because they are not mounted, or are inside a hidden
   `<Activity>` (rule 3); nothing is filtered by the open set, so what the keys reach is
   exactly what is shown. An `aria-disabled` item is in the sequence (3.10 rule 3), except with virtual focus
   (17.4), whose sequence is the enabled items only (Combobox and MultiSelect skip disabled
   options; `design/components/listbox.md` 5).
5. **Shapes.** Navigation is a pure function `(sequence, current, key) → target`, one per shape:
   list (17.7), tree, grid. The **tree** function is the list
   function over the same sequence plus two moves read from each entry's `parent`: "to parent"
   (the entry whose value is the current item's `parent`) and "to first child" (the first entry
   after the current one whose `parent` is the current item). It decides no opening or closing:
   the component asks it for a move only after its own open state said the key is a move
   (`design/components/tree.md` 5).
6. **A Grid's items are its rows; cells are not registered.** The **grid** function is
   `(rowCount, columnsOf(row), { row, column }, key) → { row, column }` over numbers, with no
   DOM in it. The component gives it the registered rows in document order (header rows
   included, with no value) and reads a row's cells from the row element at the key press
   (`cells`, with `colSpan` counted). A vertical move keeps the column, clamped to the row's
   last cell (`design/components/grid.md` 5, 6).

### 17.4 The active item: two strategies

Every collection has at most one **active item**: the one the keys act from. It is **urgent**
library state (2.6): it never waits for an action and is never rolled back.

**Real focus** (inline collections: Listbox, Tree, Grid). The active item is the item that has
DOM focus. No `aria-activedescendant`, no `data-active`: the item matches `:focus` and
`:focus-visible`.

1. **Rendered `tabindex`.** Every item renders `tabindex="-1"`. The container (the element
   with the composite role: `listbox`, `tree`, `grid`) renders `tabindex="0"`. Both are
   constants for React, so the server HTML has one Tab stop and a move of the active item
   re-renders nothing.
2. **The container hands focus on.** When the container itself receives focus (Tab, a label's
   click, a script), the library focuses the **entry item**. While focus is inside the
   container, the library writes `tabindex="-1"` on the container through the DOM, so Shift+Tab
   from an item leaves the collection; when focus leaves, it writes `0` back.
3. **The entry item** is, in order: the item that last had focus, if it is still in the
   sequence; the selected item (single), or the first selected item in document order
   (multiple); the first enabled item; the first item.
4. **No item yet** (empty, or loading): focus stays on the container. If an item registers while
   the container itself holds focus, the library focuses the entry item in that commit. This is
   the only case in which a registration moves focus.
5. **Focus and scrolling.** A keyboard move calls `focus({ preventScroll: true, focusVisible:
   true })` and then `scrollIntoView({ block: "nearest", inline: "nearest" })` on the item: the
   smallest scroll of the collection's scroller, and of the page only when the item would
   otherwise be outside the viewport (a focused item must be visible, WCAG 2.4.11; `scroll-padding`
   is honoured). The hand-over of rule 2 scrolls only when the container matches
   `:focus-visible` (it was reached by the keyboard), and passes that on as `focusVisible`; a
   press on the container's padding moves focus without scrolling.
6. **A pointer does not move the active item by hovering.** A press on an item focuses it (the
   browser's default for `tabindex="-1"`).
7. **`focusout` is not "left".** Chromium fires `focusout` then `focusin` when React moves the
   focused item in a keyed reorder. The base does nothing on `focusout` that cannot be undone by
   the `focusin` that follows: it only rewrites the container's `tabindex` (rule 2). It keeps
   the range anchor and the last-focused memory. A component that wants "focus left the
   collection" defers the decision past the event, as `useDeferredLeave` does.
8. **In a Grid the active item is a cell** (`Cell`, `RowHeader`, `ColumnHeader`; all render
   `tabindex="-1"`), remembered as row value and column index. Cell content stays in the tab
   order; a focus guard after the table makes the grid one Tab stop from both sides, and focus
   on a cell's content is "inside the cell", where the Grid takes only Escape and F2
   (`design/components/grid.md` 6). Rules 1 to 7 apply with "cell" for "item".

**Virtual focus** (Combobox, MultiSelect). DOM focus stays on the input or the trigger; the
active item is state, `aria-activedescendant` points at it, items show `data-active`. The rules
are `design/components/combobox.md` 6.5 and 7.1 and `multi-select.md` B.8, unchanged. The two
strategies share the registry, the item text, the navigation functions and the selection. A
virtual-focus collection does not take 17.9's settling (its items mount with the popup's open,
on the client) and its items register again when `label` or `disabled` changes (the label cache
learns the new text, combobox.md 2.3); there is no focused item for that to disturb.

Trade-off, stated: with real focus `state.active` does not exist on an item, because exposing it
would re-render items on every arrow key. Styling uses `:focus-visible`.

### 17.5 When the focused item goes away

An item that holds focus (or contains it: a tag's remove button) can be removed by the consumer's
data, by an optimistic removal, or by a parent collapsing. Every engine then drops focus to
`<body>`.

1. **The library moves focus before the browser paints**: to the next item in the sequence,
   else the previous one, else the container (or the component's fallback: TagGroup names its
   own). `preventScroll` is not set; the ring follows the removed element's `:focus-visible`.
   In the removing commit focus goes from the item to the container, before the element leaves
   the DOM (so no `focusout` towards `<body>`), and the sequence of that moment is kept; the
   sync re-render the removal schedules moves it once to the destination. The container does
   not hand focus over in between.
2. **Several items removed in one commit**: the destination is the nearest item of the kept
   sequence that survives; the commit's other removals find focus on the container and do
   nothing, so the cost does not grow with the number of removed items. With no survivor and
   new items registered, the container hands focus to the entry item (17.4 rule 4).
3. **An item that comes back does not take focus** (a rolled-back removal), except through 17.4
   rule 4 when focus is waiting on the container.
4. **In a Tree** the destination follows the hierarchy instead of rule 1's order: the removed
   item's next sibling (the next surviving item with the same `parent`), else its previous
   sibling, else its parent item, and the same from the parent upward when the parent is gone
   too; the container last. A branch that closes around focus removes every sibling, so focus
   lands on the closed branch's item.
5. **In a Grid** a row that goes away with focus in it: the cell of the same column in the next
   row, else in the previous row, else the container. A cell that goes away while its row
   stays: the row's last cell.

### 17.6 Selection

1. **Modes.** None, single, or multiple, named by the Root's `selectionMode`, fixed at mount
   (3.1). It selects the value type: no `value` props (`"none"`), `V | null` (`"single"`) or
   `readonly V[]` (`"multiple"`) (9.4.1). Listbox and Combobox have `"single"` (default) and
   `"multiple"`; Tree has all three, with `"none"` as the default.
2. **A selection change is a request**: `valueChangeAction(next, details)` in the Root's
   transition, optimistic, awaited, rolled back on rejection (2.3, 3.2). Multiple selection is
   `useMultipleSelection` unchanged: a patch reducer, `details.added` / `details.removed`,
   stacked changes re-base, their actions run one at a time in dispatch order (combobox.md 15.4).
   Persist the diff, not `next`.
3. **Order of a multiple value: pick order.** A new value is appended; a range or select-all
   appends in document order. Every comparison the library makes is set equality.
4. **What a pick does.** Single: a click, Space or Enter on an item selects it; picking the
   selected item does nothing. Multiple: a click, Space or Enter **toggles** the item. There is
   no "click replaces the selection" mode. A held Space or Enter picks once, as a native checkbox
   does: its repeats are cancelled and do nothing (also for a Tree row's open and close). While a
   typeahead is live (17.7), a held Space is one character: the repeats are cancelled there
   too, so they neither add spaces to the buffer nor pick once it has run out. In a Grid Enter does
   not pick (it belongs to the cell), and a click picks only when it is a plain click on the row
   (`design/components/grid.md` 4).
5. **Range gestures (multiple only).** The **anchor** is the item of the last plain toggle;
   the **base** is the selection right after that toggle. With no anchor yet, the anchor is the
   item that has focus when the gesture starts and the base is the current selection.

   | Gesture | Result |
   | --- | --- |
   | Shift+arrow (and Shift+Home / End / PageUp / PageDown) | focus moves; selection = base ∪ the enabled items from the anchor to the focused item |
   | Shift+click, Shift+Space | the same, to the clicked or focused item; focus moves to it |
   | Ctrl+A (Meta+A on Apple platforms) | every enabled item in the sequence is selected; if they all are already, all of them are deselected |

   Moving back towards the anchor shrinks the range: items that left the range and are not in
   the base are removed. The anchor and the base do not change during range gestures. Each
   gesture is **one** dispatch with one `added` / `removed` diff; a gesture that changes
   nothing dispatches nothing. A Shift+press does not start a text selection (its default is
   prevented and the library focuses the item).
6. **Disabled items** are never toggled and never join a range or select-all. A selected
   disabled item stays selected.
7. **Pending.** An item shows `data-pending` while the value action is pending and its
   optimistic selection differs from its committed one. Nothing is disabled while pending (3.6).
8. **Selection does not follow focus.** Moving the active item never dispatches.

### 17.7 Keys

Section 3.10 rules 1, 2, 3 and 5 apply as written. In addition:

- **PageDown / PageUp** move ten items, clamped.
- **Typeahead** (`typeahead.ts`): a 500 ms buffer matched case-insensitively as a prefix
  against each item's text, from the item after the active one, wrapping. It moves the active
  item and selects nothing. Space is a character only while the buffer is live.
- **`loop`** is a Root prop, default `false` for a collection (a list box does not wrap).
- **Ctrl+A / Meta+A** is the one modified key a collection takes (an exception to 3.10 rule
  2), and only with multiple selection.
- **Escape is not handled**: it reaches an enclosing Dialog or Popover.
- **A key pressed in a popup inside an item is the popup's** (17.12).
- **A Grid** moves in two dimensions (arrows, Home / End in the row, Ctrl+Home / Ctrl+End,
  PageUp / PageDown by ten rows), has no typeahead and no `loop`, takes Enter and F2 for the
  cell and Escape only while focus is inside a cell (`design/components/grid.md` 6).
- **A Tree** adds the horizontal arrows (open, close, to the first child, to the parent;
  mirrored under `rtl`) and `*` (`design/components/tree.md` 5).

### 17.8 Async, transitions, large collections

- **Loading.** A `Status` part inside the container is the consumer's Suspense fallback and
  marks the collection as loading: `aria-busy="true"`, `Empty` stays hidden, the entry item
  waits (17.4 rule 4). In a Tree a `Status` inside a branch's `Group` marks that Group
  only. `Empty` renders its children only when no item is mounted and nothing is
  loading.
- **No library `<ViewTransition>` per item**, and no `transition` prop on items. A consumer who
  wants reorders or removals animated wraps its own keyed `<ViewTransition>` around each item;
  the value dispatch carries the component's transition types (5.3). That includes
  `TagGroup.Tag`: the consumer's boundary stays mounted while the Tag renders nothing, and
  animates the tag's return (`design/components/tag-group.md` 8). `Tree.Group` is not an item
  but a content region rendered from the deferred open state, and has the `transition` prop of
  every content region (`design/components/tree.md` 9).
- **Default for long collections: every item in the DOM.** Find-in-page, the accessibility
  tree, typeahead, ranges and select-all then work over real elements, and no `aria-setsize` is
  needed. The docs give the CSS recipe (`content-visibility: auto` with `contain-intrinsic-size:
  auto <size>` on the items); the library ships no CSS for it (section 12).
- **A state change renders the items it changes, and no other.** Items subscribe to their own
  state in the Root's store (17.11); the transition that ends an action runs every item's thin
  outer part, and the content of the changed items only. The budget is checked at 3,000 items
  when a collection is implemented.
- **JS windowing is not part of the base.** It needs the order, the text and the set size from
  a data model instead of the DOM, and a public way to give that model; it is a separate
  decision (its own issue). The navigation functions of 17.3 rule 5 take a sequence, not the
  registry, so that a later data-backed sequence can replace it.
- **Drag and drop is not part of the base** (its own issue). Reordering will also be an action
  reachable without dragging (WCAG 2.5.7).

### 17.9 Server rendering and before hydration

The server HTML of an inline collection is complete: roles, ids, `aria-selected`, levels, one
Tab stop (the container), hidden inputs. Before hydration the container takes focus and nothing
else happens: no key moves, no click selects, and a form posts the server-rendered value. There
is no JS-free mode for a collection.

Items register in layout effects, so the server render and the hydrating one count none. Until
the registry has **settled** the container is **busy** (`aria-busy="true"`) and **not empty**
(no `data-empty`, no `Empty`): the server cannot tell a list of items from an empty one, and a
server-rendered Suspense fallback is then announced as loading. A static Grid is the exception:
a document table is never busy before a `Status` registers (`design/components/grid.md` 8). The
registry settles at its
first commit, unless that commit hydrates and the container then holds server content that has
not registered: an item element (`role="option"`, `treeitem`, a TagGroup's `<li>`, a Grid's body `<tr>`) or a `Status`
row (the `data-fsui-status` marker a `Status` renders inside its container, not its
`role="none"`, which a Tree's Items and the consumer's elements share) with no `Status`
registered, outside an `<Activity>`-hidden subtree, **inside
a Suspense boundary of the server HTML** (`<!--$-->` ... `<!--/$-->`) none of whose items has
registered. That is a boundary selective hydration has not reached yet (its server options, or
its server fallback in a streamed boundary still pending). Content outside every boundary
hydrated with the container, and a boundary with a registered item has hydrated: an unregistered
element there is the consumer's own (a non-option `role="none"` row, a TagGroup's "Add" `<li>`)
and never holds the settling. A client mount scans nothing. It settles once a commit's
registrations, or a change of the container's subtree, leave no such content. Both checks run
before paint. What the scan reads (the counts, the settling, the presence of the Label and the
`Empty`) changes at the first commit of a hydration with no user action; the container and
`Empty` read it from the Root's store, never from a context (17.11). Residue: a boundary whose server HTML holds only the consumer's own elements
matching the item selector, and no item, keeps the registry unsettled until it leaves the DOM.

### 17.10 Layering

`internal/collection/` is a fourth subfolder of `internal/` (9.1). It imports `action/` and
flat modules; it does not import `form/` or `overlay/`, and they do not import it. A component
that needs both (Combobox: a collection in a popup, with hidden inputs) composes them in its own
folder.

### 17.11 State by subscription, stable contexts

**Why.** React renders a Suspense boundary that is still dehydrated on the client, replacing its
server HTML with its fallback, when an urgent update reaches it: a context above it changes in
a synchronous render (an optimistic update, a `setState` in a layout effect, `isPending`), or
the component that creates the `<Suspense>` element renders again. An update in a transition
or a deferred render does not do this (React hydrates the boundary first; the transition may
wait for it). A `useSyncExternalStore` update in another component does not either, and a
subscriber inside the boundary hydrates with the server snapshot and then takes the current
one, with no hydration error. Measured with React 19.3.1 in Chromium and Firefox.

**Why a store update is different.** It is about what an update reaches, not its priority (a
store update is synchronous too). React names below are those of react-dom 19.3.1.

- A context change is propagated down the tree (`propagateContextChanges`). React cannot see
  the readers inside a dehydrated boundary, so it marks the boundary itself as having work. A
  parent that renders again and passes a new `<Suspense>` element does the same through new
  props (`didReceiveUpdate` in `beginWork`).
- A boundary with work first gets one try at hydrating ahead of the update
  (`getBumpedLaneForHydration`, `SelectiveHydrationException`). If its content is ready, it
  hydrates and nothing is lost. If not, React renders it on the client
  (`retrySuspenseComponentWithoutHydrating` in `updateDehydratedSuspenseComponent`): a
  synchronous render must commit, so the fallback replaces the server HTML; a transition does
  not commit while content already shown would be hidden, so it stays pending instead.
- A store update schedules only the subscribed components. A subscriber that renders again and
  passes the same `children` leaves the boundary with the same props, no changed context and
  no work, so React skips it. Subscribers inside the boundary do not exist yet; they mount at
  hydration with the server snapshot and then take the current one.

So, for a collection whose items are in the server HTML (Listbox, Tree, TagGroup, Grid):

1. **A context provided above the items carries only values that never change, or that change
   only in a transition or deferred render.** Ids, the mode props fixed at mount, the registry
   and its registrations, the focus strategy, stable event handlers (reading the latest props
   through a ref), the store itself. Two changing values are allowed, each memoized so that an
   urgent render of the Root provides the same object:
   - the deferred state a content region renders (a Tree's shown open set), so that the region
     opens in the action's transition, with its types and its `<ViewTransition>`, and keeps
     old content while new content suspends (3.2);
   - the **settled snapshot** of the item state: the snapshot the store mirrors (rule 3), as of
     the last render in which an action of the Root ended (an epoch set inside the action's
     transition) or a fact the Root renders from its props changed in a transition or deferred
     render (`useDeferredValue` of the committed value with `disabled`, `readOnly` and
     `required`). The epoch moves on every awaited dispatch, a controlled Root with no action
     prop included (its dispatch is awaited too, conventions 2.3, and ends with the optimistic
     value reverting to the parent's). It is what makes a change that arrives in a transition
     commit (`data-pending` clearing after a success, a returning tag, a controlled value or
     `disabled` replaced in a transition) part of that commit, so a `<ViewTransition>` around an
     item captures it. The undo of a failed pick is not such a change: it is an urgent render
     (conventions 2.5 rule 7) and is on screen, with the end of `data-pending`, before the commit
     that ends the action, so no `<ViewTransition>` captures it. An urgent render (a pick, an open, a removal) provides the same object,
     and so does the deferred render that follows an urgent change of a fact when the snapshot
     equals the one the urgent commit published: a change already on screen moves nothing, and
     starts no view transition.
2. **Everything else is in one store per Root** (`internal/collection/`). The **item state
   snapshot**: the optimistic selection, the optimistic open set, a TagGroup's removing set,
   the pending values and the Root's `pending`, `disabled` / `readOnly` / `required`. And the
   **registry facts**, which are in the store only: the counts and the settling, and the
   presence of optional parts (Label, `Empty`, `Status`).
3. **The store is a mirror, not the source of truth.** The Root keeps its state as before
   (`useControllableAction`, `useOptimistic`, `useTransition`; section 3) and writes what it
   rendered into the store in a **layout effect** of every commit that changed it: the
   snapshot, and the settled snapshot of that same render (the store's **base**). Nothing that
   was a transition becomes urgent: the store only carries values that were already urgent
   (optimistic, pending) or already committed. A rejected action rolls back through the Root's
   next commit, as before. The store is never written during render.
4. **An item reads the store with `useSyncExternalStore` and a selector for its own value**
   (`selected`, `open`, `pending` of this item, packed into one primitive by a module-level
   selector that takes the item's value, so its `getSnapshot` keeps its identity), **and the
   settled snapshot from context**. When the context value is not the store's base, the render is
   newer than the last publish (the transition that ended an action or replaced the committed
   value) and the item selects from the context value; otherwise from the store. So an urgent
   change (a pick, an open, a removal) renders the items whose answer changed and no other, plus
   one cheap listener call per mounted item; the transition that ends the action runs every
   item's thin outer part. The **server snapshot** is the store's first value (the Root's first
   render): the server render, the hydration, and a boundary that hydrates late all start from
   it.
5. **An urgent change shows one synchronous render after the Root's commit**, in the same
   task, before paint. A change in a transition shows in the transition's own commit (rule
   4). While a boundary is still dehydrated, that transition's context change reaches it, and
   React holds the whole transition until the boundary has hydrated: the commit that ends an
   action (`data-pending` clearing, the committed value) waits
   for the late content, with no fallback. The optimistic step does not wait, nor does a failed
   change, which leaves the screen in an urgent render (conventions 2.5 rule 7). React also holds the
   boundary's hydration while an async action of the Root is in flight.
6. **A part that the store renders again does not call a function `children` again unless its
   state object changed**, so elements the consumer created there (a `<Suspense>` among them)
   keep their identity.
7. **Parts below an item** (a Tree's Indicator) subscribe themselves; the item provides only
   its value and other static facts to them.

**Not fixable by the library** (documented on the server-rendering guide and the three
component pages): while a boundary inside a collection is still dehydrated, React replaces its
server HTML with its fallback when

- the consumer changes its own context above it, or renders the component that creates the
  `<Suspense>` element again, outside a transition (controlled props set with a plain
  `setState`; an `onValueChange`-style fact that sets state);
- the boundary is created in the **Root's** function `children` or function `render`: the
  Root's state changes on the urgent path by design. Read the state in a part instead, or put
  the boundary in a memoized component.

Both keep the page correct: the boundary renders on the client when its content is ready.

`Combobox` and `MultiSelect` are not affected in what a user sees (their items are in a popup
that is closed in the server HTML) and keep their contexts. They may adopt the store later for
rule 4's cost alone.

### 17.12 A popup inside an item

An item may hold a popup: a row's Menu, a Popover in a cell, a HoverCard on a name. **An event
that comes from a popup inside an item belongs to the popup, not to the collection.** This holds
for every collection, Combobox's and MultiSelect's options included.

1. **"From a popup"** is read from the event's path (`internal/popup-boundary.ts`): there is a
   `[popover]` element or a `<dialog>` between the target and the item (or container), or the
   path does not pass the item at all (the popup is portalled; React still bubbles its events
   through the item). The path is fixed at the dispatch, so a target that its own handler
   replaced is still the item's. A popup that contains the collection does not count.
2. **Keys**: the container takes none of them and prevents none, so the popup's own keys,
   typing in it and pressing its buttons work.
3. **Presses**: a click in the popup does not pick the item, and a Shift+press neither moves
   focus nor starts a range. A **disabled** item cancels the clicks on its own content only
   (conventions 3.6.2): a checkbox, a link or a submit button in the popup works.
   `Combobox.Chips` leaves the press to the popup too.
4. **Escape** (Grid only: no other collection takes it): `design/components/grid.md` 6.
5. **What moves into a cell** (Grid's Enter and F2) does not count the content of a popup, which
   may stay mounted while the popup is closed. Nor do an item's text (17.2 rule 4), a tag's or a
   chip's text in an announcement, and the column label of a Grid's `announceSort`.
6. **A listbox popup keeps focus on its surface** by preventing presses (Combobox, MultiSelect,
   `Combobox.Chips`), but not in a popup inside it: a field there takes focus and the list stays
   open. In a **portalled** popup the press stays prevented, because focus there has left the
   listbox, which closes it.

Focus inside such a popup is still focus inside the item for 17.4 and 17.5 when the popup is in
the item's DOM: the item is the last-focused one, and when it goes away with the popup, focus is
repaired.
