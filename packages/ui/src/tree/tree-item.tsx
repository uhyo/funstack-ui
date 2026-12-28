"use client";
import { memo, use, useCallback, useLayoutEffect, useMemo, useRef } from "react";
import type { ComponentPropsWithRef, CSSProperties, MouseEvent, ReactNode } from "react";
import { optionId } from "../internal/collection/use-collection-registry.js";
import { dataAttr } from "../internal/data-attr.js";
import { cancelItemClick, isFromPopup } from "../internal/popup-boundary.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useDevWarning } from "../internal/use-dev-warning.js";
import { useElementCheck } from "../internal/use-element-check.js";
import { availability, useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import {
  TreeContainerContext,
  TreeItemContext,
  TreeRowContext,
  useTreeItemState,
  useTreeShown,
  useTreeStatic,
} from "./tree-context.js";
import type {
  TreeSnapshot,
  TreeItemContextValue,
  TreeItemEntry,
  TreeRowContextValue,
  TreeSelectionMode,
  TreeStaticContextValue,
} from "./tree-context.js";
import { isLinkRow } from "./tree-keyboard.js";

const isDev = process.env.NODE_ENV !== "production";

// --- Item ----------------------------------------------------------------------------------------

/**
 * State of `Tree.Item`, passed to the function forms of `className`, `style`, `children` and
 * `render`. Static: it comes from the Item's props and its place in the tree, never from the open
 * set or the selection (those are the Row's).
 */
export interface TreeItemState<V extends string = string> {
  /** The Item's `value` prop. */
  readonly value: V;
  /** 1-based depth: 1 at the top level. */
  readonly level: number;
  /** The `branch` prop. */
  readonly branch: boolean;
  /** The Item's `disabled` prop. */
  readonly disabled: boolean;
}

/**
 * Props of `Tree.Item`.
 *
 * @see https://ui.funstack.work/components/tree
 */
export interface TreeItemProps<V extends string = string> extends Omit<
  ComponentPropsWithRef<"div">,
  "role" | "className" | "style" | "children"
> {
  /** The value this item stands for. Unique within the Tree; also its Row's id fragment. */
  value: V;
  /**
   * This item has, or may have, children: its Row renders `aria-expanded` and its `Tree.Group`
   * renders them. A closed or not yet loaded branch has no children to detect, so this is a prop.
   *
   * @defaultValue `false`
   */
  branch?: boolean;
  /**
   * The item's text for typeahead. Renders nothing.
   *
   * @defaultValue the Row's text without `aria-hidden` content (the Indicator), at that moment
   */
  label?: string;
  /**
   * The user can neither open, close nor select this item; its Row stays reachable with the keys
   * (`aria-disabled`). An open disabled branch stays open, so its children stay reachable.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, TreeItemState<V>>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, TreeItemState<V>>;
  /** The `Tree.Row`, and for a branch the `Tree.Group`. */
  children?: StateValue<ReactNode, TreeItemState<V>>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, TreeItemState<V>>;
}

/**
 * One node of the tree: `<div role="none">` holding its `Tree.Row` (the `treeitem`) and, for a
 * `branch`, its `Tree.Group` (design/components/tree.md 1). It provides its value and level to
 * the parts inside it, so the Items in its Group are one level deeper and name it as their parent
 * (design/collection.md 17.2 rule 5): `aria-level` is in the server HTML. It does not re-render
 * when the open set or the selection changes.
 *
 * Owned key (conventions 1.2): `role`.
 *
 * @see https://ui.funstack.work/components/tree
 */
const OPENING = 1;
const SELECTED = 2;
const SELECTING = 4;
const DISABLED = 8;

/** A Row's item state, packed into one primitive (collection.md 17.11 rule 4). */
function rowState(s: TreeSnapshot, value: string): number {
  const selected = s.selected.has(value);
  return (
    (s.open.has(value) ? OPENING : 0) |
    (selected ? SELECTED : 0) |
    (s.selectionPending && selected !== s.committed.has(value) ? SELECTING : 0) |
    (s.disabled ? DISABLED : 0)
  );
}

const isOpen = (s: TreeSnapshot, value: string): boolean => s.open.has(value);

export function TreeItem<V extends {} = string>(props: TreeItemProps<V & string>): ReactNode;
export function TreeItem(props: TreeItemProps) {
  useTreeStatic("Tree.Item");
  const parentItem = use(TreeItemContext);
  const container = use(TreeContainerContext);
  useDevWarning(
    container === null,
    isDev && "Tree.Item: rendered outside a Tree.List. Items belong in the tree (or in a Group).",
  );
  const {
    value,
    branch = false,
    label,
    disabled = false,
    className,
    style,
    children,
    render,
    ...rest
  } = props;
  const level = parentItem === null ? 1 : parentItem.level + 1;
  const parent = parentItem === null ? null : parentItem.value;
  const item = useMemo<TreeItemContextValue>(
    () => ({ value, level, parent, branch, disabled, label }),
    [value, level, parent, branch, disabled, label],
  );
  const state: TreeItemState = { value, level, branch, disabled };
  const element = useRender<ComponentPropsWithRef<"div">, TreeItemState>({
    defaultElement: "div",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps: { role: "none" },
  });
  return <TreeItemContext value={item}>{element}</TreeItemContext>;
}

TreeItem.displayName = "TreeItem";

// --- Row -----------------------------------------------------------------------------------------

/**
 * State of `Tree.Row`, passed to the function forms of `className`, `style`, `children` and
 * `render`. There is no `active`: the focused Row matches `:focus-visible`
 * (design/collection.md 17.4).
 */
export interface TreeRowState {
  /** The Item's `value`. */
  readonly value: string;
  /** 1-based depth (`aria-level`): indent a full-width row with it. */
  readonly level: number;
  /** The Item's `branch`. */
  readonly branch: boolean;
  /** Optimistic: the branch is open (`data-open`). `false` on a leaf. */
  readonly open: boolean;
  /** Optimistic: the item is selected (`data-selected`). `false` with no selection. */
  readonly selected: boolean;
  /** Its open or its selection is on its way (`data-pending`). */
  readonly pending: boolean;
  /** The Item's `disabled`, or the Root's. */
  readonly disabled: boolean;
}

/**
 * Props of `Tree.Row`.
 *
 * @see https://ui.funstack.work/components/tree
 */
export interface TreeRowProps extends Omit<
  ComponentPropsWithRef<"div">,
  | "id"
  | "role"
  | "tabIndex"
  | "aria-level"
  | "aria-expanded"
  | "aria-selected"
  | "aria-disabled"
  | "onClick"
  | "onMouseDown"
  | "className"
  | "style"
  | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, TreeRowState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, TreeRowState>;
  /**
   * Non-interactive content (and a `Tree.Indicator`), rendered from optimistic state; must not
   * suspend.
   */
  children?: StateValue<ReactNode, TreeRowState>;
  /**
   * Replace the default `<div>` (element form) or take over rendering (function form). A link
   * (`<a href>`, a router's link) makes a navigation tree's Row: the browser follows it and the
   * library neither opens nor picks (tree.md 7).
   */
  render?: RenderProp<ComponentPropsWithRef<"div">, TreeRowState>;
}

