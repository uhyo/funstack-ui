"use client";
import { use, useCallback, useLayoutEffect } from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { dataAttr } from "../internal/data-attr.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useDevWarning } from "../internal/use-dev-warning.js";
import { useNameWarning } from "../internal/use-name-warning.js";
import { resolveStateValue, useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import {
  ComboboxListContext,
  ComboboxPopupContext,
  useComboboxContext,
} from "./combobox-context.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * State of `Combobox.List`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface ComboboxListState {
  /** The deferred text the results are for: render the Options for it. */
  readonly query: string;
  /** The results shown are for an older text (`aria-busy`). */
  readonly stale: boolean;
  /** No option is mounted and the results are settled. */
  readonly empty: boolean;
}

/**
 * Props of `Combobox.List`.
 *
 * @see https://ui.funstack.work/components/combobox
 */
export interface ComboboxListProps extends Omit<
  ComponentPropsWithRef<"div">,
  "id" | "role" | "tabIndex" | "aria-busy" | "className" | "style" | "children"
> {
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, ComboboxListState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, ComboboxListState>;
  /**
   * Usually a function of `{ query }` rendering the Options for it, under your own `<Suspense>`
   * for an async search. The previous results stay visible while the next ones load.
   */
  children?: StateValue<ReactNode, ComboboxListState>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, ComboboxListState>;
}

/**
 * The listbox: `<div role="listbox" aria-labelledby={label}>` (only while a `Combobox.Label` is
 * mounted), the element the input's `aria-controls` names. Its children are the results for the
 * deferred `query` (the library filters nothing, design 6.1); while they are for an older text it
 * carries `aria-busy="true"` and `data-stale`. Contains only Options and Groups; a `Status`
 * rendered as a Suspense fallback inside it marks the results as loading (`aria-busy="true"`).
 *
 * Owned keys (conventions 1.2): `id`, `role`, `tabIndex` (`-1`), `aria-labelledby`
 * (token-merged), `aria-busy`, `aria-multiselectable` (in multiple mode only: `"true"`),
 * `data-stale`, `data-empty`.
 *
 * @see https://ui.funstack.work/components/combobox
 */
export function ComboboxList({ className, style, children, render, ...rest }: ComboboxListProps) {
  const ctx = useComboboxContext("Combobox.List");
  const inPopup = use(ComboboxPopupContext);
  useDevWarning(
    !inPopup,
    isDev &&
      "Combobox.List: rendered outside a Combobox.Popup. The listbox must be inside the Popup, " +
        "which is the element the library shows and hides.",
  );
  const { listRef, registerList } = ctx;
  // The owner's `aria-controls` names this element only while it is mounted (conventions 1.1.1).
  useLayoutEffect(registerList, [registerList]);
  // A mounted Label registers in a layout effect whose re-render is flushed before the check's
  // microtask, so `aria-labelledby` is in the DOM by then if it ever will be.
  const checkName = useNameWarning(
    isDev &&
      "Combobox.List: the listbox has no accessible name. Render a Combobox.Label, or give " +
        "the List an `aria-label` / `aria-labelledby`.",
  );

  const ref = useCallback(
    (element: HTMLElement) => {
      listRef.current = element;
      checkName?.(element);
      return () => {
        if (listRef.current === element) listRef.current = null;
      };
    },
    [listRef, checkName],
  );

  const state: ComboboxListState = {
    query: ctx.shownQuery,
    stale: ctx.shownStale,
    empty: ctx.shownEmpty,
  };

  const libraryProps: ComponentPropsWithRef<"div"> & DataAttributes = {
    id: ctx.ids.list,
    role: "listbox",
    // Never a Tab stop (#296): a scrolling listbox has no focusable content (the options are
    // `aria-activedescendant` targets), so Chromium and Firefox would make it one, and Tab from
    // the focus surface would land on it. Focusable by script only.
    tabIndex: -1,
    ...(ctx.hasLabel
      ? { "aria-labelledby": ctx.ids.label }
      : ctx.fieldLabelId !== undefined && { "aria-labelledby": ctx.fieldLabelId }),
    "aria-busy": ctx.shownStale || ctx.loading ? true : undefined,
    // `multiple` (design 15.7): every option toggles.
    ...(ctx.multiple && { "aria-multiselectable": true }),
    "data-stale": dataAttr(ctx.shownStale),
    "data-empty": dataAttr(ctx.shownEmpty),
  };

  return useRender<ComponentPropsWithRef<"div">, ComboboxListState>({
    defaultElement: "div",
    render,
    state,
    className,
    style,
    children: (s) => (
      <ComboboxListContext value={true}>{resolveStateValue(children, s)}</ComboboxListContext>
    ),
    props: rest,
    libraryProps,
    ref,
  });
}

ComboboxList.displayName = "ComboboxList";
