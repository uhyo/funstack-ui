"use client";
import type {
  ComponentPropsWithRef,
  CSSProperties,
  MouseEvent,
  PointerEvent,
  ReactNode,
  ViewTransitionClass,
} from "react";
import { listenInvokerPresses } from "../internal/overlay/invokers.js";
import { useTwoStepMount } from "../internal/overlay/overlay-popup.js";
import { usePopoverPopup } from "../internal/overlay/use-popover-popup.js";
import { useTransitionBoundary } from "../internal/transition-boundary.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useElementCheck } from "../internal/use-element-check.js";
import { usePopupFocusLeave } from "../internal/use-listbox-popup.js";
import { useMergedRefs } from "../internal/use-merged-refs.js";
import { LISTBOX } from "../internal/inline-style-recipes.js";
import type { StyleRecipe } from "../internal/inline-style-recipes.js";
import { resolveStateValue, useRender } from "../internal/use-render.js";
import type { DataAttributes } from "../internal/use-render.js";
import { MultiSelectPopupContext, useMultiSelectContext } from "./multi-select-context.js";

const isDev = process.env.NODE_ENV !== "production";

/** The listbox placement (placement.md 12.1 recipe `listbox`). */
const LISTBOX_RECIPE: readonly StyleRecipe[] = [LISTBOX];

/**
 * State of `MultiSelect.Popup`, passed to the function forms of `className`, `style`, `children`
 * and `render`.
 */
export interface MultiSelectPopupState {
  /** Committed open state. Read `:popover-open` for the DOM truth. */
  readonly open: boolean;
}

/**
 * Props of `MultiSelect.Popup`.
 *
 * @see https://ui.funstack.work/components/multi-select
 */
export interface MultiSelectPopupProps extends Omit<
  ComponentPropsWithRef<"div">,
  | "id"
  | "popover"
  | "tabIndex"
  | "onToggle"
  | "onBeforeToggle"
  | "onPointerDown"
  | "onMouseDown"
  | "className"
  | "style"
  | "children"
> {
  /**
   * `false` (default): the children are not rendered while the listbox is closed. `true`: they
   * stay mounted inside `<Activity mode="hidden">`.
   *
   * @defaultValue `false`
   */
  keepMounted?: boolean;
  /**
   * The class of the `<ViewTransition>` around the popup element. A string animates this
   * MultiSelect's own opens and closes that the library dispatched, in all engines, and its own
   * mount and unmount: it is keyed on the Root's internal instance type, so another MultiSelect,
   * an unrelated commit and a content change inside the open popup start no view transition
   * through it. A value dispatch that keeps the popup open starts none either. A controlled
   * `open` the parent changes in its own transition needs a map keyed on `fsui-multi-select-open`
   * / `-close` plus `addTransitionType("fsui-multi-select-open")` (or `-close`) in that
   * transition; the string alone does not answer it. A type map is React's, passed as `default`
   * unchanged: it names every MultiSelect that has it and that a commit with its types reaches
   * (conventions 5.1), and each of them plays the class, so end it with `default: "none"` and use
   * a class with motion only on a MultiSelect no other commit of its kind reaches. Dismissals
   * (Escape, a click outside, focus leaving the Trigger) are the browser's and animate with CSS
   * only.
   *
   * Static: setting or unsetting it remounts the element. Any value, `"none"` included, makes a
   * mount or `<Activity>` reveal of the Popup inside a transition start a document view
   * transition (a ~250 ms page cross-fade that the next transition waits for); a plain open
   * starts none, as the content mounts under the already-mounted popup element. While a view
   * transition runs, the popup's CSS transitions are cut for the moment of the library's own
   * show or hide (an inline `transition: none !important`, restored right after), so only the
   * view transition animates it; a `@keyframes` animation is not cut, and a dismissal, which
   * runs no view transition, keeps its CSS exit.
   */
  transition?: ViewTransitionClass;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, MultiSelectPopupState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, MultiSelectPopupState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, MultiSelectPopupState>;
  /** Must render a `<div>`: a `<dialog>` would pull focus out of the Trigger. */
  render?: RenderProp<ComponentPropsWithRef<"div">, MultiSelectPopupState>;
}

