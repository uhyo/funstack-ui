// Conventions 2.5, "One action at a time": the turn itself (internal-hooks.md 3.4). What every
// value control does with it is in the shared suites, the random sequences in
// `turns-model.test.tsx`.
import { act, render, screen } from "@testing-library/react";
import { Activity, Fragment, StrictMode, Suspense, startTransition, useState } from "react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createSuspender,
  deferred,
  errorProbe,
  ErrorWatch,
  expectReported,
  flushMicrotasks,
  silenceErrors,
} from "../../__tests__/helpers.js";
import type { Deferred, ErrorProbe } from "../../__tests__/helpers.js";
import { Button } from "../../button/index.js";
import type { ActionDetails, ChangeAction } from "../types.js";
import { createActionDetails } from "./action-details.js";
import { isActionPending } from "./pending-actions.js";
import { takeLateTurns } from "./use-turns.js";
import { useControllableAction } from "./use-controllable-action.js";
import type {
  ControllableAction,
  UseControllableActionOptions,
} from "./use-controllable-action.js";

type Action = ChangeAction<string, ActionDetails>;
type Hook = ControllableAction<string, ActionDetails>;

const hook: { current: Hook | null } = { current: null };
const dispatch = (next: string) =>
  hook.current!.dispatch(next, createActionDetails(undefined, { reason: "activate" as const }));
/** `committed|optimistic|pending`. */
const shown = () => screen.getByTestId("owner").textContent;

function Owner({
  value,
  action,
  ...options
}: { value?: string; action: Action | undefined } & Partial<
  UseControllableActionOptions<string, ActionDetails>
>) {
  const own = useControllableAction<string, ActionDetails>({
    controlled: value,
    defaultValue: undefined,
    initialValue: "a",
    action,
    warn: { component: "Owner", prop: "value" },
    log: undefined,
    ...options,
  });
  hook.current = own;
  return <output data-testid="owner">{`${own.committed}|${own.optimistic}|${own.pending}`}</output>;
}

/** An action whose calls settle when the test says, in order. */
function sequence(count = 3) {
  const runs = Array.from({ length: count }, () => deferred());
  let calls = 0;
  const action = vi.fn<Action>(() => runs[calls++]!.promise);
  return { runs, action, nexts: (): string[] => action.mock.calls.map(([next]) => next) };
}

const Save = ({ work }: { work: Deferred<void> }) => (
  <Button data-testid="save" action={() => work.promise}>
    Save
  </Button>
);
const save = () => act(() => screen.getByTestId("save").click());

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => {});
});

describe("an owner that is idle", () => {
  it("calls the action in the event, and the next one too when it returned no promise", async () => {
    const action = vi.fn<Action>();
    render(<Owner action={action} />);
    act(() => {
      dispatch("b");
      expect(action).toHaveBeenCalledTimes(1);
      dispatch("c");
      expect(action).toHaveBeenCalledTimes(2);
    });
    await act(flushMicrotasks);
    expect(shown()).toBe("c|c|false");
  });

  it("is idle again as soon as the promise has settled, also after a failure", async () => {
    vi.stubGlobal("reportError", vi.fn());
    const { runs, action } = sequence();
    render(<Owner action={action} />);
    act(() => dispatch("b"));
    await act(async () => runs[0]!.reject(new Error("no")));
    act(() => {
      dispatch("c");
      expect(action).toHaveBeenCalledTimes(2);
    });
  });
});

