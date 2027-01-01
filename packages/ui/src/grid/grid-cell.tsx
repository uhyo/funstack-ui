"use client";
import { use, useCallback, useLayoutEffect, useRef } from "react";
import type { ComponentPropsWithRef, CSSProperties, MouseEvent, ReactNode } from "react";
import { useCollectionStore } from "../internal/collection/use-collection-store.js";
import { dataAttr } from "../internal/data-attr.js";
import { cancelKeyRepeat } from "../internal/key-repeat.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useDevWarning } from "../internal/use-dev-warning.js";
import { useMergedRefs } from "../internal/use-merged-refs.js";
import { CONTROL_NAME, useNameWarning } from "../internal/use-name-warning.js";
import {
  availability,
  disabledButton,
  rendersButton,
  useRender,
  useButtonRender,
} from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import {
  GridColumnContext,
  GridRowContext,
  GridSectionContext,
  GridShownSortContext,
  useGridItemState,
  useGridStatic,
} from "./grid-context.js";
import type { GridSnapshot, GridSortDirection } from "./grid-context.js";

const isDev = process.env.NODE_ENV !== "production";

// --- Cell, RowHeader -----------------------------------------------------------------------------

/** State of `Grid.Cell` and `Grid.RowHeader` (none of their own: cells subscribe to nothing). */
export type GridCellState = Record<string, never>;
const NO_STATE: Record<string, never> = {};

/**
 * Props of `Grid.Cell`.
 *
 * @see https://ui.funstack.work/components/grid
 */
export interface GridCellProps extends Omit<
  ComponentPropsWithRef<"td">,
  "tabIndex" | "className" | "style" | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, GridCellState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, GridCellState>;
  /** Content: text, or interactive content (a link, a button, an input). */
  children?: StateValue<ReactNode, GridCellState>;
  /** Replace the default `<td>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"td">, GridCellState>;
}

/**
 * Props of `Grid.RowHeader`.
 *
 * @see https://ui.funstack.work/components/grid
 */
export interface GridRowHeaderProps extends Omit<
  ComponentPropsWithRef<"th">,
  "scope" | "tabIndex" | "className" | "style" | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, GridCellState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, GridCellState>;
  /** Content: the row's name, possibly a link. */
  children?: StateValue<ReactNode, GridCellState>;
  /** Replace the default `<th>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"th">, GridCellState>;
}

/** What every cell part adds in interactive mode: `tabindex="-1"` and the repair's ref (17.5). */
function useCellBase(part: string, rowSpan: number | undefined) {
  const { interactive, focus } = useGridStatic(part);
  const section = use(GridSectionContext);
  useDevWarning(
    interactive && section?.section === "body" && rowSpan !== undefined && rowSpan > 1,
    isDev &&
      `${part}: \`rowSpan\` in a Grid.Body is not supported in interactive mode ` +
        "(design/components/grid.md 5); the keys would skip the covered rows' cells.",
  );
  return interactive
    ? { tabIndex: -1, ref: focus.cellRef as (element: HTMLElement) => () => void }
    : { tabIndex: undefined, ref: undefined };
}

/**
 * A data cell: `<td>` (design/components/grid.md 1). In interactive mode `tabindex="-1"`: it takes
 * focus (the arrow keys, a click), and its content is reached with Enter or F2 (grid.md 6). It
 * registers nothing and subscribes to nothing (grid.md 5). `colSpan` is honoured by the keys.
 *
 * Owned key (conventions 1.2): `tabIndex` (interactive mode).
 *
 * @see https://ui.funstack.work/components/grid
 */
export function GridCell({ className, style, children, render, ...rest }: GridCellProps) {
  const base = useCellBase("Grid.Cell", rest.rowSpan);
  return useRender<ComponentPropsWithRef<"td">, GridCellState>({
    defaultElement: "td",
    render,
    state: NO_STATE,
    className,
    style,
    children,
    props: rest,
    libraryProps: base.tabIndex === undefined ? undefined : { tabIndex: base.tabIndex },
    ref: base.ref,
  });
}

GridCell.displayName = "GridCell";

/**
 * The cell that names its row: `<th scope="row">` (design/components/grid.md 1). Otherwise a
 * `Grid.Cell`.
 *
 * Owned keys (conventions 1.2): `scope`, `tabIndex` (interactive mode).
 *
 * @see https://ui.funstack.work/components/grid
 */