const preventDefault = (event: { preventDefault(): void }) => event.preventDefault();

/**
 * The listbox's container: `<div popover="auto">`, opened by the library with
 * `showPopover({ source: trigger })` and placed below (or, flipped, above) the Trigger with CSS
 * Anchor Positioning, at least as wide as the Trigger (design/components/multi-select.md B.12).
 * Focus never enters it: a press anywhere in it is `preventDefault()`ed so the Trigger keeps
 * focus (B.4). Holds the `List` and, outside it, `Empty` and `Status`. Style it with
 * `:popover-open`; it emits no `data-open`.
 *
 * Owned keys (conventions 1.2): `id`, `popover`, `tabIndex` (`-1`), `onPointerDown`,
 * `onMouseDown`. `onFocus` / `onBlur` stay yours: the focus-leave listeners are native
 * (conventions 1.5). Inline `position-area`, `position-try-fallbacks` and `min-width` sit under
 * the consumer's `style`.
 *
 * @see https://ui.funstack.work/components/multi-select
 */
export function MultiSelectPopup({
  keepMounted,
  transition,
  className,
  style,
  children,
  render,
  ...rest
}: MultiSelectPopupProps) {
  const ctx = useMultiSelectContext("MultiSelect.Popup");
  const { popover } = ctx;

  const rendered = useTwoStepMount(popover, true, transition);
  const { setElement, renderContent } = usePopoverPopup(popover, {
    part: "MultiSelect.Popup",
    // Focus stays on the Trigger: nothing inside the popup is ever focused.
    initialFocus: () => null,
    keepMounted,
    transition,
    // Focus on the Trigger holds it open, and a hide of what is around it takes focus away: it closes
    // rather than step out (conventions 3.9.16.1).
    whenHidden: () => "closes",
    // While shown, a press on an invoker of the popup (the Trigger included) moves no focus.
    whileShown: listenInvokerPresses,
  });

  const devRef = useElementCheck(
    isDev &&
      ((element) =>
        element.tagName !== "DIV"
          ? `MultiSelect.Popup: rendered a <${element.tagName.toLowerCase()}>. Render a <div>: ` +
            "a <dialog popover> runs the dialog focusing steps and takes focus out of the Trigger."
          : null),
  );
  // Focus that reached something inside the popup and leaves every part closes the listbox, as
  // from the focus surface (#296).
  const focusRef = usePopupFocusLeave(ctx);
  const ref = useMergedRefs(setElement, devRef, focusRef);

  const state: MultiSelectPopupState = { open: popover.deferred };

  const libraryProps: ComponentPropsWithRef<"div"> & DataAttributes = {
    id: popover.ids.popup,
    popover: "auto",
    // Never a Tab stop: an engine makes a scrolling element with no focusable content one
    // (Chromium, Firefox), and Tab from the focus surface would land on it (#296). Focusable by
    // script only, which also satisfies axe's `scrollable-region-focusable`.
    tabIndex: -1,
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => preventDefault(event),
    onMouseDown: (event: MouseEvent<HTMLDivElement>) => preventDefault(event),
  };

  const content = (s: MultiSelectPopupState): ReactNode => (
    <MultiSelectPopupContext value={true}>
      {renderContent(() => resolveStateValue(children, s))}
    </MultiSelectPopupContext>
  );

  const element = useRender<ComponentPropsWithRef<"div">, MultiSelectPopupState>({
    defaultElement: "div",
    render,
    state,
    className,
    // `self-*` keywords resolve against the popup's own inherited direction (conventions 13.1;
    // combobox.md 7.2). The consumer wins.
    style,
    styleRecipe: LISTBOX_RECIPE,
    children: content,
    props: rest,
    libraryProps,
    ref,
  });

  const boundary = useTransitionBoundary(
    "MultiSelect.Popup",
    transition,
    popover.instanceType,
    element,
    popover.deferred,
  );
  // Step one of a closed Popup's two-step mount renders nothing (conventions 5.1).
  return rendered ? boundary : null;
}

MultiSelectPopup.displayName = "MultiSelectPopup";
