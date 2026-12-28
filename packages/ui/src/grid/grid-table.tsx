"use client";
import { use, useCallback, useLayoutEffect, useMemo } from "react";
import type { ComponentPropsWithRef, CSSProperties, KeyboardEvent, ReactNode } from "react";
import { STATUS_ROW_ATTRIBUTE } from "../internal/collection/use-collection-registry.js";
import {
  useCollectionStore,
  useStateChildren,
} from "../internal/collection/use-collection-store.js";
import { dataAttr } from "../internal/data-attr.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useDevWarning } from "../internal/use-dev-warning.js";
import { useElementCheck } from "../internal/use-element-check.js";
import { useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import { listenGridEscape } from "./grid-keyboard.js";
import { GridSectionContext, useGridItemState, useGridStatic } from "./grid-context.js";
import type { GridSection, GridSectionContextValue, GridSnapshot } from "./grid-context.js";

const isDev = process.env.NODE_ENV !== "production";

const isPending = (s: GridSnapshot): boolean => s.pending;
const isDisabled = (s: GridSnapshot): boolean => s.disabled;

// --- Table ---------------------------------------------------------------------------------------

/**
 * State of `Grid.Table`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface GridTableState {
  /** No body Row is mounted and nothing is loading (`data-empty`). */
  readonly empty: boolean;
  /** A sort or value action is in flight (`data-pending`). */
  readonly pending: boolean;
  /** The Root's `disabled`. */
  readonly disabled: boolean;
}

/**
 * Props of `Grid.Table`.
 *
 * @see https://ui.funstack.work/components/grid
 */
export interface GridTableProps extends Omit<
  ComponentPropsWithRef<"table">,
  | "role"
  | "tabIndex"
  | "aria-multiselectable"
  | "aria-busy"
  | "onKeyDown"
  | "className"
  | "style"
  | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, GridTableState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, GridTableState>;
  /** The `Caption`, `Head`, `Body` and `Foot` parts. */
  children?: StateValue<ReactNode, GridTableState>;
  /** Replace the default `<table>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"table">, GridTableState>;
}

const unnamedGrid =
  isDev &&
  ((element: HTMLElement) =>
    element.getAttribute("aria-label") === null &&
    element.getAttribute("aria-labelledby") === null &&
    (element as HTMLTableElement).caption === null
      ? 'Grid.Table: the grid has no accessible name. Render a Grid.Caption, or give the Table an "aria-label" / "aria-labelledby".'
      : null);

/**
 * The table: `<table>` (design/components/grid.md 1, 2). Static (the default) it is a plain table
 * with `aria-busy` while rows load. Interactive (`cellNavigation` or a selection mode) it is
 * `role="grid" tabindex="0"`, the one Tab stop of the Grid and the owner of its keys: focus
 * arriving on it goes on to the entry cell, and it renders the focus guard, an empty `<span>`,
 * right after itself, so Shift+Tab into the grid lands on a cell too (grid.md 6).
 *
 * Owned keys (conventions 1.2): `role`, `tabIndex`, `aria-multiselectable`, `aria-busy` (a
 * `Grid.Status` is mounted, or the registry has not settled), `aria-describedby` (token-merged:
 * the `Grid.Empty` while it renders), `onKeyDown`, `data-empty`, `data-pending`,
 * `data-disabled`. `onFocus` and `onBlur` are the consumer's: the library's focus listeners are
 * native ones.
 *
 * @see https://ui.funstack.work/components/grid
 */
export function GridTable({ className, style, children, render, ...rest }: GridTableProps) {
  const statics = useGridStatic("Grid.Table");
  const { focus, observeServerContent, interactive, ids, store } = statics;
  const empty = useCollectionStore(store, (s) => s.empty);
  const busy = useCollectionStore(store, (s) => s.busy);
  const hasEmpty = useCollectionStore(store, (s) => s.hasEmpty);
  const pending = useGridItemState(statics, isPending);
  const disabled = useGridItemState(statics, isDisabled);

  const checkName = useElementCheck<HTMLElement>(interactive && unnamedGrid);
  const { attachContainer, attachGuard } = focus;
  const ref = useCallback(
    (element: HTMLElement) => {
      checkName?.(element);
      const detach = interactive ? attachContainer(element) : undefined;
      const unlisten = interactive ? listenGridEscape(element, focus) : undefined;
      const unobserve = observeServerContent(element);
      return () => {
        unobserve();
        unlisten?.();
        detach?.();
      };
    },
    [attachContainer, checkName, focus, interactive, observeServerContent],
  );

  const state: GridTableState = { empty, pending, disabled };
  // Called again only when the state changed (collection.md 17.11 rule 6).
  const content = useStateChildren(children, state);
  const describedBy = empty && hasEmpty ? ids.empty : undefined;
  const libraryProps: ComponentPropsWithRef<"table"> & DataAttributes = {
    ...(interactive && {
      role: "grid",
      // A constant: the library writes `-1` through the DOM while a cell has focus (17.4).
      tabIndex: 0,
      "aria-multiselectable": statics.selectionMode === "multiple" ? true : undefined,
      onKeyDown: (event: KeyboardEvent<HTMLTableElement>) => {
        statics.keyDown(event.nativeEvent);
      },
    }),
    ...(describedBy !== undefined && { "aria-describedby": describedBy }),
    "aria-busy": busy ? true : undefined,
    "data-empty": dataAttr(empty),
    "data-pending": dataAttr(pending),
    "data-disabled": dataAttr(disabled),
  };

  const table = useRender<ComponentPropsWithRef<"table">, GridTableState>({
    defaultElement: "table",
    render,
    state,
    className,
    style,
    children: content,
    props: rest,
    libraryProps,
    ref,
  });
  if (!interactive) return table;
  return (
    <>
      {table}
      {/* The focus guard (grid.md 6): `-1` in the server HTML; `0` while focus is outside. */}
      <span ref={attachGuard} tabIndex={-1} data-fsui-focus-guard="" />
    </>
  );
}

