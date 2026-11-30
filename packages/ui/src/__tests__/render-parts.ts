// The name of every public part that accepts `render` (`"Popover.Trigger"`, `"Button"`), computed
// from the package's exports, so a new part joins the render sweep (render-sweep.test.tsx) or
// fails the type check.
import type * as UI from "../index.js";

type Lib = typeof UI;

type AcceptsRender<C> = C extends (props: infer P) => unknown
  ? "render" extends keyof P
    ? true
    : false
  : false;

type PartsOf<N extends string, NS> = {
  [K in keyof NS & string]: AcceptsRender<NS[K]> extends true ? `${N}.${K}` : never;
}[keyof NS & string];

type AcceptsDisabled<C> = C extends (props: infer P) => unknown
  ? "disabled" extends keyof P
    ? true
    : false
  : false;

type DisabledPartsOf<N extends string, NS> = {
  [K in keyof NS & string]: AcceptsDisabled<NS[K]> extends true ? `${N}.${K}` : never;
}[keyof NS & string];

/**
 * Every exported part whose props include `disabled`: the unavailable-click sweep
 * (render-sweep.test.tsx, conventions 3.6.2) has a row or a recorded exemption for each.
 */
export type DisabledPart = {
  [N in keyof Lib & string]: AcceptsDisabled<Lib[N]> extends true
    ? N
    : Lib[N] extends (...args: never[]) => unknown
      ? never
      : DisabledPartsOf<N, Lib[N]>;
}[keyof Lib & string];

/** Every exported part (namespace member or plain component) whose props include `render`. */
export type RenderPart = {
  [N in keyof Lib & string]: AcceptsRender<Lib[N]> extends true
    ? N
    : Lib[N] extends (...args: never[]) => unknown
      ? never
      : PartsOf<N, Lib[N]>;
}[keyof Lib & string];
