// Unit rows for `useActionTrigger` (design/components/button.md 16.4 H1). The parts that use it
// (Button, Dialog.Close, Popover.Close, Menu.Item, Toast.Action, the Slider and NumberField steps)
// cover it through their own suites; these rows pin the default (runs overlap, #146) and the
// guard (`ignoreWhilePending: true`, a part whose `whilePending` is "ignore").
import { act, render, screen } from "@testing-library/react";
import { Activity, Suspense, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  createSuspender,
  deferred,
  errorProbe,
  ErrorWatch,
  expectReported,
  silenceErrors,
} from "../../__tests__/helpers.js";
import type { Rejectable } from "../types.js";
import type { ErrorProbe } from "../../__tests__/helpers.js";
import { createActionDetails } from "./action-details.js";
import { callAction } from "./call-action.js";
import { useActionTrigger } from "./use-action-trigger.js";
import { useConnected } from "./use-connected.js";
import { useTurns } from "./use-turns.js";
import type { ActionTrigger, ActionTriggerOptions } from "./use-action-trigger.js";

function Probe({
  options,
  onHook,
}: {
  options?: Partial<ActionTriggerOptions>;
  onHook: (hook: ActionTrigger) => void;
}) {
  const hook = useActionTrigger({ part: "Probe.Go", ...options });
  onHook(hook);
  return <output data-testid="pending">{String(hook.pending)}</output>;
}

function setup(options?: Partial<ActionTriggerOptions>, errors?: ErrorProbe) {
  let hook!: ActionTrigger;
  const probe = <Probe options={options} onHook={(h) => (hook = h)} />;
  const view = render(errors ? <ErrorWatch probe={errors}>{probe}</ErrorWatch> : probe);
  return {
    hook: () => hook,
    pending: () => view.queryByTestId("pending")?.textContent,
  };
}

describe('useActionTrigger: ignoreWhilePending: true (whilePending="ignore")', () => {
  it("a second run while the first is in flight is ignored; after settle it runs", async () => {
    const { hook, pending } = setup({ ignoreWhilePending: true });
    const first = deferred();
    const work = vi.fn(() => first.promise);
    const then = vi.fn();
    let started!: boolean;
    let again!: boolean;
    act(() => {
      started = hook().run(work, then);
      // Same task: React's `pending` is still the stale `false`, the counter of unsettled promises is not.
      again = hook().run(work, then);
    });
    expect(started).toBe(true);
    expect(again).toBe(false);
    expect(work).toHaveBeenCalledTimes(1);
    expect(pending()).toBe("true");
    act(() => {
      again = hook().run(work, then);
    });
    expect(again).toBe(false);
    expect(work).toHaveBeenCalledTimes(1);
    await act(async () => first.resolve());
    expect(then).toHaveBeenCalledTimes(1);
    expect(pending()).toBe("false");
    await act(async () => {
      again = hook().run(() => undefined, then);
    });
    expect(again).toBe(true);
    expect(then).toHaveBeenCalledTimes(2);
  });

  it("the run's rejection is reported; the part stays and runs again", async () => {
    const errors = errorProbe();
    const { hook, pending } = setup({ ignoreWhilePending: true }, errors);
    const first = deferred();
    act(() => {
      hook().run(() => first.promise);
    });
    await act(async () => first.reject(new Error("failed")));
    expectReported(errors, expect.objectContaining({ message: "failed" }));
    expect(errors.reported.mock.calls[0]![1]).toEqual({ component: "Probe", scope: [] });
    expect(pending()).toBe("false");
    let again!: boolean;
    await act(async () => {
      again = hook().run(() => undefined);
    });
    expect(again).toBe(true);
  });
});

