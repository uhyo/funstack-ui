// The keyboard model of an interactive `Grid.Table` (design/components/grid.md 6,
// design/collection.md 17.7). A plain factory, not a hook (it calls none): the Root calls it on
// every render. No directive: it builds a handler and touches the DOM only when a key is pressed
// (conventions 7.1).
import { cancelRestOfPress } from "../internal/key-repeat.js";
import { navigateGrid } from "../internal/collection/grid-navigation.js";
import type { GridMove } from "../internal/collection/grid-navigation.js";
import {
  cellAtColumn,
  columnOfCellElement,
  spansOfRow,
} from "../internal/collection/use-grid-focus.js";
import type { GridFocus } from "../internal/collection/use-grid-focus.js";
import {
  consumeEscape,
  createEscapeRecord,
  isComposingKey,
  isEscapeRequest,
} from "../internal/escape-key.js";
import { containsOpenLayer } from "../internal/overlay/open-layer.js";
import { isPopoverOpen } from "../internal/overlay/popover-open.js";
import { isFromPopup, isInPopup } from "../internal/popup-boundary.js";
import type { GridSelectionMode } from "./grid-context.js";

export interface GridKeyDownOptions {
  readonly selectionMode: GridSelectionMode;
  readonly focus: GridFocus;
  /** A plain pick of a body row (Space). */
  readonly pick: (value: string, event: Event) => void;
  /** A range gesture to `target`; `focused` is the row that had focus (`"multiple"`). */
  readonly range: (target: string, focused: string | null, event: Event) => void;
  /** Ctrl+A / Meta+A (`"multiple"`). */
  readonly selectAll: (event: Event) => void;
}

/** What can take focus inside a cell (F2, Enter). Disabled controls and popup content are left out. */
const FOCUSABLE =
  'a[href], area[href], button, input:not([type="hidden"]), select, textarea, summary, ' +
  'iframe, [contenteditable]:not([contenteditable="false"]), [tabindex]';

/** The focusable elements inside `cell`, in document order. */
export function focusablesIn(cell: Element): HTMLElement[] {
  const found: HTMLElement[] = [];
  for (const element of cell.querySelectorAll<HTMLElement>(FOCUSABLE)) {
    if ((element as HTMLButtonElement).disabled === true) continue;
    if (element.closest("[inert]") !== null) continue;
    // A closed popup may keep its content mounted; it is not the cell's (collection.md 17.12).
    if (isInPopup(cell, element)) continue;
    found.push(element);
  }
  return found;
}

/** A button, a link or a checkbox: what Enter presses when it is the cell's one element. */
function isPressable(element: Element): boolean {
  return (
    element.matches("a[href], area[href], button, input[type='checkbox']") ||
    element.matches("[role='button'], [role='link'], [role='checkbox']")
  );
}

/** The move a key makes from a cell (grid.md 6); `null` for another key. */
function gridMoveOf(event: KeyboardEvent, rtl: boolean): GridMove | null {
  const ctrl = event.ctrlKey || event.metaKey;
  if (event.altKey) return null;
  switch (event.key) {
    case "Home":
      return ctrl ? "grid-start" : "row-start";
    case "End":
      return ctrl ? "grid-end" : "row-end";
  }
  if (ctrl) return null;
  switch (event.key) {
    case "ArrowUp":
      return "up";
    case "ArrowDown":
      return "down";
    case "ArrowLeft":
      return rtl ? "right" : "left";
    case "ArrowRight":
      return rtl ? "left" : "right";
    case "PageUp":
      return "page-up";
    case "PageDown":
      return "page-down";
    default:
      return null;
  }
}

/** A move that changes the row: Shift extends the selection with it (grid.md 4). */
const VERTICAL: ReadonlySet<GridMove> = new Set([
  "up",
  "down",
  "page-up",
  "page-down",
  "grid-start",
  "grid-end",
]);

/**
 * The Table's `keydown`. Keys reach it from the focused cell, from content inside a cell, or from
 * the Table itself. A consumer's `onKeyDown` inside runs first and opts a key out with
 * `preventDefault()` (conventions 3.10 rule 2). A key pressed in a popup inside a cell is the
 * popup's (collection.md 17.12). Escape is `listenGridEscape`'s.
 */
