"use client";
import { useMemo, useState, ViewTransition } from "react";
import type { ReactNode, ViewTransitionClass, ViewTransitionClassPerType } from "react";

import { useDevWarning } from "./use-dev-warning.js";

const isDev = process.env.NODE_ENV !== "production";

/**
 * The transition types a part's string `transition` is keyed on (conventions 5.1, "The string is
 * a type map"): `fsui-<component>-open` and `fsui-<component>-close`, the kinds of an open
 * state. Never the base `fsui-<component>`, which other dispatches of the component carry. Call
 * it at module level, so each part's list is one constant.
 */
export function openCloseTransitionTypes(component: string): readonly string[] {
  return [`fsui-${component}-open`, `fsui-${component}-close`];
}

/** The map a string `c` stands for: each of `types` resolves `c`, every other commit `"none"`. */
function typeMap(types: readonly string[], c: string): ViewTransitionClassPerType {
  const map: ViewTransitionClassPerType = { default: "none" };
  for (const type of types) map[type] = c;
  return map;
}

/**
 * Wraps a part's output in a `<ViewTransition>` **only when the consumer passed `transition`**
 * (conventions 5.1). With `transition === undefined` the node is returned unwrapped and the part
 * renders no boundary at all.
 *
 * - A string `c` other than `"none"` (`"auto"` included) is a type map of the part's own types
 *   (#242): `default={{ [each of types]: c, default: "none" }}` (memoised on `c`), `enter={c}`,
 *   `exit={c}`. react-dom names every boundary whose `update` class is not `"none"` for the
 *   commit's types, before it knows whether the boundary changed, in every transition, retry or
 *   idle commit; a class as `default` would turn every transition on the page into a view
 *   transition. Keyed on the cause, a string animates the commits the library dispatched for
 *   that kind of part, and `enter` / `exit` its own mount, unmount and `<Activity>` reveal.
 * - `"none"` renders `default="none"`; a map is forwarded as `default` unchanged (React's).
 *
 * Why no boundary without the prop (docs/research/view-transition-mount-cost.md): react-dom 19.3
 * starts a document view transition whenever a `<ViewTransition>` mounts or is revealed by
 * `<Activity>` in a transition-lane commit, whatever its classes resolve to (`"none"` included).
 * The browser's 250 ms root cross-fade then runs and every later transition commit waits for it.
 * Exits and updates of a `"none"` boundary are free, so an explicit `transition="none"` keeps the
 * boundary and lets a consumer switch between `"none"` and a class without remounting.
 *
 * Also the development warning for a non-static `transition` (conventions 5.1): changing it
 * between `undefined` and a value changes the element type at the part's root, so React
 * remounts the part's subtree. Warns once per instance, from an effect. `part` is the public
 * name used in the message (`"Tabs.Panel"`). `types` is the part's row of the 5.1 table, a
 * module-level constant.
 *
 * Pass the *effective* value: a part that ignores `transition` in some mode (Accordion, Dialog
 * JS-free mode) passes `undefined` there. The boundary stays the outermost node of the part's
 * output, so a part that is the top of an inserted subtree gets enter / exit.
 */
export function useTransitionBoundary(
  part: string,
  transition: ViewTransitionClass | undefined,
  types: readonly string[],
  node: ReactNode,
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
  const map = useMemo(
    () => (shorthand === null ? null : typeMap(types, shorthand)),
    [shorthand, types],
  );
  if (transition === undefined) return node;
  if (map !== null && shorthand !== null) {
    return (
      <ViewTransition default={map} enter={shorthand} exit={shorthand}>
        {node}
      </ViewTransition>
    );
  }
  return <ViewTransition default={transition}>{node}</ViewTransition>;
}
