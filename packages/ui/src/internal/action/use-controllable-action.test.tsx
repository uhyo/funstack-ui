// Unit rows for `useControllableAction` that no component suite isolates. The state model itself
// (optimistic, transitions) is covered through every component's suite; the superseded-rejection
// rules (reportError, not the boundary; every one of a burst; unmount; the console fallback) and
// the uncontrolled reducer commit (#150) also have direct rows here.
import { act, render } from "@testing-library/react";
import { Activity, useLayoutEffect, useState, useTransition } from "react";
import { describe, expect, it, vi } from "vitest";
import { deferred, ErrorCatcher, silenceErrors } from "../../__tests__/helpers.js";
import type { ActionDetails, ChangeAction, DraftKeepable, Rejectable } from "../types.js";
import { createActionDetails } from "./action-details.js";
import { intendedValue, useControllableAction } from "./use-controllable-action.js";
import type { ControllableAction } from "./use-controllable-action.js";

type Hook = ControllableAction<string, ActionDetails>;

function Probe({
  controlled,
  action,
  onHook,
}: {
  controlled?: string;
  action: ((next: string, details: ActionDetails & Rejectable) => unknown) | undefined;
  onHook: (hook: Hook) => void;
}) {
  const hook = useControllableAction<string, ActionDetails>({
    controlled,
    defaultValue: undefined,
    initialValue: "",
    action,
    warn: { component: "Probe", prop: "value" },
    log: undefined,
  });
  onHook(hook);
  return (
    <output data-testid="value">
      {hook.committed}|{hook.optimistic}|{String(hook.pending)}
    </output>
  );
}

function setup(controlled?: string) {
  const action = vi.fn<(next: string) => unknown>();
  let hook!: Hook;
  const view = render(<Probe controlled={controlled} action={action} onHook={(h) => (hook = h)} />);
  return { action, hook: () => hook, value: () => view.getByTestId("value").textContent };
}

describe("useControllableAction: adopt", () => {
  it("uncontrolled: writes committed and optimistic without the action, a transition or pending", async () => {
    const { action, hook, value } = setup();
    expect(value()).toBe("||false");
    act(() => {
      hook().adopt("b");
    });
    // A plain (sync-lane) update: committed in the same act, never pending.
    expect(value()).toBe("b|b|false");
    expect(hook().latestInFlight()).toBeNull();
    expect(action).not.toHaveBeenCalled();
  });

  it("uncontrolled: a later dispatch builds on the adopted value", async () => {
    const { action, hook, value } = setup();
    act(() => {
      hook().adopt("b");
    });
    await act(async () => {
      hook().dispatch("c", {} as ActionDetails);
    });
    expect(action).toHaveBeenCalledExactlyOnceWith("c", {});
    expect(value()).toBe("c|c|false");
  });

  it("controlled: a no-op", () => {
    const { action, hook, value } = setup("a");
    act(() => {
      hook().adopt("b");
    });
    expect(value()).toBe("a|a|false");
    expect(action).not.toHaveBeenCalled();
  });

  it("controlled: the parent's value still wins after an adopt attempt", () => {
    let hook!: Hook;
    const onHook = (h: Hook) => (hook = h);
    const view = render(<Probe controlled="a" action={() => {}} onHook={onHook} />);
    act(() => {
      hook.adopt("b");
    });
    view.rerender(<Probe controlled="c" action={() => {}} onHook={onHook} />);
    expect(view.getByTestId("value").textContent).toBe("c|c|false");
  });
});

// #148 (conventions 3.9.5): a fact supersedes every dispatch in flight.
describe("useControllableAction: adoptFact", () => {
  it("uncontrolled, nothing in flight: commits urgently, never calls the action, never pending", () => {
    const { action, hook, value } = setup();
    act(() => {
      hook().adoptFact("b");
    });
    expect(value()).toBe("b|b|false");
    expect(hook().latestInFlight()).toBeNull();
    expect(hook().epoch).toBe(1);
    expect(action).not.toHaveBeenCalled();
  });

  it("uncontrolled, a dispatch in flight: drops its optimistic patch, makes the fact the intent, and its resolution commits nothing", async () => {
    const { action, hook, value } = setup();
    const d = deferred();
    action.mockImplementation(() => d.promise);
    act(() => {
      hook().dispatch("x", {} as ActionDetails);
    });
    expect(value()).toBe("|x|true");
    act(() => {
      hook().adoptFact("b");
    });
    // The stale patch is gone in the fact's own commit; pending reports the running action.
    expect(value()).toBe("b|b|true");
    expect(hook().latestInFlight()).toEqual({ next: "b" });
    await act(async () => d.resolve());
    expect(value()).toBe("b|b|false");
    expect(hook().latestInFlight()).toBeNull();
  });

  it("a superseded dispatch that rejects after the fact is reported, not thrown", async () => {
    silenceErrors();
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    const caught = vi.fn();
    const d = deferred();
    let hook!: Hook;
    const view = render(
      <ErrorCatcher onError={caught}>
        <Probe action={() => d.promise} onHook={(h) => (hook = h)} />
      </ErrorCatcher>,
    );
    act(() => {
      hook.dispatch("x", {} as ActionDetails);
    });
    act(() => {
      hook.adoptFact("b");
    });
    const err = new Error("superseded");
    await act(async () => d.reject(err));
    expect(reportError).toHaveBeenCalledExactlyOnceWith(err);
    expect(caught).not.toHaveBeenCalled();
    expect(view.getByTestId("value").textContent).toBe("b|b|false");
  });

  it("a dispatch after the fact works as usual (its patch is not dropped)", async () => {
    const { action, hook, value } = setup();
    act(() => {
      hook().adoptFact("b");
    });
    const d = deferred();
    action.mockImplementation(() => d.promise);
    act(() => {
      hook().dispatch("c", {} as ActionDetails);
    });
    expect(value()).toBe("b|c|true");
    await act(async () => d.resolve());
    expect(value()).toBe("c|c|false");
  });

  it("controlled: never writes the value; the epoch still changes so consumers re-render", () => {
    const { action, hook, value } = setup("a");
    const before = hook();
    act(() => {
      hook().adoptFact("b");
    });
    expect(value()).toBe("a|a|false");
    expect(hook().epoch).toBe(1);
    // A new value object: a memoised context built on it re-renders its parts.
    expect(hook()).not.toBe(before);
    expect(action).not.toHaveBeenCalled();
  });
});

