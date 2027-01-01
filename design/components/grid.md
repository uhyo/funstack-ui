# Grid

Status: **accepted** (#319, second wave; decided by the user on 2026-12-16). The fourth component on the collection base
(`design/collection.md`, conventions 17), after Listbox, TagGroup and Tree.

Inputs: `docs/vision.md`, `design/conventions.md` (3.1, 3.2, 5, 6), `design/collection.md`,
`docs/research/collection-base.md` (sections 4, 6, 8), `design/components/listbox.md` and
`tree.md`, the WAI-ARIA APG Grid and Sortable Table patterns, prior art (React Aria `Table`,
AG Grid's keyboard model, Adrian Roselli's notes on tables and grids).

What it is: a data table. By default it is a plain, readable `<table>` with sortable columns.
Opted in, it becomes an ARIA grid: the arrow keys move between cells and rows can be selected.
One component, native table elements in both modes.

A "section N" below is a section of this document; "17.x" is `design/collection.md`.

## 1. Anatomy

```tsx
<Grid.Root
  selectionMode="multiple"
  value={selected}
  valueChangeAction={saveSelection}
  sort={sort}
  sortChangeAction={async (next) => setSort(next)}
>
  <Grid.Table>
    <Grid.Caption>Members</Grid.Caption>
    <Grid.Head>
      <Grid.Row>
        <Grid.ColumnHeader>
          <Grid.SelectAll aria-label="Select all members" />
        </Grid.ColumnHeader>
        <Grid.ColumnHeader column="name">
          <Grid.SortTrigger>Name</Grid.SortTrigger>
        </Grid.ColumnHeader>
        <Grid.ColumnHeader column="joined">
          <Grid.SortTrigger firstDirection="descending">Joined</Grid.SortTrigger>
        </Grid.ColumnHeader>
      </Grid.Row>
    </Grid.Head>
    <Grid.Body>
      <Suspense fallback={<Grid.Status colSpan={3}>Loading…</Grid.Status>}>
        <MemberRows sort={sort} />
      </Suspense>
    </Grid.Body>
  </Grid.Table>
  <Grid.Empty>No members.</Grid.Empty>
</Grid.Root>;

// MemberRows: the consumer's data, as rows
members.map((m) => (
  <Grid.Row key={m.id} value={m.id}>
    <Grid.Cell>
      <Grid.SelectRow aria-label={`Select ${m.name}`} />
    </Grid.Cell>
    <Grid.RowHeader>
      <a href={`/members/${m.id}`}>{m.name}</a>
    </Grid.RowHeader>
    <Grid.Cell>{m.joined}</Grid.Cell>
  </Grid.Row>
));
```

| Part | Element | Notes |
| --- | --- | --- |
| `Root` | none | State and context only. |
| `Table` | `table` | The container: `role="grid"` and the one Tab stop in interactive mode (section 2). Carries `data-pending`, `data-empty`, `aria-busy`. Renders the focus guard after itself in interactive mode (section 6). |
| `Caption` | `caption` | The table's name, natively. Optional; otherwise `aria-label` / `aria-labelledby` on the Table. |
| `Head`, `Body`, `Foot` | `thead`, `tbody`, `tfoot` | Rows in `Head` and `Foot` take no `value` and are never selected. Several `Body` parts are allowed. |
| `Row` | `tr` | In a `Body`: `value` (required, string), `disabled`. The selection item. No `label` in v1: there is no typeahead to read it. |
| `ColumnHeader` | `th scope="col"` | `column`: the column's id, required to sort by it. Carries `aria-sort`. |
| `RowHeader` | `th scope="row"` | The cell that names the row. |
| `Cell` | `td` | |
| `SortTrigger` | `button` | Inside a `ColumnHeader` with `column`. A press requests the sort (section 3). |
| `SelectRow` | `input type="checkbox"` | Inside a body Row: shows and toggles that row's selection. The consumer gives its accessible name (dev warning when missing). |
| `SelectAll` | `input type="checkbox"` | Multiple mode only (elsewhere it renders disabled, with a dev warning): checked when every enabled row is selected, `indeterminate` when some are. A press is select-all (17.6 rule 5). Name from the consumer. Unchecked in the server HTML (the enabled rows are known once they registered); its state follows a change of the rows one render after the commit that made it. |
| `Status` | `tr` > `td` | The Suspense fallback inside a `Body`. `colSpan` is required: the server cannot count columns. Marks the Table busy (17.8). |
| `Empty` | `div` | A sibling after the Table. Renders its children when no body Row is mounted and nothing is loading (17.9). |

No part renders a `<ViewTransition>` (17.8; section 9).

## 2. Two modes

| | Static (default) | Interactive |
| --- | --- | --- |
| Chosen by | nothing | `cellNavigation` on the Root, or a `selectionMode` other than `"none"` (which implies it) |
| Role | native table semantics; no ARIA but `aria-sort` | `role="grid"` on the Table; `aria-selected` on rows when rows are selectable |
| Keyboard | Tab through the content (sort buttons, links) | one Tab stop; arrow keys between cells (section 6) |
| Screen readers | table reading commands work | focus mode; table reading commands are lost |
| Selection | none | none, single or multiple |

The mode is fixed at mount. **Static is the default on purpose**: a grid role takes the table
reading commands away from screen-reader users (research 4), so it must be asked for. Sorting,
loading and `Empty` work in both modes.

Row selection needs the grid role (only a grid's rows can be `aria-selected`), which is why
selecting implies cell navigation.

## 3. Sorting

```ts
interface GridSort {
  column: string;
  direction: "ascending" | "descending";
}
// Root
sort?: GridSort | null;
defaultSort?: GridSort | null;
sortChangeAction?: (next: GridSort | null, details: GridSortChangeDetails) => void | Promise<void>;
```

- **The library does not sort.** Rows are the consumer's children (17.2). `sort` is state the
  consumer reads to order or fetch its data; `sortChangeAction` is the request (2.1), in the
  Root's transition, optimistic, awaited, rolled back on rejection.
- **A press on a `SortTrigger`** (a held key is one, conventions 3.9.20) requests its column: ascending first (`firstDirection`
  changes that), then it flips. A press on another column starts at that column's first
  direction. There is no third "unsorted" step in v1; `null` is reachable only from props.
- **`details` is `{ reason, column, previous }`.** `reason` is `"activate"`: the press is the only
  thing that asks. It is there because every change details type has one (conventions 2.2), and
  the event log's entry takes it (conventions 16.5).
- **One sorted column in v1.** Multi-column sorting would be a `sortMode` on the Root and a
  list value, as `selectionMode` is (3.1); the single descriptor stays the default shape.
- **What shows when** (3.2):
  - the pressed `SortTrigger` shows the new direction at once: `data-sort`, `state.sort`
    (optimistic), `data-pending` until the sort has settled;
  - `aria-sort` on the `ColumnHeader` follows the **shown** sort (deferred committed), so it
    changes in the commit that brings the rows in their new order;
  - the rows keep the old order, the Table has `data-pending`, until the consumer's data
    arrives in the transition. A `Status` fallback shows only for a boundary that is new.
- **Announcement.** `announceSort?: (sort, columnLabel, state) => string | null` on the Root:
  the text is announced with `ariaNotify()` on the Table when the sort has settled (as
  TagGroup's `announceRemoved`). No text of the library's own.
- **Before hydration** a `SortTrigger` does nothing. A consumer who needs sorting without JS
  renders links in the headers instead.

## 4. Row selection

`selectionMode: "none" | "single" | "multiple"`, default `"none"`, fixed at mount (3.1), with
`value` / `defaultValue` / `valueChangeAction` and `name` / `form` (hidden inputs, as
`listbox.md` 7 without `required`; a Grid does not join a `Field`). The items are the body Rows. 17.6 applies as written, with
these points:

- **A pick**: Space on any cell of the row, a click on the row, or its `SelectRow` checkbox.
  Single: selects (picking the selected row does nothing). Multiple: toggles.
- **A click picks only when it is a plain click on the row**: not when it started on
  interactive content (a link, a button, an input, a `SortTrigger`), and not when it ends a
  text selection (dragging to select text in a cell), and not when it is in a popup opened from
  a cell (17.12).
- **Enter does not pick** in a Grid: it belongs to the cell (section 6).
- **Ranges** (multiple): Shift+ArrowUp / ArrowDown (and Shift+PageUp / PageDown), Shift+click,
  Shift+Space, a Shift+click on a `SelectRow`; Ctrl+A / Meta+A and `SelectAll`. Anchor, base
  and one dispatch per gesture as 17.6 rule 5. Shift+ArrowLeft / ArrowRight only move.
- **Shown as**: `aria-selected="true"` / `"false"` on every body Row (a disabled one too, with
  `aria-disabled`, as Tree), `data-selected`,
  `data-pending` on a Row whose optimistic and committed selection differ (17.6 rule 7).
- **Disabled** (Root or Row): never picked, never in a range; its cells are still reachable.

## 5. Cells are not items

A Grid registers its **Rows** (17.3), header rows included (without a value). The navigation
sequence is the `Head` rows, the body rows, then the `Foot` rows, each in document order. Cells register
nothing: a cell is addressed as (row, column index) read from the row element's `cells` at the
key press, as 3.10 reads DOM items. So a table of 3,000 rows and 10 columns has 3,000
registrations, and a `Cell` subscribes to nothing.

- `colSpan` is honoured: the column index of a cell is the sum of the spans before it, and a
  vertical move lands on the cell that covers the same column.
- `rowSpan` in a `Body` is not supported in interactive mode (dev warning).

## 6. Focus and keyboard (interactive mode)

Real focus (17.4), with the **cell** as the active item: every `Cell`, `RowHeader` and
`ColumnHeader` renders `tabindex="-1"`, the Table `tabindex="0"`.

- **Entry cell**: the cell that last had focus (same row value and column, if still there);
  else the first cell of the selected row (the first selected row in multiple mode); else the
  first cell of the first body row; else the first header cell.
- **On a cell**:

  | Key | Does |
  | --- | --- |
  | Arrow keys | one cell; no wrap; Left / Right mirrored under `rtl`. Header rows are part of the grid |
  | Home / End | first / last cell of the row |
  | Ctrl+Home / Ctrl+End | first cell of the first row / last cell of the last row |
  | PageUp / PageDown | ten rows, same column (17.7) |
  | Space, Shift+Space, Shift+arrows, Ctrl+A | selection (section 4) |
  | Enter | the cell's own action: if the cell holds exactly one focusable element and it is a button, a link or a checkbox, Enter presses it (a header's `SortTrigger` sorts; a link navigates). Otherwise focus moves into the cell. A held Enter does this once, and its repeats do nothing to the content either (conventions 3.9.20) |
  | F2 | focus moves into the cell (its first focusable element); nothing if there is none |
  | Tab / Shift+Tab | leave the grid |

- **Inside a cell** (focus is on the cell's content, by F2, Enter or a click): the Grid takes no
  key except **Escape** and **F2**, which return focus to the cell. Arrow keys belong to the
  content. Tab moves natively, so it can walk into the next cell's content; that cell is then the
  one focus is inside.
- **In a popup opened from a cell** the Grid takes no key at all (17.12).
- **Escape closes or leaves one thing at a time.** The Table records it in capture and decides
  last (conventions 15 rule 4), so it comes after what is inside the cell and before what encloses
  the Grid. It does nothing when something inside handled the Escape, when a popup opened from the
  cell is shown (in the cell, the picker of a `<select>` included, or a popover elsewhere that an
  element of the cell names with `popovertarget`, `commandfor` or `aria-controls`: a portalled
  Combobox list), or when a handler moved focus out of the cell. So with focus on a Combobox in a
  cell the first Escape closes the list and the second returns to the cell.
- **One Tab stop from both sides.** Cell content stays in the tab order (the library does not
  rewrite the consumer's elements). Instead:
  - Tab on a cell: the library moves focus to a **focus guard** (an empty `span` the Table
    renders right after the `<table>`) during `keydown`, and the browser's own Tab continues
    from there, out of the grid. Shift+Tab does the same from the Table itself.
  - While focus is outside the grid the guard has `tabindex="0"`, so Shift+Tab into the grid
    lands on it and it hands focus to the entry cell, as the Table does for Tab. It is `-1`
    in the server HTML and while focus is inside.
- **No typeahead and no `loop`** in a Grid.
- **A row that goes away while focus is in it** (17.5): the same column in the next row, else
  in the previous row, else the Table. A column that goes away: the last cell of the row.
- **Scrolling** is 17.4 rule 5. With a sticky header, the consumer sets `scroll-padding-top`
  on the scroller so a focused cell is not hidden under it (docs recipe).

## 7. ARIA

| Part | Static | Interactive adds |
| --- | --- | --- |
| Table | `aria-busy` while a `Status` is mounted; `aria-describedby` → `Empty` while it renders | `role="grid"`, `tabindex`, `aria-multiselectable="true"` in multiple mode; `aria-busy` also while the registry has not settled |
| Row | | `aria-selected` on body rows when rows are selectable; `aria-disabled` |
| ColumnHeader | `scope="col"`, `aria-sort` on the shown sorted column (`"none"` on the other sortable ones) | `tabindex="-1"` |
| RowHeader, Cell | `scope="row"` on RowHeader | `tabindex="-1"` |
| Status | `data-fsui-status` on the `tr` | |

The implicit roles do the rest: `tr` is a row, `th` a column or row header, and `td` a
`gridcell` under `role="grid"` (Chromium verified, research 4). No `aria-rowcount` /
`aria-rowindex` in v1: every row is in the DOM.

## 8. Loading, empty, server rendering

- **Loading**: the consumer's `<Suspense>` goes inside a `Body`, around the rows, with
  `Grid.Status` as the fallback (a `tr`, so the HTML stays a valid table). A change of the data
  in a transition (a sort, a filter, a page) keeps the old rows under `data-pending`.
- **Empty**: `Grid.Empty` after the Table, as `listbox.md`. The header stays visible.
- **Server HTML** is complete in both modes. A static Grid is a plain table and is fully
  readable without JS. Before hydration an interactive Grid's Table takes focus and nothing
  else happens (17.9). The registry settles as 17.9 says, with a body `tr` as the item
  element. A static Grid's server HTML has no `aria-busy`.
- **State by subscription from the start** (17.11): Rows read `selected`, `pending` and
  `disabled` from the Root's store and the settled snapshot; `SortTrigger`, `SelectRow` and
  `SelectAll` subscribe themselves; the shown sort is the one deferred value in context (as a
  Tree's shown set). A `<Suspense>` in a `Body` that hydrates late keeps its server rows
  through a pick or a sort elsewhere.

## 9. ViewTransition, styling recipes

- The consumer wraps each row in its own keyed `<ViewTransition>` to animate a sort or a
  removal: the sort and the value dispatch carry the types below, and the reorder happens in
  the sort's transition. A focused cell keeps focus through a keyed reorder (17.4 rule 7).
- **A rejected pick is not animated by a row's `<ViewTransition>`.** The selection returns in an
  urgent render, before the browser handles the next event (conventions 2.5 rule 7), and a view
  transition needs a transition commit. The commit that ends the action follows with nothing
  left to change. To animate it, use a CSS transition on `data-selected`. The same holds for
  Listbox and Tree.
- Transition types (5.3): `fsui-grid`; `fsui-grid-sort` with `fsui-grid-sort-ascending` /
  `fsui-grid-sort-descending`; `fsui-grid-select` / `fsui-grid-deselect`.
- **Sticky headers are CSS only** (`position: sticky` on the header cells, in the consumer's
  scroller). Docs recipe, with the `scroll-padding-top` note of section 6.
- **Long tables**: every row in the DOM (17.8). `content-visibility: auto` does not apply to
  table boxes, so the docs recipe lays the table out with `display: grid` and `subgrid` rows
  first; the table semantics survive that in Chromium (research 4; not verified in Firefox
  and WebKit, and the docs say so).

## 10. Props and types (summary)

```ts
type GridSelectionMode = "none" | "single" | "multiple";

interface GridRootBaseProps {
  cellNavigation?: boolean; // default false; implied by a selection mode
  sort?: GridSort | null;
  defaultSort?: GridSort | null;
  sortChangeAction?: (next: GridSort | null, details: GridSortChangeDetails) => void | Promise<void>;
  announceSort?: (sort: GridSort | null, columnLabel: string, state: GridRootState) => string | null;
  disabled?: boolean;
  // no `dir`: the direction is the Table's computed CSS `direction` (direction-locale.md)
  children?: ReactNode | ((state: GridRootState) => ReactNode);
}
// GridRootNoneProps: selectionMode?: "none"; no value props
// GridRootSingleProps: selectionMode: "single"; value?: V | null; defaultValue; valueChangeAction; name; form
// GridRootMultipleProps: selectionMode: "multiple"; value?: readonly V[]; ...

interface GridSortChangeDetails {
  reason: ChangeReason; // always "activate" today: a SortTrigger is the only thing that asks
  column: string;
  previous: GridSort | null;
  event: Event;
}
```

State and data attributes: Root state `{ sort, value, pending, disabled }`; Table
`data-pending`, `data-empty`, `data-disabled`; Row `data-selected`, `data-pending`,
`data-disabled`; ColumnHeader `data-sort` (shown); SortTrigger `data-sort` (optimistic),
`data-pending`.

## 11. Not in v1

Each is its own issue; the design keeps them possible.

- **JS windowing.** The navigation function takes row and column counts, not the DOM, and Rows
  have values, so a data-backed sequence can replace the registry later (17.8). The table
  stays a `<table>`; `aria-rowcount` / `aria-rowindex` come with it.
- **Column resizing and reordering, row reordering, drag and drop** (WCAG 2.5.7 needs a
  non-drag path for each).
- **Treegrid** (expandable rows): use Tree, or a later `treegrid` mode.
- **Cell selection, cell editing as a model.** A cell can hold an input today (section 6's
  "inside a cell"); there is no edit / commit API.
- **Multi-column sort, an "unsorted" step, a `rowAction`** (a row's one action is a link or a
  button in a cell, reached with Enter).
  A clickable row is a link in a cell, stretched over the row with CSS (docs recipe);
  `Grid.Row` takes no `onClick` in either mode.
- **`required`** for the selection, typeahead.

## 12. Async walkthroughs

- **Sort, data from the server.** Press "Joined": its trigger shows descending and
  `data-pending` at once; the action sets the consumer's `sort` state; the rows component
  suspends on the new data inside the transition; old rows stay, Table `data-pending`. The
  data arrives: one commit reorders the rows (the consumer's `<ViewTransition>`s animate),
  moves `aria-sort`, clears pending; `announceSort` speaks.
- **Sort rejects.** The trigger's direction reverts with the transition; nothing else moved.
- **Two sorts in a row.** Each press flips from the optimistic value; the last one wins when
  they settle (3.3).
- **Pick while sorting.** The row shows selected at once (store); both actions settle
  independently.
- **Selected row leaves the data** (a filter): it stays in the value (17.2 rule 3).

## 13. To verify in a browser at implementation

- The focus guard: Tab and Shift+Tab from a cell leave the grid, and Shift+Tab into the grid
  lands on the entry cell. Probed for Tab out in Chromium 156 and Firefox 157
  (`memo/architect/probes-grid/`); WebKit, and the way in, are not.
- `td` is exposed as `gridcell` and `aria-selected` on `tr` in Firefox and WebKit; `aria-sort`
  with a button in the header in all three.
- A `SelectRow` pressed before hydration is put back to the selection when the Grid hydrates.
- Screen readers (a human task): static mode keeps table commands; interactive mode announces
  row selection and sort; the focus guard is silent.
- 3,000 rows of 10 cells: an arrow key renders nothing; a pick renders the changed rows only;
  mount cost of the `Cell` parts against plain `td`s.
- A late-hydrating `Body` boundary through a pick and a sort (17.11 rows).
- The `display: grid` recipe with `content-visibility` keeps table semantics in Firefox.
