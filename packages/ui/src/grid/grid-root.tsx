"use client";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import type { ReactNode, RefObject } from "react";
import { createActionDetails } from "../internal/action/action-details.js";
import {
  intendedValue,
  useControllableAction,
} from "../internal/action/use-controllable-action.js";
import { useMultipleSelection } from "../internal/action/use-multiple-selection.js";
import { announce } from "../internal/announce.js";
import { anchorAt, rangeGesture, selectAllPatch } from "../internal/collection/range-selection.js";
import { elementsWithin, textOutsidePopups } from "../internal/popup-boundary.js";
import type { RangeAnchor } from "../internal/collection/range-selection.js";
import {
  STATUS_ROW_ATTRIBUTE,
  useCollectionRegistry,
  useRegistrySettled,
} from "../internal/collection/use-collection-registry.js";
import type {
  CollectionItemEntry,
  ServerContentSelectors,
} from "../internal/collection/use-collection-registry.js";
import {
  createCollectionStore,
  useCollectionStoreMirror,
  useSettled,
  useSettling,
} from "../internal/collection/use-collection-store.js";
import { useGridFocus } from "../internal/collection/use-grid-focus.js";
import { HiddenValues } from "../internal/form/hidden-values.js";
import { useFormReset, useResetTarget } from "../internal/form/use-form-reset.js";
import { transitionTypes } from "../internal/transition-types.js";
import type {
  ActionDetails,
  ChangeAction,
  ChangeReason,
  InferredValue,
  StateValue,
} from "../internal/types.js";
import { useLatest } from "../internal/use-latest.js";
import { useMountFixed } from "../internal/use-mount-fixed.js";
import { usePartPresence } from "../internal/use-part-presence.js";
import { resolveStateValue } from "../internal/use-render.js";
import { applyPatch, EMPTY_SET, toSet } from "../internal/value-set.js";
import type { SetPatch } from "../internal/value-set.js";
import { GridShownSortContext, GridSnapshotContext, GridStaticContext } from "./grid-context.js";
import type {
  GridRowsState,
  GridSelectionMode,
  GridSnapshot,
  GridSort,
  GridSortDirection,
  GridStaticContextValue,
  GridStoreState,
} from "./grid-context.js";
import { createGridKeyDown } from "./grid-keyboard.js";

const isDev = process.env.NODE_ENV !== "production";

/** Details passed as the second argument of `Grid.Root`'s `sortChangeAction`. */
export interface GridSortChangeDetails extends ActionDetails {
  /**
   * The shared vocabulary (conventions 2.2); a sort dispatches one of its values. `"activate"`:
   * the user pressed a `SortTrigger`.
   */
  readonly reason: ChangeReason;
  /** The column whose `SortTrigger` was pressed. */
  readonly column: string;
  /** The sort before this request (optimistic: what the triggers showed). */
  readonly previous: GridSort | null;
}

/** Details passed as the second argument of `Grid.Root selectionMode="single"`'s `valueChangeAction`. */
export interface GridValueChangeDetails extends ActionDetails {
  /** `"activate"`: a pick (`details.event`); `"platform"`: a form reset. */
  readonly reason: ChangeReason;
}

/** Details passed as the second argument of `Grid.Root selectionMode="multiple"`'s `valueChangeAction`. */
export interface GridMultipleValueChangeDetails<
  V extends string = string,
> extends GridValueChangeDetails {
  /** Values this dispatch added: one for a toggle, in document order for a range or select-all. */
  readonly added: readonly V[];
  /** Values this dispatch removed, in value order. */
  readonly removed: readonly V[];
}

/** State of `Grid.Root`, passed to the function form of `children` and to `announceSort`. */
export interface GridRootState<Value = undefined> {
  /** Optimistic sort: what the `SortTrigger`s show. */
  readonly sort: GridSort | null;
  /** Optimistic selection; `undefined` with `selectionMode="none"`. */
  readonly value: Value;
  /** A sort or value action is in flight. */
  readonly pending: boolean;
  /** The Root's `disabled` prop. */
  readonly disabled: boolean;
}

/**
 * The props of `Grid.Root` in every selection mode.
 *
 * @see https://ui.funstack.work/components/grid
 */
