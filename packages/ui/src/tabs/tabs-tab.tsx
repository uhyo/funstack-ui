"use client";
import { use } from "react";
import type {
  ComponentPropsWithRef,
  CSSProperties,
  FocusEvent,
  KeyboardEvent,
  MouseEvent,
  ReactNode,
} from "react";
import { dataAttr } from "../internal/data-attr.js";
import type { RenderProp, StateValue } from "../internal/types.js";
import { availability, rendersButton, useRender } from "../internal/use-render.js";
import { TabsListContext, TabsPanelPresenceContext, useTabsContext } from "./tabs-context.js";
import type { TabsOrientation } from "./tabs-context.js";
import { anchorName, panelId, tabId } from "./tabs-ids.js";

/**
 * State of `Tabs.Tab`, passed to the function forms of `className`, `style`, `children` and
 * `render`.
 */
export interface TabsTabState<V extends string = string> {
  /** The Tab's `value` prop. */
  readonly value: V;
  /** Optimistic: true as soon as the user selects this tab, before the action settles. */
  readonly selected: boolean;
  /** The Root is pending and this tab is the optimistic target. */
  readonly pending: boolean;
  /** Disabled by its own prop or by the Root. */
  readonly disabled: boolean;
  /** The Root's `orientation`. */
  readonly orientation: TabsOrientation;
}

/**
 * Props of `Tabs.Tab`.
 *
 * @see https://ui.funstack.work/components/tabs
 */
export interface TabsTabProps<V extends string = string> extends Omit<
  ComponentPropsWithRef<"button">,
  | "onClick"
  | "onKeyDown"
  | "onFocus"
  | "id"
  | "value"
  | "role"
  | "type"
  | "tabIndex"
  | "aria-selected"
  | "aria-disabled"
  | "focusgroupstart"
  | "className"
  | "style"
  | "children"
> {
  /** The value this tab selects. Must be unique within the Root. */
  value: V;
  /**
   * Focusable but inert: `aria-disabled="true"`, never dispatches. A click runs no `onClick`
   * (the `render` element's included) and is cancelled, so a disabled Tab that is a link does
   * not navigate. A `render` element's `disabled` disables the Tab too (conventions 3.6.2).
   *
   * @defaultValue `false`
   */
  disabled?: boolean;
  /** Class name, or a function of the part's state that returns one. */
  className?: StateValue<string | undefined, TabsTabState<V>>;
  /** Inline style, or a function of the part's state that returns one. */
  style?: StateValue<CSSProperties | undefined, TabsTabState<V>>;
  /** Rendered from optimistic state; must not suspend. */
  children?: StateValue<ReactNode, TabsTabState<V>>;
  /** Replace the default `<button>` (element form) or take over rendering (function form). */
  render?: RenderProp<ComponentPropsWithRef<"button">, TabsTabState<V>>;
}

function isActivationKey(event: KeyboardEvent): boolean {
  return (
    (event.key === "Enter" || event.key === " ") &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey
  );
}

/** Focus came from another element inside the tab's own tablist (not from the list itself). */
function movedWithinList(event: FocusEvent<HTMLElement>): boolean {
  const list = event.currentTarget.closest('[role="tablist"]');
  const from = event.relatedTarget;
  return list !== null && from instanceof Node && from !== list && list.contains(from);
}

/**
 * A `button[role=tab]`. Renders the optimistic selection (`aria-selected`, `data-selected`,
 * roving `tabindex`) and carries `anchor-name` for the Indicator. Names its Panel through
 * `aria-controls` only while a `Tabs.Panel` with its `value` is mounted, whatever the selection:
 * the target of a pending switch names it from the commit that mounts the Panel. No `transition`
 * prop: everything it renders is optimistic (conventions 5.1); animate the selection with a CSS
 * `transition` on `[data-selected]`, or wrap the content in your own `<ViewTransition>` keyed on
 * `fsui-tabs`.
 *
 * Owned keys (conventions 1.5): `role`, `type` (on a `<button>`), `id`, `aria-selected`,
 * `aria-controls` (token-merged, while its Panel is mounted), `aria-disabled`, `disabled` (never
 * rendered), `tabIndex`,
 * `focusgroupstart` (on the selected Tab with `experimental_focusGroup`, removed otherwise),
 * `data-selected`, `data-pending`, `data-disabled`, `data-orientation`, `onClick`, `onKeyDown`,
 * `onFocus`; while disabled, also `commandfor`, `command` and `popoverTarget`, removed
 * (conventions 3.6.2 rule 5).
 *
 * @see https://ui.funstack.work/components/tabs
 */
