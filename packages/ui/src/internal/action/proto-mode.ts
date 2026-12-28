/**
 * #329 prototype only: lets one build be judged as option (a) or option (b).
 *
 * - `"b"` (default): one adaptive prop. Every action is called in the event, outside any
 *   transition; a returned promise is awaited.
 * - `"a"`: actions run as in beta.26 (inside the owner's transition, so their own `setState`
 *   calls are transition updates), and a function wrapped in `handler()` stands for the
 *   `onXChange` prop of option (a): called in the event, urgent, not awaited.
 *
 * Set `globalThis.__FSUI_329__ = "a"` before the first interaction.
 */
export function protoMode(): "a" | "b" {
  return (globalThis as { __FSUI_329__?: unknown }).__FSUI_329__ === "a" ? "a" : "b";
}

const HANDLER = Symbol.for("fsui.329.handler");

/** Marks `fn` as an `onXChange` handler of option (a), whatever prop it is passed to. */
export function handler<F extends (...args: never[]) => unknown>(fn: F): F {
  const wrapped = ((...args: never[]) => fn(...args)) as F;
  (wrapped as unknown as Record<symbol, boolean>)[HANDLER] = true;
  return wrapped;
}

export function isHandler(fn: unknown): boolean {
  return typeof fn === "function" && (fn as unknown as Record<symbol, boolean>)[HANDLER] === true;
}

/** `fn` wraps `source`: it is a handler when `source` is. */
export function keepHandler<F extends (...args: never[]) => unknown>(source: unknown, fn: F): F {
  return isHandler(source) ? handler(fn) : fn;
}