export interface GridRootBaseProps {
  /**
   * Makes the table an ARIA grid (design/components/grid.md 2): one Tab stop, the arrow keys
   * move between cells. Implied by a `selectionMode` other than `"none"`. Fixed at mount. Leave
   * it off for a table people read: the grid role takes the screen readers' table commands away.
   *
   * @defaultValue `false`
   */
  cellNavigation?: boolean;
  /** Controlled sort. `null`: unsorted. `undefined`: uncontrolled. */
  sort?: GridSort | null;
  /**
   * Initial sort in uncontrolled mode.
   *
   * @defaultValue `null`
   */
  defaultSort?: GridSort | null;
  /**
   * Runs inside the Root's transition when a `SortTrigger` is pressed. The library sorts
   * nothing: read `sort` to order or fetch your rows. Awaited; a rejection rolls the sort back.
   * May be a Server Function.
   */
  sortChangeAction?: ChangeAction<GridSort | null, GridSortChangeDetails>;
  /**
   * The screen-reader announcement once a sort the user requested has settled, made on the
   * Table with `ariaNotify()`. `columnLabel` is the sorted ColumnHeader's text. `null` (or no
   * prop) announces nothing: the library ships no text.
   */
  announceSort?: (
    sort: GridSort | null,
    columnLabel: string,
    state: GridRootState<unknown>,
  ) => string | null;
  /**
   * Nothing dispatches (no sort, no pick); cells stay reachable with the keys.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
}

/**
 * Props of `Grid.Root` with no row selection (the default).
 *
 * @see https://ui.funstack.work/components/grid
 */
export interface GridRootNoneProps extends GridRootBaseProps {
  /**
   * `"none"` (the default), `"single"` or `"multiple"`. Fixed at mount. A selection mode makes
   * the Grid interactive.
   *
   * @defaultValue `"none"`
   */
  selectionMode?: "none";
  value?: never;
  defaultValue?: never;
  valueChangeAction?: never;
  name?: never;
  form?: never;
  /** The parts, or a function of the Root's state. */
  children?: StateValue<ReactNode, GridRootState<undefined>>;
}

/** Form props of a selecting Grid. */
interface GridRootFormProps {
  /** Submits the selection: one hidden input per selected value. */
  name?: string;
  /** The `id` of the form the hidden inputs belong to. */
  form?: string;
}

/**
 * Props of `Grid.Root selectionMode="single"`: one selected row or none, `V | null`. Space or a
 * click on a row selects it.
 *
 * @see https://ui.funstack.work/components/grid
 */
export interface GridRootSingleProps<V extends string = string>
  extends GridRootBaseProps, GridRootFormProps {
  /** One selected row. Fixed at mount. */
  selectionMode: "single";
  /** Controlled selection. `null`: nothing selected. `undefined`: uncontrolled. */
  value?: V | null;
  /**
   * Initial selection in uncontrolled mode; also the form-reset target.
   *
   * @defaultValue `null`
   */
  defaultValue?: V | null;
  /**
   * Runs inside the Root's transition when the user picks a row that is not selected, or the
   * form resets. Awaited; a rejection rolls the selection back. May be a Server Function.
   */
  valueChangeAction?: ChangeAction<InferredValue<V> | null, GridValueChangeDetails>;
  /** The parts, or a function of the Root's state. */
  children?: StateValue<ReactNode, GridRootState<InferredValue<V> | null>>;
}

/**
 * Props of `Grid.Root selectionMode="multiple"`: the selection is a list of row values in pick
 * order. Space, a click or a `SelectRow` toggles a row; Shift+ArrowUp / ArrowDown, Shift+click,
 * Shift+Space, Ctrl+A / Meta+A and `SelectAll` extend.
 *
 * @see https://ui.funstack.work/components/grid
 */
export interface GridRootMultipleProps<V extends string = string>
  extends GridRootBaseProps, GridRootFormProps {
  /** The selection is a list of values. Fixed at mount. */
  selectionMode: "multiple";
  /** Controlled selection. `[]`: nothing selected. `undefined`: uncontrolled. Duplicates are ignored. */
  value?: readonly V[];
  /**
   * Initial selection in uncontrolled mode; also the form-reset target.
   *
   * @defaultValue `[]`
   */
  defaultValue?: readonly V[];
  /**
   * Runs inside the Root's transition for every change of the selection. `next` is the whole
   * intended selection; `details.added` / `details.removed` say what this dispatch changed.
   * Awaited; a rejection rolls this change back and nothing else. May be a Server Function.
   * Persist the diff, not `next`.
   */
  valueChangeAction?: ChangeAction<
    InferredValue<V>[],
    GridMultipleValueChangeDetails<InferredValue<V>>
  >;
  /** The parts, or a function of the Root's state. */
  children?: StateValue<ReactNode, GridRootState<readonly InferredValue<V>[]>>;
}

/**
 * Props of `Grid.Root`, discriminated on `selectionMode`.
 *
 * @see https://ui.funstack.work/components/grid
 */
export type GridRootProps<V extends string = string> =
  | GridRootNoneProps
  | GridRootSingleProps<V>
  | GridRootMultipleProps<V>;

/** Every mode's props as the implementation reads them. */
type InternalProps = GridRootBaseProps & {
  selectionMode?: GridSelectionMode;
  value?: string | null | readonly string[];
  defaultValue?: string | null | readonly string[];
  valueChangeAction?: (next: never, details: never) => unknown;
  name?: string;
  form?: string;
  children?: StateValue<ReactNode, GridRootState<never>>;
};

/** The focused element of the event's document. */
function activeElementOf(event: Event): Element | null {
  const target = event.target;
  return target instanceof Node ? (target.ownerDocument?.activeElement ?? null) : null;
}

/** A Grid's body rows and its `Status` rows inside the Table (collection.md 17.9). */
const GRID_SERVER_CONTENT: ServerContentSelectors = {
  item: `:scope > tbody > tr:not([${STATUS_ROW_ATTRIBUTE}])`,
  status: `:scope > tbody > tr[${STATUS_ROW_ATTRIBUTE}]`,
};

const SINGLE_TYPES = ["fsui-grid", "fsui-grid-select"] as const;
const NO_VALUES: readonly string[] = [];

/** Two sorts say the same. */
export function sameSort(a: GridSort | null, b: GridSort | null): boolean {
  return (
    a === b || (a !== null && b !== null && a.column === b.column && a.direction === b.direction)
  );
}

/** A `sort` prop with a stable identity while its contents are the same; `undefined` stays. */
function useSortProp(sort: GridSort | null | undefined): GridSort | null | undefined {
  const key =
    sort === undefined ? undefined : sort === null ? null : `${sort.column}\u0000${sort.direction}`;
  return useMemo(
    () =>
      key === undefined || key === null
        ? key
        : {
            column: key.slice(0, key.lastIndexOf("\u0000")),
            direction: key.slice(key.lastIndexOf("\u0000") + 1) as GridSortDirection,
          },
    [key],
  );
}

/** What interactive content looks like to a row click (grid.md 4: it does not pick). */
const INTERACTIVE =
  'a[href], area[href], button, input, select, textarea, label, summary, [contenteditable]:not([contenteditable="false"]), [role="button"], [role="link"], [role="checkbox"]';

/** What names a column for `announceSort`: its header's text, a popup's in it left out. */
function columnLabel(header: HTMLElement | undefined): string {
  return header === undefined ? "" : textOutsidePopups(header).trim();
}

/** `event` started on interactive content inside `row`. */
function isOnInteractive(event: MouseEvent, row: HTMLElement): boolean {
  return elementsWithin(row, event)?.some((element) => element.matches(INTERACTIVE)) === true;
}

/** The click started on interactive content inside `row`, or ends a text selection there. */
function clickIsForContent(event: MouseEvent, row: HTMLElement): boolean {
  if (isOnInteractive(event, row)) return true;
  const selection = row.ownerDocument.getSelection();
  return selection !== null && !selection.isCollapsed && selection.containsNode(row, true);
}

/**
 * Owns a data table (design/components/grid.md): the mode (static, or interactive with
 * `cellNavigation` or a selection mode), the sort (a transition with optimistic triggers; the
 * ColumnHeaders' `aria-sort` follows the shown sort), the row selection by `selectionMode`, the
 * row registry, the real-focus strategy on cells with the focus guard, and the range anchor.
 * Renders no DOM, except the hidden inputs when `name` is given.
 *
 * @see https://ui.funstack.work/components/grid
 */
export function GridRoot<V extends {} = string>(
  props: GridRootMultipleProps<V & string>,
): ReactNode;
export function GridRoot<V extends {} = string>(props: GridRootSingleProps<V & string>): ReactNode;
export function GridRoot(props: GridRootNoneProps): ReactNode;
export function GridRoot<V extends string = string>(props: GridRootProps<V>): ReactNode;
export function GridRoot(publicProps: GridRootProps) {
  const props = publicProps as InternalProps;
  const { disabled = false, name, form, children } = props;
  const selectionMode = useMountFixed<GridSelectionMode>(
    props.selectionMode ?? "none",
    isDev &&
      "Grid.Root: `selectionMode` changed after mount. It selects the value type and is read " +
        "once; render a new Root (a different `key`) to switch modes.",
  );
  const interactive = useMountFixed(
    selectionMode !== "none" || props.cellNavigation === true,
    isDev &&
      "Grid.Root: `cellNavigation` changed after mount. The mode is read once; render a new " +
        "Root (a different `key`) to switch modes.",
  );
  const single = selectionMode === "single";
  const multiple = selectionMode === "multiple";

  const id = useId();
  const ids = useMemo(() => ({ empty: `${id}-empty` }), [id]);

  // --- Registry and focus (collection.md 17.3, 17.4, 17.5) -----------------------------------

  const registry = useCollectionRegistry("Grid.Row", "Grid", "rows");
  const { settled, observeServerContent } = useRegistrySettled(registry, GRID_SERVER_CONTENT);
  const { present: hasEmpty, register: registerEmpty } = usePartPresence();
  const empty = settled && registry.itemCount === 0 && registry.statusCount === 0;
  // A static Grid is a document table: busy only while a Status is registered, never in the
  // server HTML or while the registry settles (collection.md 17.9, grid.md 8). Settling still
  // gates Empty in both modes.
  const busy = registry.statusCount > 0 || (interactive && !settled);

  // --- Sort (grid.md 3) ----------------------------------------------------------------------

  // The end of a sort or value action moves the settled snapshot in its transition (17.11).
  const { epoch, settleAfter } = useSettling();
  const controlledSort = useSortProp(props.sort);
  const defaultSort = useSortProp(props.defaultSort);
  const sortState = useControllableAction<GridSort | null, GridSortChangeDetails>({
    controlled: controlledSort,
    defaultValue: defaultSort,
    initialValue: null,
    action: settleAfter(props.sortChangeAction, controlledSort !== undefined),
    consumer: { prop: "sortChangeAction", action: props.sortChangeAction },
    transitionTypes: (next) => [
      ...transitionTypes("grid"),
      "fsui-grid-sort",
      ...(next === null ? [] : [`fsui-grid-sort-${next.direction}`]),
    ],
    warn: { component: "Grid.Root", prop: "sort" },
    log: { component: "Grid", state: "sort" },
  });
  const sortShown = sortState.deferred;

  // --- Selection (grid.md 4, collection.md 17.6) ---------------------------------------------

  const singleState = useControllableAction<string | null, GridValueChangeDetails>({
    controlled: single ? (props.value as string | null | undefined) : undefined,
    defaultValue: single ? (props.defaultValue as string | null | undefined) : undefined,
    initialValue: null,
    action: single
      ? settleAfter(
          props.valueChangeAction as ChangeAction<string | null, GridValueChangeDetails>,
          props.value !== undefined,
        )
      : undefined,
    consumer: { prop: "valueChangeAction", action: single ? props.valueChangeAction : undefined },
    transitionTypes: () => SINGLE_TYPES,
    warn: { component: "Grid.Root", prop: "value" },
    log: { component: "Grid", state: "value" },
  });
  const multi = useMultipleSelection<Record<never, never>>({
    component: "grid",
    part: "Grid.Root",
    log: { component: "Grid" },
    enabled: multiple,
    value: multiple ? (props.value as readonly string[] | undefined) : undefined,
    defaultValue: multiple ? (props.defaultValue as readonly string[] | undefined) : undefined,
    valueChangeAction: multiple
      ? settleAfter(
          props.valueChangeAction as Parameters<
            typeof useMultipleSelection
          >[0]["valueChangeAction"],
          props.value !== undefined,
        )
      : undefined,
    consumerAction: { given: props.valueChangeAction },
    resetFields: {},
    // Not a Field control: no `details.valid`.
    validity: undefined,
  });

  const singleSelected = useMemo(
    () => (single ? toSet(singleState.optimistic) : EMPTY_SET),
    [single, singleState.optimistic],
  );
  const singleCommitted = useMemo(
    () => (single ? toSet(singleState.committed) : EMPTY_SET),
    [single, singleState.committed],
  );
  const selected = multiple ? multi.optimistic : singleSelected;
  const selectedCommitted = multiple ? multi.committed : singleCommitted;
  const singleList = useMemo(
    () => (singleState.optimistic === null ? NO_VALUES : [singleState.optimistic]),
    [singleState.optimistic],
  );
  const values = multiple ? multi.values : singleList;
  const isSelected = (v: string): boolean => selected.has(v);
  const isSelectedRef = useLatest(isSelected);
  const focus = useGridFocus({ registry, isSelected: isSelectedRef });

  const selectionPending = multiple ? multi.pending : single && singleState.pending;
  const pending = sortState.pending || selectionPending;

  // --- Form: hidden inputs, reset (listbox.md 7 without `required`) --------------------------

  const hiddenRef = useRef<HTMLInputElement | null>(null);
  const resetTarget = useResetTarget(props.value, props.defaultValue);
  const formElement = useMemo<RefObject<Element | null>>(
    () => ({
      get current() {
        return hiddenRef.current;
      },
      set current(_ignored) {},
    }),
    [],
  );
  useFormReset(formElement, (event) => {
    if (multiple) {
      multi.reset(toSet((resetTarget as readonly string[] | undefined) ?? []), event);
      return;
    }
    if (!single) return;
    const target = (resetTarget as string | null | undefined) ?? null;
    const from = intendedValue(singleState.latestInFlight, singleState.optimistic);
    if (target === from && singleState.latestInFlight() === null) return;
    singleState.dispatch(target, createActionDetails(event, { reason: "platform" as const }));
  });

  // --- Picks and ranges (grid.md 4, collection.md 17.6) --------------------------------------

  /** The range anchor and base (17.6 rule 5). Urgent, never rendered. */
  const anchor = useRef<RangeAnchor | null>(null);
  /** The row that had focus when a Shift+press started, for its click. */
  const pressFocus = useRef<string | null>(null);

  /** The body rows as the range gestures see them, in document order. */
  const sequence = () => focus.bodyItems();

  /** A plain pick of an enabled row (17.6 rule 4). */
  const pick = (value: string, event: Event): void => {
    if (disabled) return;
    const entry = registry.items.get(value);
    if (entry === undefined || entry.disabled) return;
    if (single) {
      // Picking the selected row does nothing: a single selection is not cleared.
      if (singleState.optimistic === value) return;
      singleState.dispatch(value, createActionDetails(event, { reason: "activate" as const }));
      return;
    }
    if (!multiple) return;
    const patch: SetPatch = multi.optimistic.has(value)
      ? { added: [], removed: [value] }
      : { added: [value], removed: [] };
    multi.change(patch, { reason: "activate" }, event);
    anchor.current = anchorAt(value, applyPatch(multi.optimistic, patch));
  };

  /** A range gesture to `target` (17.6 rule 5), over the body rows. */
  const range = (target: string, focused: string | null, event: Event): void => {
    if (!multiple || disabled) return;
    const result = rangeGesture(sequence(), anchor.current, focused, target, multi.optimistic);
    if (result === null) return;
    anchor.current = result.anchor;
    multi.change(result.patch, { reason: "activate" }, event);
  };

  const selectAll = (event: Event): void => {
    if (!multiple || disabled) return;
    multi.change(selectAllPatch(sequence(), multi.optimistic), { reason: "activate" }, event);
  };

  /** The body row that holds focus, for a range's anchor when there is none yet. */
  const focusedRow = (event: Event): string | null => {
    const cell = focus.cellOf(activeElementOf(event));
    return cell?.parentElement ? focus.valueOfRow(cell.parentElement) : null;
  };

  // oxlint-disable-next-line react/refs -- the factory builds a handler; refs are read on a key
  const keyDown = createGridKeyDown({ selectionMode, focus, pick, range, selectAll });

  const rowClick = (value: string, event: MouseEvent, row: HTMLElement): void => {
    if (selectionMode === "none") return;
    // A click on a link, a button or an input, or the end of a text selection (grid.md 4).
    if (clickIsForContent(event, row)) {
      pressFocus.current = null;
      return;
    }
    if (event.shiftKey && multiple) {
      const focused = pressFocus.current ?? focusedRow(event);
      pressFocus.current = null;
      range(value, focused, event);
      return;
    }
    pressFocus.current = null;
    pick(value, event);
  };
  const rowMouseDown = (_value: string, event: MouseEvent, row: HTMLElement): void => {
    pressFocus.current = null;
    if (!event.shiftKey || event.button !== 0 || selectionMode === "none") return;
    if (isOnInteractive(event, row)) return;
    if (multiple) pressFocus.current = focusedRow(event);
    // No text selection from the focused cell to here; focus moves as a plain press would.
    event.preventDefault();
    const cell = focus.cellOf(event.target);
    if (interactive && cell !== null) cell.focus({ preventScroll: true });
  };
  const selectRow = (value: string, event: Event): void => {
    if ((event as MouseEvent).shiftKey && multiple) {
      range(value, focusedRow(event) ?? value, event);
      return;
    }
    pick(value, event);
  };

  /** A `SortTrigger` press: its column, ascending first (or `first`), then it flips (grid.md 3). */
  const requestedSort = useRef<GridSort | null>(null);
  const sortPress = (column: string, first: GridSortDirection, event: Event): void => {
    if (disabled) return;
    const previous = sortState.optimistic;
    const direction: GridSortDirection =
      previous !== null && previous.column === column
        ? previous.direction === "ascending"
          ? "descending"
          : "ascending"
        : first;
    const next: GridSort = { column, direction };
    requestedSort.current = next;
    sortState.dispatch(
      next,
      createActionDetails(event, { reason: "activate" as const, column, previous }),
    );
  };

  // Stable for the memoized Row views (collection.md 17.8); they read the latest handlers.
  const latestEvents = useLatest({ rowClick, rowMouseDown, selectRow, selectAll, sortPress });
  const events = useMemo<GridStaticContextValue["events"]>(
    () => ({
      rowClick: (value, event, row) => latestEvents.current.rowClick(value, event, row),
      rowMouseDown: (value, event, row) => latestEvents.current.rowMouseDown(value, event, row),
      selectRow: (value, event) => latestEvents.current.selectRow(value, event),
      selectAll: (event) => latestEvents.current.selectAll(event),
      sort: (column, first, event) => latestEvents.current.sortPress(column, first, event),
    }),
    [latestEvents],
  );

  // --- Announcement (grid.md 3) ---------------------------------------------------------------

  const tableRef = useRef<HTMLElement | null>(null);
  const [columns] = useState(() => new Map<string, HTMLElement>());
  const registerColumn = useCallback(
    (column: string, element: HTMLElement) => {
      columns.set(column, element);
      return () => {
        if (columns.get(column) === element) columns.delete(column);
      };
    },
    [columns],
  );

  const state: GridRootState<string | null | readonly string[] | undefined> = {
    sort: sortState.optimistic,
    value: multiple ? multi.values : single ? singleState.optimistic : undefined,
    pending,
    disabled,
  };
  const latestAnnounce = useLatest({ announceSort: props.announceSort, state });
  useEffect(() => {
    const requested = requestedSort.current;
    if (requested === null || sortState.pending) return;
    requestedSort.current = null;
    // Rejected, or replaced by the parent: nothing to say.
    if (!sameSort(requested, sortShown)) return;
    const { announceSort, state: current } = latestAnnounce.current;
    const table = tableRef.current;
    if (announceSort === undefined || table === null) return;
    const label = columnLabel(columns.get(requested.column));
    const message = announceSort(sortShown, label, current);
    if (message !== null) announce(table, message);
  }, [sortShown, sortState.pending, latestAnnounce, columns]);

  // --- Store and contexts (collection.md 17.11) ----------------------------------------------

  const snapshot = useMemo<GridSnapshot>(
    () => ({
      selected,
      committed: selectedCommitted,
      selectionPending,
      sort: sortState.optimistic,
      sortPending: sortState.pending,
      pending,
      disabled,
    }),
    [
      selected,
      selectedCommitted,
      selectionPending,
      sortState.optimistic,
      sortState.pending,
      pending,
      disabled,
    ],
  );
  const facts = useMemo(
    () => ({ selected: selectedCommitted, sort: sortState.committed, disabled }),
    [selectedCommitted, sortState.committed, disabled],
  );
  const settledSnapshot = useSettled(snapshot, epoch, facts);
  const store = useCollectionStoreMirror<GridStoreState>({
    snapshot,
    base: settledSnapshot,
    empty,
    busy,
    hasEmpty,
  });

  // The enabled body rows for `SelectAll`: read from the registry after every commit that
  // registered or unregistered a body row (a version bumped by each, so a swap of as many rows
  // counts too), or when a Row's `disabled` changed in place.
  const [rowsStore] = useState(() => createCollectionStore<GridRowsState>({ enabled: NO_VALUES }));
  const [rowsVersion, bumpRows] = useReducer((n: number) => n + 1, 0);
  const focusRegisterRow = focus.registerRow;
  const registerRow = useCallback(
    (value: string, entry: CollectionItemEntry) => {
      const unregister = focusRegisterRow(value, entry);
      if (multiple) bumpRows();
      return () => {
        unregister();
        if (multiple) bumpRows();
      };
    },
    [focusRegisterRow, multiple],
  );
  const publishRows = useCallback(() => {
    if (!multiple) return;
    const enabled: string[] = [];
    for (const [value, entry] of registry.items) if (!entry.disabled) enabled.push(value);
    const previous = rowsStore.get().enabled;
    if (previous.length === enabled.length && previous.every((v, i) => v === enabled[i])) return;
    rowsStore.set({ enabled });
  }, [multiple, registry.items, rowsStore]);
  useLayoutEffect(publishRows, [publishRows, rowsVersion]);

  // Stable: the Table reads the latest handler.
  const latestKeyDown = useLatest(keyDown);
  const stableKeyDown = useCallback<GridStaticContextValue["keyDown"]>(
    (event) => latestKeyDown.current(event),
    [latestKeyDown],
  );

  const observeTable = useCallback(
    (element: HTMLElement) => {
      tableRef.current = element;
      const unobserve = observeServerContent(element);
      return () => {
        unobserve();
        if (tableRef.current === element) tableRef.current = null;
      };
    },
    [observeServerContent],
  );

  // Only values that never change (17.11 rule 1): the same object for the Root's lifetime.
  const staticContext = useMemo<GridStaticContextValue>(
    () => ({
      ids,
      selectionMode,
      interactive,
      focus,
      registerRow,
      registerSectionRow: focus.registerSectionRow,
      rowsChanged: publishRows,
      registerStatus: registry.registerStatus,
      registerEmpty,
      registerColumn,
      observeServerContent: observeTable,
      store,
      rowsStore,
      keyDown: stableKeyDown,
      events,
    }),
    [
      ids,
      selectionMode,
      interactive,
      focus,
      registerRow,
      publishRows,
      registry.registerStatus,
      registerEmpty,
      registerColumn,
      observeTable,
      store,
      rowsStore,
      stableKeyDown,
      events,
    ],
  );

  return (
    <GridStaticContext value={staticContext}>
      <GridShownSortContext value={sortShown}>
        <GridSnapshotContext value={settledSnapshot}>
          {/* A disabled Grid is not submitted (conventions 3.6). */}
          {selectionMode !== "none" && (
            <HiddenValues
              name={name}
              form={form}
              values={values}
              inputRef={hiddenRef}
              disabled={disabled}
            />
          )}
          {resolveStateValue(children as StateValue<ReactNode, typeof state>, state)}
        </GridSnapshotContext>
      </GridShownSortContext>
    </GridStaticContext>
  );
}

GridRoot.displayName = "GridRoot";
