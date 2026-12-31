"use client";
import { Activity, use, useLayoutEffect, useState } from "react";

const GAPS_VISITED = (globalThis as { GAPS_VISITED?: boolean }).GAPS_VISITED !== false;
import type { ComponentPropsWithRef, CSSProperties, ReactNode, ViewTransitionClass } from "react";
import { useTransitionBoundary } from "../internal/transition-boundary.js";
import { instanceTransitionType } from "../internal/transition-types.js";
import { dataAttr } from "../internal/data-attr.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { UNTIL_FOUND_PANEL, usePanelLayer } from "../internal/overlay/layer-gate.js";
import { useMergedRefs } from "../internal/use-merged-refs.js";
import { resolveStateValue, useRender } from "../internal/use-render.js";
import { useUntilFound } from "./use-until-found.js";
import { TabsPanelRegisterContext, TabsResetContext, useTabsContext } from "./tabs-context.js";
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
   * - `false` (default): the panel is not rendered.
   * - `true`: rendered inside `<Activity mode="hidden">`: DOM and state are preserved, effects
   *   are stopped, content is pre-rendered at low priority. Not part of server-rendered HTML.
   * - `"until-found"`: rendered with `hidden="until-found"`: DOM, state and effects stay live,
   *   the content is in server-rendered HTML, and find-in-page or a text fragment selects the
   *   tab (`details.reason === "platform"`).
   *
   * @defaultValue `false`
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
  const { value, keepMounted = false } = props;
  const selected = ctx.deferred === value;

  // proto dev/gaps: a panel that was shown stays mounted, hidden, unless `keepMounted={false}`
  // is written out (`GAPS_VISITED`, the prototype's switch for the default).
  const [visited, setVisited] = useState(selected);
  if (selected && !visited) setVisited(true);
  // proto dev/gaps: a reset of the form around the Tabs while this panel is hidden. A default
  // panel is as if never selected; a `keepMounted` one is dropped for this render (so at once)
  // and mounted again by the next, `GAPS_RESET` "key" only changes the key instead.
  const resets = use(TabsResetContext);
  const [seen, setSeen] = useState(resets);
  const [generation, setGeneration] = useState(0);
  const [dropped, setDropped] = useState(false);
  useLayoutEffect(() => {
    if (dropped) setDropped(false);
  }, [dropped]);
  if (seen !== resets) {
    setSeen(resets);
    if (!selected) {
      setGeneration(resets);
      if (props.keepMounted === undefined) setVisited(false);
      if ((globalThis as { GAPS_RESET?: string }).GAPS_RESET !== "key") setDropped(true);
    }
  }
  if (keepMounted === false && !(GAPS_VISITED && props.keepMounted === undefined)) {
    return selected ? <PanelElement {...props} ctx={ctx} selected untilFound={false} /> : null;
  }
  if (keepMounted === false) {
    if (!selected && (!visited || dropped)) return null;
    return (
      <Activity mode={selected ? "visible" : "hidden"}>
        <PanelElement
          key={generation}
          {...props}
          ctx={ctx}
          selected={selected}
          untilFound={false}
        />
      </Activity>
    );
  }
  if (keepMounted === true) {
    // The mode only changes when `deferred` does, i.e. in the Root's transition or in the
    // deferred render, so the nested `<ViewTransition>` gets enter / exit (conventions 5.5).
    if (dropped) return null;
    return (
      <Activity mode={selected ? "visible" : "hidden"}>
        <PanelElement
          key={generation}
          {...props}
          ctx={ctx}
          selected={selected}
          untilFound={false}
        />
      </Activity>
    );
  }
  return <PanelElement {...props} ctx={ctx} selected={selected} untilFound />;
}

TabsPanel.displayName = "TabsPanel";

interface PanelElementProps extends TabsPanelProps {
  ctx: TabsContextValue;
  selected: boolean;
  untilFound: boolean;
}

/** Split out so that an unrendered panel resolves none of its function props. */
function PanelElement({
  ctx,
  selected,
  untilFound,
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

  // `hidden="until-found"` hides the content with its effects running: the Panel is a layer for
  // the popups inside (conventions 3.9.16, design 5.1). An `<Activity>` panel needs none: the
  // Popups inside notice it themselves (nested-popups.md 3).
  const layer = usePanelLayer(UNTIL_FOUND_PANEL, untilFound);
  const untilFoundRefs = useMergedRefs<HTMLDivElement>(untilFoundRef, layer.ref);

  const element = useRender<ComponentPropsWithRef<"div">, TabsPanelState>({
    defaultElement: "div",
    render,
    state,
    className,
    style,
    children: (s) => layer.provide(resolveStateValue(children, s)),
    // `tabIndex` defaults to 0 (APG: the panel is a tab stop) and passes through.
    props: { tabIndex: 0, ...rest },
    libraryProps: {
      role: "tabpanel",
      id: panelId(ctx.rootId, value),
      "aria-labelledby": tabId(ctx.rootId, value),
      "data-selected": dataAttr(selected),
      // proto dev/gaps: the Root finds the panel of an invalid control by this.
      "data-fsui-panel": value,
      "data-orientation": ctx.orientation,
      "data-disabled": dataAttr(ctx.disabled),
      // Boolean form for SSR; `useUntilFound` upgrades it to "until-found" (conventions 7.4).
      hidden: untilFound ? !selected : undefined,
    },
    ref: untilFound ? untilFoundRefs : undefined,
  });

  return useTransitionBoundary(
    "Tabs.Panel",
    transition,
    instanceTransitionType(ctx.rootId),
    element,
    ctx.deferred,
  );
}
