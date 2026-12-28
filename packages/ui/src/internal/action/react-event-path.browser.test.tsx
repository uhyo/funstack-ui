// What the event path (conventions 2.3, 2.3.1; `action-scope.ts`, `pending-actions.ts`) relies on
// in React. None of it is documented: measured on react-dom 19.3.1. Plain React only, no library
// component, so a failure here after a React update means that React changed. What to do then is
// in the comment of each row; `dispatch-paths.test.tsx` says whether the library still works.
import { render, screen } from "@testing-library/react";
import {
  startTransition,
  useActionState,
  useLayoutEffect,
  useOptimistic,
  useState,
  useTransition,
} from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { leaveActEnvironment, onCleanup, sleep } from "../../__tests__/browser-helpers.js";
import { deferred } from "../../__tests__/helpers.js";
import { openActionScope } from "./action-scope.js";

const OPTIMISTIC_ERROR = "An optimistic state update occurred outside a transition or action";
const ACTION_STATE_ERROR =
  "An async function with useActionState was called outside of a transition";

let errors: string[] = [];
beforeEach(() => {
  leaveActEnvironment();
  errors = [];
  const spy = vi.spyOn(console, "error").mockImplementation((...args) => {
    errors.push(args.map(String).join(" "));
  });
  onCleanup(() => spy.mockRestore());
});