export function createGridKeyDown({
  selectionMode,
  focus,
  pick,
  range,
  selectAll,
}: GridKeyDownOptions): (event: KeyboardEvent) => void {
  const multiple = selectionMode === "multiple";
  const selectable = selectionMode !== "none";
  return (event) => {
    const table = focus.containerRef.current;
    if (table === null || isComposingKey(event)) return;
    const { key, target } = event;
    if (isFromPopup(table, event)) return;

    if (key === "Tab") {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      // From the Table itself: only Tab needs the guard (Shift+Tab leaves on its own).
      if (target === table) {
        if (!event.shiftKey) focus.exit(false);
        return;
      }
      // From a cell: one Tab stop (grid.md 6). From content inside a cell: native.
      const cell = focus.cellOf(target);
      if (cell !== null && cell === target) focus.exit(event.shiftKey);
      return;
    }

    const cell = focus.cellOf(target);
    if (cell === null) return;

    // Inside a cell: the Grid takes F2 only, and Escape in `listenGridEscape` (grid.md 6).
    if (cell !== target) {
      if (key === "F2" && !event.defaultPrevented) {
        event.preventDefault();
        focus.focusCell(cell);
      }
      return;
    }

    if (event.defaultPrevented) return;
    const row = cell.parentElement as HTMLTableRowElement;
    const rowValue = focus.valueOfRow(row);

    // Ctrl+A / Meta+A: multiple mode only (17.7).
    if (
      (key === "a" || key === "A") &&
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      !event.shiftKey
    ) {
      if (!multiple) return;
      event.preventDefault();
      selectAll(event);
      return;
    }

    const move = gridMoveOf(event, getComputedStyle(table).direction === "rtl");
    if (move !== null) {
      event.preventDefault();
      const rows = focus.rows();
      const index = rows.findIndex((entry) => entry.element === row);
      if (index < 0) return;
      const to = navigateGrid(
        rows.length,
        (i) => spansOfRow(rows[i]!.element),
        { row: index, column: columnOfCellElement(cell) },
        move,
      );
      if (to === null) return;
      const targetRow = rows[to.row]!;
      const targetCell = cellAtColumn(targetRow.element, to.column);
      if (targetCell === null) return;
      if (targetCell !== cell) focus.focusCell(targetCell);
      // Shift with a vertical move extends the range over body rows (grid.md 4).
      if (event.shiftKey && multiple && VERTICAL.has(move) && targetRow.value !== null) {
        range(targetRow.value, rowValue, event);
      }
      return;
    }

    if (event.altKey || event.ctrlKey || event.metaKey) return;

    if (key === "F2") {
      event.preventDefault();
      focusablesIn(cell)[0]?.focus();
      return;
    }

    if (key === "Enter") {
      // Enter belongs to the cell (grid.md 6); it never submits an enclosing form.
      event.preventDefault();
      // A held key acts once, as a native checkbox (collection.md 17.6 rule 4).
      if (event.repeat) return;
      const inside = focusablesIn(cell);
      // Only elements in the tab order count: a `tabindex="-1"` helper does not make the cell
      // hold two elements.
      const tabbable = inside.filter((element) => element.tabIndex >= 0);
      if (tabbable.length === 1 && isPressable(tabbable[0]!)) {
        tabbable[0]!.click();
        return;
      }
      if (inside[0] !== undefined) {
        // The rest of a held Enter is not for the content (conventions 3.9.20).
        cancelRestOfPress(cell.ownerDocument);
        inside[0].focus();
      }
      return;
    }

    if (key === " ") {
      // No page scroll from a cell.
      event.preventDefault();
      // A held key acts once, as a native checkbox (collection.md 17.6 rule 4).
      if (event.repeat) return;
      if (!selectable || rowValue === null) return;
      if (event.shiftKey && multiple) {
        range(rowValue, rowValue, event);
        return;
      }
      pick(rowValue, event);
    }
  };
}

/** The picker of a `<select>` in `cell` is open; `false` where the engine does not say (`:open`). */
function hasOpenPicker(cell: Element): boolean {
  try {
    return cell.querySelector("select:open") !== null;
  } catch {
    return false;
  }
}

/** The attributes by which an element names a popup that may be rendered anywhere. */
const NAMES_POPUP = ["popovertarget", "commandfor", "aria-controls"] as const;

/**
 * A popup opened from `cell` is shown, so an Escape is not the Grid's: one rendered in the cell
 * (the Escape may come from it), the picker of a `<select>`, or a popover that something in the
 * cell names (rendered elsewhere, through a portal). The last is for a popup that leaves focus in
 * the cell: a Combobox, a MultiSelect.
 */
function hasOpenPopup(cell: Element, event: Event): boolean {
  if (containsOpenLayer(cell, event) || hasOpenPicker(cell)) return true;
  // A Document or a ShadowRoot: the ids are looked up where the cell is.
  const root = cell.getRootNode() as Document | ShadowRoot;
  for (const name of NAMES_POPUP) {
    for (const element of cell.querySelectorAll(`[${name}]`)) {
      for (const id of element.getAttribute(name)!.split(/\s+/)) {
        const popup = root.getElementById(id)?.closest("[popover]") ?? null;
        // Not a popup the Grid itself is in (a Close button in a cell names it).
        if (popup !== null && !popup.contains(cell) && isPopoverOpen(popup)) return true;
      }
    }
  }
  return false;
}

/**
 * Escape inside a cell (grid.md 6): focus returns from the content to the cell. Recorded on the
 * Table in capture and decided last (conventions 15 rule 4), as a layer's: whatever is inside the
 * cell acts first (a field that reverts its text, a popup, a Tooltip or a HoverCard), then the
 * Grid, then what encloses it. An open popup's close watcher acts after the dispatch, so the Grid
 * stands down for it by a snapshot. Returns the listener's removal.
 */
export function listenGridEscape(table: HTMLElement, focus: GridFocus): () => void {
  const escape = createEscapeRecord();
  const onKeyDown = (event: KeyboardEvent): void => {
    const { target } = event;
    if (!isEscapeRequest(event)) return;
    const cell = focus.cellOf(target);
    if (cell === null || cell === target || hasOpenPopup(cell, event)) return;
    escape.record(event, () => {
      if (!cell.isConnected) return;
      // A handler inside moved focus out of the cell itself. On `<body>` the content that had
      // focus is gone (an editor that closed on this Escape): the cell takes it.
      // In a shadow root the document names the host only.
      const { ownerDocument: doc } = cell;
      const active =
        (cell.getRootNode() as Document | ShadowRoot).activeElement ?? doc.activeElement;
      if (active !== null && active !== doc.body && !cell.contains(active)) return;
      consumeEscape(event);
      focus.focusCell(cell);
    });
  };
  table.addEventListener("keydown", onKeyDown, true);
  return () => {
    table.removeEventListener("keydown", onKeyDown, true);
    escape.cancel();
  };
}
