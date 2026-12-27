"use client";
import { use, useCallback, useMemo, useRef, useState } from "react";
import type {
  ComponentPropsWithRef,
  CSSProperties,
  ReactNode,
  SyntheticEvent,
  ViewTransitionClass,
} from "react";
import { emitEntry } from "../internal/action/event-log.js";
import { useDetailsLog } from "../internal/action/use-details-log.js";
import { useTransitionBoundary } from "../internal/transition-boundary.js";
import { dataAttr } from "../internal/data-attr.js";
import {
  isEcho,
  noteOpen,
  useCommittedOpenRecord,
  useDetailsCheck,
  writeOpen,
} from "../internal/details-summary.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { useDevAdvice } from "../internal/use-dev-warning.js";
import { useRender } from "../internal/use-render.js";
import { AccordionItemContext, AccordionRootContext } from "./accordion-context.js";
import type { AccordionItemContextValue } from "./accordion-context.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * State of `Accordion.Item`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface AccordionItemState<V extends string = string> {
  /** The Item's `value` prop. */
  readonly value: V;
  /**
   * Optimistic open state. `false` in JS-free mode: the browser owns it and React holds no value
   * (conventions 4.1 rule 3); style with `:open` there.
   */
  readonly open: boolean;
  /** This item's open state is changing through an in-flight action. */
  readonly pending: boolean;
  /** Disabled by its own prop or by the Root. */
  readonly disabled: boolean;
}

/**
 * Props of `Accordion.Item`.
 *
 * @see https://ui.funstack.work/components/accordion
 */
export interface AccordionItemProps<V extends string = string> extends Omit<
  ComponentPropsWithRef<"details">,
  "open" | "name" | "onToggle" | "className" | "style" | "children"
> {
  /** Identifies the item in the Root's `value`. Required in both modes. */
  value: V;
  /**
   * JS-free mode only: renders the initial `open` attribute; the browser owns it from then on.
   * Ignored (dev warning) in library mode, where the Root's `defaultValue` / `value` decide.
   *
   * @defaultValue `false`
   */
  defaultOpen?: boolean;
  /**
   * Disables this item: the Trigger renders `aria-disabled` and never toggles. Enforced by a
   * click handler, so in JS-free mode it does not hold before hydration or with JS off.
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /**
   * Library mode only. The class of the `<ViewTransition>` around the `<details>`. A string
   * animates this item's own opens and closes that the library dispatched (the commit that ends
   * the action: the `open` attribute flip, not the optimistic `data-open` flip) and its own mount
   * and unmount: it is keyed on the item's internal instance type, so the other items are not
   * named and do not move with it (they cross-fade with the page). To move them, give every Item
   * the map `{ "fsui-accordion-open": "auto", "fsui-accordion-close": "auto", default: "none" }`
   * and keep the string on the Panel. A controlled `value` the parent changes in its own
   * transition needs a map keyed on `fsui-accordion-open` / `-close` plus `addTransitionType`. A
   * type map is React's, passed as `default` unchanged: it names every Item that has it and that
   * a commit with its types reaches (conventions 5.1), and each of them plays the class, so end
   * it with `default: "none"` and use a class with motion only on a Item no other commit of its
   * kind reaches. Ignored (dev warning) in JS-free mode.
   *
   * Static: setting or unsetting it remounts the element. Any value, `"none"` included, makes a
   * mount or `<Activity>` reveal inside a transition start a document view transition (a ~250 ms
   * page cross-fade that the next transition waits for).
   */
  transition?: ViewTransitionClass;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, AccordionItemState<V>>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, AccordionItemState<V>>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, AccordionItemState<V>>;
  /** Must render a `<details>` element. */
  render?: RenderProp<ComponentPropsWithRef<"details">, AccordionItemState<V>>;
}

/**
 * One accordion entry: the `<details>` element. In library mode its `open` attribute follows
 * committed state and `data-open` / `data-pending` follow optimistic state; in JS-free mode (or
 * outside any Root, as a standalone disclosure) the browser owns `open`.
 *
 * Owned keys (conventions 1.5): `open`, `name`, `onToggle` (library mode), `data-open`,
 * `data-pending`, `data-disabled`.
 *
 * @see https://ui.funstack.work/components/accordion
 */
