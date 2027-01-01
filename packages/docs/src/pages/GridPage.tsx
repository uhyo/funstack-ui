import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table } from "../components/Tables.js";
import { GridSelectable } from "../examples/GridSelectable.js";
import { GridSortable } from "../examples/GridSortable.js";
import { ACTION_WAITS, functionProps, renderProp, stylingProps } from "./shared-props.js";

export function GridPage() {
  return (
    <DocPage
      title="Grid"
      description="A data table on a real <table>: static by default, with async sorting that shows the new direction at once and keeps the old rows until the sorted ones arrive; or an interactive grid with one Tab stop, arrow keys between cells, and single or multiple row selection with ranges, select-all and form submission."
    >
      <p className="page-intro">
        A Grid is a data table, built on a real <code>{"<table>"}</code>. By default, it is an
        ordinary table with sortable columns and loading rows. With <code>cellNavigation</code> or a{" "}
        <code>selectionMode</code>, it becomes an ARIA <code>grid</code>: one Tab stop, arrow keys
        between the cells, and rows that the user can select.
      </p>
      <p>
        Sorting and selecting are transitions with optimistic state. The library never sorts or
        loads your rows. For a search field above the table, see{" "}
        <a href="/concepts/pending-and-optimistic#search">Debounce</a>.
      </p>

      <Example file="GridSortable.tsx" css="grid.css">
        <GridSortable />
      </Example>

      <Callout title="Static table or grid">
        <p>
          Keep the default for a table that people read. The <code>grid</code> role is for a table
          that people operate, by selecting rows or acting on cells. It takes away the commands with
          which screen readers read a table, and makes the whole table one Tab stop.
        </p>
      </Callout>

      <BehaviourIndex />

      <h3 id="anatomy">Anatomy</h3>
      <CodeBlock>{`import { Grid } from "@funstack/ui/grid";

<Grid.Root selectionMode="multiple" sort={sort} sortChangeAction={setSort} name="member">
  <Grid.Table aria-label="Members">                {/* table; role=grid tabindex=0 when interactive */}
    <Grid.Caption>Members</Grid.Caption>           {/* caption (names the table) */}
    <Grid.Head>                                     {/* thead */}
      <Grid.Row>                                    {/* tr, no value */}
        <Grid.ColumnHeader>                         {/* th scope=col */}
          <Grid.SelectAll aria-label="Select all" />{/* input type=checkbox */}
        </Grid.ColumnHeader>
        <Grid.ColumnHeader column="name">           {/* th aria-sort */}
          <Grid.SortTrigger>Name</Grid.SortTrigger> {/* button */}
        </Grid.ColumnHeader>
      </Grid.Row>
    </Grid.Head>
    <Grid.Body>                                     {/* tbody */}
      <Suspense fallback={<Grid.Status colSpan={2}>Loading…</Grid.Status>}>
        <Grid.Row value="ada">                      {/* tr aria-selected */}
          <Grid.Cell>                               {/* td */}
            <Grid.SelectRow aria-label="Select Ada" />
          </Grid.Cell>
          <Grid.RowHeader>Ada</Grid.RowHeader>      {/* th scope=row */}
        </Grid.Row>
      </Suspense>
    </Grid.Body>
    <Grid.Foot />                                   {/* tfoot */}
  </Grid.Table>
  <Grid.Empty>No members.</Grid.Empty>              {/* div, after the Table */}
</Grid.Root>`}</CodeBlock>
      <ul>
        <li>
          <strong>Every part is its table element</strong>, so the server HTML is a complete table.
          A Row in a Body needs a <code>value</code>. A Row in the Head or the Foot has none, and
          cannot be selected.
        </li>
        <li>
          <strong>Name the table</strong> with a Caption, <code>aria-label</code> or{" "}
          <code>aria-labelledby</code>. Without a name, an interactive table logs a warning in
          development.
        </li>
        <li>
          <strong>Status is the Suspense fallback inside a Body.</strong> It is a row with one cell
          that spans <code>colSpan</code> columns. While it is shown, the Table is{" "}
          <code>aria-busy</code>.
        </li>
        <li>
          <strong>Empty goes after the Table.</strong> It renders when the Bodies have no row and
          nothing is loading.
        </li>
        <li>
          <strong>SortTrigger, SelectRow and SelectAll are optional.</strong> A column is sortable
          if its ColumnHeader has a <code>column</code>. Without checkboxes, the user selects a row
          with a click or with Space.
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <h4 id="sorting">Sorting</h4>
      <p>
        The sort is one column with a direction, <code>{"{ column, direction }"}</code>, or{" "}
        <code>null</code>. A press on a SortTrigger asks for its column in ascending order, and the
        next press for descending order (<code>firstDirection</code> changes this). There is no
        third, unsorted step.
      </p>
      <p>
        The trigger shows the new direction at once, in <code>data-sort</code>, with{" "}
        <code>data-pending</code>. Your action sets your sort state, and your rows sort themselves
        or load again. Until then, the old rows stay. The new rows appear together with the new{" "}
        <code>aria-sort</code> of the ColumnHeader.
      </p>
      <p>
        To tell screen reader users about the new order, return a text from{" "}
        <code>announceSort</code>. It is announced with <code>ariaNotify</code> (Chrome 141, Firefox
        150, Safari 27). In a browser without it, nothing is announced.
      </p>
      <p>
        If your rows load, read the sort for them through{" "}
        <a href="/concepts/pending-and-optimistic#stale-content">
          <code>useDeferredValue</code>
        </a>
        , as the example above does. The old rows then stay also if your action awaits something, or
        if another action is pending. In these cases the <code>aria-sort</code> can change before
        the rows, so mark the rows as stale while the two values differ.
      </p>
      <h4>Interactive mode and selection</h4>
      <Example file="GridSelectable.tsx" css="grid.css">
        <GridSelectable />
      </Example>
      <p>
        <code>cellNavigation</code> and <code>selectionMode</code> make the table interactive. Both
        are fixed at mount. The cells then take the focus. Enter or F2 moves into a cell, to its
        links, buttons and inputs, and Escape moves back.
      </p>
      <p>
        With a selection mode, a click on a row selects or toggles it. A click on a link, a button
        or an input in the row does not. Space selects the row of the focused cell, Shift extends a
        range, and Ctrl+A selects all. A disabled row is never selected, but the user can move
        through it.
      </p>
      <p>
        With a <code>name</code>, the selection is submitted with the form, one hidden input for
        each selected row.
      </p>

      <h3 id="clickable-rows">Clickable rows</h3>
      <p>
        <code>Grid.Row</code> takes no <code>onClick</code>, because keyboard and screen reader
        users could not use it. If a row stands for a page, put a link in one cell, usually around
        the name, and stretch it over the row with CSS. In an interactive grid, a press on the link
        does not select the row.
      </p>
      <CodeBlock language="css">{`.grid tbody tr { position: relative; }        /* the containing block of the link's ::after */
.row-link::after { content: ""; position: absolute; inset: 0; }
.grid tbody tr :is(button, input, a:not(.row-link)) {
  position: relative; z-index: 1;              /* other controls in the row stay on top */
}`}</CodeBlock>

      <h3 id="sticky-header">Sticky header</h3>
      <p>
        Make the header cells sticky with CSS. Give the scroll container a{" "}
        <code>scroll-padding-top</code> of the header's height. Otherwise, a cell that the arrow
        keys focus can be hidden under the header.
      </p>
      <CodeBlock language="css">{`.scroller { max-block-size: 20rem; overflow: auto; scroll-padding-top: 2.6rem; }
.scroller thead th { position: sticky; top: 0; background: Canvas; }`}</CodeBlock>

      <h3 id="props">Props</h3>
      <h4>
        <code>Grid.Root</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "selectionMode",
            type: '"none" | "single" | "multiple"',
            default: '"none"',
            description:
              'No selection, one row (`V | null`) or several (an array, in the order in which they were picked). Fixed at mount: a later change logs an error in development. `"single"` and `"multiple"` make the table interactive, and add `value`, `defaultValue`, `valueChangeAction`, `name` and `form`.',
          },
          {
            name: "cellNavigation",
            type: "boolean",
            default: "false",
            description:
              "Makes the table interactive without a selection: one Tab stop, and arrow keys between the cells. A selection mode includes it. Fixed at mount.",
          },
          {
            name: "sort",
            type: "GridSort | null",
            description:
              "Controlled sort, `{ column, direction }`. `null` means unsorted, and `undefined` uncontrolled.",
          },
          {
            name: "defaultSort",
            type: "GridSort | null",
            default: "null",
            description: "Initial sort in uncontrolled mode.",
          },
          {
            name: "sortChangeAction",
            type: "ChangeAction<GridSort | null, GridSortChangeDetails>",
            description:
              'Runs in the Root\'s transition when the user presses a SortTrigger. May be a Server Function. The library does not sort: read the sort to order or load your rows. If the action rejects, the sort is undone, and the error goes to the [ActionErrorProvider](/concepts/action-errors). `details` is `{ reason, column, previous, event }`, and `reason` is always `"activate"` today. ' +
              ACTION_WAITS,
          },
          {
            name: "announceSort",
            type: "(sort: GridSort | null, columnLabel: string, state: GridRootState) => string | null",
            description:
              "Returns the text that a screen reader hears when a sort by the user has settled. `columnLabel` is the text of the ColumnHeader. Without this prop, or with `null`, nothing is announced.",
          },
          {
            name: "value",
            type: 'V | null ("single"), or readonly V[] ("multiple")',
            description:
              "Controlled selection. `null` or `[]` selects nothing, and `undefined` means uncontrolled. For the order of an array and fast lookups, see [Several values](/concepts/action-details#several-values). `V` is the type of the value: see [Typed values](/concepts/action-details#typed-values).",
          },
          {
            name: "defaultValue",
            type: 'V | null ("single"), or readonly V[] ("multiple")',
            default: "null, or []",
            description:
              "Initial selection in uncontrolled mode. A form reset returns to the latest value of this prop.",
          },
          {
            name: "valueChangeAction",
            type: 'ChangeAction<V | null, GridValueChangeDetails> ("single"), or ChangeAction<V[], GridMultipleValueChangeDetails<V>> ("multiple")',
            description:
              'Runs in the Root\'s transition when the selection changes. If it rejects, that change is undone, and the error goes to the `ActionErrorProvider`. `details` is `{ reason, event }`, with `added` and `removed` in multiple mode. `reason` is `"activate"` for the user and `"platform"` for a form reset. ' +
              ACTION_WAITS,
          },
          {
            name: "name",
            type: "string",
            description:
              "With a selection mode, submits the selection: one hidden input for each selected row. A Grid does not connect to a `Field`.",
          },
          {
            name: "form",
            type: "string",
            description:
              "The `id` of the form the hidden inputs belong to, when it is not an ancestor.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description: "The user cannot sort or select, but can still move between the cells.",
          },
          ...functionProps(
            "GridRootState",
            "The parts. The function form receives the optimistic state; must not suspend.",
          ).filter((row) => row.name === "children"),
        ]}
      />
      <PartFacts
        state={
          "`GridRootState` is `{ sort, value, pending, disabled }`. `sort` and `value` are optimistic. Without a selection, `value` is `undefined`. `pending` is `true` while a sort or a selection action runs."
        }
        owned={"none: the Root renders no element (no `ref`, `className`, `style` or `render`)."}
      />

      <h4>
        <code>Grid.Table</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps("GridTableState", "The Caption and the sections."),
          renderProp("table", "GridTableState"),
        ]}
      />
      <PartFacts
        state={
          "`GridTableState` is `{ empty, pending, disabled }`. `empty` means that the Bodies have no row and nothing is loading."
        }
        owned={
          "`role`, `tabIndex` and `aria-multiselectable` (when interactive), `aria-busy`, `aria-describedby` (merged with yours), `onKeyDown`, `data-empty`, `data-pending`, `data-disabled`."
        }
        note={
          "When interactive, it also renders an empty `<span>` after the `<table>`, which makes Shift+Tab into the grid work."
        }
      />

      <h4>
        <code>Grid.Caption</code>, <code>Grid.Head</code>, <code>Grid.Body</code>,{" "}
        <code>Grid.Foot</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps("GridCaptionState / GridSectionState", "The caption text, or the rows."),
          renderProp("caption, thead, tbody or tfoot", "{}"),
        ]}
      />
      <PartFacts
        state={"None (`{}`)."}
        owned={"none."}
        note={
          "There may be several Bodies. The arrow keys reach the Head rows first and the Foot rows last."
        }
      />

      <h4>
        <code>Grid.Row</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "value",
            type: "V",
            description:
              "Required in a Body: the value of this row, unique within the Grid. Without one, a warning is logged in development. Head and Foot rows have none.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description: "The row is never selected. The user can still move between its cells.",
          },
          ...functionProps("GridRowState", "The cells, or a function of the state."),
          renderProp("tr", "GridRowState"),
        ]}
      />
      <PartFacts
        state={
          "`GridRowState` is `{ value, selected, pending, disabled }`. `value` is `null` in a Head or Foot. `selected` is optimistic. `pending` is `true` while this row's selection is changing. `disabled` includes the Root's."
        }
        owned={
          "`aria-selected`, `aria-disabled`, `onClick` and `onMouseDown` (with a selection mode), `data-selected`, `data-pending`, `data-disabled`."
        }
        note={
          "Throws outside a Head, Body or Foot. A change renders only the rows that changed, unless the component that renders them renders again too."
        }
      />

      <h4>
        <code>Grid.ColumnHeader</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "column",
            type: "string",
            description: "Makes the column sortable. This is the key that your `sort.column` uses.",
          },
          ...functionProps("GridColumnHeaderState"),
          renderProp("th", "GridColumnHeaderState"),
        ]}
      />
      <PartFacts
        state={
          "`GridColumnHeaderState` is `{ column, sort }`. `sort` is the direction that the rows have now, or `null` if this column is not sorted."
        }
        owned={
          '`scope`, `tabIndex` (when interactive), `aria-sort` (`"none"` on a sortable column that is not sorted), `data-sort`.'
        }
      />

      <h4>
        <code>Grid.RowHeader</code>, <code>Grid.Cell</code>
      </h4>
      <PropsTable
        rows={[
          ...functionProps("GridCellState"),
          renderProp("th (RowHeader) or td (Cell)", "GridCellState"),
        ]}
      />
      <PartFacts
        state={"`GridCellState`: none (`{}`)."}
        owned={'`scope="row"` (RowHeader), `tabIndex` (`-1`, interactive mode).'}
        note={
          "The arrow keys take `colSpan` into account. `rowSpan` in a Body is not supported in an interactive table, and logs a warning in development."
        }
      />

      <h4>
        <code>Grid.SortTrigger</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "firstDirection",
            type: '"ascending" | "descending"',
            default: '"ascending"',
            description:
              "The direction of the first press on this column. The next press reverses it.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description: "Native `disabled`. The Root's `disabled` has the same effect.",
          },
          ...functionProps(
            "GridSortTriggerState",
            "The column's label, or a function of the state.",
          ),
          renderProp("button", "GridSortTriggerState"),
        ]}
      />
      <PartFacts
        state={
          "`GridSortTriggerState` is `{ sort, pending, disabled }`. `sort` is the optimistic direction of this column. `pending` is `true` until that sort has settled."
        }
        owned={
          "`type` (on a `<button>`), `disabled`, `aria-disabled` (with a non-button `render`), `onClick`, `data-sort`, `data-pending`, `data-disabled`."
        }
        note={
          "Throws outside a ColumnHeader with a `column`. In an interactive table, Enter on its cell presses it."
        }
      />

      <h4>
        <code>Grid.SelectRow</code>, <code>Grid.SelectAll</code>
      </h4>
      <PropsTable
        rows={[
          ...stylingProps("GridSelectRowState / GridSelectAllState"),
          renderProp("input", "GridSelectRowState / GridSelectAllState"),
        ]}
      />
      <PartFacts
        state={
          "`GridSelectRowState` is `{ selected, pending, disabled }`, as for its row. `GridSelectAllState` is `{ checked, indeterminate, disabled }`: all enabled rows are selected, or only some."
        }
        owned={
          "`type`, `checked`, `disabled`, `onChange`, and the data attributes below. SelectAll also `indeterminate`."
        }
        note={
          'Name them with `aria-label`. Without a name, a warning is logged in development. SelectRow toggles its row, and extends the range with Shift. It throws outside a Row of a Body. SelectAll selects every enabled row, or deselects them all when all are selected. It works only with `selectionMode="multiple"`, and is unchecked in the server HTML.'
        }
      />

      <h4>
        <code>Grid.Status</code>
      </h4>
      <PropsTable
        rows={[
          {
            name: "colSpan",
            type: "number",
            description: "Required. The number of columns that the loading cell spans.",
          },
          ...stylingProps("GridStatusState"),
          { name: "children", type: "ReactNode", description: "The loading text." },
          renderProp("tr", "GridStatusState"),
        ]}
      />
      <PartFacts
        state={"`GridStatusState`: none (`{}`)."}
        owned={"`data-fsui-status`. Props other than `colSpan` go on the `<tr>`."}
        note={"Outside a Body, it logs a warning in development."}
      />

      <h4>
        <code>Grid.Empty</code>
      </h4>
      <PropsTable
        rows={[
          ...stylingProps("GridEmptyState"),
          { name: "children", type: "ReactNode", description: "The empty text." },
          renderProp("div", "GridEmptyState"),
        ]}
      />
      <PartFacts
        state={"`GridEmptyState` is `{ empty }` (always `true` while it renders)."}
        owned={
          "`id`. Renders when the Bodies have no row, no Status is shown and the Grid has hydrated. It then describes the Table."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          [
            "`data-sort`",
            "ColumnHeader, SortTrigger",
            "The direction of the column. On the ColumnHeader, it changes with the rows. On the SortTrigger, it is optimistic.",
          ],
          ["`data-selected`", "Row, SelectRow", "In the optimistic selection."],
          [
            "`data-pending`",
            "Table, Row, SortTrigger, SelectRow",
            "On the Table, a sort or a selection is pending. On the other parts, their own is.",
          ],
          ["`data-disabled`", "Table, Row, SortTrigger, SelectRow, SelectAll", "Disabled."],
          ["`data-empty`", "Table", "The Bodies have no row and nothing is loading."],
          [
            "`data-checked`, `data-indeterminate`",
            "SelectAll",
            "All, or some, enabled rows selected.",
          ],
        ]}
      />
      <CodeBlock language="css">{`.grid :is(td, th):focus-visible { outline: 2px solid; }   /* real focus on cells */
.grid tr[data-selected] { background: highlight; }
.grid[data-pending] tbody { opacity: 0.6; }                 /* old rows while sorting */
.sort[data-pending] { cursor: progress; }`}</CodeBlock>

      <h3 id="keyboard-and-aria">Keyboard and ARIA</h3>
      <p>
        In a table that is not interactive, the links and buttons are ordinary Tab stops. An
        interactive table has these keys:
      </p>
      <Table
        head={["Key", "Behaviour"]}
        rows={[
          [
            "Tab / Shift+Tab into the grid",
            "Focuses the cell that had the focus last, or else the first cell of the first selected row, or else the first cell of the first body row.",
          ],
          [
            "Tab / Shift+Tab from a cell",
            "Leaves the grid. The controls in the cells are skipped. From a control inside a cell, Tab moves as usual.",
          ],
          [
            "Arrow keys",
            "Moves by one cell, also into the header and the footer. Never wraps. Left and Right are swapped under `rtl`.",
          ],
          ["Home / End", "First / last cell of the row."],
          ["Ctrl+Home / Ctrl+End", "First cell of the first row / last cell of the last row."],
          ["PageUp / PageDown", "Ten rows, same column, clamped."],
          [
            "Enter",
            "If the cell has exactly one button, link or checkbox, presses it. Otherwise, moves the focus into the cell. Never selects the row.",
          ],
          ["F2", "Focus moves into the cell (its first focusable element)."],
          [
            "Escape, F2 inside a cell",
            "Moves the focus back to the cell. If a popup opened from the cell is shown, Escape closes the popup first.",
          ],
          ["Space", "Pick the row, once for a held key."],
          [
            "Shift+ArrowUp / ArrowDown, Shift+PageUp / PageDown, Shift+Space",
            'With `selectionMode="multiple"`, selects the range of rows from the anchor (the last row that was picked).',
          ],
          [
            "Ctrl+A / Meta+A",
            'With `selectionMode="multiple"`, selects every enabled row, or deselects them all when all are selected.',
          ],
        ]}
      />
      <ul>
        <li>
          There is no typeahead and no <code>loop</code>.
        </li>
        <li>
          If the row with the focus is removed, the focus moves to the same column of the next row,
          or else of the previous one, or else to the Table.
        </li>
        <li>
          Every row is in the DOM, so there is no <code>aria-rowcount</code> and no{" "}
          <code>aria-rowindex</code>. For very long tables, see{" "}
          <a href="#long-tables">Long tables</a>.
        </li>
      </ul>

      <h3 id="long-tables">Long tables</h3>
      <p>
        The Grid renders every row. Moving and selecting stay fast in a table with thousands of
        rows, because only the rows that changed render again. The first render costs several times
        as much as for a plain table.
      </p>
      <p>
        <code>content-visibility: auto</code> has no effect on table rows. You can lay out the table
        with <code>display: grid</code> and <code>subgrid</code> rows to use it. In Chromium, the
        table keeps its meaning for assistive technology. We have not verified this in Firefox and
        Safari, where changing the <code>display</code> of table elements has caused problems
        before, so check with a screen reader.
      </p>

      <BehaviourSection
        id="transition-types"
        summary={
          "`fsui-grid`. A sort adds `fsui-grid-sort` and `fsui-grid-sort-ascending` or `fsui-grid-sort-descending`. A selection adds `fsui-grid-select` or `fsui-grid-deselect`. To animate the new order after a sort, wrap each row in your own `<ViewTransition>` with a `key`."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "A SortTrigger shows the new direction at once, with `data-pending`. The rows and the `aria-sort` of the ColumnHeader follow when the sort has settled. The rows show the optimistic selection. If an action rejects, its change is undone."
        }
      />

      <BehaviourSection
        id="suspense"
        summary={
          "Put the rows in a `<Suspense>` inside a Body, with a `Grid.Status` as its fallback. If the rows load from a sort that you read through `useDeferredValue` ([Sorting](#sorting)), the old rows stay and the fallback does not show."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          "None. The library owns the sort and the selection. A form reset returns the selection to its default."
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          "The server HTML is a complete table, with the sort and the selection. A SortTrigger does nothing yet. If sorting must work without JavaScript, render links in the headers. A click on a SelectRow before hydration is undone.\n\nContent inside a `<Suspense>` hydrates later. Until then, it keeps its server HTML while the user works elsewhere, and only some changes show the fallback instead ([Suspense](/concepts/server-components#late-hydration))."
        }
      />
    </DocPage>
  );
}
