// An overlay with `openChangeAction` alone, against a model (conventions 2.5, 3.9.1): random clicks on
// the Trigger and on Close, dismissals and answers. One call at a time; the popup is hidden the
// moment it is dismissed; it is shown only while the user wants it; and at the end the popup, the
// parent and the last call are what the user did last.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { startTransition, useState } from "react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  deferred,
  ErrorWatch,
  errorProbe,
  expectReported,
  flushTasks,
} from "../__tests__/helpers.js";
import type { Deferred } from "../__tests__/helpers.js";
import { Button } from "../button/index.js";
import { isActionPending } from "../internal/action/pending-actions.js";
import { Popover } from "./index.js";

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => {});
});

/** mulberry32: the same sequence on every run. */
function randomOf(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** When the parent sets its state: after the await, before and after it, in a transition after it. */
const PARENTS = ["uncontrolled", "late", "early", "transition"] as const;

const popup = () => screen.getByTestId("popup");
const isOpen = () => popup().matches(":popover-open");

async function run(parent: (typeof PARENTS)[number], seed: number): Promise<void> {
  const random = randomOf(seed);
  const wrong: string[] = [];
  const running: Deferred<void>[] = [];
  const called: boolean[] = [];
  const save = deferred();
  let wanted = false;
  let value = false;
  function App(): ReactNode {
    const [open, setOpen] = useState(false);
    value = open;
    return (
      <>
        <Button action={() => save.promise}>Save</Button>
        <Popover.Root
          open={parent === "uncontrolled" ? undefined : open}
          openChangeAction={(next) => {
            if (running.length > 0) wrong.push("two calls at a time");
            // `navigation.back()` twice would leave the page.
            if (!next && called.at(-1) === false) wrong.push("two calls for one close");
            called.push(next);
            if (random() < 0.25) return setOpen(next);
            const work = deferred();
            running.push(work);
            if (parent === "early") setOpen(next);
            return work.promise.then(() => {
              running.pop();
              if (parent === "transition") startTransition(() => setOpen(next));
              else setOpen(next);
            });
          }}
        >
          <Popover.Trigger>Filters</Popover.Trigger>
          <Popover.Popup aria-label="Filters" data-testid="popup">
            <Popover.Close>Close</Popover.Close>
          </Popover.Popup>
        </Popover.Root>
      </>
    );
  }
  const view = render(<App />);
  const show = vi.spyOn(HTMLElement.prototype, "showPopover");
  if (random() < 0.5) await act(async () => screen.getByText("Save").click());
  for (let i = 0; i < 12; i++) {
    const draw = random();
    show.mockClear();
    if (draw < 0.35) {
      if (running.length > 0) await act(async () => running[0]!.resolve());
    } else if (draw < 0.6) {
      const next = screen.getByText("Filters").getAttribute("data-open") === null;
      await act(async () => void fireEvent.click(screen.getByText("Filters")));
      wanted = next;
    } else if (isOpen()) {
      if (draw < 0.75) await act(async () => void fireEvent.click(screen.getByText("Close")));
      else {
        await act(async () => popup().hidePopover());
        expect(isOpen(), `step ${i}: dismissed`).toBe(false);
      }
      wanted = false;
    }
    await flushTasks(2);
    expect(wrong, `step ${i}`).toEqual([]);
    if (!wanted) expect(show, `step ${i}: not wanted`).not.toHaveBeenCalled();
  }
  for (let n = 0; running.length > 0 && n < 9; n++) {
    await act(async () => running[0]!.resolve());
    await flushTasks(2);
  }
  await act(async () => save.resolve());
  await flushTasks(3);
  expect(wrong).toEqual([]);
  expect(isOpen(), "the popup").toBe(wanted);
  expect(called.at(-1) ?? false, "the last call").toBe(wanted);
  if (parent !== "uncontrolled") expect(value, "the parent").toBe(wanted);
  expect(isActionPending()).toBe(false);
  view.unmount();
  show.mockRestore();
}

describe("Popover, openChangeAction alone: random use against a model", () => {
  it.each(PARENTS)("%s", async (parent) => {
    for (let seed = 0; seed < 120; seed++) {
      try {
        await run(parent, seed);
      } catch (error) {
        throw new Error(`seed ${seed}: ${(error as Error).message}`, { cause: error });
      }
    }
  });
});

describe("Popover, openChangeAction alone: one call for one close", () => {
  // `navigation.back()` twice would leave the page.
  it.each([true, false])(
    "Close, opened again, dismissed while the close runs; it %s",
    async (succeeds) => {
      const reports = errorProbe();
      const work = deferred();
      const called = vi.fn((_open: boolean) => work.promise);
      render(
        <ErrorWatch probe={reports}>
          <Popover.Root defaultOpen openChangeAction={called}>
            <Popover.Trigger>Filters</Popover.Trigger>
            <Popover.Popup aria-label="Filters" data-testid="popup">
              Name
            </Popover.Popup>
          </Popover.Root>
        </ErrorWatch>,
      );
      await flushTasks(2);
      for (let i = 0; i < 2; i++) {
        await act(async () => void fireEvent.click(screen.getByText("Filters")));
        await flushTasks(2);
      }
      await act(async () => popup().hidePopover());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      const error = new Error("not closed");
      await act(async () => (succeeds ? work.resolve() : work.reject(error)));
      await flushTasks(3);
      // One that failed has closed nothing: the dismissal is told, and that call fails too.
      expect(called.mock.calls.map(([open]) => open)).toEqual(succeeds ? [false] : [false, false]);
      expectReported(reports, ...(succeeds ? [] : [error, error]));
      expect(isOpen()).toBe(false);
    },
  );

  it("a dismissal is told and fails, opened again meanwhile: it is open still, so no open is asked for", async () => {
    const reports = errorProbe();
    const work = deferred();
    const called = vi.fn((_open: boolean) => work.promise);
    render(
      <ErrorWatch probe={reports}>
        <Popover.Root open openChangeAction={called}>
          <Popover.Trigger>Filters</Popover.Trigger>
          <Popover.Popup aria-label="Filters" data-testid="popup">
            Name
          </Popover.Popup>
        </Popover.Root>
      </ErrorWatch>,
    );
    await flushTasks(2);
    await act(async () => popup().hidePopover());
    await flushTasks(2);
    await act(async () => void fireEvent.click(screen.getByText("Filters")));
    await flushTasks(2);
    const error = new Error("not closed");
    await act(async () => work.reject(error));
    await flushTasks(3);
    expect(called.mock.calls.map(([open]) => open)).toEqual([false]);
    expectReported(reports, error);
    expect(isOpen()).toBe(true);
    expect(isActionPending()).toBe(false);
  });

  it("uncontrolled: the dismissal failed and the re-open too, so what the app has is not known: the close is asked for", async () => {
    const reports = errorProbe();
    const runs = [deferred(), deferred()];
    const called: boolean[] = [];
    render(
      <ErrorWatch probe={reports}>
        <Popover.Root defaultOpen openChangeAction={(open) => runs[called.push(open) - 1]?.promise}>
          <Popover.Trigger>Filters</Popover.Trigger>
          <Popover.Popup aria-label="Filters" data-testid="popup">
            Name
          </Popover.Popup>
        </Popover.Root>
      </ErrorWatch>,
    );
    await flushTasks(2);
    await act(async () => popup().hidePopover());
    await flushTasks(2);
    const errors = [new Error("not closed"), new Error("not opened")];
    for (const [i, error] of errors.entries()) {
      await act(async () => void fireEvent.click(screen.getByText("Filters")));
      await flushTasks(2);
      await act(async () => runs[i]!.reject(error));
      await flushTasks(3);
    }
    expect(called).toEqual([false, true, false]);
    expectReported(reports, ...errors);
    expect(isOpen()).toBe(false);
  });

  it.each(["another function", undefined])(
    "a dismissal that waited is told to the action of the dismissal, not to %s",
    async (later) => {
      const reports = errorProbe();
      const work = deferred();
      const called: string[] = [];
      const root = (name: string | undefined) => (
        <ErrorWatch probe={reports}>
          <Popover.Root
            open
            openChangeAction={
              name === undefined
                ? undefined
                : (next) => {
                    called.push(`${name} ${next}`);
                    return called.length === 1 ? work.promise : undefined;
                  }
            }
          >
            <Popover.Trigger>Filters</Popover.Trigger>
            <Popover.Popup aria-label="Filters" data-testid="popup">
              Name
            </Popover.Popup>
          </Popover.Root>
        </ErrorWatch>
      );
      const { rerender } = render(root("first"));
      await flushTasks(2);
      await act(async () => popup().hidePopover());
      await flushTasks(2);
      await act(async () => void fireEvent.click(screen.getByText("Filters")));
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      await act(async () => popup().hidePopover());
      await flushTasks(2);
      expect(called).toEqual(["first false"]);
      rerender(root(later));
      const error = new Error("not closed");
      await act(async () => work.reject(error));
      await flushTasks(2);
      expect(called.slice(1)).toEqual(["first false"]);
      expectReported(reports, error);
    },
  );

  it("a close asked for after `details.reject()`, while that call still runs, is asked again", async () => {
    const [refusal, rest] = [deferred(), deferred()];
    const called = vi.fn(async (_open: boolean, details: { reject: () => void }) => {
      if (called.mock.calls.length > 1) return;
      await refusal.promise;
      details.reject();
      await rest.promise;
    });
    render(
      <Popover.Root open openChangeAction={called}>
        <Popover.Trigger>Filters</Popover.Trigger>
        <Popover.Popup aria-label="Filters" data-testid="popup">
          Name
        </Popover.Popup>
      </Popover.Root>,
    );
    await flushTasks(2);
    await act(async () => popup().hidePopover());
    await flushTasks(2);
    await act(async () => refusal.resolve());
    await flushTasks(2);
    expect(isOpen()).toBe(true);
    await act(async () => void fireEvent.click(screen.getByText("Filters")));
    await flushTasks(2);
    expect(called).toHaveBeenCalledTimes(1);
    await act(async () => rest.resolve());
    await flushTasks(3);
    expect(called).toHaveBeenCalledTimes(2);
  });

  it.each(["adopts it in a transition", "refuses"] as const)(
    "a close that has settled while another action is pending, then a dismissal: the parent %s",
    async (parent) => {
      const save = deferred();
      const called = vi.fn((_open: boolean) => {});
      function App(): ReactNode {
        const [open, setOpen] = useState(true);
        return (
          <>
            <Button action={() => save.promise}>Save</Button>
            <Popover.Root
              open={open}
              openChangeAction={(next, details) => {
                called(next);
                if (parent === "refuses") details.reject();
                else startTransition(() => setOpen(next));
              }}
            >
              <Popover.Trigger>Filters</Popover.Trigger>
              <Popover.Popup aria-label="Filters" data-testid="popup">
                Name
              </Popover.Popup>
            </Popover.Root>
          </>
        );
      }
      render(<App />);
      await flushTasks(2);
      await act(async () => screen.getByText("Save").click());
      await act(async () => void fireEvent.click(screen.getByText("Filters")));
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      await act(async () => popup().hidePopover());
      await flushTasks(3);
      expect(called).toHaveBeenCalledTimes(parent === "refuses" ? 2 : 1);
      await act(async () => save.resolve());
      await flushTasks(3);
      expect(isOpen()).toBe(parent === "refuses");
      expect(called).toHaveBeenCalledTimes(parent === "refuses" ? 2 : 1);
    },
  );
});

describe("Popover, openChangeAction alone: a parent that kept `open` after a close", () => {
  it("is told of the next dismissal", async () => {
    const called = vi.fn(async (_open: boolean) => {});
    render(
      <Popover.Root open openChangeAction={called}>
        <Popover.Trigger>Filters</Popover.Trigger>
        <Popover.Popup aria-label="Filters" data-testid="popup">
          Name
        </Popover.Popup>
      </Popover.Root>,
    );
    await flushTasks(2);
    await act(async () => void fireEvent.click(screen.getByText("Filters")));
    await flushTasks(3);
    for (const times of [2, 3]) {
      expect(isOpen()).toBe(true);
      await act(async () => popup().hidePopover());
      await flushTasks(3);
      expect(called).toHaveBeenCalledTimes(times);
    }
    expect(isOpen()).toBe(true);
  });
});

describe("Popover, openChangeAction alone: a popup that is hidden stays hidden", () => {
  // Found by the runs above.
  it("a close that waited is written: the popup it has hidden is not shown for that render", async () => {
    const save = deferred();
    const works: Deferred<void>[] = [];
    const called: boolean[] = [];
    render(
      <>
        <Button action={() => save.promise}>Save</Button>
        <Popover.Root
          defaultOpen
          openChangeAction={(next) => {
            called.push(next);
            const work = deferred();
            works.push(work);
            return work.promise;
          }}
        >
          <Popover.Trigger>Filters</Popover.Trigger>
          <Popover.Popup aria-label="Filters" data-testid="popup">
            Name
          </Popover.Popup>
        </Popover.Root>
      </>,
    );
    await flushTasks(2);
    await act(async () => screen.getByText("Save").click());
    // Close, open again, close: the last one waits and asks for what the first has brought about.
    for (const shown of [true, true, false]) {
      await act(async () => void fireEvent.click(screen.getByText("Filters")));
      await flushTasks(2);
      expect(isOpen()).toBe(shown);
    }
    const show = vi.spyOn(HTMLElement.prototype, "showPopover");
    await act(async () => works[0]!.resolve());
    await flushTasks(3);
    expect(called).toEqual([false]);
    expect(isOpen()).toBe(false);
    expect(show).not.toHaveBeenCalled();
    await act(async () => save.resolve());
  });

  it("an open that shows the popup late, after its dismissal: hidden until the dismissal is told", async () => {
    const works: Deferred<void>[] = [];
    const called: boolean[] = [];
    function App(): ReactNode {
      const [open, setOpen] = useState(true);
      return (
        <Popover.Root
          open={open}
          openChangeAction={async (next) => {
            called.push(next);
            const work = deferred();
            works.push(work);
            await work.promise;
            setOpen(next);
          }}
        >
          <Popover.Trigger>Filters</Popover.Trigger>
          <Popover.Popup aria-label="Filters" data-testid="popup">
            Name
          </Popover.Popup>
        </Popover.Root>
      );
    }
    render(<App />);
    await flushTasks(2);
    const dismiss = async () => {
      await act(async () => popup().hidePopover());
      await flushTasks(2);
    };
    const settle = async (n: number) => {
      await act(async () => works[n]!.resolve());
      await flushTasks(3);
    };
    await dismiss();
    await act(async () => void fireEvent.click(screen.getByText("Filters")));
    await flushTasks(2);
    expect(isOpen()).toBe(true);
    // `open` is `false` now, and the call for the re-open runs.
    await settle(0);
    expect(called).toEqual([false, true]);
    expect(isOpen()).toBe(true);
    await dismiss();
    const show = vi.spyOn(HTMLElement.prototype, "showPopover");
    // It sets `open` to `true` after the dismissal.
    await settle(1);
    expect(called).toEqual([false, true, false]);
    expect(isOpen()).toBe(false);
    await settle(2);
    expect(isOpen()).toBe(false);
    expect(show).not.toHaveBeenCalled();
    expect(screen.queryByText("Name")).toBeNull();
  });
});
