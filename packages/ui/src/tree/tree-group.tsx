"use client";
import { memo, use, useLayoutEffect, useMemo } from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode, ViewTransitionClass } from "react";
import { KeptContent } from "../internal/action/kept-content.js";
import { STATUS_ROW_ATTRIBUTE } from "../internal/collection/use-collection-registry.js";
import {
  useCollectionStore,
  useStateChildren,
} from "../internal/collection/use-collection-store.js";
import type { DataAttributes } from "../internal/render-element.js";
import { useTransitionBoundary } from "../internal/transition-boundary.js";
import { instanceTransitionType } from "../internal/transition-types.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useDevWarning } from "../internal/use-dev-warning.js";
import { useRegisterCount } from "../internal/use-register-count.js";
import { useRender } from "../internal/use-render.js";
import {
  TreeContainerContext,
  TreeItemContext,
  useTreeShown,
  useTreeStatic,
} from "./tree-context.js";
import type { TreeContainerContextValue } from "./tree-context.js";

const isDev = process.env.NODE_ENV !== "production";

// --- Group ---------------------------------------------------------------------------------------

/**
 * State of `Tree.Group`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface TreeGroupState {
  /** The branch is shown open (deferred committed). `false` only while `keepMounted` hides it. */
  readonly open: boolean;
}

/**
 * Props of `Tree.Group`.
 *
 * @see https://ui.funstack.work/components/tree
 */
export interface TreeGroupProps extends Omit<
  ComponentPropsWithRef<"div">,
  "role" | "aria-busy" | "className" | "style" | "children"
> {
  /**
   * `true`: a closed branch's children stay rendered inside `<Activity mode="hidden">`: their
   * state survives, React pre-renders them at low priority (which starts their data loading), and
   * they are not items until shown (conventions 3.7). `false`: not rendered while closed.
   *
   * @defaultValue `false`
   */
  keepMounted?: boolean;
  /**
   * Wraps the Group in a `<ViewTransition>` (conventions 5.2). A string animates this branch's own
   * opens and closes: the Group's enter and exit, in the commit that shows or hides it. Without
   * the prop no boundary is rendered.
   */
  transition?: ViewTransitionClass;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, TreeGroupState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, TreeGroupState>;
  /**
   * The child Items, under your own `<Suspense>` (with a `Tree.Status` fallback) for children that
   * load.
   */
  children?: StateValue<ReactNode, TreeGroupState>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, TreeGroupState>;
}

/**
 * The children of a branch: `<div role="group">`, a sibling after the branch's `Tree.Row`
 * (design/components/tree.md 1). It renders from the **shown** open state (the deferred
 * committed one, conventions 3.2), so children that suspend keep the branch looking closed under
 * the Row's `data-pending` instead of a fallback; a `<Suspense>` with a `Tree.Status` inside opens
 * it at once, `aria-busy`. Renders nothing while the branch is closed (`keepMounted`: a hidden
 * `<Activity>`), and nothing in an Item without `branch`.
 *
 * Owned keys (conventions 1.2): `role`, `aria-busy` (a `Tree.Status` is mounted directly in it).
 *
 * @see https://ui.funstack.work/components/tree
 */
export function TreeGroup(props: TreeGroupProps) {
  const item = use(TreeItemContext);
  if (item === null) throw new Error("Tree.Group must be rendered inside a Tree.Item.");
  const { rootId } = useTreeStatic("Tree.Group");
  const shownSet = useTreeShown("Tree.Group");
  useDevWarning(
    !item.branch,
    isDev &&
      "Tree.Group: rendered in a Tree.Item without `branch`; it renders nothing. Mark the Item " +
        "as a branch.",
  );
  if (!item.branch) return null;
  const shown = shownSet.has(item.value);
  if (props.keepMounted !== true) {
    return shown ? <GroupView props={props} value={item.value} rootId={rootId} shown /> : null;
  }
  // The mode changes with the deferred open set only, in the commit that adopts it, so a nested
  // `<ViewTransition>` gets enter / exit (conventions 3.7, 5.5).
  return (
    <KeptContent visible={shown}>
      <GroupView props={props} value={item.value} rootId={rootId} shown={shown} />
    </KeptContent>
  );
}

TreeGroup.displayName = "TreeGroup";

interface GroupViewProps {
  readonly props: TreeGroupProps;
  readonly value: string;
  readonly rootId: string;
  readonly shown: boolean;
}

