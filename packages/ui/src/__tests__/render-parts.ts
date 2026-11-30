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

/** Every exported part (namespace member or plain component) whose props include `render`. */
export type RenderPart = {
  [N in keyof Lib & string]: AcceptsRender<Lib[N]> extends true
    ? N
    : Lib[N] extends (...args: never[]) => unknown
      ? never
      : PartsOf<N, Lib[N]>;
}[keyof Lib & string];