GridTable.displayName = "GridTable";

// --- Caption -------------------------------------------------------------------------------------

/** State of `Grid.Caption` (none of its own). */
export type GridCaptionState = Record<string, never>;
const NO_STATE: Record<string, never> = {};

/**
 * Props of `Grid.Caption`.
 *
 * @see https://ui.funstack.work/components/grid
 */
export interface GridCaptionProps extends Omit<
  ComponentPropsWithRef<"caption">,
  "className" | "style" | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, GridCaptionState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, GridCaptionState>;
  /** The table's name. */
  children?: StateValue<ReactNode, GridCaptionState>;
  /** Replace the default `<caption>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"caption">, GridCaptionState>;
}

/**
 * The table's name, natively: `<caption>`, the first child of the `Grid.Table`
 * (design/components/grid.md 1). Optional; otherwise name the Table with `aria-label` or
 * `aria-labelledby`.
 *
 * @see https://ui.funstack.work/components/grid
 */
export function GridCaption({ className, style, children, render, ...rest }: GridCaptionProps) {
  useGridStatic("Grid.Caption");
  return useRender<ComponentPropsWithRef<"caption">, GridCaptionState>({
    defaultElement: "caption",
    render,
    state: NO_STATE,
    className,
    style,
    children,
    props: rest,
  });
}

GridCaption.displayName = "GridCaption";

// --- Head, Body, Foot ----------------------------------------------------------------------------

/** State of `Grid.Head`, `Grid.Body` and `Grid.Foot` (none of their own). */
export type GridSectionState = Record<string, never>;

/** Props of `Grid.Head`, `Grid.Body` and `Grid.Foot`. */
export interface GridSectionProps extends Omit<
  ComponentPropsWithRef<"tbody">,
  "className" | "style" | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, GridSectionState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, GridSectionState>;
  /** The `Row`s; in a `Body`, under your own `<Suspense>` (with a `Grid.Status` fallback) for rows that load. */
  children?: StateValue<ReactNode, GridSectionState>;
  /** Replace the default element (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"tbody">, GridSectionState>;
}

const NO_STATUS = () => () => {};

function useSection(
  part: string,
  section: GridSection,
  { className, style, children, render, ...rest }: GridSectionProps,
): ReactNode {
  const { registerStatus } = useGridStatic(part);
  const context = useMemo<GridSectionContextValue>(
    () => ({ section, registerStatus: section === "body" ? registerStatus : NO_STATUS }),
    [section, registerStatus],
  );
  const element = useRender<ComponentPropsWithRef<"tbody">, GridSectionState>({
    defaultElement: section === "head" ? "thead" : section === "foot" ? "tfoot" : "tbody",
    render,
    state: NO_STATE,
    className,
    style,
    children,
    props: rest,
  });
  return <GridSectionContext value={context}>{element}</GridSectionContext>;
}

/**
 * The header rows: `<thead>`. Its Rows take no `value` and are never selected; in interactive
 * mode they are part of the grid's keyboard navigation (design/components/grid.md 1, 6).
 *
 * @see https://ui.funstack.work/components/grid
 */
export function GridHead(props: GridSectionProps) {
  return useSection("Grid.Head", "head", props);
}

GridHead.displayName = "GridHead";

/**
 * The data rows: `<tbody>`. Its Rows have a `value` and are the Grid's items (selection, the
 * focus repair). Put your `<Suspense>` here, around the rows, with a `Grid.Status` fallback.
 * Several Bodies are allowed (design/components/grid.md 1, 8).
 *
 * @see https://ui.funstack.work/components/grid
 */
