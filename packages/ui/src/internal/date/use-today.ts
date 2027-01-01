"use client";
import { useSyncExternalStore } from "react";
import { systemToday } from "./calendar-date.js";

/** The day can have changed while the page was in the background (design/dates.md 18.6 rule 6). */
function subscribe(listener: () => void): () => void {
  document.addEventListener("visibilitychange", listener);
  return () => document.removeEventListener("visibilitychange", listener);
}

const getServerSnapshot = (): null => null;

/**
 * Today in the browser's time zone as an ISO string (design/dates.md 18.6): `null`, "not known", in
 * the server render and the hydrating render, and known in the first render of a Root that mounts
 * in the browser. `given` is the `today` prop, which wins everywhere.
 *
 * Read through a store's snapshot, so that no component's render calls `Temporal.Now`, whose
 * result React Compiler may cache.
 */
export function useToday(given: string | undefined): string | null {
  const today = useSyncExternalStore(subscribe, systemToday, getServerSnapshot);
  return given ?? today;
}
