// `ActionErrorProvider` (#329, conventions 2.4 and 2.4.3, testing.md 10.1 "Rejection"), jsdom: the
// one route of a failed action, on the three owners of a transition (a state owner, a pure
// trigger, `Form.Root`). The per-component rows (rolled back, still mounted) are the shared
// suites'.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Activity, useState, useTransition } from "react";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  deferred,
  errorProbe,
  ErrorCatcher,
  ErrorWatch,
  expectNotPending,
  expectReported,
  flushTasks,
  silenceErrors,
  silenceWarnings,
} from "../__tests__/helpers.js";
import { Button } from "../button/index.js";
import { Dialog } from "../dialog/index.js";
import { EventLogProvider } from "../event-log/index.js";
import type { EventLogEntry } from "../event-log/index.js";
import { Form } from "../form/index.js";
import * as root from "../index.js";
import { Menu } from "../menu/index.js";
import { OTPField } from "../otp-field/index.js";
import { TextField } from "../text-field/index.js";
import { Toggle } from "../toggle/index.js";
import { ActionErrorProvider } from "./index.js";
import type { ActionErrorHandler, ActionErrorInfo } from "./index.js";

type Act = () => unknown;

const target = () => screen.getByTestId("target");
const press = async () => {
  act(() => void fireEvent.click(target()));
  await flushTasks(2);
};

/** The three owners (a pure trigger twice), each with one button that runs `run`. */
const owners: readonly [component: string, ui: (run: Act) => ReactNode][] = [
  ["Toggle", (run) => <Toggle data-testid="target" aria-label="Bold" pressedChangeAction={run} />],
  [
    "Button",
    (run) => (
      <Button data-testid="target" action={run}>
        Go
      </Button>
    ),
  ],
  // Its work is not an async function: a synchronous throw reaches the hook in the event.
  [
    "Dialog",
    (run) => (
      <Dialog.Root>
        <Dialog.Popup aria-label="Settings">
          <Dialog.Close data-testid="target" action={run}>
            Save
          </Dialog.Close>
        </Dialog.Popup>
      </Dialog.Root>
    ),
  ],
  [
    "Form",
    (run) => (
      <Form.Root action={run}>
        <button data-testid="target" type="submit">
          Send
        </button>
      </Form.Root>
    ),
  ],
];

function stubReportError() {
  const reportError = vi.fn();
  vi.stubGlobal("reportError", reportError);
  return reportError;
}