/**
 * The focusable element of an item and its name: `<div role="treeitem" tabindex="-1">` with
 * `aria-level`, `aria-expanded` on a branch (the shown Group: `"true"` when there is something to
 * walk into) and `aria-selected` when selection is on (design/components/tree.md 1, 6). A click,
 * Space or Enter is the row's own action: with `selectionMode="none"` it opens or closes a
 * branch; with selection on it picks the item (tree.md 5). `data-open` and `data-selected` flip
 * at once; `data-pending` shows until the change has committed and the Group is shown.
 *
 * Owned keys (conventions 1.2): `id` (derived from the Item's `value`), `role`, `tabIndex`
 * (`-1`), `aria-level`, `aria-expanded`, `aria-selected`, `aria-disabled`, `onClick`,
 * `onMouseDown`, `data-open`, `data-selected`, `data-pending`, `data-disabled`.
 *
 * @see https://ui.funstack.work/components/tree
 */
export function TreeRow(props: TreeRowProps) {
  const item = use(TreeItemContext);
  if (item === null) throw new Error("Tree.Row must be rendered inside a Tree.Item.");
  const statics = useTreeStatic("Tree.Row");
  const { value, branch } = item;
  // The Row subscribes to its own state in the Root's store (collection.md 17.8, 17.11): a pick
  // or an open renders the Rows whose answer changed. `aria-expanded` follows the shown set, a
  // context that changes in the open action's transition only (tree.md 8): every Row's outer
  // part reads it then, and the memoized view below renders again only where it changed.
  const shown = useTreeShown("Tree.Row").has(value);
  const bits = useTreeItemState(statics, rowState, value);
  const opening = (bits & OPENING) !== 0;
  const selected = (bits & SELECTED) !== 0;
  const selecting = (bits & SELECTING) !== 0;
  const rootDisabled = (bits & DISABLED) !== 0;
  // Pending while the optimistic open set and the shown one differ (tree.md 3), or the selection
  // is on its way (collection.md 17.6 rule 7). The shown side is the context's, so the Row stops
  // being pending in the commit that shows its Group, inside the open's view transition.
  const pending = opening !== shown || selecting;
  return (
    <RowView
      props={props}
      item={item}
      open={branch && opening}
      shown={branch && shown}
      selected={selected}
      pending={pending}
      rootDisabled={rootDisabled}
      statics={statics}
    />
  );
}

