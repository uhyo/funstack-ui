// SPIKE #206 S3(c), (e): the narrower rule's case 3 (uncontrolled with an action).
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import { ErrorCatcher, deferred, flushTasks } from "../__tests__/helpers.js";
import { Toggle } from "../toggle/index.js";

it("S3(c) sync throw: boundary once; reject() before return: nothing", async () => {
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  const reportError = vi.fn();
  vi.stubGlobal("reportError", reportError);
  const caught = vi.fn();
  render(
    <ErrorCatcher onError={caught}>
      <Toggle
        data-testid="t"
        pressedChangeAction={() => {
          throw new Error("sync");
        }}
      >
        t
      </Toggle>
    </ErrorCatcher>,
  );
  await act(async () => screen.getByTestId("t").click());
  await flushTasks(2);
  const thrown = { caught: caught.mock.calls.length, reported: reportError.mock.calls.length };
  render(
    <Toggle data-testid="r" pressedChangeAction={(_n, d) => d.reject()}>
      r
    </Toggle>,
  );
  await act(async () => screen.getByTestId("r").click());
  await flushTasks(2);
  const rejected = {
    pressed: screen.getByTestId("r").getAttribute("aria-pressed"),
    pending: screen.getByTestId("r").hasAttribute("data-pending"),
    reported: reportError.mock.calls.length,
  };
  consoleError.mockRestore();
  expect.fail("S3C " + JSON.stringify({ thrown, rejected }));
});

it("S3(e) no React warning for setOptimistic after the action's prefix (async action, uncontrolled)", async () => {
  const consoleError = vi.spyOn(console, "error");
  const d = deferred();
  function App() {
    const [x, setX] = useState(0);
    return (
      <Toggle
        data-testid="t"
        pressedChangeAction={async () => {
          setX(x + 1);
          await d.promise;
        }}
      >
        {String(x)}
      </Toggle>
    );
  }
  render(<App />);
  await act(async () => screen.getByTestId("t").click());
  const during = {
    pressed: screen.getByTestId("t").getAttribute("aria-pressed"),
    pending: screen.getByTestId("t").hasAttribute("data-pending"),
  };
  await act(async () => d.resolve());
  await flushTasks(2);
  expect.fail(
    "S3E " +
      JSON.stringify({
        during,
        after: screen.getByTestId("t").getAttribute("aria-pressed"),
        errors: consoleError.mock.calls.map((c) => String(c[0]).slice(0, 120)),
      }),
  );
});
