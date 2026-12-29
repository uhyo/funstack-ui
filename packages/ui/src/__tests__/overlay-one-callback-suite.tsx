// Shared rows for a controlled Root with one callback (#329, conventions 3.9.1, 3.9.4, 3.9.14), run
// for every overlay on the shared open-state suite, on both dispatch paths. `open` +
// `openChangeAction` hears the facts too; `open` + `onOpenChange` is told a part's open too.
// HoverCard, which does not run the shared suite, has its rows in hover-card.test.tsx.
import { act, render, screen } from "@testing-library/react";
import { StrictMode, startTransition, useOptimistic, useState } from "react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { MockInstance } from "vitest";
import type { EventLogEntry } from "../event-log/index.js";
import { isActionPending } from "../internal/action/pending-actions.js";
import type { Rejectable } from "../internal/types.js";
import type { DispatchPath } from "./dispatch-path.js";
import {
  createSuspender,
  deferred,
  errorProbe,
  expectNotPending,
  expectPending,
  expectReported,
  flushTasks,
  hydrateFromServer,
  setupUser,
  silenceErrors,
} from "./helpers.js";
import { unrelatedAction } from "./unrelated-action.js";
import type {
  OpenChangeFn,
  OverlayDetailsLike,
  OverlayOpenStateConfig,
} from "./overlay-open-state-suite.js";

type SetOpen = (open: boolean) => void;

