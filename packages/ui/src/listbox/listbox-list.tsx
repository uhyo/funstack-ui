"use client";
import { useCallback } from "react";
import type { ComponentPropsWithRef, CSSProperties, KeyboardEvent, ReactNode } from "react";
import {
  useCollectionStore,
  useStateChildren,
} from "../internal/collection/use-collection-store.js";
import { dataAttr } from "../internal/data-attr.js";
import { collectInvalid } from "../internal/form/focus-first-invalid.js";
import {
  useFieldControl,
  useFieldValueChange,
  useNeedsValidityElement,
} from "../internal/form/use-field-control.js";
import { isAttempt, watchSubmissions } from "../internal/form/submission-attempt.js";
import { VISUALLY_HIDDEN } from "../internal/inline-style-recipes.js";
import type { StyleRecipe } from "../internal/inline-style-recipes.js";
import type { Orientation, RenderProp, StateValue } from "../internal/types.js";
import { useInlineStyle } from "../internal/use-inline-style.js";
import { useMergedRefs } from "../internal/use-merged-refs.js";
import { useNameWarning } from "../internal/use-name-warning.js";
import { useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import { ListboxListContext, useListboxContext, useListboxItemState } from "./listbox-context.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * State of `Listbox.List`, passed to the function forms of `className`, `style`, `children` and
 * `render`; `Listbox.Empty` renders from it too.
 */
export interface ListboxListState {
  /** No option is mounted and nothing is loading (`data-empty`). */
  readonly empty: boolean;
  /** The Root's `pending`: the value action is in flight. */
  readonly pending: boolean;
  /** The Root's `disabled` (or the Field's). */
  readonly disabled: boolean;
  /** The Root's `readOnly` (or the Field's). */
  readonly readOnly: boolean;
  /** Inside a `Field.Root`: an error is shown for the field (`data-invalid`). `false` outside. */
  readonly invalid: boolean;
  /** The Root's `required` (or the Field's). */
  readonly required: boolean;
  /** The Root's `orientation`. */
  readonly orientation: Orientation;
}

/**
 * Props of `Listbox.List`.
 *
 * @see https://ui.funstack.work/components/listbox
 */
export interface ListboxListProps extends Omit<
  ComponentPropsWithRef<"div">,
  | "id"
  | "role"
  | "tabIndex"
  | "aria-multiselectable"
  | "aria-orientation"
  | "aria-busy"
  | "aria-required"
  | "aria-readonly"
  | "aria-disabled"
  | "onKeyDown"
  | "className"
  | "style"
  | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, ListboxListState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, ListboxListState>;
  /**
   * The Options and Groups, under your own `<Suspense>` (with a `Listbox.Status` fallback) for
   * options that load, and a `Listbox.Empty`.
   */
  children?: StateValue<ReactNode, ListboxListState>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, ListboxListState>;
}

/** Visually hidden, out of the user's reach and out of the accessibility tree (listbox.md 7). */
const VALIDITY_RECIPE: readonly StyleRecipe[] = [VISUALLY_HIDDEN];

const preventDefault = (event: { preventDefault(): void }) => event.preventDefault();

/**
 * The listbox: `<div role="listbox" tabindex="0">`, the one Tab stop of the Listbox and the
 * owner of its keys (design/components/listbox.md 5, design/collection.md 17.4). Focus arriving
 * on it goes on to the entry option (the last-focused one, else the first selected, else the
 * first enabled); while an option has focus its `tabindex` is `-1` (written through the DOM), so
 * Shift+Tab leaves the Listbox. With `required` it renders the **validity element** right after
 * itself: a visually hidden one-option `<select tabindex="-1" aria-hidden="true">`, `required`
 * while the optimistic selection is empty; its `invalid` is cancelled and a submission attempt
 * focuses the List, so the message is `Field.Error`'s.
 *
 * Owned keys (conventions 1.2): `id`, `role`, `tabIndex`, `aria-multiselectable`,
 * `aria-orientation`, `aria-labelledby` (token-merged; the Label's while one is mounted, else the
 * enclosing `Field.Label`'s), `aria-busy`, `aria-required`, `aria-readonly`, `aria-disabled`,
 * `onKeyDown`, `aria-describedby` (token-merged: the `Listbox.Empty` while it renders, and
 * inside a `Field.Root` the Field's description and error), `data-empty`, `data-orientation`,
 * `data-pending`, `data-disabled`, `data-readonly`, `data-required`; inside a `Field.Root` also
 * `aria-invalid` and `data-invalid`. `onFocus` and `onBlur` are the consumer's: the library's
 * focus listeners are native ones (collection.md 17.4).
 *
 * @see https://ui.funstack.work/components/listbox
 */