// #48: the hook's value only changes with its state, so the components' memoised context values
// built on it are reused when the owner re-renders for anything else.
describe("useControllableAction: referential stability", () => {
  function Stable({
    controlled,
    action,
    types,
    onHook,
  }: {
    controlled?: string;
    action: (next: string) => unknown;
    types?: (next: string, prev: string) => readonly string[];
    onHook: (hook: Hook) => void;
  }) {
    const hook = useControllableAction<string, ActionDetails>({
      controlled,
      defaultValue: undefined,
      initialValue: "",
      // Inline wrappers, new on every render, as the components pass them.
      action: (next) => action(next),
      transitionTypes: (next, prev) => types?.(next, prev) ?? [],
      reducer: (_prev, next) => next,
      warn: { component: "Stable", prop: "value" },
      log: undefined,
    });
    onHook(hook);
    return <output data-testid="value">{hook.optimistic}</output>;
  }

  it("returns the same value across re-renders with unchanged state", () => {
    const hooks: Hook[] = [];
    const onHook = (h: Hook) => hooks.push(h);
    const view = render(<Stable action={() => {}} onHook={onHook} />);
    view.rerender(<Stable action={() => {}} onHook={onHook} />);
    view.rerender(<Stable action={() => {}} types={() => []} onHook={onHook} />);
    expect(hooks.length).toBeGreaterThanOrEqual(3);
    for (const h of hooks) expect(h).toBe(hooks[0]);
  });

  it("keeps its functions when the state changes", async () => {
    const hooks: Hook[] = [];
    const onHook = (h: Hook) => hooks.push(h);
    const view = render(<Stable action={() => {}} onHook={onHook} />);
    const first = hooks[0]!;
    await act(async () => {
      first.dispatch("b", {} as ActionDetails);
    });
    expect(view.getByTestId("value").textContent).toBe("b");
    const last = hooks.at(-1)!;
    expect(last).not.toBe(first);
    expect(last.committed).toBe("b");
    expect(last.dispatch).toBe(first.dispatch);
    expect(last.latestInFlight).toBe(first.latestInFlight);
    expect(last.adopt).toBe(first.adopt);
  });

  it("a dispatch runs the action and transition types of the last committed render", async () => {
    const hooks: Hook[] = [];
    const onHook = (h: Hook) => hooks.push(h);
    const before = vi.fn<(next: string) => unknown>();
    const after = vi.fn<(next: string) => unknown>();
    const types = vi.fn<(next: string, prev: string) => readonly string[]>(() => []);
    const view = render(<Stable controlled="a" action={before} onHook={onHook} />);
    const dispatch = hooks[0]!.dispatch;
    // A new action and a new controlled value: the function obtained before sees both.
    view.rerender(<Stable controlled="b" action={after} types={types} onHook={onHook} />);
    await act(async () => {
      dispatch("c", {} as ActionDetails);
    });
    expect(before).not.toHaveBeenCalled();
    expect(after).toHaveBeenCalledExactlyOnceWith("c");
    expect(types).toHaveBeenCalledExactlyOnceWith("c", "b");
  });
});

describe("useControllableAction: superseded rejections", () => {
  /** Three dispatches whose actions settle when the test says; the Probe sits in a boundary. */
  function setupBurst() {
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    const runs = [deferred(), deferred(), deferred()];
    let call = 0;
    const caught = vi.fn();
    let hook!: Hook;
    function BurstProbe({ onHook }: { onHook: (h: Hook) => void }) {
      const h = useControllableAction<string, ActionDetails>({
        controlled: undefined,
        defaultValue: undefined,
        initialValue: "",
        action: () => runs[call++]!.promise,
        warn: { component: "BurstProbe", prop: "value" },
        log: undefined,
      });
      onHook(h);
      return <output data-testid="value">{h.committed}</output>;
    }
    const view = render(
      <ErrorCatcher onError={caught}>
        <BurstProbe onHook={(h) => (hook = h)} />
      </ErrorCatcher>,
    );
    act(() => {
      hook.dispatch("a", {} as ActionDetails);
      hook.dispatch("b", {} as ActionDetails);
      hook.dispatch("c", {} as ActionDetails);
    });
    return { runs, caught, reportError, view };
  }

  it("reports a superseded dispatch's rejection instead of throwing it", async () => {
    const { runs, caught, reportError, view } = setupBurst();
    const older = new Error("older");
    await act(async () => runs[0]!.reject(older));
    expect(reportError).toHaveBeenCalledExactlyOnceWith(older);
    expect(caught).not.toHaveBeenCalled();
    await act(async () => {
      runs[1]!.resolve();
      runs[2]!.resolve();
    });
    expect(view.getByTestId("value").textContent).toBe("c");
    expect(reportError).toHaveBeenCalledTimes(1);
  });

  it("reports every superseded rejection; the latest one reaches the boundary", async () => {
    silenceErrors();
    const { runs, caught, reportError } = setupBurst();
    const first = new Error("first");
    const second = new Error("second");
    const latest = new Error("latest");
    await act(async () => {
      runs[0]!.reject(first);
      runs[1]!.reject(second);
    });
    expect(reportError.mock.calls).toEqual([[first], [second]]);
    expect(caught).not.toHaveBeenCalled();
    await act(async () => runs[2]!.reject(latest));
    expect(caught).toHaveBeenCalledExactlyOnceWith(latest);
    expect(reportError).toHaveBeenCalledTimes(2);
  });

  it("still reports superseded rejections once unmounted; nothing is thrown", async () => {
    const consoleError = silenceErrors();
    const { runs, caught, reportError, view } = setupBurst();
    view.unmount();
    const first = new Error("first");
    await act(async () => {
      runs[0]!.reject(first);
      runs[1]!.resolve();
      runs[2]!.resolve();
    });
    expect(caught).not.toHaveBeenCalled();
    expect(reportError).toHaveBeenCalledExactlyOnceWith(first);
    expect(consoleError).not.toHaveBeenCalled();
  });

  // #152: React routes the latest dispatch's rejection only through a render of the component
  // that owns it; once that component left, the hook reports it.
  it.each([
    ["unmounted", "gone"],
    ["hidden by <Activity>", "hidden"],
  ] as const)(
    "%s: the latest rejection is reported once, the boundary never reached",
    async (_label, away) => {
      const consoleError = silenceErrors();
      const reportError = vi.fn();
      vi.stubGlobal("reportError", reportError);
      const caught = vi.fn();
      const run = deferred();
      let hook!: Hook;
      type Mode = "shown" | "hidden" | "gone";
      function App({ mode }: { mode: Mode }) {
        return (
          <ErrorCatcher onError={caught}>
            {mode === "gone" ? null : (
              <Activity mode={mode === "hidden" ? "hidden" : "visible"}>
                <Probe action={() => run.promise} onHook={(h) => (hook = h)} />
              </Activity>
            )}
          </ErrorCatcher>
        );
      }
      const view = render(<App mode="shown" />);
      const setMode = (mode: Mode) => view.rerender(<App mode={mode} />);
      act(() => {
        hook.dispatch("a", {} as ActionDetails);
      });
      act(() => setMode(away));
      const failure = new Error("latest");
      await act(async () => run.reject(failure));
      expect(reportError).toHaveBeenCalledExactlyOnceWith(failure);
      act(() => setMode("shown"));
      await act(async () => {});
      expect(caught).not.toHaveBeenCalled();
      expect(reportError).toHaveBeenCalledTimes(1);
      expect(consoleError).not.toHaveBeenCalled();
    },
  );

  it("logs with console.error where there is no reportError", async () => {
    const consoleError = silenceErrors();
    const { runs, caught } = setupBurst();
    vi.stubGlobal("reportError", undefined);
    const older = new Error("older");
    await act(async () => runs[0]!.reject(older));
    expect(consoleError).toHaveBeenCalledExactlyOnceWith(older);
    expect(caught).not.toHaveBeenCalled();
  });
});

