"use client";
import type { ComponentPropsWithRef, CSSProperties, ReactNode, ViewTransitionClass } from "react";
import { isPlainKey } from "../internal/arrow-keys.js";
import { onFocusLeftDocument } from "../internal/focus-leave.js";
import { mergeTokenLists } from "../internal/merge-props.js";
import type { AnchorAlign, AnchorSide } from "../internal/overlay/anchor-position.js";
import { dismissShown } from "../internal/overlay/fact-hide.js";
import type { CauseRecorder } from "../internal/overlay/fact-hide.js";
import { listenInvokerPresses } from "../internal/overlay/invokers.js";
import { listenOutsidePress } from "../internal/overlay/outside-press.js";
import { useTwoStepMount } from "../internal/overlay/overlay-popup.js";
import { usePopoverPopup } from "../internal/overlay/use-popover-popup.js";
import { useAnchoredPlacement } from "../internal/overlay/use-resolved-placement.js";
import { useTransitionBoundary } from "../internal/transition-boundary.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useMergedRefs } from "../internal/use-merged-refs.js";
import { resolveStateValue, useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import { useDatePickerContext } from "./date-picker-context.js";

/** The side of the Root the popup is on. */
export type DatePickerSide = AnchorSide;
/** Alignment of the popup along its side. */
export type DatePickerAlign = AnchorAlign;

/** State of `DatePicker.Popup`. */
export interface DatePickerPopupState {
  /** Committed open state. Read `:popover-open` for the DOM truth. */
  readonly open: boolean;
  /** While shown: the side the browser placed the popup on; otherwise the `side` prop. */
  readonly side: DatePickerSide | null;
  /** While shown: the resolved alignment; otherwise the `align` prop. */
  readonly align: DatePickerAlign;
}

/**
 * Props of `DatePicker.Popup`.
 *
 * @see https://ui.funstack.work/components/date-picker
 */
export interface DatePickerPopupProps extends Omit<
  ComponentPropsWithRef<"div">,
  "id" | "popover" | "onToggle" | "onBeforeToggle" | "className" | "style" | "children"
> {
  /**
   * Placement relative to the Root, as `Popover.Popup`'s. `null` leaves it to your stylesheet.
   *
   * @defaultValue `"bottom"`
   */
  side?: DatePickerSide | null;
  /**
   * Alignment along the side.
   *
   * @defaultValue `"start"`
   */
  align?: DatePickerAlign;
  /**
   * `false` (default): the children are not rendered while the popup is closed. `true`: they stay
   * mounted inside `<Activity mode="hidden">`.
   *
   * @defaultValue `false`
   */
  keepMounted?: boolean;
  /**
   * The class of the `<ViewTransition>` around the popup element, as `Popover.Popup`'s. A pick closes the
   * popup as a dismissal does: animate that with CSS.
   */
  transition?: ViewTransitionClass;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, DatePickerPopupState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, DatePickerPopupState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, DatePickerPopupState>;
  /** A `<div>`, or another element that takes no focus by itself. */
  render?: RenderProp<ComponentPropsWithRef<"div">, DatePickerPopupState>;
}

/** The days: focus goes to the Grid, which hands it to the entry day (calendar.md 5). */
const GRID = '[role="grid"]';

/**
 * Focus that goes to an element outside the popup closes it, and stays there (design 3). Not focus that
 * falls to nothing (a day that goes, a window switch).
 */
function listenFocusLeave(popup: HTMLElement, root: CauseRecorder): () => void {
  const onFocusOut = (event: FocusEvent): void => {
    const next = event.relatedTarget;
    const left = (): void => void dismissShown(popup, root, event);
    if (!(next instanceof Node)) onFocusLeftDocument(popup, (node) => popup.contains(node), left);
    else if (!popup.contains(next)) left();
  };
  popup.addEventListener("focusout", onFocusOut);
  return () => popup.removeEventListener("focusout", onFocusOut);
}

/**
 * A press on what takes no focus (the month's name) gives it to the popup (`tabindex="-1"`), and not to a
 * focusable element around the picker, which would be a leave. At the click it goes back to the day. Not
 * in the press, and not when the user has selected text: a move of focus drops the selection.
 */
function listenPlainPress(popup: HTMLElement): () => void {
  const onClick = (): void => {
    const doc = popup.ownerDocument;
    if (doc.activeElement !== popup) return;
    const selection = doc.getSelection();
    if (selection !== null && !selection.isCollapsed && popup.contains(selection.anchorNode))
      return;
    popup.querySelector<HTMLElement>(GRID)?.focus({ preventScroll: true });
  };
  // The focus can stay on the popup: text is selected, or no click came (a release outside, a press on a
  // natively disabled button). The arrow keys are then the days' again.
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.target !== popup || !event.key.startsWith("Arrow") || !isPlainKey(event)) return;
    event.preventDefault();
    popup.querySelector<HTMLElement>(GRID)?.focus({ preventScroll: true });
  };
  popup.addEventListener("click", onClick);
  popup.addEventListener("keydown", onKeyDown);
  return () => {
    popup.removeEventListener("click", onClick);
    popup.removeEventListener("keydown", onKeyDown);
  };
}

