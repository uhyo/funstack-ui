"use client";
import type {
  ComponentPropsWithRef,
  CSSProperties,
  ReactNode,
  RefObject,
  ViewTransitionClass,
} from "react";
import type { AnchorAlign, AnchorSide } from "../internal/overlay/anchor-position.js";
import { useTransitionBoundary } from "../internal/transition-boundary.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useJsFreePropWarnings, useTwoStepMount } from "../internal/overlay/overlay-popup.js";
import { useMergedRefs } from "../internal/use-merged-refs.js";
import { listenOutsidePress } from "../internal/overlay/outside-press.js";
import { usePopoverPopup } from "../internal/overlay/use-popover-popup.js";
import { useAnchoredPlacement } from "../internal/overlay/use-resolved-placement.js";
import { resolveStateValue, useRender } from "../internal/use-render.js";
import { titleDescriptionRefs } from "../internal/use-title-description.js";
import type { DataAttributes } from "../internal/use-render.js";
import { PopoverPopupContext, usePopoverContext } from "./popover-context.js";

/** `inline-start` / `inline-end` follow the popup's `direction` (conventions 13.1). */
export type PopoverSide = AnchorSide;
/**
 * Alignment of the Popup along its side: inline-relative on a top / bottom side, the top / bottom
 * edges on the others.
 */
export type PopoverAlign = AnchorAlign;

/**
 * State of `Popover.Popup`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface PopoverPopupState {
  /**
   * Committed open state (library mode); `false` in JS-free mode. Read `:popover-open` for the
   * DOM truth.
   */
  readonly open: boolean;
  /**
   * While shown: the physical side the browser placed the popup on (after any fallback flip;
   * conventions 13.2). Otherwise the `side` prop. `null` with `side={null}`.
   */
  readonly side: PopoverSide | null;
  /** While shown: the resolved alignment; otherwise the `align` prop. */
  readonly align: PopoverAlign;
}

/**
 * Props of `Popover.Popup`.
 *
 * @see https://ui.funstack.work/components/popover
 */
export interface PopoverPopupProps extends Omit<
  ComponentPropsWithRef<"dialog">,
  | "id"
  | "popover"
  | "open"
  | "aria-modal"
  | "onToggle"
  | "onBeforeToggle"
  | "className"
  | "style"
  | "children"
> {
  /**
   * Placement relative to the Trigger through inline `position-area`, with
   * `position-try-fallbacks` flipping it when it does not fit.
   * `"inline-start"` / `"inline-end"` follow the popup's direction. `null` emits no inline
   * positioning (and no `data-side` / `data-align`), so a stylesheet owns placement.
   *
   * @defaultValue `"bottom"`
   */
  side?: PopoverSide | null;
  /**
   * Alignment along the side. On a top / bottom side `start` / `end` are
   * inline-relative (mirrored under `direction: rtl`); on the other sides the top / bottom
   * edges. Ignored when `side` is `null`.
   *
   * @defaultValue `"center"`
   */
  align?: PopoverAlign;
  /**
   * Library mode: what happens to the children while the popover is closed.
   * - `false` (default): not rendered. Mounting them is part of the opening transition, so
   *   content that suspends holds the open until it is ready. Unmount waits for the popover's
   *   exit animation (CSS), or happens in the close commit when `transition` is set.
   * - `true`: rendered inside `<Activity mode="hidden">`: DOM and state preserved, effects
   *   stopped, pre-rendered at low priority. Not in the server HTML.
   *
   * Ignored in JS-free mode (always mounted).
   *
   * @defaultValue `false`
   */
  keepMounted?: boolean;
  /**
   * Element to focus when the popover opens: a ref, or a selector resolved inside the popup.
   * The library writes `autofocus` on it right before `showPopover()` and the platform focuses
   * it.
   *
   * In JS-free mode the browser opens the popover itself, so the attribute is written after
   * hydration and kept while mounted; before hydration only `autoFocus` in the markup works.
   *
   * @defaultValue the platform's choice for a `<dialog>` (first focusable descendant; the popup
   * itself if none); for `render={<div />}` focus stays on the Trigger
   */
  initialFocus?: RefObject<HTMLElement | null> | string;
  /**
   * Library mode only. The class of the `<ViewTransition>` around the popup element. A string
   * animates this popover's own opens and closes that the library dispatched, in all engines, and
   * its own mount and unmount: it is keyed on the Root's internal instance type, so another
   * popover, an unrelated commit and a content change inside the open popup start no view
   * transition through it. A controlled `open` the parent changes in its own transition needs a
   * map keyed on `fsui-popover-open` / `-close` plus `addTransitionType("fsui-popover-open")` (or
   * `-close`) in that transition; the string alone does not answer it. A type map is React's,
   * passed as `default` unchanged: it names every popover that has it and that a commit with its
   * types reaches (conventions 5.1), and each of them plays the class, so end it with `default:
   * "none"` and use a class with motion only on a popover no other commit of its kind reaches.
   * Dismissals (Escape, a click outside) are the browser's and animate with CSS only. Ignored
   * (dev warning) in JS-free mode.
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
  className?: StateValue<string | undefined, PopoverPopupState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, PopoverPopupState>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, PopoverPopupState>;
  /** A `<dialog>` (default) or a `<div>` (focus stays on the Trigger). */
  render?: RenderProp<ComponentPropsWithRef<"dialog">, PopoverPopupState>;
}