describe("an idle owner whose synchronous action changes the owner itself", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  describe.each([
    ["StrictMode", StrictMode],
    ["no StrictMode", Fragment],
  ])("%s", (_name, Wrapper) => {
    it.each(["uncontrolled", "controlled"])(
      "%s: the inner change is called next, without the 1-second fallback",
      async (mode) => {
        const nexts: string[] = [];
        function Parent() {
          const [value, setValue] = useState("a");
          return (
            <Owner
              value={mode === "controlled" ? value : undefined}
              action={(next) => {
                nexts.push(next);
                setValue(next);
                if (next !== "b") return;
                dispatch("c");
                expect(nexts).toEqual(["b"]); // after the outer one
              }}
            />
          );
        }
        render(
          <Wrapper>
            <Parent />
          </Wrapper>,
        );
        await act(async () => dispatch("b"));
        expect(nexts).toEqual(["b", "c"]);
        expect(vi.getTimerCount()).toBe(0);
        expect(shown()).toBe("c|c|false");
      },
    );

    it.each(["event", "startTransition of the app"])(
      "the outer one throws, dispatched in an %s",
      async (where) => {
        const error = new Error("no");
        const report = vi.fn();
        vi.stubGlobal("reportError", report);
        const action = vi.fn<Action>((next) => {
          if (next !== "b") return;
          dispatch("c");
          throw error;
        });
        render(
          <Wrapper>
            <Owner action={action} />
          </Wrapper>,
        );
        await act(async () => {
          if (where === "event") dispatch("b");
          else startTransition(() => dispatch("b"));
        });
        expect(action.mock.calls.map(([next]) => next)).toEqual(["b", "c"]);
        expect(report).toHaveBeenCalledExactlyOnceWith(error);
        expect(vi.getTimerCount()).toBe(0);
        expect(shown()).toBe("c|c|false");
      },
    );
  });
});

describe("the action of a turn", () => {
  it("is the one of the latest commit: its closure has what the call before it set", async () => {
    const seen: string[] = [];
    const runs = [deferred(), deferred()];
    function Parent() {
      const [value, setValue] = useState("a");
      return (
        <Owner
          value={value}
          action={async (next) => {
            const run = runs[seen.push(value) - 1]!;
            await run.promise;
            setValue(next);
          }}
        />
      );
    }
    render(<Parent />);
    act(() => dispatch("b"));
    act(() => dispatch("c"));
    await act(async () => runs[0]!.resolve());
    expect(seen).toEqual(["a", "b"]);
    await act(async () => runs[1]!.resolve());
    expect(shown()).toBe("c|c|false");
  });

  it("is the one of the act when the prop is gone at the turn", async () => {
    const { runs, action, nexts } = sequence();
    const view = render(<Owner action={action} />);
    act(() => dispatch("b"));
    act(() => dispatch("c"));
    view.rerender(<Owner action={undefined} />);
    await act(async () => runs[0]!.resolve());
    expect(nexts()).toEqual(["b", "c"]);
    await act(async () => runs[1]!.resolve());
    expect(shown()).toBe("c|c|false");
  });

  it("gets the details of the act: the user's event", async () => {
    const { runs, action } = sequence();
    render(<Owner action={action} />);
    act(() => dispatch("b"));
    const event = new Event("click");
    act(() => hook.current!.dispatch("c", createActionDetails(event, {})));
    await act(async () => runs[0]!.resolve());
    expect(action.mock.calls[1]![1].event).toBe(event);
  });
});

describe("an owner that leaves gets its call all the same, once", () => {
  const cases: readonly (readonly [string, (gone: boolean, owner: ReactNode) => ReactNode])[] = [
    ["unmounted", (gone, owner) => (gone ? null : owner)],
    ["replaced (a new key)", (gone, owner) => <div key={String(gone)}>{owner}</div>],
    [
      "hidden by an <Activity>",
      (gone, owner) => <Activity mode={gone ? "hidden" : "visible"}>{owner}</Activity>,
    ],
  ];

  for (const strict of [false, true]) {
    describe(strict ? "StrictMode" : "no StrictMode", () => {
      const wrap = (node: ReactNode) => (strict ? <StrictMode>{node}</StrictMode> : node);

      it.each(cases)("%s while the act waits", async (_name, scene) => {
        const { runs, action, nexts } = sequence();
        const view = render(wrap(scene(false, <Owner action={action} />)));
        act(() => dispatch("b"));
        act(() => dispatch("c"));
        await act(async () => view.rerender(wrap(scene(true, <Owner action={action} />))));
        expect(nexts()).toEqual(["b"]);
        await act(async () => runs[0]!.resolve());
        expect(nexts()).toEqual(["b", "c"]);
        await act(async () => runs[1]!.resolve());
        await act(async () => view.rerender(wrap(scene(false, <Owner action={action} />))));
        expect(nexts()).toEqual(["b", "c"]);
        expect(isActionPending()).toBe(false);
      });

      it.each(cases)("%s between the settle and the turn", async (_name, scene) => {
        const { runs, action, nexts } = sequence();
        const view = render(wrap(scene(false, <Owner action={action} />)));
        act(() => dispatch("b"));
        act(() => dispatch("c"));
        await act(async () => {
          runs[0]!.resolve();
          await flushMicrotasks();
          // Settled; the commit that gives the turn has not been rendered yet.
          expect(nexts()).toEqual(["b"]);
          view.rerender(wrap(scene(true, <Owner action={action} />)));
        });
        expect(nexts()).toEqual(["b", "c"]);
        await act(async () => runs[1]!.resolve());
        await act(async () => view.rerender(wrap(scene(false, <Owner action={action} />))));
        expect(nexts()).toEqual(["b", "c"]);
        expect(isActionPending()).toBe(false);
      });
    });
  }
});

