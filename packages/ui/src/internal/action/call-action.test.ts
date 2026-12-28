// `details.reject()` (conventions 2.4.1): the virtual property and `callAction`'s contract. The
// hooks' rows (what a rejection does to state and continuations) are in their own test files.
import { afterEach, describe, expect, it, vi } from "vitest";
import { deferred, silenceErrors } from "../../__tests__/helpers.js";
import type { ActionDetails, DraftKeepable, Rejectable } from "../types.js";
import { createActionDetails } from "./action-details.js";
import { callAction, failureOf, isKeptDraft } from "./call-action.js";
import type { KeepDraftRecord } from "./call-action.js";

afterEach(() => {
  vi.unstubAllEnvs();
});

/** Calls `fn` with details that have `reject`, the way the hooks call an action. */
function capture(fields: object = { reason: "activate" }) {
  const base = createActionDetails(new Event("click"), fields);
  let seen!: typeof base & Rejectable;
  const result = callAction("Probe", base, (d) => {
    seen = d;
  });
  return { base, seen, result };
}

/** How a call ended: pass a function for a call that may throw synchronously. */
async function outcome(
  call: (() => Promise<void> | undefined) | Promise<void> | undefined,
): Promise<"resolved" | "handled" | unknown> {
  try {
    await (typeof call === "function" ? call() : call);
    return "resolved";
  } catch (error) {
    const failure = failureOf(error);
    return failure === null ? "handled" : failure.error;
  }
}

describe("details.reject: a virtual property of an action's details", () => {
  it("is a function served like `event`: `in`, but not own, not enumerable, not serialised", () => {
    const { seen } = capture({ reason: "activate" });
    expect(typeof seen.reject).toBe("function");
    expect("reject" in seen).toBe(true);
    expect(Object.hasOwn(seen, "reject")).toBe(false);
    expect(Object.keys(seen)).toEqual(["reason"]);
    expect({ ...seen }).toEqual({ reason: "activate" });
    // A Server Function receives the serialised details: no `reject` crosses the wire.
    expect(JSON.stringify(seen)).toBe('{"reason":"activate"}');
    expect("reject" in { ...seen }).toBe(false);
  });

  it("the details object is the one the library built (maps keyed by it still find it)", () => {
    const { base, seen } = capture();
    expect(seen).toBe(base);
  });

  it("a handler's details has none", () => {
    const details = createActionDetails(new Event("click"), {}) as { reject?: unknown };
    expect(details.reject).toBeUndefined();
    expect("reject" in details).toBe(false);
  });

  it("refuses writes in development, as `event` does", () => {
    const { seen } = capture({});
    const writable = seen as unknown as { reject: unknown };
    expect(() => {
      writable.reject = () => {};
    }).toThrow(TypeError);
    expect(() => Object.defineProperty(seen, "reject", { value: 1 })).toThrow(TypeError);
    expect(Object.keys(seen)).toEqual([]);
    expect(typeof seen.reject).toBe("function");
  });

  it("ignores an assignment in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    const { seen } = capture({});
    expect(Reflect.set(seen, "reject", 1)).toBe(true);
    expect(Reflect.defineProperty(seen, "reject", { value: 1, configurable: true })).toBe(false);
    expect(typeof seen.reject).toBe("function");
  });

  it("does not depend on `this`: a destructured `reject` works", async () => {
    const base = createActionDetails(undefined, {});
    const result = () =>
      callAction("Probe", base, ({ reject }) => {
        reject();
      });
    expect(await outcome(result)).toBe("handled");
  });

  it("a plain details object is copied into one that has `reject`", async () => {
    let seen!: Rejectable & { item: string };
    const result = () =>
      callAction("Probe", { event: undefined, item: "a" }, (d) => {
        seen = d;
        d.reject();
      });
    expect(await outcome(result)).toBe("handled");
    expect(Object.keys(seen)).toEqual(["item"]);
    expect(seen.item).toBe("a");
  });
});

