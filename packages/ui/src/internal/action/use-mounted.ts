"use client";
import { useInsertionEffect, useRef } from "react";
import type { RefObject } from "react";

/**
 * Whether the calling component is mounted, hidden or not: unlike `useConnected`, it stays `true`
 * while an `<Activity>` or a Suspense fallback hides the component, because the cleanup of an
 * insertion effect runs at the unmount only. For action continuations whose result is still
 * wanted when the component is shown again (`details.keepDraft()`, conventions 2.4.2).
 */
export function useMounted(): RefObject<boolean> {
  const mounted = useRef(false);
  useInsertionEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return mounted;
}