// #150: a set-valued (reducer) state commits, uncontrolled, the dispatches that resolved, folded in
// dispatch order once all of them settled; a rejected dispatch leaves no trace.
describe("useControllableAction: uncontrolled reducer commits", () => {
  interface Toggle extends ActionDetails {
    readonly item: string;
    readonly on: boolean;
  }
  type SetHook = ControllableAction<readonly string[], Toggle>;
  const apply = (prev: readonly string[], details: Toggle): readonly string[] =>
    details.on
      ? [...prev.filter((v) => v !== details.item), details.item].sort()
      : prev.filter((v) => v !== details.item);

  function setupSet(controlled?: readonly string[]) {
    vi.stubGlobal("reportError", vi.fn());
    const runs = [deferred(), deferred(), deferred(), deferred()];
    let call = 0;
    let hook!: SetHook;
    function SetProbe({ onHook }: { onHook: (h: SetHook) => void }) {
      const h = useControllableAction<readonly string[], Toggle>({
        controlled,
        defaultValue: undefined,
        initialValue: [],
        action: () => runs[call++]!.promise,
        reducer: (prev, _next, details) => apply(prev, details),
        warn: { component: "SetProbe", prop: "value" },
        log: undefined,
      });
      onHook(h);
      return (
        <output data-testid="value">
          {h.committed.join(",")}|{h.optimistic.join(",")}
        </output>
      );
    }
    const view = render(<SetProbe onHook={(h) => (hook = h)} />);
    /** Dispatches a toggle on top of the shown (optimistic) set, as the components do. */
    const toggle = (item: string, on: boolean) => {
      const details = { event: undefined, item, on } as Toggle;
      hook.dispatch(apply(hook.optimistic, details), details);
    };
    return { runs, toggle, value: () => view.getByTestId("value").textContent, hook: () => hook };
  }

  it.each([
    ["the rejection first", [0, 1]],
    ["the resolution first", [1, 0]],
  ] as const)("drops a rejected item's change (%s)", async (_label, order) => {
    const { runs, toggle, value } = setupSet();
    act(() => toggle("a", true));
    act(() => toggle("b", true));
    expect(value()).toBe("|a,b");
    for (const i of order) {
      await act(async () => {
        if (i === 0) runs[0]!.reject(new Error("a failed"));
        else runs[1]!.resolve();
      });
    }
    expect(value()).toBe("b|b");
  });

  // Discriminating: dispatch order gives {c}; resolution order would give {a, c}; the old
  // latest-dispatch commit gave {b, c} (the latest `next` included the rejected b).
  it("applies the resolved changes in dispatch order, whatever order they resolve in", async () => {
    const { runs, toggle, value } = setupSet();
    act(() => toggle("a", true));
    act(() => toggle("a", false));
    act(() => toggle("b", true));
    act(() => toggle("c", true));
    expect(value()).toBe("|b,c");
    await act(async () => runs[1]!.resolve());
    await act(async () => runs[0]!.resolve());
    await act(async () => runs[2]!.reject(new Error("b failed")));
    // Still in flight: nothing is committed before every dispatch settled.
    expect(value()).toBe("|b,c");
    await act(async () => runs[3]!.resolve());
    expect(value()).toBe("c|c");
  });

  // #153: `{ whole: true }` bypasses the reducer, in the optimistic step and in the replay. A patch
  // replay of the whole dispatch below ("z" on) would keep the earlier resolved "a".
  it("a whole dispatch replaces the value in the optimistic step and in the replay", async () => {
    const { runs, toggle, value, hook } = setupSet();
    act(() => toggle("a", true));
    act(() =>
      hook().dispatch(["z"], { event: undefined, item: "z", on: true } as Toggle, { whole: true }),
    );
    expect(value()).toBe("|z");
    act(() => toggle("b", true));
    expect(value()).toBe("|b,z");
    await act(async () => runs[0]!.resolve());
    await act(async () => runs[1]!.resolve());
    await act(async () => runs[2]!.resolve());
    expect(value()).toBe("b,z|b,z");
  });

  it("a whole dispatch that rejects leaves no trace; the others still fold", async () => {
    const { runs, toggle, value, hook } = setupSet();
    act(() => toggle("a", true));
    act(() =>
      hook().dispatch(["z"], { event: undefined, item: "z", on: true } as Toggle, { whole: true }),
    );
    act(() => toggle("b", true));
    expect(value()).toBe("|b,z");
    // Superseded, so reported rather than thrown (conventions 2.4).
    await act(async () => runs[1]!.reject(new Error("z failed")));
    await act(async () => runs[0]!.resolve());
    await act(async () => runs[2]!.resolve());
    expect(value()).toBe("a,b|a,b");
  });

  it("controlled: never writes", async () => {
    const { runs, toggle, value } = setupSet(["x"]);
    act(() => toggle("a", true));
    await act(async () => runs[0]!.resolve());
    expect(value()).toBe("x|x");
  });
});

