"use client";
import { createContext } from "react";
import type { RefObject } from "react";

/**
 * Provided by a part that renders content inside a hidden `<Activity>` before it was ever shown (a
 * `keepMounted` Tabs.Panel): an element on screen that contains it. Such content is in the document,
 * and its controls are in their form, but it has no refs and no layout effects. `null` elsewhere.
 */
export const UnseenContentContext = createContext<RefObject<HTMLElement | null> | null>(null);

/**
 * proto (tabs.md 5.9 point 3): `true` in content that is rendered as shown but concealed while a
 * submission is held. Its effects run; a part that reads this acts as in hidden content.
 */
export const ConcealedContext = createContext(false);
