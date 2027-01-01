"use client";

import { useEffect } from "react";
import { Router, type OnNavigateCallback, type RouteDefinition } from "@funstack/router";
import { whenPageCommitted } from "./components/PageCommit.js";
import "./styles.css";

/** Where each history entry was scrolled to when the user left it, by the key of the entry. */
const leftAt = new Map<string, number>();
/** The position that the running back or forward navigation returns to. */
let returnTo: number | undefined;

const onNavigate: OnNavigateCallback = (event, { intercepting }) => {
  const from = window.navigation.currentEntry;
  if (from) leftAt.set(from.key, window.scrollY);
  returnTo = undefined;
  if (!intercepting) return;
  if (event.navigationType === "traverse") returnTo = leftAt.get(event.destination.key);
  // The browser scrolls (to the section, or to the restored position) when the navigation
  // finishes. Router finishes it before React has shown the new page, so wait for that too.
  event.intercept({ handler: () => whenPageCommitted(event.signal) });
};

export function ClientApp({ routes, ssrPath }: { routes: RouteDefinition[]; ssrPath?: string }) {
  useEffect(() => {
    const navigation = window.navigation;
    if (!navigation) {
      return;
    }
    const controller = new AbortController();
    navigation.addEventListener(
      "navigatesuccess",
      () => {
        // Firefox restores the position before the page has changed, and so ends up elsewhere.
        if (returnTo !== undefined) {
          window.scrollTo(0, returnTo);
          returnTo = undefined;
          return;
        }
        // The browser scrolls to the section that the URL names.
        if (window.location.hash !== "") return;
        // Auto scroll to top - this should be handled by the browser per spec,
        // but currently Chrome and Safari do not follow the spec.
        const transition = navigation.transition;
        if (transition?.navigationType === "push" || transition?.navigationType === "replace") {
          // Safari is known to ignore scrolling immediately after a push/replace navigation, so we wait a bit
          // Also, Safari doesn't handle scrolling to 0, so we use the -1 trick
          setTimeout(() => {
            window.scrollTo(0, -1);
          }, 10);
        }
      },
      { signal: controller.signal },
    );
    return () => {
      controller.abort();
    };
  }, []);

  return (
    <Router
      routes={routes}
      fallback="static"
      ssr={ssrPath ? { path: ssrPath } : undefined}
      onNavigate={onNavigate}
    />
  );
}
