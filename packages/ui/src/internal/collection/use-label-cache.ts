"use client";
import { useCallback, useLayoutEffect, useState } from "react";
import { useLatest } from "../use-latest.js";
import { itemText } from "./use-collection-registry.js";
import type { CollectionItemEntry, CollectionRegistry } from "./use-collection-registry.js";

// The label cache of a listbox popup (Combobox, MultiSelect; design/components/combobox.md 2.3
// and 15.1, multi-select.md B.7): the last text seen for each value, kept after its option
// unmounts.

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

/**
 * The registration of a listbox popup's Option: `registerItem` of the collection registry, then
 * the Option's text (17.2 rule 4) learnt into `labels` (combobox.md 2.3) and reported to
 * `onLabel` with the entry it replaced (`undefined`: none). An Option registers again when its
 * `label` or `disabled` changes, so a refreshed label is learnt then.
 */
export function useLearningRegistration(
  registerItem: CollectionRegistry["registerItem"],
  labels: Map<string, string>,
  onLabel?: (value: string, label: string, previous: string | undefined) => void,
): CollectionRegistry["registerItem"] {
  const onLabelRef = useLatest(onLabel);
  return useCallback(
    (value: string, entry: CollectionItemEntry) => {
      const unregister = registerItem(value, entry);
      const label = itemText(entry);
      const previous = labels.get(value);
      labels.set(value, label);
      onLabelRef.current?.(value, label, previous);
      return unregister;
    },
    [registerItem, labels, onLabelRef],
  );
}
