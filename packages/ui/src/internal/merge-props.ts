import type { CSSProperties, Ref, RefCallback } from "react";

type AnyProps = Record<string, unknown>;

/**
 * ARIA id-reference lists are merged as token lists rather than overridden (conventions 1.2), so
 * a trigger can be described by more than the element the library wires it to.
 */
const ID_REFERENCE_LISTS = new Set([
  "aria-labelledby",
  "aria-describedby",
  "aria-controls",
  "aria-owns",
]);

function isIdReferenceList(key: string): boolean {
  return ID_REFERENCE_LISTS.has(key);
}

function isEventHandler(key: string, value: unknown): value is (...args: unknown[]) => void {
  return typeof value === "function" && /^on[A-Z]/.test(key);
}

function isObjectRef<T>(ref: unknown): ref is { current: T | null } {
  return typeof ref === "object" && ref !== null && "current" in ref;
}

function attachRef<T>(ref: Ref<T>, node: T): (() => void) | undefined {
  if (typeof ref === "function") {
    const cleanup = ref(node);
    return typeof cleanup === "function" ? cleanup : () => ref(null);
  }
  if (isObjectRef<T>(ref)) {
    ref.current = node;
    return () => {
      // Another node may hold the ref by now (a pending detach completed after it attached).
      if (ref.current === node) ref.current = null;
    };
  }
  return undefined;
}

/**
 * One inner ref attached to one node (conventions 1.4 "Merged refs"): the ref is called once
 * however many merged refs attach it there (`count`), and detached through its cleanup when the
 * last lets go. `deferred` counts the detaches waiting for the microtask (`releaseLater`).
 */
interface Attachment {
  count: number;
  deferred: number;
  cleanup: (() => void) | undefined;
}

type InnerRef = NonNullable<Ref<unknown>>;

const attachments = new WeakMap<InnerRef, Map<unknown, Attachment>>();

/**
 * Runs `step` for every item, even when one throws, then rethrows the first error: a throwing
 * cleanup must not leave the others attached (React does the same for a commit's cleanups).
 */
function forEachThenThrow<I>(items: readonly I[], step: (item: I) => void): void {
  let failure: { error: unknown } | undefined;
  for (const item of items) {
    try {
      step(item);
    } catch (error) {
      failure ??= { error };
    }
  }
  if (failure !== undefined) throw failure.error;
}

function acquire(ref: InnerRef, node: unknown): void {
  const existing = attachments.get(ref)?.get(node);
  if (existing !== undefined) {
    // A re-attach (a pending detach of this node is cancelled by the count): no setup.
    existing.count++;
    return;
  }
  // A real setup. Every detach still waiting for the microtask completes first, so that, as in a
  // React commit, all detaches run before any setup: a remounted Trigger's old cleanup cannot
  // undo its successor's registration, and a ref that moves to another node, or a new ref on the
  // same node, is set up after the old one is gone. A failing cleanup there belongs to another
  // ref and does not stop this setup; it is rethrown in a microtask.
  try {
    flushPendingReleases();
  } catch (error) {
    queueMicrotask(() => {
      throw error;
    });
  }
  let byNode = attachments.get(ref);
  if (byNode === undefined) {
    byNode = new Map();
    attachments.set(ref, byNode);
  }
  const entry: Attachment = { count: 1, deferred: 0, cleanup: undefined };
  byNode.set(node, entry);
  try {
    entry.cleanup = attachRef(ref as Ref<unknown>, node);
  } catch (error) {
    byNode.delete(node);
    throw error;
  }
}

function releaseNow(ref: InnerRef, node: unknown): void {
  const byNode = attachments.get(ref);
  const entry = byNode?.get(node);
  if (byNode === undefined || entry === undefined) return;
  entry.count--;
  if (entry.count > 0) return;
  byNode.delete(node);
  entry.cleanup?.();
}

let pendingReleases: [InnerRef, unknown][] = [];

/** Completes every pending detach; a throwing cleanup does not drop the rest (rethrown after). */
function flushPendingReleases(): void {
  if (pendingReleases.length === 0) return;
  const pending = pendingReleases;
  pendingReleases = [];
  forEachThenThrow(pending, ([ref, node]) => {
    const entry = attachments.get(ref)?.get(node);
    if (entry === undefined || entry.deferred === 0) return;
    entry.deferred--;
    releaseNow(ref, node);
  });
}

