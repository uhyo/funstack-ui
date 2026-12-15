"use client";
import { use, useLayoutEffect } from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { STATUS_ROW_ATTRIBUTE } from "../internal/collection/use-collection-registry.js";
import { useCollectionStore } from "../internal/collection/use-collection-store.js";
import type { DataAttributes } from "../internal/render-element.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useDevWarning } from "../internal/use-dev-warning.js";
import { useGroupLabel, useGroupLabelId } from "../internal/use-group-label.js";
import { useRender } from "../internal/use-render.js";
import { ListboxGroupContext, ListboxListContext, useListboxContext } from "./listbox-context.js";

const isDev = process.env.NODE_ENV !== "production";

/** State of `Listbox.Group`: empty (the part has no state of its own). */
export type ListboxGroupState = Record<string, never>;
/** State of `Listbox.GroupLabel`: empty (the part has no state of its own). */
export type ListboxGroupLabelState = Record<string, never>;
/** State of `Listbox.Status`: empty (the part has no state of its own). */
export type ListboxStatusState = Record<string, never>;
/** State of `Listbox.Empty`. */
export interface ListboxEmptyState {
  /** No option is mounted and nothing is loading (always `true` while it renders). */
  readonly empty: boolean;
}

const EMPTY: Record<string, never> = {};

/**
 * Props of `Listbox.Group`.
 *
 * @see https://ui.funstack.work/components/listbox
 */
export interface ListboxGroupProps extends Omit<
  ComponentPropsWithRef<"div">,
  "role" | "className" | "style" | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, ListboxGroupState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, ListboxGroupState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, ListboxGroupState>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, ListboxGroupState>;
}

/**
 * A labelled set of options: `<div role="group" aria-labelledby>` named by the
 * `Listbox.GroupLabel` inside it, while one is mounted (conventions 1.1.1). Owned keys: `role`,
 * `aria-labelledby` (token-merged).
 *
 * @see https://ui.funstack.work/components/listbox
 */
export function ListboxGroup({ className, style, children, render, ...rest }: ListboxGroupProps) {
  useListboxContext("Listbox.Group");
  const { context, labelledBy } = useGroupLabel();
  const element = useRender<ComponentPropsWithRef<"div">, ListboxGroupState>({
    defaultElement: "div",
    render,
    state: EMPTY,
    className,
    style,
    children,
    props: rest,
    libraryProps: { role: "group", ...labelledBy },
  });
  return <ListboxGroupContext value={context}>{element}</ListboxGroupContext>;
}

ListboxGroup.displayName = "ListboxGroup";

/**
 * Props of `Listbox.GroupLabel`.
 *
 * @see https://ui.funstack.work/components/listbox
 */
export interface ListboxGroupLabelProps extends Omit<
  ComponentPropsWithRef<"div">,
  "id" | "className" | "style" | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, ListboxGroupLabelState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, ListboxGroupLabelState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, ListboxGroupLabelState>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, ListboxGroupLabelState>;
}

/**
 * The name of the enclosing `Listbox.Group`: a `<div>` with the referenced id. Owned key:
 * `id`.
 *
 * @see https://ui.funstack.work/components/listbox
 */
export function ListboxGroupLabel({
  className,
  style,
  children,
  render,
  ...rest
}: ListboxGroupLabelProps) {
  const labelId = useGroupLabelId(use(ListboxGroupContext)) ?? null;
  useDevWarning(
    labelId === null,
    isDev && "Listbox.GroupLabel: rendered outside a Listbox.Group; it names nothing.",
  );
  return useRender<ComponentPropsWithRef<"div">, ListboxGroupLabelState>({
    defaultElement: "div",
    render,
    state: EMPTY,
    className,
    style,
    children,
    props: rest,
    libraryProps: labelId === null ? {} : { id: labelId },
  });
}

ListboxGroupLabel.displayName = "ListboxGroupLabel";

/**
 * Props of `Listbox.Empty`.
 *
 * @see https://ui.funstack.work/components/listbox
 */
export interface ListboxEmptyProps extends Omit<
  ComponentPropsWithRef<"div">,
  "id" | "className" | "style" | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, ListboxEmptyState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, ListboxEmptyState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, ListboxEmptyState>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, ListboxEmptyState>;
}

/**
 * "Nothing to choose from": renders a `<div>` with its children only when the List has **no
 * mounted options and none are loading** (no `Listbox.Status` mounted inside the List); nothing
 * otherwise (design/components/listbox.md 1). Place it **after the List**, not inside: a listbox
 * owns only options and groups, and a List that is not busy with other content is an
 * `aria-required-children` violation (a development warning inside the List). While it renders
 * it describes the List (`aria-describedby`). Owned key: `id`.
 *
 * @see https://ui.funstack.work/components/listbox
 */
export function ListboxEmpty({ className, style, children, render, ...rest }: ListboxEmptyProps) {
  const ctx = useListboxContext("Listbox.Empty");
  useDevWarning(
    use(ListboxListContext),
    isDev &&
      "Listbox.Empty: rendered inside the Listbox.List. A listbox owns only options and groups; " +
        "place Empty after the List.",
  );
  const { registerEmpty } = ctx;
  useLayoutEffect(registerEmpty, [registerEmpty]);
  const empty = useCollectionStore(ctx.store, (s) => s.empty);
  const state: ListboxEmptyState = { empty };
  const element = useRender<ComponentPropsWithRef<"div">, ListboxEmptyState>({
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

ListboxEmpty.displayName = "ListboxEmpty";

/**
 * Props of `Listbox.Status`.
 *
 * @see https://ui.funstack.work/components/listbox
 */
export interface ListboxStatusProps extends Omit<
  ComponentPropsWithRef<"div">,
  "role" | "className" | "style" | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, ListboxStatusState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, ListboxStatusState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, ListboxStatusState>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, ListboxStatusState>;
}

/**
 * A loading row. Rendered **inside the List** (the usual Suspense fallback,
 * `<Suspense fallback={<Listbox.Status>Loading…</Listbox.Status>}>`), it marks the List as
 * loading (design/collection.md 17.8): `<div role="none">` (a listbox owns only options and
 * groups; the List is `aria-busy` instead), `Empty` stays hidden, and focus that arrives on the
 * List waits there until the options are mounted. Rendered outside the List it is a plain hint,
 * `<div role="status">`. Owned keys: `role`, `data-fsui-status` (inside the List: the marker of the
 * 17.9 scan).
 *
 * @see https://ui.funstack.work/components/listbox
 */
export function ListboxStatus({ className, style, children, render, ...rest }: ListboxStatusProps) {
  const { registerStatus } = useListboxContext("Listbox.Status");
  const inList = use(ListboxListContext);
  useLayoutEffect(() => (inList ? registerStatus() : undefined), [inList, registerStatus]);
  return useRender<ComponentPropsWithRef<"div">, ListboxStatusState>({
    defaultElement: "div",
    render,
    state: EMPTY,
    className,
    style,
    children,
    props: rest,
    libraryProps: {
      role: inList ? "none" : "status",
      [STATUS_ROW_ATTRIBUTE]: inList ? "" : undefined,
    } satisfies ComponentPropsWithRef<"div"> & DataAttributes,
  });
}

ListboxStatus.displayName = "ListboxStatus";
