"use client";
import { useMemo } from "react";
import type { Ref } from "react";
import { mergeRefs } from "./merge-props.js";

/**
 * `mergeRefs` with a stable identity while every ref keeps its own. `undefined` entries are
 * dropped; none gives `undefined`. A single remaining **object** ref passes through unwrapped; a
 * single callback ref is still wrapped, because the result may reach a `render` element whose
 * component calls it with `null` (conventions 1.4 "Merged refs", #243), which the library's
 * cleanup-style callbacks do not take. Call it with the same number of arguments on every
 * render.
 */
export function useMergedRefs<T>(...refs: readonly (Ref<T> | undefined)[]): Ref<T> | undefined {
  return useMemo(
    () => {
      const defined = refs.filter((ref) => ref != null);
      if (defined.length === 0) return undefined;
      if (defined.length === 1 && typeof defined[0] !== "function") return defined[0];
      return mergeRefs(...defined);
    },
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- the refs themselves are the deps
    refs,
  );
}
