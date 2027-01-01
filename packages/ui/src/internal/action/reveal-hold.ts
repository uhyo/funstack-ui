"use client";
import { createContext, use } from "react";

/**
 * Called right after an action started in content that can be hidden meanwhile, by its owner. Each
 * part that keeps content in an `<Activity>` and shows it again (`Tabs.Root`, `KeptContent`) makes
 * a transition update of its own and calls the one around it (tabs.md 5.7 rule 2, conventions 5.5): with an update
 * on screen that waits for the action, React does not render the action's lane through the hidden
 * content, and then shows the content again without waiting for the action.
 */
export const RevealHoldContext = createContext<() => void>(() => {});

/** To call after each start of an action's transition, in the same task. Stable. */
export function useRevealHold(): () => void {
  return use(RevealHoldContext);
}
