import { CodeBlock } from "../components/CodeBlock.js";
import { Callout } from "../components/Callout.js";
import { Example } from "../components/Example.js";
import { BehaviourIndex, BehaviourSection } from "../components/Concept.js";
import { DocPage } from "../components/DocPage.js";
import { PartFacts, PropsTable, Table, inline } from "../components/Tables.js";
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
        A data table built on a real <code>&lt;table&gt;</code>. By default it stays a plain table
        that screen readers read with their table commands, with sortable columns and loading rows.
        With <code>cellNavigation</code> or a <code>selectionMode</code> it becomes an ARIA{" "}
        <code>grid</code>: one Tab stop, the arrow keys move between cells, and rows can be
        selected. Sorting and selecting are transitions with optimistic state; the library never
        sorts or fetches your rows.
      </p>

      <Example file="GridSortable.tsx" css="grid.css">
        <GridSortable />
      </Example>

      <Callout title="Static table or grid">
        <p>
          Keep the default for a table people read. The <code>grid</code> role takes the screen
          readers' table reading commands away and makes the whole table one Tab stop, which is
          right for a table people operate (select rows, act on cells) and wrong for one they read.
          Every link and button of a static table stays its own Tab stop.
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
          <strong>Every part is its table element</strong>, so the server HTML is a complete table
          and the browser lays it out. Rows of a Body take a <code>value</code>; rows of a Head or
          Foot take none and are never selected.
        </li>
        <li>
          <strong>Name the table</strong> with a Caption, <code>aria-label</code> or{" "}
          <code>aria-labelledby</code> (a development warning in interactive mode otherwise).
        </li>
        <li>
          <strong>Status is the Suspense fallback inside a Body</strong>: a row with one cell
          spanning <code>colSpan</code> columns, which the server cannot count for you. The Table is{" "}
          <code>aria-busy</code> while one is mounted. <strong>Empty goes after the Table</strong>{" "}
          and renders only when no body row is mounted and nothing is loading, so the header stays.
        </li>
        <li>
          SortTrigger, SelectRow and SelectAll are optional: a sortable column is a ColumnHeader
          with a <code>column</code>; a row is picked by a click or Space without a checkbox.
        </li>
      </ul>

      <h3 id="how-it-works">How it works</h3>
      <h4>Sorting</h4>
      <p>
        One sorted column, <code>{'{ column, direction: "ascending" | "descending" }'}</code> or{" "}
        <code>null</code> (<code>sort</code> / <code>defaultSort</code> /{" "}
        <code>sortChangeAction</code>). A press on a SortTrigger requests its column, ascending
        first (<code>firstDirection</code> changes that), then flips; there is no third "unsorted"
        step. The trigger shows the new direction at once (<code>data-sort</code>) with{" "}
        <code>data-pending</code>. Your action sets your sort state; your rows sort, or suspend on a
        fetch, inside its transition, so the old rows stay under the Table's{" "}
        <code>data-pending</code> and the sorted rows arrive in one commit together with the
        ColumnHeader's <code>aria-sort</code>. A <code>Status</code> fallback shows only for a
        boundary that is new. <code>announceSort</code> returns the text spoken once the sort
        settled: the library ships none.
      </p>
      <Callout title="After an await">
        <p>
          React runs only the synchronous part of an action inside its transition. If your{" "}
          <code>sortChangeAction</code> awaits before it sets the sort, wrap the update:{" "}
          <code>{"startTransition(() => setSort(next))"}</code>. Otherwise the rows reorder in an
          urgent update, outside the view transition, and the old rows are not kept.
        </p>
      </Callout>
      <h4>Interactive mode and selection</h4>
      <Example file="GridSelectable.tsx" css="grid.css">
        <GridSelectable />
      </Example>
      <p>
        <code>cellNavigation</code> or a <code>selectionMode</code> of <code>"single"</code> or{" "}
        <code>"multiple"</code> (fixed at mount) make the table a grid. The cell is what takes
        focus; a cell's own links, buttons and inputs are reached with Enter or F2 and left with
        Escape. A plain click on a row picks it (single: selects; multiple: toggles), but not a
        click on a link, a button or an input in it, nor the end of a text selection. Space on any
        cell picks the row; Shift extends a range over rows; Ctrl+A selects all. A disabled row is
        never picked, and its cells stay reachable. With <code>name</code> the selection is
        submitted as one hidden input per selected row, and a form reset puts the default back.
      </p>

      <h3 id="clickable-rows">Clickable rows</h3>
      <p>
        <code>Grid.Row</code> takes no <code>onClick</code>: a click that only a pointer can make
        leaves keyboard and screen-reader users out. When a row stands for a page, put a link in one
        cell (the name, usually) and stretch its hit area over the row with CSS. The link stays the
        one thing assistive technology announces and Enter follows, and in an interactive grid a
        press on it does not pick the row.
      </p>
      <CodeBlock language="css">{`.grid tbody tr { position: relative; }        /* the containing block of the link's ::after */
.row-link::after { content: ""; position: absolute; inset: 0; }
.grid tbody tr :is(button, input, a:not(.row-link)) {
  position: relative; z-index: 1;              /* other controls in the row stay on top */
}`}</CodeBlock>

      <h3 id="sticky-header">Sticky header</h3>
      <p>
        CSS only: make the header cells sticky inside your scroller, and give the scroller a{" "}
        <code>scroll-padding-top</code> of the header's height so that a cell the arrow keys focus
        is scrolled into view below the header, not under it.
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
              'No row selection, one row (`V | null`) or several (an array in pick order). Fixed at mount: changing it later logs a development error. `"single"` and `"multiple"` make the table interactive and add `value`, `defaultValue`, `valueChangeAction`, `name` and `form`.',
          },
          {
            name: "cellNavigation",
            type: "boolean",
            default: "false",
            description:
              "Makes the table an ARIA grid without selection: one Tab stop, the arrow keys move between cells. Implied by a selection mode. Fixed at mount.",
          },
          {
            name: "sort",
            type: "GridSort | null",
            description:
              "Controlled sort, `{ column, direction }`; `null` is unsorted. undefined means uncontrolled.",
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
            description: (
              <>
                Runs in the Root's transition when a SortTrigger is pressed; sync, async or a Server
                Function. The library sorts nothing: read the sort to order or fetch your rows.
                Rejections reach the nearest Error Boundary and roll the sort back.{" "}
                <code>details</code> is <code>{"{ column, previous }"}</code> (and the{" "}
                <code>event</code>). {inline(ACTION_WAITS)}
              </>
            ),
          },
          {
            name: "announceSort",
            type: "(sort: GridSort | null, columnLabel: string, state: GridRootState) => string | null",
            description:
              "The screen-reader announcement once a sort the user requested has settled, made on the Table with `ariaNotify()` where the browser has it. `columnLabel` is the sorted ColumnHeader's text. `null`, or no prop, announces nothing.",
          },
          {
            name: "value",
            type: 'V | null ("single"), or readonly V[] ("multiple")',
            description:
              "Controlled selection; `null` (or `[]`) selects nothing. undefined means uncontrolled. `V` is the row value type: a declared union you pass is kept ([Typed values](/concepts/action-props#typed-values)).",
          },
          {
            name: "defaultValue",
            type: 'V | null ("single"), or readonly V[] ("multiple")',
            default: "null, or []",
            description: "Initial selection in uncontrolled mode; also what a form reset restores.",
          },
          {
            name: "valueChangeAction",
            type: 'ChangeAction<V | null, GridValueChangeDetails> ("single"), or ChangeAction<V[], GridMultipleValueChangeDetails<V>> ("multiple")',
            description: (
              <>
                Runs in the Root's transition whenever the selection changes. Rejections reach the
                nearest Error Boundary and roll that change back. <code>details</code> is{" "}
                <code>{"{ reason }"}</code>, plus <code>{"{ added, removed }"}</code> in multiple
                mode: <code>reason</code> is <code>"activate"</code> for a pick, a range or
                select-all, <code>"platform"</code> for a form reset. {inline(ACTION_WAITS)}
              </>
            ),
          },
          {
            name: "name",
            type: "string",
            description:
              "With a selection mode: one hidden input with this name per selected row, so the selection is submitted. A Grid does not join a `Field`.",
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
            description:
              "Nothing dispatches: no sort, no pick. The SortTriggers and checkboxes are disabled; cells stay reachable with the keys.",
          },
          ...functionProps(
            "GridRootState",
            "The parts. The function form receives the optimistic state; must not suspend.",
          ).filter((row) => row.name === "children"),
        ]}
      />
      <PartFacts
        state={
          "`GridRootState` is `{ sort, value, pending, disabled }`; `sort` is the optimistic sort; `value` the optimistic selection (`V | null`, `readonly V[]`, or `undefined` with no selection); `pending`: a sort or a selection action dispatched through this Root is in flight."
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
          "`GridTableState` is `{ empty, pending, disabled }`; `empty`: no body row is mounted and nothing is loading."
        }
        owned={
          '`role="grid"`, `tabIndex` (`0`; the library writes `-1` while a cell has focus), `aria-multiselectable` (interactive mode); `aria-busy` (while a Status is mounted; in interactive mode also in the server HTML until hydration), `aria-describedby` (the Empty while it renders; token-merged), `onKeyDown`, `data-empty`, `data-pending`, `data-disabled`. `onFocus` and `onBlur` are yours.'
        }
        note={
          "In interactive mode it renders an empty `<span>` right after the `<table>`, the focus guard that makes Shift+Tab into the grid land on a cell. In development an interactive Table with no accessible name logs a warning."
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
          "Several Bodies are allowed. In navigation the Head rows come first and the Foot rows last, whatever the source order."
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
              "Required in a Body (a development warning without one): the value this row stands for, unique within the Grid. Head and Foot rows take none.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description:
              "Never picked, never in a range (`aria-disabled` in interactive mode); its cells stay reachable with the keys.",
          },
          ...functionProps("GridRowState", "The cells, or a function of the state."),
          renderProp("tr", "GridRowState"),
        ]}
      />
      <PartFacts
        state={
          "`GridRowState` is `{ value, selected, pending, disabled }`; `value` is `null` in a Head or Foot; `selected` is optimistic (`false` with no selection); `pending`: its selection is on its way; `disabled`: its own or the Root's."
        }
        owned={
          "`aria-selected` (on every body row when rows are selectable), `aria-disabled`, `onClick` and `onMouseDown` (when rows are selectable; a Shift+press starts no text selection), `data-selected`, `data-pending`, `data-disabled`."
        }
        note={
          "Throws outside a Head, Body or Foot. A change renders only the rows whose state changed, as long as their parent does not re-render with it."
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
            description:
              "Makes the column sortable: the key your `sort.column` uses, and what a SortTrigger inside requests.",
          },
          ...functionProps("GridColumnHeaderState"),
          renderProp("th", "GridColumnHeaderState"),
        ]}
      />
      <PartFacts
        state={
          "`GridColumnHeaderState` is `{ column, sort }`; `sort` is this column's **shown** direction (`null` when it is not sorted), which changes with the rows."
        }
        owned={
          '`scope="col"`, `tabIndex` (`-1`, interactive mode), `aria-sort` (`"ascending"` / `"descending"` on the sorted column, `"none"` on the other sortable ones), `data-sort`.'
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
          "`colSpan` is honoured by the arrow keys; `rowSpan` in a Body is not supported in interactive mode (a development warning)."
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
              "The direction of the first press on this column; the next press flips it.",
          },
          {
            name: "disabled",
            type: "boolean",
            default: "false",
            description: "The button is disabled (native `disabled`); so it is when the Root is.",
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
          "`GridSortTriggerState` is `{ sort, pending, disabled }`; `sort` is this column's direction, optimistic (at once on a press); `pending`: the sort it shows has not settled."
        }
        owned={
          "`type` (on a `<button>`), `disabled`, `aria-disabled` (with a non-button `render`), `onClick`, `data-sort`, `data-pending`, `data-disabled`."
        }
        note={
          "Throws outside a ColumnHeader with a `column`. In interactive mode Enter on its cell presses it."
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
          "`GridSelectRowState` is `{ selected, pending, disabled }` (its row's). `GridSelectAllState` is `{ checked, indeterminate, disabled }`: every enabled row selected, or some."
        }
        owned={
          '`type="checkbox"`, `checked`, `disabled`, `onChange`; `data-selected`, `data-pending`, `data-disabled` (SelectRow); `indeterminate`, `data-checked`, `data-indeterminate`, `data-disabled` (SelectAll).'
        }
        note={
          "Name them with `aria-label` (a development warning without a name): the library ships no text. SelectRow throws outside a body Row; a press toggles the row, a Shift+press extends the range. SelectAll is for multiple mode (elsewhere it is disabled, with a development warning); a press selects every enabled row, or deselects them all when all are. SelectAll is unchecked in the server HTML."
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
            description: "Required: how many columns the loading cell spans.",
          },
          ...stylingProps("GridStatusState"),
          { name: "children", type: "ReactNode", description: "The loading text." },
          renderProp("tr", "GridStatusState"),
        ]}
      />
      <PartFacts
        state={"`GridStatusState`: none (`{}`)."}
        owned={
          "`data-fsui-status` on the `<tr>`: the marker the library looks for in server HTML. Props other than `colSpan` go on the `<tr>`."
        }
        note={"Outside a Body it logs a development warning."}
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
          "`id`. It renders nothing while a body row or a Status is mounted, and before hydration; while it renders, the Table's `aria-describedby` names it."
        }
      />

      <h3 id="data-attributes">Data attributes</h3>
      <Table
        head={["Attribute", "On", "Meaning"]}
        rows={[
          [
            "`data-sort`",
            "ColumnHeader, SortTrigger",
            "The direction: shown on the ColumnHeader (with the rows), optimistic on the SortTrigger.",
          ],
          ["`data-selected`", "Row, SelectRow", "In the optimistic selection."],
          [
            "`data-pending`",
            "Table, Row, SortTrigger, SelectRow",
            "A sort or a selection is on its way; on a Row, SortTrigger or SelectRow, its own.",
          ],
          ["`data-disabled`", "Table, Row, SortTrigger, SelectRow, SelectAll", "Disabled."],
          ["`data-empty`", "Table", "No body row is mounted and nothing is loading."],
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
        A static table has no keys of its own: its links and buttons are ordinary Tab stops. In
        interactive mode:
      </p>
      <Table
        head={["Key", "Behaviour"]}
        rows={[
          [
            "Tab / Shift+Tab into the grid",
            "Focus goes to the cell that last had it, else the first cell of the (first) selected row, else the first cell of the first body row, else the first header cell.",
          ],
          [
            "Tab / Shift+Tab from a cell",
            "Focus leaves the grid; the cells' content is skipped. From content inside a cell, Tab moves natively.",
          ],
          [
            "Arrow keys",
            "One cell; no wrap. Header and footer rows are part of the grid. Left / Right are mirrored under `rtl` (the Table's CSS `direction`).",
          ],
          ["Home / End", "First / last cell of the row."],
          ["Ctrl+Home / Ctrl+End", "First cell of the first row / last cell of the last row."],
          ["PageUp / PageDown", "Ten rows, same column, clamped."],
          [
            "Enter",
            "The cell's own action: if it holds exactly one button, link or checkbox, press it (a SortTrigger sorts, a link navigates); otherwise focus moves into the cell. Never picks the row.",
          ],
          ["F2", "Focus moves into the cell (its first focusable element)."],
          [
            "Escape, F2 inside a cell",
            "Focus returns to the cell (Escape only if the content did not handle it).",
          ],
          ["Space", "Pick the row."],
          [
            "Shift+ArrowUp / ArrowDown, Shift+PageUp / PageDown, Shift+Space",
            "Multiple mode: select the range of rows from the anchor. Shift+ArrowLeft / ArrowRight only move.",
          ],
          [
            "Ctrl+A / Meta+A",
            "Multiple mode: select every enabled row, or deselect them all when all are selected.",
          ],
        ]}
      />
      <ul>
        <li>
          There is no typeahead and no <code>loop</code>.
        </li>
        <li>
          When the row holding focus leaves (your data removed it), focus moves before the next
          frame to the same column in the next row, else the previous row, else the Table. A cell
          that leaves hands focus to the last cell of its row.
        </li>
        <li>
          Every row is in the DOM: no <code>aria-rowcount</code> / <code>aria-rowindex</code>. For
          very long tables, see <a href="#long-tables">Long tables</a>.
        </li>
      </ul>

      <h3 id="long-tables">Long tables</h3>
      <p>
        Every row is rendered. At 3,000 rows of 10 cells an arrow key renders no row, and a pick
        re-renders only the picked Row's view; mounting costs several times a plain table of the
        same size. <code>content-visibility: auto</code> does not apply to table rows. Laying the
        table out with <code>display: grid</code> and <code>subgrid</code> rows so that it does
        keeps the table semantics in Chromium; this is not verified in Firefox and Safari, where
        changing the <code>display</code> of table elements has dropped their table semantics
        before. Check with your screen readers before you rely on it.
      </p>

      <BehaviourSection
        id="transition-types"
        summary={
          "`fsui-grid` on every dispatch; `fsui-grid-sort` with `fsui-grid-sort-ascending` / `fsui-grid-sort-descending` for a sort; `fsui-grid-select` / `fsui-grid-deselect` for a selection dispatch, as Listbox. Wrap each row in a keyed `<ViewTransition>` to animate a sort's reorder."
        }
      />

      <BehaviourSection
        id="optimistic-and-pending"
        summary={
          "A SortTrigger shows the requested direction at once under `data-pending`; the ColumnHeader's `aria-sort` and the rows follow when the sort settles, and the Table carries `data-pending` meanwhile. Rows render the optimistic selection (`aria-selected`, `data-selected`, the SelectRow's `checked`) and `data-pending` until it is committed. A rejection rolls back."
        }
      />

      <BehaviourSection
        id="suspense"
        summary={
          "Put the rows inside a `<Suspense>` in a Body with a `Grid.Status` fallback: the Table is `aria-busy` while it shows. When your rows suspend on a new sort inside the action's transition, the old rows stay under `data-pending` instead of the fallback."
        }
      />

      <BehaviourSection
        id="browser-owned-state"
        summary={
          "None: the sort and the selection live in the library, and the focused cell is the DOM's. The hidden inputs follow the selection, and a form reset restores the default."
        }
      />

      <BehaviourSection
        id="before-hydration"
        summary={
          "The server HTML is a complete table: the rows, `aria-sort`, `aria-selected`, the checkboxes' state, and in interactive mode the grid role with one Tab stop. A SortTrigger does nothing before hydration (render links in the headers if sorting must work without JavaScript); a SelectRow pressed before hydration is put back to the selection. Until hydration, and while a Suspense boundary in a Body still holds server HTML, the Table is never `data-empty` (and, in interactive mode, `aria-busy`; a static table is a document and is busy only while a Status shows); such a boundary keeps its server rows through a pick or a sort elsewhere in the Grid."
        }
      />
    </DocPage>
  );
}