describe("ActionErrorProvider", () => {
  it("is exported from the root entry too", () => {
    expect(root.ActionErrorProvider).toBe(ActionErrorProvider);
  });

  it("renders no DOM of its own, on the server too", () => {
    const ui = (
      <ActionErrorProvider onError={() => {}}>
        <span data-testid="child" />
      </ActionErrorProvider>
    );
    expect(renderToString(ui)).toBe('<span data-testid="child"></span>');
    const { container } = render(ui);
    expect(container.firstElementChild).toBe(screen.getByTestId("child"));
  });

  describe.each(owners)("the failed action of a %s", (component, ui) => {
    it.each<[string, (error: unknown) => Act]>([
      ["a rejection", (error) => () => Promise.reject(error)],
      [
        "a synchronous throw",
        (error) => () => {
          throw error;
        },
      ],
    ])("%s: reported once with its info; the component stays", async (_label, fail) => {
      const reportError = stubReportError();
      const errors = errorProbe();
      const error = new Error("failed");
      render(<ErrorWatch probe={errors}>{ui(fail(error))}</ErrorWatch>);
      const before = target();
      await press();
      expectReported(errors, error);
      expect(errors.reported.mock.calls[0]![0]).toBe(error);
      expect(errors.reported).toHaveBeenCalledWith(error, { component, scope: [] });
      expect(target()).toBe(before);
      expectNotPending(target());
      expect(reportError).not.toHaveBeenCalled();
    });

    it("anything may be thrown, `undefined` and `null` included", async () => {
      const errors = errorProbe();
      const thrown = [undefined, null, "text", { status: 500 }];
      const queue = [...thrown];
      render(<ErrorWatch probe={errors}>{ui(() => Promise.reject(queue.shift()))}</ErrorWatch>);
      for (const _ of thrown) await press();
      expectReported(errors, ...thrown);
    });

    it("only the nearest provider is called", async () => {
      const outer = vi.fn();
      const inner = vi.fn();
      const error = new Error("failed");
      render(
        <ActionErrorProvider onError={outer}>
          <ActionErrorProvider onError={inner}>
            {ui(() => Promise.reject(error))}
          </ActionErrorProvider>
        </ActionErrorProvider>,
      );
      await press();
      expect(inner).toHaveBeenCalledOnce();
      expect(outer).not.toHaveBeenCalled();
    });

    it("no provider: reportError each time, one development warning per page", async () => {
      const consoleError = silenceErrors();
      const consoleWarn = silenceWarnings();
      const reportError = stubReportError();
      const error = new Error("failed");
      render(
        <>
          {ui(() => Promise.reject(error))}
          <Button action={() => Promise.reject(error)}>Other</Button>
        </>,
      );
      await press();
      await press();
      act(() => void fireEvent.click(screen.getByRole("button", { name: "Other" })));
      await flushTasks(2);
      expect(reportError.mock.calls).toEqual([[error], [error], [error]]);
      expect(consoleWarn).toHaveBeenCalledOnce();
      expect(consoleWarn.mock.calls[0]![0]).toMatch(
        new RegExp(`^${component}(\\.\\w+)?: an action failed and no .ActionErrorProvider.`),
      );
      expect(consoleError).not.toHaveBeenCalled();
      expect(target()).toBeInTheDocument();
    });

    it("no provider in production: reportError, no warning", async () => {
      vi.stubEnv("NODE_ENV", "production");
      try {
        const reportError = stubReportError();
        const error = new Error("failed");
        render(ui(() => Promise.reject(error)));
        await press();
        expect(reportError).toHaveBeenCalledExactlyOnceWith(error);
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it("calls the latest onError, which need not be stable", async () => {
      const first = vi.fn();
      const second = vi.fn();
      const run = deferred();
      const app = (onError: ActionErrorHandler) => (
        <ActionErrorProvider onError={onError}>{ui(() => run.promise)}</ActionErrorProvider>
      );
      const view = render(app(first));
      await press();
      view.rerender(app(second));
      const error = new Error("late");
      await act(async () => run.reject(error));
      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledExactlyOnceWith(error, expect.anything());
    });

    it("outside any Transition: a plain setState in onError is urgent", async () => {
      const hold = deferred();
      function App({ run }: { run: Act }) {
        const [message, setMessage] = useState("");
        const [held, startHeld] = useTransition();
        return (
          <ActionErrorProvider onError={(error) => setMessage((error as Error).message)}>
            <button data-testid="hold" onClick={() => startHeld(() => hold.promise)} />
            <output>{message}</output>
            <i data-testid="held">{String(held)}</i>
            {ui(run)}
          </ActionErrorProvider>
        );
      }
      const view = render(
        <App
          run={() => {
            throw new Error("sync");
          }}
        />,
      );
      // An action in flight entangles every other transition update with it.
      act(() => void fireEvent.click(screen.getByTestId("hold")));
      expect(screen.getByTestId("held")).toHaveTextContent("true");
      await press();
      expect(view.container.querySelector("output")).toHaveTextContent("sync");
      view.rerender(<App run={() => Promise.reject(new Error("async"))} />);
      await press();
      expect(view.container.querySelector("output")).toHaveTextContent("async");
      expect(screen.getByTestId("held")).toHaveTextContent("true");
      await act(async () => hold.resolve());
    });

    describe("an onError that throws opts in to the Error Boundary (item 6)", () => {
      it("rethrown above the component, once; reset, the component works again", async () => {
        silenceErrors();
        const reportError = stubReportError();
        const errors = errorProbe((error) => {
          throw error;
        });
        const error = new Error("failed");
        const app = (key: number, run: Act) => (
          <ErrorWatch key={key} probe={errors}>
            {ui(run)}
          </ErrorWatch>
        );
        const view = render(app(0, () => Promise.reject(error)));
        await press();
        expect(errors.reported).toHaveBeenCalledOnce();
        expect(errors.caught).toHaveBeenCalledExactlyOnceWith(error);
        expect(screen.getByTestId("error-catcher")).toBeInTheDocument();
        expect(reportError).not.toHaveBeenCalled();
        const run = vi.fn();
        view.rerender(app(1, run));
        await press();
        expect(run).toHaveBeenCalledOnce();
        expect(errors.caught).toHaveBeenCalledOnce();
      });

      it("what it throws is what the boundary gets, `null` included; a synchronous throw too", async () => {
        silenceErrors();
        const errors = errorProbe(() => {
          throw null;
        });
        render(
          <ErrorWatch probe={errors}>
            {ui(() => {
              throw new Error("failed");
            })}
          </ErrorWatch>,
        );
        await press();
        expect(errors.caught).toHaveBeenCalledExactlyOnceWith(null);
      });

      it.each(["unmounted", "hidden"] as const)(
        "%s by then: reportError once, no boundary, also when shown again",
        async (away) => {
          const reportError = stubReportError();
          const wrapped = new Error("from onError");
          const errors = errorProbe(() => {
            throw wrapped;
          });
          const run = deferred();
          const app = (state: "shown" | "unmounted" | "hidden") => (
            <ErrorWatch probe={errors}>
              {state !== "unmounted" && (
                <Activity mode={state === "hidden" ? "hidden" : "visible"}>
                  {ui(() => run.promise)}
                </Activity>
              )}
            </ErrorWatch>
          );
          const view = render(app("shown"));
          await press();
          view.rerender(app(away));
          await act(async () => run.reject(new Error("late")));
          expect(errors.reported).toHaveBeenCalledOnce();
          expect(reportError).toHaveBeenCalledExactlyOnceWith(wrapped);
          view.rerender(app("shown"));
          await flushTasks(2);
          expect(errors.caught).not.toHaveBeenCalled();
          expect(target()).toBeInTheDocument();
          expect(reportError).toHaveBeenCalledOnce();
        },
      );
    });

    describe("a navigation of Next.js is no failure: an Error Boundary gets it", () => {
      const redirect = () =>
        Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;push;/dest;307;" });
      const notFound = () =>
        Object.assign(new Error("404"), { digest: "NEXT_HTTP_ERROR_FALLBACK;404" });

      it.each<[string, () => Error, boolean]>([
        ["redirect(), under a provider", redirect, true],
        ["redirect(), without one", redirect, false],
        ["notFound(), under a provider", notFound, true],
        ["notFound(), without one", notFound, false],
      ])("%s: never to onError, no message, no warning", async (_label, make, provider) => {
        silenceErrors(); // React logs what a boundary catches
        const warn = silenceWarnings();
        const reportError = stubReportError();
        const errors = errorProbe();
        const error = make();
        const run = () => Promise.reject(error);
        render(
          provider ? (
            <ErrorWatch probe={errors}>{ui(run)}</ErrorWatch>
          ) : (
            <ErrorCatcher onError={errors.caught}>{ui(run)}</ErrorCatcher>
          ),
        );
        await press();
        expect(errors.caught).toHaveBeenCalledExactlyOnceWith(error);
        expect(errors.reported).not.toHaveBeenCalled();
        expect(reportError).not.toHaveBeenCalled();
        expect(warn).not.toHaveBeenCalled();
      });

      it("thrown synchronously: the same", async () => {
        silenceErrors();
        const errors = errorProbe();
        const error = redirect();
        render(
          <ErrorWatch probe={errors}>
            {ui(() => {
              throw error;
            })}
          </ErrorWatch>,
        );
        await press();
        expect(errors.caught).toHaveBeenCalledExactlyOnceWith(error);
        expect(errors.reported).not.toHaveBeenCalled();
      });

      it("the component is gone by then: reportError, not onError", async () => {
        const reportError = stubReportError();
        const errors = errorProbe();
        const run = deferred();
        const view = render(<ErrorWatch probe={errors}>{ui(() => run.promise)}</ErrorWatch>);
        await press();
        view.rerender(<ErrorWatch probe={errors}>{null}</ErrorWatch>);
        const error = redirect();
        await act(async () => run.reject(error));
        expect(reportError).toHaveBeenCalledExactlyOnceWith(error);
        expect(errors.reported).not.toHaveBeenCalled();
        expect(errors.caught).not.toHaveBeenCalled();
      });

      it.each<[string, () => unknown]>([
        ["the hash React gives a server error", () => ({ digest: "2338710347" })],
        ["NEXT_ further in", () => ({ digest: "app;NEXT_REDIRECT" })],
        ["not a string", () => ({ digest: 404 })],
        ["a string thrown", () => "NEXT_REDIRECT"],
        [
          "a getter that throws",
          () => ({
            get digest() {
              throw new Error("getter");
            },
          }),
        ],
      ])("another digest (%s) is a failure", async (_label, make) => {
        const errors = errorProbe();
        const error = make();
        render(<ErrorWatch probe={errors}>{ui(() => Promise.reject(error))}</ErrorWatch>);
        await press();
        expect(errors.reported).toHaveBeenCalledOnce();
        expect(errors.reported.mock.calls[0]![0]).toBe(error);
        expect(errors.caught).not.toHaveBeenCalled();
      });
    });

    describe("a cancelled action (AbortError) is not reported", () => {
      it.each<[string, () => unknown]>([
        ["a DOMException", () => new DOMException("aborted", "AbortError")],
        ["an Error with that name", () => Object.assign(new Error("x"), { name: "AbortError" })],
      ])("%s: the component stays and is idle", async (_label, make) => {
        const reportError = stubReportError();
        const errors = errorProbe();
        render(<ErrorWatch probe={errors}>{ui(() => Promise.reject(make()))}</ErrorWatch>);
        await press();
        expectReported(errors);
        expect(reportError).not.toHaveBeenCalled();
        expectNotPending(target());
      });

      it("without a provider: no reportError and no warning", async () => {
        const warn = silenceWarnings();
        const reportError = stubReportError();
        render(ui(() => Promise.reject(new DOMException("aborted", "AbortError"))));
        await press();
        expect(reportError).not.toHaveBeenCalled();
        expect(warn).not.toHaveBeenCalled();
      });

      it("the component is gone by then: the same", async () => {
        const reportError = stubReportError();
        const errors = errorProbe();
        const run = deferred();
        const view = render(<ErrorWatch probe={errors}>{ui(() => run.promise)}</ErrorWatch>);
        await press();
        view.unmount();
        await act(async () => run.reject(new DOMException("aborted", "AbortError")));
        expectReported(errors);
        expect(reportError).not.toHaveBeenCalled();
      });

      it("a TimeoutError is a failure", async () => {
        const errors = errorProbe();
        const error = new DOMException("too slow", "TimeoutError");
        render(<ErrorWatch probe={errors}>{ui(() => Promise.reject(error))}</ErrorWatch>);
        await press();
        expectReported(errors, error);
      });
    });

    it("a promise onError returns is not awaited; its rejection goes to reportError", async () => {
      const reportError = stubReportError();
      const report = deferred();
      const errors = errorProbe(() => report.promise);
      const error = new Error("failed");
      render(<ErrorWatch probe={errors}>{ui(() => Promise.reject(error))}</ErrorWatch>);
      await press();
      expectNotPending(target());
      expect(reportError).not.toHaveBeenCalled();
      const failure = new Error("reporting failed");
      await act(async () => report.reject(failure));
      expect(reportError).toHaveBeenCalledExactlyOnceWith(failure);
      expectReported(errors, error);
    });

    it("the provider left with the component: its last onError is still called", async () => {
      const reportError = stubReportError();
      const errors = errorProbe();
      const run = deferred();
      const view = render(<ErrorWatch probe={errors}>{ui(() => run.promise)}</ErrorWatch>);
      await press();
      view.unmount();
      const error = new Error("late");
      await act(async () => run.reject(error));
      expectReported(errors, error);
      expect(reportError).not.toHaveBeenCalled();
    });
  });

  describe("a cancelled action (AbortError) is rolled back", () => {
    const abort = () => new DOMException("aborted", "AbortError");

    it("superseded: the newer intent stands", async () => {
      const errors = errorProbe();
      const runs = [deferred(), deferred()];
      let n = 0;
      render(
        <ErrorWatch probe={errors}>
          <Toggle data-testid="target" pressedChangeAction={() => runs[n++]!.promise}>
            Bold
          </Toggle>
        </ErrorWatch>,
      );
      await press();
      await press();
      await act(async () => runs[0]!.reject(abort()));
      await act(async () => runs[1]!.resolve());
      expectReported(errors);
      expect(target()).toHaveAttribute("aria-pressed", "false");
      expectNotPending(target());
    });

    it("the only one: the old value shows; a TextField keeps the typed text", async () => {
      const errors = errorProbe();
      render(
        <ErrorWatch probe={errors}>
          <Toggle data-testid="target" pressedChangeAction={() => Promise.reject(abort())}>
            Bold
          </Toggle>
          <TextField
            aria-label="Title"
            defaultValue="Draft"
            valueCommitAction={() => Promise.reject(abort())}
          />
        </ErrorWatch>,
      );
      await press();
      expect(target()).toHaveAttribute("aria-pressed", "false");
      const field = screen.getByLabelText<HTMLInputElement>("Title");
      act(() => field.focus());
      fireEvent.change(field, { target: { value: "Report" } });
      fireEvent.keyDown(field, { key: "Enter" });
      await flushTasks(2);
      expect(field.value).toBe("Report");
      expect(field).toHaveAttribute("data-unsaved", "");
      expectReported(errors);
    });
  });

  describe("info", () => {
    it("scope: the ids of the event log providers, as in the entry of the same dispatch", async () => {
      const entries: EventLogEntry[] = [];
      const infos: ActionErrorInfo[] = [];
      render(
        <ActionErrorProvider onError={(_error, info) => infos.push(info)}>
          <EventLogProvider id="orders" onEvent={(entry) => entries.push(entry)}>
            <EventLogProvider id="row:42">
              <Toggle
                data-testid="target"
                aria-label="Star"
                pressedChangeAction={() => Promise.reject(new Error("failed"))}
              />
            </EventLogProvider>
          </EventLogProvider>
        </ActionErrorProvider>,
      );
      await press();
      expect(entries).toHaveLength(1);
      expect(infos).toEqual([{ component: entries[0]!.component, scope: entries[0]!.scope }]);
      expect(infos[0]).toEqual({ component: "Toggle", scope: ["orders", "row:42"] });
    });

    it("component: a part's action names the component, not the part", async () => {
      const errors = errorProbe();
      const fail = () => Promise.reject(new Error("failed"));
      render(
        <ErrorWatch probe={errors}>
          <Menu.Root defaultOpen>
            <Menu.Popup>
              <Menu.Item data-testid="target" action={fail}>
                Archive
              </Menu.Item>
            </Menu.Popup>
          </Menu.Root>
          <OTPField.Root length={1} completeAction={fail}>
            <OTPField.Input aria-label="Code" data-testid="code" />
          </OTPField.Root>
        </ErrorWatch>,
      );
      await press();
      await act(async () => {
        fireEvent.change(screen.getByTestId("code"), { target: { value: "1" } });
      });
      expect(errors.reported.mock.calls.map(([, info]) => info.component)).toEqual([
        "Menu",
        "OTPField",
      ]);
    });
  });

  describe("what is not an action error", () => {
    it("details.reject(): nothing is reported", async () => {
      const reportError = stubReportError();
      const errors = errorProbe();
      render(
        <ErrorWatch probe={errors}>
          <Button data-testid="target" action={async (details) => details.reject()}>
            Go
          </Button>
        </ErrorWatch>,
      );
      await press();
      expectReported(errors);
      expect(reportError).not.toHaveBeenCalled();
    });

    it("an `on*` handler's throw: reportError, not the provider", async () => {
      const reportError = stubReportError();
      const errors = errorProbe();
      const bug = new Error("handler bug");
      render(
        <ErrorWatch probe={errors}>
          <OTPField.Root
            length={2}
            onValueChange={() => {
              throw bug;
            }}
          >
            <OTPField.Input aria-label="Code" data-testid="code" />
          </OTPField.Root>
        </ErrorWatch>,
      );
      await act(async () => {
        fireEvent.change(screen.getByTestId("code"), { target: { value: "1" } });
      });
      expect(reportError).toHaveBeenCalledExactlyOnceWith(bug);
      expectReported(errors);
    });
  });
});
