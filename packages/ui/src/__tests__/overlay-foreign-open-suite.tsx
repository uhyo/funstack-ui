// Shared rows for an open the library did not start (#325, conventions 3.9.18), run for every
// overlay on the shared open-state suite through `describeOverlayOpenState`
// (overlay-open-state-suite.tsx): a script's call on the element and a consumer's own invoker are
// cancelled and routed through the Root as a request; `reason` says whether an element that names
// the popup asked. HoverCard, which does not run the shared suite, has its rows in
// hover-card.test.tsx; what only the dialog family has (the Root's `modal`, the `open` attribute)
// is in dialog-script-open.test.tsx.
import { act, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { EventLogEntry } from "../event-log/index.js";
import {
  deferred,
  expectNotPending,
  expectPending,
  flushTasks,
  renderBoth,
  setupUser,
  silenceErrors,
  errorProbe,
  expectReported,
} from "./helpers.js";
import type {
  ForeignOpen,
  OpenChangeFn,
  OverlayDetailsLike,
  OverlayOpenStateConfig,
} from "./overlay-open-state-suite.js";

export function describeOverlayForeignOpen<D extends OverlayDetailsLike>(
  config: OverlayOpenStateConfig<D>,
): void {
  const { Harness, isOpen, spyOpen, dismiss, partCloses, foreignOpens } = config;
  type Action = OpenChangeFn<D>;
  const [script] = foreignOpens.byScript;

  const trigger = () => screen.getByTestId("trigger");
  const popup = () => screen.getByTestId("popup");
  const content = () => screen.queryByTestId("content");

  /** Runs `foreign.open` in `act`; returns the event it was cancelled at. */
  async function run(foreign: ForeignOpen): Promise<Event> {
    let event!: Event;
    popup().addEventListener(foreign.event, (e) => (event = e), { once: true });
    await act(async () => {
      foreign.open();
      // The call returns with the popup closed (3.9.18 item 1).
      expect(isOpen()).toBe(false);
    });
    return event;
  }

  describe(`${config.name} open state: an open the library did not start (#325)`, () => {
    renderBoth("routed as a request", (mode) => {
      for (const [reason, opens] of [
        ["platform", foreignOpens.byScript],
        ["activate", foreignOpens.byInvoker],
      ] as const)
        for (const foreign of opens)
          it(`${foreign.name}: cancelled, dispatched as '${reason}' with its event, then shown by the library`, async () => {
            const d = deferred();
            const action = vi.fn<Action>(() => d.promise);
            const fact = vi.fn<Action>();
            render(<Harness mode={mode} action={action} fact={fact} />);
            const event = await run(foreign);
            expect(event.defaultPrevented).toBe(true);
            expect(action).toHaveBeenCalledTimes(1);
            const [next, details] = action.mock.calls[0]!;
            expect(next).toBe(true);
            expect(details.reason).toBe(reason);
            expect(details.event).toBe(event);
            expect(isOpen()).toBe(false);
            expect(content()).toBeNull();
            expect(trigger()).toHaveAttribute("data-open", "");
            expectPending(trigger());
            const open = spyOpen();
            await act(async () => d.resolve());
            await flushTasks(2);
            expect(isOpen()).toBe(true);
            expect(content()).toBeInTheDocument();
            expect(open).toHaveBeenCalledTimes(1);
            expect(open).toHaveBeenLastCalledWith(...config.openArgs());
            expectNotPending(trigger());
            expect(action).toHaveBeenCalledTimes(1);
            expect(fact).not.toHaveBeenCalled();
          });

      it("a script's open while an open is pending is dropped", async () => {
        const user = setupUser();
        const log = vi.fn<(entry: EventLogEntry) => void>();
        const d = deferred();
        const action = vi.fn<Action>(() => d.promise);
        render(<Harness mode={mode} action={action} log={log} />);
        await user.click(trigger());
        const event = await run(script);
        expect(event.defaultPrevented).toBe(true);
        await flushTasks(2);
        expect(isOpen()).toBe(false);
        expectPending(trigger());
        await act(async () => d.resolve());
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        expect(action).toHaveBeenCalledTimes(1);
        expect(log).toHaveBeenCalledTimes(1);
      });

      it("a script's open in the same task as a dismissal is dropped: the fact only", async () => {
        const user = setupUser();
        const action = vi.fn<Action>();
        const fact = vi.fn<Action>();
        render(<Harness mode={mode} action={action} fact={fact} />);
        await user.click(trigger());
        await flushTasks(2);
        action.mockClear();
        await act(async () => {
          dismiss();
          script.open();
          expect(isOpen()).toBe(false);
        });
        await flushTasks(3);
        expect(fact).toHaveBeenCalledTimes(1);
        expect(fact.mock.calls[0]![0]).toBe(false);
        expect(action).not.toHaveBeenCalled();
        expect(isOpen()).toBe(false);
        expect(content()).toBeNull();
        // From a later task it is routed as any other.
        await run(script);
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        expect(action).toHaveBeenCalledTimes(1);
      });

      it("a script's open while a part's close is pending reaches nobody; the close goes on", async () => {
        const user = setupUser();
        const action = vi.fn<Action>();
        const fact = vi.fn<Action>();
        render(<Harness mode={mode} action={action} fact={fact} />);
        await user.click(trigger());
        await flushTasks(2);
        action.mockClear();
        const d = deferred();
        action.mockImplementation(() => d.promise);
        await partCloses[0].close(user);
        expect(isOpen()).toBe(true);
        await act(async () => script.open());
        expect(action).toHaveBeenCalledTimes(1);
        await act(async () => d.resolve());
        await flushTasks(2);
        expect(isOpen()).toBe(false);
        expect(action).toHaveBeenCalledTimes(1);
        expect(fact).not.toHaveBeenCalled();
      });

      it("a script's open after a dismissal that overtook a part's close: it replaces the telling, and is asked for when that close fails (3.9.5)", async () => {
        const user = setupUser();
        const errors = errorProbe();
        const action = vi.fn<Action>();
        const fact = vi.fn<Action>();
        render(<Harness mode={mode} action={action} fact={fact} errors={errors} />);
        await user.click(trigger());
        await flushTasks(2);
        action.mockClear();
        const d = deferred();
        action.mockImplementationOnce(() => d.promise);
        await partCloses[0].close(user);
        await act(async () => dismiss());
        await flushTasks(2);
        const event = await run(script);
        expect(event.defaultPrevented).toBe(true);
        expect(action).toHaveBeenCalledTimes(1);
        const error = new Error("not saved");
        await act(async () => d.reject(error));
        await flushTasks(3);
        expect(action.mock.calls.map(([next, { reason }]) => [next, reason])).toEqual([
          [false, "activate"],
          [true, "platform"],
        ]);
        expect(fact).not.toHaveBeenCalled();
        expectReported(errors, error);
        expect(isOpen()).toBe(true);
        expectNotPending(trigger());
      });

      it("an action that calls details.reject(): nothing is shown, nothing more is told", async () => {
        const fact = vi.fn<Action>();
        render(
          <Harness
            mode={mode}
            catchErrors
            rejectCaught
            fact={fact}
            action={async () => {
              throw new Error("refused");
            }}
          />,
        );
        await run(script);
        await flushTasks(2);
        expect(isOpen()).toBe(false);
        expect(content()).toBeNull();
        expect(trigger()).not.toHaveAttribute("data-open");
        expectNotPending(trigger());
        expect(fact).not.toHaveBeenCalled();
      });

      it("an action that rejects: nothing is shown, the error is reported", async () => {
        const errors = errorProbe();
        const fact = vi.fn<Action>();
        const error = new Error("nope");
        render(
          <Harness
            mode={mode}
            errors={errors}
            fact={fact}
            action={async () => {
              throw error;
            }}
          />,
        );
        await run(script);
        await flushTasks(2);
        expectReported(errors, error);
        expect(isOpen()).toBe(false);
        expect(trigger()).not.toHaveAttribute("data-open");
        expect(fact).not.toHaveBeenCalled();
      });

      it("under StrictMode: one call, and no show of the library's is cancelled", async () => {
        const action = vi.fn<Action>();
        render(
          <StrictMode>
            <Harness mode={mode} action={action} />
          </StrictMode>,
        );
        await run(script);
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        expect(content()).toBeInTheDocument();
        expect(action).toHaveBeenCalledTimes(1);
      });
    });

    it("a controlled parent that does not adopt: nothing is shown, and nothing is told", async () => {
      const action = vi.fn<Action>();
      const fact = vi.fn<Action>();
      render(<Harness mode="controlled" refuseOpen action={action} fact={fact} />);
      await run(script);
      await flushTasks(2);
      expect(action).toHaveBeenCalledTimes(1);
      expect(isOpen()).toBe(false);
      expect(trigger()).not.toHaveAttribute("data-open");
      expectNotPending(trigger());
      expect(fact).not.toHaveBeenCalled();
    });

    it("a script's open right after the app's own close, before its event: shown once the hide is over", async () => {
      const action = vi.fn<Action>();
      const fact = vi.fn<Action>();
      let setOpen!: (open: boolean) => void;
      render(
        <Harness
          mode="controlled"
          initialOpen
          action={action}
          fact={fact}
          outsideUrgent={(set) => {
            setOpen = set;
            return null;
          }}
        />,
      );
      await flushTasks(2);
      act(() => setOpen(false));
      expect(isOpen()).toBe(false);
      await run(script);
      await flushTasks(3);
      expect(action).toHaveBeenCalledTimes(1);
      expect(action.mock.calls[0]![1].reason).toBe("platform");
      expect(isOpen()).toBe(true);
      expect(content()).toBeInTheDocument();
      expect(fact).not.toHaveBeenCalled();
    });

    it("no openChangeAction, uncontrolled: shown after the urgent write, one request entry", async () => {
      const log = vi.fn<(entry: EventLogEntry) => void>();
      render(<Harness mode="urgent" log={log} />);
      await run(script);
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(content()).toBeInTheDocument();
      expect(log.mock.calls.map(([e]) => [e.kind, e.value, e.reason])).toEqual([
        ["request", true, "platform"],
      ]);
    });

    it("no openChangeAction, controlled: cancelled, nothing is shown; one request entry", async () => {
      silenceErrors();
      const log = vi.fn<(entry: EventLogEntry) => void>();
      render(<Harness mode="read-only" log={log} />);
      const event = await run(script);
      await flushTasks(2);
      expect(event.defaultPrevented).toBe(true);
      expect(isOpen()).toBe(false);
      expect(log.mock.calls.map(([e]) => [e.kind, e.value, e.reason])).toEqual([
        ["request", true, "platform"],
      ]);
    });

    for (const { name, open } of foreignOpens.byInvoker)
      it(`the event log: ${name} is a request entry with 'activate'`, async () => {
        const log = vi.fn<(entry: EventLogEntry) => void>();
        render(<Harness mode="urgent" log={log} />);
        await act(async () => open());
        await flushTasks(2);
        expect(log.mock.calls.map(([e]) => [e.kind, e.value, e.reason])).toEqual([
          ["request", true, "activate"],
        ]);
      });

    if (config.popoverTarget) {
      it("showPopover({ source }): 'activate' when the source names the popup, else 'platform'", async () => {
        const action = vi.fn<Action>();
        render(<Harness mode="uncontrolled" action={action} />);
        const names = document.createElement("button");
        names.setAttribute("popovertarget", popup().id);
        const other = document.createElement("button");
        document.body.append(names, other);
        const reasons: string[] = [];
        for (const source of [names, other]) {
          await act(async () => popup().showPopover({ source }));
          await flushTasks(2);
          expect(isOpen()).toBe(true);
          reasons.push(action.mock.lastCall![1].reason);
          await act(async () => dismiss());
          await flushTasks(2);
        }
        expect(reasons).toEqual(["activate", "platform"]);
      });

      it("a show-popover command another listener prevented leaves no mark for a later open", async () => {
        const action = vi.fn<Action>();
        render(<Harness mode="uncontrolled" action={action} />);
        popup().addEventListener("command", (event) => event.preventDefault(), { once: true });
        await act(async () => foreignOpens.byInvoker[1]!.open());
        expect(action).not.toHaveBeenCalled();
        await flushTasks(1);
        await run(script);
        expect(action.mock.calls.map(([, details]) => details.reason)).toEqual(["platform"]);
      });
    }
  });
}