// React shows a render error only when no async action is pending: an act that waited for the
// commit of that render would wait forever, and the page with it.
describe("the next call is made whatever became of the one before", () => {
  const redirect = Object.assign(new Error("NEXT_REDIRECT"), {
    digest: "NEXT_REDIRECT;push;/login;307;",
  });
  const rethrow = (error: unknown) => {
    throw error;
  };

  it.each([
    ["an onError that throws", new Error("no"), rethrow],
    ["a redirect that a framework threw", redirect, undefined],
  ])(
    "%s: the boundary gets it at once, and each act that waits is called once, in order",
    async (_name, error, onError) => {
      silenceErrors();
      const reportError = vi.fn();
      vi.stubGlobal("reportError", reportError);
      const { runs, action, nexts } = sequence(4);
      const probe: ErrorProbe = errorProbe(onError);
      function Page() {
        const [count, setCount] = useState(0);
        return (
          <>
            <button onClick={() => setCount(count + 1)}>{`Count ${count}`}</button>
            <ErrorWatch probe={probe}>
              <Owner
                action={action}
                // A set: every act waits.
                reducer={(prev, next) => prev + next.slice(-1)}
              />
            </ErrorWatch>
          </>
        );
      }
      render(<Page />);
      for (const next of ["ab", "abc", "abcd"]) act(() => dispatch(next));
      await act(async () => {
        runs[0]!.reject(error);
        // Made between the failure and the boundary: it is called too.
        await flushMicrotasks();
        dispatch("e");
      });
      // No timer, and the calls that follow do not delay it.
      expect(probe.caught).toHaveBeenCalledExactlyOnceWith(error);
      expect(screen.queryByTestId("owner")).toBeNull();
      expect(nexts()).toEqual(["ab", "ac"]);
      act(() => screen.getByRole("button").click());
      expect(screen.getByRole("button")).toHaveTextContent("Count 1");
      await act(async () => runs[1]!.resolve());
      expect(nexts()).toEqual(["ab", "ac", "acd"]);
      const later = new Error("later");
      await act(async () => runs[2]!.reject(later));
      expect(nexts()).toEqual(["ab", "ac", "acd", "ace"]);
      expect(isActionPending()).toBe(true);
      await act(async () => runs[3]!.resolve());
      expect(isActionPending()).toBe(false);
      expect(probe.caught).toHaveBeenCalledOnce();
      if (onError === undefined) expect(probe.reported.mock.calls[0]![0]).toBe(later);
      else expect(reportError).toHaveBeenCalledExactlyOnceWith(later);
    },
  );

  it("the boundary is held by another pending action: the act is called at once all the same", async () => {
    silenceErrors();
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    const { runs, action, nexts } = sequence();
    const probe = errorProbe(rethrow);
    const work = deferred();
    render(
      <>
        <Save work={work} />
        <ErrorWatch probe={probe}>
          <Owner action={action} />
        </ErrorWatch>
      </>,
    );
    save();
    act(() => dispatch("b"));
    act(() => dispatch("c"));
    const [first, second] = [new Error("first"), new Error("second")];
    await act(async () => runs[0]!.reject(first));
    expect(probe.caught).not.toHaveBeenCalled();
    expect(nexts()).toEqual(["b", "c"]);
    await act(async () => runs[1]!.reject(second));
    await act(async () => work.resolve());
    // The first failure is the one the boundary shows; the second is not lost.
    expect(probe.caught).toHaveBeenCalledExactlyOnceWith(first);
    expect(reportError).toHaveBeenCalledExactlyOnceWith(second);
  });

  describe("no commit comes after the settle (rule 4)", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
      Reflect.deleteProperty(document, "activeViewTransition");
    });
    const pass = (ms: number) => act(async () => vi.advanceTimersByTime(ms));

    /** The call for "b" sets a state that makes a sibling throw while rendering. */
    function renderBroken() {
      silenceErrors();
      const { runs, nexts, action } = sequence();
      const probe = errorProbe();
      const Broken = ({ on }: { on: boolean }) => {
        if (on) throw new Error("render");
        return null;
      };
      function Parent() {
        const [broken, setBroken] = useState(false);
        const [count, setCount] = useState(0);
        return (
          <>
            <Owner
              action={async (next, details) => {
                await action(next, details);
                if (next === "b") setBroken(true);
              }}
            />
            <ErrorWatch probe={probe}>
              <Broken on={broken} />
            </ErrorWatch>
            <button onClick={() => setCount(count + 1)}>{`Count ${count}`}</button>
          </>
        );
      }
      render(<Parent />);
      act(() => dispatch("b"));
      act(() => dispatch("c"));
      return { runs, nexts, probe };
    }

    it("a component that throws in that update: the act is called a second later, once", async () => {
      const { runs, nexts, probe } = renderBroken();
      await act(async () => runs[0]!.resolve());
      await pass(999);
      expect(nexts()).toEqual(["b"]);
      await pass(1);
      expect(nexts()).toEqual(["b", "c"]);
      expect(takeLateTurns()).toBe(1);
      await act(async () => runs[1]!.resolve());
      expect(probe.caught).toHaveBeenCalledOnce();
      expect(shown()).toBe("c|c|false");
      act(() => screen.getByRole("button").click());
      expect(screen.getByRole("button")).toHaveTextContent("Count 1");
      await pass(5_000);
      expect(nexts()).toEqual(["b", "c"]);
      expect(isActionPending()).toBe(false);
    });

    it("a view transition holds commits back: its time does not count", async () => {
      const { runs, nexts } = renderBroken();
      await act(async () => runs[0]!.resolve());
      Object.defineProperty(document, "activeViewTransition", { value: {}, configurable: true });
      await pass(3_500);
      expect(nexts()).toEqual(["b"]);
      Reflect.deleteProperty(document, "activeViewTransition");
      await pass(1_000);
      expect(nexts()).toEqual(["b", "c"]);
      expect(takeLateTurns()).toBe(1);
      await act(async () => runs[1]!.resolve());
    });

    it("a commit that comes later than that: one call, with the action of the commit before", async () => {
      const seen: string[] = [];
      const runs = [deferred(), deferred(), deferred()];
      function Parent() {
        const [value, setValue] = useState("a");
        return (
          <Owner
            value={value}
            action={async (next) => {
              await runs[seen.push(`${value}>${next}`) - 1]!.promise;
              setValue(next);
            }}
          />
        );
      }
      render(<Parent />);
      act(() => dispatch("b"));
      act(() => dispatch("c"));
      await act(async () => {
        runs[0]!.resolve();
        await flushMicrotasks();
        vi.advanceTimersByTime(1_000);
        await flushMicrotasks();
        expect(seen).toEqual(["a>b", "a>c"]);
        expect(takeLateTurns()).toBe(1);
      });
      act(() => dispatch("d"));
      await pass(5_000);
      expect(seen).toEqual(["a>b", "a>c"]);
      await act(async () => runs[1]!.resolve());
      expect(seen).toEqual(["a>b", "a>c", "c>d"]);
      await act(async () => runs[2]!.resolve());
      expect(shown()).toBe("d|d|false");
    });

    it("the timer ends with the commit, a fact or the owner", async () => {
      const { runs, action } = sequence();
      const view = render(<Owner action={action} />);
      act(() => dispatch("b"));
      act(() => dispatch("c"));
      await act(async () => runs[0]!.resolve());
      expect(vi.getTimerCount()).toBe(0);
      act(() => dispatch("d"));
      await act(async () => {
        runs[1]!.resolve();
        await flushMicrotasks();
        hook.current!.adoptFact("f");
        expect(vi.getTimerCount()).toBe(0);
      });
      const next = sequence();
      view.rerender(<Owner action={next.action} />);
      act(() => dispatch("b"));
      act(() => dispatch("c"));
      await act(async () => {
        next.runs[0]!.resolve();
        await flushMicrotasks();
        view.unmount();
      });
      expect(vi.getTimerCount()).toBe(0);
      expect(next.nexts()).toEqual(["b", "c"]);
      await act(async () => next.runs[1]!.resolve());
    });
  });
});