describe("intendedValue (conventions 3.8 rule 1)", () => {
  it("is the latest in-flight dispatch's next when there is one", () => {
    expect(intendedValue(() => ({ next: true }), false)).toBe(true);
  });

  it("keeps a nullish in-flight next instead of falling back", () => {
    expect(intendedValue<string | null>(() => ({ next: null }), "a")).toBeNull();
  });

  it("is the optimistic value with nothing in flight, or no latestInFlight at all", () => {
    expect(intendedValue(() => null, "a")).toBe("a");
    expect(intendedValue(undefined, "a")).toBe("a");
  });
});

// #207 (conventions 2.4.1): an action that called `details.reject()` before it settled is treated
// as if it had rejected, except that nothing is thrown and nothing is reported.
describe("useControllableAction: details.reject()", () => {
  type RejectAction = ChangeAction<string, ActionDetails>;

  function RejectProbe({
    controlled,
    action,
    onHook,
  }: {
    controlled?: string;
    action: RejectAction;
    onHook: (hook: Hook) => void;
  }) {
    const hook = useControllableAction<string, ActionDetails>({
      controlled,
      defaultValue: undefined,
      initialValue: "a",
      action,
      warn: { component: "RejectProbe", prop: "value" },
      log: undefined,
    });
    onHook(hook);
    return (
      <output data-testid="value">
        {hook.committed}|{hook.optimistic}|{String(hook.pending)}
      </output>
    );
  }

  function setupReject(action: RejectAction, controlled?: string) {
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    const caught = vi.fn();
    let hook!: Hook;
    const view = render(
      <ErrorCatcher onError={caught}>
        <RejectProbe controlled={controlled} action={action} onHook={(h) => (hook = h)} />
      </ErrorCatcher>,
    );
    return {
      reportError,
      caught,
      view,
      dispatch: (next: string) => hook.dispatch(next, createActionDetails(undefined, {})),
      value: () => view.queryByTestId("value")?.textContent,
    };
  }

  it("uncontrolled, async: optimistic reverts, nothing committed, no boundary, no reportError; pending ends at the settle", async () => {
    const run = deferred();
    let details!: Rejectable;
    const t = setupReject(async (_next, d) => {
      details = d;
      await run.promise;
    });
    act(() => t.dispatch("b"));
    expect(t.value()).toBe("a|b|true");
    // Read at the settle, not at the call: still pending, still optimistic.
    await act(async () => details.reject());
    expect(t.value()).toBe("a|b|true");
    await act(async () => run.resolve());
    expect(t.value()).toBe("a|a|false");
    expect(t.caught).not.toHaveBeenCalled();
    expect(t.reportError).not.toHaveBeenCalled();
  });

  it("uncontrolled, sync: reject() before returning does the same", async () => {
    const t = setupReject((_next, d) => {
      d.reject();
    });
    await act(async () => t.dispatch("b"));
    expect(t.value()).toBe("a|a|false");
    expect(t.caught).not.toHaveBeenCalled();
    expect(t.reportError).not.toHaveBeenCalled();
  });

  it("controlled, without adopting: the value shown is the prop", async () => {
    const t = setupReject((_next, d) => d.reject(), "a");
    await act(async () => t.dispatch("b"));
    expect(t.value()).toBe("a|a|false");
    expect(t.caught).not.toHaveBeenCalled();
  });

  it("controlled, the parent adopts and calls reject(): the adopted value", async () => {
    vi.stubGlobal("reportError", vi.fn());
    let hook!: Hook;
    function Parent() {
      const [value, setValue] = useState("a");
      return (
        <RejectProbe
          controlled={value}
          action={(next, d) => {
            setValue(next);
            d.reject();
          }}
          onHook={(h) => (hook = h)}
        />
      );
    }
    const view = render(<Parent />);
    await act(async () => hook.dispatch("b", createActionDetails(undefined, {})));
    expect(view.getByTestId("value").textContent).toBe("b|b|false");
  });

  it("twice equals once", async () => {
    const t = setupReject(async (_next, d) => {
      d.reject();
      d.reject();
    });
    await act(async () => t.dispatch("b"));
    expect(t.value()).toBe("a|a|false");
    expect(t.caught).not.toHaveBeenCalled();
  });

  it("after the settle: no effect, and one development warning", async () => {
    const error = silenceErrors();
    let details!: Rejectable;
    const t = setupReject((_next, d) => {
      details = d;
    });
    await act(async () => t.dispatch("b"));
    expect(t.value()).toBe("b|b|false");
    await act(async () => details.reject());
    expect(t.value()).toBe("b|b|false");
    expect(error).toHaveBeenCalledOnce();
    expect(String(error.mock.calls[0]![0])).toMatch(/^RejectProbe: `details\.reject\(\)`/);
  });

  it("reject() and then a throw: the boundary gets the error", async () => {
    silenceErrors();
    const failure = new Error("failed");
    const t = setupReject(async (_next, d) => {
      d.reject();
      throw failure;
    });
    await act(async () => t.dispatch("b"));
    expect(t.caught).toHaveBeenCalledWith(failure);
  });

  it("overlap: the latest calls reject(), the older resolves: nothing committed", async () => {
    const runs = [deferred(), deferred()];
    const calls: Rejectable[] = [];
    const t = setupReject(async (_next, d) => {
      const i = calls.push(d) - 1;
      await runs[i]!.promise;
    });
    act(() => {
      t.dispatch("b");
      t.dispatch("c");
    });
    expect(t.value()).toBe("a|c|true");
    calls[1]!.reject();
    await act(async () => runs[1]!.resolve());
    await act(async () => runs[0]!.resolve());
    expect(t.value()).toBe("a|a|false");
    expect(t.reportError).not.toHaveBeenCalled();
    expect(t.caught).not.toHaveBeenCalled();
  });

  it("overlap: the older calls reject(), the latest resolves: the latest is committed, nothing reported", async () => {
    const runs = [deferred(), deferred()];
    const calls: Rejectable[] = [];
    const t = setupReject(async (_next, d) => {
      const i = calls.push(d) - 1;
      await runs[i]!.promise;
    });
    act(() => {
      t.dispatch("b");
      t.dispatch("c");
    });
    calls[0]!.reject();
    await act(async () => runs[0]!.resolve());
    await act(async () => runs[1]!.resolve());
    expect(t.value()).toBe("c|c|false");
    expect(t.reportError).not.toHaveBeenCalled();
    expect(t.caught).not.toHaveBeenCalled();
  });

  it("owner gone: unmounted before the settle, then reject(): nothing thrown, nothing reported", async () => {
    const run = deferred();
    let details!: Rejectable;
    const t = setupReject(async (_next, d) => {
      details = d;
      await run.promise;
    });
    act(() => t.dispatch("b"));
    t.view.unmount();
    details.reject();
    await act(async () => run.resolve());
    expect(t.reportError).not.toHaveBeenCalled();
    expect(t.caught).not.toHaveBeenCalled();
  });

  it("hidden by <Activity> when it settles: nothing reported", async () => {
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    const run = deferred();
    let hook!: Hook;
    const probe = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <RejectProbe
          action={async (_next, d) => {
            d.reject();
            await run.promise;
          }}
          onHook={(h) => (hook = h)}
        />
      </Activity>
    );
    const view = render(probe("visible"));
    act(() => hook.dispatch("b", createActionDetails(undefined, {})));
    view.rerender(probe("hidden"));
    await act(async () => run.resolve());
    view.rerender(probe("visible"));
    expect(reportError).not.toHaveBeenCalled();
    expect(view.getByTestId("value").textContent).toBe("a|a|false");
  });
});

