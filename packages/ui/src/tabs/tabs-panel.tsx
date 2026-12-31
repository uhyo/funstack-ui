"use client";
import { Activity, use, useLayoutEffect, useRef, useState } from "react";
import type { ComponentPropsWithRef, CSSProperties, ReactNode, ViewTransitionClass } from "react";
import { useTransitionBoundary } from "../internal/transition-boundary.js";
import { instanceTransitionType } from "../internal/transition-types.js";
import { dataAttr } from "../internal/data-attr.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { HIDDEN_ATTRIBUTE_PANEL, usePanelLayer } from "../internal/overlay/layer-gate.js";
import { useMergedRefs } from "../internal/use-merged-refs.js";
import { resolveStateValue, useRender } from "../internal/use-render.js";
import { useUntilFound } from "./use-until-found.js";
import {
  TabsPanelRegisterContext,
  TabsPlainHidingContext,
  useTabsContext,
} from "./tabs-context.js";
import type { TabsContextValue, TabsOrientation } from "./tabs-context.js";
import { panelId, tabId } from "./tabs-ids.js";

/**
 * State of `Tabs.Panel`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface TabsPanelState<V extends string = string> {
  /** The Panel's `value` prop. */
  readonly value: V;
  /**
   * The deferred committed selection (conventions 3.2): true once the action has resolved, or
   * the deferred render after an urgent switch, and the render has committed.
   */
  readonly selected: boolean;
  /** The Root's `orientation` (`data-orientation`). */
  readonly orientation: TabsOrientation;
  /** The Root's `disabled` (`data-disabled`), as on an Accordion or Collapsible Panel. */
  readonly disabled: boolean;
}

/**
 * Props of `Tabs.Panel`.
 *
 * @see https://ui.funstack.work/components/tabs
 */
export interface TabsPanelProps<V extends string = string> extends Omit<
  ComponentPropsWithRef<"div">,
  "id" | "hidden" | "role" | "className" | "style" | "children"
