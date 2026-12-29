// Refused values in real engines (#329, conventions 3.3.1): one that becomes valid through another
// field, and the step base of NumberField (the jsdom rows are in late-commit.test.tsx).
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import { flushSync } from "react-dom";
import { describe, expect, it, vi } from "vitest";
import { user } from "../__tests__/browser-user.js";
import { flushTasks } from "../__tests__/helpers.js";
import { NumberField } from "../number-field/index.js";
import type { NumberFieldRootProps } from "../number-field/index.js";
import { Slider } from "../slider/index.js";
import { TextField } from "../text-field/index.js";
import { Field } from "./index.js";

const box = (name = "N") => screen.getByRole<HTMLInputElement>("textbox", { name });
const thumb = (name: string) => screen.getByRole<HTMLInputElement>("slider", { name });
const hidden = () => document.querySelector<HTMLInputElement>('input[type="number"]')!;
const retype = async (name: string, text: string) => {
  await user.click(box(name));
  await user.clear(box(name));
  await user.keyboard(text);
};

it.each(["{Tab}", "{Enter}"])(
  "text: Start is changed and left with %s, then End is saved",
  async (key) => {
    const calls: string[] = [];
    render(
      <form onSubmit={(event) => event.preventDefault()}>
        <Field.Root
          name="end"
          validate={(end, data) =>
            Number(end) < Number(data.get("start")) ? "End before start" : null
          }
        >
          <Field.Label>End</Field.Label>
          <TextField
            defaultValue="19"
            valueCommitAction={(next) => void calls.push(`end ${next}`)}
          />
          <Field.Error data-testid="error" />
        </Field.Root>
        <Field.Root name="start">
          <Field.Label>Start</Field.Label>
          <TextField
            defaultValue="15"
            valueCommitAction={(next) => void calls.push(`start ${next}`)}
          />
          <Field.Error />
        </Field.Root>
      </form>,
    );
    await retype("End", "13");
    await user.tab();
    await flushTasks(2);
    expect(calls).toEqual([]);
    expect(screen.getByTestId("error")).toHaveTextContent("End before start");

    await retype("Start", "12");
    await flushTasks(2);
    // "1" and "12" both accept End: nothing before Start is done.
    expect(calls).toEqual([]);
    await user.keyboard(key);
    await flushTasks(3);
    expect(calls).toEqual(["start 12", "end 13"]);
    expect(screen.queryByTestId("error")).toBeNull();
    expect(box("End")).not.toHaveAttribute("data-unsaved");
  },
);

it("Slider: a thumb at its end is saved when the other slider makes room", async () => {
  const save = vi.fn();
  render(
    <form>
      {["a", "b"].map((name) => (
        <Field.Root
          key={name}
          name={name}
          validate={(_, data) =>
            Number(data.get("a")) + Number(data.get("b")) > 100 ? "Too much" : null
          }
        >
          <Slider.Root
            defaultValue={50}
            data-testid={name}
            valueCommitAction={(value) => save(name, value)}
          >
            <Slider.Track>
              <Slider.Thumb aria-label={name} />
            </Slider.Track>
          </Slider.Root>
          <Field.Error data-testid={`error-${name}`} />
        </Field.Root>
      ))}
    </form>,
  );
  act(() => thumb("b").focus());
  await user.keyboard("{End}");
  await flushTasks(2);
  expect(save).not.toHaveBeenCalled();
  act(() => thumb("a").focus());
  await user.keyboard("{Home}");
  await flushTasks(3);
  expect(save.mock.calls).toEqual([
    ["a", 0],
    ["b", 100],
  ]);
  expect(screen.queryByTestId("error-b")).toBeNull();
  expect(screen.getByTestId("b")).not.toHaveAttribute("data-unsaved");
});