describe("useControllableAction: details.reject() in set-valued state", () => {
  interface Toggle extends ActionDetails {
    readonly item: string;
    readonly on: boolean;
  }
  type SetHook = ControllableAction<readonly string[], Toggle>;
  const apply = (prev: readonly string[], details: Toggle): readonly string[] =>
    details.on
      ? [...prev.filter((v) => v !== details.item), details.item].sort()
      : prev.filter((v) => v !== details.item);

  it("A calls reject(), B resolves: the set ends with B only (the replay drops A)", async () => {
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    const runs = [deferred(), deferred()];
    const calls: Rejectable[] = [];
    let hook!: SetHook;
    function SetProbe() {
      const h = useControllableAction<readonly string[], Toggle>({
        controlled: undefined,
        defaultValue: undefined,
        initialValue: [],
        action: async (_next, d) => {
          const i = calls.push(d) - 1;
          await runs[i]!.promise;
        },
        reducer: (prev, _next, details) => apply(prev, details),
        warn: { component: "SetProbe", prop: "value" },
        log: undefined,
      });
      hook = h;
      return (
        <output data-testid="value">
          {h.committed.join(",")}|{h.optimistic.join(",")}
        </output>
      );
    }
    const view = render(<SetProbe />);
    const toggle = (item: string) => {
      const details = createActionDetails(undefined, { item, on: true });
      hook.dispatch(apply(hook.optimistic, details), details);
    };
    act(() => toggle("a"));
    act(() => toggle("b"));
    expect(view.getByTestId("value").textContent).toBe("|a,b");
    calls[0]!.reject();
    await act(async () => runs[0]!.resolve());
    await act(async () => runs[1]!.resolve());
    expect(view.getByTestId("value").textContent).toBe("b|b");
    expect(reportError).not.toHaveBeenCalled();
  });
});