export function describeOverlayOneCallback<D extends OverlayDetailsLike>(
  config: OverlayOpenStateConfig<D>,
  path: DispatchPath,
): void {
  const { Harness, isOpen, spyOpen, spyClose, dismiss, partCloses } = config;
  type Only = (next: boolean, details: D & Rejectable, setOpen: SetOpen) => unknown;

  const trigger = () => screen.getByTestId("trigger");
  const popup = () => screen.getByTestId("popup");
  const content = () => screen.queryByTestId("content");
  const committed = () => screen.getByTestId("committed").textContent;
  const calls = (fn: { mock: { calls: [boolean, D, ...unknown[]][] } }) =>
    fn.mock.calls.map(([next, { reason }]) => [next, reason]);

  /** `openChangeAction={setOpen}`, recorded. */
  const adopts = () => vi.fn<Only>((next, _details, setOpen) => setOpen(next));

  /** Renders the Root shown, with `only` as its one callback. */
  async function shown(only: Only, props: object = {}) {
    render(<Harness mode="controlled" initialOpen onlyAction={only} {...props} />);
    await flushTasks(2);
    expect(isOpen()).toBe(true);
  }

  describe(`${config.name} open state: openChangeAction alone (#329)`, () => {
    for (const part of partCloses)
      it(`openChangeAction={setOpen}: the Trigger, a part's close and a dismissal, each told once [${part.name}]`, async () => {
        const user = setupUser();
        const errors = vi.spyOn(console, "error");
        const only = adopts();
        const open = spyOpen();
        render(<Harness mode="controlled" onlyAction={only} />);
        for (const [i, close] of [
          () => part.close(user),
          () => act(async () => dismiss()),
        ].entries()) {
          await user.click(trigger());
          await flushTasks(2);
          expect(isOpen()).toBe(true);
          expect(open).toHaveBeenCalledTimes(i + 1);
          await close();
          await flushTasks(3);
          expect(isOpen()).toBe(false);
          expect(committed()).toBe("false");
          expect(trigger()).not.toHaveAttribute("data-open");
          expectNotPending(trigger());
          // Not shown again, not even for a task.
          expect(open).toHaveBeenCalledTimes(i + 1);
        }
        expect(calls(only)).toEqual([
          [true, "activate"],
          [false, "activate"],
          [true, "activate"],
          [false, "dismiss"],
        ]);
        expect(only.mock.calls[3]![1].event?.type).toBe(config.dismissEvent);
        expect(Object.keys(only.mock.calls[3]![1]).sort()).toEqual([...config.detailsKeys]);
        expect(errors).not.toHaveBeenCalled();
      });

    it("a dismissal is told in its event, outside any transition: nothing holds it", async () => {
      const { Unrelated, settle } = unrelatedAction();
      const only = adopts();
      await shown(only, { outside: () => <Unrelated /> });
      await act(async () => screen.getByTestId("unrelated").click());
      await act(async () => dismiss());
      await flushTasks(2);
      expect(calls(only)).toEqual([[false, "dismiss"]]);
      expect(committed()).toBe("false");
      expect(trigger()).not.toHaveAttribute("data-open");
      expect(content()).toBeNull();
      await settle();
    });

    it("details.reject() for a dismissal shows the popup again now, also while another action is pending", async () => {
      const errors = vi.spyOn(console, "error");
      const { Unrelated, settle } = unrelatedAction();
      const probe = errorProbe();
      const only = vi.fn<Only>((_next, details) => {
        details.reject();
        details.reject();
      });
      await shown(only, { errors: probe, outside: () => <Unrelated /> });
      const node = content();
      await act(async () => screen.getByTestId("unrelated").click());
      const open = spyOpen();
      for (const times of [1, 2]) {
        await act(async () => dismiss());
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        expect(open).toHaveBeenCalledTimes(times);
        expect(only).toHaveBeenCalledTimes(times);
      }
      expect(content()).toBe(node);
      expect(trigger()).toHaveAttribute("data-open", "");
      expect(errors).not.toHaveBeenCalled();
      expectReported(probe);
      await settle();
    });

    it("details.reject() after an await shows it again then, without waiting for the promise", async () => {
      const [ask, rest] = [deferred(), deferred()];
      await shown(async (_next, details) => {
        await ask.promise;
        details.reject();
        await rest.promise;
      });
      await act(async () => dismiss());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      await act(async () => ask.resolve());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      await act(async () => rest.resolve());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
    });

    it("without reject(), a parent that keeps `open` gets the popup back when the pending action settles", async () => {
      const { Unrelated, settle } = unrelatedAction();
      const only = vi.fn<Only>();
      await shown(only, { outside: () => <Unrelated /> });
      await act(async () => screen.getByTestId("unrelated").click());
      await act(async () => dismiss());
      await flushTasks(3);
      expect(isOpen()).toBe(false);
      expect(trigger()).not.toHaveAttribute("data-open");
      expect(content()).toBeInTheDocument();
      await settle();
      await flushTasks(3);
      expect(isOpen()).toBe(true);
      expect(only).toHaveBeenCalledTimes(1);
    });

    it("a throw is reported as an action's; the parent kept `open`, so the popup is shown again", async () => {
      const probe = errorProbe();
      const error = new Error("told");
      const only = vi.fn<Only>(() => {
        throw error;
      });
      await shown(only, { errors: probe });
      await act(async () => dismiss());
      await flushTasks(3);
      expectReported(probe, error);
      expect(only).toHaveBeenCalledTimes(1);
      expect(isOpen()).toBe(true);
    });

    it("a parent that keeps `open` gets the popup shown again at once, and is told of the next dismissal", async () => {
      const only = vi.fn<Only>();
      await shown(only);
      const node = content();
      for (const times of [1, 2]) {
        const open = spyOpen();
        await act(async () => dismiss());
        await flushTasks(2);
        expect(open).toHaveBeenCalledTimes(1);
        expect(isOpen()).toBe(true);
        expect(content()).toBe(node);
        expect(trigger()).toHaveAttribute("data-open", "");
        expect(only).toHaveBeenCalledTimes(times);
        open.mockRestore();
      }
    });

    for (const adoption of ["setOpen", "startTransition"] as const)
      it(`async (open) => { await save(); ${adoption} }: closed from the dismissal on, never shown again`, async () => {
        const save = deferred();
        const only = vi.fn<Only>(async (next, _details, setOpen) => {
          await save.promise;
          if (adoption === "setOpen") setOpen(next);
          else startTransition(() => setOpen(next));
        });
        await shown(only);
        const open = spyOpen();
        const node = content();
        await act(async () => dismiss());
        await flushTasks(3);
        // `open` is still `true`: the popup waits for the parent, hidden, with its content.
        expect(committed()).toBe("true");
        expect(isOpen()).toBe(false);
        expect(content()).toBe(node);
        expect(trigger()).not.toHaveAttribute("data-open");
        // Told, not asked: nothing is pending and nothing is counted (2.3.1).
        expectNotPending(trigger());
        expect(isActionPending()).toBe(path === "event");
        await act(async () => save.resolve());
        await flushTasks(3);
        expect(committed()).toBe("false");
        expect(isOpen()).toBe(false);
        expect(content()).toBeNull();
        expect(open).not.toHaveBeenCalled();
        expect(calls(only)).toEqual([[false, "dismiss"]]);
        // It opens again as any other.
        await act(async () => trigger().click());
        await flushTasks(3);
        expect(isOpen()).toBe(true);
      });

    // React renders one transition lane at a time, the lowest first, and hands the ten lanes out in
    // turn: what is scheduled later may commit earlier. Every position in turn.
    it("the parent's startTransition after its await is never overtaken by the end of the wait", async () => {
      let save = deferred();
      const only = vi.fn<Only>(async (next, _details, setOpen) => {
        if (!next) await save.promise;
        startTransition(() => setOpen(next));
      });
      function Lane() {
        const [, setCount] = useState(0);
        return (
          <button
            data-testid="lane"
            onClick={() => startTransition(() => setCount((count) => count + 1))}
          />
        );
      }
      await shown(only, { outside: () => <Lane /> });
      for (let position = 0; position < 10; position++) {
        const open = spyOpen();
        save = deferred();
        await act(async () => dismiss());
        await flushTasks(2);
        for (let i = 0; i < position; i++)
          await act(async () => screen.getByTestId("lane").click());
        await act(async () => save.resolve());
        await flushTasks(2);
        expect(isOpen(), `lane ${position}`).toBe(false);
        expect(open, `lane ${position}`).not.toHaveBeenCalled();
        await act(async () => trigger().click());
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        open.mockRestore();
      }
    });

    for (const outcome of ["keeps `open`", "fails"] as const)
      it(`an async parent that ${outcome}: shown again once it has answered, with its content`, async () => {
        const probe = errorProbe();
        const save = deferred();
        await shown(() => save.promise, { errors: probe });
        const node = content();
        await act(async () => dismiss());
        await flushTasks(3);
        expect(isOpen()).toBe(false);
        const error = new Error("not saved");
        await act(async () => (outcome === "fails" ? save.reject(error) : save.resolve()));
        await flushTasks(3);
        expect(isOpen()).toBe(true);
        expect(content()).toBe(node);
        expect(trigger()).toHaveAttribute("data-open", "");
        expectNotPending(trigger());
        expectReported(probe, ...(outcome === "fails" ? [error] : []));
      });

    it("an open asked for while the parent has not answered a dismissal: shown at once, told after the answer", async () => {
      const save = deferred();
      const only = vi.fn<Only>(async (next, _details, setOpen) => {
        if (!next) await save.promise;
        setOpen(next);
      });
      await shown(only);
      await act(async () => dismiss());
      await flushTasks(3);
      expect(isOpen()).toBe(false);
      await act(async () => trigger().click());
      await flushTasks(3);
      const open = spyOpen();
      const close = spyClose();
      // The promise of the first call is unsettled, and `open` is still `true`.
      expect(calls(only)).toEqual([[false, "dismiss"]]);
      expect(isOpen()).toBe(true);
      expect(trigger()).toHaveAttribute("data-open", "");
      // The answer to the dismissal comes after the user has opened it again.
      await act(async () => save.resolve());
      await flushTasks(3);
      expect(calls(only)).toEqual([
        [false, "dismiss"],
        [true, "activate"],
      ]);
      expect(isOpen()).toBe(true);
      expect(committed()).toBe("true");
      expect(open).not.toHaveBeenCalled();
      expect(close).not.toHaveBeenCalled();
      expectNotPending(trigger());
    });

    // On the transition path React holds the first `setOpen(true)` for the action itself.
    if (path === "event")
      describe("a dismissal while the callback is at work on an open that shows the popup early", () => {
        /** Shows the popup at once and settles, with `setOpen(open)`, when `load` does. */
        async function opening(dismissed?: Only) {
          const load = deferred();
          const only = vi.fn<Only>(async (next, details, setOpen) => {
            if (!next)
              return dismissed === undefined ? setOpen(false) : dismissed(next, details, setOpen);
            setOpen(true);
            await load.promise;
            setOpen(true);
          });
          const view = render(<Harness mode="controlled" onlyAction={only} />);
          await act(async () => trigger().click());
          await flushTasks(3);
          expect(isOpen()).toBe(true);
          return { only, load, view };
        }

        it("hidden at once, told when that has settled, and never shown again", async () => {
          const { only, load } = await opening();
          const open = spyOpen();
          await act(async () => dismiss());
          await flushTasks(3);
          expect(isOpen()).toBe(false);
          expect(trigger()).not.toHaveAttribute("data-open");
          expect(calls(only)).toEqual([[true, "activate"]]);
          await act(async () => load.resolve());
          await flushTasks(3);
          expect(calls(only)).toEqual([
            [true, "activate"],
            [false, "dismiss"],
          ]);
          expect(committed()).toBe("false");
          expect(isOpen()).toBe(false);
          expect(open).not.toHaveBeenCalled();
        });

        it("opened again meanwhile: the dismissal is not told, the open is asked again", async () => {
          const { only, load } = await opening();
          await act(async () => dismiss());
          await flushTasks(3);
          await act(async () => trigger().click());
          await flushTasks(3);
          expect(isOpen()).toBe(true);
          const close = spyClose();
          await act(async () => load.resolve());
          await flushTasks(3);
          expect(calls(only)).toEqual([
            [true, "activate"],
            [true, "activate"],
          ]);
          expect(isOpen()).toBe(true);
          expect(close).not.toHaveBeenCalled();
        });

        it("details.reject() at its turn shows it again then", async () => {
          const { load } = await opening((_next, details) => details.reject());
          await act(async () => dismiss());
          await flushTasks(3);
          expect(isOpen()).toBe(false);
          await act(async () => load.resolve());
          await flushTasks(4);
          expect(isOpen()).toBe(true);
        });

        it("a Root that is unmounted meanwhile is told all the same, once", async () => {
          const { only, load, view } = await opening();
          await act(async () => dismiss());
          view.unmount();
          await act(async () => load.resolve());
          await flushTasks(3);
          expect(calls(only)).toEqual([
            [true, "activate"],
            [false, "dismiss"],
          ]);
        });
      });

    it("the parent's own close and open while a dismissal is unanswered: shown, and the late answer changes nothing", async () => {
      const save = deferred();
      let set!: SetOpen;
      await shown(() => save.promise, {
        outsideUrgent: (setOpen: SetOpen) => void (set = setOpen),
      });
      await act(async () => dismiss());
      await flushTasks(3);
      await act(async () => set(false));
      await flushTasks(2);
      expect(content()).toBeNull();
      await act(async () => set(true));
      await flushTasks(3);
      expect(isOpen()).toBe(true);
      expect(trigger()).toHaveAttribute("data-open", "");
      await act(async () => save.resolve());
      await flushTasks(3);
      expect(isOpen()).toBe(true);
    });

    for (const mode of ["controlled", "uncontrolled"] as const)
      for (const outcome of ["closes", "keeps `open`", "fails"] as const)
        it(`a dismissal during a part's awaited close calls nothing: hidden, the close that runs decides [${mode}, ${outcome}]`, async () => {
          const user = setupUser();
          const probe = errorProbe();
          const save = deferred();
          const only = vi.fn<Only>(async (next, _details, setOpen) => {
            await save.promise;
            if (outcome === "closes") setOpen(next);
          });
          const log = vi.fn<(entry: EventLogEntry) => void>();
          if (mode === "controlled") await shown(only, { errors: probe, log });
          else {
            render(
              <Harness
                mode="uncontrolled"
                initialOpen
                action={(next, details) => only(next, details, () => {})}
                errors={probe}
                log={log}
              />,
            );
            await flushTasks(2);
          }
          const open = spyOpen();
          await partCloses[0].close(user);
          expect(isOpen()).toBe(true);
          log.mockClear();
          await act(async () => dismiss());
          await flushTasks(3);
          expect(isOpen()).toBe(false);
          expect(calls(only)).toEqual([[false, "activate"]]);
          expect(log.mock.calls.map(([e]) => [e.kind, e.value, e.reason])).toEqual([
            ["fact", false, "dismiss"],
          ]);
          const error = new Error("not saved");
          await act(async () => (outcome === "fails" ? save.reject(error) : save.resolve()));
          await flushTasks(3);
          // Uncontrolled, the dismissal is the state already; nobody keeps `open`.
          const back = mode === "controlled" && outcome !== "closes";
          expect(isOpen()).toBe(back);
          expect(open).toHaveBeenCalledTimes(back ? 1 : 0);
          expect(only).toHaveBeenCalledTimes(1);
          expectReported(probe, ...(outcome === "fails" ? [error] : []));
          expectNotPending(trigger());
        });

    it("a dismissal after the parent opened it again itself is told when the first close has settled; hidden at once", async () => {
      const user = setupUser();
      const rest = deferred();
      let set!: SetOpen;
      const only = vi.fn<Only>(async (next, _details, setOpen) => {
        set = setOpen;
        await Promise.resolve();
        setOpen(next);
        await rest.promise;
      });
      await shown(only);
      await partCloses[0].close(user);
      await flushTasks(3);
      expect(isOpen()).toBe(false);
      await act(async () => set(true));
      await flushTasks(3);
      expect(isOpen()).toBe(true);
      only.mockImplementation((next, _details, setOpen) => setOpen(next));
      await act(async () => dismiss());
      await flushTasks(3);
      expect(isOpen()).toBe(false);
      expect(calls(only)).toEqual([[false, "activate"]]);
      const open = spyOpen();
      await act(async () => rest.resolve());
      await flushTasks(3);
      expect(calls(only)).toEqual([
        [false, "activate"],
        [false, "dismiss"],
      ]);
      expect(committed()).toBe("false");
      expect(isOpen()).toBe(false);
      expect(open).not.toHaveBeenCalled();
    });

    it("a re-open is told after the close that still runs; the popup stays shown meanwhile", async () => {
      const user = setupUser();
      const save = deferred();
      let closes = 0;
      const only = vi.fn<Only>(async (next, _details, setOpen) => {
        if (!next && closes++ === 0) await save.promise;
        await Promise.resolve();
        setOpen(next);
      });
      await shown(only);
      await partCloses[0].close(user);
      await act(async () => dismiss());
      await flushTasks(3);
      await act(async () => trigger().click());
      await flushTasks(3);
      expect(calls(only)).toEqual([[false, "activate"]]);
      expect(isOpen()).toBe(true);
      expect(trigger()).toHaveAttribute("data-open", "");
      const close = spyClose();
      await act(async () => save.resolve());
      await flushTasks(3);
      // The first close set `open={false}`; the user's open is newer.
      expect(close).not.toHaveBeenCalled();
      expect(isOpen()).toBe(true);
      expect(committed()).toBe("true");
      await act(async () => dismiss());
      await flushTasks(3);
      expect(isOpen()).toBe(false);
      expect(calls(only)).toEqual([
        [false, "activate"],
        [true, "activate"],
        [false, "dismiss"],
      ]);
    });

    describe("a part's close while the call that opened the popup still runs", () => {
      /** The parent shows the popup, and its action goes on. */
      async function opened(close?: () => Promise<void>) {
        const user = setupUser();
        const rest = deferred();
        const only = vi.fn<Only>(async (next, _details, setOpen) => {
          if (!next) await close?.();
          await Promise.resolve();
          setOpen(next);
          if (next) await rest.promise;
        });
        render(<Harness mode="controlled" onlyAction={only} />);
        await act(async () => trigger().click());
        await flushTasks(3);
        expect(isOpen()).toBe(true);
        await partCloses[0].close(user);
        await flushTasks(3);
        // It is hidden now, and the action hears it at its turn (conventions 2.5, 3.9.1).
        expect(isOpen()).toBe(false);
        expect(trigger()).not.toHaveAttribute("data-open");
        expectPending(trigger());
        expect(calls(only)).toEqual([[true, "activate"]]);
        return { rest, only };
      }

      it("hides it at once and is told after that call", async () => {
        const save = deferred();
        const { rest, only } = await opened(() => save.promise);
        await act(async () => rest.resolve());
        await flushTasks(3);
        expect(calls(only)).toEqual([
          [true, "activate"],
          [false, "activate"],
        ]);
        expect(isOpen()).toBe(false);
        await act(async () => save.resolve());
        await flushTasks(3);
        expect(isOpen()).toBe(false);
        expect(committed()).toBe("false");
        expectNotPending(trigger());
      });

      it("fails: the popup is shown again", async () => {
        vi.stubGlobal("reportError", vi.fn());
        const save = deferred();
        const { rest } = await opened(() => save.promise);
        await act(async () => rest.resolve());
        await act(async () => save.reject(new Error("not closed")));
        await flushTasks(3);
        expect(isOpen()).toBe(true);
        expect(trigger()).toHaveAttribute("data-open", "");
        expect(committed()).toBe("true");
      });

      it("is taken back by a re-open: shown again, and nothing is called", async () => {
        const { rest, only } = await opened();
        await act(async () => trigger().click());
        await flushTasks(3);
        expect(isOpen()).toBe(true);
        await act(async () => rest.resolve());
        await flushTasks(3);
        expect(calls(only)).toEqual([[true, "activate"]]);
        expect(isOpen()).toBe(true);
        expectNotPending(trigger());
      });
    });

    it("its own useOptimistic state may be set for a dismissal, as for a request", async () => {
      const errors = vi.spyOn(console, "error");
      const save = deferred();
      let mark!: (value: string) => void;
      function Mark(): ReactNode {
        const [state, setState] = useOptimistic("idle");
        mark = setState;
        return <output data-testid="mark">{state}</output>;
      }
      const only: Only = async (next, _details, setOpen) => {
        mark("saving");
        await save.promise;
        setOpen(next);
      };
      await shown(only, { outside: () => <Mark /> });
      await act(async () => dismiss());
      await act(async () => save.resolve());
      await flushTasks(3);
      expect(isOpen()).toBe(false);
      expect(errors).not.toHaveBeenCalled();
    });

    it("uncontrolled: told the dismissal; a rejected promise is reported and changes nothing", async () => {
      const probe = errorProbe();
      const error = new Error("not remembered");
      const only = vi.fn<OpenChangeFn<D>>(async () => {
        throw error;
      });
      render(
        <Harness
          mode="uncontrolled"
          initialOpen
          factAdoption="omit"
          action={only}
          errors={probe}
        />,
      );
      await flushTasks(2);
      await act(async () => dismiss());
      await flushTasks(3);
      expect(isOpen()).toBe(false);
      expect(only.mock.calls.map(([next, d]) => [next, d.reason])).toEqual([[false, "dismiss"]]);
      expectReported(probe, error);
    });

    it("a script's open and close: 'platform' and 'dismiss', one entry each in the event log", async () => {
      const only = adopts();
      const log = vi.fn<(entry: EventLogEntry) => void>();
      render(<Harness mode="controlled" onlyAction={only} log={log} />);
      await act(async () => config.foreignOpens.byScript[0].open());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      await act(async () => dismiss());
      await flushTasks(3);
      expect(isOpen()).toBe(false);
      expect(calls(only)).toEqual([
        [true, "platform"],
        [false, "dismiss"],
      ]);
      expect(log.mock.calls.map(([e]) => [e.kind, e.value, e.reason])).toEqual([
        ["request", true, "platform"],
        ["fact", false, "dismiss"],
      ]);
    });
  });

  describe(`${config.name} open state: onOpenChange alone (#329)`, () => {
    /** Hydrates a popup that a click opened before; returns the spy on the library's hide. */
    async function hydrateOpened(ui: ReactNode): Promise<MockInstance> {
      let close!: MockInstance;
      await hydrateFromServer(ui, {
        mutate: async (container) => {
          await config.openBeforeHydration(
            container.querySelector<HTMLElement>("[data-testid=popup]")!,
          );
          close = spyClose();
        },
        inAct: true,
        flush: null,
      });
      await flushTasks(3);
      return close;
    }

    for (const strict of [false, true])
      it(`a popup found open at hydration is told once, and stays when adopted${strict ? " (StrictMode)" : ""}`, async () => {
        silenceErrors();
        const fact = vi.fn<OpenChangeFn<D>>();
        const ui = <Harness mode="handler-only" fact={fact} />;
        const close = await hydrateOpened(strict ? <StrictMode>{ui}</StrictMode> : ui);
        expect(fact.mock.calls.map(([next, d]) => [next, d.reason, d.event])).toEqual([
          [true, "platform", undefined],
        ]);
        // Never hidden in between.
        expect(close).not.toHaveBeenCalled();
        expect(isOpen()).toBe(true);
        expect(content()).toBeInTheDocument();
      });

    // #329: a handler that returns a promise is still answering (conventions 3.9.4).
    type OnlyHandler = (next: boolean, details: D, setOpen: SetOpen) => unknown;
    const dismissal = { name: "a dismissal", reason: "dismiss", close: async () => dismiss() };
    const closes = [
      dismissal,
      ...partCloses.map(({ name, close }) => ({
        name,
        reason: "activate",
        close: () => close(setupUser()),
      })),
    ];
    for (const { name, reason, close } of closes)
      for (const adoption of ["setOpen", "startTransition"] as const)
        it(`async (open) => { await save(); ${adoption} }: closed from the event on, never shown again [${name}]`, async () => {
          const save = deferred();
          const only = vi.fn<OnlyHandler>(async (next, _details, setOpen) => {
            await save.promise;
            if (adoption === "setOpen") setOpen(next);
            else startTransition(() => setOpen(next));
          });
          render(<Harness mode="controlled" initialOpen onlyHandler={only} />);
          await flushTasks(2);
          expect(isOpen()).toBe(true);
          const open = spyOpen();
          const node = content();
          await act(async () => close());
          await flushTasks(3);
          expect(committed()).toBe("true");
          expect(isOpen()).toBe(false);
          expect(content()).toBe(node);
          // Awaited, but still a handler: nothing is pending and nothing is counted (2.3.1).
          expectNotPending(trigger());
          expect(isActionPending()).toBe(path === "event");
          await act(async () => save.resolve());
          await flushTasks(3);
          expect(committed()).toBe("false");
          expect(isOpen()).toBe(false);
          expect(content()).toBeNull();
          expect(open).not.toHaveBeenCalled();
          expect(calls(only)).toEqual([[false, reason]]);
        });

    for (const outcome of ["keeps `open`", "fails"] as const)
      it(`an async parent that ${outcome}: shown again once it has answered; a failure goes to reportError`, async () => {
        const reportError = vi.fn();
        vi.stubGlobal("reportError", reportError);
        const probe = errorProbe();
        const save = deferred();
        render(
          <Harness mode="controlled" initialOpen onlyHandler={() => save.promise} errors={probe} />,
        );
        await flushTasks(2);
        const node = content();
        await act(async () => dismiss());
        await flushTasks(3);
        expect(isOpen()).toBe(false);
        const error = new Error("not saved");
        await act(async () => (outcome === "fails" ? save.reject(error) : save.resolve()));
        await flushTasks(3);
        expect(isOpen()).toBe(true);
        expect(content()).toBe(node);
        expect(reportError.mock.calls).toEqual(outcome === "fails" ? [[error]] : []);
        expectReported(probe);
      });

    it("with openChangeAction as well, the handler's promise is waited for", async () => {
      const save = deferred();
      const open = spyOpen();
      render(
        <Harness
          mode="controlled"
          initialOpen
          action={() => {}}
          fact={() => save.promise}
          refuseClose
        />,
      );
      await flushTasks(2);
      open.mockClear();
      await act(async () => dismiss());
      await flushTasks(3);
      expect(isOpen()).toBe(false);
      await act(async () => save.resolve());
      await flushTasks(3);
      expect(open).toHaveBeenCalledTimes(1);
    });

    it("a parent that refuses it: the popup is hidden, and nothing more is told", async () => {
      silenceErrors();
      const fact = vi.fn<OpenChangeFn<D>>();
      const close = await hydrateOpened(<Harness mode="handler-only" fact={fact} refuseOpen />);
      expect(close).toHaveBeenCalledTimes(1);
      expect(isOpen()).toBe(false);
      expect(fact).toHaveBeenCalledTimes(1);
    });

    it("two closes in one task are told once", async () => {
      const fact = vi.fn<OpenChangeFn<D>>();
      render(<Harness mode="handler-only" initialOpen fact={fact} refuseClose />);
      await flushTasks(2);
      // Both clicks reach the part before the events of the hide and before a commit.
      await act(async () => {
        await Promise.all([partCloses[0].close(setupUser()), partCloses[0].close(setupUser())]);
      });
      await flushTasks(3);
      expect(fact.mock.calls.filter(([next]) => !next)).toHaveLength(1);
      expect(isOpen()).toBe(true);
    });

    if (config.triggerToggles)
      it("a click while the content of the open is still loading takes the open back", async () => {
        const user = setupUser();
        const fact = vi.fn<OpenChangeFn<D>>();
        const { Suspender, resolve } = createSuspender();
        let value = "x";
        const Loading = () => <Suspender value={value} />;
        const reload = () => (value += "y");
        const open = spyOpen();
        render(<Harness mode="handler-only" fact={fact} suspense content={<Loading />} />);
        // Also after an open that was shown and closed.
        resolve("x");
        await user.click(trigger());
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        await act(async () => dismiss());
        await flushTasks(2);
        for (const how of ["two clicks", "three clicks in one task"]) {
          fact.mockClear();
          open.mockClear();
          reload();
          await user.click(trigger());
          await flushTasks(2);
          expect(isOpen(), how).toBe(false);
          expectPending(trigger());
          if (how === "two clicks") await user.click(trigger());
          else {
            await act(async () => {
              for (let i = 0; i < 3; i++) trigger().click();
            });
          }
          await flushTasks(2);
          expect(
            fact.mock.calls.map(([next]) => next),
            how,
          ).toEqual(how === "two clicks" ? [true, false] : [true, false, true, false]);
          expect(fact).toHaveBeenLastCalledWith(
            false,
            expect.objectContaining({ reason: "activate" }),
          );
          expect(committed()).toBe("false");
        }
        await act(async () => resolve(value));
        await flushTasks(2);
        expect(open).not.toHaveBeenCalled();
        expect(popup()).toBeInTheDocument();
      });
  });
}
