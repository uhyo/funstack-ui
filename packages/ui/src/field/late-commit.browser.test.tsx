// Refused values in real engines (#329, conventions 3.3.1): one that becomes valid through another
// field, and the step base of NumberField (the jsdom rows are in late-commit.test.tsx).
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { centre, mouse } from "../__tests__/browser-commands.js";
import { onCleanup, sleep } from "../__tests__/browser-helpers.js";
import { user } from "../__tests__/browser-user.js";
import { flushTasks } from "../__tests__/helpers.js";
import { NumberField } from "../number-field/index.js";
import type { NumberFieldRootProps } from "../number-field/index.js";
import { RadioGroup } from "../radio-group/index.js";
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

it("`validate` outside a form gets the files and the options that a form would post", async () => {
  type Seen = [string, string[]];
  const control = (seen: Seen[], children: ReactNode) => (
    <Field.Root
      name="n"
      validate={(value, formData) => {
        const all = formData.getAll("n");
        seen.push([value, all.map((v) => (typeof v === "string" ? v : `${v.name}:${v.size}`))]);
        return null;
      }}
    >
      {children}
    </Field.Root>
  );
  const last: Seen[] = [];
  for (const Wrap of ["form", "div"] as const) {
    const files: Seen[] = [];
    const options: Seen[] = [];
    const view = render(
      <>
        <Wrap>{control(files, <Field.Control type="file" multiple data-testid="file" />)}</Wrap>
        <Wrap>
          {control(
            options,
            <Field.Control
              render={
                <select multiple defaultValue={["a", "b", "c"]}>
                  <option>a</option>
                  <option disabled>b</option>
                  <option>c</option>
                </select>
              }
            />,
          )}
        </Wrap>
      </>,
    );
    expect(files.at(-1)).toEqual(["", [":0"]]);
    const data = new DataTransfer();
    data.items.add(new File(["x"], "1.txt"));
    data.items.add(new File(["yz"], "2.txt"));
    const input = screen.getByTestId<HTMLInputElement>("file");
    input.files = data.files;
    act(() => void input.dispatchEvent(new Event("change", { bubbles: true })));
    await flushTasks(2);
    last.push(files.at(-1)!, options.at(-1)!);
    view.unmount();
  }
  expect(last.slice(0, 2)).toEqual([
    ["", ["1.txt:1", "2.txt:2"]],
    ["a", ["a", "c"]],
  ]);
  expect(last.slice(2)).toEqual(last.slice(0, 2));
});