// #220 (conventions 3.3.1): the dispatch option that runs the action and writes no state.
describe("useControllableAction: stateless dispatches", () => {
  /** A Probe in a boundary whose action settles per dispatch when the test says. */
  function setupStateless(controlled?: string) {
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    const runs: ReturnType<typeof deferred<void>>[] = [];
    const action = vi.fn((_next: string) => {
      const d = deferred();
      runs.push(d);
      return d.promise;
    });
    const caught = vi.fn();
    let hook!: Hook;
    const view = render(
      <ErrorCatcher onError={caught}>
        <Probe controlled={controlled} action={action} onHook={(h) => (hook = h)} />
      </ErrorCatcher>,
    );
    return {
      action,
      runs,
      caught,
      reportError,
      hook: () => hook,
      value: () => view.getByTestId("value").textContent,
    };
  }

  it("calls the action, is pending, writes no optimistic or committed value and no intent", async () => {
    const { action, runs, hook, value } = setupStateless();
    act(() => {
      hook().dispatch("x", {} as ActionDetails, { stateless: true });
    });
    expect(action).toHaveBeenCalledExactlyOnceWith("x", {});
    expect(value()).toBe("||true");
    expect(hook().latestInFlight()).toBeNull();
    await act(async () => runs[0]!.resolve());
    expect(value()).toBe("||false");
  });

  it("does not supersede a writing dispatch in flight: it commits when it resolves", async () => {
    const { runs, hook, value } = setupStateless();
    act(() => {
      hook().dispatch("a", {} as ActionDetails);
      hook().dispatch("x", {} as ActionDetails, { stateless: true });
    });
    expect(value()).toBe("|a|true");
    expect(hook().latestInFlight()).toEqual({ next: "a" });
    await act(async () => runs[1]!.resolve());
    await act(async () => runs[0]!.resolve());
    expect(value()).toBe("a|a|false");
  });

  it("is the latest dispatch for errors: an older writing one's rejection is reported", async () => {
    const { runs, caught, reportError, hook, value } = setupStateless();
    act(() => {
      hook().dispatch("a", {} as ActionDetails);
      hook().dispatch("x", {} as ActionDetails, { stateless: true });
    });
    const older = new Error("older");
    await act(async () => runs[0]!.reject(older));
    expect(reportError).toHaveBeenCalledExactlyOnceWith(older);
    expect(caught).not.toHaveBeenCalled();
    await act(async () => runs[1]!.resolve());
    expect(value()).toBe("||false");
  });

  it("its own rejection calls onReject and then reaches the boundary", async () => {
    silenceErrors();
    const { runs, caught, hook } = setupStateless();
    const onReject = vi.fn();
    act(() => {
      hook().dispatch("x", {} as ActionDetails, { stateless: true, onReject });
    });
    const error = new Error("no");
    await act(async () => runs[0]!.reject(error));
    expect(onReject).toHaveBeenCalledTimes(1);
    expect(caught).toHaveBeenCalledExactlyOnceWith(error);
  });

  it("controlled: the same, the parent's value shows throughout", async () => {
    const { runs, hook, value } = setupStateless("p");
    act(() => {
      hook().dispatch("x", {} as ActionDetails, { stateless: true });
    });
    expect(value()).toBe("p|p|true");
    await act(async () => runs[0]!.resolve());
    expect(value()).toBe("p|p|false");
  });
});
// #206 (conventions 2.3, 3.2, 3.3; internal-hooks.md 3.4): an uncontrolled dispatch with no action
// prop writes urgently and is not held by an action pending elsewhere; the content regions read
// `deferred`, which follows in a deferred render (and equals `committed` in a fact's commit).
describe("useControllableAction: the urgent path (#206)", () => {
  type Frame = { committed: string; deferred: string; optimistic: string; pending: boolean };

  function UrgentProbe({
    controlled,
    action,
    onHook,
    frames,
  }: {
    controlled?: string;
    action?: (next: string) => unknown;
    onHook: (hook: Hook) => void;
    frames: Frame[];
  }) {
    const hook = useControllableAction<string, ActionDetails>({
      controlled,
      defaultValue: controlled === undefined ? "a" : undefined,
      initialValue: "",
      action,
      warn: { component: "Probe", prop: "value" },
      log: undefined,
    });
    onHook(hook);
    const { committed, deferred, optimistic, pending } = hook;
    useLayoutEffect(() => {
      frames.push({ committed, deferred, optimistic, pending });
    });
    return (
      <output data-testid="value">
        {committed}|{deferred}|{optimistic}|{String(pending)}
      </output>
    );
  }

  /** An unrelated `useTransition` action, pending until `work` settles (conventions 2.3 item 5). */
  function Busy({ work }: { work: Promise<void> }) {
    const [pending, start] = useTransition();
    return (
      <button
        data-testid="busy"
        data-pending={pending || undefined}
        onClick={() => start(() => work)}
      >
        busy
      </button>
    );
  }

  function setupUrgent(props: { controlled?: string; action?: (next: string) => unknown }) {
    let hook!: Hook;
    const frames: Frame[] = [];
    const work = deferred();
    const view = render(
      <>
        <Busy work={work.promise} />
        <UrgentProbe {...props} frames={frames} onHook={(h) => (hook = h)} />
      </>,
    );
    return {
      hook: () => hook,
      frames,
      work,
      value: () => view.getByTestId("value").textContent,
      busy: () => act(async () => view.getByTestId("busy").click()),
    };
  }

  it("no action prop: the write is urgent, `deferred` follows in its own commit, `pending` only until it does", () => {
    const { hook, frames, value } = setupUrgent({});
    frames.length = 0;
    act(() => {
      hook().dispatch("b", {} as ActionDetails);
    });
    expect(frames).toEqual([
      // The urgent commit: the trigger value at once, the content one render behind.
      { committed: "b", deferred: "a", optimistic: "b", pending: true },
      // The deferred commit.
      { committed: "b", deferred: "b", optimistic: "b", pending: false },
    ]);
    expect(value()).toBe("b|b|b|false");
  });

  it("no action prop: not held by an unrelated pending action", async () => {
    const { hook, value, busy, work } = setupUrgent({});
    await busy();
    act(() => {
      hook().dispatch("b", {} as ActionDetails);
    });
    expect(value()).toBe("b|b|b|false");
    await act(async () => work.resolve());
    expect(value()).toBe("b|b|b|false");
  });

  it("with an action prop (even one that returns no promise): the awaited path, held by an unrelated pending action", async () => {
    const action = vi.fn();
    const { hook, value, busy, work } = setupUrgent({ action });
    await busy();
    act(() => {
      hook().dispatch("b", {} as ActionDetails);
    });
    expect(action).toHaveBeenCalledExactlyOnceWith("b", expect.anything());
    // Optimistic and pending at once; committed (and with it `deferred`) waits for the other
    // action.
    expect(value()).toBe("a|a|b|true");
    await act(async () => work.resolve());
    expect(value()).toBe("b|b|b|false");
  });

  it("controlled: the awaited path, held by an unrelated pending action", async () => {
    let setValue!: (v: string) => void;
    function Parent({ work }: { work: Promise<void> }) {
      const [v, set] = useState("a");
      setValue = set;
      return (
        <>
          <Busy work={work} />
          <UrgentProbe
            controlled={v}
            action={(next) => set(next)}
            frames={[]}
            onHook={(h) => (hook = h)}
          />
        </>
      );
    }
    let hook!: Hook;
    const work = deferred();
    const view = render(<Parent work={work.promise} />);
    await act(async () => view.getByTestId("busy").click());
    act(() => {
      hook.dispatch("b", {} as ActionDetails);
    });
    expect(view.getByTestId("value").textContent).toBe("a|a|b|true");
    await act(async () => work.resolve());
    expect(view.getByTestId("value").textContent).toBe("b|b|b|false");
    // A controlled parent's own urgent write reaches `deferred` one deferred render later.
    await act(async () => setValue("c"));
    expect(view.getByTestId("value").textContent).toBe("c|c|c|false");
  });

  it("a fact is not deferred: `deferred` equals `committed` in the fact's own commit", () => {
    const { hook, frames } = setupUrgent({});
    frames.length = 0;
    act(() => {
      hook().adoptFact("z");
    });
    expect(frames[0]).toEqual({ committed: "z", deferred: "z", optimistic: "z", pending: false });
    expect(hook().epoch).toBe(1);
  });

  it("an urgent write is the in-flight intent until a commit contains it", () => {
    const { hook } = setupUrgent({});
    let seen: { readonly next: string } | null = null;
    act(() => {
      hook().dispatch("b", {} as ActionDetails);
      // Same task, before React rendered: what a second dispatch must build on.
      seen = hook().latestInFlight();
    });
    expect(seen).toEqual({ next: "b" });
    expect(hook().latestInFlight()).toBeNull();
  });

  it("the latest dispatch's types ride on a companion transition (one per urgent dispatch)", () => {
    let hook!: Hook;
    function TypesProbe() {
      hook = useControllableAction<string, ActionDetails>({
        controlled: undefined,
        defaultValue: "a",
        initialValue: "",
        action: undefined,
        transitionTypes: () => ["fsui-probe"],
        warn: { component: "Probe", prop: "value" },
        log: undefined,
      });
      return null;
    }
    render(<TypesProbe />);
    // No assertion on React's queue (browser rows do that, testing 10.1): the dispatch must not
    // throw, and `addTransitionType` outside a transition would.
    act(() => {
      hook.dispatch("b", {} as ActionDetails);
    });
    expect(hook.committed).toBe("b");
  });
});

