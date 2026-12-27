// `EventLogProvider` (#288, conventions 16, testing.md 10.1 "Event log"), jsdom: the entry's
// shape, `scope` and the `id`-only provider, nested providers, a new `onEvent` re-rendering
// nothing, errors, the server render and the cost outside every provider. The per-owner rows are
// the shared suite's (`__tests__/overlay-event-log-suite.tsx`).
import { act, fireEvent, render, screen } from "@testing-library/react";
import { startTransition, useState } from "react";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { deferred, flushTasks, setupUser } from "../__tests__/helpers.js";
import { Dialog } from "../dialog/index.js";
import * as root from "../index.js";
import { emitEventLog } from "../internal/action/event-log.js";
import type { EventLogNode } from "../internal/action/event-log.js";
import { Popover } from "../popover/index.js";
import { EventLogProvider } from "./index.js";
import type { EventLogEntry } from "./index.js";

type OnEvent = (entry: EventLogEntry) => void;

const trigger = (name = "Open") => screen.getByRole("button", { name });

/** A library-mode Popover (`defaultOpen={false}`), counting the renders of its Root. */
function Pop({ name = "Open", renders }: { name?: string; renders?: { count: number } }) {
  return (
    <Popover.Root defaultOpen={false}>
      {() => {
        if (renders) renders.count++;
        return (
          <>
            <Popover.Trigger>{name}</Popover.Trigger>
            <Popover.Popup aria-label={name}>
              <span data-testid={`content-${name}`}>Content</span>
            </Popover.Popup>
          </>
        );
      }}
    </Popover.Root>
  );
}

