"use client";
import { useCallback, useId, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { createActionDetails } from "../internal/action/action-details.js";
import { useControllableAction } from "../internal/action/use-controllable-action.js";
import { useMultipleSelection } from "../internal/action/use-multiple-selection.js";
import { anchorAt, rangeGesture, selectAllPatch } from "../internal/collection/range-selection.js";
import type { RangeAnchor } from "../internal/collection/range-selection.js";
import { treeRemovalCandidates } from "../internal/collection/tree-navigation.js";
import {
  STATUS_ROW_SELECTOR,
  useCollectionRegistry,
  useRegistrySettled,
} from "../internal/collection/use-collection-registry.js";
import type { ServerContentSelectors } from "../internal/collection/use-collection-registry.js";
import {
  useCollectionStoreMirror,
  useSettled,
  useSettling,
} from "../internal/collection/use-collection-store.js";
import { useRealFocus } from "../internal/collection/use-real-focus.js";
import { instanceTransitionType, transitionTypes } from "../internal/transition-types.js";
import { createTypeaheadBuffer } from "../internal/typeahead.js";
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
import { useValueSet } from "../internal/use-value-set.js";
import { applyPatch, EMPTY_SET, toSet } from "../internal/value-set.js";
import type { SetPatch, ValueSet } from "../internal/value-set.js";
import { TreeShownContext, TreeSnapshotContext, TreeStaticContext } from "./tree-context.js";
import type {
  TreeItemEntry,
  TreeSelectionMode,
  TreeSnapshot,
  TreeStaticContextValue,
  TreeStoreState,
} from "./tree-context.js";
import { createTreeKeyDown, isLinkRow } from "./tree-keyboard.js";

const isDev = process.env.NODE_ENV !== "production";

/** Details passed as the second argument of `Tree.Root`'s `openChangeAction`. */
export interface TreeOpenChangeDetails<V extends string = string> extends ActionDetails {
  /** `"activate"`: the Indicator, the row's own action, an arrow key or `*` (`details.event`). */
  readonly reason: ChangeReason;
  /** Branches this dispatch opened: one, or the siblings `*` opened, in document order. */
  readonly added: readonly V[];
  /** Branches this dispatch closed. */
  readonly removed: readonly V[];
}

/** Details passed as the second argument of `Tree.Root selectionMode="single"`'s `valueChangeAction`. */
export interface TreeValueChangeDetails extends ActionDetails {
  /** `"activate"`: a pick (`details.event` is the `keydown` or `click`). */
  readonly reason: ChangeReason;
}

/** Details passed as the second argument of `Tree.Root selectionMode="multiple"`'s `valueChangeAction`. */
export interface TreeMultipleValueChangeDetails<
  V extends string = string,
> extends TreeValueChangeDetails {
  /** Values this dispatch added: one for a toggle, in document order for a range or select-all. */
  readonly added: readonly V[];
  /** Values this dispatch removed, in value order. */
  readonly removed: readonly V[];
}

/** State of `Tree.Root`, passed to the function form of `children`. */
export interface TreeRootState<V extends string = string, Value = undefined> {
  /** Optimistic open branches, in the order they opened. Content rendered from it must not suspend. */
  readonly open: readonly V[];
  /** Optimistic selection; `undefined` with `selectionMode="none"`. */
  readonly value: Value;
  /** An open or value action is in flight, or a Group's content is on its way. */
  readonly pending: boolean;
  /** The Root's `disabled` prop. */
  readonly disabled: boolean;
}

/**
 * The props of `Tree.Root` in every selection mode.
 *
 * @see https://ui.funstack.work/components/tree
 */
export interface TreeRootBaseProps<V extends string = string> {
  /** Controlled open branches. `undefined`: uncontrolled. Duplicates are ignored. */
  open?: readonly V[];
  /**
   * Initial open branches in uncontrolled mode.
   *
   * @defaultValue `[]`
   */
  defaultOpen?: readonly V[];
  /**
   * Runs inside the Root's transition when the user opens or closes branches. `next` is the whole
   * intended open set; `details.added` / `details.removed` say what this dispatch changed.
   * Awaited; a rejection rolls this change back. May be a Server Function. Persist the diff, not
   * `next`.
   */
  openChangeAction?: ChangeAction<InferredValue<V>[], TreeOpenChangeDetails<InferredValue<V>>>;
  /**
   * Wrap from the last item to the first and back with ArrowDown / ArrowUp.
   *
   * @defaultValue `false`
   */
  loop?: boolean;
  /**
   * Nothing dispatches (no open, no close, no pick); the items stay reachable with the keys.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
}

/**
 * Props of `Tree.Root` with no selection (the default): a navigation tree. Rows render no
 * `aria-selected`; the row's own action opens or closes a branch.
 *
 * @see https://ui.funstack.work/components/tree
 */
export interface TreeRootNoneProps<V extends string = string> extends TreeRootBaseProps<V> {
  /**
   * `"none"` (the default), `"single"` or `"multiple"`. Fixed at mount.
   *
   * @defaultValue `"none"`
   */
  selectionMode?: "none";
  value?: never;
  defaultValue?: never;
  valueChangeAction?: never;
  /** The parts, or a function of the Root's state. */
  children?: StateValue<ReactNode, TreeRootState<InferredValue<V>, undefined>>;
}

/**
 * Props of `Tree.Root selectionMode="single"`: one selected item or none, `V | null`. A click,
 * Space or Enter on a Row selects it.
 *
 * @see https://ui.funstack.work/components/tree
 */
export interface TreeRootSingleProps<V extends string = string> extends TreeRootBaseProps<V> {
  /** One selected item. Fixed at mount. */
  selectionMode: "single";
  /** Controlled selection. `null`: nothing selected. `undefined`: uncontrolled. */
  value?: V | null;
  /**
   * Initial selection in uncontrolled mode.
   *
   * @defaultValue `null`
   */
  defaultValue?: V | null;
  /**
   * Runs inside the Root's transition when the user picks an item that is not selected. Awaited;
   * a rejection rolls the selection back. May be a Server Function.
   */
  valueChangeAction?: ChangeAction<InferredValue<V> | null, TreeValueChangeDetails>;
  /** The parts, or a function of the Root's state. */
  children?: StateValue<ReactNode, TreeRootState<InferredValue<V>, InferredValue<V> | null>>;
}

/**
 * Props of `Tree.Root selectionMode="multiple"`: the selection is a list of values in pick order.
 * A click, Space or Enter toggles an item; Shift+arrow, Shift+click, Shift+Space and Ctrl+A /
 * Meta+A extend, across levels.
 *
 * @see https://ui.funstack.work/components/tree
 */
export interface TreeRootMultipleProps<V extends string = string> extends TreeRootBaseProps<V> {
  /** The selection is a list of values. Fixed at mount. */
  selectionMode: "multiple";
  /** Controlled selection. `[]`: nothing selected. `undefined`: uncontrolled. Duplicates are ignored. */
  value?: readonly V[];
  /**
   * Initial selection in uncontrolled mode.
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
    TreeMultipleValueChangeDetails<InferredValue<V>>
  >;
  /** The parts, or a function of the Root's state. */
  children?: StateValue<ReactNode, TreeRootState<InferredValue<V>, readonly InferredValue<V>[]>>;
}

/**
 * Props of `Tree.Root`, discriminated on `selectionMode`.
 *
 * @see https://ui.funstack.work/components/tree
 */
export type TreeRootProps<V extends string = string> =
  | TreeRootNoneProps<V>
  | TreeRootSingleProps<V>
  | TreeRootMultipleProps<V>;

/** Every mode's props as the implementation reads them. */
type InternalProps = Omit<TreeRootBaseProps, "openChangeAction"> & {
  selectionMode?: TreeSelectionMode;
  openChangeAction?: ChangeAction<string[], TreeOpenChangeDetails>;
  value?: string | null | readonly string[];
  defaultValue?: string | null | readonly string[];
  valueChangeAction?: (next: never, details: never) => unknown;
  children?: StateValue<ReactNode, TreeRootState<string, never>>;
};

/** The focused element of the event's document. */
function activeElementOf(event: Event): Element | null {
  const target = event.target;
  return target instanceof Node ? (target.ownerDocument?.activeElement ?? null) : null;
}

/** A Tree's Rows and its `Status` rows inside the List (collection.md 17.9). */
const TREE_SERVER_CONTENT: ServerContentSelectors = {
  item: '[role="treeitem"]',
  status: STATUS_ROW_SELECTOR,
};

const SINGLE_TYPES = ["fsui-tree", "fsui-tree-select"] as const;

/**
 * Owns a tree (design/components/tree.md): the open set (a transition with `useOptimistic`;
 * Rows render the optimistic set, Groups the deferred committed one), the selection by
 * `selectionMode` (none, single, or multiple in pick order), the item registry, the real-focus
 * strategy with the tree's repair order, and the range anchor. Renders no DOM.
 *
 * @see https://ui.funstack.work/components/tree
 */
export function TreeRoot<V extends {} = string>(
  props: TreeRootMultipleProps<V & string>,
): ReactNode;
export function TreeRoot<V extends {} = string>(props: TreeRootSingleProps<V & string>): ReactNode;
export function TreeRoot<V extends {} = string>(props: TreeRootNoneProps<V & string>): ReactNode;
export function TreeRoot<V extends string = string>(props: TreeRootProps<V>): ReactNode;
export function TreeRoot(publicProps: TreeRootProps) {
  const props = publicProps as InternalProps;
  const { loop = false, disabled = false, children } = props;
  const selectionMode = useMountFixed<TreeSelectionMode>(
    props.selectionMode ?? "none",
    isDev &&
      "Tree.Root: `selectionMode` changed after mount. It selects the value type and is read " +
        "once; render a new Root (a different `key`) to switch modes.",
  );
  const single = selectionMode === "single";
  const multiple = selectionMode === "multiple";

  const id = useId();
  const ids = useMemo(
    () => ({
      label: `${id}-label`,
      list: `${id}-list`,
      empty: `${id}-empty`,
      itemPrefix: `${id}-item-`,
    }),
    [id],
  );

  // --- Registry and focus (collection.md 17.3, 17.4, 17.5) -----------------------------------

  const registry = useCollectionRegistry("Tree.Item", "Tree");
  const { settled, observeServerContent } = useRegistrySettled(registry, TREE_SERVER_CONTENT);
  const { present: hasLabel, register: registerLabel } = usePartPresence();
  const { present: hasEmpty, register: registerEmpty } = usePartPresence();
  const empty = settled && registry.itemCount === 0 && registry.statusCount === 0;
  const unsettled = !settled;

  // --- Open set (tree.md 3) --------------------------------------------------------------------

  // The end of an open or value action moves the settled snapshot in its transition
  // (collection.md 17.11).
  const { epoch, settleAfter } = useSettling();
  const controlledOpen = useValueSet(props.open);
  const defaultOpen = useValueSet(props.defaultOpen);
  const openAction = props.openChangeAction;
  const instanceTypeOf = (value: string) => instanceTransitionType(id, value);
  const openState = useControllableAction<ValueSet, TreeOpenChangeDetails>({
    controlled: controlledOpen,
    defaultValue: defaultOpen,
    initialValue: EMPTY_SET,
    action: settleAfter(
      openAction && ((next, details) => openAction([...next], details)),
      controlledOpen !== undefined,
    ),
    consumer: { prop: "openChangeAction", action: openAction },
    // One kind per non-empty side; the branches' instance types for a Group's string
    // `transition` (conventions 5.1, tree.md 9).
    transitionTypes: (_next, _prev, details) => [
      ...transitionTypes("tree"),
      ...(details.added.length > 0 ? ["fsui-tree-open"] : []),
      ...(details.removed.length > 0 ? ["fsui-tree-close"] : []),
      ...details.added.map(instanceTypeOf),
      ...details.removed.map(instanceTypeOf),
    ],
    // A patch re-based on the committed set; also how the uncontrolled commit is folded over the
    // resolved dispatches (conventions 3.3).
    reducer: (prev, _next, details) => applyPatch(prev, details),
    warn: { component: "Tree.Root", prop: "open" },
    log: { component: "Tree", state: "open", value: (next) => [...next] },
  });
  const openOptimistic = openState.optimistic;
  const openShown = openState.deferred;
  const openList = useMemo(() => [...openOptimistic], [openOptimistic]);

  // --- Selection (tree.md 4, collection.md 17.6) -----------------------------------------------

  const singleState = useControllableAction<string | null, TreeValueChangeDetails>({
    controlled: single ? (props.value as string | null | undefined) : undefined,
    defaultValue: single ? (props.defaultValue as string | null | undefined) : undefined,
    initialValue: null,
    action: single
      ? settleAfter(
          props.valueChangeAction as ChangeAction<string | null, TreeValueChangeDetails>,
          props.value !== undefined,
        )
      : undefined,
    consumer: { prop: "valueChangeAction", action: single ? props.valueChangeAction : undefined },
    transitionTypes: () => SINGLE_TYPES,
    warn: { component: "Tree.Root", prop: "value" },
    log: { component: "Tree", state: "value" },
  });
  const multi = useMultipleSelection<Record<never, never>>({
    component: "tree",
    part: "Tree.Root",
    log: { component: "Tree" },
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
    // Not a form control (tree.md 8): no `details.valid`.
    validity: undefined,
  });

  // The selection as sets for the store (collection.md 17.11): Rows select their own answer.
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
  const isSelected = (v: string): boolean => selected.has(v);
  // The entry item (17.4 rule 3) reads the selection when focus arrives.
  const isSelectedRef = useLatest(isSelected);
  const focus = useRealFocus({
    registry,
    isSelected: isSelectedRef,
    repairCandidates: treeRemovalCandidates,
  });

  const selectionPending = multiple ? multi.pending : single && singleState.pending;
  const pending = openState.pending || selectionPending;

  // --- Opening (tree.md 3, 5) --------------------------------------------------------------------

  const entryOf = (value: string): TreeItemEntry | undefined =>
    registry.items.get(value) as TreeItemEntry | undefined;
  /** An enabled branch of an enabled Root (tree.md 3: a disabled item neither opens nor closes). */
  const canToggle = (value: string): boolean => {
    if (disabled) return false;
    const entry = entryOf(value);
    return entry !== undefined && entry.branch && !entry.disabled;
  };
  const changeOpen = (patch: SetPatch, event: Event): void => {
    const added = patch.added.filter((v) => !openOptimistic.has(v));
    const removed = patch.removed.filter((v) => openOptimistic.has(v));
    if (added.length === 0 && removed.length === 0) return;
    openState.dispatch(
      applyPatch(openOptimistic, { added, removed }),
      createActionDetails(event, { reason: "activate" as const, added, removed }),
    );
  };
  const setOpen = (values: readonly string[], open: boolean, event: Event): void => {
    changeOpen(open ? { added: values, removed: [] } : { added: [], removed: values }, event);
  };
  const toggle = (value: string, event: Event): void => {
    if (!canToggle(value)) return;
    setOpen([value], !openOptimistic.has(value), event);
  };

  // --- Picks and ranges (tree.md 4, collection.md 17.6) ----------------------------------------

  /** The range anchor and base (17.6 rule 5). Urgent, never rendered. */
  const anchor = useRef<RangeAnchor | null>(null);
  /** The item that had focus when a Shift+press started, for its click. */
  const pressFocus = useRef<string | null>(null);

  /** A plain pick of an enabled item (17.6 rule 4). */
  const pick = (value: string, event: Event): void => {
    if (disabled) return;
    const entry = entryOf(value);
    if (entry === undefined || entry.disabled) return;
    if (single) {
      // Picking the selected item does nothing: a single selection is not cleared.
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

  /** The row's own action (tree.md 5): open or close in `"none"` mode, else a pick. */
  const activate = (value: string, event: Event): void => {
    if (selectionMode === "none") toggle(value, event);
    else pick(value, event);
  };

  /** A range gesture to `target` (17.6 rule 5), over the sequence across levels (tree.md 4). */
  const range = (target: string, focused: string | null, event: Event): void => {
    if (!multiple || disabled) return;
    const result = rangeGesture(
      registry.ordered(),
      anchor.current,
      focused,
      target,
      multi.optimistic,
    );
    if (result === null) return;
    anchor.current = result.anchor;
    multi.change(result.patch, { reason: "activate" }, event);
  };

  const selectAll = (event: Event): void => {
    if (!multiple || disabled) return;
    multi.change(
      selectAllPatch(registry.ordered(), multi.optimistic),
      { reason: "activate" },
      event,
    );
  };

  const typeahead = useRef(createTypeaheadBuffer());
  // The factory only builds the `keydown` handler: the refs it reads are read when a key is
  // pressed, never during render.
  // oxlint-disable-next-line react/refs
  const keyDown = createTreeKeyDown({
    selectionMode,
    loop,
    registry,
    focus,
    typeahead,
    isOpen: (value) => openOptimistic.has(value),
    canToggle,
    setOpen,
    activate,
    range,
    selectAll,
  });

  const rowClick = (value: string, event: MouseEvent, row: HTMLElement): void => {
    // A link Row: the browser follows the link; the library neither opens nor picks (tree.md 7).
    if (isLinkRow(row)) return;
    if (event.shiftKey && multiple) {
      // The item that had focus when the gesture started (17.6 rule 5): the press moved focus.
      const focused = pressFocus.current ?? focus.itemOf(activeElementOf(event))?.value ?? null;
      pressFocus.current = null;
      range(value, focused, event);
      return;
    }
    pressFocus.current = null;
    activate(value, event);
  };
  const rowMouseDown = (value: string, event: MouseEvent, row: HTMLElement): void => {
    pressFocus.current = null;
    if (!event.shiftKey || event.button !== 0) return;
    // Shift+click on a link opens it in a new window: the browser's.
    if (isLinkRow(row)) return;
    if (multiple) pressFocus.current = focus.itemOf(activeElementOf(event))?.value ?? null;
    // No text selection from the focused item to here; focus moves as a plain press would.
    event.preventDefault();
    registry.items.get(value)?.element.focus({ preventScroll: true });
  };

  // Stable for the memoized Row views (collection.md 17.8); they read the latest handlers.
  const latestEvents = useLatest({ rowClick, rowMouseDown, toggle });
  const events = useMemo<TreeStaticContextValue["events"]>(
    () => ({
      rowClick: (value, event, row) => latestEvents.current.rowClick(value, event, row),
      rowMouseDown: (value, event, row) => latestEvents.current.rowMouseDown(value, event, row),
      toggle: (value, event) => latestEvents.current.toggle(value, event),
    }),
    [latestEvents],
  );

  // The item state in the store, and its settled copy in context (collection.md 17.11 rule 1);
  // both mirrored in the store after each commit, with the registry facts. The shown set is a
  // context of its own.
  const snapshot = useMemo<TreeSnapshot>(
    () => ({
      open: openOptimistic,
      selected,
      committed: selectedCommitted,
      selectionPending,
      pending,
      disabled,
    }),
    [openOptimistic, selected, selectedCommitted, selectionPending, pending, disabled],
  );
  const facts = useMemo(
    () => ({ open: openState.committed, selected: selectedCommitted, disabled }),
    [openState.committed, selectedCommitted, disabled],
  );
  const settledSnapshot = useSettled(snapshot, epoch, facts);
  const store = useCollectionStoreMirror<TreeStoreState>({
    snapshot,
    base: settledSnapshot,
    empty,
    unsettled,
    hasLabel,
    hasEmpty,
  });

  // Stable: the List reads the latest handler.
  const latestKeyDown = useLatest(keyDown);
  const stableKeyDown = useCallback<TreeStaticContextValue["keyDown"]>(
    (event) => latestKeyDown.current(event),
    [latestKeyDown],
  );

  // Only values that never change (17.11 rule 1): the same object for the Root's lifetime.
  const staticContext = useMemo<TreeStaticContextValue>(
    () => ({
      ids,
      rootId: id,
      selectionMode,
      focus,
      registerItem: registry.registerItem as TreeStaticContextValue["registerItem"],
      registerStatus: registry.registerStatus,
      registerLabel,
      registerEmpty,
      observeServerContent,
      store,
      keyDown: stableKeyDown,
      events,
    }),
    [
      ids,
      id,
      selectionMode,
      focus,
      registry.registerItem,
      registry.registerStatus,
      registerLabel,
      registerEmpty,
      observeServerContent,
      store,
      stableKeyDown,
      events,
    ],
  );

  const state: TreeRootState<string, string | null | readonly string[] | undefined> = {
    open: openList,
    value: multiple ? multi.values : single ? singleState.optimistic : undefined,
    pending,
    disabled,
  };

  return (
    <TreeStaticContext value={staticContext}>
      <TreeShownContext value={openShown}>
        <TreeSnapshotContext value={settledSnapshot}>
          {resolveStateValue(children as StateValue<ReactNode, typeof state>, state)}
        </TreeSnapshotContext>
      </TreeShownContext>
    </TreeStaticContext>
  );
}

TreeRoot.displayName = "TreeRoot";