export function GridRowHeader({ className, style, children, render, ...rest }: GridRowHeaderProps) {
  const base = useCellBase("Grid.RowHeader", rest.rowSpan);
  return useRender<ComponentPropsWithRef<"th">, GridCellState>({
    defaultElement: "th",
    render,
    state: NO_STATE,
    className,
    style,
    children,
    props: rest,
    libraryProps: { scope: "row", ...(base.tabIndex !== undefined && { tabIndex: base.tabIndex }) },
    ref: base.ref,
  });
}

GridRowHeader.displayName = "GridRowHeader";

// --- ColumnHeader --------------------------------------------------------------------------------

/** State of `Grid.ColumnHeader`. */
export interface GridColumnHeaderState {
  /** The `column` prop; `undefined` for a column that cannot be sorted. */
  readonly column: string | undefined;
  /** The shown sort of this column (`data-sort`, `aria-sort`); `null` when it is not sorted. */
  readonly sort: GridSortDirection | null;
}

/**
 * Props of `Grid.ColumnHeader`.
 *
 * @see https://ui.funstack.work/components/grid
 */
export interface GridColumnHeaderProps extends Omit<
  ComponentPropsWithRef<"th">,
  "scope" | "tabIndex" | "aria-sort" | "className" | "style" | "children"