export function TabsTab<V extends {} = string>(props: TabsTabProps<V & string>): ReactNode;
export function TabsTab({
  value,
  disabled: disabledProp = false,
  className,
  style,
  children,
  render,
  ...rest
}: TabsTabProps) {
  const ctx = useTabsContext("Tabs.Tab");
  const listCtx = use(TabsListContext);
  const panelMounted = use(TabsPanelPresenceContext)(value);
  const selected = ctx.optimistic === value;
  const pending = ctx.pending && selected;
  // The Tab's, the Root's, its `render` element's or an outer part's (conventions 3.6.2).
  const avail = availability(rest, render, { disabled: ctx.disabled || disabledProp });
  const { disabled, unavailable } = avail;
  const anchor = anchorName(ctx.rootId, value);

  const state: TabsTabState = {
    value,
    selected,
    pending,
    disabled,
    orientation: ctx.orientation,
  };

  const element = useRender<ComponentPropsWithRef<"button">, TabsTabState>({
    defaultElement: "button",
    render,
    state,
    className,
    // `anchor-name` sits under the consumer's style: the consumer wins (design 13.5).
    style,
    libraryStyle: { anchorName: anchor } as CSSProperties,
    styleId: tabId(ctx.rootId, value),
    children,
    // `type="button"` only on a real button (no form submission); an `<a>` must not get it.
    props: rendersButton(render) ? { ...rest, type: "button" } : rest,
    libraryProps: {
      role: "tab",
      id: tabId(ctx.rootId, value),
      "aria-selected": selected,
      // Only while its Panel is mounted, whatever `aria-selected`; omitted otherwise, never
      // `undefined`, so a consumer's own tokens stay (design 6, conventions 1.1.1 and 1.2).
      ...(panelMounted ? { "aria-controls": panelId(ctx.rootId, value) } : {}),
      "aria-disabled": disabled ? true : undefined,
      // A disabled Tab stays focusable: a `render` element's (or an outer part's) native
      // `disabled` disables the Tab (above) and is never rendered (conventions 3.6.2 rule 3).
      disabled: undefined,
      // Roving tabindex, except on the native `focusgroup` path, where the browser owns the tab
      // stop and a negative tabindex would take the Tab out of the group (TabsListContextValue).
      tabIndex: selected ? 0 : listCtx?.nativeFocusgroup ? undefined : -1,
      // Always rendered with the flag (inert where unsupported), so markup is stable; owned as
      // `undefined` without it (conventions 1.5).
      focusgroupstart: listCtx?.focusgroup === true && selected ? "" : undefined,
      "data-selected": dataAttr(selected),
      "data-pending": dataAttr(pending),
      "data-disabled": dataAttr(disabled),
      "data-orientation": ctx.orientation,
      // Replaced by `cancelClick` while unavailable, so a disabled link Tab does not navigate
      // (conventions 3.6.2).
      onClick: (event: MouseEvent<HTMLButtonElement>) => {
        ctx.select(value, event.nativeEvent, "activate");
      },
      // Enter and Space are handled on keydown so a `render`ed non-button element (a link)
      // behaves the same; `preventDefault` also stops the native click / navigation.
      onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => {
        if (!isActivationKey(event)) return;
        event.preventDefault();
        if (unavailable) return;
        ctx.select(value, event.nativeEvent, "activate");
      },
      // Automatic activation is selection-follows-focus (design 4.1), but only for focus that
      // moves between tabs inside this list (the arrow-key path, the native `focusgroup` path,
      // programmatic movement). Focus entering from outside never selects: the Tab key, window
      // re-activation, focus restore, `autoFocus`, and the List's own redirect when no tab is the
      // tab stop. A click still selects through `onClick`.
      onFocus: (event: FocusEvent<HTMLButtonElement>) => {
        if (ctx.activationMode !== "automatic" || unavailable || selected) return;
        if (!movedWithinList(event)) return;
        ctx.select(value, event.nativeEvent, "activate");
      },
    },
    unavailable,
  });

  return element;
}

TabsTab.displayName = "TabsTab";