/**
 * The calendar's container: `<div popover="auto" role="dialog">`, not modal, named by the Label and
 * placed against the Root. Opening moves focus to the Grid. Style it with `:popover-open`.
 *
 * Owned keys (conventions 1.2): `id`, `popover`, `aria-labelledby` (token-merged, while there is a
 * label), and `data-side` / `data-align` unless `side` is `null`. `role` is a default.
 *
 * @see https://ui.funstack.work/components/date-picker
 */
export function DatePickerPopup({
  side: sideProp = "bottom",
  align: alignProp = "start",
  keepMounted,
  transition,
  className,
  style,
  children,
  render,
  ...rest
}: DatePickerPopupProps) {
  const ctx = useDatePickerContext("DatePicker.Popup");
  const { popover } = ctx;
  const rendered = useTwoStepMount(popover, true, transition);
  const { setElement, renderContent } = usePopoverPopup(popover, {
    part: "DatePicker.Popup",
    initialFocus: (popup) => {
      ctx.prepareFocusReturn();
      return popup.querySelector<HTMLElement>(GRID);
    },
    keepMounted,
    transition,
    source: () => ctx.rootRef.current,
    whenHidden: () => "returns",
    whileShown: (element, shown) => {
      const stops = [
        listenFocusLeave(element, popover),
        listenPlainPress(element),
        // A press on the Trigger would move the focus there, which closes, and its click open it again.
        listenInvokerPresses(element),
        listenOutsidePress(element, { root: popover, source: shown.source, sparesInvokers: true }),
      ];
      return () => stops.forEach((stop) => stop());
    },
  });
  const placement = useAnchoredPlacement({ side: sideProp, align: alignProp });
  const ref = useMergedRefs(setElement, placement.ref);
  const state: DatePickerPopupState = {
    open: popover.deferred,
    side: placement.side,
    align: placement.align,
  };

  const labelledBy = mergeTokenLists(ctx.labelledBy, rest["aria-labelledby"]);
  const libraryProps: ComponentPropsWithRef<"div"> & DataAttributes = {
    id: popover.ids.popup,
    popover: "auto",
    // A consumer's `aria-label` names it alone.
    ...(labelledBy !== "" && rest["aria-label"] === undefined && { "aria-labelledby": labelledBy }),
    ...placement.dataAttributes,
  };
  const element = useRender<ComponentPropsWithRef<"div">, DatePickerPopupState>({
    defaultElement: "div",
    render,
    state,
    className,
    style,
    styleRecipe: placement.styleRecipe,
    children: (s: DatePickerPopupState) => renderContent(() => resolveStateValue(children, s)),
    props: { role: "dialog", tabIndex: -1, ...rest },
    libraryProps,
    ref,
  });
  const boundary = useTransitionBoundary(
    "DatePicker.Popup",
    transition,
    popover.instanceType,
    element,
    popover.deferred,
  );
  // Step one of a closed Popup's two-step mount renders nothing (conventions 5.1).
  return rendered ? boundary : null;
}

DatePickerPopup.displayName = "DatePickerPopup";
