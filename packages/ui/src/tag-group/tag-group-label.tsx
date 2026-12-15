"use client";
import { useLayoutEffect } from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { useCollectionStore } from "../internal/collection/use-collection-store.js";
import { dataAttr } from "../internal/data-attr.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import { useTagGroupContext } from "./tag-group-context.js";

/**
 * State of `TagGroup.Label`, passed to the function forms of `className`, `style`, `children`
 * and `render`.
 */
export interface TagGroupLabelState {
  /** The Root's `pending`: a `removeAction` is in flight. */
  readonly pending: boolean;
  /** The Root's `disabled`. */
  readonly disabled: boolean;
}

/**
 * Props of `TagGroup.Label`.
 *
 * @see https://ui.funstack.work/components/tag-group
 */
export interface TagGroupLabelProps extends Omit<
  ComponentPropsWithRef<"div">,
  "id" | "className" | "style" | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, TagGroupLabelState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, TagGroupLabelState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, TagGroupLabelState>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, TagGroupLabelState>;
}

/**
 * The visible name of the TagGroup: a `<div>` whose id names the List (`aria-labelledby`,
 * emitted only while a Label is mounted; design/components/tag-group.md 1). Optional: an
 * `aria-label` on the List works too, and a list needs no name.
 *
 * Owned keys (conventions 1.2): `id`, `data-pending`, `data-disabled`.
 *
 * @see https://ui.funstack.work/components/tag-group
 */
export function TagGroupLabel({ className, style, children, render, ...rest }: TagGroupLabelProps) {
  const ctx = useTagGroupContext("TagGroup.Label");
  const { registerLabel, store } = ctx;
  useLayoutEffect(registerLabel, [registerLabel]);
  const pending = useCollectionStore(store, (s) => s.pending);
  const disabled = useCollectionStore(store, (s) => s.disabled);
  const libraryProps: ComponentPropsWithRef<"div"> & DataAttributes = {
    id: ctx.ids.label,
    "data-pending": dataAttr(pending),
    "data-disabled": dataAttr(disabled),
  };
  return useRender<ComponentPropsWithRef<"div">, TagGroupLabelState>({
    defaultElement: "div",
    render,
    state: { pending, disabled },
    className,
    style,
    children,
    props: rest,
    libraryProps,
  });
}

TagGroupLabel.displayName = "TagGroupLabel";
