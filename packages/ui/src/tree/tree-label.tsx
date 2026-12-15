"use client";
import { useLayoutEffect } from "react";
import type { ComponentPropsWithRef, CSSProperties, MouseEvent, ReactNode } from "react";
import { useCollectionStore } from "../internal/collection/use-collection-store.js";
import { dataAttr } from "../internal/data-attr.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import { useTreeStatic } from "./tree-context.js";

/**
 * State of `Tree.Label`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface TreeLabelState {
  /** The Root's `disabled`. */
  readonly disabled: boolean;
  /** The Root's `pending`: an open or value action is in flight. */
  readonly pending: boolean;
}

/**
 * Props of `Tree.Label`.
 *
 * @see https://ui.funstack.work/components/tree
 */
export interface TreeLabelProps extends Omit<
  ComponentPropsWithRef<"div">,
  "id" | "onClick" | "className" | "style" | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, TreeLabelState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, TreeLabelState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, TreeLabelState>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, TreeLabelState>;
}

/**
 * The visible name of the Tree: a `<div>` whose id names the List (`aria-labelledby`, emitted
 * only while a Label is mounted). Its click focuses the List, which hands focus on to the entry
 * item (design/components/tree.md 1).
 *
 * Owned keys (conventions 1.2): `id`, `onClick`, `data-disabled`, `data-pending`.
 *
 * @see https://ui.funstack.work/components/tree
 */
export function TreeLabel({ className, style, children, render, ...rest }: TreeLabelProps) {
  const { ids, focus, registerLabel, store } = useTreeStatic("Tree.Label");
  const disabled = useCollectionStore(store, (s) => s.disabled);
  const pending = useCollectionStore(store, (s) => s.pending);
  useLayoutEffect(registerLabel, [registerLabel]);
  const libraryProps: ComponentPropsWithRef<"div"> & DataAttributes = {
    id: ids.label,
    onClick: (event: MouseEvent<HTMLDivElement>) => {
      if (event.defaultPrevented) return;
      focus.containerRef.current?.focus();
    },
    "data-disabled": dataAttr(disabled),
    "data-pending": dataAttr(pending),
  };
  return useRender<ComponentPropsWithRef<"div">, TreeLabelState>({
    defaultElement: "div",
    render,
    state: { disabled, pending },
    className,
    style,
    children,
    props: rest,
    libraryProps,
  });
}

TreeLabel.displayName = "TreeLabel";