describe("callAction: the contract of conventions 2.4.1", () => {
  it("a synchronous action that resolves: nothing thrown, `undefined` returned", () => {
    const { result } = capture();
    expect(result).toBeUndefined();
  });

  it("a synchronous action that calls reject() before returning: the sentinel, synchronously", () => {
    const base = createActionDetails(undefined, {});
    let thrown: unknown;
    try {
      callAction("Probe", base, (d) => {
        d.reject();
      });
    } catch (error) {
      thrown = error;
    }
    expect(failureOf(thrown)).toBeNull();
    expect(isKeptDraft(thrown)).toBe(false);
    const error = new Error("x");
    expect(failureOf(error)).toEqual({ error });
    expect(failureOf(undefined)).toEqual({ error: undefined });
  });

  it("an async action: read when the promise resolves, not when reject() is called", async () => {
    const run = deferred();
    let details!: Rejectable;
    const result = callAction("Probe", createActionDetails(undefined, {}), async (d) => {
      details = d;
      await run.promise;
    });
    const settledAt = vi.fn();
    const watched = outcome(result).then((o) => {
      settledAt(o);
      return o;
    });
    details.reject();
    await Promise.resolve();
    await Promise.resolve();
    expect(settledAt).not.toHaveBeenCalled();
    run.resolve();
    expect(await watched).toBe("handled");
  });

  it("called twice is called once", async () => {
    const result = callAction("Probe", createActionDetails(undefined, {}), async (d) => {
      d.reject();
      d.reject();
    });
    expect(await outcome(result)).toBe("handled");
  });

  it("a throw after reject() wins: the real error propagates", async () => {
    const error = new Error("failed");
    const result = callAction("Probe", createActionDetails(undefined, {}), async (d) => {
      d.reject();
      throw error;
    });
    expect(await outcome(result)).toBe(error);
    const sync = (): unknown =>
      callAction("Probe", createActionDetails(undefined, {}), (d) => {
        d.reject();
        throw error;
      });
    expect(sync).toThrow(error);
  });

  it("called after the action settled: no effect, and one development warning naming the part", async () => {
    const error = silenceErrors();
    let details!: Rejectable;
    const result = callAction("Toggle", createActionDetails(undefined, {}), async (d) => {
      details = d;
    });
    expect(await outcome(result)).toBe("resolved");
    details.reject();
    details.reject();
    expect(error).toHaveBeenCalledOnce();
    expect(String(error.mock.calls[0]![0])).toMatch(
      /^Toggle: `details\.reject\(\)` was called after/,
    );
  });

  it("the usual late call (`void promise.catch(() => details.reject())`) warns", async () => {
    const error = silenceErrors();
    const save = deferred();
    const result = callAction("Checkbox", createActionDetails(undefined, {}), (d) => {
      void save.promise.catch(() => d.reject());
    });
    expect(result).toBeUndefined();
    save.reject(new Error("save failed"));
    await Promise.resolve();
    await Promise.resolve();
    expect(error).toHaveBeenCalledOnce();
  });

  it("no late-call warning in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const error = silenceErrors();
    let details!: Rejectable;
    callAction("Toggle", createActionDetails(undefined, {}), (d) => {
      details = d;
    });
    details.reject();
    expect(error).not.toHaveBeenCalled();
  });

  it("a library wrapper that calls the consumer through callAction again: the inner reject wins", async () => {
    const base = createActionDetails(undefined, {});
    const result = () =>
      callAction("Outer", base, (outer) =>
        callAction("Inner", outer, (inner) => {
          expect(inner).toBe(base);
          inner.reject();
        }),
      );
    expect(await outcome(result)).toBe("handled");
  });
});

