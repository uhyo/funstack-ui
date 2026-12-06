// Shared rows for an overlay's Close part with an `action` (Dialog.Close, Popover.Close): the part
// runs its action, then the library closes the popup. By default (`whilePending="ignore"`) a
// second activation meanwhile is ignored (Button's re-entry rules, design/components/button.md
// 16.4); with `whilePending="run"` it runs again and the Overlap / Superseded rejection rows apply
// (#146, conventions 2.5.1, button.md 18.5 D7 / P5). Without `action` the part is pending until
// the Root's close commits, without aria-disabled (#183, conventions 4.3). The rows are the same
// for every Close part (Dialog, Popover, Drawer, AlertDialog's Action and Cancel); what differs is the native close
// (`close(value)` / `hidePopover()`), the part's value (Dialog's `returnValue`) and how a JS-free
// popup is opened. Component-specific rows (Dialog's forms and `returnValue` leaks, Popover's
// native invoker without `action`) stay in the components' files.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ComponentPropsWithRef, ComponentType, ReactElement, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { MockInstance } from "vitest";
import type { ActionDetails, Rejectable, WhilePending } from "../internal/types.js";
import {
  deferred,
  ErrorCatcher,
  expectNotPending,
  expectPending,
  flushTasks,
  hydrateFromServer,
  recordClicks,
  renderBoth,
  setupUser,
  silenceErrors,
} from "./helpers.js";
import type {
  OpenChangeFn,
  OverlayDetailsLike,
  OverlaySuiteHarnessProps,
} from "./overlay-open-state-suite.js";

/** The props the suite renders the Close part with. */
export interface ClosePartProps {
  readonly "data-testid": string;
  readonly action?: (details: ActionDetails & Rejectable) => unknown;
  readonly whilePending?: WhilePending;
  readonly disabled?: boolean;
  readonly render?: ReactElement<ComponentPropsWithRef<"button">>;
  readonly children?: ReactNode;
}

export interface OverlayClosePartConfig<D extends OverlayDetailsLike> {
  /** The describe block's name (`"Dialog"`). */
  readonly name: string;
  readonly Harness: ComponentType<OverlaySuiteHarnessProps<D>>;
  /** Whether the popup is shown. */
  readonly isOpen: () => boolean;
  /** The Close part (Dialog's with `value`). */
  readonly Close: ComponentType<ClosePartProps>;
  /** Spies on the native close the library calls (`close`, `hidePopover`). */
  readonly spyClose: () => MockInstance;
  /** The arguments of that call (Dialog: the part's value). */
  readonly closeArgs: readonly unknown[];
  /**
   * The part's value, reported as `returnValue` in its action's details and in the Root's
   * `openChangeAction` details (Dialog); `undefined` where the component has none.
   */
  readonly value?: string;
  /** The platform closes the popup (Escape, light dismiss). Called inside `act`. */
  readonly dismiss: () => void;
  /** Opens the JS-free (no open-state props) popup natively, as its Trigger would. */
  readonly openStatic: () => Promise<void>;
}

type User = ReturnType<typeof setupUser>;

