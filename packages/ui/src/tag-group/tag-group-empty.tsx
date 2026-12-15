"use client";
import { use, useLayoutEffect } from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { useCollectionStore } from "../internal/collection/use-collection-store.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useDevWarning } from "../internal/use-dev-warning.js";
import { useRender } from "../internal/use-render.js";
import { TagGroupListContext, useTagGroupContext } from "./tag-group-context.js";

const isDev = process.env.NODE_ENV !== "production";

/** State of `TagGroup.Empty`. */
export interface TagGroupEmptyState {
  /** No Tag is mounted (always `true` while it renders). */
  readonly empty: boolean;
}

/**
 * Props of `TagGroup.Empty`.
 *
 * @see https://ui.funstack.work/components/tag-group
 */
export interface TagGroupEmptyProps extends Omit<
  ComponentPropsWithRef<"div">,
  "className" | "style" | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, TagGroupEmptyState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, TagGroupEmptyState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, TagGroupEmptyState>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, TagGroupEmptyState>;
}

/**
 * "No tags": renders a `<div>` with its children only when **no Tag is mounted** (a Tag whose
 * removal is in flight is not), and never before the registry has settled, so not in the server
 * HTML (design/components/tag-group.md 7, design/collection.md 17.9). Place it **after the
 * List**, not inside: a `<ul>` holds only `<li>` items (a development warning inside the List).
 * While it renders it describes the List (`aria-describedby`). Owned key: `id`.
 *
 * @see https://ui.funstack.work/components/tag-group
 */
export function TagGroupEmpty({ className, style, children, render, ...rest }: TagGroupEmptyProps) {
  const ctx = useTagGroupContext("TagGroup.Empty");
  useDevWarning(
    use(TagGroupListContext),
    isDev &&
      "TagGroup.Empty: rendered inside the TagGroup.List. A list holds only its items; place " +
        "Empty after the List.",
  );
  const { registerEmpty } = ctx;
  useLayoutEffect(registerEmpty, [registerEmpty]);
  const empty = useCollectionStore(ctx.store, (s) => s.empty);
  const state: TagGroupEmptyState = { empty };
  const element = useRender<ComponentPropsWithRef<"div">, TagGroupEmptyState>({
    defaultElement: "div",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps: { id: ctx.ids.empty },
  });
  return empty ? element : null;
}

TagGroupEmpty.displayName = "TagGroupEmpty";