// #300: `details.keepDraft()` (conventions 2.4.2), the third virtual property, served only when
// the caller opts in with a `KeepDraftRecord` (the commit action of TextField and NumberField).
describe("details.keepDraft: the draft controls' refusal (#300)", () => {
  type Kept = ActionDetails & Rejectable & DraftKeepable;

  function keepCall(
    call: (d: Kept) => unknown,
    record: KeepDraftRecord = { message: undefined },
  ): { result: () => Promise<void> | undefined; record: KeepDraftRecord } {
    const base = createActionDetails(undefined, { reason: "activate" });
    return {
      record,
      result: () => callAction("TextField", base, (d) => call(d as Kept), record),
    };
  }

  /** As `outcome`, telling the kept-draft sentinel apart. */
  async function kept(call: () => Promise<void> | undefined): Promise<string | unknown> {
    try {
      await call();
      return "resolved";
    } catch (error) {
      const failure = failureOf(error);
      if (isKeptDraft(error)) return failure === null ? "kept" : { keptWith: failure.error };
      return failure === null ? "handled" : failure.error;
    }
  }

  it("absent without the opt-in: every other action's details.keepDraft is undefined", () => {
    const { seen } = capture({ reason: "activate" });
    expect((seen as Partial<DraftKeepable>).keepDraft).toBeUndefined();
    expect("keepDraft" in seen).toBe(false);
  });

  it("with the opt-in: a virtual function, not own, not enumerable, not serialised", async () => {
    let seen!: Kept;
    const { result } = keepCall((d) => {
      seen = d;
    });
    expect(await kept(result)).toBe("resolved");
    expect(typeof seen.keepDraft).toBe("function");
    expect("keepDraft" in seen).toBe(true);
    expect(Object.hasOwn(seen, "keepDraft")).toBe(false);
    expect(Object.keys(seen)).toEqual(["reason"]);
    expect(JSON.stringify(seen)).toBe('{"reason":"activate"}');
    expect({ ...seen }).toEqual({ reason: "activate" });
  });

  it("refuses writes in development, as `reject` does", () => {
    let seen!: Kept;
    void keepCall((d) => {
      seen = d;
    }).result();
    expect(() => {
      (seen as { keepDraft: unknown }).keepDraft = () => {};
    }).toThrow(/`details\.keepDraft` is a read-only virtual property/);
  });

  it("called: the kept-draft sentinel, a handled rejection; the record holds the message", async () => {
    const { result, record } = keepCall(async (d) => {
      d.keepDraft("Not saved");
    });
    expect(await kept(result)).toBe("kept");
    expect(record.message).toBe("Not saved");
  });

  it("synchronously, before returning: the sentinel, synchronously", () => {
    const { result } = keepCall((d) => d.keepDraft());
    let thrown: unknown;
    try {
      result();
    } catch (error) {
      thrown = error;
    }
    expect(isKeptDraft(thrown)).toBe(true);
  });

  it("twice is once, with the last message; an empty string is no message", async () => {
    const twice = keepCall(async (d) => {
      d.keepDraft("First");
      d.keepDraft("Second");
    });
    expect(await kept(twice.result)).toBe("kept");
    expect(twice.record.message).toBe("Second");
    const empty = keepCall(async (d) => {
      d.keepDraft("First");
      d.keepDraft("");
    });
    expect(await kept(empty.result)).toBe("kept");
    expect(empty.record.message).toBeUndefined();
  });

  it.each(["keepDraft first", "reject first"])(
    "with reject() (%s): kept, and one development warning",
    async (order) => {
      const error = silenceErrors();
      const { result } = keepCall(async (d) => {
        if (order === "keepDraft first") {
          d.keepDraft();
          d.reject();
        } else {
          d.reject();
          d.keepDraft();
        }
      });
      expect(await kept(result)).toBe("kept");
      expect(error).toHaveBeenCalledOnce();
      expect(String(error.mock.calls[0]![0])).toMatch(
        /^TextField: the action called both `details\.keepDraft\(\)` and `details\.reject\(\)`/,
      );
    },
  );

  it("no warning for both in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const error = silenceErrors();
    const { result } = keepCall(async (d) => {
      d.keepDraft();
      d.reject();
    });
    expect(await kept(result)).toBe("kept");
    expect(error).not.toHaveBeenCalled();
  });

  // Conventions 2.4.2: a failed commit costs the user nothing they typed.
  it.each<[string, (d: Kept, boom: unknown) => unknown, string | undefined]>([
    ["a rejection", (_d, boom) => Promise.reject(boom), undefined],
    [
      "a synchronous throw",
      (_d, boom) => {
        throw boom;
      },
      undefined,
    ],
    [
      "a throw after reject()",
      async (d, boom) => {
        d.reject();
        throw boom;
      },
      undefined,
    ],
    [
      "a throw after keepDraft(message)",
      async (d, boom) => {
        d.keepDraft("Not saved");
        throw boom;
      },
      "Not saved",
    ],
  ])("%s keeps the draft and carries the error to report", async (_label, fail, message) => {
    for (const boom of [new Error("boom"), undefined]) {
      const { result, record } = keepCall((d) => fail(d, boom), { message: "stale" });
      expect(await kept(result)).toEqual({ keptWith: boom });
      expect(record.message).toBe(message);
    }
  });

  it("an inner callAction's outcome passes through a wrapper that opted in, unchanged", async () => {
    const boom = new Error("boom");
    const { result, record } = keepCall((outer) =>
      callAction("Inner", outer, async (d) => d.reject()),
    );
    expect(await kept(result)).toBe("handled");
    expect(record.message).toBeUndefined();
    const failing = keepCall((outer) =>
      callAction("Inner", outer, async () => {
        throw boom;
      }),
    );
    expect(await kept(failing.result)).toEqual({ keptWith: boom });
  });

  it("called after the settle: no effect, one warning per function", async () => {
    const error = silenceErrors();
    let seen!: Kept;
    const { result, record } = keepCall(async (d) => {
      seen = d;
    });
    expect(await kept(result)).toBe("resolved");
    seen.keepDraft("Late");
    seen.keepDraft("Late");
    seen.reject();
    expect(record.message).toBeUndefined();
    expect(error).toHaveBeenCalledTimes(2);
    expect(String(error.mock.calls[0]![0])).toMatch(
      /^TextField: `details\.keepDraft\(\)` was called after the action settled/,
    );
    expect(String(error.mock.calls[1]![0])).toMatch(/`details\.reject\(\)` was called after/);
  });

  it("an inner callAction without the opt-in removes it (a wrapper must pass it on)", async () => {
    let inner!: Kept;
    const { result } = keepCall((outer) =>
      callAction("Inner", outer, (d) => {
        inner = d as Kept;
      }),
    );
    expect(await kept(result)).toBe("resolved");
    expect(inner.keepDraft).toBeUndefined();
  });
});
