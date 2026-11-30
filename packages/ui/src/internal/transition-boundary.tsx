"use client";
import { useEffect, useMemo, useState, ViewTransition } from "react";
import type { ReactNode, ViewTransitionClass } from "react";

import { useDevWarning } from "./use-dev-warning.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Wraps a part's output in a `<ViewTransition>` **only when the consumer passed `transition`**
 * (conventions 5.1). With `transition === undefined` the node is returned unwrapped and the part
 * renders no boundary at all.
 *
 * - A string `c` other than `"none"` (`"auto"` included) is a type map keyed on the owner's
 *   instance type (#242, conventions 5.1 "The instance type"):
 *   `default={{ [instanceType]: c, default: "none" }}` (memoised), `enter={c}`, `exit={c}`.
 *   react-dom names every boundary whose `update` class is not `"none"` for the commit's types,
 *   before it knows whether the boundary changed, in every transition, retry or idle commit,
 *   and once one boundary changed it keeps every named one, which then plays its class. Keyed
 *   on the instance type, which only the dispatch that changes this owner's state adds, a
 *   string animates this instance's own library dispatches and nothing else; `enter` / `exit`
 *   its own mount, unmount and `<Activity>` reveal, whatever caused them.
 * - `"none"` renders `default="none"`; a map is forwarded as `default` unchanged (React's).
 *
 * Why no boundary without the prop (docs/research/view-transition-mount-cost.md): react-dom 19.3
 * starts a document view transition whenever a `<ViewTransition>` mounts or is revealed by
 * `<Activity>` in a transition-lane commit, whatever its classes resolve to (`"none"` included).
 * The browser's 250 ms root cross-fade then runs and every later transition commit waits for it.
 * Exits and updates of a `"none"` boundary are free, so an explicit `transition="none"` keeps the
 * boundary and lets a consumer switch between `"none"` and a class without remounting.
 *
 * **Live for one commit** (conventions 5.1, #251 rulings): the string's map is named only in the
 * render where `value` (the value the boundary shows: an overlay's deferred `open`, a Panel's
 * deferred value, a Button's `pending`) differs from the value of the last commit, and is
 * `"none"` again once a passive effect has recorded it. React queues the types of a transition
 * that ends inside an async action's scope again on every later transition's commit until the
 * action settles; without the gate a later commit that reaches the boundary would replay this
 * owner's animation. A mount is not live (`enter` / `exit` animate mounts).
 *
 * Also the development warning for a non-static `transition` (conventions 5.1): changing it
 * between `undefined` and a value changes the element type at the part's root, so React
 * remounts the part's subtree. Warns once per instance, from an effect. `part` is the public
 * name used in the message (`"Tabs.Panel"`). `instanceType` is the owner's
 * (`instanceTransitionType`, from its context).
 *
 * Pass the *effective* value: a part that ignores `transition` in some mode (Accordion, Dialog
 * JS-free mode) passes `undefined` there. The boundary stays the outermost node of the part's
 * output, so a part that is the top of an inserted subtree gets enter / exit.
 */
export function useTransitionBoundary(
  part: string,
  transition: ViewTransitionClass | undefined,
  instanceType: string,
  node: ReactNode,
  value: unknown,
): ReactNode {
  const hasBoundary = transition !== undefined;
  const [initial] = useState(hasBoundary);
  useDevWarning(
    hasBoundary !== initial,
    isDev &&
      `${part}: \`transition\` changed between undefined and a value after mount. The part ` +
        "renders a <ViewTransition> only when `transition` is given, so this remounts its " +
        'subtree (DOM and state are lost). Keep `transition` static; use `transition="none"` ' +
        "to switch animation off without removing the boundary.",
  );
  const shorthand = typeof transition === "string" && transition !== "none" ? transition : null;
  // The value of the last commit; the map is live only while the render's value differs.
  const [applied, setApplied] = useState<unknown>(value);
  const live = !Object.is(applied, value);
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- the gate resets after the commit that changed the value
    if (!Object.is(applied, value)) setApplied(() => value);
  }, [applied, value]);
  const map = useMemo(
    () => (shorthand === null ? null : { [instanceType]: shorthand, default: "none" }),
    [shorthand, instanceType],
  );
  if (transition === undefined) return node;
  if (map !== null && shorthand !== null) {
    return (
      <ViewTransition default={live ? map : "none"} enter={shorthand} exit={shorthand}>
        {node}
      </ViewTransition>
    );
  }
  return <ViewTransition default={transition}>{node}</ViewTransition>;
}