describe("the path of a turn (conventions 2.3, 2.3.1)", () => {
  it("nothing else pending: a transition, which keeps the old content while the new suspends", async () => {
    const suspender = createSuspender();
    suspender.resolve("a");
    const runs = [deferred()];
    function Parent() {
      const [value, setValue] = useState("a");
      return (
        <>
          <Owner
            value={value}
            action={(next) => (next === "b" ? runs[0]!.promise : setValue(next))}
          />
          <Suspense fallback={<i data-testid="fallback" />}>
            <suspender.Suspender value={value} />
          </Suspense>
        </>
      );
    }
    await act(async () => render(<Parent />));
    act(() => dispatch("b"));
    act(() => dispatch("c"));
    await act(async () => runs[0]!.resolve());
    expect(console.info).not.toHaveBeenCalled();
    expect(screen.queryByTestId("fallback")).toBeNull();
    expect(screen.getByTestId("suspender")).toBeVisible();
    expect(shown()).toBe("a|c|true");
    await act(async () => suspender.resolve("c"));
    expect(shown()).toBe("c|c|false");
  });

  it("another action pending: called outside any transition, and written at once", async () => {
    const work = deferred();
    const run = deferred();
    function Parent() {
      const [value, setValue] = useState("a");
      return (
        <>
          <Save work={work} />
          <Owner value={value} action={(next) => (next === "b" ? run.promise : setValue(next))} />
        </>
      );
    }
    render(<Parent />);
    save();
    act(() => dispatch("b"));
    act(() => dispatch("c"));
    await act(async () => run.resolve());
    expect(shown()).toMatch(/^c\|c\|/);
    await act(async () => work.resolve());
    expect(shown()).toBe("c|c|false");
  });

  it("an act that waits keeps other owners on the event path, with no gap up to its call", async () => {
    const { runs, action } = sequence();
    const other = vi.fn();
    render(
      <>
        <Owner action={action} />
        <Button action={other}>Other</Button>
      </>,
    );
    act(() => dispatch("b"));
    act(() => dispatch("c"));
    const samples: boolean[] = [];
    await act(async () => {
      runs[0]!.resolve();
      for (let i = 0; i < 30; i++) {
        samples.push(isActionPending());
        await null;
      }
    });
    // Up to the commit and beyond, in the call's own microtasks.
    expect(action).toHaveBeenCalledTimes(2);
    expect(new Set(samples)).toEqual(new Set([true]));
    expect(isActionPending()).toBe(true);
    await act(async () => runs[1]!.resolve());
    expect(isActionPending()).toBe(false);
  });
});