describe("EventLogProvider", () => {
  it("is exported from the root entry too", () => {
    expect(root.EventLogProvider).toBe(EventLogProvider);
  });

  it("renders no DOM of its own", () => {
    const { container } = render(
      <EventLogProvider id="x" onEvent={() => {}}>
        <span data-testid="child" />
      </EventLogProvider>,
    );
    expect(container.firstElementChild).toBe(screen.getByTestId("child"));
  });

  describe("scope (16.3)", () => {
    it("no id: an empty scope", async () => {
      const user = setupUser();
      const onEvent = vi.fn<OnEvent>();
      render(
        <EventLogProvider onEvent={onEvent}>
          <Pop />
        </EventLogProvider>,
      );
      await user.click(trigger());
      expect(onEvent.mock.calls[0]![0].scope).toEqual([]);
    });

    it("nested ids, outermost first; an id-only provider labels the entries of the handlers on both sides", async () => {
      const user = setupUser();
      const outer = vi.fn<OnEvent>();
      const inner = vi.fn<OnEvent>();
      render(
        <EventLogProvider id="app" onEvent={outer}>
          <EventLogProvider id="orders">
            <EventLogProvider id="row:42" onEvent={inner}>
              <Pop />
            </EventLogProvider>
          </EventLogProvider>
        </EventLogProvider>,
      );
      await user.click(trigger());
      expect(inner.mock.calls[0]![0].scope).toEqual(["app", "orders", "row:42"]);
      expect(outer.mock.calls[0]![0].scope).toEqual(["app", "orders", "row:42"]);
    });

    it("one frozen scope array per provider, shared by every entry from below it", async () => {
      const user = setupUser();
      const onEvent = vi.fn<OnEvent>();
      render(
        <EventLogProvider onEvent={onEvent}>
          <EventLogProvider id="row:1">
            <Pop name="A" />
            <Pop name="B" />
          </EventLogProvider>
        </EventLogProvider>,
      );
      await user.click(trigger("A"));
      await flushTasks(2);
      await user.click(trigger("B"));
      await flushTasks(2);
      const scopes = onEvent.mock.calls.map(([e]) => e.scope);
      expect(scopes.length).toBeGreaterThanOrEqual(2);
      // The owner's scope, not the listening provider's (16.3): the label is below the listener.
      expect(scopes[0]).toEqual(["row:1"]);
      expect(Object.isFrozen(scopes[0])).toBe(true);
      for (const scope of scopes) expect(scope).toBe(scopes[0]);
    });

    it("an id-only provider is serialisable: it renders from a server render", () => {
      const html = renderToString(
        <EventLogProvider id="row:7">
          <span>row</span>
        </EventLogProvider>,
      );
      expect(html).toBe("<span>row</span>");
    });
  });

  it("nested providers bubble: each is called once, innermost first, with the same entry", async () => {
    const user = setupUser();
    const order: string[] = [];
    const entries: EventLogEntry[] = [];
    const make = (name: string) => (entry: EventLogEntry) => {
      order.push(name);
      entries.push(entry);
    };
    render(
      <EventLogProvider onEvent={make("outer")}>
        <EventLogProvider onEvent={make("middle")}>
          <EventLogProvider onEvent={make("inner")}>
            <Pop />
          </EventLogProvider>
        </EventLogProvider>
      </EventLogProvider>,
    );
    await user.click(trigger());
    expect(order).toEqual(["inner", "middle", "outer"]);
    expect(entries[1]).toBe(entries[0]);
    expect(entries[2]).toBe(entries[0]);
  });

  describe("re-renders (16.3)", () => {
    function Host({ children }: { children: ReactNode }) {
      const [n, setN] = useState(0);
      const [id, setId] = useState("a");
      return (
        <>
          <button type="button" onClick={() => setN((v) => v + 1)}>
            Bump
          </button>
          <button type="button" onClick={() => setId("b")}>
            Rename
          </button>
          {/* A new `onEvent` function on every render. */}
          <EventLogProvider id={id} onEvent={(entry) => logged.push({ n, entry })}>
            {children}
          </EventLogProvider>
        </>
      );
    }
    let logged: { n: number; entry: EventLogEntry }[] = [];

    it("a new onEvent re-renders no owner below and is the one called; a changed id does, with the new scope", async () => {
      logged = [];
      const user = setupUser();
      const renders = { count: 0 };
      render(
        <Host>
          <Pop renders={renders} />
        </Host>,
      );
      const initial = renders.count;
      await user.click(trigger("Bump"));
      await user.click(trigger("Bump"));
      expect(renders.count).toBe(initial);
      await user.click(trigger());
      expect(logged.at(-1)!.n).toBe(2);
      expect(logged.at(-1)!.entry.scope).toEqual(["a"]);
      await flushTasks(2);
      const before = renders.count;
      await user.click(trigger("Rename"));
      expect(renders.count).toBeGreaterThan(before);
      await user.click(trigger());
      expect(logged.at(-1)!.entry.scope).toEqual(["b"]);
    });
  });

  // 16.1: `onEvent` is called outside any transition, so a `setState` in it is urgent and is not
  // held by an unrelated pending action (conventions 2.3 item 5).
  it("a setState in onEvent renders while an unrelated action is pending", async () => {
    const user = setupUser();
    const unrelated = deferred();
    function App() {
      const [count, setCount] = useState(0);
      return (
        <>
          <button
            type="button"
            onClick={() => startTransition(async () => await unrelated.promise)}
          >
            Busy
          </button>
          <output data-testid="count">{count}</output>
          <EventLogProvider onEvent={() => setCount((c) => c + 1)}>
            <Pop />
          </EventLogProvider>
        </>
      );
    }
    render(<App />);
    await user.click(trigger("Busy"));
    await user.click(trigger());
    await flushTasks(2);
    expect(screen.getByTestId("count")).toHaveTextContent("1");
    await act(async () => unrelated.resolve());
  });

  describe("errors", () => {
    it("a throw and a rejected promise go to reportError; the popup opens and the outer handler is called", async () => {
      const user = setupUser();
      const reportError = vi.fn();
      vi.stubGlobal("reportError", reportError);
      const thrown = new Error("sync");
      const rejected = new Error("async");
      const outer = vi.fn<OnEvent>();
      render(
        <EventLogProvider onEvent={outer}>
          <EventLogProvider onEvent={() => Promise.reject(rejected) as unknown as void}>
            <EventLogProvider
              onEvent={() => {
                throw thrown;
              }}
            >
              <Pop />
            </EventLogProvider>
          </EventLogProvider>
        </EventLogProvider>,
      );
      await user.click(trigger());
      await flushTasks(2);
      expect(reportError).toHaveBeenCalledTimes(2);
      expect(reportError).toHaveBeenCalledWith(thrown);
      expect(reportError).toHaveBeenCalledWith(rejected);
      expect(outer).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("content-Open")).toBeInTheDocument();
    });
  });

  describe("no provider, no cost (16.4)", () => {
    it("emitEventLog outside every provider returns at once", () => {
      expect(() =>
        emitEventLog(null, "request", "Popover", "open", true, "activate"),
      ).not.toThrow();
    });

    it("no entry is built while no provider listens (id-only providers)", () => {
      const scopeRead = vi.fn(() => ["x"]);
      const parent: EventLogNode = {
        parent: null,
        get scope() {
          return scopeRead();
        },
        typedValues: false,
        handler: { current: undefined },
      };
      const node: EventLogNode = {
        parent,
        get scope() {
          return scopeRead();
        },
        typedValues: false,
        handler: { current: undefined },
      };
      emitEventLog(node, "request", "Popover", "open", true, "activate");
      expect(scopeRead).not.toHaveBeenCalled();
    });

    it("a JS-free Popover and Dialog stay JS-free under a provider and log nothing", () => {
      const onEvent = vi.fn<OnEvent>();
      render(
        <EventLogProvider onEvent={onEvent}>
          <Popover.Root>
            <Popover.Trigger>Popover</Popover.Trigger>
            <Popover.Popup aria-label="P">
              <span data-testid="popover-content">P</span>
            </Popover.Popup>
          </Popover.Root>
          <Dialog.Root>
            <Dialog.Trigger>Dialog</Dialog.Trigger>
            <Dialog.Popup aria-label="D">
              <span data-testid="dialog-content">D</span>
            </Dialog.Popup>
          </Dialog.Root>
        </EventLogProvider>,
      );
      // JS-free mode keeps the content mounted while closed (3.9.11).
      expect(screen.getByTestId("popover-content")).toBeInTheDocument();
      expect(screen.getByTestId("dialog-content")).toBeInTheDocument();
      act(() => {
        fireEvent.click(trigger("Popover"));
      });
      act(() => {
        (screen.getByRole("dialog", { name: "P", hidden: true }) as HTMLElement).hidePopover();
      });
      expect(onEvent).not.toHaveBeenCalled();
    });
  });

  it("a server render with a defaultOpen popover calls no handler", () => {
    const onEvent = vi.fn<OnEvent>();
    renderToString(
      <EventLogProvider onEvent={onEvent}>
        <Popover.Root defaultOpen>
          <Popover.Trigger>Open</Popover.Trigger>
          <Popover.Popup aria-label="P">Content</Popover.Popup>
        </Popover.Root>
      </EventLogProvider>,
    );
    expect(onEvent).not.toHaveBeenCalled();
  });
});