/** Memoized: an open or a selection elsewhere does not render this Group's element again. */
const GroupView = memo(function GroupView({ props, value, rootId, shown }: GroupViewProps) {
  const {
    keepMounted: _keepMounted,
    transition,
    className,
    style,
    children,
    render,
    ...rest
  } = props;
  const { registerStatus: registerWithRegistry } = useTreeStatic("Tree.Group");
  // A Status in this Group marks this Group busy only (tree.md 2, collection.md 17.8).
  const { count: statusCount, register: registerOwnStatus } = useRegisterCount();
  const container = useMemo<TreeContainerContextValue>(
    () => ({
      registerStatus: () => {
        const own = registerOwnStatus();
        const registered = registerWithRegistry();
        return () => {
          registered();
          own();
        };
      },
    }),
    [registerOwnStatus, registerWithRegistry],
  );
  const state: TreeGroupState = { open: shown };
  // Called again only when the state changed (collection.md 17.11 rule 6).
  const content = useStateChildren(children, state);
  const element = useRender<ComponentPropsWithRef<"div">, TreeGroupState>({
    defaultElement: "div",
    render,
    state,
    className,
    style,
    children: <TreeContainerContext value={container}>{content}</TreeContainerContext>,
    props: rest,
    libraryProps: { role: "group", "aria-busy": statusCount > 0 ? true : undefined },
  });
  return useTransitionBoundary(
    "Tree.Group",
    transition,
    instanceTransitionType(rootId, value),
    element,
    shown,
  );
});

// --- Status --------------------------------------------------------------------------------------

/** State of `Tree.Status`: empty (the part has no state of its own). */
export type TreeStatusState = Record<string, never>;
const EMPTY: Record<string, never> = {};

/**
 * Props of `Tree.Status`.
 *
 * @see https://ui.funstack.work/components/tree
 */
export interface TreeStatusProps extends Omit<
  ComponentPropsWithRef<"div">,
  "role" | "className" | "style" | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, TreeStatusState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, TreeStatusState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, TreeStatusState>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, TreeStatusState>;
}

/**
 * A loading row: the Suspense fallback inside the List or a Group
 * (`<Suspense fallback={<Tree.Status>Loading…</Tree.Status>}>`). There it is `<div role="none">`
 * and marks **that container** `aria-busy` (design/components/tree.md 2); `Empty` stays hidden,
 * and focus that arrives on an empty List waits there until items are mounted. Rendered outside
 * the List it is a plain hint, `<div role="status">`. Owned keys: `role`, `data-fsui-status`
 * (inside the List: the marker of the 17.9 scan).
 *
 * @see https://ui.funstack.work/components/tree
 */
export function TreeStatus({ className, style, children, render, ...rest }: TreeStatusProps) {
  useTreeStatic("Tree.Status");
  const container = use(TreeContainerContext);
  useLayoutEffect(() => container?.registerStatus(), [container]);
  return useRender<ComponentPropsWithRef<"div">, TreeStatusState>({
    defaultElement: "div",
    render,
    state: EMPTY,
    className,
    style,
    children,
    props: rest,
    libraryProps: {
      role: container === null ? "status" : "none",
      [STATUS_ROW_ATTRIBUTE]: container === null ? undefined : "",
    } satisfies ComponentPropsWithRef<"div"> & DataAttributes,
  });
}

TreeStatus.displayName = "TreeStatus";

// --- Empty ---------------------------------------------------------------------------------------

/** State of `Tree.Empty`. */
export interface TreeEmptyState {
  /** No item is mounted and nothing is loading (always `true` while it renders). */
  readonly empty: boolean;
}

/**
 * Props of `Tree.Empty`.
 *
 * @see https://ui.funstack.work/components/tree
 */
export interface TreeEmptyProps extends Omit<
  ComponentPropsWithRef<"div">,
  "id" | "className" | "style" | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, TreeEmptyState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, TreeEmptyState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, TreeEmptyState>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, TreeEmptyState>;
}

/**
 * "Nothing here": renders a `<div>` with its children only when **no item is mounted and none
 * is loading** (no `Tree.Status` mounted); nothing otherwise (design/components/tree.md 1). Place
 * it **after the List**: a tree owns only items and groups (a development warning inside the
 * List). While it renders it describes the List (`aria-describedby`). Owned key: `id`.
 *
 * @see https://ui.funstack.work/components/tree
 */
export function TreeEmpty({ className, style, children, render, ...rest }: TreeEmptyProps) {
  const { ids, registerEmpty, store } = useTreeStatic("Tree.Empty");
  const empty = useCollectionStore(store, (s) => s.empty);
  useDevWarning(
    use(TreeContainerContext) !== null,
    isDev &&
      "Tree.Empty: rendered inside the Tree.List. A tree owns only items and groups; place " +
        "Empty after the List.",
  );
  useLayoutEffect(registerEmpty, [registerEmpty]);
  const state: TreeEmptyState = { empty };
  const element = useRender<ComponentPropsWithRef<"div">, TreeEmptyState>({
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

TreeEmpty.displayName = "TreeEmpty";