const shown = () => screen.getByTestId("shown").textContent;
const frames = async (count: number): Promise<void> => {
  for (let i = 0; i < count; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
};

interface Fixture {
  setValue: (update: (value: number) => number) => void;
  setOptimistic: (update: (value: number) => number) => void;
}

/** `value|optimistic`, and the two setters, called by the row outside React's events. */
function renderState(): { app: Fixture; seen: string[] } {
  const app = {} as Fixture;
  const seen: string[] = [];
  function App() {
    const [value, setValue] = useState(0);
    const [optimistic, setOptimistic] = useOptimistic(value);
    const text = `${value}|${optimistic}`;
    useLayoutEffect(() => {
      app.setValue = setValue;
      app.setOptimistic = setOptimistic;
    }, [setOptimistic]);
    useLayoutEffect(() => {
      if (seen.at(-1) !== text) seen.push(text);
    }, [text]);
    return <output data-testid="shown">{text}</output>;
  }
  render(<App />);
  return { app, seen };
}

describe("React: a pending async action holds every transition", () => {
  // The reason for the event path. If this fails, React no longer entangles unrelated actions:
  // remove the event path (conventions 2.3) instead of repairing it.
  it("a transition started meanwhile commits only when the action ends; a plain update at once", async () => {
    const { app, seen } = renderState();
    const save = deferred();
    startTransition(() => save.promise);
    startTransition(() => app.setValue((v) => v + 1));
    await sleep(150);
    expect(shown()).toBe("0|0");
    app.setValue((v) => v + 10);
    await frames(2);
    expect(shown()).toBe("10|10");
    save.resolve();
    await expect.poll(shown).toBe("11|11");
    expect(seen).toEqual(["0|0", "10|10", "11|11"]);
  });
});

describe("React: an action called in the event, inside an open action scope", () => {
  for (const other of [false, true]) {
    const when = other ? "another action pending" : "nothing else pending";
    // If the plain update does not commit at once, `openActionScope` turned the call into a
    // transition: the event path no longer does its job. If the optimistic value is missing or
    // React logs, look for a new way to give the action a scope (`openActionScope`).
    it(`${when}: setState applies at once, useOptimistic shows with no error, until the action ends`, async () => {
      const { app, seen } = renderState();
      const save = deferred();
      const work = deferred();
      if (other) startTransition(() => save.promise);
      const close = openActionScope();
      const action = async () => {
        app.setOptimistic(() => 5);
        app.setValue((v) => v + 1);
        await work.promise;
        app.setValue(() => 5);
      };
      void action().then(close, close);
      await frames(2);
      expect(shown()).toBe("1|5");
      work.resolve();
      await expect.poll(shown).toBe("5|5");
      save.resolve();
      await sleep(50);
      expect(shown()).toBe("5|5");
      expect(seen).toEqual(["0|0", "1|5", "5|5"]);
      expect(errors).toEqual([]);
    });

    it(`${when}: an action that fails takes its optimistic value back`, async () => {
      const { app } = renderState();
      const save = deferred();
      const work = deferred();
      if (other) startTransition(() => save.promise);
      const close = openActionScope();
      const action = async () => {
        app.setOptimistic(() => 5);
        await work.promise;
      };
      void action().then(close, close);
      await frames(2);
      expect(shown()).toBe("0|5");
      work.reject(new Error("failed"));
      // Held with every other optimistic value while something else is pending.
      if (other) {
        await sleep(100);
        expect(shown()).toBe("0|5");
        save.resolve();
      }
      await expect.poll(shown).toBe("0|0");
      expect(errors).toEqual([]);
    });
  }

  // If this fails because nothing is logged, React accepts optimistic updates in plain events:
  // `openActionScope` can go. If the text changed, update it here and in `scopeOpen` below.
  it("without the scope React logs an error", async () => {
    const { app } = renderState();
    app.setOptimistic(() => 5);
    await frames(2);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain(OPTIMISTIC_ERROR);
  });

  // If this fails, closing the scope is not enough any more and every synchronous action on the
  // event path would hold the app's transitions.
  it("a scope closed in its own event holds nothing in the next task", async () => {
    const { app } = renderState();
    openActionScope()();
    await nextTask();
    expect(scopeOpen(app)).toBe(false);
    startTransition(() => app.setValue((v) => v + 1));
    await frames(3);
    expect(shown()).toBe("1|1");
  });

  // A limit of React, documented in conventions 2.3. If it fails because the value is right, drop
  // the note there and in the docs.
  it("a synchronous action while another is pending: a relative optimistic update shows on top of the value it announced", async () => {
    const { app } = renderState();
    const save = deferred();
    startTransition(() => save.promise);
    const close = openActionScope();
    app.setOptimistic((v) => v + 1);
    app.setValue((v) => v + 1);
    close();
    await frames(2);
    expect(shown()).toBe("1|2");
    await sleep(100);
    expect(shown()).toBe("1|2");
    save.resolve();
    await expect.poll(shown).toBe("1|1");
    expect(errors).toEqual([]);
  });

  it("a synchronous action while another is pending: an absolute optimistic update shows right", async () => {
    const { app, seen } = renderState();
    const save = deferred();
    startTransition(() => save.promise);
    const close = openActionScope();
    app.setOptimistic(() => 1);
    app.setValue(() => 1);
    close();
    await frames(2);
    expect(shown()).toBe("1|1");
    save.resolve();
    await sleep(100);
    expect(seen).toEqual(["0|0", "1|1"]);
  });
});

describe("React: useActionState", () => {
  // The reasons for the check in `use-dispatch-check.ts` and for `Form.Root` always running its
  // action in a transition. If the name changed, change it in `use-dispatch-check.ts`. If React
  // does not log any more, both can go (conventions 2.3.1).
  it("the dispatch function has the name the check looks for, and logs outside a transition", async () => {
    let dispatch!: () => void;
    function App() {
      const [state, run, pending] = useActionState(async (n: number) => {
        await sleep(20);
        return n + 1;
      }, 0);
      useLayoutEffect(() => {
        dispatch = run;
      });
      return <output data-testid="shown">{`${state}|${pending}`}</output>;
    }
    render(<App />);
    expect(dispatch.name).toBe("bound dispatchActionState");
    const close = openActionScope();
    dispatch();
    close();
    await expect.poll(shown).toBe("1|false");
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain(ACTION_STATE_ERROR);
  });
});

/** A task posted now: no user event can come earlier once the current task has ended. */
function nextTask(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => resolve();
    port2.postMessage(null);
  });
}

/** Whether React has an async action pending now: it accepts an optimistic update only then. */
function scopeOpen(app: Fixture): boolean {
  const before = errors.length;
  app.setOptimistic((v) => v);
  return errors.length === before;
}

describe("React: the action scope ends in the microtask checkpoint of the promise that settled", () => {
  // The library's count drops in the first reaction to the promise. If React ended the scope in a
  // later task, a user event in between would start a transition that waits. Then the count has to
  // drop when React's scope has ended, not when the promise settled (conventions 2.3.1 rule 3).
  for (const outcome of ["resolve", "reject"] as const) {
    it(`${outcome}: open before, closed in the very next task`, async () => {
      const { app } = renderState();
      function Owner() {
        const [, start] = useTransition();
        return (
          <button
            type="button"
            data-testid="save"
            onClick={() =>
              start(async () => {
                await save.promise.catch(() => {});
              })
            }
          />
        );
      }
      const save = deferred();
      render(<Owner />);
      screen.getByTestId("save").click();
      await sleep(30);
      expect(scopeOpen(app)).toBe(true);
      const next = nextTask();
      if (outcome === "resolve") save.resolve();
      else save.reject(new Error("failed"));
      await next;
      expect(scopeOpen(app)).toBe(false);
    });
  }
});
