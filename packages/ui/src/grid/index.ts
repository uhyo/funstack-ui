// Ships the platform attribute typings with this subpath (conventions 7.4). Type-only: the built
// JS has no import of it.
import "../internal/platform-attributes.js";
import {
  GridCell,
  GridColumnHeader,
  GridRowHeader,
  GridSelectAll,
  GridSelectRow,
  GridSortTrigger,
} from "./grid-cell.js";
import { GridRoot } from "./grid-root.js";
import { GridRow } from "./grid-row.js";
import {
  GridBody,
  GridCaption,
  GridEmpty,
  GridFoot,
  GridHead,
  GridStatus,
  GridTable,
} from "./grid-table.js";

/**
 * A data table (WAI-ARIA APG Grid and Sortable Table): `Root` (no DOM) > `Table` (`<table>`) >
 * `Caption`, `Head` / `Body` / `Foot` > `Row` (`<tr>`) > `ColumnHeader` (`<th scope=col>`, with a
 * `SortTrigger` or `SelectAll`), `RowHeader` (`<th scope=row>`), `Cell` (`<td>`, a `SelectRow`
 * inside); `Status` (a Suspense fallback row) inside a Body, `Empty` after the Table. Static by
 * default (a plain table with sortable columns); `cellNavigation` or a `selectionMode` makes it an
 * ARIA grid with one Tab stop, arrow keys between cells and row selection. The library sorts
 * nothing: `sort` is state you read to order your rows.
 *
 * @see https://ui.funstack.work/components/grid
 */
export const Grid = {
  Root: GridRoot,
  Table: GridTable,
  Caption: GridCaption,
  Head: GridHead,
  Body: GridBody,
  Foot: GridFoot,
  Row: GridRow,
  ColumnHeader: GridColumnHeader,
  RowHeader: GridRowHeader,
  Cell: GridCell,
  SortTrigger: GridSortTrigger,
  SelectRow: GridSelectRow,
  SelectAll: GridSelectAll,
  Status: GridStatus,
  Empty: GridEmpty,
} as const;

export type {
  GridRootProps,
  GridRootBaseProps,
  GridRootNoneProps,
  GridRootSingleProps,
  GridRootMultipleProps,
  GridRootState,
  GridSortChangeDetails,
  GridValueChangeDetails,
  GridMultipleValueChangeDetails,
} from "./grid-root.js";
export type { GridSort, GridSortDirection, GridSelectionMode } from "./grid-context.js";
export type {
  GridTableProps,
  GridTableState,
  GridCaptionProps,
  GridCaptionState,
  GridSectionProps,
  GridSectionState,
  GridStatusProps,
  GridStatusState,
  GridEmptyProps,
  GridEmptyState,
} from "./grid-table.js";
export type { GridRowProps, GridRowState } from "./grid-row.js";
export type {
  GridCellProps,
  GridCellState,
  GridRowHeaderProps,
  GridColumnHeaderProps,
  GridColumnHeaderState,
  GridSortTriggerProps,
  GridSortTriggerState,
  GridSelectRowProps,
  GridSelectRowState,
  GridSelectAllProps,
  GridSelectAllState,
} from "./grid-cell.js";
