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

/**
 * `true` in content that is rendered as shown but concealed while a submission is held (tabs.md 5.9
 * point 3): its effects run, for its store subscriptions, and a part that shows, focuses, announces
 * or registers something in one acts as in hidden content.
 */
export const ConcealedContext = createContext(false);