export function AccordionItem<V extends {} = string>(
  props: AccordionItemProps<V & string>,
): ReactNode;
export function AccordionItem({
  value,
  defaultOpen = false,
  disabled: disabledProp = false,
  transition,
  className,
  style,
  children,
  render,
  ...rest
}: AccordionItemProps) {
  const root = use(AccordionRootContext);
  const isLibrary = root?.mode === "library";
  const disabled = disabledProp || (root?.disabled ?? false);
  // JS-free mode: `false`, the server-rendered closed state React knows (conventions 4.1 rule 3).
  const committedOpen = isLibrary && root.committed.has(value);
  const optimisticOpen = isLibrary && root.optimistic.has(value);
  const rootPending = root?.pending ?? false;
  const pending = isLibrary && rootPending && committedOpen !== optimisticOpen;
  // JS-free mode: the prop React writes never changes after the first render, so React never
  // rewrites the attribute the browser now owns.
  const [staticOpen] = useState(defaultOpen);

  useDevAdvice(
    isLibrary && defaultOpen,
    isDev &&
      "Accordion.Item: `defaultOpen` is ignored in library mode. Use `defaultValue` or `value` on " +
        "Accordion.Root instead.",
  );
  useDevAdvice(
    !isLibrary && transition !== undefined,
    isDev &&
      "Accordion.Item: `transition` has no effect in JS-free mode; the browser toggles the item " +
        "outside any React transition. Animate `::details-content` with CSS instead. To select " +
        "library mode, pass `defaultValue={[]}` (`null` with `exclusive`), `value` or " +
        "`valueChangeAction` to Accordion.Root; an Item outside any Root has no library mode.",
  );

  const registerItem = root?.registerItem;
  const checkElement = useDetailsCheck(
    "Accordion.Item",
    isDev && "toggle, find-in-page, exclusive groups",
  );
  const detailsRef = useRef<HTMLDetailsElement | null>(null);
  // JS-free mode: the browser's toggles as facts, under an EventLogProvider (conventions 16.8).
  // No `value`: React holds no set here. An Item outside any Root logs nothing.
  const attachLog = useDetailsLog(root?.mode === "static", staticOpen, (node, open, reason) =>
    emitEntry(node, () => ({
      kind: "fact",
      component: "Accordion",
      state: "value",
      added: open ? [value] : [],
      removed: open ? [] : [value],
      reason,
      scope: node.scope,
    })),
  );
  const libraryRef = useCallback(
    (element: HTMLDetailsElement) => {
      checkElement?.(element);
      // The known value starts as the DOM value read at attach (design 2.3).
      if (isLibrary) noteOpen(element);
      detailsRef.current = element;
      const unregister = registerItem?.(value, element);
      const detachLog = attachLog?.(element);
      return () => {
        detailsRef.current = null;
        unregister?.();
        detachLog?.();
      };
    },
    [checkElement, registerItem, value, isLibrary, attachLog],
  );
  useCommittedOpenRecord(detailsRef, isLibrary ? committedOpen : undefined);

  // Platform path (design 2.3): the Root reconciles pre-hydration clicks on mount and re-applies
  // committed state once nothing is in flight; this handler reports the browser's own flips.
  const onToggle = isLibrary
    ? (event: SyntheticEvent<HTMLDetailsElement>) => {
        const element = event.currentTarget;
        // Read `details.open`, never `ToggleEvent.newState`: `toggle` is coalesced. An echo is
        // recognised by the known value (the library's last write or read), not by committed
        // or intended state, which the browser can bring the DOM back to by itself.
        if (isEcho(element)) return;
        noteOpen(element); // a platform change: now known
        if (disabled) {
          // A disabled item cannot be opened by the browser either; close it again now or, while
          // an action is in flight, when the Root re-applies committed state.
          if (!rootPending) writeOpen(element, committedOpen);
          return;
        }
        root.dispatchFromDom(value, element.open, event.nativeEvent);
      }
    : undefined;

  const state: AccordionItemState = { value, open: optimisticOpen, pending, disabled };
  const dispatch = root?.dispatch;
  const registerTrigger = root?.registerTrigger;
  const instanceType = useMemo(() => root?.instanceTypeOf(value) ?? "", [root, value]);
  // Memoised: changes only with this item's own values, not with every Root change.
  const itemContext = useMemo<AccordionItemContextValue>(
    () => ({
      value,
      disabled,
      committedOpen,
      optimisticOpen,
      pending,
      library: isLibrary,
      dispatch,
      registerTrigger,
      instanceType,
    }),
    [
      value,
      disabled,
      committedOpen,
      optimisticOpen,
      pending,
      isLibrary,
      dispatch,
      registerTrigger,
      instanceType,
    ],
  );

  const element = useRender<ComponentPropsWithRef<"details">, AccordionItemState>({
    defaultElement: "details",
    render,
    state,
    className,
    style,
    children,
    ref: libraryRef,
    props: rest,
    // Library-controlled layer: `open`, `name` and `onToggle` are owned by the library in at
    // least one mode, so a `render` element cannot override them either (conventions 1.2).
    libraryProps: {
      open: isLibrary ? committedOpen : staticOpen,
      // A click before hydration changes `open` under React's feet in both modes; the mismatch is
      // expected and reconciled (library mode) or the browser's business (JS-free mode).
      suppressHydrationWarning: true,
      // Owned in both modes: in library mode there is one writer of `open`, so a render element's
      // `name` (a second, platform-level writer) is removed.
      name: !isLibrary ? root?.name : undefined,
      // Only installed in library mode; owning the key in static mode would strip a render
      // element's own `onToggle`.
      ...(isLibrary && { onToggle }),
      "data-open": dataAttr(optimisticOpen),
      "data-pending": dataAttr(pending),
      "data-disabled": dataAttr(disabled),
    },
  });

  return useTransitionBoundary(
    "Accordion.Item",
    isLibrary ? transition : undefined,
    instanceType,
    <AccordionItemContext value={itemContext}>{element}</AccordionItemContext>,
    committedOpen,
  );
}

AccordionItem.displayName = "AccordionItem";