describe("what is in flight afterwards", () => {
  it("nothing, once the last call has settled: a replaced act leaves no trace", async () => {
    const { runs, action } = sequence();
    render(<Owner action={action} />);
    for (const next of ["b", "c", "d"]) act(() => dispatch(next));
    expect(hook.current!.latestInFlight()).toEqual({ next: "d" });
    for (const run of runs) await act(async () => run.resolve());
    expect(hook.current!.latestInFlight()).toBeNull();
  });

  it("a set: a change that the parent took back later is not in the next `next`", async () => {
    const { runs, action, nexts } = sequence();
    const ui = (value: string) => (
      <Owner value={value} action={action} reducer={(prev, next) => prev + next.slice(-1)} />
    );
    const view = render(ui(""));
    act(() => dispatch("x"));
    await act(async () => {
      runs[0]!.resolve();
      view.rerender(ui("x"));
    });
    view.rerender(ui(""));
    act(() => dispatch("y"));
    act(() => dispatch("yz"));
    await act(async () => runs[1]!.resolve());
    expect(nexts()).toEqual(["x", "y", "yz"]);
    await act(async () => runs[2]!.resolve());
  });
});

describe("a fact ends the wait (rule 9)", () => {
  it.each(["uncontrolled", "controlled"])(
    "%s: the act that waits is never called",
    async (mode) => {
      const { runs, action, nexts } = sequence();
      render(<Owner action={action} {...(mode === "controlled" && { value: "a" })} />);
      act(() => dispatch("b"));
      act(() => dispatch("c"));
      act(() => hook.current!.adoptFact("f"));
      expect(shown()).toMatch(mode === "controlled" ? /^a\|a/ : /^f\|f/);
      await act(async () => runs[0]!.resolve());
      expect(nexts()).toEqual(["b"]);
      expect(shown()).toBe(mode === "controlled" ? "a|a|false" : "f|f|false");
      expect(isActionPending()).toBe(false);
    },
  );

  it("between the settle and the turn too; the owner is idle again", async () => {
    const { runs, action, nexts } = sequence();
    render(<Owner action={action} />);
    act(() => dispatch("b"));
    act(() => dispatch("c"));
    await act(async () => {
      runs[0]!.resolve();
      await flushMicrotasks();
      hook.current!.adoptFact("f");
    });
    expect(nexts()).toEqual(["b"]);
    expect(shown()).toBe("f|f|false");
    act(() => {
      dispatch("d");
      expect(nexts()).toEqual(["b", "d"]);
    });
    await act(async () => runs[1]!.resolve());
    expect(shown()).toBe("d|d|false");
  });

  it("an act after the fact waits for the call that still runs", async () => {
    const { runs, action, nexts } = sequence();
    render(<Owner action={action} />);
    act(() => dispatch("b"));
    act(() => hook.current!.adoptFact("f"));
    act(() => dispatch("d"));
    expect(nexts()).toEqual(["b"]);
    expect(shown()).toBe("f|d|true");
    await act(async () => runs[0]!.resolve());
    expect(nexts()).toEqual(["b", "d"]);
    await act(async () => runs[1]!.resolve());
    expect(shown()).toBe("d|d|false");
  });
});