// #206 S4: a mixed burst. An awaited dispatch is in flight, then the owner loses its action prop
// and dispatches on the urgent path.
describe("useControllableAction: a mixed burst (#206 S4)", () => {
  it("single-valued: the urgent value shows and stays; the older dispatch commits nothing and its rejection is reported", async () => {
    silenceErrors();
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    const caught = vi.fn();
    const d = deferred();
    let hook!: Hook;
    const onHook = (h: Hook) => (hook = h);
    const view = render(
      <ErrorCatcher onError={caught}>
        <Probe action={() => d.promise} onHook={onHook} />
      </ErrorCatcher>,
    );
    act(() => {
      hook.dispatch("x", {} as ActionDetails);
    });
    expect(view.getByTestId("value").textContent).toBe("|x|true");
    view.rerender(
      <ErrorCatcher onError={caught}>
        <Probe action={undefined as never} onHook={onHook} />
      </ErrorCatcher>,
    );
    act(() => {
      hook.dispatch("u", {} as ActionDetails);
    });
    // The urgent write drops the in-flight optimistic value; the older action still runs.
    expect(view.getByTestId("value").textContent).toBe("u|u|true");
    const err = new Error("older");
    await act(async () => d.reject(err));
    expect(view.getByTestId("value").textContent).toBe("u|u|false");
    expect(reportError).toHaveBeenCalledExactlyOnceWith(err);
    expect(caught).not.toHaveBeenCalled();
  });

  it("single-valued: the older dispatch resolving afterwards commits nothing", async () => {
    const d = deferred();
    let hook!: Hook;
    const onHook = (h: Hook) => (hook = h);
    const view = render(<Probe action={() => d.promise} onHook={onHook} />);
    act(() => {
      hook.dispatch("x", {} as ActionDetails);
    });
    view.rerender(<Probe action={undefined as never} onHook={onHook} />);
    act(() => {
      hook.dispatch("u", {} as ActionDetails);
    });
    await act(async () => d.resolve());
    expect(view.getByTestId("value").textContent).toBe("u|u|false");
  });

  it("set-valued: the set ends with both changes", async () => {
    interface Item extends ActionDetails {
      readonly item: string;
    }
    type SetHook = ControllableAction<readonly string[], Item>;
    const add = (prev: readonly string[], details: Item) => [...prev, details.item].sort();
    const d = deferred();
    let hook!: SetHook;
    function SetProbe({ action }: { action: (() => Promise<void>) | undefined }) {
      hook = useControllableAction<readonly string[], Item>({
        controlled: undefined,
        defaultValue: undefined,
        initialValue: [],
        action,
        reducer: (prev, _next, details) => add(prev, details),
        warn: { component: "SetProbe", prop: "value" },
        log: undefined,
      });
      return (
        <output data-testid="value">
          {hook.committed.join(",")}|{hook.optimistic.join(",")}
        </output>
      );
    }
    const view = render(<SetProbe action={() => d.promise} />);
    const toggle = (item: string) => {
      const details = { event: undefined, item } as Item;
      hook.dispatch(add(hook.optimistic, details), details);
    };
    act(() => toggle("a"));
    view.rerender(<SetProbe action={undefined} />);
    act(() => toggle("b"));
    // The urgent change is committed; the awaited one is still optimistic only.
    expect(view.getByTestId("value").textContent).toBe("b|a,b");
    await act(async () => d.resolve());
    expect(view.getByTestId("value").textContent).toBe("a,b|a,b");
  });
});
// #206 review N1, N2: a fact and an urgent-path write in the same task, before React rendered.
describe("useControllableAction: a fact next to an urgent write (#206 review)", () => {
  type Frame = { committed: string; deferred: string };
  function FactProbe({ onHook, frames }: { onHook: (h: Hook) => void; frames: Frame[] }) {
    const hook = useControllableAction<string, ActionDetails>({
      controlled: undefined,
      defaultValue: "a",
      initialValue: "",
      action: undefined,
      warn: { component: "Probe", prop: "value" },
      log: undefined,
    });
    onHook(hook);
    const { committed, deferred } = hook;
    useLayoutEffect(() => {
      frames.push({ committed, deferred });
    });
    return null;
  }

  it("an urgent write after a fact is still deferred (only the fact's own value is not)", () => {
    let hook!: Hook;
    const frames: Frame[] = [];
    render(<FactProbe onHook={(h) => (hook = h)} frames={frames} />);
    frames.length = 0;
    act(() => {
      hook.adoptFact("z");
      hook.dispatch("b", {} as ActionDetails);
    });
    expect(frames).toEqual([
      { committed: "b", deferred: "a" },
      { committed: "b", deferred: "b" },
    ]);
  });

  it("a fact after an urgent write is the intent until the commit", () => {
    let hook!: Hook;
    render(<FactProbe onHook={(h) => (hook = h)} frames={[]} />);
    let seen: { readonly next: string } | null = null;
    act(() => {
      hook.dispatch("b", {} as ActionDetails);
      hook.adoptFact("z");
      seen = hook.latestInFlight();
    });
    expect(seen).toEqual({ next: "z" });
    expect(hook.latestInFlight()).toBeNull();
    expect(hook.committed).toBe("z");
  });
});

