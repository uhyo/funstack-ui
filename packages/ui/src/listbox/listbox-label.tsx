"use client";
import { useLayoutEffect } from "react";
import type { ComponentPropsWithRef, CSSProperties, MouseEvent, ReactNode } from "react";
import { useCollectionStore } from "../internal/collection/use-collection-store.js";
import { dataAttr } from "../internal/data-attr.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import { useListboxContext } from "./listbox-context.js";

/**
 * State of `Listbox.Label`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface ListboxLabelState {
  /** The Root's `disabled` (or the Field's). */
  readonly disabled: boolean;
  /** The Root's `readOnly` (or the Field's). */
  readonly readOnly: boolean;
  /** The Root's `pending`: the value action is in flight. */
  readonly pending: boolean;
}

/**
 * Props of `Listbox.Label`.
 *
 * @see https://ui.funstack.work/components/listbox
 */
export interface ListboxLabelProps extends Omit<
  ComponentPropsWithRef<"div">,
  "id" | "onClick" | "className" | "style" | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, ListboxLabelState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, ListboxLabelState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, ListboxLabelState>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, ListboxLabelState>;
}

/**
 * The visible name of the Listbox: a `<div>` whose id names the List (`aria-labelledby`, emitted
 * only while a Label is mounted). A listbox is not labelable, so this is not a `<label>`; its
 * click focuses the List, which hands focus on to the entry option
 * (design/components/listbox.md 1).
 *
 * Owned keys (conventions 1.2): `id`, `onClick`, `data-disabled`, `data-readonly`,
 * `data-pending` (the Root's, conventions 4.1 rule 4).
 *
 * @see https://ui.funstack.work/components/listbox
 */
export function ListboxLabel({ className, style, children, render, ...rest }: ListboxLabelProps) {
  const ctx = useListboxContext("Listbox.Label");
  const { registerLabel, store } = ctx;
  useLayoutEffect(registerLabel, [registerLabel]);
  const disabled = useCollectionStore(store, (s) => s.disabled);
  const readOnly = useCollectionStore(store, (s) => s.readOnly);
  const pending = useCollectionStore(store, (s) => s.pending);
  const libraryProps: ComponentPropsWithRef<"div"> & DataAttributes = {
    id: ctx.ids.label,
    onClick: (event: MouseEvent<HTMLDivElement>) => {
      if (event.defaultPrevented) return;
      ctx.focus.containerRef.current?.focus();
    },
    "data-disabled": dataAttr(disabled),
    "data-readonly": dataAttr(readOnly),
    "data-pending": dataAttr(pending),
  };
  return useRender<ComponentPropsWithRef<"div">, ListboxLabelState>({
    defaultElement: "div",
    render,
    state: { disabled, readOnly, pending },
    className,
    style,
    children,
    props: rest,
    libraryProps,
  });
}

ListboxLabel.displayName = "ListboxLabel";
