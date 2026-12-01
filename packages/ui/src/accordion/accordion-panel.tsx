"use client";
import { use } from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode, ViewTransitionClass } from "react";
import { useTransitionBoundary } from "../internal/transition-boundary.js";
import { dataAttr } from "../internal/data-attr.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { DETAILS_PANEL, usePanelLayer } from "../internal/overlay/layer-gate.js";
import { useDevAdvice } from "../internal/use-dev-warning.js";
import { resolveStateValue, useRender } from "../internal/use-render.js";
import { AccordionItemContext } from "./accordion-context.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * State of `Accordion.Panel`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface AccordionPanelState {
  /** The enclosing Item's `value`. */
  readonly value: string;
  /** Committed open state. `false` in JS-free mode (conventions 4.1 rule 3). */
  readonly open: boolean;
  /** The enclosing Item is disabled (by its own prop or by the Root). */
  readonly disabled: boolean;
}

/**
 * Props of `Accordion.Panel`.
 *
 * @see https://ui.funstack.work/components/accordion
 */
export interface AccordionPanelProps extends Omit<
  ComponentPropsWithRef<"div">,
  "className" | "style" | "children"
> {
  /**
   * Library mode only. The class of the `<ViewTransition>` around the panel's `div`. A string
   * animates content that mounts or changes in this item's own opens and closes (the commit that
   * ends the action), and the Panel's own mount and unmount; it is keyed on the item's internal
   * instance type, so another item's change and a change inside the Panel in a commit of its own
   * (a Slider step) start no view transition through it. A controlled `value` the parent changes
   * in its own transition needs a map keyed on `fsui-accordion-open` / `-close` plus
   * `addTransitionType`. A type map is React's, passed as `default` unchanged: it names every
   * Panel that has it and that a commit with its types reaches (conventions 5.1), and each of
   * them plays the class, so end it with `default: "none"` and use a class with motion only on a
   * Panel no other commit of its kind reaches.
   *
   * Static: setting or unsetting it remounts the element. Any value, `"none"` included, makes a
   * mount or `<Activity>` reveal inside a transition start a document view transition (a ~250 ms
   * page cross-fade that the next transition waits for).
   */
  transition?: ViewTransitionClass;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, AccordionPanelState>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, AccordionPanelState>;
  /**
   * Always mounted (closed `<details>` content stays in the DOM, indexable and searchable). The
   * function form receives committed `open`, which is how content is mounted lazily and how
   * suspending content keeps the item closed until it is ready.
   */
  children?: StateValue<ReactNode, AccordionPanelState>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, AccordionPanelState>;
}

/**
 * The item's content region: a `div` inside the `<details>`, after the Trigger. Its visibility
 * is the parent's `open` attribute (`details:open > .panel`); it renders committed state.
 *
 * Owned keys (conventions 1.5): `data-disabled`.
 *
 * @see https://ui.funstack.work/components/accordion
 */
export function AccordionPanel({
  transition,
  className,
  style,
  children,
  render,
  ...rest
}: AccordionPanelProps) {
  // Only the Item's context (memoised per item).
  const item = use(AccordionItemContext);
  if (item === null) {
    throw new Error("Accordion.Panel must be rendered inside an Accordion.Item.");
  }
  const isLibrary = item.library;

  useDevAdvice(
    !isLibrary && transition !== undefined,
    isDev &&
      "Accordion.Panel: `transition` has no effect in JS-free mode; the browser toggles the item " +
        "outside any React transition. To select library mode, pass `defaultValue={[]}` " +
        "(`null` with `exclusive`), `value` or `valueChangeAction` to Accordion.Root; an Item " +
        "outside any Root has no library mode.",
  );

  const state: AccordionPanelState = {
    value: item.value,
    open: item.committedOpen,
    disabled: item.disabled,
  };

  // A closed item hides the content with its effects running: the Panel is a layer for the
  // popups inside (conventions 3.9.16, design 4.4), in both modes.
  const layer = usePanelLayer(DETAILS_PANEL);

  const element = useRender<ComponentPropsWithRef<"div">, AccordionPanelState>({
    defaultElement: "div",
    render,
    state,
    className,
    style,
    children: (s) => layer.provide(resolveStateValue(children, s)),
    props: rest,
    libraryProps: {
      "data-disabled": dataAttr(item.disabled),
    },
    ref: layer.ref,
  });

  return useTransitionBoundary(
    "Accordion.Panel",
    isLibrary ? transition : undefined,
    item?.instanceType ?? "",
    element,
    item?.committedOpen ?? false,
  );
}

AccordionPanel.displayName = "AccordionPanel";