TreeRow.displayName = "TreeRow";

interface RowViewProps {
  readonly props: TreeRowProps;
  readonly item: TreeItemContextValue;
  readonly open: boolean;
  readonly shown: boolean;
  readonly selected: boolean;
  readonly pending: boolean;
  readonly rootDisabled: boolean;
  readonly statics: TreeStaticContextValue;
}

const linkWithSelection = (selectionMode: TreeSelectionMode) =>
  isDev &&
  ((element: HTMLElement) =>
    selectionMode !== "none" && isLinkRow(element)
      ? "Tree.Row: a link Row in a Tree with selection on. A link Row is for " +
        'selectionMode="none" (a navigation tree): its click follows the link and picks nothing.'
      : null);

const RowView = memo(function RowView({
  props,
  item,
  open,
  shown,
  selected,
  pending,
  rootDisabled,
  statics,
}: RowViewProps): ReactNode {
  const { className, style, children, render, ...rest } = props;
  const { value, level, parent, branch, label } = item;
  const { selectionMode, ids, registerItem, events } = statics;
  // The Item's `disabled`, its `render` element's, an outer part's (conventions 3.6.2), or the Root.
  const avail = availability(rest, render, { disabled: item.disabled });
  const ownDisabled = avail.disabled;
  const disabled = ownDisabled || rootDisabled;

  const elementRef = useRef<HTMLElement | null>(null);
  const entryRef = useRef<TreeItemEntry | null>(null);
  const checkLink = useElementCheck<HTMLElement>(linkWithSelection(selectionMode), [selectionMode]);
  const ref = useCallback(
    (element: HTMLElement) => {
      elementRef.current = element;
      checkLink?.(element);
      return () => {
        if (elementRef.current === element) elementRef.current = null;
      };
    },
    [checkLink],
  );

  // Registration (collection.md 17.3): once per element and value, so a changed `label`,
  // `disabled` or `branch` of the focused item is not a removal (17.5). Updated in place.
  useLayoutEffect(() => {
    const element = elementRef.current;
    if (element === null) return;
    const entry: TreeItemEntry = { element, label, disabled: ownDisabled, parent, branch };
    entryRef.current = entry;
    const unregister = registerItem(value, entry);
    return () => {
      unregister();
      if (entryRef.current === entry) entryRef.current = null;
    };
    // `label`, `disabled`, `parent` and `branch` are written below without a new registration.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [registerItem, value]);
  useLayoutEffect(() => {
    const entry = entryRef.current;
    if (entry === null) return;
    entry.label = label;
    entry.disabled = ownDisabled;
    entry.parent = parent;
    entry.branch = branch;
  }, [label, ownDisabled, parent, branch]);

  const rowContext = useMemo<TreeRowContextValue>(
    () => ({ value, branch, toggle: (event) => events.toggle(value, event) }),
    [branch, events, value],
  );

  const state: TreeRowState = { value, level, branch, open, selected, pending, disabled };
  const libraryProps: ComponentPropsWithRef<"div"> & DataAttributes = {
    id: optionId(ids.itemPrefix, value),
    role: "treeitem",
    tabIndex: -1,
    "aria-level": level,
    // The shown Group, not the optimistic value (tree.md 3).
    "aria-expanded": branch ? shown : undefined,
    "aria-selected": selectionMode === "none" ? undefined : selected,
    "aria-disabled": disabled ? true : undefined,
    onClick: (event: MouseEvent<HTMLDivElement>) => {
      if (event.defaultPrevented || isFromPopup(event.currentTarget, event.nativeEvent)) return;
      events.rowClick(value, event.nativeEvent, event.currentTarget);
    },
    onMouseDown: (event: MouseEvent<HTMLDivElement>) => {
      if (isFromPopup(event.currentTarget, event.nativeEvent)) return;
      events.rowMouseDown(value, event.nativeEvent, event.currentTarget);
    },
    "data-open": dataAttr(open),
    "data-selected": dataAttr(selected),
    "data-pending": dataAttr(pending),
    "data-disabled": dataAttr(disabled),
  };

  const element = useRender<ComponentPropsWithRef<"div">, TreeRowState>({
    defaultElement: "div",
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
  return <TreeRowContext value={rowContext}>{element}</TreeRowContext>;
});

// --- Indicator -----------------------------------------------------------------------------------

/**
 * State of `Tree.Indicator`, passed to the function forms of `className`, `style`, `children`
 * and `render`.
 */
export interface TreeIndicatorState {
  /** Optimistic: the branch is open (`data-open`). `false` on a leaf. */
  readonly open: boolean;
  /** The Item's `branch`: `false` renders an element with no behaviour, so rows line up. */
  readonly branch: boolean;
}

/**
 * Props of `Tree.Indicator`.
 *
 * @see https://ui.funstack.work/components/tree
 */
export interface TreeIndicatorProps extends Omit<
  ComponentPropsWithRef<"span">,
  "aria-hidden" | "onClick" | "className" | "style" | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, TreeIndicatorState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, TreeIndicatorState>;
  /** The chevron, or a function of the part's state. */
  children?: StateValue<ReactNode, TreeIndicatorState>;
  /** Replace the default `<span>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"span">, TreeIndicatorState>;
}

/**
 * A branch's chevron inside its `Tree.Row`: `<span aria-hidden="true">` with `data-open`
 * (optimistic). A press on it opens or closes the branch and does nothing else: it never picks
 * and, in a link Row, the link is not followed (design/components/tree.md 1, 5). On a leaf it
 * renders the same element with no behaviour, so rows line up. Hidden from assistive technology:
 * the Row's `aria-expanded` says the same and the keyboard has the arrow keys.
 *
 * Owned keys (conventions 1.2): `aria-hidden`, `onClick`, `data-open`.
 *
 * @see https://ui.funstack.work/components/tree
 */
export function TreeIndicator({ className, style, children, render, ...rest }: TreeIndicatorProps) {
  const row = use(TreeRowContext);
  if (row === null) throw new Error("Tree.Indicator must be rendered inside a Tree.Row.");
  // Subscribes itself (collection.md 17.11 rule 7): the Row provides only static facts.
  const statics = useTreeStatic("Tree.Indicator");
  const open = useTreeItemState(statics, isOpen, row.value) && row.branch;
  const state: TreeIndicatorState = { open, branch: row.branch };
  const libraryProps: ComponentPropsWithRef<"span"> & DataAttributes = {
    "aria-hidden": true,
    onClick: (event: MouseEvent<HTMLSpanElement>) => {
      if (event.defaultPrevented || !row.branch) return;
      // The Row's own action and a link Row's navigation do not follow (tree.md 5, 7).
      event.preventDefault();
      row.toggle(event.nativeEvent);
    },
    "data-open": dataAttr(open),
  };
  return useRender<ComponentPropsWithRef<"span">, TreeIndicatorState>({
    defaultElement: "span",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps,
  });
}

TreeIndicator.displayName = "TreeIndicator";