// #329, conventions 2.5.1: only an unsettled promise is waited for, and `awaiting` is its
// rendered form, which does not wait for a commit that something else holds.
describe("useActionTrigger: awaiting", () => {
  it("a work that returns no promise is never waited for, also in the same task", async () => {
    const { hook } = setup({ ignoreWhilePending: true });
    const seen: boolean[] = [];
    const work = vi.fn();
    await act(async () => {
      for (let i = 0; i < 3; i++) hook().run(work);
      seen.push(hook().ignoresNow());
    });
    expect(work).toHaveBeenCalledTimes(3);
    expect(seen).toEqual([false]);
    expect(hook().awaiting).toBe(false);
  });

  it("is true while a promise is unsettled and false once it settled, under a held commit too", async () => {
    const { hook } = setup({ ignoreWhilePending: true });
    const other = setup();
    const mine = deferred();
    const held = deferred();
    act(() => {
      other.hook().run(() => held.promise);
    });
    act(() => {
      hook().run(() => mine.promise);
    });
    expect(hook().awaiting).toBe(true);
    expect(hook().ignoresNow()).toBe(true);
    await act(async () => mine.resolve());
    expect(hook().pending).toBe(true);
    expect(hook().awaiting).toBe(false);
    expect(hook().ignoresNow()).toBe(false);
    await act(async () => held.resolve());
    expect(hook().pending).toBe(false);
  });

  it("overlapping runs: true until the last promise settled, a rejected one included", async () => {
    const errors = errorProbe();
    const { hook } = setup({ ignoreWhilePending: false }, errors);
    const runs = [deferred(), deferred()];
    act(() => {
      for (const run of runs) hook().run(() => run.promise);
      hook().run(() => undefined);
    });
    await act(async () => runs[1]!.reject(new Error("x")));
    expect(hook().awaiting).toBe(true);
    await act(async () => runs[0]!.resolve());
    expect(hook().awaiting).toBe(false);
  });
});

describe("useActionTrigger: runs overlap (the default since #146; the continuous controls)", () => {
  it("the default runs both; pending stays until both settle", async () => {
    const { hook, pending } = setup();
    const runs = [deferred(), deferred()];
    const work = vi.fn((i: number) => runs[i]!.promise);
    const then = vi.fn();
    let results: boolean[] = [];
    act(() => {
      results = [hook().run(() => work(0), then), hook().run(() => work(1), then)];
    });
    expect(results).toEqual([true, true]);
    expect(work).toHaveBeenCalledTimes(2);
    await act(async () => runs[1]!.resolve());
    // The latest resolved, but a run is still in flight: `then` waits (#146 review F1).
    expect(then).not.toHaveBeenCalled();
    await act(async () => runs[0]!.resolve());
    expect(then).toHaveBeenCalledTimes(1);
    expect(pending()).toBe("false");
  });

  it("`then` is the latest run's, once the last run settles; not at all if the latest rejected", async () => {
    const errors = errorProbe();
    const { hook } = setup(undefined, errors);
    const runs = [deferred(), deferred(), deferred(), deferred()];
    const thens = [vi.fn(), vi.fn(), vi.fn(), vi.fn()];
    act(() => {
      hook().run(() => runs[0]!.promise, thens[0]);
      hook().run(() => runs[1]!.promise, thens[1]);
    });
    await act(async () => runs[0]!.resolve());
    await act(async () => runs[1]!.resolve());
    expect(thens[0]).not.toHaveBeenCalled();
    expect(thens[1]).toHaveBeenCalledTimes(1);
    // The latest rejects after an older run resolved: no `then` at all.
    act(() => {
      hook().run(() => runs[2]!.promise, thens[2]);
      hook().run(() => runs[3]!.promise, thens[3]);
    });
    await act(async () => runs[2]!.resolve());
    await act(async () => runs[3]!.reject(new Error("latest")));
    expect(thens[2]).not.toHaveBeenCalled();
    expect(thens[3]).not.toHaveBeenCalled();
  });

  // #157 safety net (memo/reviewer/refactor-test-safety.md UAT6): a new run clears the
  // continuation an earlier latest run left waiting, so it cannot run when the new latest run
  // rejects and an older one settles last.
  it("three overlapping runs: a resolved continuation does not survive a newer run that rejects", async () => {
    silenceErrors();
    const errors = errorProbe();
    const { hook } = setup(undefined, errors);
    const slow = deferred();
    const a = deferred();
    const b = deferred();
    const thens = { slow: vi.fn(), a: vi.fn(), b: vi.fn() };
    act(() => {
      hook().run(() => slow.promise, thens.slow);
      hook().run(() => a.promise, thens.a);
    });
    // A, the latest, resolves while the slow run is in flight: its `then` waits.
    await act(async () => a.resolve());
    expect(thens.a).not.toHaveBeenCalled();
    // B starts (the latest now) and rejects.
    act(() => {
      hook().run(() => b.promise, thens.b);
    });
    const failure = new Error("latest failed");
    await act(async () => b.reject(failure));
    // The slow run settles last: the latest run rejected, so no continuation runs.
    await act(async () => slow.resolve());
    expect(thens.a).not.toHaveBeenCalled();
    expect(thens.b).not.toHaveBeenCalled();
    expect(thens.slow).not.toHaveBeenCalled();
    expectReported(errors, failure);
  });

  it("three overlapping runs: the newest's continuation runs when it resolves and an older one settles last", async () => {
    const { hook } = setup();
    const slow = deferred();
    const a = deferred();
    const b = deferred();
    const thens = { slow: vi.fn(), a: vi.fn(), b: vi.fn() };
    act(() => {
      hook().run(() => slow.promise, thens.slow);
      hook().run(() => a.promise, thens.a);
    });
    await act(async () => a.resolve());
    act(() => {
      hook().run(() => b.promise, thens.b);
    });
    await act(async () => b.resolve());
    expect(thens.b).not.toHaveBeenCalled();
    await act(async () => slow.resolve());
    expect(thens.a).not.toHaveBeenCalled();
    expect(thens.b).toHaveBeenCalledTimes(1);
    expect(thens.slow).not.toHaveBeenCalled();
  });

  // moved from the Close / Item rows, #81
  it.each([
    ["while the newer run is pending", false],
    ["after the newer run resolved", true],
  ] as const)("a superseded rejection %s is reported", async (_label, newerFirst) => {
    const errors = errorProbe();
    const then = vi.fn();
    const { hook, pending } = setup({ ignoreWhilePending: false }, errors);
    const runs = [deferred(), deferred()];
    act(() => {
      hook().run(() => runs[0]!.promise, then);
      hook().run(() => runs[1]!.promise, then);
    });
    if (newerFirst) await act(async () => runs[1]!.resolve());
    const older = new Error("older failed");
    await act(async () => runs[0]!.reject(older));
    if (!newerFirst) await act(async () => runs[1]!.resolve());
    expectReported(errors, older);
    // The rejected run skips its `then`; the newer one ran its own.
    expect(then).toHaveBeenCalledTimes(1);
    expect(pending()).toBe("false");
  });
});