/**
 * The popover itself: a `<dialog popover="auto" aria-modal="false" role="dialog">` with the id
 * the Trigger's `popovertarget` names, placed against the Trigger with CSS Anchor Positioning and
 * wired to Title and Description through `aria-labelledby` / `aria-describedby`. Style it with
 * `:popover-open`; it emits `data-side` / `data-align` but no `data-open`. While shown, those are
 * where the browser placed it (the applied `position-try-fallbacks` option; conventions 13.2),
 * in both modes; otherwise the requested values.
 *
 * In library mode the children render from committed state, so content that suspends keeps the
 * popover closed (and the Trigger pending) until it is ready; `showPopover({ source: trigger })`
 * runs in the layout effect of the commit that mounted them, and a library-driven close runs
 * `hidePopover()` in the commit that ends it. Dismissals are the browser's facts: the native
 * closing `beforetoggle` makes committed state `false` urgently and tells `openChangeAction(false)`
 * (`details.kind: "fact"`); no view transition runs for them. The children stay mounted until the
 * `toggle` ends the hide (and while a CSS exit runs).
 *
 * Owned keys (conventions 1.2): `id`, `popover`, `open`, `aria-modal`, `aria-labelledby` and
 * `aria-describedby` (token-merged), and `data-side` / `data-align` unless `side` is `null`.
 * `role` is a default (`"dialog"`) the consumer may override.
 *
 * @see https://ui.funstack.work/components/popover
 */
export function PopoverPopup({
  side: sideProp = "bottom",
  align: alignProp = "center",
  keepMounted,
  initialFocus,
  transition,
  className,
  style,
  children,
  render,
  ...rest
}: PopoverPopupProps) {
  const ctx = usePopoverContext("Popover.Popup");
  const isLibrary = ctx.mode === "library";
  const { ids } = ctx;

  useJsFreePropWarnings("Popover.Popup", "popover", isLibrary, transition, keepMounted);
  const rendered = useTwoStepMount(ctx, isLibrary, transition);

  const { setElement, renderContent } = usePopoverPopup(ctx, {
    part: "Popover.Popup",
    initialFocus,
    keepMounted,
    transition: isLibrary ? transition : undefined,
    // An interest open (`interestfor`, design 2.9) is held by interest: it closes rather than step
    // out when what is around it hides; any other open returns (conventions 3.9.16.1).
    whenHidden: ({ interestOpen }) => (interestOpen ? "closes" : "returns"),
    // A right- or middle-click outside closes it in every engine (design 7, conventions 3.9.17):
    // a fact with that event in library mode, a plain hide in JS-free mode.
    whileShown: (element, shown) =>
      listenOutsidePress(element, {
        root: isLibrary ? ctx : undefined,
        source: shown.source,
        sparesInvokers: true,
      }),
  });

  // Resolved while shown, in library and JS-free mode alike (it hangs off the element's ref and
  // the platform's `toggle`, not off library state).
  const placement = useAnchoredPlacement({ side: sideProp, align: alignProp });
  const { side, align } = placement;
  const ref = useMergedRefs(setElement, placement.ref);

  const state: PopoverPopupState = { open: ctx.deferred, side, align };

  const content = (s: PopoverPopupState): ReactNode => (
    <PopoverPopupContext value={s}>
      {renderContent(() => resolveStateValue(children, s))}
    </PopoverPopupContext>
  );

  const libraryProps: ComponentPropsWithRef<"dialog"> & DataAttributes = {
    id: ids.popup,
    popover: "auto",
    // Never rendered: `showPopover()` does not set it, and an `open` attribute would show the
    // <dialog> outside the top layer. Owned so a `render` element cannot add it.
    open: undefined,
    // Chromium exposes a <dialog popover> as modal without it (design, Decisions 4).
    "aria-modal": "false",
    // Only the parts that are mounted (conventions 1.1.1); a key without one is omitted.
    ...titleDescriptionRefs(ctx.parts),
    // Not owned with `side={null}`: the stylesheet (or a render element) may set them.
    ...placement.dataAttributes,
  };

  const element = useRender<ComponentPropsWithRef<"dialog">, PopoverPopupState>({
    defaultElement: "dialog",
    render,
    state,
    className,
    // The consumer's style wins over the inline placement (design 8).
    style,
    styleRecipe: placement.styleRecipe,
    children: content,
    // `role` is a default the consumer's `rest` overrides (design 3.3): WebKit implements no
    // minimum role for `[popover]`, and a `<div>` popup needs it.
    props: { role: "dialog", ...rest },
    libraryProps,
    ref,
  });

  const boundary = useTransitionBoundary(
    "Popover.Popup",
    isLibrary ? transition : undefined,
    ctx.instanceType,
    element,
    ctx.deferred,
  );
  // Step one of a closed Popup's two-step mount renders nothing (conventions 5.1).
  return rendered ? boundary : null;
}

PopoverPopup.displayName = "PopoverPopup";
