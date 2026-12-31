"use client";
import { createContext, use } from "react";
import type { RefObject } from "react";
import type { ChangeReason, Orientation } from "../internal/types.js";

/** The layout and arrow-key axis of a Tabs. */
export type TabsOrientation = Orientation;
/**
 * `"automatic"`: selection follows focus. `"manual"`: arrow keys only move focus; Enter, Space or a
 * click selects.
 */
export type TabsActivationMode = "automatic" | "manual";

export interface TabsContextValue {
  readonly rootId: string;
  /** The deferred committed value (conventions 3.2): Panels render this. */
  readonly deferred: string | null;
  /** Optimistic value: Tabs and the Indicator render this. */
  readonly optimistic: string | null;
  readonly pending: boolean;
  readonly orientation: TabsOrientation;
  readonly activationMode: TabsActivationMode;
  readonly loop: boolean;
  readonly disabled: boolean;
  /** The Root's element. */
  readonly rootRef: RefObject<HTMLElement | null>;
  /** Dispatches a change. No-op if `value` is the optimistic value. Never checks `disabled`. */
  readonly select: (value: string, event: Event | undefined, reason: ChangeReason) => void;
}

export const TabsContext = createContext<TabsContextValue | null>(null);

/**
 * Whether a Panel with this `value` is mounted (`true` for every value until the Root's first
 * commit). Read by `Tabs.Tab` only, so a presence change re-renders the Tabs and no Panel. The
 * presence lives in `TabsPanelPresence`, below the Root's own render, so a change does not
 * re-run the Root's function `children` either (design 6 "Mechanism").
 */
export const TabsPanelPresenceContext = createContext<(value: string) => boolean>(() => true);

/**
 * Stable. A Panel's element registers its `value` from a layout effect, so its Tab references it
 * (`useKeyedPartPresence`; design 6, conventions 1.1.1).
 */
export const TabsPanelRegisterContext = createContext<(value: string) => () => void>(
  () => () => {},
);

/**
 * `true` for one render after a reset of the form around the Tabs: a Panel hidden by `<Activity>`
 * is dropped in it (design 5.6). Read by the Panels only.
 */
export const TabsPanelDropContext = createContext(false);

/** What a Tabs.List tells its Tabs about `experimental_focusGroup`. */
export interface TabsListContextValue {
  /** `experimental_focusGroup` is on: the selected Tab carries `focusgroupstart`. */
  readonly focusgroup: boolean;
  /**
   * The flag is on and the engine implements `focusgroup` (`useNativeFocusgroup`: false during
   * SSR and hydration). Unselected Tabs then drop `tabindex="-1"`: Chromium leaves an element with
   * a negative tabindex out of the focusgroup, so roving tabindex would disable the native arrows.
   */
  readonly nativeFocusgroup: boolean;
}

export const TabsListContext = createContext<TabsListContextValue | null>(null);

export function useTabsContext(part: string): TabsContextValue {
  const context = use(TabsContext);
  if (context === null) {
    throw new Error(`${part} must be rendered inside a Tabs.Root.`);
  }
  return context;
}

/**
 * proto: a `<form>` surrounds the Tabs: kept panels are hidden by the `hidden` attribute, with
 * their `<Activity>` visible, so that their content renders with the page.
 */
export const TabsFormModeContext = createContext(false);

/** proto switch: on unless `FORM_MODE === false`; `VITE_FORM_MODE=0` turns it off for a run. */
export function formModeOn(): boolean {
  const g = (globalThis as { FORM_MODE?: boolean }).FORM_MODE;
  if (g !== undefined) return g;
  return (import.meta as { env?: Record<string, string> }).env?.VITE_FORM_MODE === "1";
}
