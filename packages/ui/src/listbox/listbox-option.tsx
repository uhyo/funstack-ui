"use client";
import { memo, use, useCallback, useLayoutEffect, useRef } from "react";
import type { ComponentPropsWithRef, CSSProperties, MouseEvent, ReactNode } from "react";
import { optionId } from "../internal/collection/use-collection-registry.js";
import type { CollectionItemEntry } from "../internal/collection/use-collection-registry.js";
import { dataAttr } from "../internal/data-attr.js";
import { cancelItemClick, isFromPopup } from "../internal/popup-boundary.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useDevWarning } from "../internal/use-dev-warning.js";
import { availability, useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import { ListboxListContext, useListboxContext, useListboxItemState } from "./listbox-context.js";
import type { ListboxSnapshot } from "./listbox-context.js";
import type { ListboxContextValue } from "./listbox-context.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * State of `Listbox.Option`, passed to the function forms of `className`, `style`, `children`
 * and `render`. There is no `active`: the focused option matches `:focus-visible`
 * (design/collection.md 17.4).
 */
export interface ListboxOptionState<V extends string = string> {
  /** The Option's `value` prop. */
  readonly value: V;
  /** Optimistic: this option's value is in the optimistic selection. */
  readonly selected: boolean;
  /** The value action is in flight and this option's selection is changing (17.6 rule 7). */
  readonly pending: boolean;
  /** The Option's `disabled` prop, or the Root's. */
  readonly disabled: boolean;
}

/**
 * Props of `Listbox.Option`.
 *
 * @see https://ui.funstack.work/components/listbox
 */
export interface ListboxOptionProps<V extends string = string> extends Omit<
  ComponentPropsWithRef<"div">,
  | "id"
  | "role"
  | "tabIndex"
  | "aria-selected"
  | "aria-disabled"
  | "onClick"
  | "onMouseDown"
  | "className"
  | "style"
  | "children"
> {
  /** The value this option stands for. Unique within the Listbox; also its id fragment. */
  value: V;
  /**
   * The option's text for typeahead. Renders nothing.
   *
   * @defaultValue the element's trimmed `textContent` at that moment
   */
  label?: string;
  /**
   * `aria-disabled`: shown, reached by the move keys and typeahead, focusable, never selected.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, ListboxOptionState<V>>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, ListboxOptionState<V>>;
  /** Non-interactive content, rendered from optimistic state; must not suspend. */
  children?: StateValue<ReactNode, ListboxOptionState<V>>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, ListboxOptionState<V>>;
}

/**
 * One choice: `<div role="option" tabindex="-1" aria-selected>`. It takes real focus (a press,
 * the move keys); a click, Space or Enter picks it (single: selects it, nothing when it is
 * already selected; multiple mode: toggles it). `aria-selected` and `data-selected` flip at once,
 * and it shows `data-pending` until the change commits (design/components/listbox.md 4).
 *
 * Owned keys (conventions 1.2): `id` (derived from `value`), `role`, `tabIndex` (`-1`),
 * `aria-selected`, `aria-disabled`, `onClick`, `onMouseDown`, `data-selected`, `data-pending`,
 * `data-disabled`.
 *
 * @see https://ui.funstack.work/components/listbox
 */
const SELECTED = 1;
const PENDING = 2;
const DISABLED = 4;

/** An Option's item state, packed into one primitive (collection.md 17.11 rule 4). */
function optionState(s: ListboxSnapshot, value: string): number {
  const selected = s.selected.has(value);
  return (
    (selected ? SELECTED : 0) |
    (s.pending && selected !== s.committed.has(value) ? PENDING : 0) |
    (s.disabled ? DISABLED : 0)
  );
}

export function ListboxOption<V extends {} = string>(
  props: ListboxOptionProps<V & string>,
): ReactNode;
export function ListboxOption(props: ListboxOptionProps) {
  const ctx = useListboxContext("Listbox.Option");
  const inList = use(ListboxListContext);
  useDevWarning(
    !inList,
    isDev && "Listbox.Option: rendered outside a Listbox.List. Options belong in the listbox.",
  );
  // The Option subscribes to its own state in the Root's store (collection.md 17.8, 17.11): a
  // pick renders the Options whose answer changed, and no other.
  const { value } = props;
  const bits = useListboxItemState(ctx, optionState, value);
  const selected = (bits & SELECTED) !== 0;
  const pending = (bits & PENDING) !== 0;
  const rootDisabled = (bits & DISABLED) !== 0;
  return (
    <OptionView
      props={props}
      selected={selected}
      pending={pending}
      rootDisabled={rootDisabled}
      optionPrefix={ctx.ids.optionPrefix}
      registerOption={ctx.registerOption}
      events={ctx.optionEvents}
    />
  );
}

ListboxOption.displayName = "ListboxOption";

interface OptionViewProps {
  readonly props: ListboxOptionProps;
  readonly selected: boolean;
  readonly pending: boolean;
  readonly rootDisabled: boolean;
  readonly optionPrefix: string;
  readonly registerOption: ListboxContextValue["registerOption"];
  readonly events: ListboxContextValue["optionEvents"];
}

const OptionView = memo(function OptionView({
  props,
  selected,
  pending,
  rootDisabled,
  optionPrefix,
  registerOption,
  events,
}: OptionViewProps): ReactNode {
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
  // Its prop, its `render` element's `disabled`, an outer part, or the Root (conventions 3.6.2).
  const avail = availability(rest, render, { disabled: disabledProp });
  const ownDisabled = avail.disabled;
  const disabled = ownDisabled || rootDisabled;

  const elementRef = useRef<HTMLElement | null>(null);
  const entryRef = useRef<CollectionItemEntry | null>(null);
  const ref = useCallback((element: HTMLElement) => {
    elementRef.current = element;
    return () => {
      if (elementRef.current === element) elementRef.current = null;
    };
  }, []);

  // Registration (collection.md 17.3): once per element and value, so a changed `label` or
  // `disabled` of the focused option is not a removal (17.5). The entry is updated in place.
  useLayoutEffect(() => {
    const element = elementRef.current;
    if (element === null) return;
    const entry: CollectionItemEntry = { element, label, disabled: ownDisabled, parent: null };
    entryRef.current = entry;
    const unregister = registerOption(value, entry);
    return () => {
      unregister();
      if (entryRef.current === entry) entryRef.current = null;
    };
    // `label` and `disabled` are written below without a new registration.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [registerOption, value]);
  useLayoutEffect(() => {
    const entry = entryRef.current;
    if (entry === null) return;
    entry.label = label;
    entry.disabled = ownDisabled;
  }, [label, ownDisabled]);

  const state: ListboxOptionState = { value, selected, pending, disabled };

  const libraryProps: ComponentPropsWithRef<"div"> & DataAttributes = {
    id: optionId(optionPrefix, value),
    role: "option",
    tabIndex: -1,
    "aria-selected": selected,
    "aria-disabled": disabled ? true : undefined,
    onClick: (event: MouseEvent<HTMLDivElement>) => {
      if (event.defaultPrevented || isFromPopup(event.currentTarget, event.nativeEvent)) return;
      events.click(value, event.nativeEvent);
    },
    onMouseDown: (event: MouseEvent<HTMLDivElement>) => {
      if (isFromPopup(event.currentTarget, event.nativeEvent)) return;
      events.mouseDown(value, event.nativeEvent);
    },
    "data-selected": dataAttr(selected),
    "data-pending": dataAttr(pending),
    "data-disabled": dataAttr(disabled),
  };

  return useRender<ComponentPropsWithRef<"div">, ListboxOptionState>({
    defaultElement: "div",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps,
    ref,
    unavailable: (avail.unavailable || rootDisabled) && cancelItemClick,
  });
});