export function ListboxList({ className, style, children, render, ...rest }: ListboxListProps) {
  const part = "Listbox.List";
  const ctx = useListboxContext(part);
  const { focus, validityRef, store } = ctx;
  // The List's own fields of the Root's store (collection.md 17.11), one subscription each.
  const empty = useCollectionStore(store, (s) => s.empty);
  const pending = useListboxItemState(ctx, (s) => s.pending);
  const disabled = useListboxItemState(ctx, (s) => s.disabled);
  const readOnly = useListboxItemState(ctx, (s) => s.readOnly);
  const required = useListboxItemState(ctx, (s) => s.required);
  const orientation = useCollectionStore(store, (s) => s.orientation);
  const loading = useCollectionStore(store, (s) => s.loading);
  const hasLabel = useCollectionStore(store, (s) => s.hasLabel);
  const hasEmpty = useCollectionStore(store, (s) => s.hasEmpty);
  const form = useCollectionStore(store, (s) => s.form);
  const selected = useListboxItemState(ctx, (s) => s.selected);
  const nothingSelected = selected.size === 0;

  const hasValidity = useNeedsValidityElement(required);
  const readValidity = useCallback(() => validityRef.current, [validityRef]);
  // Inside a Field.Root the List is the control (listbox.md 7). It is not labelable: the Field
  // names it with `aria-labelledby` and its Label drops `for`.
  const field = useFieldControl({
    labelable: false,
    required,
    disabled,
    readOnly,
    component: part,
    validityElement: hasValidity ? readValidity : undefined,
  });

  // Inside a Field: React writes the hidden inputs with no `input` / `change` event, so the Field is
  // told after the commit (a user's pick dismisses a shown server error like typing). From here and
  // not from the Root: the validity element below shows a change one render after the Root's
  // commit (collection.md 17.11 rule 5), and until then it still says "nothing is selected".
  useFieldValueChange(selected, ctx.takeEdit, { name: ctx.name, attempts: true });

  const checkName = useNameWarning(
    isDev &&
      "Listbox.List: the listbox has no accessible name. Render a Listbox.Label (or a " +
        "Field.Label), or give the List an `aria-label` / `aria-labelledby`.",
    { resolveIds: true },
  );
  const { attachContainer } = focus;
  const { observeServerContent } = ctx;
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
  const mergedRef = useMergedRefs<HTMLElement>(ref, field.ref);

  // The browser's bubble is never shown (as MultiSelect, multi-select.md B.16): the `invalid` is
  // cancelled and a submission attempt focuses the List, through the same first-invalid
  // collector a Field uses; `Field.Error` shows the message in the page.
  const containerRef = focus.containerRef;
  const validityCallbackRef = useCallback(
    (select: HTMLSelectElement) => {
      const onInvalid = (event: Event) => {
        // Inside a Field with a Field.Error, the Field's capture listener ran first and reported.
        const handled = event.defaultPrevented;
        event.preventDefault();
        if (handled) return;
        if (isAttempt(select)) {
          collectInvalid(containerRef.current, () => select.validationMessage, select);
        }
      };
      select.addEventListener("invalid", onInvalid);
      const unwatch = watchSubmissions(select);
      return () => {
        unwatch();
        select.removeEventListener("invalid", onInvalid);
      };
    },
    [containerRef],
  );
  const validityMergedRef = useMergedRefs<HTMLSelectElement>(validityRef, validityCallbackRef);

  const invalid = field.state?.invalid ?? false;
  const state: ListboxListState = {
    empty,
    pending,
    disabled,
    readOnly,
    invalid,
    required,
    orientation,
  };
  // Called again only when the state changed (collection.md 17.11 rule 6).
  const content = useStateChildren(children, state);

  const {
    "aria-labelledby": fieldLabelledBy,
    "aria-describedby": fieldDescribedBy,
    ...fieldAttributes
  } = field.attributes;
  const labelledBy = hasLabel ? ctx.ids.label : fieldLabelledBy;
  // A screen reader user who tabs into an empty List hears the Empty text after it.
  const describedBy =
    [fieldDescribedBy, empty && hasEmpty ? ctx.ids.empty : undefined]
      .filter((token) => token !== undefined && token !== "")
      .join(" ") || undefined;
  const libraryProps: ComponentPropsWithRef<"div"> & DataAttributes = {
    ...fieldAttributes,
    id: ctx.ids.list,
    role: "listbox",
    // A constant: the library writes `-1` through the DOM while an option has focus (17.4).
    tabIndex: 0,
    "aria-multiselectable": ctx.multiple ? true : undefined,
    "aria-orientation": orientation,
    ...(labelledBy !== undefined && { "aria-labelledby": labelledBy }),
    ...(describedBy !== undefined && { "aria-describedby": describedBy }),
    "aria-busy": loading ? true : undefined,
    "aria-required": required ? true : undefined,
    "aria-readonly": readOnly ? true : undefined,
    "aria-disabled": disabled ? true : undefined,
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
      ctx.keyDown(event.nativeEvent);
    },
    "data-empty": dataAttr(empty),
    "data-orientation": orientation,
    "data-pending": dataAttr(pending),
    "data-disabled": dataAttr(disabled),
    "data-readonly": dataAttr(readOnly),
    "data-required": dataAttr(required),
  };

  const list = useRender<ComponentPropsWithRef<"div">, ListboxListState>({
    defaultElement: "div",
    render,
    state,
    className,
    style,
    children: <ListboxListContext value={true}>{content}</ListboxListContext>,
    props: rest,
    libraryProps,
    ref: mergedRef,
  });

  const validityStyle = useInlineStyle(VALIDITY_RECIPE, hasValidity);
  if (!hasValidity) return list;
  return (
    <>
      {list}
      {/* The validity element (listbox.md 7): no name (it posts nothing), one empty option,
          `required` only while nothing is selected. A hidden input cannot hold validity. */}
      <select
        ref={validityMergedRef}
        tabIndex={-1}
        aria-hidden="true"
        autoComplete="off"
        form={form}
        disabled={disabled}
        // Read-only bars the control from validation (conventions 3.6.1 rule 5).
        required={required && !readOnly && nothingSelected}
        {...validityStyle.props}
        onFocus={() => containerRef.current?.focus()}
        onPointerDown={preventDefault}
        onMouseDown={preventDefault}
      >
        <option value="" />
      </select>
    </>
  );
}

ListboxList.displayName = "ListboxList";