describe("useActionTrigger: openGeneration", () => {
  it("skips `then` when the generation changed after the run began", async () => {
    let generation = 1;
    const { hook } = setup({ openGeneration: () => generation });
    const work = deferred();
    const then = vi.fn();
    act(() => {
      hook().run(() => work.promise, then);
    });
    generation = 2;
    await act(async () => work.resolve());
    expect(then).not.toHaveBeenCalled();
  });
});
describe("useActionTrigger: superseded rejections, burst and unmount", () => {
  function runThree(hook: () => ActionTrigger) {
    const runs = [deferred(), deferred(), deferred()];
    act(() => {
      for (const run of runs) hook().run(() => run.promise);
    });
    return runs;
  }

  it("reports every rejection of a burst, each once and as it arrives", async () => {
    const errors = errorProbe();
    const { hook } = setup({ ignoreWhilePending: false }, errors);
    const runs = runThree(hook);
    const first = new Error("first");
    const second = new Error("second");
    await act(async () => {
      runs[0]!.reject(first);
      runs[1]!.reject(second);
    });
    expectReported(errors, first, second);
    const latest = new Error("latest");
    await act(async () => runs[2]!.reject(latest));
    expectReported(errors, first, second, latest);
  });

  it("still reports superseded rejections once unmounted", async () => {
    const consoleError = silenceErrors();
    let hook!: ActionTrigger;
    const errors = errorProbe();
    const view = render(
      <ErrorWatch probe={errors}>
        <Probe options={{ ignoreWhilePending: false }} onHook={(h) => (hook = h)} />
      </ErrorWatch>,
    );
    const runs = runThree(() => hook);
    view.unmount();
    const first = new Error("first");
    const second = new Error("second");
    await act(async () => {
      runs[0]!.reject(first);
      runs[1]!.reject(second);
      runs[2]!.resolve();
    });
    expectReported(errors, first, second);
    expect(consoleError).not.toHaveBeenCalled();
  });
});