describe("waits while the user is in the middle of something else", () => {
  const save = vi.fn();
  beforeEach(() => void save.mockReset());
  afterEach(() => mouse.releaseHeld());

  /** N must be below the limit, which the other control sets at every change. */
  function Limit({ form, other }: { form: boolean; other: "input" | "TextField" | "number" }) {
    const [max, setMax] = useState("5");
    const Wrap = form ? "form" : "div";
    const props = { "aria-label": "Max", value: max } as const;
    return (
      <>
        <Wrap>
          <Field.Root
            name="n"
            validate={(v) => (Number(v) > Number(max) ? `At most ${max}` : null)}
          >
            <Field.Label>N</Field.Label>
            <TextField defaultValue="3" valueCommitAction={(next) => save(next, max)} />
            <Field.Error data-testid="error" />
          </Field.Root>
          {other === "TextField" ? (
            <TextField
              {...props}
              valueCommitAction={setMax}
              onInput={(event) => setMax(event.currentTarget.value)}
            />
          ) : (
            <input
              {...props}
              type={other === "number" ? "number" : "text"}
              onChange={(event) => setMax(event.currentTarget.value)}
            />
          )}
        </Wrap>
        <button type="button">out</button>
      </>
    );
  }
  const max = () => screen.getByLabelText("Max");

  it.each([true, false])("typing 100 on the way to 15 or 25, in a form: %s", async (form) => {
    for (const other of ["input", "TextField", "number"] as const) {
      save.mockReset();
      const view = render(<Limit form={form} other={other} />);
      await retype("N", "20");
      await user.click(screen.getByText("out"));
      await flushTasks(2);
      await user.click(max());
      await user.clear(max());
      await user.keyboard("100");
      await flushTasks(2);
      expect(save).not.toHaveBeenCalled();
      await user.keyboard("{Backspace}{Backspace}5");
      await user.click(screen.getByText("out"));
      await flushTasks(3);
      expect(save).not.toHaveBeenCalled();
      expect(screen.getByTestId("error")).toHaveTextContent("At most 15");

      await user.click(max());
      await user.clear(max());
      await user.keyboard("25");
      await user.click(screen.getByText("out"));
      await flushTasks(3);
      expect(save.mock.calls).toEqual([["20", "25"]]);
      expect(screen.queryByTestId("error")).toBeNull();
      view.unmount();
    }
  });

  /** a + b must be at most 100; a adopts every step. */
  function Sum({ kind, form = true }: { kind: "slider" | "number"; form?: boolean }) {
    const [a, setA] = useState(50);
    const Wrap = form ? "form" : "div";
    return (
      <Wrap>
        <Field.Root name="b" validate={(b) => (a + Number(b) > 100 ? "Too much" : null)}>
          <Field.Label>N</Field.Label>
          <TextField defaultValue="40" valueCommitAction={(next) => save("b", next)} />
          <Field.Error data-testid="error" />
        </Field.Root>
        {kind === "slider" ? (
          <Slider.Root
            value={a}
            valueChangeAction={(next) => setA(next)}
            valueCommitAction={(next) => save("a", next)}
          >
            <Slider.Track
              data-testid="track"
              style={{ position: "relative", width: 200, height: 20 }}
            >
              <Slider.Thumb aria-label="a" />
            </Slider.Track>
          </Slider.Root>
        ) : (
          <NumberField.Root
            value={a}
            valueChangeAction={(next) => setA(next ?? 0)}
            valueCommitAction={(next) => save("a", next)}
          >
            <NumberField.Input aria-label="A" />
            <NumberField.Decrement data-testid="dec">-</NumberField.Decrement>
          </NumberField.Root>
        )}
      </Wrap>
    );
  }
  const at = (percent: number) => centre(screen.getByTestId("track"), { x: percent * 2, y: 10 });
  const saved = () => save.mock.calls.map(([name]) => name as string);

  it.each([true, false])(
    "a drag through valid values that ends on a refusing one, in a form: %s",
    async (form) => {
      render(<Sum kind="slider" form={form} />);
      await retype("N", "60");
      // The press that blurs the text begins before the refusal.
      let p = at(50);
      await mouse.down(p.x, p.y);
      await flushTasks(2);
      // The error waits for the release (field-form.md 2.4.1).
      expect(screen.queryByTestId("error")).toBeNull();
      p = at(20);
      await mouse.move(p.x, p.y);
      await flushTasks(4);
      expect(Number(thumb("a").value)).toBeLessThan(40);
      expect(saved()).toEqual([]);
      p = at(70);
      await mouse.move(p.x, p.y);
      await flushTasks(4);
      await mouse.up(p.x, p.y);
      await flushTasks(4);
      expect(saved()).toEqual(["a"]);
      expect(screen.getByTestId("error")).toHaveTextContent("Too much");

      p = at(70);
      await mouse.down(p.x, p.y);
      p = at(20);
      await mouse.move(p.x, p.y);
      await flushTasks(4);
      expect(saved()).toEqual(["a"]);
      await mouse.up(p.x, p.y);
      await flushTasks(4);
      expect(saved()).toEqual(["a", "a", "b"]);
      expect(screen.queryByTestId("error")).toBeNull();
    },
  );

  it("a held step button: saved after the release, the changed number first", async () => {
    render(<Sum kind="number" />);
    // The press takes no focus from the text.
    await retype("N", "52{Enter}");
    const p = centre(screen.getByTestId("dec"));
    await mouse.down(p.x, p.y);
    await act(() => sleep(700));
    expect(Number(box("A").value)).toBeLessThan(48);
    expect(saved()).toEqual([]);
    await mouse.up(p.x, p.y);
    await flushTasks(4);
    expect(saved()).toEqual(["a", "b"]);
  });

  it("a held key", async () => {
    render(<Sum kind="number" />);
    await retype("N", "51{Enter}");
    await user.click(box("A"));
    await user.keyboard("{ArrowDown>}");
    await flushTasks(4);
    expect(saved()).toEqual(["a"]);
    await user.keyboard("{/ArrowDown}");
    await flushTasks(4);
    expect(saved()).toEqual(["a", "b"]);
  });

  it("a held arrow key that moves the focus through a radio group", async () => {
    function App() {
      const [limit, setLimit] = useState("a");
      return (
        <>
          <Field.Root name="n" validate={() => (limit === "b" ? null : "Only with b")}>
            <Field.Label>N</Field.Label>
            <TextField defaultValue="x" valueCommitAction={(next) => save("n", next)} />
          </Field.Root>
          <RadioGroup.Root
            aria-label="limit"
            value={limit}
            valueChangeAction={(next) => setLimit(next ?? "")}
          >
            {["a", "b", "c"].map((v) => (
              <RadioGroup.Item key={v} value={v} aria-label={v} />
            ))}
          </RadioGroup.Root>
        </>
      );
    }
    vi.spyOn(console, "warn").mockImplementation(() => {});
    onCleanup(() => vi.restoreAllMocks());
    render(<App />);
    await retype("N", "y{Enter}");
    act(() => screen.getByRole("radio", { name: "a" }).focus());
    await user.keyboard("{ArrowDown>}");
    await flushTasks(4);
    expect(screen.getByRole("radio", { name: "b" })).toHaveFocus();
    expect(saved()).toEqual([]);
    await user.keyboard("{/ArrowDown}");
    await flushTasks(4);
    expect(saved()).toEqual(["n"]);
  });

  it("a click that corrects by its blur and then unmounts the form: both are saved", async () => {
    function App() {
      const [open, setOpen] = useState(true);
      const [start, setStart] = useState("5");
      return (
        <>
          {/* First: the error that goes away must not move it under the pointer. */}
          <button type="button" onClick={() => setOpen(false)}>
            Close
          </button>
          {open && (
            <form>
              <Field.Root
                name="end"
                validate={(end) => (Number(end) < Number(start) ? "Order" : null)}
              >
                <Field.Label>End</Field.Label>
                <TextField defaultValue="9" valueCommitAction={(next) => save("end", next)} />
                <Field.Error />
              </Field.Root>
              <TextField
                aria-label="Start"
                value={start}
                valueCommitAction={(next) => {
                  save("start", next);
                  setStart(next);
                }}
              />
            </form>
          )}
        </>
      );
    }
    render(<App />);
    await retype("End", "3{Enter}");
    await retype("Start", "1");
    const p = centre(screen.getByText("Close"));
    await mouse.down(p.x, p.y);
    await sleep(80);
    await mouse.up(p.x, p.y);
    await flushTasks(3);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(saved()).toEqual(["start", "end"]);
  });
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

  it.each([true, false])(
    "a default off the grid blocks the submission, visibly (a Field: %s)",
    async (inField) => {
      const error = vi.spyOn(console, "error").mockImplementation(() => {});
      const submit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
      const number = (
        <NumberField.Root name="n" defaultValue={0.12} step={0.05} locale="en-US">
          <NumberField.Input {...(!inField && { "aria-label": "N" })} />
        </NumberField.Root>
      );
      render(
        <form onSubmit={submit}>
          {inField ? (
            <Field.Root name="n">
              <Field.Label>N</Field.Label>
              {number}
              <Field.Error data-testid="error" />
            </Field.Root>
          ) : (
            number
          )}
          <button type="submit">Send</button>
        </form>,
      );
      expect(error.mock.calls).toEqual([[expect.stringContaining("does not fit `step`")]]);
      error.mockRestore();
      const invalid = vi.fn((event: Event) => event.defaultPrevented);
      window.addEventListener("invalid", invalid, true);
      onCleanup(() => window.removeEventListener("invalid", invalid, true));
      expect(screen.queryByTestId("error")).toBeNull();
      await user.click(screen.getByText("Send"));
      await flushTasks(2);
      expect(submit).not.toHaveBeenCalled();
      // The visible input reports: the browser's bubble, or the Field's error.
      expect(invalid.mock.calls.map(([event]) => event.target)).toContain(box());
      expect(box()).toHaveFocus();
      expect(box().validationMessage).toBe(hidden().validationMessage);
      expect(box().validationMessage).not.toBe("");
      if (inField)
        expect(screen.getByTestId("error")).toHaveTextContent(hidden().validationMessage);
      await retype("N", "0.15{Enter}");
      await flushTasks(2);
      expect(submit).toHaveBeenCalledTimes(1);
    },
  );
});
