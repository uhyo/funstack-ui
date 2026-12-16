"use client";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import { cellIndexAt } from "./grid-navigation.js";
import { focusElement, matchesFocusVisible, useFocusRepair } from "./use-focus-repair.js";
import type {
  CollectionItem,
  CollectionItemEntry,
  CollectionRegistry,
} from "./use-collection-registry.js";

/** A row of the navigation sequence (17.3 rule 6): a body row with its value, or a header row. */
export interface GridNavRow {
  readonly element: HTMLTableRowElement;
  /** The body row's value; `null` for a row of a `Head` or a `Foot`. */
  readonly value: string | null;
}

/** Where a header or footer row is (the sequence lists head rows first and foot rows last). */
export type GridSectionRowKind = "head" | "body" | "foot";

export interface GridFocusOptions {
  /** The body rows (the items of 17.3). */
  readonly registry: CollectionRegistry;
  /** Whether `value` is selected (optimistic), for the entry cell. Read when focus arrives. */
  readonly isSelected: RefObject<(value: string) => boolean>;
}

export interface GridFocus {
  /** The `<table>` of an interactive Grid while it is mounted. */
  readonly containerRef: RefObject<HTMLElement | null>;
  /** The Table's ref callback: the focus listeners of 17.4 rule 2 and grid.md 6. */
  readonly attachContainer: (element: HTMLElement) => () => void;
  /** The focus guard's ref callback (grid.md 6: one Tab stop from both sides). */
  readonly attachGuard: (element: HTMLElement) => () => void;
  /** Registers a mounted body row; wraps the registry's `registerItem`. */
  readonly registerRow: (value: string, entry: CollectionItemEntry) => () => void;
  /** Registers a mounted row of a `Head` or a `Foot`. */
  readonly registerSectionRow: (
    element: HTMLTableRowElement,
    section: GridSectionRowKind,
  ) => () => void;
  /**
   * The navigation sequence (17.3 rule 6): head rows, the body rows in document order, foot
   * rows. Handlers only.
   */
  readonly rows: () => readonly GridNavRow[];
  /** The registered body rows in document order (one walk of `table.rows`). Handlers only. */
  readonly bodyItems: () => readonly CollectionItem[];
  /** The value of a registered body row element, or `null`. */
  readonly valueOfRow: (row: Element) => string | null;
  /** The cell of this grid that `target` is or is inside, or `null`. */
  readonly cellOf: (target: EventTarget | null) => HTMLTableCellElement | null;
  /** A keyboard move to `cell` (17.4 rule 5): focus with the ring, then the smallest scroll. */
  readonly focusCell: (cell: HTMLElement) => void;
  /**
   * Tab (`backward: false`) or Shift+Tab from a cell or the Table: focus goes where the
   * browser's own Tab continues out of the grid (grid.md 6). Call during the `keydown`; leave
   * its default alone.
   */
  readonly exit: (backward: boolean) => void;
  /** Every cell part's ref in interactive mode: a cell that goes away with focus (17.5 rule 5). */
  readonly cellRef: (element: HTMLElement) => () => void;
}