describe("a controlled parent, with an act waiting: the user's last act shows until it is over", () => {
  type Adopt = (set: (value: string) => void, next: string, run: Promise<void>) => Promise<void>;
  const parents: readonly (readonly [string, Adopt, string])[] = [
    ["early", async (set, next, run) => (set(next), run), "c"],
    ["late", async (set, next, run) => (await run, set(next)), "c"],
    [
      "late, in a transition",
      async (set, next, run) => (await run, startTransition(() => set(next))),
      "c",
    ],
    ["never", async (_set, _next, run) => run, "a"],
    ["another value", async (set, next, run) => (await run, set(`${next}!`)), "c!"],
  ];
  it.each(parents)("that adopts %s", async (_name, adopt, end) => {
    const runs = [deferred(), deferred()];
    let calls = 0;
    function Parent() {
      const [value, setValue] = useState("a");
      return (
        <Owner value={value} action={(next) => adopt(setValue, next, runs[calls++]!.promise)} />
      );
    }
    render(<Parent />);
    act(() => dispatch("b"));
    act(() => dispatch("c"));
    expect(shown()).toMatch(/\|c\|true$/);
    await act(async () => runs[0]!.resolve());
    expect(calls).toBe(2);
    expect(shown()).toMatch(/\|c\|true$/);
    await act(async () => runs[1]!.resolve());
    expect(shown()).toBe(`${end}|${end}|false`);
  });

  it("that changes the value by itself: the act still shows, and is called", async () => {
    const { runs, action, nexts } = sequence();
    const view = render(<Owner value="a" action={action} />);
    act(() => dispatch("b"));
    act(() => dispatch("c"));
    view.rerender(<Owner value="x" action={action} />);
    expect(shown()).toBe("x|c|true");
    await act(async () => runs[0]!.resolve());
    expect(nexts()).toEqual(["b", "c"]);
    expect(shown()).toBe("x|c|true");
    await act(async () => runs[1]!.resolve());
    expect(shown()).toBe("x|x|false");
  });
});

