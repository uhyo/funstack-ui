"use client";
import { createContext } from "react";
import type { RefObject } from "react";

/**
 * Provided by a part that hides its content with an `<Activity>` (`Tabs.Panel`), while it does: an
 * element on screen that contains it. What mounts there (a `keepMounted` panel before its first
 * visit, a Field added to a panel the user has left) is in the document, and its controls are in
 * their form, but it has no refs and no layout effects until it is shown. `null` elsewhere.
 */
export const UnseenContentContext = createContext<RefObject<HTMLElement | null> | null>(null);
