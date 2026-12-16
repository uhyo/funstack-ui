// The grid shape's navigation function (design/collection.md 17.3 rule 6, 17.7;
// design/components/grid.md 5, 6): a pure function of the row count, each row's cell spans and
// the current position, over numbers with no DOM in it, so that a later data-backed sequence can
// replace the DOM one (17.8). No directive: pure functions (conventions 7.1).
import { PAGE_SIZE } from "./list-navigation.js";

/**
 * A move in a grid. `left` / `right` are logical (the component mirrors the arrow keys under
 * `rtl` before it asks): `left` is the previous cell of the row, `right` the next one.
 */
export type GridMove =
  | "up"
  | "down"
  | "left"
  | "right"
  | "row-start"
  | "row-end"
  | "grid-start"
  | "grid-end"
  | "page-up"
  | "page-down";

/** A cell's place: the row's index in the sequence and the cell's first column (0-based). */
export interface GridPosition {
  readonly row: number;
  readonly column: number;
}

/**
 * The index of the cell that covers `column` in a row whose cells span `spans` columns (`colSpan`,
 * at least 1 each), clamped to the row's last cell (17.3 rule 6). `-1` for a row with no cell.
 */
export function cellIndexAt(spans: readonly number[], column: number): number {
  if (spans.length === 0) return -1;
  let start = 0;
  for (let i = 0; i < spans.length; i++) {
    const end = start + Math.max(1, spans[i]!);
    if (column < end) return i;
    start = end;
  }
  return spans.length - 1;
}

/** The first column of the cell at `index`: the sum of the spans before it (grid.md 5). */
export function columnOfCell(spans: readonly number[], index: number): number {
  let column = 0;
  for (let i = 0; i < index && i < spans.length; i++) column += Math.max(1, spans[i]!);
  return column;
}

/**
 * The cell `move` reaches from `current` (grid.md 6): one cell with the arrows, no wrap; the first
 * or last cell of the row (`row-start` / `row-end`, Home / End); the first cell of the first row
 * or the last cell of the last row (`grid-start` / `grid-end`, Ctrl+Home / Ctrl+End); ten rows
 * with PageUp / PageDown, clamped. A vertical move keeps the column and lands on the cell that
 * covers it in the target row, clamped to that row's last cell. The answer's `column` is the
 * first column of the target cell. `null` when there is nowhere to go (an empty grid, a target
 * row with no cell); an edge returns `current`'s cell itself.
 *
 * `spansOf(row)` gives the `colSpan` of each cell of the row at `row`, in order.
 */
export function navigateGrid(
  rowCount: number,
  spansOf: (row: number) => readonly number[],
  current: GridPosition,
  move: GridMove,
): GridPosition | null {
  if (rowCount === 0) return null;
  const lastRow = rowCount - 1;
  const at = (row: number, column: number): GridPosition | null => {
    const spans = spansOf(row);
    const index = cellIndexAt(spans, column);
    return index < 0 ? null : { row, column: columnOfCell(spans, index) };
  };
  const row = Math.min(Math.max(current.row, 0), lastRow);
  switch (move) {
    case "up":
      return at(Math.max(row - 1, 0), current.column);
    case "down":
      return at(Math.min(row + 1, lastRow), current.column);
    case "page-up":
      return at(Math.max(row - PAGE_SIZE, 0), current.column);
    case "page-down":
      return at(Math.min(row + PAGE_SIZE, lastRow), current.column);
    case "left": {
      const spans = spansOf(row);
      const index = cellIndexAt(spans, current.column);
      if (index < 0) return null;
      return { row, column: columnOfCell(spans, Math.max(index - 1, 0)) };
    }
    case "right": {
      const spans = spansOf(row);
      const index = cellIndexAt(spans, current.column);
      if (index < 0) return null;
      return { row, column: columnOfCell(spans, Math.min(index + 1, spans.length - 1)) };
    }
    case "row-start":
      return at(row, 0);
    case "row-end":
      return at(row, Number.POSITIVE_INFINITY);
    case "grid-start":
      return at(0, 0);
    case "grid-end":
      return at(lastRow, Number.POSITIVE_INFINITY);
  }
}
