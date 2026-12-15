"use client";
import { useCallback, useMemo } from "react";
import type { ComponentPropsWithRef, CSSProperties, KeyboardEvent, ReactNode } from "react";
import { dataAttr } from "../internal/data-attr.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useNameWarning } from "../internal/use-name-warning.js";
import { useRegisterCount } from "../internal/use-register-count.js";
import { resolveStateValue, useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import {
  TreeContainerContext,
  useTreeChrome,
  useTreeState,
  useTreeStatic,
} from "./tree-context.js";
import type { TreeContainerContextValue } from "./tree-context.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * State of `Tree.List`, passed to the function forms of `className`, `style`, `children` and
 * `render`; `Tree.Empty` renders from it too.
 */
export interface TreeListState {
  /** No item is mounted and nothing is loading (`data-empty`). */
  readonly empty: boolean;
  /** The Root's `pending`: an open or value action is in flight, or a Group's content is on its way. */
  readonly pending: boolean;
  /** The Root's `disabled`. */
  readonly disabled: boolean;
}

/**
 * Props of `Tree.List`.
 *
 * @see https://ui.funstack.work/components/tree
 */
export interface TreeListProps extends Omit<
  ComponentPropsWithRef<"div">,
  | "id"
  | "role"
  | "tabIndex"
  | "aria-multiselectable"
  | "aria-busy"
  | "aria-disabled"
  | "onKeyDown"
  | "className"
  | "style"
  | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, TreeListState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, TreeListState>;
  /**
   * The top-level Items, under your own `<Suspense>` (with a `Tree.Status` fallback) for items
   * that load.
   */
  children?: StateValue<ReactNode, TreeListState>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, TreeListState>;
}

/**
 * The tree: `<div role="tree" tabindex="0">`, the one Tab stop of the Tree and the owner of its
 * keys (design/components/tree.md 5, design/collection.md 17.4). Focus arriving on it goes on to
 * the entry item (the last-focused one, else the first selected, else the first enabled); while
 * a Row has focus its `tabindex` is `-1` (written through the DOM), so Shift+Tab leaves the Tree.
 *
 * Owned keys (conventions 1.2): `id`, `role`, `tabIndex`, `aria-multiselectable`,
 * `aria-labelledby` (token-merged; the Label's while one is mounted), `aria-describedby`
 * (token-merged: the `Tree.Empty` while it renders), `aria-busy` (a `Tree.Status` directly in
 * the List, or the registry has not settled), `aria-disabled`, `onKeyDown`, `data-empty`,
 * `data-pending`, `data-disabled`. `onFocus` and `onBlur` are the consumer's: the library's focus
 * listeners are native ones (collection.md 17.4).
 *
 * @see https://ui.funstack.work/components/tree
 */
export function TreeList({ className, style, children, render, ...rest }: TreeListProps) {
  const part = "Tree.List";
  const statics = useTreeStatic(part);
  const ctx = useTreeState(part);
  const { focus, observeServerContent, registerStatus: registerWithRegistry, ids } = statics;

  const checkName = useNameWarning(
    isDev &&
      "Tree.List: the tree has no accessible name. Render a Tree.Label, or give the List an " +
        "`aria-label` / `aria-labelledby`.",
    { resolveIds: true },
  );
  const { attachContainer } = focus;
  const ref = useCallback(
    (element: HTMLElement) => {
      checkName?.(element);
      const detach = attachContainer(element);
      const unobserve = observeServerContent(element);
      return () => {
        unobserve();
        detach();
      };
    },
    [attachContainer, checkName, observeServerContent],
  );

  // A Status directly in the List marks the List busy (tree.md 2: `loading` is per container).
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

  const chrome = useTreeChrome(statics.chrome);
  const state: TreeListState = {
    empty: chrome.empty,
    pending: ctx.pending,
    disabled: ctx.disabled,
  };
  // A screen reader user who tabs into an empty List hears the Empty text after it.
  const describedBy = chrome.empty && chrome.hasEmpty ? ids.empty : undefined;
  const libraryProps: ComponentPropsWithRef<"div"> & DataAttributes = {
    id: ids.list,
    role: "tree",
    // A constant: the library writes `-1` through the DOM while a Row has focus (17.4).
    tabIndex: 0,
    "aria-multiselectable": statics.selectionMode === "multiple" ? true : undefined,
    ...(chrome.hasLabel && { "aria-labelledby": ids.label }),
    ...(describedBy !== undefined && { "aria-describedby": describedBy }),
    "aria-busy": chrome.unsettled || statusCount > 0 ? true : undefined,
    "aria-disabled": ctx.disabled ? true : undefined,
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
      ctx.keyDown(event.nativeEvent);
    },
    "data-empty": dataAttr(chrome.empty),
    "data-pending": dataAttr(ctx.pending),
    "data-disabled": dataAttr(ctx.disabled),
  };

  return useRender<ComponentPropsWithRef<"div">, TreeListState>({
    defaultElement: "div",
    render,
    state,
    className,
    style,
    children: (s) => (
      <TreeContainerContext value={container}>
        {resolveStateValue(children, s)}
      </TreeContainerContext>
    ),
    props: rest,
    libraryProps,
    ref,
  });
}

TreeList.displayName = "TreeList";