> {
  /** The tab value this panel belongs to. */
  value: V;
  /**
   * What happens while this panel is not the committed selection.
   * - absent (default): the panel is not rendered until it is first selected. From then on it
   *   stays mounted, hidden by `<Activity mode="hidden">`: DOM and state are preserved, effects
   *   are stopped. In a form around the Tabs it is hidden by the `hidden` attribute instead, and
   *   its effects run, so that a submission posts what the page shows.
   * - `false`: the panel is not rendered, and its state is lost when another tab is selected.
   * - `true`: as the default, and also rendered before its first selection and in
   *   server-rendered HTML. Content that suspends there holds the page, so give it a `<Suspense>`.
   * - `"until-found"`: rendered with `hidden="until-found"`: DOM, state and effects stay live,
   *   the content is in server-rendered HTML, and find-in-page or a text fragment selects the
   *   tab (`details.reason === "platform"`).
   *
   * In a form, the controls of every mounted panel are validated, submitted and reset.
   */
  keepMounted?: boolean | "until-found";
  /**
   * The class of the Panel's `<ViewTransition>`. Default: no boundary. A string animates this
   * Tabs' own switches and the Panel's own mount, unmount and `<Activity>` reveal: it is keyed on
   * the Tabs Root's internal instance type, so another Tabs on the page, an unrelated commit and
   * content that changes inside the selected Panel start no view transition through it (a mount
   * or reveal still animates whatever caused it). A controlled `value` the parent changes in its
   * own transition needs a map keyed on `fsui-tabs` (or `fsui-tabs-next` / `-prev`) plus
   * `addTransitionType("fsui-tabs")` in that transition. A type map is React's, passed as
   * `default` unchanged: it names every Panel that has it and that a commit with its types
   * reaches (conventions 5.1), and each of them plays the class, so end it with `default: "none"`
   * and use a class with motion only on a Panel no other commit of its kind reaches.
   *
   * Static: setting or unsetting it remounts the element. Any value, `"none"` included, makes a
   * mount or `<Activity>` reveal inside a transition start a document view transition (a ~250 ms
   * page cross-fade that the next transition waits for).
   */
  transition?: ViewTransitionClass;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, TabsPanelState<V>>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, TabsPanelState<V>>;
  /** Content, or a function of the part's state. */
  children?: StateValue<ReactNode, TabsPanelState<V>>;
  /** Replace the default `<div>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"div">, TabsPanelState<V>>;
}

/**
 * A `div[role=tabpanel]`. Renders the **deferred committed** selection (conventions 3.2), so a
 * newly selected panel that suspends keeps the current panel on screen while the Root shows
 * `data-pending`, whether the switch was a transition or an urgent write.
 *
 * Owned keys (conventions 1.5): `role`, `id`, `aria-labelledby` (token-merged), `data-selected`,
 * `data-orientation`, `data-disabled`, `hidden`.
 *
 * @see https://ui.funstack.work/components/tabs
 */
export function TabsPanel<V extends {} = string>(props: TabsPanelProps<V & string>): ReactNode;
export function TabsPanel(props: TabsPanelProps) {
  const ctx = useTabsContext("Tabs.Panel");
  const { value, keepMounted } = props;
  const selected = ctx.deferred === value;
  const plain = use(TabsPlainHidingContext);
  /** Selected once: the default Panel stays mounted. */
  const [visited, setVisited] = useState(selected);
  if (selected && !visited) setVisited(true);

  if (keepMounted === "until-found") {
    return <PanelElement {...props} ctx={ctx} selected={selected} untilFound />;
  }
  if (keepMounted === false) {
    return selected ? <PanelElement {...props} ctx={ctx} selected untilFound={false} /> : null;
  }
  if (!selected && !visited && keepMounted !== true) return null;
  // Hidden by the `<Activity>`, the mode only changes when `deferred` does, i.e. in the Root's
  // transition or in the deferred render, so the nested `<ViewTransition>` gets enter / exit
  // (conventions 5.5). The `<Activity>` is there with plain hiding too: the way of hiding can change
  // (design 5.4 points 2 and 4), and nothing is mounted again.
  return (
    <Activity mode={selected || plain ? "visible" : "hidden"}>
      <PanelElement {...props} ctx={ctx} selected={selected} untilFound={false} plain={plain} />
    </Activity>
  );
}

TabsPanel.displayName = "TabsPanel";

interface PanelElementProps extends TabsPanelProps {
  ctx: TabsContextValue;
  selected: boolean;
  untilFound: boolean;
  /** Hidden by the `hidden` attribute with `display: none` (design 5.4), its effects running. */
  plain?: boolean;
}

/** Split out so that an unrendered panel resolves none of its function props. */
function PanelElement({
  ctx,
  selected,
  untilFound,
  plain = false,
  value,
  keepMounted: _keepMounted,
  transition,
  className,
  style,
  children,
  render,
  ...rest
}: PanelElementProps) {
  // Every `keepMounted` mode renders through here, so its Tab references it (design 6). An
  // unrendered default Panel never registers; a hidden `<Activity>` disconnects the effect
  // (conventions 1.1.1 "Hidden content").
  const registerPanel = use(TabsPanelRegisterContext);
  useLayoutEffect(() => registerPanel(value), [registerPanel, value]);
  // Author CSS overrides the attribute. The `style` below is enough against most of it, and it is
  // there before the effects of the content and in the server HTML; this is for `!important`.
  const panelRef = useRef<HTMLDivElement>(null);
  const plainHidden = plain && !selected;
  useLayoutEffect(() => {
    if (!plainHidden) return;
    const style = panelRef.current?.style;
    style?.setProperty("display", "none", "important");
    return () => {
      // Unless React has written the Panel's own by now.
      if (style?.getPropertyPriority("display") === "important") style.removeProperty("display");
    };
  }, [plainHidden]);

  const untilFoundRef = useUntilFound<HTMLDivElement>({
    // Not while this panel is the optimistic target: the browser has revealed it (or the user
    // selected its tab) and the action is pending; re-hiding it would undo the reveal. A
    // rejection or veto reverts the optimistic value, which re-activates the hook.
    active: untilFound && !selected && ctx.optimistic !== value,
    onMatch: (event) => ctx.select(value, event, "platform"),
  });

  const state: TabsPanelState = {
    value,
    selected,
    orientation: ctx.orientation,
    disabled: ctx.disabled,
  };

  // The `hidden` attribute hides the content with its effects running: the Panel is a layer for the
  // popups inside (conventions 3.9.16, design 5.1). An `<Activity>` panel needs none: the Popups
  // inside notice it themselves (nested-popups.md 3).
  const layer = usePanelLayer(HIDDEN_ATTRIBUTE_PANEL, untilFound || plain);
  const refs = useMergedRefs<HTMLDivElement>(
    panelRef,
    untilFound ? untilFoundRef : undefined,
    layer.ref,
  );

  const element = useRender<ComponentPropsWithRef<"div">, TabsPanelState>({
    defaultElement: "div",
    render,
    state,
    className,
    style: plainHidden ? (s) => ({ ...resolveStateValue(style, s), display: "none" }) : style,
    children: (s) => layer.provide(resolveStateValue(children, s)),
    // `tabIndex` defaults to 0 (APG: the panel is a tab stop) and passes through.
    props: { tabIndex: 0, ...rest },
    libraryProps: {
      role: "tabpanel",
      id: panelId(ctx.rootId, value),
      "aria-labelledby": tabId(ctx.rootId, value),
      "data-selected": dataAttr(selected),
      "data-orientation": ctx.orientation,
      "data-disabled": dataAttr(ctx.disabled),
      // Boolean form for SSR; `useUntilFound` upgrades it to "until-found" (conventions 7.4).
      hidden: untilFound ? !selected : plainHidden || undefined,
    },
    ref: refs,
  });

  return useTransitionBoundary(
    "Tabs.Panel",
    transition,
    instanceTransitionType(ctx.rootId),
    element,
    ctx.deferred,
  );
}
