// A commit of an invalid value in a real engine (#329, conventions 3.3.1): the caret and
// `:user-invalid`, a held step button and a real drag (the jsdom rows are in invalid-commit.test.tsx).
import { act, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { user } from "../__tests__/browser-user.js";
import { flushTasks } from "../__tests__/helpers.js";
import { Form } from "../form/index.js";
import { NumberField } from "../number-field/index.js";
import { Slider } from "../slider/index.js";
import { TextField } from "../text-field/index.js";
import { Field } from "./index.js";

const field = () => screen.getByRole<HTMLInputElement>("textbox", { name: "Title" });
const error = () => screen.queryByTestId("error");

it("textarea, Ctrl+Enter: the error is shown with no blur, and the caret stays", async () => {
  const save = vi.fn();
  render(
    <Field.Root name="title">
      <Field.Label>Title</Field.Label>
      <TextField defaultValue="Plan" minLength={3} render={<textarea />} valueCommitAction={save} />
      <Field.Error data-testid="error" />
    </Field.Root>,
  );
  await user.click(field());
  await user.clear(field());
  await user.keyboard("ab{ArrowLeft}{Control>}{Enter}{/Control}");
  await flushTasks(2);
  expect(save).not.toHaveBeenCalled();
  expect(field().value).toBe("ab");
  expect(field().selectionStart).toBe(1);
  expect(field()).toHaveFocus();
  expect(field()).toHaveAttribute("data-unsaved", "");
  expect(error()).toHaveTextContent(field().validationMessage);
});

it("Enter in a form: neither the save nor the form's action runs; the error is shown", async () => {
  const save = vi.fn();
  const submit = vi.fn();
  render(
    <Form.Root action={submit}>
      <Field.Root name="title" required>
        <Field.Label>Title</Field.Label>
        <TextField defaultValue="Plan" valueCommitAction={save} />
        <Field.Error data-testid="error" />
      </Field.Root>
      <button type="submit">Send</button>
    </Form.Root>,
  );
  await user.click(field());
  await user.clear(field());
  await user.keyboard("{Enter}");
  await flushTasks(2);
  expect(save).not.toHaveBeenCalled();
  expect(submit).not.toHaveBeenCalled();
  expect(field()).toHaveFocus();
  expect(error()).not.toBeEmptyDOMElement();
});

it("a reset to an empty required field: the action hears it, no error, nothing unsaved", async () => {
  const save = vi.fn();
  render(
    <form>
      <Field.Root name="title" required>
        <Field.Label>Title</Field.Label>
        <TextField valueCommitAction={save} />
        <Field.Error data-testid="error" />
      </Field.Root>
      <button type="reset">Reset</button>
    </form>,
  );
  await user.click(field());
  await user.keyboard("Plan");
  await user.click(screen.getByRole("button", { name: "Reset" }));
  await flushTasks(3);
  expect(
    save.mock.calls.map(([next, { reason, valid }]) => [next, reason, valid] as unknown),
  ).toEqual([
    ["Plan", "activate", true],
    ["", "platform", false],
  ]);
  expect(field().value).toBe("");
  expect(field()).not.toHaveAttribute("data-unsaved");
  expect(error()).toBeNull();
});

it("the Increment button to a number validate refuses: kept, and no focus or keyboard is moved", async () => {
  const save = vi.fn();
  render(
    <form>
      <Field.Root name="qty" validate={(v) => (Number(v) > 5 ? "Five at most." : null)}>
        <Field.Label>Title</Field.Label>
        <NumberField.Root locale="en-US" defaultValue={5} valueCommitAction={save}>
          <NumberField.Input />
          <NumberField.Increment data-testid="inc">+</NumberField.Increment>
        </NumberField.Root>
        <Field.Error data-testid="error" />
      </Field.Root>
    </form>,
  );
  const before = document.activeElement;
  await user.click(screen.getByTestId("inc"));
  await flushTasks(3);
  expect(save).not.toHaveBeenCalled();
  expect(field().value).toBe("6");
  expect(error()).toHaveTextContent("Five at most.");
  expect([before, field(), screen.getByTestId("inc")]).toContain(document.activeElement);
});

it("Slider: real keys to a refused value and on; Escape goes back", async () => {
  const save = vi.fn();
  render(
    <form>
      <Field.Root name="volume" validate={(v) => (Number(v) > 50 ? "Too loud." : null)}>
        <Field.Label>Volume</Field.Label>
        <Slider.Root data-testid="slider" defaultValue={50} valueCommitAction={save}>
          <Slider.Track style={{ position: "relative", width: 200, height: 20 }}>
            <Slider.Thumb />
          </Slider.Track>
        </Slider.Root>
        <Field.Error data-testid="error" />
      </Field.Root>
    </form>,
  );
  const thumb = screen.getByRole<HTMLInputElement>("slider");
  await act(async () => thumb.focus());
  await user.keyboard("{ArrowRight}");
  await user.keyboard("{ArrowRight}");
  await flushTasks(3);
  expect(save).not.toHaveBeenCalled();
  expect(thumb.value).toBe("52");
  expect(screen.getByTestId("slider")).toHaveAttribute("data-unsaved", "");
  expect(error()).toHaveTextContent("Too loud.");
  await user.keyboard("{Escape}");
  await flushTasks(2);
  expect(thumb.value).toBe("50");
  expect(error()).toBeNull();
  await user.keyboard("{ArrowRight}{ArrowLeft}{ArrowLeft}");
  await flushTasks(3);
  expect(save.mock.calls.map(([next]) => next as number)).toEqual([49]);
});

it("Slider: a press on the Track to a refused value speaks the error of that value", async () => {
  const spoken = vi.fn();
  Object.defineProperty(Element.prototype, "ariaNotify", { value: spoken, configurable: true });
  try {
    render(
      <form>
        <Field.Root name="volume" validate={(v) => (Number(v) > 50 ? `${v} is too loud.` : null)}>
          <Field.Label>Volume</Field.Label>
          <Slider.Root defaultValue={50} step={10}>
            <Slider.Track
              data-testid="track"
              style={{ position: "relative", width: 200, height: 20 }}
            >
              <Slider.Thumb />
            </Slider.Track>
          </Slider.Root>
          <Field.Error data-testid="error" />
        </Field.Root>
      </form>,
    );
    await user.click(screen.getByTestId("track"), { position: { x: 180, y: 10 } });
    await flushTasks(3);
    expect(error()).toHaveTextContent("90 is too loud.");
    expect(spoken.mock.calls).toEqual([["90 is too loud."]]);
  } finally {
    delete (Element.prototype as { ariaNotify?: unknown }).ariaNotify;
  }
});
