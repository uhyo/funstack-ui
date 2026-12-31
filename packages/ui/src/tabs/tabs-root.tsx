"use client";
import {
  startTransition,
  use,
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode, RefObject } from "react";
import { flushSync } from "react-dom";
import { createActionDetails } from "../internal/action/action-details.js";
import { dataAttr } from "../internal/data-attr.js";
import { compareDocumentOrder } from "../internal/dom-order.js";
import { instanceTransitionType, transitionTypes } from "../internal/transition-types.js";
import type {
  ActionDetails,
  ChangeAction,
  ChangeReason,
  InferredValue,
  RenderProp,
  StateValue,
} from "../internal/types.js";
import { RevealHoldContext } from "../internal/action/reveal-hold.js";
import { useControllableAction } from "../internal/action/use-controllable-action.js";
import {
  SubmitGateContext,
  newGateScope,
  registerGateOwner,
} from "../internal/form/submit-gate.js";
import { useFormReset } from "../internal/form/use-form-reset.js";
import { useDevWarning } from "../internal/use-dev-warning.js";
import { useKeyedPartPresence } from "../internal/use-part-presence.js";
import { useRender } from "../internal/use-render.js";
import {
  TabsContext,
  TabsPanelDropContext,
  TabsPanelPresenceContext,
  TabsPanelRegisterContext,
} from "./tabs-context.js";
import type { TabsActivationMode, TabsContextValue, TabsOrientation } from "./tabs-context.js";
import { tabId } from "./tabs-ids.js";
import { useRevealPanel } from "./use-reveal-panel.js";

const isDev = process.env.NODE_ENV !== "production";

export type { TabsActivationMode, TabsOrientation } from "./tabs-context.js";

/** Details passed as the second argument of `valueChangeAction`. */
export interface TabsValueChangeDetails extends ActionDetails {
  /**
   * The shared vocabulary (conventions 2.2); Tabs dispatches two of its values.
   * `"activate"`: the user selected the tab (click, Enter/Space, or focus in automatic mode).
   * `"platform"`: the browser revealed a `keepMounted="until-found"` panel through find-in-page or a
   * text fragment (`details.event` is the `beforematch` event), or a submission found its first
   * invalid control in an unselected panel (`details.event` is the `invalid` event, `undefined`
   * for an error from the server).
   */
  readonly reason: ChangeReason;
}

/**
 * State of `Tabs.Root`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface TabsRootState<V extends string = string> {
  /** Optimistic selected value, or `null`. Content rendered from it must not suspend. */
  readonly value: V | null;
  /** An action dispatched through this Tabs is in flight. */
  readonly pending: boolean;
  /** The `orientation` prop. */
  readonly orientation: TabsOrientation;
  /** The `disabled` prop. */
  readonly disabled: boolean;
}

/**
 * Props of `Tabs.Root`.
 *
 * @see https://ui.funstack.work/components/tabs
 */
export interface TabsRootProps<V extends string = string> extends Omit<
  ComponentPropsWithRef<"div">,
  "className" | "style" | "children" | "defaultValue"