// #300 (conventions 2.4.2; internal-hooks.md 3.4): the `keepDraft` opt-in of a dispatch, and what
// `onReject` / `onResolve` are told.
describe("useControllableAction: keepDraft (#300)", () => {
  type KeptDetails = ActionDetails & Rejectable & DraftKeepable;

  function setupKeep(controlled?: string) {
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    const caught = vi.fn();
    const seen: KeptDetails[] = [];
    let behave: (d: KeptDetails, next: string) => unknown = () => undefined;
    const action = vi.fn((next: string, details: ActionDetails & Rejectable) => {
      seen.push(details as KeptDetails);
      return behave(details as KeptDetails, next);
    });
    let hook!: Hook;
    const view = render(
      <ErrorCatcher onError={caught}>
        <Probe controlled={controlled} action={action} onHook={(h) => (hook = h)} />
      </ErrorCatcher>,
    );
    return {
      action,
      seen,
      caught,
      reportError,
      set: (fn: typeof behave) => {
        behave = fn;
      },
      hook: () => hook,
      value: () => view.getByTestId("value").textContent,
      unmount: view.unmount,
    };
  }

  const details = () => createActionDetails(undefined, { reason: "activate" });

  it("without the opt-in, the action's details.keepDraft is undefined", async () => {
    const { seen, hook } = setupKeep();
    await act(async () => hook().dispatch("a", details()));
    expect(seen[0]!.keepDraft).toBeUndefined();
    expect("keepDraft" in seen[0]!).toBe(false);
  });

  it.each([undefined, "p"])(
    "a writing dispatch refused with keepDraft(m) (controlled: %s): onReject is told, nothing written or reported",
    async (controlled) => {
      const { set, hook, value, caught, reportError } = setupKeep(controlled);
      set(async (d) => d.keepDraft("Not saved"));
      const onReject = vi.fn();
      const onResolve = vi.fn();
      await act(async () =>
        hook().dispatch("a", details(), { keepDraft: true, onReject, onResolve }),
      );
      expect(onReject).toHaveBeenCalledExactlyOnceWith({
        keptDraft: true,
        message: "Not saved",
        latest: true,
        connected: true,
      });
      expect(onResolve).not.toHaveBeenCalled();
      const shown = controlled ?? "";
      expect(value()).toBe(`${shown}|${shown}|false`);
      expect(caught).not.toHaveBeenCalled();
      expect(reportError).not.toHaveBeenCalled();
    },
  );

  it("a refusal that settles after the owner unmounted is told connected: false", async () => {
    const { set, hook, unmount } = setupKeep();
    const onReject = vi.fn();
    const gate = deferred();
    set(async (d) => {
      await gate.promise;
      d.keepDraft("late");
    });
    act(() => {
      void hook().dispatch("a", details(), { keepDraft: true, onReject });
    });
    unmount();
    await act(async () => gate.resolve());
    expect(onReject).toHaveBeenCalledExactlyOnceWith({
      keptDraft: true,
      message: "late",
      latest: true,
      connected: false,
    });
  });

  it("a stateless dispatch: the same, and onResolve when it resolves", async () => {
    const { set, hook } = setupKeep();
    const onReject = vi.fn();
    const onResolve = vi.fn();
    set(async (d) => d.keepDraft());
    await act(async () =>
      hook().dispatch("x", details(), { stateless: true, keepDraft: true, onReject, onResolve }),
    );
    expect(onReject).toHaveBeenCalledExactlyOnceWith({
      keptDraft: true,
      message: undefined,
      latest: true,
      connected: true,
    });
    set(() => undefined);
    await act(async () =>
      hook().dispatch("x", details(), { stateless: true, keepDraft: true, onReject, onResolve }),
    );
    expect(onResolve).toHaveBeenCalledTimes(1);
    expect(onReject).toHaveBeenCalledTimes(1);
  });

  it("reject() and a throw are told as not kept; a superseded dispatch is told it is not the latest", async () => {
    silenceErrors();
    const { set, hook, caught } = setupKeep();
    const onReject = vi.fn();
    set(async (d) => d.reject());
    await act(async () => hook().dispatch("a", details(), { keepDraft: true, onReject }));
    expect(onReject).toHaveBeenLastCalledWith({
      keptDraft: false,
      message: undefined,
      latest: true,
      connected: true,
    });
    const first = deferred();
    set(async (d, next) => {
      if (next === "b") {
        await first.promise;
        d.keepDraft("old");
      }
    });
    await act(async () => {
      hook().dispatch("b", details(), { keepDraft: true, onReject });
      hook().dispatch("c", details(), { keepDraft: true, onReject });
    });
    await act(async () => first.resolve());
    expect(onReject).toHaveBeenLastCalledWith({
      keptDraft: true,
      message: "old",
      latest: false,
      connected: true,
    });
    const boom = new Error("boom");
    set(async (d) => {
      d.keepDraft();
      throw boom;
    });
    await act(async () => hook().dispatch("d", details(), { keepDraft: true, onReject }));
    expect(onReject).toHaveBeenLastCalledWith({
      keptDraft: false,
      message: undefined,
      latest: true,
      connected: true,
    });
    expect(caught).toHaveBeenCalledExactlyOnceWith(boom);
  });
});
