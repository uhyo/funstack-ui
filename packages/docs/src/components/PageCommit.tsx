"use client";

import { useLayoutEffect } from "react";
import { useLocation } from "@funstack/router";

/** The id of the history entry whose page is in the DOM. */
let committedEntryId: string | null = null;
const waiting = new Set<() => void>();

function settle() {
  for (const check of waiting) check();
}

/**
 * Resolves when the page of the current history entry is in the DOM, or the navigation is aborted.
 * Call it in a navigation handler, where `navigation.currentEntry` is already the new entry.
 */
export function whenPageCommitted(signal: AbortSignal): Promise<void> {
  const entryId = window.navigation.currentEntry?.id;
  return new Promise((resolve) => {
    const check = () => {
      if (committedEntryId !== entryId && !signal.aborted) return;
      waiting.delete(check);
      resolve();
    };
    waiting.add(check);
    signal.addEventListener("abort", check, { once: true });
    check();
  });
}

/** Rendered next to the page, so that it commits together with it. */
export function PageCommit() {
  const { entryId } = useLocation();
  useLayoutEffect(() => {
    committedEntryId = entryId;
    settle();
  }, [entryId]);
  return null;
}