> {
  /** Controlled selected value. `null` selects nothing; `undefined` means uncontrolled. */
  value?: V | null;
  /**
   * Initial value in uncontrolled mode.
   *
   * @defaultValue `null` (no panel shown)
   */
  defaultValue?: V | null;
  /**
   * Runs inside the Root's transition whenever the user selects a tab. May be sync or async; a
   * rejection rolls the selection back and is reported to the nearest `ActionErrorProvider`.
   *
   * With `activationMode="automatic"` every arrow key press calls it; prefer `"manual"` when the
   * action awaits a server round trip. A `setState` placed after your own `await` is not a
   * Transition update; wrap it in `startTransition` (React limitation).
   */
  valueChangeAction?: ChangeAction<V, TabsValueChangeDetails>;
  /**
   * Layout and arrow-key axis.
   *
   * @defaultValue `"horizontal"`
   */
  orientation?: TabsOrientation;
  /**
   * `"automatic"`: selection follows focus. `"manual"`: Enter, Space or click selects.
   *
   * @defaultValue `"automatic"`
   */
  activationMode?: TabsActivationMode;
  /**
   * Whether arrow keys wrap from the last tab to the first.
   *
   * @defaultValue `true`
   */
  loop?: boolean;
  /**
   * Disables every Tab (focusable, never dispatches).
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, TabsRootState<InferredValue<V>>>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, TabsRootState<InferredValue<V>>>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, TabsRootState<InferredValue<V>>>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, TabsRootState<InferredValue<V>>>;
}

/** Looks up an element by id in the tree that contains `node` (document or shadow root). */
function findById(node: Node | null, id: string): Element | null {
  const root = node?.getRootNode() ?? (typeof document === "undefined" ? null : document);
  if (root !== null && "getElementById" in root) {
    return (root as Document | ShadowRoot).getElementById(id);
  }
  return null;
}

/**
 * Owns the Tabs state (`value`), the transition, the ids and the context. Renders a `div` with
 * `data-pending` while a selection is in flight (including a suspending panel's wait).
 *
 * Owned keys (conventions 1.5): `data-pending`, `data-orientation`, `data-disabled`.
 *
 * @see https://ui.funstack.work/components/tabs
 */
export function TabsRoot<V extends {} = string>(props: TabsRootProps<V & string>): ReactNode;
export function TabsRoot({
  value,
  defaultValue,
  valueChangeAction,
  orientation = "horizontal",
  activationMode = "automatic",
  loop = true,
  disabled = false,
  className,
  style,
  children,
  render,
  ...rest
}: TabsRootProps) {
  const rootId = useId();
  const rootRef = useRef<HTMLElement | null>(null);

  const { deferred, optimistic, pending, dispatch } = useControllableAction<
    string | null,
    TabsValueChangeDetails
  >({
    controlled: value,
    defaultValue,
    initialValue: null,
    // Only ever dispatched with a string: the Tabs UI cannot deselect.
    action:
      valueChangeAction === undefined
        ? undefined
        : (next, details) => valueChangeAction(next as string, details),
    consumer: { prop: "valueChangeAction", action: valueChangeAction },
    transitionTypes: (next, prev) => {
      if (next === prev) return transitionTypes("tabs");
      // A switch also names this Tabs (conventions 5.1, "The instance type"): the key of a
      // string `transition` on its Panels.
      const instance = instanceTransitionType(rootId);
      // Direction is relative to the committed tab (design 10.2), by DOM order of the two tabs.
      if (next === null || prev === null) return [...transitionTypes("tabs"), instance];
      const prevTab = findById(rootRef.current, tabId(rootId, prev));
      const nextTab = findById(rootRef.current, tabId(rootId, next));
      if (prevTab === null || nextTab === null) return [...transitionTypes("tabs"), instance];
      const direction = compareDocumentOrder(prevTab, nextTab) < 0 ? "next" : "prev";
      return [...transitionTypes("tabs", direction), instance];
    },
    warn: { component: "Tabs.Root", prop: "value" },
    log: { component: "Tabs", state: "value" },
  });
  // `null` is a legitimate default (no panel), but forgetting both props is the likelier cause
  // of an empty Tabs (design/components/tabs.md, resolved question 2).
  useDevWarning(
    value === undefined && defaultValue === undefined,
    isDev &&
      "Tabs.Root: neither `value` nor `defaultValue` was passed, so no tab is selected and no " +
        "panel is shown. Pass `defaultValue`, or `defaultValue={null}` to start with no selection.",
  );

  // Memoised: `dispatch` is stable, so this changes only with the state and the props below.
  // proto: the submit gate (design 5.9). The outermost Root owns the scope and the form.
  const gateParent = use(SubmitGateContext);
  const [ownScope] = useState(newGateScope);
  const [ownTick, setOwnTick] = useState(0);
  const [holding, setHolding] = useState(false);
  const [ownReveal, setOwnReveal] = useState<ReadonlySet<object> | null>(null);
  const gateScope = gateParent?.scope ?? ownScope;
  const gateTick = Math.max(gateParent?.tick ?? 0, ownTick);
  const gateHolding = holding || (gateParent?.holding ?? false);
  const gateReveal = gateParent === null ? ownReveal : gateParent.reveal;
  const gate = useMemo(
    () => ({ scope: gateScope, tick: gateTick, holding: gateHolding, reveal: gateReveal }),
    [gateScope, gateTick, gateHolding, gateReveal],
  );
  const isGateOwner = gateParent === null;
  useLayoutEffect(() => {
    if (!isGateOwner) return;
    return registerGateOwner({
      scope: ownScope,
      form: () => rootRef.current?.closest("form") ?? null,
      bump: setOwnTick,
      holding: (value, reveal = null) => {
        setHolding(value);
        setOwnReveal(reveal);
      },
    });
  }, [isGateOwner, ownScope]);

  const context = useMemo<TabsContextValue>(
    () => ({
      rootId,
      deferred,
      optimistic,
      pending,
      orientation,
      activationMode,
      loop,
      disabled,
      rootRef,
      select: (next, event, reason) => {
        // No-op rule against the optimistic value (conventions 2.3 item 7, design section 9.4).
        if (next === optimistic) return;
        dispatch(next, createActionDetails(event, { reason }));
      },
    }),
    [rootId, deferred, optimistic, pending, orientation, activationMode, loop, disabled, dispatch],
  );

  useRevealPanel(context);

  const state: TabsRootState = {
    value: optimistic,
    pending: pending || holding,
    orientation,
    disabled,
  };

  const element = useRender<ComponentPropsWithRef<"div">, TabsRootState>({
    defaultElement: "div",
    render,
    state,
    className,
    style,
    children,
    props: rest,
    libraryProps: {
      "data-pending": dataAttr(pending || holding),
      "data-orientation": orientation,
      "data-disabled": dataAttr(disabled),
    },
    ref: rootRef,
  });

  return (
    <SubmitGateContext value={gate}>
      <TabsContext value={context}>
        <TabsPanels rootRef={rootRef}>{element}</TabsPanels>
      </TabsContext>
    </SubmitGateContext>
  );
}

TabsRoot.displayName = "TabsRoot";

/**
 * What the Root holds for its Panels and does not render from: which are mounted, for the Tabs'
 * `aria-controls` (design 6, conventions 1.1.1), and that the hidden ones start again (design
 * 5.6). A component of its own below the Root's render: a presence change re-renders this component,
 * which bails out on the unchanged `children` element, and the Tabs that read `has`. The Root's
 * `children`, `render`, `className` and `style` functions do not run again, so no Panel does.
 */
function TabsPanels({
  rootRef,
  children,
}: {
  rootRef: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  const { has, register } = useKeyedPartPresence();
  // A control hidden by `<Activity>` does not hear the reset of its form, and would post what it
  // held. Synchronously, so that no later task can read the old values.
  const [dropping, setDropping] = useState(false);
  useFormReset(rootRef, () => {
    flushSync(() => setDropping(true));
    setDropping(false);
  });
  // An action that starts in a hidden Panel (design 5.7 rule 2). Any update does.
  const holdOuter = use(RevealHoldContext);
  const [, setHolds] = useState(0);
  const hold = useCallback(() => {
    startTransition(() => setHolds((count) => count + 1));
    holdOuter();
  }, [holdOuter]);
  return (
    <TabsPanelRegisterContext value={register}>
      <TabsPanelPresenceContext value={has}>
        <TabsPanelDropContext value={dropping}>
          <RevealHoldContext value={hold}>{children}</RevealHoldContext>
        </TabsPanelDropContext>
      </TabsPanelPresenceContext>
    </TabsPanelRegisterContext>
  );
}
