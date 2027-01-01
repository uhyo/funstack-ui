// Shared event log rows (#288, conventions 16, testing.md 10.1 "Event log"), run for every
// overlay on the shared open-state suite through `describeOverlayOpenState`
// (overlay-open-state-suite.tsx): under an `EventLogProvider`, one plain-data entry where the
// Root's `openChangeAction` is or would be called (`"request"`) and where its `onOpenChange` is or
// would be called (`"fact"`), before that callback; no second entry for one change (the close of
// 3.9.14 is one fact); a dropped request has none; the provider never holds a change.
import { act, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { EventLogEntry } from "../event-log/index.js";
import {
  deferred,
  expectNotPending,
  flushTasks,
  hydrateFromServer,
  renderBoth,
  setupUser,
  silenceErrors,
  errorProbe,
} from "./helpers.js";
import type { Deferred } from "./helpers.js";
import { Unrelated } from "./overlay-open-state-suite.js";
import type { DispatchPath } from "./dispatch-path.js";
import type {
  OpenChangeFn,
  OverlayDetailsLike,
  OverlayOpenStateConfig,
  OverlaySuiteHarnessProps,
  User,
} from "./overlay-open-state-suite.js";

/** An entry as the rows compare it. */
type Row = Pick<EventLogEntry, "kind" | "value" | "reason">;

export function describeOverlayEventLog<D extends OverlayDetailsLike>(
  config: OverlayOpenStateConfig<D>,
  path: DispatchPath,
): void {
  const { Harness, isOpen, dismiss, partCloses } = config;
  const partName = (part: (typeof partCloses)[number]) =>
    partCloses.length > 1 ? ` [${part.name}]` : "";
  /** The component as imported: the suite's name is the namespace (`"AlertDialog"`). */
  const component = config.name;
  type Fn = OpenChangeFn<D>;

  const trigger = () => screen.getByTestId("trigger");
  const content = () => screen.queryByTestId("content");
  const busy = () => screen.getByTestId("unrelated");
  const anyPending = () => document.querySelector("[data-pending]");
  /**
   * The `onEvent` spy and the `open` entries it got, reduced to the fields a row compares. A
   * part's close can be a change of another state too (a picked option: its `value` entry is
   * event-log-states.test.tsx's).
   */
  function logger() {
    const log = vi.fn<(entry: EventLogEntry) => void>();
    const rows = (): Row[] =>
      log.mock.calls
        .filter(([e]) => e.state === "open")
        .map(([e]) => ({ kind: e.kind, value: e.value, reason: e.reason }));
    return { log, rows };
  }
  const request = (value: boolean, reason = "activate"): Row => ({
    kind: "request",
    value,
    reason: reason as Row["reason"],
  });
  const fact = (reason = "dismiss"): Row => ({
    kind: "fact",
    value: false,
    reason: reason as Row["reason"],
  });

  async function openThroughTrigger(user: User) {
    await user.click(trigger());
    await flushTasks(2);
    expect(isOpen()).toBe(true);
  }

  /** Renders the harness with the unrelated action next to it and starts that action. */
  async function renderBusy(
    user: User,
    props: Omit<OverlaySuiteHarnessProps<D>, "outside">,
  ): Promise<Deferred<void>> {
    const unrelated = deferred();
    render(<Harness {...props} outside={() => <Unrelated until={unrelated.promise} />} />);
    await user.click(busy());
    expect(busy()).toHaveAttribute("data-busy", "");
    return unrelated;
  }

  describe(`${config.name} open state: the event log (#288)`, () => {
    describe("requests and facts", () => {
      it("a Trigger open is one request entry, plain data, with the component's name", async () => {
        const user = setupUser();
        const { log } = logger();
        render(<Harness mode="urgent" log={log} />);
        await user.click(trigger());
        expect(log).toHaveBeenCalledTimes(1);
        const entry = log.mock.calls[0]![0];
        expect(entry).toEqual({
          kind: "request",
          component,
          state: "open",
          value: true,
          reason: "activate",
          scope: [],
        });
        expect(Object.keys(entry).sort()).toEqual(
          ["component", "kind", "reason", "scope", "state", "value"].sort(),
        );
        // Plain data (16.2 item 1): no event, no element, survives a JSON round-trip.
        expect(JSON.parse(JSON.stringify(entry))).toEqual(entry);
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        expect(log).toHaveBeenCalledTimes(1);
      });

      for (const part of partCloses)
        it(`a part close is one request entry (false, 'activate')${partName(part)}`, async () => {
          const user = setupUser();
          const { log, rows } = logger();
          render(<Harness mode="urgent" log={log} />);
          await openThroughTrigger(user);
          log.mockClear();
          await part.close(user);
          await flushTasks(2);
          expect(isOpen()).toBe(false);
          // The library's own close echoes back as no fact.
          expect(rows()).toEqual([request(false)]);
        });

      for (const withHandler of [true, false])
        it(`a dismissal is one fact entry (false, 'dismiss'), ${withHandler ? "with" : "without"} onOpenChange`, async () => {
          const user = setupUser();
          const { log, rows } = logger();
          const factFn = vi.fn<Fn>();
          render(
            <Harness
              mode="uncontrolled"
              log={log}
              fact={factFn}
              factAdoption={withHandler ? "urgent" : "omit"}
            />,
          );
          await openThroughTrigger(user);
          log.mockClear();
          await act(async () => dismiss());
          await flushTasks(2);
          expect(isOpen()).toBe(false);
          expect(rows()).toEqual([fact()]);
          expect(factFn).toHaveBeenCalledTimes(withHandler ? 1 : 0);
        });

      it("a disabled Trigger logs nothing", async () => {
        const user = setupUser();
        const { log } = logger();
        render(<Harness mode="urgent" log={log} trigger={{ disabled: true }} />);
        await user.click(trigger());
        await flushTasks(2);
        expect(log).not.toHaveBeenCalled();
      });
    });

    // 3.9.1: one word, one meaning. Asserted for every way the one callback is called.
    for (const part of partCloses)
      it(`details.kind is the kind of the call's entry, an own property${partName(part)}`, async () => {
        const user = setupUser();
        const order: unknown[] = [];
        render(
          <Harness
            mode="controlled"
            log={(entry) => {
              if (entry.state === "open") order.push([entry.kind, entry.value, entry.reason]);
            }}
            onlyAction={(next, details, setOpen) => {
              // As a Server Function receives it.
              const { kind, reason } = JSON.parse(JSON.stringify(details)) as D;
              order.push([kind, next, reason]);
              setOpen(next);
            }}
          />,
        );
        const twice = (row: unknown) => [row, row];
        await openThroughTrigger(user);
        expect(order.splice(0)).toEqual(twice(["request", true, "activate"]));
        await part.close(user);
        await flushTasks(2);
        expect(isOpen()).toBe(false);
        expect(order.splice(0)).toEqual(twice(["request", false, "activate"]));
        await openThroughTrigger(user);
        order.length = 0;
        await act(async () => dismiss());
        await flushTasks(2);
        expect(order.splice(0)).toEqual(twice(["fact", false, "dismiss"]));
        await act(async () => config.foreignOpens.byScript[0].open());
        await flushTasks(2);
        expect(order).toEqual(twice(["request", true, "platform"]));
      });

    renderBoth("before the callback", (mode) => {
      it("the request entry, then openChangeAction", async () => {
        const user = setupUser();
        const order: string[] = [];
        const log = vi.fn(() => void order.push("log"));
        const action = vi.fn<Fn>(() => void order.push("action"));
        render(<Harness mode={mode} log={log} action={action} />);
        await user.click(trigger());
        await flushTasks(2);
        expect(order).toEqual(["log", "action"]);
      });

      it("the fact entry, then onOpenChange", async () => {
        const user = setupUser();
        const order: string[] = [];
        const log = vi.fn(() => void order.push("log"));
        render(
          <Harness mode={mode} log={log} action={() => {}} fact={() => void order.push("fact")} />,
        );
        await openThroughTrigger(user);
        order.length = 0;
        await act(async () => dismiss());
        await flushTasks(2);
        expect(order).toEqual(["log", "fact"]);
      });

      // 16.2 item 4: a request entry is an attempt, logged whatever the outcome.
      it("a request that details.reject() refuses was logged once, and nothing else", async () => {
        const user = setupUser();
        const { log, rows } = logger();
        render(
          <Harness
            mode={mode}
            log={log}
            catchErrors
            rejectCaught
            action={async () => {
              throw new Error("refused");
            }}
          />,
        );
        await user.click(trigger());
        await flushTasks(2);
        expect(isOpen()).toBe(false);
        expect(rows()).toEqual([request(true)]);
      });

      it("a request whose action rejects was logged once", async () => {
        const user = setupUser();
        const { log, rows } = logger();
        const errors = errorProbe();
        render(
          <Harness
            mode={mode}
            log={log}
            errors={errors}
            action={async () => {
              throw new Error("nope");
            }}
          />,
        );
        await user.click(trigger());
        await flushTasks(2);
        expect(errors.reported).toHaveBeenCalledTimes(1);
        expect(rows()).toEqual([request(true)]);
      });

      // 3.9.5, 16.5: two calls were made, so two entries.
      for (const part of partCloses)
        it(`a part's close overtaken by a dismissal: a request entry, then a fact entry${partName(part)}`, async () => {
          const user = setupUser();
          const { log, rows } = logger();
          const action = vi.fn<Fn>();
          render(<Harness mode={mode} log={log} action={action} fact={() => {}} />);
          await openThroughTrigger(user);
          log.mockClear();
          const d = deferred();
          action.mockImplementation(() => d.promise);
          await part.close(user);
          await act(async () => dismiss());
          await flushTasks(2);
          expect(rows()).toEqual([request(false), fact()]);
          await act(async () => d.resolve());
          await flushTasks(2);
          expect(rows()).toEqual([request(false), fact()]);
        });

      if (!config.triggerToggles)
        it("a Trigger click while optimistically open is dropped: one entry", async () => {
          const user = setupUser();
          const { log } = logger();
          const d = deferred();
          render(<Harness mode={mode} log={log} action={() => d.promise} />);
          await user.click(trigger());
          await user.click(trigger());
          expect(log).toHaveBeenCalledTimes(1);
          await act(async () => d.resolve());
          await flushTasks(2);
        });
    });

    it("a controlled parent that does not adopt: the open was logged once", async () => {
      const user = setupUser();
      const { log, rows } = logger();
      render(<Harness mode="controlled" log={log} action={() => {}} refuseOpen />);
      await user.click(trigger());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(rows()).toEqual([request(true)]);
    });

    // 16.4: a provider is not an action prop; the owner stays on the urgent path under it.
    describe("not held by an unrelated pending action", () => {
      for (const part of partCloses)
        it(`zero delay: under a provider with no action prop, the open and the close land before the unrelated action settles${partName(part)}`, async () => {
          const user = setupUser();
          const { log, rows } = logger();
          const unrelated = await renderBusy(user, { mode: "urgent", log });
          await user.click(trigger());
          await flushTasks(2);
          expect(busy()).toHaveAttribute("data-busy", "");
          expect(isOpen()).toBe(true);
          expect(content()).not.toBeNull();
          expect(anyPending()).toBeNull();
          await part.close(user);
          await flushTasks(2);
          expect(busy()).toHaveAttribute("data-busy", "");
          expect(isOpen()).toBe(false);
          expect(anyPending()).toBeNull();
          expect(rows()).toEqual([request(true), request(false)]);
          await act(async () => unrelated.resolve());
          expect(isOpen()).toBe(false);
        });

      // Of an uncontrolled Root, only for an action that the library does not know of.
      const atOnce = path === "event";
      it(`with an action: the entry is logged in the click; the change ${atOnce ? "does not wait" : "still waits"}`, async () => {
        const user = setupUser();
        const { log } = logger();
        const unrelated = await renderBusy(user, { mode: "uncontrolled", action: () => {}, log });
        await user.click(trigger());
        expect(log).toHaveBeenCalledTimes(1);
        await flushTasks(2);
        expect(isOpen()).toBe(atOnce);
        expect(trigger()).toHaveAttribute("data-open", "");
        await act(async () => unrelated.resolve());
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        expectNotPending(trigger());
        expect(log).toHaveBeenCalledTimes(1);
      });
    });

    // 16.2 item 2, 3.9.14: a controlled Root without `openChangeAction`.
    describe("no double report (3.9.14)", () => {
      for (const part of partCloses)
        it(`a part's close is exactly one fact entry ('activate')${partName(part)}`, async () => {
          const user = setupUser();
          const { log, rows } = logger();
          render(
            <Harness
              mode="handler-only"
              log={log}
              fact={() => {}}
              outsideUrgent={(setOpen) => (
                <button type="button" data-testid="app-open" onClick={() => setOpen(true)}>
                  Open
                </button>
              )}
            />,
          );
          await user.click(screen.getByTestId("app-open"));
          await flushTasks(2);
          expect(isOpen()).toBe(true);
          // The app's own `setOpen(true)` is no call of the Root's.
          expect(log).not.toHaveBeenCalled();
          await part.close(user);
          await flushTasks(2);
          expect(isOpen()).toBe(false);
          expect(rows()).toEqual([fact("activate")]);
        });

      it("an open asked for there, told to onOpenChange, is exactly one request entry", async () => {
        const user = setupUser();
        const { log, rows } = logger();
        render(<Harness mode="handler-only" log={log} fact={() => {}} />);
        await user.click(trigger());
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        expect(rows()).toEqual([request(true, "activate")]);
      });
    });

    describe("errors", () => {
      it("a throwing onEvent goes to reportError and the open goes on", async () => {
        const user = setupUser();
        const reportError = vi.fn();
        vi.stubGlobal("reportError", reportError);
        const err = new Error("logger bug");
        render(
          <Harness
            mode="urgent"
            log={() => {
              throw err;
            }}
          />,
        );
        await user.click(trigger());
        await flushTasks(2);
        expect(reportError).toHaveBeenCalledExactlyOnceWith(err);
        expect(isOpen()).toBe(true);
      });
    });

    describe("platform path", () => {
      async function hydrate(ui: ReactNode) {
        await hydrateFromServer(ui, {
          mutate: async (container) => {
            await config.openBeforeHydration(
              container.querySelector<HTMLElement>("[data-testid=popup]")!,
            );
          },
          inAct: true,
          flush: null,
        });
      }

      it("a popup found open at hydration: one request entry, 'platform'", async () => {
        silenceErrors();
        const { log, rows } = logger();
        await hydrate(<Harness mode="uncontrolled" log={log} action={() => {}} />);
        await flushTasks(2);
        expect(rows()).toEqual([request(true, "platform")]);
        expect(isOpen()).toBe(true);
      });
    });
  });

  const { jsFreeCloses } = config;
  if (jsFreeCloses === undefined) return;

  // Conventions 16.6 (#299): a Root with no open-state prop stays JS-free under a provider and,
  // once hydrated, logs what the browser did to its popup as facts, opens included; no request.
  describe(`${config.name} open state: the event log in JS-free mode (#299)`, () => {
    const popupElement = () => screen.getByTestId("popup");
    const shownFact = (value: boolean, reason: Row["reason"]): Row => ({
      kind: "fact",
      value,
      reason,
    });
    /** Opens or closes the popup natively, as a script would (inside `act`). */
    const nativeShow = (element: HTMLElement) => {
      if (element.hasAttribute("popover")) element.showPopover();
      else (element as HTMLDialogElement).showModal();
    };
    const nativeHide = (element: HTMLElement) => {
      if (element.hasAttribute("popover")) element.hidePopover();
      else (element as HTMLDialogElement).close();
    };

    it("stays JS-free: the content is in the server HTML, no pending, no request", async () => {
      const { log } = logger();
      const html = renderToString(<Harness mode="static" log={log} />);
      expect(html).toContain('data-testid="content"');
      await hydrateFromServer(<Harness mode="static" log={log} />);
      expect(content()).not.toBeNull();
      expect(anyPending()).toBeNull();
      expect(isOpen()).toBe(false);
      expect(log).not.toHaveBeenCalled();
    });

    it("a Trigger open is one fact entry (true, 'activate'), plain data, no request", async () => {
      const user = setupUser();
      const { log, rows } = logger();
      render(<Harness mode="static" log={log} />);
      await user.click(trigger());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(rows()).toEqual([shownFact(true, "activate")]);
      expect(log.mock.calls[0]![0]).toEqual({
        kind: "fact",
        component,
        state: "open",
        value: true,
        reason: "activate",
        scope: [],
      });
    });

    for (const name of jsFreeCloses) {
      const part = partCloses.find((p) => p.name === name)!;
      it(`a close by ${name} is one fact entry (false, 'activate')`, async () => {
        const user = setupUser();
        const { log, rows } = logger();
        render(<Harness mode="static" log={log} />);
        await openThroughTrigger(user);
        log.mockClear();
        await part.close(user);
        await flushTasks(2);
        expect(isOpen()).toBe(false);
        expect(rows()).toEqual([shownFact(false, "activate")]);
      });
    }

    // 3.9.18: library mode's reasons, read from the open's event.
    for (const { name, open } of config.foreignOpens.byScript)
      it(`a script's ${name} is one fact entry (true, 'platform')`, async () => {
        const { log, rows } = logger();
        render(<Harness mode="static" log={log} />);
        await act(async () => open());
        expect(isOpen()).toBe(true);
        await flushTasks(2);
        expect(rows()).toEqual([shownFact(true, "platform")]);
      });
    for (const { name, open } of config.foreignOpens.byInvoker)
      it(`${name} opens it as one fact entry (true, 'activate')`, async () => {
        const { log, rows } = logger();
        render(<Harness mode="static" log={log} />);
        await act(async () => open());
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        expect(rows()).toEqual([shownFact(true, "activate")]);
        // Its mark ends with it: a script's open afterwards is its own.
        await act(async () => dismiss());
        await flushTasks(2);
        await act(async () => config.foreignOpens.byScript[0].open());
        await flushTasks(2);
        expect(rows().at(-1)).toEqual(shownFact(true, "platform"));
      });

    it("a dismissal and a script's close are one fact entry each (false, 'dismiss')", async () => {
      const user = setupUser();
      const { log, rows } = logger();
      render(<Harness mode="static" log={log} />);
      await openThroughTrigger(user);
      log.mockClear();
      await act(async () => dismiss());
      await flushTasks(2);
      expect(rows()).toEqual([shownFact(false, "dismiss")]);
      await act(async () => nativeShow(popupElement()));
      await flushTasks(2);
      await act(async () => nativeHide(popupElement()));
      await flushTasks(2);
      expect(rows()).toEqual([
        shownFact(false, "dismiss"),
        shownFact(true, "platform"),
        shownFact(false, "dismiss"),
      ]);
    });

    // A popover part logs its close at the closing `beforetoggle` (16.6 item 3, #295): a hide and
    // a show in one task are a close and an open. A dialog logs at `close`, which then finds it
    // open again: nothing.
    it("a close and an open in one task: a popover logs both, a dialog nothing", async () => {
      const user = setupUser();
      const { log, rows } = logger();
      render(<Harness mode="static" log={log} />);
      await openThroughTrigger(user);
      log.mockClear();
      const isPopover = popupElement().hasAttribute("popover");
      await act(async () => {
        nativeHide(popupElement());
        nativeShow(popupElement());
      });
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(rows()).toEqual(
        isPopover ? [shownFact(false, "dismiss"), shownFact(true, "platform")] : [],
      );
    });

    it("an open and a close in one task log nothing", async () => {
      const { log } = logger();
      render(<Harness mode="static" log={log} />);
      await act(async () => {
        nativeShow(popupElement());
        nativeHide(popupElement());
      });
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(log).not.toHaveBeenCalled();
    });

    describe("hydration", () => {
      async function hydrate(ui: ReactNode, mutate: (popup: HTMLElement) => Promise<void>) {
        await hydrateFromServer(ui, {
          mutate: (container) =>
            mutate(container.querySelector<HTMLElement>("[data-testid=popup]")!),
          inAct: true,
          flush: null,
        });
      }

      it("a popup found open: one fact (true, 'platform'); its close then one fact", async () => {
        const { log, rows } = logger();
        await hydrate(<Harness mode="static" log={log} />, async (popup) => {
          await config.openBeforeHydration(popup);
        });
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        expect(rows()).toEqual([shownFact(true, "platform")]);
        await act(async () => dismiss());
        await flushTasks(2);
        expect(rows()).toEqual([shownFact(true, "platform"), shownFact(false, "dismiss")]);
      });

      it("the open's toggle still queued at hydration adds no entry; under StrictMode too", async () => {
        const { log, rows } = logger();
        const ui = (
          <StrictMode>
            <Harness mode="static" log={log} />
          </StrictMode>
        );
        await hydrate(ui, async (popup) => {
          // No task in between: the open's `toggle` is delivered after the ref attached.
          nativeShow(popup);
        });
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        expect(rows()).toEqual([shownFact(true, "platform")]);
      });

      it("an open and a close before hydration leave no entry", async () => {
        const { log } = logger();
        await hydrate(<Harness mode="static" log={log} />, async (popup) => {
          nativeShow(popup);
          await new Promise((resolve) => setTimeout(resolve, 0));
          nativeHide(popup);
          await new Promise((resolve) => setTimeout(resolve, 0));
          await new Promise((resolve) => setTimeout(resolve, 0));
        });
        await flushTasks(2);
        expect(isOpen()).toBe(false);
        expect(log).not.toHaveBeenCalled();
      });
    });

    it("unmounted while open: no entry", async () => {
      const user = setupUser();
      const { log } = logger();
      const { unmount } = render(<Harness mode="static" log={log} />);
      await openThroughTrigger(user);
      log.mockClear();
      unmount();
      await flushTasks(2);
      expect(log).not.toHaveBeenCalled();
    });

    it("no provider: the same behaviour, nothing built", async () => {
      const user = setupUser();
      render(<Harness mode="static" />);
      await openThroughTrigger(user);
      await act(async () => dismiss());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
    });
  });
}
