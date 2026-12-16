import { describe, expect, it } from "vitest";
import { cellIndexAt, columnOfCell, navigateGrid } from "./grid-navigation.js";
import type { GridMove, GridPosition } from "./grid-navigation.js";

// Row 0: header, 3 cells. Row 1: 3 cells. Row 2: one cell spanning 2, then 1. Row 3: 2 cells
// (ragged). Rows 4 to 24: 3 cells each.
const ROWS: readonly (readonly number[])[] = [
  [1, 1, 1],
  [1, 1, 1],
  [2, 1],
  [1, 1],
  ...Array.from({ length: 21 }, () => [1, 1, 1]),
];
const spansOf = (row: number) => ROWS[row]!;
const go = (from: GridPosition, move: GridMove) => navigateGrid(ROWS.length, spansOf, from, move);

describe("cellIndexAt / columnOfCell (grid.md 5)", () => {
  it("counts colSpan", () => {
    expect(cellIndexAt([2, 1], 0)).toBe(0);
    expect(cellIndexAt([2, 1], 1)).toBe(0);
    expect(cellIndexAt([2, 1], 2)).toBe(1);
    expect(columnOfCell([2, 1], 1)).toBe(2);
    expect(columnOfCell([1, 3, 1], 2)).toBe(4);
  });
  it("clamps to the last cell; -1 for a row with no cell", () => {
    expect(cellIndexAt([1, 1], 5)).toBe(1);
    expect(cellIndexAt([], 0)).toBe(-1);
  });
});

describe("navigateGrid (collection.md 17.3 rule 6)", () => {
  it("moves one cell with the arrows and stops at the edges", () => {
    expect(go({ row: 1, column: 1 }, "right")).toEqual({ row: 1, column: 2 });
    expect(go({ row: 1, column: 2 }, "right")).toEqual({ row: 1, column: 2 });
    expect(go({ row: 1, column: 0 }, "left")).toEqual({ row: 1, column: 0 });
    expect(go({ row: 1, column: 1 }, "up")).toEqual({ row: 0, column: 1 });
    expect(go({ row: 0, column: 1 }, "up")).toEqual({ row: 0, column: 1 });
    expect(go({ row: 24, column: 1 }, "down")).toEqual({ row: 24, column: 1 });
  });
  it("header rows are rows like the others", () => {
    expect(go({ row: 0, column: 2 }, "down")).toEqual({ row: 1, column: 2 });
  });
  it("a vertical move lands on the cell that covers the column", () => {
    expect(go({ row: 1, column: 1 }, "down")).toEqual({ row: 2, column: 0 });
    expect(go({ row: 1, column: 2 }, "down")).toEqual({ row: 2, column: 2 });
    // From the spanning cell, its first column.
    expect(go({ row: 2, column: 0 }, "right")).toEqual({ row: 2, column: 2 });
    expect(go({ row: 2, column: 2 }, "left")).toEqual({ row: 2, column: 0 });
  });
  it("a ragged row clamps to its last cell", () => {
    expect(go({ row: 2, column: 2 }, "down")).toEqual({ row: 3, column: 1 });
  });
  it("Home / End: the row's first and last cell", () => {
    expect(go({ row: 2, column: 2 }, "row-start")).toEqual({ row: 2, column: 0 });
    expect(go({ row: 1, column: 0 }, "row-end")).toEqual({ row: 1, column: 2 });
    expect(go({ row: 2, column: 0 }, "row-end")).toEqual({ row: 2, column: 2 });
  });
  it("Ctrl+Home / Ctrl+End: the first cell of the first row, the last of the last row", () => {
    expect(go({ row: 5, column: 1 }, "grid-start")).toEqual({ row: 0, column: 0 });
    expect(go({ row: 5, column: 1 }, "grid-end")).toEqual({ row: 24, column: 2 });
  });
  it("PageUp / PageDown: ten rows, same column, clamped", () => {
    expect(go({ row: 1, column: 2 }, "page-down")).toEqual({ row: 11, column: 2 });
    expect(go({ row: 20, column: 2 }, "page-down")).toEqual({ row: 24, column: 2 });
    expect(go({ row: 11, column: 2 }, "page-up")).toEqual({ row: 1, column: 2 });
    expect(go({ row: 4, column: 0 }, "page-up")).toEqual({ row: 0, column: 0 });
  });
  it("nowhere to go: an empty grid, a row with no cell", () => {
    expect(navigateGrid(0, spansOf, { row: 0, column: 0 }, "down")).toBeNull();
    expect(navigateGrid(2, (r) => (r === 1 ? [] : [1]), { row: 0, column: 0 }, "down")).toBeNull();
  });
});