describe("NumberField: which numbers fit", () => {
  function Price({ save, ...props }: { save: (n: number | null) => void } & NumberFieldRootProps) {
    return (
      <form data-testid="form">
        <Field.Root name="n">
          <Field.Label>N</Field.Label>
          <NumberField.Root
            locale="en-US"
            valueCommitAction={(next) => save(next)}
            {...(props as object)}
          >
            <NumberField.Input />
            <NumberField.Increment>+</NumberField.Increment>
          </NumberField.Root>
          <Field.Error data-testid="error" />
        </Field.Root>
        <button type="reset">Reset</button>
      </form>
    );
  }
  const percent = { style: "percent", maximumFractionDigits: 1 } as const;
  const usd = { style: "currency", currency: "USD" } as const;

  it.each<[Partial<NumberFieldRootProps>, string, number, boolean]>([
    // No `step`: no constraint.
    [{ defaultValue: 19.99 }, "25", 25, true],
    [{ defaultValue: 2 }, "1.5", 1.5, true],
    [{ min: 0 }, "1.5", 1.5, true],
    [{ format: usd }, "9.99", 9.99, true],
    [{ format: percent }, "12.5%", 0.125, true],
    // A `step` counts from `min`, or 0, and never from the default value.
    [{ defaultValue: 19.99, step: 1 }, "25", 25, true],
    [{ defaultValue: 0.12, step: 0.05 }, "0.35", 0.35, true],
    [{ defaultValue: 0.12, step: 0.05 }, "0.17", 0.17, false],
    [{ defaultValue: 19.99, step: 1 }, "20.99", 20.99, false],
    [{ defaultValue: 3, step: 2, min: 1 }, "5", 5, true],
    [{ defaultValue: 3, step: 2, min: 1 }, "6", 6, false],
  ])("%j, typed %s", async (props, text, value, fits) => {
    const save = vi.fn();
    render(<Price save={save} {...props} />);
    await retype("N", `${text}{Enter}`);
    await flushTasks(2);
    expect(save.mock.calls).toEqual(fits ? [[value]] : []);
    expect(hidden().value).toBe(String(value));
    expect(hidden().validity.stepMismatch).toBe(!fits);
    expect(box().validity.valid).toBe(fits);
    expect(screen.queryByTestId("error") === null).toBe(fits);
  });

  it.each([undefined, 1])("keys and buttons from 19.99, step %s", async (step) => {
    const save = vi.fn();
    render(<Price save={save} defaultValue={19.99} {...(step !== undefined && { step })} />);
    await user.click(box());
    await user.keyboard("{ArrowUp}{ArrowUp}");
    await user.click(screen.getByRole("button", { name: /Increase/ }));
    await flushTasks(2);
    expect(save.mock.calls).toEqual([[20], [21], [22]]);
    expect(hidden().validity.valid).toBe(true);
  });

  it("a reset button: the default is back, and the steps still count from 0", async () => {
    const save = vi.fn();
    render(<Price save={save} defaultValue={0.1} step={0.05} />);
    await retype("N", "0.35{Enter}");
    await user.click(screen.getByText("Reset"));
    await flushTasks(3);
    expect(hidden().value).toBe("0.1");
    expect(box().value).toBe("0.1");
    save.mockClear();
    await retype("N", "0.35{Enter}");
    await flushTasks(2);
    expect(save.mock.calls).toEqual([[0.35]]);
    // Untouched: the reset does nothing, and the number is still there afterwards.
    await user.click(screen.getByText("Reset"));
    await user.click(screen.getByText("Reset"));
    await flushTasks(3);
    expect(hidden().value).toBe("0.1");
    expect(new FormData(screen.getByTestId<HTMLFormElement>("form")).get("n")).toBe("0.1");
  });

  it("a cancelled reset leaves the number and the step base alone", async () => {
    const save = vi.fn();
    render(<Price save={save} defaultValue={0.12} step={0.05} />);
    const form = screen.getByTestId<HTMLFormElement>("form");
    form.addEventListener("reset", (event) => event.preventDefault(), { once: true });
    await user.click(screen.getByText("Reset"));
    await flushTasks(3);
    expect(hidden().value).toBe("0.12");
    expect(hidden()).not.toHaveAttribute("value");
    await retype("N", "0.35{Enter}");
    await flushTasks(2);
    expect(save.mock.calls).toEqual([[0.35]]);
  });

  it("a reset listener that renders: the form holds the default right after the reset", async () => {
    let posted: unknown;
    function App() {
      const [resets, setResets] = useState(0);
      return (
        <form
          data-resets={resets}
          onReset={(event) => {
            const form = event.currentTarget;
            flushSync(() => setResets((n) => n + 1));
            setTimeout(() => (posted = new FormData(form).get("n")));
          }}
        >
          <NumberField.Root name="n" defaultValue={0.1} step={0.05} locale="en-US" data-n={resets}>
            <NumberField.Input aria-label="N" />
          </NumberField.Root>
          <button type="reset">Reset</button>
        </form>
      );
    }
    render(<App />);
    await user.click(screen.getByText("Reset"));
    await flushTasks(3);
    expect(posted).toBe("0.1");
    expect(hidden().value).toBe("0.1");
  });

  it("a raised `max`: the message names the new one, then the number is saved", async () => {
    const save = vi.fn();
    const { rerender } = render(<Price save={save} defaultValue={5} max={10} />);
    await retype("N", "50{Enter}");
    await flushTasks(2);
    const before = screen.getByTestId("error").textContent;
    await act(async () => rerender(<Price save={save} defaultValue={5} max={20} />));
    await flushTasks(2);
    expect(screen.getByTestId("error").textContent).toBe(hidden().validationMessage);
    expect(screen.getByTestId("error").textContent).not.toBe(before);
    await act(async () => rerender(<Price save={save} defaultValue={5} max={100} />));
    await flushTasks(2);
    expect(screen.queryByTestId("error")).toBeNull();
    expect(save.mock.calls).toEqual([[50]]);
  });

  it("a default that is off the grid is the consumer's: it is invalid, as with a `min`", () => {
    render(<Price save={() => {}} defaultValue={0.12} step={0.05} />);
    expect(hidden().value).toBe("0.12");
    expect(hidden().validity.stepMismatch).toBe(true);
    expect(screen.queryByTestId("error")).toBeNull();
  });
});
