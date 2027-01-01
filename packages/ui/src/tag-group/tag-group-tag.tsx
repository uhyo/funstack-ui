"use client";
import { memo, use, useCallback, useLayoutEffect, useMemo, useRef } from "react";
import type { ComponentPropsWithRef, CSSProperties, MouseEvent, ReactNode } from "react";
import type { CollectionItemEntry } from "../internal/collection/use-collection-registry.js";
import { useCollectionStore } from "../internal/collection/use-collection-store.js";
import { dataAttr } from "../internal/data-attr.js";
import { cancelKeyRepeat } from "../internal/key-repeat.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useDevWarning } from "../internal/use-dev-warning.js";
import { useElementCheck } from "../internal/use-element-check.js";
import { useMergedRefs } from "../internal/use-merged-refs.js";
import { BUTTON_NAME, useNameWarning } from "../internal/use-name-warning.js";
import {
  availability,
  disabledButton,
  rendersButton,
  useRender,
  useButtonRender,
} from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import {
  TagGroupListContext,
  TagGroupTagContext,
  useTagGroupContext,
  useTagGroupItemState,
} from "./tag-group-context.js";
import type {
  TagGroupContextValue,
  TagGroupSnapshot,
  TagGroupTagContextValue,
} from "./tag-group-context.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * State of `TagGroup.Tag`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface TagGroupTagState<V extends string = string> {
  /** The Tag's `value` prop. */
  readonly value: V;
  /** The Tag's `disabled` prop, or the Root's. */
  readonly disabled: boolean;
}

/**
 * Props of `TagGroup.Tag`.
 *
 * @see https://ui.funstack.work/components/tag-group
 */
export interface TagGroupTagProps<V extends string = string> extends Omit<
  ComponentPropsWithRef<"li">,
  "className" | "style" | "children"