describe("skipRepeat (an overlay's `open`)", () => {
  /** b runs, then c and b wait: b is what the running call brings about. */
  async function backAndForth(outcome: "resolve" | "reject") {
    vi.stubGlobal("reportError", vi.fn());
    const { runs, action, nexts } = sequence();
    render(<Owner action={action} skipRepeat />);
    for (const next of ["b", "c", "b"]) act(() => dispatch(next));
    await act(async () => runs[0]![outcome]());
    return { runs, nexts };
  }

  it("a value that the call before brought about is not passed again", async () => {
    const { nexts } = await backAndForth("resolve");
    expect(nexts()).toEqual(["b"]);
    expect(shown()).toBe("b|b|false");
    expect(isActionPending()).toBe(false);
  });

  it("it is, when that call failed", async () => {
    const { runs, nexts } = await backAndForth("reject");
    expect(nexts()).toEqual(["b", "b"]);
    await act(async () => runs[1]!.resolve());
    expect(shown()).toBe("b|b|false");
  });

  it("it is, when a fact came after that call was made", async () => {
    const { runs, action, nexts } = sequence();
    render(<Owner action={action} skipRepeat />);
    act(() => dispatch("b"));
    act(() => hook.current!.adoptFact("a"));
    act(() => dispatch("b"));
    await act(async () => runs[0]!.resolve());
    expect(nexts()).toEqual(["b", "b"]);
    await act(async () => runs[1]!.resolve());
    expect(shown()).toBe("b|b|false");
  });

  it("it is, when the parent has taken the value back by itself", async () => {
    const { runs, action, nexts } = sequence();
    const ui = (value: string) => <Owner value={value} action={action} skipRepeat />;
    const view = render(ui("a"));
    act(() => dispatch("b"));
    act(() => dispatch("c"));
    act(() => dispatch("b"));
    view.rerender(ui("b"));
    view.rerender(ui("a"));
    await act(async () => runs[0]!.resolve());
    expect(nexts()).toEqual(["b", "b"]);
    await act(async () => runs[1]!.resolve());
  });

  it("an earlier change of the parent's value does not count", async () => {
    const { runs, action, nexts } = sequence();
    const ui = (value: string) => <Owner value={value} action={action} skipRepeat />;
    const view = render(ui("b"));
    view.rerender(ui("a"));
    for (const next of ["b", "c", "b"]) act(() => dispatch(next));
    await act(async () => runs[0]!.resolve());
    expect(nexts()).toEqual(["b"]);
  });

  it("not without the option: the action hears the user's last change", async () => {
    const { runs, action, nexts } = sequence();
    render(<Owner action={action} />);
    for (const next of ["b", "c", "b"]) act(() => dispatch(next));
    await act(async () => runs[0]!.resolve());
    expect(nexts()).toEqual(["b", "b"]);
    await act(async () => runs[1]!.resolve());
  });
});

describe("the development warning after 10 seconds (rule 11)", () => {
  const warn = () => vi.spyOn(console, "warn").mockImplementation(() => {});
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  const pass = (ms: number) => act(async () => vi.advanceTimersByTime(ms));

  it("names the part and the prop, once per owner", async () => {
    const warned = warn();
    const { runs, action } = sequence();
    render(<Owner action={action} />);
    act(() => dispatch("b"));
    await pass(20_000);
    expect(warned).not.toHaveBeenCalled(); // nothing waits
    act(() => dispatch("c"));
    await pass(9_999);
    expect(warned).not.toHaveBeenCalled();
    await pass(1);
    expect(warned).toHaveBeenCalledOnce();
    expect(warned.mock.calls[0]![0]).toMatch(/^Owner: .*`valueChangeAction`/);
    await act(async () => runs[0]!.resolve());
    act(() => dispatch("d"));
    await pass(20_000);
    expect(warned).toHaveBeenCalledOnce();
  });

  it("not for an act that had its turn, was replaced or dropped, nor after the unmount", async () => {
    const warned = warn();
    const { runs, action } = sequence();
    const view = render(<Owner action={action} />);
    act(() => dispatch("b"));
    act(() => dispatch("c"));
    await pass(9_000);
    act(() => dispatch("d")); // replaces c
    await pass(9_000);
    await act(async () => runs[0]!.resolve());
    await pass(20_000);
    act(() => dispatch("e"));
    act(() => hook.current!.adoptFact("f"));
    await pass(20_000);
    act(() => dispatch("g"));
    view.unmount();
    expect(vi.getTimerCount()).toBe(0);
    await pass(20_000);
    expect(warned).not.toHaveBeenCalled();
    await act(async () => runs[1]!.resolve());
  });
});