export function describeOverlayClosePart<D extends OverlayDetailsLike>(
  config: OverlayClosePartConfig<D>,
): void {
  const { Harness, isOpen, Close, spyClose } = config;
  type Action = OpenChangeFn<D>;
  const part = () => screen.getByTestId("part");
  const trigger = () => screen.getByTestId("trigger");
  const returnValueOf = (details: unknown) => (details as { returnValue?: unknown }).returnValue;

  async function openThroughTrigger(user: User) {
    await user.click(trigger());
    await flushTasks(2);
    expect(isOpen()).toBe(true);
  }

  /** A Close part with `action`, as the popup's whole content. */
  const withClose = (props: Omit<ClosePartProps, "data-testid">): ReactNode => (
    <Close data-testid="part" {...props}>
      Done
    </Close>
  );

  describe(`${config.name} Close part (shared overlay suite)`, () => {
    renderBoth("library mode", (mode) => {
      it("the click is cancelled, data-pending while it runs, then the library closes", async () => {
        const user = setupUser();
        const action = vi.fn<Action>();
        const work = deferred();
        const closeAction = vi.fn<NonNullable<ClosePartProps["action"]>>(() => work.promise);
        render(
          <Harness mode={mode} action={action} content={withClose({ action: closeAction })} />,
        );
        await openThroughTrigger(user);
        const close = spyClose();
        const button = part();
        await user.click(button);
        expect(closeAction).toHaveBeenCalledTimes(1);
        const details = closeAction.mock.calls[0]![0];
        // The native close command was cancelled: the library closes after the action.
        expect(details.event!.defaultPrevented).toBe(true);
        if (config.value !== undefined) expect(returnValueOf(details)).toBe(config.value);
        expectPending(button);
        // The Root's pending is for `openChangeAction` only.
        expectNotPending(trigger());
        expect(isOpen()).toBe(true);
        expect(close).not.toHaveBeenCalled();
        expect(action).toHaveBeenCalledTimes(1);
        await act(async () => work.resolve());
        await flushTasks(2);
        expect(close).toHaveBeenCalledTimes(1);
        expect(close).toHaveBeenCalledWith(...config.closeArgs);
        expect(isOpen()).toBe(false);
        expectNotPending(button);
        expect(action).toHaveBeenCalledTimes(2);
        const [next, notify] = action.mock.calls[1]!;
        expect(next).toBe(false);
        expect(notify.reason).toBe("activate");
        expect(notify.event!.type).toBe("click");
        if (config.value !== undefined) expect(returnValueOf(notify)).toBe(config.value);
      });

      it("a rejection reaches the boundary inside the popup; the popup stays open", async () => {
        const user = setupUser();
        silenceErrors();
        const action = vi.fn<Action>();
        const caught = vi.fn();
        render(
          <Harness
            mode={mode}
            action={action}
            content={
              <ErrorCatcher onError={caught}>
                {withClose({
                  action: async () => {
                    throw new Error("save failed");
                  },
                })}
              </ErrorCatcher>
            }
          />,
        );
        await openThroughTrigger(user);
        const close = spyClose();
        await user.click(part());
        await flushTasks(2);
        expect(caught).toHaveBeenCalledWith(expect.objectContaining({ message: "save failed" }));
        expect(close).not.toHaveBeenCalled();
        expect(action).toHaveBeenCalledTimes(1);
        expect(isOpen()).toBe(true);
      });

      // #207 (conventions 2.4.1): the action shows its own message and keeps the popup open.
      it("details.reject(): no close, no boundary, focus stays on the part; the next click runs again", async () => {
        const user = setupUser();
        const reportError = vi.fn();
        vi.stubGlobal("reportError", reportError);
        const action = vi.fn<Action>();
        const caught = vi.fn();
        const work = deferred();
        let call = 0;
        render(
          <Harness
            mode={mode}
            action={action}
            content={
              <ErrorCatcher onError={caught}>
                {withClose({
                  action: async (details) => {
                    if (call++ > 0) return;
                    await work.promise;
                    details.reject();
                  },
                })}
              </ErrorCatcher>
            }
          />,
        );
        await openThroughTrigger(user);
        const close = spyClose();
        await user.click(part());
        expectPending(part());
        await act(async () => work.resolve());
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        expect(close).not.toHaveBeenCalled();
        expect(action).toHaveBeenCalledTimes(1);
        expect(caught).not.toHaveBeenCalled();
        expect(reportError).not.toHaveBeenCalled();
        expectNotPending(part());
        expect(part()).not.toHaveAttribute("aria-disabled");
        expect(document.activeElement).toBe(part());
        // Usable again: the next click's action resolves and the library closes.
        await user.click(part());
        await flushTasks(2);
        expect(close).toHaveBeenCalledTimes(1);
        expect(isOpen()).toBe(false);
      });

      it("a rejection reaches the boundary; after a reset the Close runs again", async () => {
        const user = setupUser();
        silenceErrors();
        const action = vi.fn<Action>();
        const caught = vi.fn();
        const runs = [deferred(), deferred()];
        let call = 0;
        function Resettable() {
          const [key, setKey] = useState(0);
          return (
            <>
              <button type="button" data-testid="reset" onClick={() => setKey((k) => k + 1)} />
              <ErrorCatcher key={key} onError={caught}>
                {withClose({ action: () => runs[call++]!.promise })}
              </ErrorCatcher>
            </>
          );
        }
        render(<Harness mode={mode} action={action} content={<Resettable />} />);
        await openThroughTrigger(user);
        const close = spyClose();
        await user.click(part());
        await act(async () => runs[0]!.reject(new Error("first failed")));
        await flushTasks(2);
        expect(caught).toHaveBeenCalledWith(expect.objectContaining({ message: "first failed" }));
        expect(screen.getByTestId("error-catcher")).toBeInTheDocument();
        expect(isOpen()).toBe(true);
        expect(close).not.toHaveBeenCalled();
        expect(action).toHaveBeenCalledTimes(1);
        // The boundary sits above the Close: reset it and the next click runs the action again.
        fireEvent.click(screen.getByTestId("reset"));
        await user.click(part());
        expect(call).toBe(2);
        await act(async () => runs[1]!.resolve());
        await flushTasks(2);
        expect(close).toHaveBeenCalledTimes(1);
        expect(action.mock.calls.map(([next]) => next)).toEqual([true, false]);
        expect(isOpen()).toBe(false);
      });

      it("re-entry: a second click, Enter and Space while pending are ignored and cancelled", async () => {
        const user = setupUser();
        const action = vi.fn<Action>();
        const work = deferred();
        const closeAction = vi.fn(() => work.promise);
        render(
          <Harness mode={mode} action={action} content={withClose({ action: closeAction })} />,
        );
        await openThroughTrigger(user);
        const close = spyClose();
        const button = part();
        expect(button).not.toHaveAttribute("aria-disabled");
        const clicks = recordClicks();
        await user.click(button);
        await user.click(button);
        button.focus();
        await user.keyboard("{Enter}");
        await user.keyboard(" ");
        expect(closeAction).toHaveBeenCalledTimes(1);
        // Library mode cancels every Close click (the command); the ignored ones are no exception.
        expect(clicks).toEqual([true, true, true, true]);
        expect(button).toHaveAttribute("aria-disabled", "true");
        expectPending(button);
        expect(button).not.toHaveAttribute("data-disabled");
        expect(button).not.toBeDisabled();
        expect(document.activeElement).toBe(button);
        expect(action).toHaveBeenCalledTimes(1); // the open only
        await act(async () => work.resolve());
        await flushTasks(2);
        expect(action.mock.calls.map(([next, d]) => [next, d.reason])).toEqual([
          [true, "activate"],
          [false, "activate"],
        ]);
        expect(close).toHaveBeenCalledTimes(1);
        expect(close).toHaveBeenCalledWith(...config.closeArgs);
        expect(isOpen()).toBe(false);
        // The element reference: the attributes are gone with the settle.
        expect(button).not.toHaveAttribute("aria-disabled");
        expectNotPending(button);
      });

      it("two clicks in one task call the action once", async () => {
        const user = setupUser();
        const action = vi.fn<Action>();
        const work = deferred();
        const closeAction = vi.fn(() => work.promise);
        render(
          <Harness mode={mode} action={action} content={withClose({ action: closeAction })} />,
        );
        await openThroughTrigger(user);
        act(() => {
          fireEvent.click(part());
          fireEvent.click(part());
        });
        expect(closeAction).toHaveBeenCalledTimes(1);
        await act(async () => work.resolve());
        await flushTasks(2);
        expect(action).toHaveBeenCalledTimes(2);
        expect(isOpen()).toBe(false);
      });

      it("dismissed and re-opened while the action runs: the stale close is dropped", async () => {
        const user = setupUser();
        const action = vi.fn<Action>();
        const fact = vi.fn<Action>();
        const work = deferred();
        render(
          <Harness
            mode={mode}
            action={action}
            fact={fact}
            content={withClose({ action: () => work.promise })}
          />,
        );
        await openThroughTrigger(user);
        await user.click(part());
        expectPending(part());
        // A dismissal while the action runs, then the user opens the popup again.
        await act(async () => config.dismiss());
        await flushTasks(2);
        expect(isOpen()).toBe(false);
        // The re-open is entangled with the Close's pending async transition (React batches
        // them), so it commits together with the action's end.
        await user.click(trigger());
        const close = spyClose();
        await act(async () => work.resolve());
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        expect(close).not.toHaveBeenCalled();
        // The dismissal is a fact (onOpenChange), not a request: the action heard the two opens.
        expect(action.mock.calls.map(([next]) => next)).toEqual([true, true]);
        expect(fact.mock.calls.map(([next, d]) => [next, d.reason])).toEqual([[false, "dismiss"]]);
      });

      it('whilePending="run": a second click runs the action again; no aria-disabled; one close after both', async () => {
        const user = setupUser();
        const action = vi.fn<Action>();
        const runs = [deferred(), deferred()];
        let call = 0;
        const closeAction = vi.fn(() => runs[call++]!.promise);
        render(
          <Harness
            mode={mode}
            action={action}
            content={withClose({ action: closeAction, whilePending: "run" })}
          />,
        );
        await openThroughTrigger(user);
        const close = spyClose();
        const button = part();
        const clicks = recordClicks();
        await user.click(button);
        await user.click(button);
        expect(closeAction).toHaveBeenCalledTimes(2);
        // Library mode cancels every Close click (its own mechanism, not the guard).
        expect(clicks).toEqual([true, true]);
        expect(button).not.toHaveAttribute("aria-disabled");
        expectPending(button);
        await act(async () => runs[1]!.resolve());
        await flushTasks(2);
        // The latest run resolved, but an older run is still in flight: nothing closes yet.
        expectPending(button);
        expect(button).not.toHaveAttribute("aria-disabled");
        await act(async () => runs[0]!.resolve());
        await flushTasks(2);
        expect(action.mock.calls.map(([next]) => next)).toEqual([true, false]);
        expect(close).toHaveBeenCalledTimes(1);
        expect(isOpen()).toBe(false);
        expectNotPending(button);
      });

      it('whilePending="run": dismissed and re-opened while both runs pend: both stale closes are dropped', async () => {
        const user = setupUser();
        const action = vi.fn<Action>();
        const fact = vi.fn<Action>();
        const runs = [deferred(), deferred()];
        let call = 0;
        render(
          <Harness
            mode={mode}
            action={action}
            fact={fact}
            content={withClose({ action: () => runs[call++]!.promise, whilePending: "run" })}
          />,
        );
        await openThroughTrigger(user);
        await user.click(part());
        await user.click(part());
        await act(async () => config.dismiss());
        await flushTasks(2);
        await user.click(trigger());
        const close = spyClose();
        await act(async () => {
          runs[0]!.resolve();
          runs[1]!.resolve();
        });
        await flushTasks(2);
        expect(isOpen()).toBe(true);
        expect(close).not.toHaveBeenCalled();
        expect(action.mock.calls.map(([next]) => next)).toEqual([true, true]);
        expect(fact).toHaveBeenCalledTimes(1);
      });

      it.each([
        ["while the newer run is pending", false],
        ["after the newer run resolved", true],
      ] as const)(
        'whilePending="run": an older run rejecting %s is reported, not caught',
        async (_l, newerFirst) => {
          const user = setupUser();
          silenceErrors();
          const reportError = vi.fn();
          vi.stubGlobal("reportError", reportError);
          const caught = vi.fn();
          const runs = [deferred(), deferred()];
          let call = 0;
          render(
            <Harness
              mode={mode}
              content={
                <ErrorCatcher onError={caught}>
                  {withClose({ action: () => runs[call++]!.promise, whilePending: "run" })}
                </ErrorCatcher>
              }
            />,
          );
          await openThroughTrigger(user);
          await user.click(part());
          await user.click(part());
          if (newerFirst) await act(async () => runs[1]!.resolve());
          const older = new Error("older");
          await act(async () => runs[0]!.reject(older));
          if (!newerFirst) await act(async () => runs[1]!.resolve());
          await flushTasks(2);
          expect(reportError).toHaveBeenCalledExactlyOnceWith(older);
          expect(caught).not.toHaveBeenCalled();
          // The newer run resolved: the popup closes.
          expect(isOpen()).toBe(false);
        },
      );

      it('whilePending="run": the first run resolves, the latest rejects: the boundary; no close, the popup stays open', async () => {
        const user = setupUser();
        silenceErrors();
        const reportError = vi.fn();
        vi.stubGlobal("reportError", reportError);
        const caught = vi.fn();
        const runs = [deferred(), deferred()];
        let call = 0;
        render(
          <Harness
            mode={mode}
            content={
              <ErrorCatcher onError={caught}>
                {withClose({ action: () => runs[call++]!.promise, whilePending: "run" })}
              </ErrorCatcher>
            }
          />,
        );
        await openThroughTrigger(user);
        const close = spyClose();
        await user.click(part());
        await user.click(part());
        await act(async () => runs[0]!.resolve());
        await flushTasks(2);
        // The close waits for the last run in flight, and runs only if the latest run resolved
        // (#146 review F1).
        expect(isOpen()).toBe(true);
        expect(close).not.toHaveBeenCalled();
        const latest = new Error("latest");
        await act(async () => runs[1]!.reject(latest));
        await flushTasks(2);
        expect(caught).toHaveBeenCalledExactlyOnceWith(latest);
        expect(reportError).not.toHaveBeenCalled();
        // A rejection leaves the popup open, in "run" mode as in "ignore" mode.
        expect(close).not.toHaveBeenCalled();
        expect(isOpen()).toBe(true);
      });

      it("a disabled Close never runs its action or closes", async () => {
        const user = setupUser();
        const action = vi.fn<Action>();
        const closeAction = vi.fn();
        render(
          <Harness
            mode={mode}
            action={action}
            content={withClose({ action: closeAction, disabled: true })}
          />,
        );
        await openThroughTrigger(user);
        fireEvent.click(part());
        await user.click(part());
        await flushTasks(2);
        expect(closeAction).not.toHaveBeenCalled();
        expect(action).toHaveBeenCalledTimes(1);
        expect(isOpen()).toBe(true);
        expect(part()).toHaveAttribute("data-disabled", "");
      });

      // #158: native `disabled` wins over the pending `aria-disabled`.
      it("pending and then disabled: native disabled, no aria-disabled", async () => {
        const user = setupUser();
        const action = vi.fn<Action>();
        const work = deferred();
        const closeAction = vi.fn(() => work.promise);
        const ui = (disabled: boolean) => (
          <Harness
            mode={mode}
            action={action}
            content={withClose({ action: closeAction, disabled })}
          />
        );
        const { rerender } = render(ui(false));
        await openThroughTrigger(user);
        await user.click(part());
        expect(part()).toHaveAttribute("aria-disabled", "true");
        rerender(ui(true));
        expectPending(part());
        expect(part()).toBeDisabled();
        expect(part()).not.toHaveAttribute("aria-disabled");
        await act(async () => work.resolve());
        await flushTasks(2);
        expect(closeAction).toHaveBeenCalledTimes(1);
      });
    });

    // #183, conventions 4.3: without `action` the part runs the Root's close in its own
    // transition, so it is pending until that close has committed; `whilePending` resolves to
    // "run" (2.5.1), so no pending aria-disabled. Without `openChangeAction` the click closes
    // at once (the shared open-state suite's part-close rows).
    describe("without action: pending until the close commits (#183)", () => {
      /** A Close part without `action`. */
      const plain = (props: Omit<ClosePartProps, "data-testid"> = {}): ReactNode => (
        <Close data-testid="part" {...props}>
          Done
        </Close>
      );

      renderBoth("library mode", (mode) => {
        it("an awaited openChangeAction(false): data-pending, no aria-disabled; a second click requests nothing more", async () => {
          const user = setupUser();
          const action = vi.fn<Action>();
          // `whilePending="ignore"` has no effect without `action`.
          // keepMounted: the part is still rendered after the close, to show its pending ended.
          render(
            <Harness
              mode={mode}
              action={action}
              popup={{ keepMounted: true }}
              content={plain({ whilePending: "ignore" })}
            />,
          );
          await openThroughTrigger(user);
          const closing = deferred();
          action.mockImplementation((next) => (next ? undefined : closing.promise));
          await user.click(part());
          expectPending(part());
          expect(part()).not.toHaveAttribute("aria-disabled");
          expect(isOpen()).toBe(true);
          expect(action).toHaveBeenCalledTimes(2);
          await user.click(part());
          expect(action).toHaveBeenCalledTimes(2);
          await act(async () => closing.resolve());
          await flushTasks(2);
          expect(isOpen()).toBe(false);
          expectNotPending(part());
          expect(action.mock.calls.map(([next]) => next)).toEqual([true, false]);
        });

        it("the close is requested during the click's dispatch: the synchronous prefix sees the event", async () => {
          const user = setupUser();
          const phases: number[] = [];
          const action = vi.fn<Action>((next, details) => {
            if (!next) phases.push(details.event!.eventPhase);
          });
          render(<Harness mode={mode} action={action} content={plain()} />);
          await openThroughTrigger(user);
          await user.click(part());
          await flushTasks(2);
          expect(phases).toHaveLength(1);
          expect(phases[0]).not.toBe(Event.NONE);
          expect(isOpen()).toBe(false);
        });

        it("Escape while the close waits: the fact closes the popup; the part's pending ends", async () => {
          const user = setupUser();
          const action = vi.fn<Action>();
          render(
            <Harness mode={mode} action={action} popup={{ keepMounted: true }} content={plain()} />,
          );
          await openThroughTrigger(user);
          const closing = deferred();
          action.mockImplementation((next) => (next ? undefined : closing.promise));
          await user.click(part());
          expectPending(part());
          await act(async () => config.dismiss());
          await flushTasks(2);
          expect(isOpen()).toBe(false);
          // The part's own transition still holds its request: pending (hidden in the
          // keepMounted popup) until `openChangeAction(false)` settles.
          expectPending(part());
          await act(async () => closing.resolve());
          await flushTasks(2);
          expect(isOpen()).toBe(false);
          expectNotPending(part());
        });
      });

      it("a controlled parent that does not adopt the close: pending ends, the popup stays, the next click requests again", async () => {
        const user = setupUser();
        const action = vi.fn<Action>();
        render(<Harness mode="controlled" refuseClose action={action} content={plain()} />);
        await openThroughTrigger(user);
        const closing = deferred();
        action.mockImplementation((next) => (next ? undefined : closing.promise));
        await user.click(part());
        expectPending(part());
        await act(async () => closing.resolve());
        await flushTasks(2);
        expectNotPending(part());
        expect(isOpen()).toBe(true);
        action.mockImplementation(() => undefined);
        await user.click(part());
        await flushTasks(2);
        expect(action.mock.calls.map(([next]) => next)).toEqual([true, false, false]);
        expect(isOpen()).toBe(true);
      });
    });

    describe("no native command with action (#182)", () => {
      /** A Close with `action` and one without, side by side. */
      const both = (action: ClosePartProps["action"]): ReactNode => (
        <>
          {withClose({ action })}
          <Close data-testid="plain">Plain</Close>
        </>
      );

      renderBoth("library mode", (mode) => {
        it("with action no commandfor / command; without, the native command", async () => {
          const user = setupUser();
          render(<Harness mode={mode} content={both(() => {})} />);
          await openThroughTrigger(user);
          expect(part()).not.toHaveAttribute("command");
          expect(part()).not.toHaveAttribute("commandfor");
          expect(part()).toHaveAttribute("type", "button");
          expect(screen.getByTestId("plain")).toHaveAttribute("command");
          expect(screen.getByTestId("plain")).toHaveAttribute("commandfor");
        });
      });

      it("before hydration a click on the action Close closes nothing; one without action closes natively", async () => {
        const action = vi.fn();
        const ui = <Harness mode="static" content={both(action)} />;
        await hydrateFromServer(ui, {
          mutate: async () => {
            expect(part()).not.toHaveAttribute("command");
            expect(part()).not.toHaveAttribute("commandfor");
            await config.openStatic();
            fireEvent.click(part());
            await flushTasks(2);
            // Not hydrated: no handler, no command. The popup stays open.
            expect(isOpen()).toBe(true);
            fireEvent.click(screen.getByTestId("plain"));
            await flushTasks(2);
            // The control: the shim runs a native invoker.
            expect(isOpen()).toBe(false);
            await config.openStatic();
          },
          flush: () => flushTasks(2),
        });
        expect(action).not.toHaveBeenCalled();
        expect(isOpen()).toBe(true);
        // After hydration the same click runs the action, then closes.
        const user = setupUser();
        await user.click(part());
        await flushTasks(2);
        expect(action).toHaveBeenCalledTimes(1);
        expect(isOpen()).toBe(false);
      });
    });

    describe("JS-free mode", () => {
      it("re-entry: a second click and Enter while pending are ignored; one native close after the action", async () => {
        const user = setupUser();
        const work = deferred();
        const closeAction = vi.fn(() => work.promise);
        render(<Harness mode="static" content={withClose({ action: closeAction })} />);
        await config.openStatic();
        expect(isOpen()).toBe(true);
        const close = spyClose();
        const button = part();
        const clicks = recordClicks();
        await user.click(button);
        await user.click(button);
        button.focus();
        await user.keyboard("{Enter}");
        expect(closeAction).toHaveBeenCalledTimes(1);
        expect(clicks).toEqual([true, true, true]);
        expect(button).toHaveAttribute("aria-disabled", "true");
        expectPending(button);
        expect(isOpen()).toBe(true);
        expect(close).not.toHaveBeenCalled();
        await act(async () => work.resolve());
        await flushTasks(2);
        expect(close).toHaveBeenCalledTimes(1);
        expect(close).toHaveBeenCalledWith(...config.closeArgs);
        expect(isOpen()).toBe(false);
        expect(button).not.toHaveAttribute("aria-disabled");
      });

      it('whilePending="run": every click runs the action; one native close', async () => {
        const user = setupUser();
        const runs = [deferred(), deferred()];
        let call = 0;
        const closeAction = vi.fn(() => runs[call++]!.promise);
        render(
          <Harness
            mode="static"
            content={withClose({ action: closeAction, whilePending: "run" })}
          />,
        );
        await config.openStatic();
        const close = spyClose();
        const button = part();
        await user.click(button);
        await user.click(button);
        expect(closeAction).toHaveBeenCalledTimes(2);
        expect(button).not.toHaveAttribute("aria-disabled");
        expectPending(button);
        await act(async () => runs[0]!.resolve());
        await flushTasks(2);
        // Not at the first resolved run: the close waits for the last run in flight.
        expect(close).not.toHaveBeenCalled();
        expect(isOpen()).toBe(true);
        await act(async () => runs[1]!.resolve());
        await flushTasks(2);
        expect(close).toHaveBeenCalledTimes(1);
        expect(isOpen()).toBe(false);
        expectNotPending(button);
      });

      it('whilePending="run": the first run resolves, the latest rejects: no native close, the popup stays open', async () => {
        const user = setupUser();
        silenceErrors();
        const caught = vi.fn();
        const runs = [deferred(), deferred()];
        let call = 0;
        render(
          <Harness
            mode="static"
            content={
              <ErrorCatcher onError={caught}>
                {withClose({ action: () => runs[call++]!.promise, whilePending: "run" })}
              </ErrorCatcher>
            }
          />,
        );
        await config.openStatic();
        const close = spyClose();
        await user.click(part());
        await user.click(part());
        await act(async () => runs[0]!.resolve());
        await flushTasks(2);
        expect(close).not.toHaveBeenCalled();
        const latest = new Error("latest");
        await act(async () => runs[1]!.reject(latest));
        await flushTasks(2);
        expect(caught).toHaveBeenCalledExactlyOnceWith(latest);
        expect(close).not.toHaveBeenCalled();
        expect(isOpen()).toBe(true);
      });

      it("a render element's aria-disabled is removed while the Close is idle (owned)", () => {
        render(
          <Harness
            mode="static"
            content={withClose({
              action: () => {},
              render: <button type="button" aria-disabled="true" />,
            })}
          />,
        );
        expect(part()).not.toHaveAttribute("aria-disabled");
      });
    });
  });

  // #256 (conventions 3.9.14): on a controlled Root with no `openChangeAction` a Close part's
  // close is performed in the event and told to `onOpenChange` as a fact; its own `action` still
  // runs first, in its own transition.
  describe(`${config.name} Close part on a controlled Root without openChangeAction (#256)`, () => {
    it("without action: closed in the click, told to onOpenChange(false, activate), nothing pending", async () => {
      const user = setupUser();
      const fact = vi.fn<Action>();
      render(<Harness mode="handler-only" initialOpen fact={fact} content={withClose({})} />);
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      const close = spyClose();
      const button = part();
      await user.click(button);
      expect(close).toHaveBeenCalledExactlyOnceWith(...config.closeArgs);
      expect(isOpen()).toBe(false);
      expectNotPending(button);
      expectNotPending(trigger());
      await flushTasks(2);
      expect(fact).toHaveBeenCalledTimes(1);
      const [next, details] = fact.mock.calls[0]!;
      expect(next).toBe(false);
      expect(details.reason).toBe("activate");
      expect(details.event?.type).toBe("click");
      if (config.value !== undefined) expect(returnValueOf(details)).toBe(config.value);
    });

    it("with action: the action runs first with the part pending, then the close is the fact", async () => {
      const user = setupUser();
      const fact = vi.fn<Action>();
      const work = deferred();
      const closeAction = vi.fn<NonNullable<ClosePartProps["action"]>>(() => work.promise);
      render(
        <Harness
          mode="handler-only"
          initialOpen
          fact={fact}
          content={withClose({ action: closeAction })}
        />,
      );
      await flushTasks(2);
      const close = spyClose();
      const button = part();
      await user.click(button);
      expect(closeAction).toHaveBeenCalledTimes(1);
      expectPending(button);
      expect(isOpen()).toBe(true);
      expect(close).not.toHaveBeenCalled();
      await act(async () => work.resolve());
      await flushTasks(2);
      expect(close).toHaveBeenCalledExactlyOnceWith(...config.closeArgs);
      expect(isOpen()).toBe(false);
      expect(fact).toHaveBeenCalledTimes(1);
      expect(fact.mock.calls[0]![1].reason).toBe("activate");
      if (config.value !== undefined)
        expect(returnValueOf(fact.mock.calls[0]![1])).toBe(config.value);
      expectNotPending(trigger());
    });

    it("with a rejected action (details.reject()): the popup stays and nothing is told", async () => {
      const user = setupUser();
      const fact = vi.fn<Action>();
      const work = deferred();
      render(
        <Harness
          mode="handler-only"
          initialOpen
          fact={fact}
          content={withClose({
            action: async (details) => {
              await work.promise;
              details.reject();
            },
          })}
        />,
      );
      await flushTasks(2);
      const close = spyClose();
      await user.click(part());
      await act(async () => work.resolve());
      await flushTasks(2);
      expect(close).not.toHaveBeenCalled();
      expect(isOpen()).toBe(true);
      expect(fact).not.toHaveBeenCalled();
      expectNotPending(part());
    });
  });

  // #282 (design/overlay-open-state.md 3.9.17): a Close part with its own `action` asks for the
  // close when that action has settled, so that is where `onOpenChangeRequest` hears it.
  describe(`${config.name} Close part with action: onOpenChangeRequest (#282)`, () => {
    renderBoth("library mode", (mode) => {
      it("not observed in the click; observed once, before the Root's action, when the part's action settles", async () => {
        const user = setupUser();
        const order: string[] = [];
        const request = vi.fn<Action>(() => void order.push("request"));
        const action = vi.fn<Action>(() => void order.push("action"));
        const work = deferred();
        render(
          <Harness
            mode={mode}
            action={action}
            request={request}
            content={withClose({ action: () => work.promise })}
          />,
        );
        await openThroughTrigger(user);
        order.length = 0;
        request.mockClear();
        await user.click(part());
        expect(request).not.toHaveBeenCalled();
        await act(async () => work.resolve());
        await flushTasks(2);
        expect(order).toEqual(["request", "action"]);
        const [next, details] = request.mock.calls[0]!;
        expect(next).toBe(false);
        expect(details.reason).toBe("activate");
        expect(details.event?.type).toBe("click");
        if (config.value !== undefined) expect(returnValueOf(details)).toBe(config.value);
        expect("reject" in details).toBe(false);
        expect(isOpen()).toBe(false);
      });

      it("a dismissal while the part's action runs: the close is never asked, so not observed", async () => {
        const user = setupUser();
        const request = vi.fn<Action>();
        const fact = vi.fn<Action>();
        const work = deferred();
        render(
          <Harness
            mode={mode}
            action={() => {}}
            request={request}
            fact={fact}
            content={withClose({ action: () => work.promise })}
          />,
        );
        await openThroughTrigger(user);
        request.mockClear();
        await user.click(part());
        await act(async () => config.dismiss());
        await flushTasks(2);
        expect(fact).toHaveBeenCalledTimes(1);
        await act(async () => work.resolve());
        await flushTasks(2);
        expect(request).not.toHaveBeenCalled();
        expect(isOpen()).toBe(false);
      });
    });
  });
}