> {
  /** The value `removeAction` receives for this tag. Unique within the TagGroup. */
  value: V;
  /**
   * The text announced when this tag is removed. Renders nothing.
   *
   * @defaultValue the tag's text, without its Remove and `aria-hidden` content
   */
  label?: string;
  /**
   * Its Remove is disabled.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, TagGroupTagState<V>>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, TagGroupTagState<V>>;
  /** The tag's content and its `TagGroup.Remove`, or a function of the part's state. */
  children?: StateValue<ReactNode, TagGroupTagState<V>>;
  /** Must render an `<li>` (element form), or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"li">, TagGroupTagState<V>>;
}

/**
 * One tag: an `<li>` (design/components/tag-group.md 1). **Renders nothing while its removal is
 * in flight** (tag-group.md 3): the press on its Remove hides it at once, and it shows again,
 * remounted, if the action rejects or the app still renders it after the action settled. Must
 * stay an `<li>` (a development check of the `render` element) inside a `TagGroup.List`. No
 * `transition` prop: a `<ViewTransition>` of yours around the Tag animates it (tag-group.md 8).
 *
 * Owned keys (conventions 1.2): `data-disabled`.
 *
 * @see https://ui.funstack.work/components/tag-group
 */
const REMOVING = 1;
const DISABLED = 2;

const isDisabled = (s: TagGroupSnapshot): boolean => s.disabled;

/** A Tag's item state, packed into one primitive (collection.md 17.11 rule 4). */
function tagState(s: TagGroupSnapshot, value: string): number {
  return (s.removing.includes(value) ? REMOVING : 0) | (s.disabled ? DISABLED : 0);
}

export function TagGroupTag<V extends {} = string>(props: TagGroupTagProps<V & string>): ReactNode;
export function TagGroupTag(props: TagGroupTagProps) {
  const ctx = useTagGroupContext("TagGroup.Tag");
  const inList = use(TagGroupListContext);
  useDevWarning(
    !inList,
    isDev && "TagGroup.Tag: rendered outside a TagGroup.List. Tags are the items of the list.",
  );
  // The Tag subscribes to its own state in the Root's store (collection.md 17.8, 17.11): a
  // removal renders the removed Tag, and no other; a tag that comes back when its removal ends
  // renders in the commit that ends it (the settled snapshot).
  const { value } = props;
  const bits = useTagGroupItemState(ctx, tagState, value);
  const removing = (bits & REMOVING) !== 0;
  const rootDisabled = (bits & DISABLED) !== 0;
  // Once per Tag and value, not when a Suspense boundary or an Activity shows it again.
  const mounted = useRef<string | null>(null);
  const { tagMounted } = ctx;
  useLayoutEffect(() => {
    if (mounted.current === value) return;
    mounted.current = value;
    tagMounted(value);
  }, [tagMounted, value]);
  if (removing) return null;
  return <TagView props={props} rootDisabled={rootDisabled} registerTag={ctx.registerTag} />;
}

TagGroupTag.displayName = "TagGroupTag";

interface TagViewProps {
  readonly props: TagGroupTagProps;
  readonly rootDisabled: boolean;
  readonly registerTag: TagGroupContextValue["registerTag"];
}

const TagView = memo(function TagView({
  props,
  rootDisabled,
  registerTag,
}: TagViewProps): ReactNode {
  const {
    value,
    label,
    disabled: disabledProp = false,
    className,
    style,
    children,
    render,
    ...rest
  } = props;
  const disabled = disabledProp || rootDisabled;

  const checkElement = useElementCheck<HTMLElement>(
    isDev &&
      ((element) =>
        element.tagName === "LI"
          ? null
          : `TagGroup.Tag: rendered a <${element.tagName.toLowerCase()}>. Render an <li>: a ` +
            "tag is an item of the List's <ul>."),
  );
  const elementRef = useRef<HTMLElement | null>(null);
  const entryRef = useRef<CollectionItemEntry | null>(null);
  const ownRef = useCallback(
    (element: HTMLElement) => {
      elementRef.current = element;
      checkElement?.(element);
      return () => {
        if (elementRef.current === element) elementRef.current = null;
      };
    },
    [checkElement],
  );

  // Registration (collection.md 17.3): once per element and value, so a changed `label` or
  // `disabled` of the tag that holds focus is not a removal (17.5). The entry is updated in place.
  useLayoutEffect(() => {
    const element = elementRef.current;
    if (element === null) return;
    const entry: CollectionItemEntry = { element, label, disabled: disabledProp, parent: null };
    entryRef.current = entry;
    const unregister = registerTag(value, entry);
    return () => {
      unregister();
      if (entryRef.current === entry) entryRef.current = null;
    };
    // `label` and `disabled` are written below without a new registration.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [registerTag, value]);
  useLayoutEffect(() => {
    const entry = entryRef.current;
    if (entry === null) return;
    entry.label = label;
    entry.disabled = disabledProp;
  }, [label, disabledProp]);

  // Static facts for the Remove (17.11 rule 7): it reads the Root's `disabled` itself.
  const tagContext = useMemo<TagGroupTagContextValue>(
    () => ({ value, disabled: disabledProp }),
    [value, disabledProp],
  );
  const state: TagGroupTagState = { value, disabled };
  const libraryProps: ComponentPropsWithRef<"li"> & DataAttributes = {
    "data-disabled": dataAttr(disabled),
  };
  const element = useRender<ComponentPropsWithRef<"li">, TagGroupTagState>({
    defaultElement: "li",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps,
    ref: ownRef,
  });
  return <TagGroupTagContext value={tagContext}>{element}</TagGroupTagContext>;
});

/** State of `TagGroup.Remove`, passed to the function forms of `className`, `style`, `children` and `render`. */
export interface TagGroupRemoveState {
  /** Its own `disabled` prop, the Tag's or the Root's. */
  readonly disabled: boolean;
}

/**
 * Props of `TagGroup.Remove`.
 *
 * @see https://ui.funstack.work/components/tag-group
 */
export interface TagGroupRemoveProps extends Omit<
  ComponentPropsWithRef<"button">,
  "type" | "onClick" | "disabled" | "className" | "style" | "children"
> {
  /**
   * The button is disabled (native `disabled`); so it is when its Tag or the Root is.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, TagGroupRemoveState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, TagGroupRemoveState>;
  /**
   * Content, or a function of the part's state, usually an icon ("×"). It is never part of the
   * tag's text in the removal announcement. Name the button with `aria-label`
   * (`` `Remove ${name}` ``): the library ships no name.
   */
  children?: StateValue<ReactNode, TagGroupRemoveState>;
  /** Should render a `<button>`. */
  render?: RenderProp<ComponentPropsWithRef<"button">, TagGroupRemoveState>;
}

/**
 * The remove button of a tag: `<button type="button">`, inside a `TagGroup.Tag`, an ordinary Tab
 * stop (design/components/tag-group.md 1, 3). A press (click, Enter, Space) announces the removal
 * on the List and dispatches the Root's `removeAction` with the Tag's `value`; the Tag is hidden
 * at once, and focus moves to the next tag's Remove, else the previous one's, else the List.
 * Needs an accessible name (a development warning without one). Throws outside a
 * `TagGroup.Tag` (conventions 1.1).
 *
 * Owned keys (conventions 1.2): `type` (on a `<button>`), `disabled`, `aria-disabled` (link or
 * component `render`), `onClick`, `onKeyDown`, `data-disabled`.
 *
 * @see https://ui.funstack.work/components/tag-group
 */
export function TagGroupRemove({
  disabled: disabledProp = false,
  className,
  style,
  children,
  render,
  ...rest
}: TagGroupRemoveProps) {
  const root = useTagGroupContext("TagGroup.Remove");
  const hasAction = useCollectionStore(root.store, (s) => s.hasAction);
  // A Remove subscribes itself (17.11 rule 7): a removal renders no other Remove, and a
  // `disabled` changed in a transition is in that commit (the settled snapshot).
  const rootDisabled = useTagGroupItemState(root, isDisabled);
  const tag = use(TagGroupTagContext);
  if (tag === null) throw new Error("TagGroup.Remove must be rendered inside a TagGroup.Tag.");
  useDevWarning(
    !hasAction,
    isDev &&
      "TagGroup.Remove: the TagGroup.Root has no `removeAction`, so a press removes nothing. " +
        "Pass `removeAction` to the Root, or leave the Remove out of tags that cannot be removed.",
  );
  const nameWarning = useNameWarning(
    isDev &&
      "TagGroup.Remove: the button has no accessible name. Give it an `aria-label` " +
        '(`aria-label={`Remove ${name}`}`): the library ships no "Remove" text.',
    BUTTON_NAME,
  );
  const { value } = tag;
  const { registerRemove, remove } = root;
  // Registered as the tag's focus target (tag-group.md 5) and so that its content (a "×") is
  // not read as part of the tag's label (6).
  const registerRef = useCallback(
    (element: HTMLElement) => registerRemove(value, element),
    [registerRemove, value],
  );
  const ref = useMergedRefs<HTMLElement>(registerRef, nameWarning);
  // Its own prop, the Tag's (`tag.disabled`) or the Root's, its `render` element's `disabled`,
  // an outer part (conventions 3.6.2).
  const avail = availability(rest, render, {
    disabled: disabledProp || tag.disabled || rootDisabled,
  });
  const { disabled } = avail;
  const state: TagGroupRemoveState = { disabled };

  const libraryProps: ComponentPropsWithRef<"button"> & DataAttributes = {
    ...(rendersButton(render) && { type: "button" as const }),
    ...disabledButton(render, avail).props,
    // Replaced by `cancelClick` while unavailable (conventions 3.6.2).
    onClick: (event: MouseEvent<HTMLButtonElement>) => {
      if (event.defaultPrevented) return;
      remove(value, event.nativeEvent);
    },
    // The focus goes to the next Remove: a held Enter would remove tag after tag (3.9.20).
    onKeyDown: cancelKeyRepeat,
    "data-disabled": dataAttr(disabled),
  };

  return useButtonRender<ComponentPropsWithRef<"button">, TagGroupRemoveState>({
    defaultElement: "button",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps,
    ref,
    unavailable: avail.unavailable,
  });
}

TagGroupRemove.displayName = "TagGroupRemove";