export function GridBody(props: GridSectionProps) {
  return useSection("Grid.Body", "body", props);
}

GridBody.displayName = "GridBody";

/**
 * The footer rows: `<tfoot>`. Like `Grid.Head`: no `value`, never selected
 * (design/components/grid.md 1).
 *
 * @see https://ui.funstack.work/components/grid
 */
export function GridFoot(props: GridSectionProps) {
  return useSection("Grid.Foot", "foot", props);
}

GridFoot.displayName = "GridFoot";

// --- Status --------------------------------------------------------------------------------------

/** State of `Grid.Status` (none of its own). */
export type GridStatusState = Record<string, never>;

/**
 * Props of `Grid.Status`.
 *
 * @see https://ui.funstack.work/components/grid
 */
export interface GridStatusProps extends Omit<
  ComponentPropsWithRef<"tr">,
  "className" | "style" | "children"
> {
  /**
   * How many columns the loading cell spans: the number of columns of the table. Required: the
   * server cannot count them.
   */
  colSpan: number;
  /** Class name of the row, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, GridStatusState>;
  /** Inline style of the row, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, GridStatusState>;
  /** The loading text, rendered in the row's one cell. */
  children?: StateValue<ReactNode, GridStatusState>;
  /** Replace the default `<tr>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"tr">, GridStatusState>;
}

/**
 * A loading row, the Suspense fallback inside a `Grid.Body`
 * (`<Suspense fallback={<Grid.Status colSpan={3}>Loading…</Grid.Status>}>`): `<tr>` with one
 * `<td colspan>`, so the HTML stays a valid table (design/components/grid.md 8). While it is
 * mounted the Table is `aria-busy` and `Grid.Empty` stays hidden. Props other than `colSpan`
 * go on the `<tr>`. Owned keys: `data-fsui-status` (the marker of the server-rendering scan,
 * collection.md 17.9).
 *
 * @see https://ui.funstack.work/components/grid
 */
export function GridStatus({
  colSpan,
  className,
  style,
  children,
  render,
  ...rest
}: GridStatusProps) {
  useGridStatic("Grid.Status");
  const section = use(GridSectionContext);
  useDevWarning(
    section === null || section.section !== "body",
    isDev &&
      "Grid.Status: rendered outside a Grid.Body. It is the Suspense fallback of a Body's rows.",
  );
  const register = section?.registerStatus;
  useLayoutEffect(() => register?.(), [register]);
  const cell = <td colSpan={colSpan}>{resolveChildren(children)}</td>;
  return useRender<ComponentPropsWithRef<"tr">, GridStatusState>({
    defaultElement: "tr",
    render,
    state: NO_STATE,
    className,
    style,
    children: cell,
    props: rest,
    libraryProps: { [STATUS_ROW_ATTRIBUTE]: "" } satisfies DataAttributes,
  });
}

GridStatus.displayName = "GridStatus";

function resolveChildren(children: StateValue<ReactNode, GridStatusState> | undefined): ReactNode {
  return typeof children === "function" ? children(NO_STATE) : children;
}

// --- Empty ---------------------------------------------------------------------------------------

/** State of `Grid.Empty`. */
export interface GridEmptyState {
  /** No body Row is mounted and nothing is loading (always `true` while it renders). */
  readonly empty: boolean;
}

/**
 * Props of `Grid.Empty`.
 *
 * @see https://ui.funstack.work/components/grid
 */
export interface GridEmptyProps extends Omit<
  ComponentPropsWithRef<"div">,
  "id" | "className" | "style" | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, GridEmptyState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, GridEmptyState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, GridEmptyState>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, GridEmptyState>;
}

/**
 * "No rows": renders a `<div>` with its children only when **no body Row is mounted and none is
 * loading** (no `Grid.Status` mounted); nothing otherwise (design/components/grid.md 1, 8). Place
 * it **after the Table**, inside the Root; the header stays visible. While it renders it
 * describes the Table (`aria-describedby`). Owned key: `id`.
 *
 * @see https://ui.funstack.work/components/grid
 */
export function GridEmpty({ className, style, children, render, ...rest }: GridEmptyProps) {
  const { ids, registerEmpty, store } = useGridStatic("Grid.Empty");
  const empty = useCollectionStore(store, (s) => s.empty);
  useDevWarning(
    use(GridSectionContext) !== null,
    isDev && "Grid.Empty: rendered inside the Grid.Table. Place Empty after the Table.",
  );
  useLayoutEffect(registerEmpty, [registerEmpty]);
  const state: GridEmptyState = { empty };
  const element = useRender<ComponentPropsWithRef<"div">, GridEmptyState>({
    defaultElement: "div",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps: { id: ids.empty },
  });
  return empty ? element : null;
}

GridEmpty.displayName = "GridEmpty";
