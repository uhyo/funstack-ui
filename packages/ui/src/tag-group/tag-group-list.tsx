"use client";
import { use, useCallback } from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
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
import {
  TagGroupListContext,
  useTagGroupContext,
  useTagGroupItemState,
} from "./tag-group-context.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * State of `TagGroup.List`, passed to the function forms of `className`, `style`, `children`
 * and `render`; `TagGroup.Empty` renders from it too.
 */
export interface TagGroupListState {
  /** No Tag is mounted, and the registry has settled (`data-empty`). */
  readonly empty: boolean;
  /** The Root's `pending`: a `removeAction` is in flight. */
  readonly pending: boolean;
  /** The Root's `disabled`. */
  readonly disabled: boolean;
}

/**
 * Props of `TagGroup.List`.
 *
 * @see https://ui.funstack.work/components/tag-group
 */
export interface TagGroupListProps extends Omit<
  ComponentPropsWithRef<"ul">,
  "tabIndex" | "className" | "style" | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, TagGroupListState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, TagGroupListState>;
  /** The Tags, or a function of the part's state. */
  children?: StateValue<ReactNode, TagGroupListState>;
  /** Must render a `<ul>` or an `<ol>` (element form), or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"ul">, TagGroupListState>;
}

/**
 * The list of tags: a `<ul tabindex="-1">` (design/components/tag-group.md 1). The `tabindex`
 * makes it the focus fallback when the last focusable tag is removed (tag-group.md 5); it is
 * never a Tab stop. Named by the `TagGroup.Label` while one is mounted. Must stay a `<ul>` or an
 * `<ol>` (a development check of the `render` element).
 *
 * Owned keys (conventions 1.2): `tabIndex`, `aria-labelledby` and `aria-describedby` (token-merged: the Label while one
 * is mounted; the Empty while it renders), `data-empty`,
 * `data-pending`, `data-disabled`.
 *
 * @see https://ui.funstack.work/components/tag-group
 */
export function TagGroupList({ className, style, children, render, ...rest }: TagGroupListProps) {
  const ctx = useTagGroupContext("TagGroup.List");
  useDevWarning(
    use(TagGroupListContext),
    isDev && "TagGroup.List: rendered inside another TagGroup.List. Render one List per Root.",
  );
  const checkElement = useElementCheck<HTMLElement>(
    isDev &&
      ((element) =>
        element.tagName === "UL" || element.tagName === "OL"
          ? null
          : `TagGroup.List: rendered a <${element.tagName.toLowerCase()}>. Render a <ul> or an ` +
            "<ol>: the Tags are its <li> items."),
  );
  const { attachList } = ctx;
  const ref = useCallback(
    (element: HTMLElement) => {
      checkElement?.(element);
      return attachList(element);
    },
    [attachList, checkElement],
  );

  // The List's own fields of the Root's store (collection.md 17.11), one subscription each.
  const { store } = ctx;
  const empty = useCollectionStore(store, (s) => s.empty);
  const pending = useTagGroupItemState(ctx, (s) => s.pending);
  const disabled = useTagGroupItemState(ctx, (s) => s.disabled);
  const hasLabel = useCollectionStore(store, (s) => s.hasLabel);
  const hasEmpty = useCollectionStore(store, (s) => s.hasEmpty);
  const state: TagGroupListState = { empty, pending, disabled };
  // Called again only when the state changed (collection.md 17.11 rule 6).
  const content = useStateChildren(children, state);
  const libraryProps: ComponentPropsWithRef<"ul"> & DataAttributes = {
    // The focus fallback of tag-group.md 5, never a Tab stop.
    tabIndex: -1,
    ...(hasLabel && { "aria-labelledby": ctx.ids.label }),
    // Focus that waits on the empty List (the last tag removed) hears the Empty text after it.
    ...(empty && hasEmpty && { "aria-describedby": ctx.ids.empty }),
    "data-empty": dataAttr(empty),
    "data-pending": dataAttr(pending),
    "data-disabled": dataAttr(disabled),
  };

  return useRender<ComponentPropsWithRef<"ul">, TagGroupListState>({
    defaultElement: "ul",
    render,
    state,
    className,
    style,
    children: <TagGroupListContext value={true}>{content}</TagGroupListContext>,
    props: rest,
    libraryProps,
    ref,
  });
}

TagGroupList.displayName = "TagGroupList";
