"use client";
import { createContext } from "react";

/**
 * "static": JS-free mode, the browser owns `open`. "library": `open` is driven by React
 * committed state inside the Root's transition (design section 2).
 */
export type AccordionMode = "static" | "library";

export interface AccordionRootContextValue {
  readonly mode: AccordionMode;
  readonly exclusive: boolean;
  /** `name` for every `<details>`; set only in static exclusive mode. */
  readonly name: string | undefined;
  readonly disabled: boolean;
  readonly pending: boolean;
  /** Committed open set (library mode). Empty in static mode. */
  readonly committed: ReadonlySet<string>;
  /** Optimistic open set (library mode). Empty in static mode. */
  readonly optimistic: ReadonlySet<string>;
  /** A Trigger was activated: compute `next` from the optimistic set and dispatch. */
  readonly dispatch: (item: string, open: boolean, event: Event | undefined) => void;
  /** The browser changed `details.open`: compute `next` from the DOM and dispatch (design 2.3). */
  readonly dispatchFromDom: (item: string, open: boolean, event: Event | undefined) => void;
  /** Items register their `<details>` so `dispatchFromDom` can read every item's DOM state. */
  readonly registerItem: (value: string, element: HTMLDetailsElement) => () => void;
  /** Triggers register their `<summary>` for arrow-key navigation (design section 5). */
  readonly registerTrigger: (element: HTMLElement) => () => void;
  /** An item's instance type (conventions 5.1), from its `value` (stable). */
  readonly instanceTypeOf: (item: string) => string;
}

export const AccordionRootContext = createContext<AccordionRootContextValue | null>(null);

export interface AccordionItemContextValue {
  readonly value: string;
  readonly disabled: boolean;
  /** `false` in static mode (browser-owned, unknown to React; conventions 4.1 rule 3). */
  readonly committedOpen: boolean;
  /** `false` in static mode. */
  readonly optimisticOpen: boolean;
  readonly pending: boolean;
  /**
   * The Root's mode is `"library"`. The Root members the Trigger and Panel need are copied here
   * so they read only this context, which is memoised per item: opening another item re-renders
   * every Item (they read the Root's sets) but not their Triggers and Panels.
   */
  readonly library: boolean;
  /** The Root's `dispatch` (stable); `undefined` outside a Root. */
  readonly dispatch: AccordionRootContextValue["dispatch"] | undefined;
  /** The Root's `registerTrigger` (stable); `undefined` outside a Root. */
  readonly registerTrigger: AccordionRootContextValue["registerTrigger"] | undefined;
  /** This item's instance type (conventions 5.1): the key of a string `transition`. */
  readonly instanceType: string;
}

export const AccordionItemContext = createContext<AccordionItemContextValue | null>(null);