/**
 * A detach announced by a `null` call: completed in a microtask, after the commit, or earlier,
 * before the next real setup of any ref (`acquire`). An attach of the same node in between
 * cancels it (the ref is neither cleaned up nor set up again).
 */
function releaseLater(ref: InnerRef, node: unknown): void {
  const entry = attachments.get(ref)?.get(node);
  if (entry === undefined) return;
  entry.deferred++;
  if (pendingReleases.length === 0) queueMicrotask(flushPendingReleases);
  pendingReleases.push([ref, node]);
}

/**
 * Merges several refs into one callback ref (conventions 1.4 "Merged refs"). The callback returns
 * a cleanup function (React 19), so each inner ref is detached through its own cleanup (callback
 * refs that returned one) or by being set to `null`.
 *
 * It also tolerates a caller that drops the cleanup and calls it with `null` instead: a render
 * element whose component merges refs React-18-style (a new function on every render, no
 * cleanup; react-router's `Link`), which React detaches with `null` and attaches again with the
 * same node on every render. The inner refs (the library's cleanup-style ones) only ever see
 * real transitions:
 *
 * - `null` is a pending detach, completed in a microtask or before the next real setup of any
 *   ref, whichever comes first; an attach of the same node before then cancels it, so a
 *   re-attach runs no cleanup and no setup.
 * - An attach of an already attached node does nothing.
 * - Every real setup runs after all pending detaches (a commit's order: detaches, then setups).
 * - An attach of another node detaches the previous one first, at once.
 * - Each inner ref is called once per node however many merged refs hold it there.
 * - A throwing inner ref leaves nothing acquired; a throwing cleanup does not skip the others.
 */
export function mergeRefs<T>(...refs: readonly (Ref<T> | undefined)[]): RefCallback<T> {
  const inner = refs.filter((ref): ref is NonNullable<Ref<T>> => ref != null) as InnerRef[];
  let current: { readonly node: T; readonly cleanup: () => void } | null = null;
  return (node: T | null) => {
    if (node === null) {
      if (current === null) return undefined;
      const previous = current.node;
      current = null;
      for (const ref of inner) releaseLater(ref, previous);
      return undefined;
    }
    if (current !== null) {
      if (current.node === node) return current.cleanup;
      current.cleanup();
    }
    const acquired: InnerRef[] = [];
    try {
      for (const ref of inner) {
        acquire(ref, node);
        acquired.push(ref);
      }
    } catch (error) {
      // Nothing stays half attached: the merged ref has no `current` to release it later.
      try {
        forEachThenThrow(acquired, (ref) => releaseNow(ref, node));
      } catch {
        // The setup's own error is the one reported.
      }
      throw error;
    }
    const attached = {
      node,
      cleanup: () => {
        if (current !== attached) return;
        current = null;
        forEachThenThrow(inner, (ref) => releaseNow(ref, node));
      },
    };
    current = attached;
    return attached.cleanup;
  };
}

/** Joins two space-separated id lists, `first` tokens first, without duplicates. */
export function mergeTokenLists(first: unknown, second: unknown): string {
  const tokens: string[] = [];
  for (const list of [first, second]) {
    if (typeof list !== "string") continue;
    for (const token of list.split(/\s+/)) {
      if (token !== "" && !tokens.includes(token)) tokens.push(token);
    }
  }
  return tokens.join(" ");
}

/**
 * Layers `over` onto `under`, with the rules shared by every layer of the merge:
 *
 * - `className`: concatenated (`under` first).
 * - `style`: merged, `over` wins per property.
 * - `ref`: both attached.
 * - Event handlers: both run; `overFirst` says whether `over`'s runs before `under`'s.
 * - ARIA id-reference lists: token-merged; `overFirst` says whose tokens come first.
 * - Everything else: `over` wins when it defines the prop. `undefined` is "not given" (JSX
 *   optional props are routinely `undefined`), except in an `owned` layer, where a key present
 *   with an `undefined` value removes the prop: the library-controlled layer owns its keys.
 */
