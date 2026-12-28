"use client";
import { memo, use, useCallback, useLayoutEffect, useMemo, useRef } from "react";
import type { ComponentPropsWithRef, CSSProperties, MouseEvent, ReactNode } from "react";
import type { CollectionItemEntry } from "../internal/collection/use-collection-registry.js";
import { dataAttr } from "../internal/data-attr.js";
import { cancelItemClick, isFromPopup } from "../internal/popup-boundary.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useDevWarning } from "../internal/use-dev-warning.js";
import { availability, useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import {
  GridRowContext,
  GridSectionContext,
  useGridItemState,
  useGridStatic,
} from "./grid-context.js";
import type {
  GridRowContextValue,
  GridSection,
  GridSnapshot,
  GridStaticContextValue,
} from "./grid-context.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * State of `Grid.Row`, passed to the function forms of `className`, `style`, `children` and
 * `render`. There is no `active`: the focused cell matches `:focus-visible`.
 */
export interface GridRowState<V extends string = string> {
  /** The Row's `value`; `null` in a `Head` or a `Foot`. */
  readonly value: V | null;
  /** Optimistic: the row is selected (`data-selected`). `false` with no selection. */
  readonly selected: boolean;
  /** Its selection is on its way (`data-pending`). */
  readonly pending: boolean;
  /** The Row's `disabled`, or the Root's. */
  readonly disabled: boolean;
}

/**
 * Props of `Grid.Row`.
 *
 * @see https://ui.funstack.work/components/grid
 */
export interface GridRowProps<V extends string = string> extends Omit<
  ComponentPropsWithRef<"tr">,
  "aria-selected" | "aria-disabled" | "onClick" | "onMouseDown" | "className" | "style" | "children"
> {
  /**
   * The value this row stands for, in a `Grid.Body` (required there). Unique within the Grid.
   * Rows of a `Head` or a `Foot` take none.
   */
  value?: V;
  /**
   * The row is never selected (`aria-disabled` in interactive mode); its cells stay reachable
   * with the keys.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, GridRowState<V>>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, GridRowState<V>>;
  /** The cells (`Cell`, `RowHeader`, `ColumnHeader`), or a function of the part's state. */
  children?: StateValue<ReactNode, GridRowState<V>>;
  /** Replace the default `<tr>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"tr">, GridRowState<V>>;
}

const SELECTED = 1;
const SELECTING = 2;
const DISABLED = 4;

/** A body Row's item state, packed into one primitive (collection.md 17.11 rule 4). */
function rowState(s: GridSnapshot, value: string): number {
  const selected = s.selected.has(value);
  return (
    (selected ? SELECTED : 0) |
    (s.selectionPending && selected !== s.committed.has(value) ? SELECTING : 0) |
    (s.disabled ? DISABLED : 0)
  );
}

/**
 * One row: `<tr>` (design/components/grid.md 1). In a `Grid.Body` it has a `value` and is the
 * selection item: with selection on it renders `aria-selected` and `data-selected`, and a plain
 * click on it picks it (not a click on a link, a button or an input in it, nor the end of a text
 * selection; grid.md 4). In a `Head` or a `Foot` it has no value and is never selected. In
 * interactive mode every Row is part of the keyboard navigation; the cells take focus, not the
 * row.
 *
 * Owned keys (conventions 1.2): `aria-selected`, `aria-disabled`, `onClick`, `onMouseDown`,
 * `data-selected`, `data-pending`, `data-disabled`.
 *
 * @see https://ui.funstack.work/components/grid
 */
export function GridRow<V extends {} = string>(props: GridRowProps<V & string>): ReactNode;
export function GridRow(props: GridRowProps) {
  const section = use(GridSectionContext);
  if (section === null) {
    throw new Error("Grid.Row must be rendered inside a Grid.Head, Grid.Body or Grid.Foot.");
  }
  const statics = useGridStatic("Grid.Row");
  if (section.section === "body") return <BodyRow props={props} statics={statics} />;
  return <SectionRow props={props} statics={statics} section={section.section} />;
}

GridRow.displayName = "GridRow";

interface BodyRowProps {
  readonly props: GridRowProps;
  readonly statics: GridStaticContextValue;
}

/** A body Row: subscribes to its own state in the Root's store (collection.md 17.8, 17.11). */
function BodyRow({ props, statics }: BodyRowProps): ReactNode {
  const value = props.value;
  useDevWarning(
    value === undefined,
    isDev && "Grid.Row: a Row in a Grid.Body needs a `value` (a string unique within the Grid).",
  );
  const key = value ?? "";
  const bits = useGridItemState(statics, rowState, key);
  return (
    <RowView
      props={props}
      value={key}
      section="body"
      selected={(bits & SELECTED) !== 0}
      pending={(bits & SELECTING) !== 0}
      rootDisabled={(bits & DISABLED) !== 0}
      statics={statics}
    />
  );
}

interface SectionRowProps extends BodyRowProps {
  readonly section: GridSection;
}

/** A Row of a `Head` or a `Foot`: no value, no selection; a navigation row. */
function SectionRow({ props, statics, section }: SectionRowProps): ReactNode {
  const rootDisabled = useGridItemState(statics, isRootDisabled);
  return (
    <RowView
      props={props}
      value={null}
      section={section}
      selected={false}
      pending={false}
      rootDisabled={rootDisabled}
      statics={statics}
    />
  );
}

const isRootDisabled = (s: GridSnapshot): boolean => s.disabled;

interface RowViewProps {
  readonly props: GridRowProps;
  readonly value: string | null;
  readonly section: GridSection;
  readonly selected: boolean;
  readonly pending: boolean;
  readonly rootDisabled: boolean;
  readonly statics: GridStaticContextValue;
}

const RowView = memo(function RowView({
  props,
  value,
  section,
  selected,
  pending,
  rootDisabled,
  statics,
}: RowViewProps): ReactNode {
  const {
    value: _value,
    disabled: disabledProp = false,
    className,
    style,
    children,
    render,
    ...rest
  } = props;
  const { selectionMode, interactive, registerRow, registerSectionRow, rowsChanged, events } =
    statics;
  // The Row's `disabled`, its `render` element's, an outer part's (conventions 3.6.2), or the Root.
  const avail = availability(rest, render, { disabled: disabledProp });
  const ownDisabled = avail.disabled;
  const disabled = ownDisabled || rootDisabled;
  const body = section === "body";

  const elementRef = useRef<HTMLTableRowElement | null>(null);
  const entryRef = useRef<CollectionItemEntry | null>(null);
  const ref = useCallback((element: HTMLTableRowElement) => {
    elementRef.current = element;
    return () => {
      if (elementRef.current === element) elementRef.current = null;
    };
  }, []);

  // Registration (collection.md 17.3): once per element and value, so a changed `disabled` of
  // the focused row is not a removal (17.5). Updated in place.
  useLayoutEffect(() => {
    const element = elementRef.current;
    if (element === null) return;
    if (value === null) return registerSectionRow(element, section);
    const entry: CollectionItemEntry = {
      element,
      label: undefined,
      disabled: ownDisabled,
      parent: null,
    };
    entryRef.current = entry;
    const unregister = registerRow(value, entry);
    return () => {
      unregister();
      if (entryRef.current === entry) entryRef.current = null;
    };
    // `disabled` is written below without a new registration.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [registerRow, registerSectionRow, value, section]);
  useLayoutEffect(() => {
    const entry = entryRef.current;
    if (entry === null) return;
    const changed = entry.disabled !== ownDisabled;
    entry.disabled = ownDisabled;
    if (changed) rowsChanged();
  }, [ownDisabled, rowsChanged]);

  const rowContext = useMemo<GridRowContextValue>(
    () => ({ value, section, disabled: ownDisabled }),
    [value, section, ownDisabled],
  );

  const selectable = body && selectionMode !== "none";
  const state: GridRowState = { value, selected, pending, disabled };
  const libraryProps: ComponentPropsWithRef<"tr"> & DataAttributes = {
    "aria-selected": selectable ? selected : undefined,
    "aria-disabled": interactive && disabled ? true : undefined,
    ...(selectable && {
      onClick: (event: MouseEvent<HTMLTableRowElement>) => {
        if (event.defaultPrevented || isFromPopup(event.currentTarget, event.nativeEvent)) return;
        events.rowClick(value!, event.nativeEvent, event.currentTarget);
      },
      onMouseDown: (event: MouseEvent<HTMLTableRowElement>) => {
        if (isFromPopup(event.currentTarget, event.nativeEvent)) return;
        events.rowMouseDown(value!, event.nativeEvent, event.currentTarget);
      },
    }),
    "data-selected": dataAttr(selected),
    "data-pending": dataAttr(pending),
    "data-disabled": dataAttr(disabled),
  };

  const element = useRender<ComponentPropsWithRef<"tr">, GridRowState>({
    defaultElement: "tr",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps,
    ref,
    unavailable: (avail.unavailable || rootDisabled) && cancelItemClick,
  });
  return <GridRowContext value={rowContext}>{element}</GridRowContext>;
});