/** The smallest scroll that shows `element` (17.4 rule 5); a no-op where it is missing (jsdom). */
function scrollToCell(element: HTMLElement): void {
  if (typeof element.scrollIntoView === "function") {
    element.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
}

/** The spans of a row's cells (`colSpan`, at least 1). */
export function spansOfRow(row: HTMLTableRowElement): number[] {
  const spans: number[] = [];
  for (const cell of row.cells) spans.push(Math.max(1, cell.colSpan));
  return spans;
}

/** The cell of `row` that covers `column`, clamped to its last cell (grid.md 5). */
export function cellAtColumn(
  row: HTMLTableRowElement,
  column: number,
): HTMLTableCellElement | null {
  const index = cellIndexAt(spansOfRow(row), column);
  return index < 0 ? null : (row.cells[index] ?? null);
}

/** The first column of `cell` in its row: the sum of the spans before it. */
export function columnOfCellElement(cell: HTMLTableCellElement): number {
  const row = cell.parentElement;
  if (!(row instanceof HTMLTableRowElement)) return 0;
  let column = 0;
  for (const other of row.cells) {
    if (other === cell) return column;
    column += Math.max(1, other.colSpan);
  }
  return column;
}

/** The last place focus was in the grid (17.4 rule 3): row value (or element) and column. */
interface FocusMemory {
  readonly value: string | null;
  readonly row: HTMLTableRowElement;
  readonly column: number;
}

/**
 * The real-focus strategy of an interactive Grid (design/collection.md 17.4 rule 8, 17.5 rule 5;
 * design/components/grid.md 6): the active item is a cell, the one with DOM focus, remembered as
 * row value and column. Nothing about it is React state.
 *
 * - The Table renders `tabindex="0"`, cells `-1`. Focus arriving on the Table itself goes on to
 *   the entry cell: the last-focused cell (same row value and column), else the first cell of the
 *   first selected row, else of the first body row, else the first header cell.
 * - While focus is inside, the Table's and the guard's `tabindex` are `-1` (DOM writes); when
 *   it leaves, both are `0`, so Shift+Tab into the grid lands on the guard, which hands focus to
 *   the entry cell.
 * - Tab from a cell (or the Table) focuses the guard during the `keydown`, and the browser's Tab
 *   continues from there, out of the grid; Shift+Tab focuses the Table, the same backwards. Cell
 *   content stays in the tab order (grid.md 6).
 * - A body row that goes away with focus in it: the cell of the same column in the next row, else
 *   the previous row, else the Table (`useFocusRepair`). A cell that goes away while its row
 *   stays: the row's last cell.
 */
export function useGridFocus({ registry, isSelected }: GridFocusOptions): GridFocus {
  const containerRef = useRef<HTMLElement | null>(null);
  const guardRef = useRef<HTMLElement | null>(null);
  const last = useRef<FocusMemory | null>(null);
  /** Shift+Tab focused the Table: it does not hand focus on. */
  const leaving = useRef(false);
  const [sectionRows] = useState(() => new Map<HTMLTableRowElement, GridSectionRowKind>());
  const [rowValues] = useState(() => new Map<Element, string>());
  const { ordered, items, registerItem } = registry;

  const registerRow = useCallback(
    (value: string, entry: CollectionItemEntry) => {
      const unregister = registerItem(value, entry);
      rowValues.set(entry.element, value);
      return () => {
        if (rowValues.get(entry.element) === value) rowValues.delete(entry.element);
        unregister();
      };
    },
    [registerItem, rowValues],
  );

  const registerSectionRow = useCallback(
    (element: HTMLTableRowElement, section: GridSectionRowKind) => {
      sectionRows.set(element, section);
      return () => {
        if (sectionRows.get(element) === section) sectionRows.delete(element);
      };
    },
    [sectionRows],
  );

  /**
   * The registered rows in one walk of `table.rows`, which lists the `thead` rows, the `tbody`
   * rows in document order, then the `tfoot` rows (grid.md 5): no document-order sort. Status
   * rows, rows of nested tables and rows not (or no longer) registered are left out.
   */
  const rows = useCallback((): readonly GridNavRow[] => {
    const table = containerRef.current;
    if (!(table instanceof HTMLTableElement)) return [];
    const list: GridNavRow[] = [];
    for (const row of table.rows) {
      const value = rowValues.get(row);
      if (value !== undefined && items.get(value)?.element === row)
        list.push({ element: row, value });
      else if (sectionRows.has(row)) list.push({ element: row, value: null });
    }
    return list;
  }, [items, rowValues, sectionRows]);

  const bodyItems = useCallback((): readonly CollectionItem[] => {
    const table = containerRef.current;
    if (!(table instanceof HTMLTableElement)) return ordered();
    const list: CollectionItem[] = [];
    for (const row of table.rows) {
      const value = rowValues.get(row);
      if (value === undefined) continue;
      const entry = items.get(value);
      if (entry === undefined || entry.element !== row) continue;
      list.push({
        value,
        element: row,
        label: entry.label,
        disabled: entry.disabled,
        parent: entry.parent,
      });
    }
    return list;
  }, [items, ordered, rowValues]);

  const valueOfRow = useCallback((row: Element) => rowValues.get(row) ?? null, [rowValues]);

  const cellOf = useCallback((target: EventTarget | null): HTMLTableCellElement | null => {
    const table = containerRef.current;
    if (table === null || !(target instanceof Element)) return null;
    let node: Element | null = target;
    while (node !== null && node !== table) {
      const cell: HTMLTableCellElement | null = node.closest("td, th");
      if (cell === null || !table.contains(cell)) return null;
      // A cell of a table nested in a cell: keep looking outwards.
      if (cell.closest("table") === table) return cell;
      node = cell.closest("table")?.parentElement ?? null;
    }
    return null;
  }, []);

  const firstCell = (row: HTMLTableRowElement): HTMLTableCellElement | null => row.cells[0] ?? null;

  const entryCell = useCallback((): HTMLTableCellElement | null => {
    const memory = last.current;
    if (memory !== null) {
      const element =
        memory.value !== null
          ? (items.get(memory.value)?.element as HTMLTableRowElement | undefined)
          : sectionRows.has(memory.row) && memory.row.isConnected
            ? memory.row
            : undefined;
      if (element !== undefined) {
        const cell = cellAtColumn(element, memory.column);
        if (cell !== null) return cell;
      }
    }
    const body = bodyItems();
    const selected = isSelected.current;
    const chosen = body.find((item) => selected(item.value)) ?? body[0];
    if (chosen !== undefined) {
      const cell = firstCell(chosen.element as HTMLTableRowElement);
      if (cell !== null) return cell;
    }
    for (const row of rows()) {
      const cell = firstCell(row.element);
      if (cell !== null) return cell;
    }
    return null;
  }, [items, bodyItems, rows, sectionRows, isSelected]);

  /** Focus on the Table (or the guard) goes on to the entry cell (17.4 rules 2 to 4). */
  const handOver = useCallback(
    (visible: boolean): void => {
      const cell = entryCell();
      if (cell === null) return;
      focusElement(cell, { preventScroll: true, focusVisible: visible });
      if (visible) scrollToCell(cell);
    },
    [entryCell],
  );

  const { repairing } = useFocusRepair({
    registry,
    containerRef,
    targetOf: (item) => {
      const column = last.current?.column ?? 0;
      return cellAtColumn(item.element as HTMLTableRowElement, column);
    },
    // With no body row left, focus stays on the Table (17.5 rule 5) until rows register.
    onContainer: (container) => {
      if (items.size > 0) handOver(matchesFocusVisible(container));
    },
    handOverOnRegister: true,
  });

  // A cell that went away while its row stays (17.5 rule 5): see `cellRef`.
  const cellRepair = useRef<{
    readonly cell: HTMLElement;
    readonly row: HTMLElement | null;
    readonly visible: boolean;
  } | null>(null);
  const [cellTick, setCellTick] = useState(0);
  useLayoutEffect(() => {
    const pending = cellRepair.current;
    cellRepair.current = null;
    if (pending === null) return;
    const table = containerRef.current;
    if (table === null || table.ownerDocument.activeElement !== table) return;
    // The same element again: its ref was only re-attached (a new consumer ref).
    if (pending.cell.isConnected) {
      focusElement(pending.cell, { preventScroll: true, focusVisible: pending.visible });
      return;
    }
    const row = pending.row;
    if (row instanceof HTMLTableRowElement && row.isConnected && row.cells.length > 0) {
      focusElement(row.cells[row.cells.length - 1]!, { focusVisible: pending.visible });
      return;
    }
    if (items.size > 0) handOver(pending.visible);
  }, [cellTick, items, handOver]);

  const setOutside = (table: HTMLElement): void => {
    table.setAttribute("tabindex", "0");
    guardRef.current?.setAttribute("tabindex", "0");
  };
  const setInside = (table: HTMLElement): void => {
    table.setAttribute("tabindex", "-1");
    guardRef.current?.setAttribute("tabindex", "-1");
  };
  const isInside = (table: HTMLElement, node: EventTarget | null): boolean =>
    node instanceof Node && (table.contains(node) || node === guardRef.current);

  const attachContainer = useCallback(
    (element: HTMLElement) => {
      containerRef.current = element;
      const onFocusIn = (event: FocusEvent) => {
        if (event.target === element) {
          if (leaving.current) return;
          element.setAttribute("tabindex", "0");
          if (!repairing() && cellRepair.current === null) handOver(matchesFocusVisible(element));
          return;
        }
        setInside(element);
        const cell = cellOf(event.target);
        const row = cell?.parentElement;
        if (cell !== null && row instanceof HTMLTableRowElement) {
          last.current = {
            value: valueOfRow(row),
            row,
            column: columnOfCellElement(cell),
          };
        }
      };
      const onFocusOut = (event: FocusEvent) => {
        if (isInside(element, event.relatedTarget)) return;
        setOutside(element);
      };
      element.addEventListener("focusin", onFocusIn);
      element.addEventListener("focusout", onFocusOut);
      // The Table may hold focus at attach: it took it before hydration (17.9).
      const active = element.ownerDocument.activeElement;
      if (active === element) handOver(matchesFocusVisible(element));
      else if (active !== null && element.contains(active)) setInside(element);
      return () => {
        element.removeEventListener("focusin", onFocusIn);
        element.removeEventListener("focusout", onFocusOut);
        if (containerRef.current === element) containerRef.current = null;
      };
    },
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- setInside / setOutside read refs only
    [handOver, cellOf, repairing, valueOfRow],
  );

  const attachGuard = useCallback(
    (guard: HTMLElement) => {
      guardRef.current = guard;
      const table = containerRef.current;
      const active = guard.ownerDocument.activeElement;
      // `-1` in the server HTML; `0` once hydrated while focus is outside (grid.md 6).
      const inside = table !== null && active !== null && isInside(table, active);
      guard.setAttribute("tabindex", inside ? "-1" : "0");
      const onFocus = (event: FocusEvent) => {
        const container = containerRef.current;
        if (container === null) return;
        // Tab from a cell put focus here; the browser's Tab goes on from it.
        if (event.relatedTarget instanceof Node && container.contains(event.relatedTarget)) return;
        // Shift+Tab into the grid: on to the entry cell.
        handOver(true);
      };
      const onFocusOut = (event: FocusEvent) => {
        const container = containerRef.current;
        if (container === null || isInside(container, event.relatedTarget)) return;
        setOutside(container);
      };
      guard.addEventListener("focus", onFocus);
      guard.addEventListener("focusout", onFocusOut);
      return () => {
        guard.removeEventListener("focus", onFocus);
        guard.removeEventListener("focusout", onFocusOut);
        if (guardRef.current === guard) guardRef.current = null;
      };
    },
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- isInside / setOutside read refs only
    [handOver],
  );

  const focusCell = useCallback((cell: HTMLElement) => {
    focusElement(cell, { preventScroll: true, focusVisible: true });
    scrollToCell(cell);
  }, []);

  const exit = useCallback((backward: boolean) => {
    const table = containerRef.current;
    if (table === null) return;
    if (backward) {
      // The Table at `-1`: the browser's Shift+Tab continues from it, before the grid.
      leaving.current = true;
      try {
        table.focus({ preventScroll: true });
      } finally {
        leaving.current = false;
      }
      return;
    }
    guardRef.current?.focus({ preventScroll: true });
  }, []);

  const cellRef = useCallback((element: HTMLElement) => {
    return () => {
      const table = containerRef.current;
      if (table === null || !table.isConnected) return;
      const active = element.ownerDocument.activeElement;
      if (active === null || !element.contains(active)) return;
      cellRepair.current = {
        cell: element,
        row: element.parentElement,
        visible: matchesFocusVisible(active),
      };
      // Off the element before it leaves the DOM: no `focusout` towards `<body>` (17.5 rule 1).
      table.focus({ preventScroll: true });
      setCellTick((n) => n + 1);
    };
  }, []);

  return useMemo(
    () => ({
      containerRef,
      attachContainer,
      attachGuard,
      registerRow,
      registerSectionRow,
      rows,
      bodyItems,
      valueOfRow,
      cellOf,
      focusCell,
      exit,
      cellRef,
    }),
    [
      attachContainer,
      attachGuard,
      registerRow,
      registerSectionRow,
      rows,
      bodyItems,
      valueOfRow,
      cellOf,
      focusCell,
      exit,
      cellRef,
    ],
  );
}
