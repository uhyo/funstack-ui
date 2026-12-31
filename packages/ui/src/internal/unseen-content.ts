"use client";
import { createContext } from "react";
import type { RefObject } from "react";

/**
 * Provided by a part that renders content inside a hidden `<Activity>` before it was ever shown (a
 * `keepMounted` Tabs.Panel): an element on screen that contains it. Such content is in the document,
 * and its controls are in their form, but it has no refs and no layout effects. `null` elsewhere.
 */
export const UnseenContentContext = createContext<RefObject<HTMLElement | null> | null>(null);
