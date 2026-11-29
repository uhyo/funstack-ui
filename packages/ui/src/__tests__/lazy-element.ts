// Lazy-wrapped elements for the `render` rows (#226): what a part receives when a Server
// Component's element prop arrives from a Flight chunk that was still blocked (the dev stream
// of `next dev`). Shaped like the Flight client's wrapper (`$$typeof` `react.lazy`, a chunk
// payload that is itself a thenable with a `status`, an initializer that returns the value or
// throws the chunk while it is pending), without depending on react-server-dom.
import type { ReactElement, ReactNode } from "react";

const REACT_LAZY_TYPE = Symbol.for("react.lazy");

type Status = "pending" | "fulfilled" | "rejected";

interface Chunk {
  status: Status;
  value: unknown;
  reason: unknown;
  then(onFulfilled: (value: unknown) => void, onRejected?: (reason: unknown) => void): void;
}

export interface LazyElement {
  /** Typed as an element: that is how a consumer wrote it (`render={<Item />}`). */
  readonly lazy: ReactElement<never>;
  resolve(value: ReactNode): void;
  reject(reason: unknown): void;
}

function readChunk(chunk: Chunk): unknown {
  if (chunk.status === "fulfilled") return chunk.value;
  if (chunk.status === "rejected") throw chunk.reason;
  throw chunk;
}

/** A lazy element whose chunk is still pending until `resolve` / `reject`. */
export function pendingLazy(): LazyElement {
  let listeners: [(value: unknown) => void, ((reason: unknown) => void) | undefined][] = [];
  const chunk: Chunk = {
    status: "pending",
    value: undefined,
    reason: undefined,
    then(onFulfilled, onRejected) {
      if (chunk.status === "fulfilled") onFulfilled(chunk.value);
      else if (chunk.status === "rejected") onRejected?.(chunk.reason);
      else listeners.push([onFulfilled, onRejected]);
    },
  };
  const settle = () => {
    const pending = listeners;
    listeners = [];
    for (const [onFulfilled, onRejected] of pending) {
      if (chunk.status === "fulfilled") onFulfilled(chunk.value);
      else onRejected?.(chunk.reason);
    }
  };
  const lazy = { $$typeof: REACT_LAZY_TYPE, _payload: chunk, _init: readChunk };
  return {
    lazy: lazy as unknown as ReactElement<never>,
    resolve(value) {
      chunk.status = "fulfilled";
      chunk.value = value;
      settle();
    },
    reject(reason) {
      chunk.status = "rejected";
      chunk.reason = reason;
      settle();
    },
  };
}

/** A lazy element whose chunk has already resolved to `value`. */
export function resolvedLazy(value: ReactNode): ReactElement<never> {
  const entry = pendingLazy();
  entry.resolve(value);
  return entry.lazy;
}
