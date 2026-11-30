// #243: a `render` element whose component merges refs React-18-style, like react-router's `Link`
// (`mergeRefs(forwardedRef, prefetchRef)`): a new function on every render that returns no
// cleanup, so React detaches it with `null` and attaches it again on every render. Used by
// old-style-ref.test.tsx and the render sweep (render-sweep.tsx).
import { createElement, useRef } from "react";
import type { Ref } from "react";
import { vi } from "vitest";

/** Nodes whose old-style merged ref was called with `null` (the path under test was taken). */
export const sawNull = new WeakSet<Element>();

/** Every node an `OldStyleRef` rendered, by its `part` label, in mount order. */
export const oldStyleNodes = new Map<string, Element>();

export interface OldStyleRefProps {
  /** The host element to render. */
  readonly tag: string;
  /** The sweep's label for the part this element renders (`"Popover.Trigger"`). */
  readonly part?: string;
  readonly ref?: Ref<Element> | undefined;
  readonly [prop: string]: unknown;
}

function assign(ref: Ref<Element> | undefined, value: Element | null): void {
  if (typeof ref === "function") ref(value);
  else if (ref != null) ref.current = value;
}

/**
 * A component that renders `tag` with the received props and merges the received `ref` with its
 * own exactly as react-router 8.5's `mergeRefs` does: a fresh function per render, every ref
 * called with the value, nothing returned.
 */
export function OldStyleRef({ tag, part, ref, ...props }: OldStyleRefProps) {
  const own = useRef<Element | null>(null);
  return createElement(tag, {
    ...props,
    ref: (value: Element | null) => {
      if (value === null && own.current !== null) sawNull.add(own.current);
      if (value !== null && part !== undefined) oldStyleNodes.set(part, value);
      for (const each of [ref, own]) assign(each, value);
    },
  });
}

type Options = boolean | AddEventListenerOptions | undefined;

/**
 * Counts the event listeners currently attached to each target, through spies on
 * `EventTarget.prototype` (`{ signal }` removals included). React attaches none to the elements
 * it renders (it delegates to the root), so on a rendered node these are the library's.
 */
export function trackListeners(): { readonly count: (target?: EventTarget) => number } {
  const ids = new WeakMap<object, number>();
  let nextId = 0;
  const active = new Map<EventTarget, Set<string>>();
  const proto = EventTarget.prototype;
  const add = proto.addEventListener;
  const remove = proto.removeEventListener;
  const keyOf = (type: string, listener: object, options: Options): string => {
    const capture = typeof options === "boolean" ? options : options?.capture === true;
    let id = ids.get(listener);
    if (id === undefined) ids.set(listener, (id = ++nextId));
    return `${type}|${capture}|${id}`;
  };
  vi.spyOn(proto, "addEventListener").mockImplementation(function (
    this: EventTarget,
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: Options,
  ) {
    add.call(this, type, listener, options);
    if (listener === null) return;
    const key = keyOf(type, listener, options);
    let set = active.get(this);
    if (set === undefined) active.set(this, (set = new Set()));
    set.add(key);
    const signal = typeof options === "object" ? options.signal : undefined;
    if (signal !== undefined) {
      add.call(signal, "abort", () => set.delete(key), { once: true });
    }
  });
  vi.spyOn(proto, "removeEventListener").mockImplementation(function (
    this: EventTarget,
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions,
  ) {
    remove.call(this, type, listener, options);
    if (listener === null) return;
    active.get(this)?.delete(keyOf(type, listener, options));
  });
  return {
    count(target) {
      if (target !== undefined) return active.get(target)?.size ?? 0;
      let total = 0;
      for (const set of active.values()) total += set.size;
      return total;
    },
  };
}