function layer(under: AnyProps, over: AnyProps, overFirst: boolean, owned: boolean): AnyProps {
  const result: AnyProps = { ...under };

  for (const key of Object.keys(over)) {
    const overValue = over[key];
    const underValue = under[key];

    if (overValue === undefined) {
      // An explicit `undefined` (not a deletion): `cloneElement` layers the merged props over the
      // render element's original props, so only an own `undefined` removes the attribute there.
      if (owned) result[key] = undefined;
      continue;
    }

    if (key === "className") {
      result[key] =
        typeof underValue === "string" && underValue !== ""
          ? `${underValue} ${String(overValue)}`
          : overValue;
    } else if (key === "style") {
      result[key] = {
        ...(underValue as CSSProperties | undefined),
        ...(overValue as CSSProperties),
      };
    } else if (key === "ref") {
      result[key] =
        underValue === undefined || underValue === null
          ? overValue
          : mergeRefs(underValue as Ref<unknown>, overValue as Ref<unknown>);
    } else if (isEventHandler(key, overValue) && isEventHandler(key, underValue)) {
      const [first, second] = overFirst ? [overValue, underValue] : [underValue, overValue];
      result[key] = (...args: unknown[]) => {
        first(...args);
        second(...args);
      };
    } else if (isIdReferenceList(key) && typeof underValue === "string") {
      result[key] = overFirst
        ? mergeTokenLists(overValue, underValue)
        : mergeTokenLists(underValue, overValue);
    } else {
      result[key] = overValue;
    }
  }

  return result;
}

/**
 * Merges the props for a part's element in the order of conventions 1.2: the part's pass-through
 * props, then the `render` element's props (`undefined` without one), then the
 * library-controlled attributes on top.
 *
 * - The `render` element wins over pass-through props (`aria-label`, `data-*` from the part's own
 *   props, `type`, ...); the library-controlled attributes (`role`, computed `aria-*` state, id
 *   wiring, `data-*` state, the library's handlers) win over the element.
 * - Library-controlled keys are **owned**: a key present in `libraryProps` with an `undefined`
 *   value removes the attribute, whatever the element or the pass-through props say, so a
 *   `render` element can never re-introduce `data-open`, `aria-disabled`, `name`, ... when the
 *   part computes none. A part that does not own a key in some mode omits the key instead. The
 *   function form of `render` is the way to override library attributes deliberately.
 * - `className` is concatenated (part, element), `style` merged with the element winning.
 * - Event handlers all run: the element's first, then the part's pass-through one, then the
 *   library's.
 * - `aria-labelledby` / `aria-describedby` / `aria-controls` / `aria-owns` are merged as token
 *   lists, the element's tokens first.
 * - `ref`s are all attached.
 * - `options.soleOnClick` (an unavailable part, conventions 3.6.2): `onClick` is dropped from
 *   `partProps` and `elementProps`, and `libraryProps.onClick` is the only one. Then also
 *   `aria-disabled` and `data-disabled` in `partProps` survive an owned `undefined` (rule 4):
 *   they are how an outer part of a composition marks the element, and the inner part computing
 *   none must not erase them. The element's values are still removed. Only while unavailable:
 *   an outer part's real disablement always makes the inner part unavailable (it arrives as
 *   `disabled` or `aria-disabled`), while a bare `data-disabled` (a disabled Tooltip or HoverCard
 *   Root, which leaves the element the consumer's) must not mark an enabled part.
 */
export function mergeProps<P extends AnyProps>(
  partProps: P,
  elementProps: AnyProps | undefined,
  libraryProps: AnyProps = {},
  options: MergeOptions = {},
): P {
  const sole = options.soleOnClick === true;
  const part = sole ? withoutOnClick(partProps) : partProps;
  // The render element's handlers and tokens come first in both layers. No element (`undefined`)
  // skips its layer, which would only copy `part` (`layer` never mutates `under`).
  const base =
    elementProps === undefined
      ? part
      : layer(part, sole ? withoutOnClick(elementProps) : elementProps, true, false);
  const result = layer(base, libraryProps, false, true);
  for (const key of OUTER_MARKS) {
    if (sole && key in libraryProps && libraryProps[key] === undefined && part[key] !== undefined) {
      result[key] = part[key];
    }
  }
  return result as P;
}

export interface MergeOptions {
  /**
   * The library layer's `onClick` is the element's only one: the pass-through and `render`
   * element handlers are dropped (conventions 3.6.2 rule 6).
   */
  readonly soleOnClick?: boolean;
}

/** The marks of an outer part that an inner part's owned `undefined` does not erase (3.6.2). */
const OUTER_MARKS = ["aria-disabled", "data-disabled"] as const;

function withoutOnClick(props: AnyProps): AnyProps {
  if (!("onClick" in props)) return props;
  const { onClick: _dropped, ...rest } = props;
  return rest;
}
