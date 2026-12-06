// Shared rows of the request handler `onOpenChangeRequest` (#282, design/overlay-open-state.md
// 3.9.17, its call table is the row list), run for every overlay through
// `describeOverlayOpenState` (overlay-open-state-suite.tsx): it observes each request the Root
// takes up, where it is made and before the action, with the action's details without `reject`;
// it never selects the awaited path (the zero-wait rows), is not told the outcome and cannot
// refuse; it is not called for a fact, a dropped open or a no-op; it selects library mode.
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import { describe, expect, it, vi } from "vitest";
import type { Rejectable } from "../internal/types.js";
import {
  deferred,
  expectNotPending,
  flushTasks,
  hydrateFromServer,
  renderBoth,
  setupUser,
  silenceErrors,
} from "./helpers.js";
import type { Deferred } from "./helpers.js";
import { Unrelated } from "./overlay-open-state-suite.js";
import type {
  OpenChangeFn,
  OverlayDetailsLike,
  OverlayOpenStateConfig,
  OverlaySuiteHarnessProps,
  User,
} from "./overlay-open-state-suite.js";

export function describeOpenChangeRequest<D extends OverlayDetailsLike>(
  config: OverlayOpenStateConfig<D>,
): void {
  const { Harness, isOpen, dismiss, partCloses } = config;
  const partName = (part: (typeof partCloses)[number]) =>
    partCloses.length > 1 ? ` [${part.name}]` : "";
  const hasReturnValue = config.detailsKeys.includes("returnValue");
  type Fn = OpenChangeFn<D>;

  const trigger = () => screen.getByTestId("trigger");
  const content = () => screen.queryByTestId("content");
  const busy = () => screen.getByTestId("unrelated");
  const anyPending = () => document.querySelector("[data-pending]");
  const returnValueOf = (details: D) =>
    (details as unknown as { returnValue?: unknown }).returnValue;
  /** `"reject" in details`, read now (an action's details get it from `callAction`). */
  const hasReject = (details: D) => "reject" in (details as object);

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

  describe(`${config.name} open state: onOpenChangeRequest observes requests (#282)`, () => {
    describe("uncontrolled, no action", () => {
      it("a Trigger open is observed once: (true, 'activate', the click), without reject", async () => {
        const user = setupUser();
        const request = vi.fn<Fn>();
        render(<Harness mode="urgent" request={request} />);
        await user.click(trigger());
        expect(request).toHaveBeenCalledTimes(1);
        const [next, details] = request.mock.calls[0]!;
        expect(next).toBe(true);
        expect(details.reason).toBe("activate");
        expect(details.event?.type).toBe("click");
        expect(hasReject(details)).toBe(false);
        // The action's details type and fields (conventions 2.2: `event` is virtual).
        expect(Object.keys(details).sort()).toEqual(config.detailsKeys);
        if (hasReturnValue) expect(returnValueOf(details)).toBeUndefined();
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        expect(request).toHaveBeenCalledTimes(1);
      });

      for (const part of partCloses)
        it(`a part close is observed once: (false, 'activate', the click)${partName(part)}`, async () => {
          const user = setupUser();
          const request = vi.fn<Fn>();
          render(<Harness mode="urgent" request={request} />);
          await openThroughTrigger(user);
          request.mockClear();
          await part.close(user);
          expect(request).toHaveBeenCalledTimes(1);
          const [next, details] = request.mock.calls[0]!;
          expect(next).toBe(false);
          expect(details.reason).toBe("activate");
          expect(details.event?.type).toBe("click");
          expect(hasReject(details)).toBe(false);
          if (hasReturnValue) expect(returnValueOf(details)).toBe(part.closeArgs[0]);
          await flushTasks(2);
          expect(isOpen()).toBe(false);
          // The library's own close echoes back as no second request.
          expect(request).toHaveBeenCalledTimes(1);
        });

      it("a dismissal is a fact: onOpenChange only", async () => {
        const user = setupUser();
        const request = vi.fn<Fn>();
        const fact = vi.fn<Fn>();
        render(<Harness mode="urgent" request={request} fact={fact} />);
        await openThroughTrigger(user);
        request.mockClear();
        await act(async () => dismiss());
        await flushTasks(2);
        expect(isOpen()).toBe(false);
        expect(fact).toHaveBeenCalledTimes(1);
        expect(request).not.toHaveBeenCalled();
      });

      it("a disabled Trigger requests nothing", async () => {
        const user = setupUser();
        const request = vi.fn<Fn>();
        render(<Harness mode="urgent" request={request} trigger={{ disabled: true }} />);
        await user.click(trigger());
        await flushTasks(2);
        expect(request).not.toHaveBeenCalled();
        expect(isOpen()).toBe(false);
      });

      it("a throw goes to reportError and the request goes on", async () => {
        const user = setupUser();
        const reportError = vi.fn();
        vi.stubGlobal("reportError", reportError);
        const err = new Error("logger bug");
        render(
          <Harness
            mode="urgent"
            request={() => {
              throw err;
            }}
          />,
        );
        await user.click(trigger());
        await flushTasks(2);
        expect(reportError).toHaveBeenCalledExactlyOnceWith(err);
        expect(isOpen()).toBe(true);
      });

      it("a returned promise that rejects goes to reportError, nothing waits for it", async () => {
        const user = setupUser();
        const reportError = vi.fn();
        vi.stubGlobal("reportError", reportError);
        const d = deferred();
        render(<Harness mode="urgent" request={() => d.promise} />);
        await user.click(trigger());
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        expectNotPending(trigger());
        const err = new Error("log failed");
        await act(async () => d.reject(err));
        expect(reportError).toHaveBeenCalledExactlyOnceWith(err);
        expect(isOpen()).toBe(true);
      });
    });

    describe("mode (3.9.11, 3.9.13)", () => {
      it("onOpenChangeRequest alone selects library mode: content mounts on open, not before", async () => {
        const user = setupUser();
        const request = vi.fn<Fn>();
        render(<Harness mode="request-only" request={request} />);
        await flushTasks(1);
        // JS-free mode keeps the content mounted while closed.
        expect(content()).toBeNull();
        await openThroughTrigger(user);
        expect(content()).toBeInTheDocument();
        expect(request).toHaveBeenCalledTimes(1);
      });

      it("`open` with onOpenChangeRequest and no onOpenChange still warns", async () => {
        const errors = silenceErrors();
        render(<Harness mode="controlled" factAdoption="omit" request={() => {}} />);
        await flushTasks(1);
        expect(
          errors.mock.calls.filter(([m]) => String(m).includes("without `onOpenChange`")),
        ).toHaveLength(1);
      });
    });

    // The point of the handler (F5 of dogfood run 10): logging needs no action, so nothing waits.
    describe("not held by an unrelated pending action", () => {
      for (const part of partCloses)
        it(`zero wait: with only onOpenChangeRequest, the open and the close land before the unrelated action settles${partName(part)}`, async () => {
          const user = setupUser();
          const request = vi.fn<Fn>();
          const unrelated = await renderBusy(user, { mode: "request-only", request });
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
          expect(request.mock.calls.map(([next]) => next)).toEqual([true, false]);
          await act(async () => unrelated.resolve());
          expect(isOpen()).toBe(false);
        });

      it("with an action: the handler is called in the click, before the action; the change still waits", async () => {
        const user = setupUser();
        const order: string[] = [];
        const request = vi.fn<Fn>(() => void order.push("request"));
        const action = vi.fn<Fn>(() => void order.push("action"));
        const unrelated = await renderBusy(user, { mode: "uncontrolled", action, request });
        await user.click(trigger());
        expect(request).toHaveBeenCalledTimes(1);
        await flushTasks(2);
        expect(order).toEqual(["request", "action"]);
        // The handler did not wait; the change does, as it does without the handler.
        expect(isOpen()).toBe(false);
        expect(trigger()).toHaveAttribute("data-open", "");
        await act(async () => unrelated.resolve());
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        expect(request).toHaveBeenCalledTimes(1);
      });

      // Conventions decision 11, 3.9.17: the handler runs outside any transition, so the
      // consumer's own `setState` in it is urgent and not held by the unrelated action either.
      for (const mode of ["request-only", "uncontrolled"] as const)
        it(`a setState in the handler renders before the unrelated action settles (${mode})`, async () => {
          const user = setupUser();
          const unrelated = deferred();
          const setters: { count?: Dispatch<SetStateAction<number>> } = {};
          function Count() {
            const [count, setCount] = useState(0);
            setters.count = setCount;
            return <output data-testid="count">{count}</output>;
          }
          render(
            <Harness
              mode={mode}
              action={mode === "uncontrolled" ? () => {} : undefined}
              request={() => setters.count?.((c) => c + 1)}
              outside={() => (
                <>
                  <Unrelated until={unrelated.promise} />
                  <Count />
                </>
              )}
            />,
          );
          await user.click(busy());
          expect(busy()).toHaveAttribute("data-busy", "");
          await user.click(trigger());
          await flushTasks(2);
          expect(busy()).toHaveAttribute("data-busy", "");
          expect(screen.getByTestId("count")).toHaveTextContent("1");
          await act(async () => unrelated.resolve());
          await flushTasks(2);
          expect(screen.getByTestId("count")).toHaveTextContent("1");
        });
    });

    renderBoth("with an action", (mode) => {
      it("the handler, then the action: same next, reason and event; only the action's details have reject", async () => {
        const user = setupUser();
        const order: string[] = [];
        const request = vi.fn<Fn>(() => void order.push("request"));
        const action = vi.fn<Fn>(() => void order.push("action"));
        render(<Harness mode={mode} action={action} request={request} />);
        await user.click(trigger());
        await flushTasks(2);
        expect(order).toEqual(["request", "action"]);
        const [requestNext, requestDetails] = request.mock.calls[0]!;
        const [actionNext, actionDetails] = action.mock.calls[0]!;
        expect(requestNext).toBe(true);
        expect(actionNext).toBe(true);
        expect(requestDetails.reason).toBe(actionDetails.reason);
        expect(requestDetails.event).toBe(actionDetails.event);
        expect(Object.keys(requestDetails).sort()).toEqual(Object.keys(actionDetails).sort());
        // Read after the action ran: the handler's details never get the action's `reject`.
        expect(hasReject(actionDetails)).toBe(true);
        expect(hasReject(requestDetails)).toBe(false);
        expect((requestDetails as Partial<Rejectable>).reject).toBeUndefined();
        expect(isOpen()).toBe(true);
      });

      it("a request the action refuses with details.reject() was still observed, once", async () => {
        const user = setupUser();
        const request = vi.fn<Fn>();
        render(
          <Harness
            mode={mode}
            request={request}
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
        expect(request).toHaveBeenCalledTimes(1);
        expect(request.mock.calls[0]![0]).toBe(true);
      });

      it("a request whose action rejects was still observed, once", async () => {
        const user = setupUser();
        silenceErrors();
        const request = vi.fn<Fn>();
        const caught = vi.fn();
        render(
          <Harness
            mode={mode}
            request={request}
            boundary={caught}
            action={async () => {
              throw new Error("nope");
            }}
          />,
        );
        await user.click(trigger());
        await flushTasks(2);
        expect(caught).toHaveBeenCalledTimes(1);
        expect(request).toHaveBeenCalledTimes(1);
      });

      if (!config.triggerToggles)
        it("a Trigger click while optimistically open is a no-op: not observed again", async () => {
          const user = setupUser();
          const request = vi.fn<Fn>();
          const d = deferred();
          render(<Harness mode={mode} request={request} action={() => d.promise} />);
          await user.click(trigger());
          await user.click(trigger());
          expect(request).toHaveBeenCalledTimes(1);
          await act(async () => d.resolve());
          await flushTasks(2);
        });
    });

    it("a controlled parent that does not adopt: the open was still observed, once", async () => {
      const user = setupUser();
      const request = vi.fn<Fn>();
      render(<Harness mode="controlled" request={request} action={() => {}} refuseOpen />);
      await user.click(trigger());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(request).toHaveBeenCalledTimes(1);
    });

    // Conventions 3.9.14: a controlled Root with no `openChangeAction`.
    describe("controlled, no action (3.9.14)", () => {
      for (const part of partCloses)
        it(`a part's close: onOpenChangeRequest(false), then onOpenChange(false, 'activate') with the same event; not held${partName(part)}`, async () => {
          const user = setupUser();
          const order: string[] = [];
          // Whether the popup was still shown when the handler ran: asked before the library hides.
          const shownAtRequest: boolean[] = [];
          const request = vi.fn<Fn>(() => {
            shownAtRequest.push(isOpen());
            order.push("request");
          });
          const fact = vi.fn<Fn>(() => void order.push("fact"));
          const unrelated = deferred();
          render(
            <Harness
              mode="handler-only"
              request={request}
              fact={fact}
              outside={() => <Unrelated until={unrelated.promise} />}
              outsideUrgent={(setOpen) => (
                <button type="button" data-testid="app-open" onClick={() => setOpen(true)}>
                  Open
                </button>
              )}
            />,
          );
          await user.click(busy());
          await user.click(screen.getByTestId("app-open"));
          await flushTasks(2);
          expect(isOpen()).toBe(true);
          // The app's own open is no request.
          expect(request).not.toHaveBeenCalled();
          await part.close(user);
          // Asked in the event, before the library hides.
          expect(request).toHaveBeenCalledTimes(1);
          expect(shownAtRequest).toEqual([true]);
          expect(isOpen()).toBe(false);
          await flushTasks(2);
          expect(order).toEqual(["request", "fact"]);
          const [requestNext, requestDetails] = request.mock.calls[0]!;
          const [factNext, factDetails] = fact.mock.calls[0]!;
          expect(requestNext).toBe(false);
          expect(factNext).toBe(false);
          expect(requestDetails.reason).toBe("activate");
          expect(factDetails.reason).toBe("activate");
          expect(requestDetails.event).toBeDefined();
          expect(requestDetails.event).toBe(factDetails.event);
          if (hasReturnValue) expect(returnValueOf(requestDetails)).toBe(part.closeArgs[0]);
          expect(hasReject(requestDetails)).toBe(false);
          expect(busy()).toHaveAttribute("data-busy", "");
          expect(anyPending()).toBeNull();
          await act(async () => unrelated.resolve());
        });

      it("an open is dropped: not observed, and the development warning still fires", async () => {
        const user = setupUser();
        const errors = silenceErrors();
        const request = vi.fn<Fn>();
        render(<Harness mode="handler-only" request={request} fact={() => {}} />);
        await user.click(trigger());
        await flushTasks(2);
        expect(isOpen()).toBe(false);
        expect(request).not.toHaveBeenCalled();
        expect(
          errors.mock.calls.filter(([m]) => String(m).includes("an open was requested")),
        ).toHaveLength(1);
      });
    });

    describe("platform path", () => {
      async function hydrate(ui: ReactNode, beforeHydrate?: () => void) {
        await hydrateFromServer(ui, {
          mutate: async (container) => {
            await config.openBeforeHydration(
              container.querySelector<HTMLElement>("[data-testid=popup]")!,
            );
            beforeHydrate?.();
          },
          inAct: true,
          flush: null,
        });
      }

      it("a popup found open at hydration: (true, 'platform', no event), before the action", async () => {
        silenceErrors();
        const order: string[] = [];
        const request = vi.fn<Fn>(() => void order.push("request"));
        const action = vi.fn<Fn>(() => void order.push("action"));
        await hydrate(<Harness mode="uncontrolled" action={action} request={request} />);
        await flushTasks(2);
        expect(order).toEqual(["request", "action"]);
        const [next, details] = request.mock.calls[0]!;
        expect(next).toBe(true);
        expect(details.reason).toBe("platform");
        expect(details.event).toBeUndefined();
        expect(isOpen()).toBe(true);
      });

      it("with onOpenChangeRequest alone: observed, and the popup stays open", async () => {
        silenceErrors();
        const request = vi.fn<Fn>();
        await hydrate(<Harness mode="request-only" request={request} />);
        await flushTasks(2);
        expect(request).toHaveBeenCalledTimes(1);
        expect(request.mock.calls[0]![1].reason).toBe("platform");
        expect(isOpen()).toBe(true);
        expect(content()).toBeInTheDocument();
      });
    });
  });
}
