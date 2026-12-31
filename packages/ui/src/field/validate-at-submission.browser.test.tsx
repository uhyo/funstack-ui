// The check at the submission (field-form.md 2.1, #349) with the browser's own validation: a refused value
// that no event told of is not posted, and the error shows and gets the focus as after any other
// refused submission, without the browser's bubble. The rows for every control are in the jsdom file.
import { render, screen } from "@testing-library/react";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { leaveActEnvironment, sleep } from "../__tests__/browser-helpers.js";
import { onCleanup } from "../__tests__/cleanups.js";
import { Form } from "../form/index.js";
import { NumberField } from "../number-field/index.js";
import { Field } from "./index.js";

const rule = (value: string) => (value === "13" ? "Refused" : null);

it.each([
  ["form", "Field.Control", "click"],
  ["form", "Field.Control", "enter"],
  ["form", "Field.Control", "requestSubmit"],
  ["Form.Root", "Field.Control", "click"],
  ["Form.Root", "NumberField", "click"],
] as const)("%s, %s, %s", async (kind, control, how) => {
  onCleanup(leaveActEnvironment());
  const posted = vi.fn<(value: unknown) => void>();
  function App() {
    const [value, setValue] = useState(1);
    const content = (
      <>
        <Field.Root name="a" validate={rule} data-testid="field">
          <Field.Label>A</Field.Label>
          {control === "NumberField" ? (
            <NumberField.Root value={value}>
              <NumberField.Input />
            </NumberField.Root>
          ) : (
            <Field.Control
              value={value}
              onChange={(event) => setValue(Number(event.target.value))}
            />
          )}
          <Field.Error data-testid="error" />
        </Field.Root>
        <button type="button" onClick={() => setValue(value === 13 ? 2 : 13)}>
          Load
        </button>
        <button type="submit">Save</button>
      </>
    );
    return kind === "form" ? (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          posted(new FormData(event.currentTarget).get("a"));
        }}
      >
        {content}
      </form>
    ) : (
      <Form.Root autoReset={false} action={(data: FormData) => posted(data.get("a"))}>
        {content}
      </Form.Root>
    );
  }
  render(<App />);
  await sleep(50);
  const input = () => screen.getByLabelText<HTMLInputElement>("A");
  const save = async () => {
    if (how === "click") await userEvent.click(screen.getByText("Save"));
    else if (how === "requestSubmit") input().form!.requestSubmit();
    else {
      input().focus();
      await userEvent.keyboard("{Enter}");
    }
    await sleep(50);
  };
  await userEvent.click(screen.getByText("Load"));
  await sleep(50);
  expect(screen.queryByTestId("error")).toBeNull();
  const bubbles: boolean[] = [];
  const last = (event: Event) => void setTimeout(() => bubbles.push(!event.defaultPrevented));
  document.addEventListener("invalid", last, true);
  onCleanup(() => document.removeEventListener("invalid", last, true));
  await save();
  expect(posted).not.toHaveBeenCalled();
  expect(screen.getByTestId("error").textContent).toBe("Refused");
  expect(screen.getByTestId("field").hasAttribute("data-invalid")).toBe(true);
  expect(document.activeElement).toBe(input());
  expect(bubbles.length).toBeGreaterThan(0);
  expect(bubbles).not.toContain(true);
  if (how === "requestSubmit") return;
  // The app corrects the value: the next submission is not blocked by the answer before.
  await userEvent.click(screen.getByText("Load"));
  await sleep(50);
  await save();
  expect(posted.mock.calls).toEqual([["2"]]);
  expect(screen.queryByTestId("error")).toBeNull();
});

it("the button's own onClick corrects a refused value, in state: it is posted at once", async () => {
  onCleanup(leaveActEnvironment());
  const posted = vi.fn<(value: unknown) => void>();
  function App() {
    const [value, setValue] = useState(13);
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          posted(new FormData(event.currentTarget).get("a"));
        }}
      >
        <Field.Root name="a" validate={rule}>
          <Field.Control value={value} onChange={() => {}} />
          <Field.Error data-testid="error" />
        </Field.Root>
        <button type="submit" onClick={() => setValue(2)}>
          Save
        </button>
      </form>
    );
  }
  render(<App />);
  await sleep(50);
  await userEvent.click(screen.getByText("Save"));
  await sleep(50);
  expect(posted.mock.calls).toEqual([["2"]]);
  expect(screen.queryByTestId("error")).toBeNull();
});
