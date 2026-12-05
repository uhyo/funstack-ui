"use client";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";

export interface PartPresence {
  /**
   * A part of this kind is mounted, as of this render. `true` (or the owner's `initial`) until the
   * owner's first commit:
   * the server render and the hydration render cannot know whether a part rendered after the
   * reader exists, so they keep the reference (field-form.md 4.2, "Referenced only while
   * mounted").
   */
  readonly present: boolean;
  /** Stable. Call from the part's layout effect (`useLayoutEffect(register, [register])`); returns the unregistration. */
  readonly register: () => () => void;
  /** How many parts are registered now, current before the re-render a registration scheduled (effects only). */
  readonly countRef: RefObject<number>;
}

/**
 * Tracks whether an optional part whose id another element references (an `aria-labelledby` /
 * `aria-describedby` token) is mounted, so the reference is never left dangling after the first
 * commit (conventions 1.1.1). Unlike `useRegisterCount`, which starts at none, the part counts as
 * present until the owner has committed once: the server HTML carries the reference whenever the
 * part may be rendered, and the hydration render matches it. The owner's own layout effect, which
 * runs after its children's, then settles the real presence before the first paint, and every
 * registration or unregistration after it updates it. Only a change schedules a render.
 *
 * `initial` overrides the "present until the first commit" assumption for an owner that knows at
 * render whether the part can be rendered: the Combobox and MultiSelect List exists only while
 * the popup is open, so their Roots pass the committed open state, which the server render and
 * the hydration render read alike (conventions 1.1.1).
 */
export function usePartPresence(initial = true): PartPresence {
  const countRef = useRef(0);
  const [present, setPresent] = useState(initial);
  const sync = useCallback(() => {
    setPresent(countRef.current > 0);
  }, []);
  const register = useCallback(() => {
    countRef.current += 1;
    sync();
    return () => {
      countRef.current -= 1;
      sync();
    };
  }, [sync]);
  // The owner's first commit: every part rendered with it has registered by now.
  useLayoutEffect(sync, [sync]);
  return { present, register, countRef };
}

export interface KeyedPartPresence {
  /**
   * A part with this key is mounted, as of this render. `true` for every key until the owner's
   * first commit (the server HTML and the hydration render, as `usePartPresence`). Changes
   * identity only when the set of present keys does, so it can be a context value of its own.
   */
  readonly has: (key: string) => boolean;
  /**
   * Stable. Call from the part's layout effect (`useLayoutEffect(() => register(key), [register,
   * key])`); returns the unregistration.
   */
  readonly register: (key: string) => () => void;
}

/** The state before the owner's first commit: every key counts as present. */
const EVERY_KEY = "every-key";
type PresentKeys = ReadonlySet<string> | typeof EVERY_KEY;

function sameKeys(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false;
  for (const key of a) if (!b.has(key)) return false;
  return true;
}

const hasEveryKey = (): boolean => true;

function presentKeys(counts: ReadonlyMap<string, number>): Set<string> {
  const keys = new Set<string>();
  for (const [key, count] of counts) if (count > 0) keys.add(key);
  return keys;
}

/**
 * `usePartPresence` with one part per key: the Tabs Panels by `value`, which their Tabs reference
 * through `aria-controls` (conventions 1.1.1). Registrations are counted per key, so two
 * parts with one key (a consumer error, or StrictMode's double effects) keep the key present
 * until both are gone. Every key is present until the owner's first commit, whose layout effect
 * (after its children's) settles the real set before paint; after that only a change of the set
 * of present keys schedules a render.
 */
export function useKeyedPartPresence(): KeyedPartPresence {
  const countsRef = useRef(new Map<string, number>());
  // The last set handed to `setPresent`, so an unchanged set schedules nothing.
  const scheduledRef = useRef<PresentKeys>(EVERY_KEY);
  const [present, setPresent] = useState<PresentKeys>(EVERY_KEY);
  const sync = useCallback(() => {
    const next = presentKeys(countsRef.current);
    const scheduled = scheduledRef.current;
    if (scheduled !== EVERY_KEY && sameKeys(scheduled, next)) return;
    scheduledRef.current = next;
    setPresent(next);
  }, []);
  const register = useCallback(
    (key: string) => {
      const counts = countsRef.current;
      counts.set(key, (counts.get(key) ?? 0) + 1);
      sync();
      return () => {
        const count = (counts.get(key) ?? 0) - 1;
        if (count > 0) counts.set(key, count);
        else counts.delete(key);
        sync();
      };
    },
    [sync],
  );
  // The owner's first commit: every part rendered with it has registered by now.
  useLayoutEffect(sync, [sync]);
  // Keyed on the content of the set, not its identity: a commit that unregisters and registers
  // the same key (a keyed remount) schedules two sets with equal content, and `has` (a context
  // value) must keep its identity then, so the readers do not re-render.
  const signature = present === EVERY_KEY ? null : JSON.stringify([...present].sort());
  const has = useMemo(() => {
    if (signature === null) return hasEveryKey;
    const keys = new Set<string>(JSON.parse(signature) as string[]);
    return (key: string) => keys.has(key);
  }, [signature]);
  return { has, register };
}