// #152: the latest run's rejection after its part left is reported like any other.
describe("useActionTrigger: the latest rejection once the part left", () => {
  function setupOwner(options?: Partial<ActionTriggerOptions>) {
    const errors = errorProbe();
    let hook!: ActionTrigger;
    type Mode = "shown" | "hidden" | "gone";
    function App({ mode }: { mode: Mode }) {
      return (
        // The provider stays mounted: only the part leaves, as a toast's Action does.
        <ErrorWatch probe={errors}>
          {mode === "gone" ? null : (
            <Activity mode={mode === "hidden" ? "hidden" : "visible"}>
              <Probe options={options} onHook={(h) => (hook = h)} />
            </Activity>
          )}
        </ErrorWatch>
      );
    }
    const view = render(<App mode="shown" />);
    const setMode = (mode: Mode) => view.rerender(<App mode={mode} />);
    return { errors, hook: () => hook, setMode };
  }

  it.each([
    ["the default", undefined],
    ["ignoreWhilePending: false", { ignoreWhilePending: false }],
    ["ignoreWhilePending: true", { ignoreWhilePending: true }],
  ] as const)("unmounted (%s): reported once, `then` skipped", async (_label, options) => {
    const consoleError = silenceErrors();
    const { errors, hook, setMode } = setupOwner(options);
    const run = deferred();
    const then = vi.fn();
    act(() => {
      hook().run(() => run.promise, then);
    });
    act(() => setMode("gone"));
    const failure = new Error("latest");
    await act(async () => run.reject(failure));
    expectReported(errors, failure);
    expect(then).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("hidden by <Activity>: reported once, not again on re-show", async () => {
    const { errors, hook, setMode } = setupOwner();
    const run = deferred();
    act(() => {
      hook().run(() => run.promise);
    });
    act(() => setMode("hidden"));
    const failure = new Error("latest");
    await act(async () => run.reject(failure));
    expectReported(errors, failure);
    act(() => setMode("shown"));
    await act(async () => {});
    expectReported(errors, failure);
  });

  it("still mounted: the same", async () => {
    const { errors, hook } = setupOwner();
    const run = deferred();
    act(() => {
      hook().run(() => run.promise);
    });
    const failure = new Error("latest");
    await act(async () => run.reject(failure));
    expectReported(errors, failure);
  });
});

// #207 (conventions 2.4.1): the parts call their action through `callAction`, so a
// `details.reject()` arrives here as the internal sentinel.
describe("useActionTrigger: details.reject()", () => {
  /** A work that calls the action through `callAction`, as the parts do. */
  const work = (action: (details: Rejectable) => unknown) => () =>
    callAction("Probe", createActionDetails(undefined, {}), action);

  function setupReject(options?: Partial<ActionTriggerOptions>) {
    const errors = errorProbe();
    return { ...setup(options, errors), errors };
  }

  it("skips `then`; nothing is reported; pending ends at the settle", async () => {
    const { hook, pending, errors } = setupReject({ ignoreWhilePending: true });
    const run = deferred();
    const then = vi.fn();
    act(() => {
      hook().run(
        work(async (d) => {
          d.reject();
          await run.promise;
        }),
        then,
      );
    });
    expect(pending()).toBe("true");
    await act(async () => run.resolve());
    expect(pending()).toBe("false");
    expect(then).not.toHaveBeenCalled();
    expectReported(errors);
  });

  it('"ignore": the part runs again after the settle', async () => {
    const { hook } = setupReject({ ignoreWhilePending: true });
    const then = vi.fn();
    await act(async () => {
      hook().run(
        work((d) => d.reject()),
        then,
      );
    });
    let again!: boolean;
    await act(async () => {
      again = hook().run(
        work(() => {}),
        then,
      );
    });
    expect(again).toBe(true);
    expect(then).toHaveBeenCalledTimes(1);
  });

  it('"run": the latest calls reject(), an older run resolves: `then` does not run', async () => {
    const { hook, errors } = setupReject();
    const runs = [deferred(), deferred()];
    const thens = [vi.fn(), vi.fn()];
    act(() => {
      hook().run(
        work(() => runs[0]!.promise),
        thens[0],
      );
      hook().run(
        work(async (d) => {
          d.reject();
          await runs[1]!.promise;
        }),
        thens[1],
      );
    });
    await act(async () => runs[1]!.resolve());
    await act(async () => runs[0]!.resolve());
    expect(thens[0]).not.toHaveBeenCalled();
    expect(thens[1]).not.toHaveBeenCalled();
    expectReported(errors);
  });

  it('"run": an older run calls reject(), the latest resolves: `then` runs once', async () => {
    const { hook, errors } = setupReject();
    const runs = [deferred(), deferred()];
    const thens = [vi.fn(), vi.fn()];
    act(() => {
      hook().run(
        work(async (d) => {
          d.reject();
          await runs[0]!.promise;
        }),
        thens[0],
      );
      hook().run(
        work(() => runs[1]!.promise),
        thens[1],
      );
    });
    await act(async () => runs[1]!.resolve());
    await act(async () => runs[0]!.resolve());
    expect(thens[0]).not.toHaveBeenCalled();
    expect(thens[1]).toHaveBeenCalledTimes(1);
    expectReported(errors);
  });

  it("the open generation is unaffected: a later resolved run still closes", async () => {
    let generation = 1;
    const { hook } = setupReject({ openGeneration: () => generation });
    const then = vi.fn();
    await act(async () => {
      hook().run(
        work((d) => d.reject()),
        then,
      );
    });
    expect(then).not.toHaveBeenCalled();
    expect(generation).toBe(1);
    await act(async () => {
      hook().run(
        work(() => {}),
        then,
      );
    });
    expect(then).toHaveBeenCalledTimes(1);
    generation = 2;
  });

  it("owner gone: unmounted when it settles, nothing reported", async () => {
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    let hook!: ActionTrigger;
    const view = render(<Probe onHook={(h) => (hook = h)} />);
    const run = deferred();
    act(() => {
      hook.run(
        work(async (d) => {
          await run.promise;
          d.reject();
        }),
      );
    });
    view.unmount();
    await act(async () => run.resolve());
    expect(reportError).not.toHaveBeenCalled();
  });
});

// The queue itself is in use-turns.test.tsx, what it does for a component in the suites of Slider,
// NumberField and TagGroup.
describe("useActionTrigger: turns (conventions 2.5)", () => {
  function setupTurns(keep: "newest" | "all") {
    let hook!: ActionTrigger;
    let setPage!: (page: string) => void;
    const suspender = createSuspender();
    suspender.resolve("one");
    function Owner() {
      const connected = useConnected();
      const turns = useTurns(connected, "Owner", "action");
      hook = useActionTrigger({ part: "Owner", turns: { of: turns, keep } });
      const [page, set] = useState("one");
      setPage = set;
      return (
        <Suspense fallback={<i data-testid="fallback" />}>
          <suspender.Suspender value={page} />
          <output data-testid="pending">{String(hook.pending)}</output>
        </Suspense>
      );
    }
    render(<Owner />);
    return { hook: () => hook, setPage: (page: string) => setPage(page), suspender };
  }

  it("`then` of the latest run, once, after a run that was replaced", async () => {
    const { hook } = setupTurns("newest");
    const runs = [deferred(), deferred()];
    const log: string[] = [];
    const run = (name: string, work: () => unknown) =>
      act(async () => void hook().run(work, () => log.push(name)));
    await run("a", () => runs[0]!.promise);
    await run("b", () => log.push("never"));
    await run("c", () => runs[1]!.promise);
    await act(async () => runs[0]!.resolve());
    expect(log).toEqual([]);
    await act(async () => runs[1]!.resolve());
    expect(log).toEqual(["c"]);
    expect(screen.getByTestId("pending")).toHaveTextContent("false");
  });

  it("with nothing else pending the turn is in a transition: old content stays while new content suspends", async () => {
    const { hook, setPage, suspender } = setupTurns("all");
    const first = deferred();
    await act(async () => void hook().run(() => first.promise));
    await act(async () => void hook().run(() => setPage("two")));
    await act(async () => first.resolve());
    expect(screen.queryByTestId("fallback")).toBeNull();
    expect(screen.getByTestId("pending")).toHaveTextContent("true");
    await act(async () => suspender.resolve("two"));
    expect(screen.getByTestId("pending")).toHaveTextContent("false");
  });
});