> {
  /** The column's id: required to sort by it (a `SortTrigger` inside). Unique within the Grid. */
  column?: string;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, GridColumnHeaderState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, GridColumnHeaderState>;
  /** The column's name, a `Grid.SortTrigger`, or a `Grid.SelectAll`. */
  children?: StateValue<ReactNode, GridColumnHeaderState>;
  /** Replace the default `<th>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"th">, GridColumnHeaderState>;
}

/**
 * A column's header: `<th scope="col">` (design/components/grid.md 1, 3). With a `column` it is
 * sortable and carries `aria-sort` (`"ascending"` / `"descending"` on the sorted column, `"none"`
 * on the others) and `data-sort`, both from the **shown** sort: they change in the commit that
 * brings the rows in their new order. In interactive mode `tabindex="-1"`.
 *
 * Owned keys (conventions 1.2): `scope`, `tabIndex` (interactive mode), `aria-sort`,
 * `data-sort`.
 *
 * @see https://ui.funstack.work/components/grid
 */
export function GridColumnHeader({
  column,
  className,
  style,
  children,
  render,
  ...rest
}: GridColumnHeaderProps) {
  const base = useCellBase("Grid.ColumnHeader", rest.rowSpan);
  const { registerColumn } = useGridStatic("Grid.ColumnHeader");
  const shown = use(GridShownSortContext);
  const sort = column !== undefined && shown?.column === column ? shown.direction : null;
  const elementRef = useRef<HTMLElement | null>(null);
  const ownRef = useCallback((element: HTMLElement) => {
    elementRef.current = element;
  }, []);
  const ref = useMergedRefs<HTMLElement>(ownRef, base.ref);
  // Its text is the `columnLabel` of `announceSort` (grid.md 3).
  useLayoutEffect(() => {
    const element = elementRef.current;
    if (column === undefined || element === null) return;
    return registerColumn(column, element);
  }, [column, registerColumn]);

  const state: GridColumnHeaderState = { column, sort };
  const libraryProps: ComponentPropsWithRef<"th"> & DataAttributes = {
    scope: "col",
    ...(base.tabIndex !== undefined && { tabIndex: base.tabIndex }),
    "aria-sort": column === undefined ? undefined : (sort ?? "none"),
    "data-sort": sort ?? undefined,
  };
  const element = useRender<ComponentPropsWithRef<"th">, GridColumnHeaderState>({
    defaultElement: "th",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps,
    ref,
  });
  return <GridColumnContext value={column ?? null}>{element}</GridColumnContext>;
}

GridColumnHeader.displayName = "GridColumnHeader";

// --- SortTrigger ---------------------------------------------------------------------------------

/** State of `Grid.SortTrigger`. */
export interface GridSortTriggerState {
  /** Optimistic: this column's direction (`data-sort`), at once on a press; `null` when not sorted. */
  readonly sort: GridSortDirection | null;
  /** The sort this trigger shows has not settled yet (`data-pending`). */
  readonly pending: boolean;
  /** The Root's `disabled`, or its own. */
  readonly disabled: boolean;
}

/**
 * Props of `Grid.SortTrigger`.
 *
 * @see https://ui.funstack.work/components/grid
 */
export interface GridSortTriggerProps extends Omit<
  ComponentPropsWithRef<"button">,
  "type" | "onClick" | "disabled" | "className" | "style" | "children"
> {
  /**
   * The direction of the first press on this column; the next press flips it.
   *
   * @defaultValue `"ascending"`
   */
  firstDirection?: GridSortDirection;
  /**
   * The button is disabled (native `disabled`); so it is when the Root is.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, GridSortTriggerState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, GridSortTriggerState>;
  /** The column's name (and a direction icon, from `state.sort`). */
  children?: StateValue<ReactNode, GridSortTriggerState>;
  /** Should render a `<button>`. */
  render?: RenderProp<ComponentPropsWithRef<"button">, GridSortTriggerState>;
}

const ASCENDING = 1;
const DESCENDING = 2;
const SORTING = 4;
const ROOT_DISABLED = 8;

/** A trigger's item state, packed into one primitive (collection.md 17.11 rule 4). */
function triggerState(s: GridSnapshot, column: string): number {
  const mine = s.sort !== null && s.sort.column === column;
  return (
    (mine ? (s.sort!.direction === "ascending" ? ASCENDING : DESCENDING) : 0) |
    (mine && s.sortPending ? SORTING : 0) |
    (s.disabled ? ROOT_DISABLED : 0)
  );
}

/**
 * The sort button of a column: `<button type="button">` inside a `Grid.ColumnHeader` with a
 * `column` (design/components/grid.md 3). A press requests that column's sort through the Root's
 * `sortChangeAction`: `firstDirection` first, then it flips. `data-sort` shows the requested
 * direction at once, and `data-pending` until the rows are shown in it. Before hydration it does
 * nothing. Throws outside a ColumnHeader with a `column`.
 *
 * Owned keys (conventions 1.2): `type` (on a `<button>`), `disabled`, `aria-disabled` (link or
 * component `render`), `onClick`, `onKeyDown`, `data-sort`, `data-pending`, `data-disabled`.
 *
 * @see https://ui.funstack.work/components/grid
 */
export function GridSortTrigger({
  firstDirection = "ascending",
  disabled: disabledProp = false,
  className,
  style,
  children,
  render,
  ...rest
}: GridSortTriggerProps) {
  const statics = useGridStatic("Grid.SortTrigger");
  const column = use(GridColumnContext);
  if (column === null) {
    throw new Error(
      "Grid.SortTrigger must be rendered inside a Grid.ColumnHeader with a `column`.",
    );
  }
  const bits = useGridItemState(statics, triggerState, column);
  const shown = use(GridShownSortContext);
  const shownDirection = shown?.column === column ? shown.direction : null;
  const sort: GridSortDirection | null =
    (bits & ASCENDING) !== 0 ? "ascending" : (bits & DESCENDING) !== 0 ? "descending" : null;
  const pending = sort !== shownDirection || (bits & SORTING) !== 0;
  const avail = availability(rest, render, {
    disabled: disabledProp || (bits & ROOT_DISABLED) !== 0,
  });
  const { disabled } = avail;
  const state: GridSortTriggerState = { sort, pending, disabled };
  const { events } = statics;
  const libraryProps: ComponentPropsWithRef<"button"> & DataAttributes = {
    ...(rendersButton(render) && { type: "button" as const }),
    ...disabledButton(render, avail).props,
    onClick: (event: MouseEvent<HTMLButtonElement>) => {
      if (event.defaultPrevented) return;
      events.sort(column, firstDirection, event.nativeEvent);
    },
    onKeyDown: cancelKeyRepeat,
    "data-sort": sort ?? undefined,
    "data-pending": dataAttr(pending),
    "data-disabled": dataAttr(disabled),
  };
  return useButtonRender<ComponentPropsWithRef<"button">, GridSortTriggerState>({
    defaultElement: "button",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps,
    unavailable: avail.unavailable,
  });
}

GridSortTrigger.displayName = "GridSortTrigger";

// --- SelectRow, SelectAll ------------------------------------------------------------------------

/** State of `Grid.SelectRow`. */
export interface GridSelectRowState {
  /** Optimistic: the row is selected (`checked`). */
  readonly selected: boolean;
  /** The row's selection is on its way (`data-pending`). */
  readonly pending: boolean;
  /** The row is disabled, or the Root (native `disabled`). */
  readonly disabled: boolean;
}

/**
 * Props of `Grid.SelectRow`.
 *
 * @see https://ui.funstack.work/components/grid
 */
export interface GridSelectRowProps extends Omit<
  ComponentPropsWithRef<"input">,
  | "type"
  | "checked"
  | "defaultChecked"
  | "disabled"
  | "onChange"
  | "className"
  | "style"
  | "children"
  | "name"
  | "value"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, GridSelectRowState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, GridSelectRowState>;
  /** Replace the default `<input>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"input">, GridSelectRowState>;
}

const SELECTED = 1;
const SELECTING = 2;
const DISABLED = 4;

function selectRowState(s: GridSnapshot, value: string): number {
  const selected = s.selected.has(value);
  return (
    (selected ? SELECTED : 0) |
    (s.selectionPending && selected !== s.committed.has(value) ? SELECTING : 0) |
    (s.disabled ? DISABLED : 0)
  );
}

/** The DOM's `checked` follows the selection (a press before hydration is put back, grid.md 13). */
function useCheckedProperty(
  checked: boolean,
  indeterminate: boolean,
): (element: HTMLElement) => void {
  const elementRef = useRef<HTMLInputElement | null>(null);
  useLayoutEffect(() => {
    const element = elementRef.current;
    if (element === null) return;
    if (element.checked !== checked) element.checked = checked;
    if (element.indeterminate !== indeterminate) element.indeterminate = indeterminate;
  });
  return useCallback((element: HTMLElement) => {
    elementRef.current = element as HTMLInputElement;
  }, []);
}

/**
 * A row's selection checkbox: `<input type="checkbox">` inside a body `Grid.Row`
 * (design/components/grid.md 1, 4). Checked while the row is selected (optimistic); a press
 * toggles the row (a range with Shift in multiple mode). Name it with `aria-label`
 * (`` `Select ${name}` ``): the library ships no text (a development warning without a name).
 * Throws outside a body Row.
 *
 * Owned keys (conventions 1.2): `type`, `checked`, `disabled`, `onChange`, `data-selected`,
 * `data-pending`, `data-disabled`.
 *
 * @see https://ui.funstack.work/components/grid
 */
export function GridSelectRow({ className, style, render, ...rest }: GridSelectRowProps) {
  const statics = useGridStatic("Grid.SelectRow");
  const row = use(GridRowContext);
  if (row === null || row.value === null) {
    throw new Error("Grid.SelectRow must be rendered inside a Grid.Row of a Grid.Body.");
  }
  const { value } = row;
  useDevWarning(
    statics.selectionMode === "none",
    isDev &&
      'Grid.SelectRow: the Grid.Root has selectionMode="none", so the checkbox selects nothing.',
  );
  const bits = useGridItemState(statics, selectRowState, value);
  const selected = (bits & SELECTED) !== 0;
  const pending = (bits & SELECTING) !== 0;
  const disabled = row.disabled || (bits & DISABLED) !== 0 || statics.selectionMode === "none";
  const nameWarning = useNameWarning(
    isDev &&
      "Grid.SelectRow: the checkbox has no accessible name. Give it an `aria-label` " +
        "(`aria-label={`Select ${name}`}`): the library ships no text.",
    CONTROL_NAME,
  );
  const checkedRef = useCheckedProperty(selected, false);
  const ref = useMergedRefs<HTMLElement>(checkedRef, nameWarning);
  const { events } = statics;
  const state: GridSelectRowState = { selected, pending, disabled };
  const libraryProps: ComponentPropsWithRef<"input"> & DataAttributes = {
    type: "checkbox",
    checked: selected,
    disabled,
    onChange: (event) => {
      events.selectRow(value, event.nativeEvent);
    },
    onMouseDown: (event: MouseEvent<HTMLInputElement>) => {
      // A Shift+press starts no text selection (17.6 rule 5).
      if (event.shiftKey) event.preventDefault();
    },
    "data-selected": dataAttr(selected),
    "data-pending": dataAttr(pending),
    "data-disabled": dataAttr(disabled),
  };
  return useRender<ComponentPropsWithRef<"input">, GridSelectRowState>({
    defaultElement: "input",
    render,
    state,
    className,
    style,
    children: undefined,
    props: rest,
    libraryProps,
    ref,
  });
}

GridSelectRow.displayName = "GridSelectRow";

/** State of `Grid.SelectAll`. */
export interface GridSelectAllState {
  /** Every enabled row is selected (`checked`). */
  readonly checked: boolean;
  /** Some enabled rows are selected, not all (`indeterminate`). */
  readonly indeterminate: boolean;
  /** The Root is disabled, or the Grid is not in multiple mode (native `disabled`). */
  readonly disabled: boolean;
}

/**
 * Props of `Grid.SelectAll`.
 *
 * @see https://ui.funstack.work/components/grid
 */
export interface GridSelectAllProps extends Omit<
  ComponentPropsWithRef<"input">,
  | "type"
  | "checked"
  | "defaultChecked"
  | "disabled"
  | "onChange"
  | "className"
  | "style"
  | "children"
  | "name"
  | "value"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, GridSelectAllState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, GridSelectAllState>;
  /** Replace the default `<input>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"input">, GridSelectAllState>;
}

const NONE = 0;
const SOME = 1;
const ALL = 2;

/** How many of the enabled rows are selected: none, some or all (one primitive). */
function selectAllState(s: GridSnapshot, enabled: readonly string[]): number {
  if (enabled.length === 0) return NONE;
  let count = 0;
  for (const value of enabled) if (s.selected.has(value)) count++;
  return count === 0 ? NONE : count === enabled.length ? ALL : SOME;
}
const isGridDisabled = (s: GridSnapshot): boolean => s.disabled;

/**
 * The select-all checkbox (multiple mode): `<input type="checkbox">`, usually in a header cell
 * (design/components/grid.md 1, 4). Checked when every enabled row is selected,
 * `indeterminate` when some are. A press is select-all: every enabled row is selected, or, when
 * all of them are, all are deselected, in one dispatch (collection.md 17.6 rule 5). Name it
 * with `aria-label`; the library ships no text.
 *
 * Owned keys (conventions 1.2): `type`, `checked`, `disabled`, `onChange`, `data-checked`,
 * `data-indeterminate`, `data-disabled`.
 *
 * @see https://ui.funstack.work/components/grid
 */
export function GridSelectAll({ className, style, render, ...rest }: GridSelectAllProps) {
  const statics = useGridStatic("Grid.SelectAll");
  const multiple = statics.selectionMode === "multiple";
  useDevWarning(
    !multiple,
    isDev && 'Grid.SelectAll: select-all needs selectionMode="multiple" on the Grid.Root.',
  );
  const enabled = useCollectionStore(statics.rowsStore, (s) => s.enabled);
  const all = useGridItemState(statics, selectAllState, enabled);
  const rootDisabled = useGridItemState(statics, isGridDisabled);
  const checked = all === ALL;
  const indeterminate = all === SOME;
  const disabled = rootDisabled || !multiple;
  const nameWarning = useNameWarning(
    isDev &&
      "Grid.SelectAll: the checkbox has no accessible name. Give it an `aria-label` " +
        '("Select all rows"): the library ships no text.',
    CONTROL_NAME,
  );
  const checkedRef = useCheckedProperty(checked, indeterminate);
  const ref = useMergedRefs<HTMLElement>(checkedRef, nameWarning);
  const { events } = statics;
  const state: GridSelectAllState = { checked, indeterminate, disabled };
  const libraryProps: ComponentPropsWithRef<"input"> & DataAttributes = {
    type: "checkbox",
    checked,
    disabled,
    onChange: (event) => {
      events.selectAll(event.nativeEvent);
    },
    "data-checked": dataAttr(checked),
    "data-indeterminate": dataAttr(indeterminate),
    "data-disabled": dataAttr(disabled),
  };
  return useRender<ComponentPropsWithRef<"input">, GridSelectAllState>({
    defaultElement: "input",
    render,
    state,
    className,
    style,
    children: undefined,
    props: rest,
    libraryProps,
    ref,
  });
}

GridSelectAll.displayName = "GridSelectAll";
