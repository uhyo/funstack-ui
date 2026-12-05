"use client";
import { useCallback, useLayoutEffect, useState } from "react";

// The label cache of a listbox with a set-valued selection (Combobox, MultiSelect;
// design/components/combobox.md 2.3 and 15.1, multi-select.md B.7).

const NO_LABELS: ReadonlyMap<string, string> = new Map();

/** What `useLabelCache` returns. */
export interface LabelCache {
  /**
   * The last label seen for each value: an Option's as it registers or is picked, free text's
   * own. A mutable map, read and written by handlers and effects, never during render.
   */
  readonly labels: Map<string, string>;
  /** Render state: the entries `learn` copied, for the parts that show the selection's labels. */
  readonly shown: ReadonlyMap<string, string>;
  /** Copies entries into `shown`; schedules no render when none of them changes it. */
  readonly learn: (entries: readonly (readonly [string, string])[]) => void;
}

/**
 * The label cache and its render snapshot. `initial` seeds the cache once (Combobox: the
 * mount-time selection's text).
 */
export function useLabelCache(initial?: () => Iterable<readonly [string, string]>): LabelCache {
  const [labels] = useState(() => new Map<string, string>(initial?.()));
  const [shown, setShown] = useState<ReadonlyMap<string, string>>(NO_LABELS);
  const learn = useCallback((entries: readonly (readonly [string, string])[]) => {
    if (entries.length === 0) return;
    setShown((prev) => {
      let next: Map<string, string> | null = null;
      for (const [v, label] of entries) {
        if (prev.get(v) === label) continue;
        next ??= new Map(prev);
        next.set(v, label);
      }
      return next ?? prev;
    });
  }, []);
  return { labels, shown, learn };
}

/**
 * A value that joined the selection from outside (a controlled parent, a reset) takes the
 * cache's entry, if an Option for it was ever mounted. A layout effect: call it where the
 * component's effect order wants it. Idle while `enabled` is false.
 */
export function useLearnJoinedLabels(
  { labels, learn }: LabelCache,
  values: readonly string[],
  enabled = true,
): void {
  useLayoutEffect(() => {
    if (!enabled) return;
    const entries: [string, string][] = [];
    for (const v of values) {
      const label = labels.get(v);
      if (label !== undefined) entries.push([v, label]);
    }
    // oxlint-disable-next-line react/set-state-in-effect -- the cache is a ref map render cannot read
    learn(entries);
  }, [enabled, values, labels, learn]);
}
