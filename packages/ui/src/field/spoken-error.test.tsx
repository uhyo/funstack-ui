// An announced validation message is the text that Field.Error shows (#386, field-form.md 2.5). In a
// real engine: spoken-error.browser.test.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { onCleanup } from "../__tests__/browser-helpers.js";
import { flushTasks } from "../__tests__/helpers.js";
import { Form } from "../form/index.js";
import { shownText } from "../internal/form/shown-text.js";
import { NumberField } from "../number-field/index.js";
import { TextField } from "../text-field/index.js";
import { Field } from "./index.js";

const spoken = vi.fn<(message: string) => void>();
beforeEach(() => {
  spoken.mockClear();
  Object.defineProperty(Element.prototype, "ariaNotify", { value: spoken, configurable: true });
  onCleanup(() => {
    delete (Element.prototype as { ariaNotify?: unknown }).ariaNotify;
  });
});
const said = () => spoken.mock.calls.map(([message]) => message);

function Text({ children, submits = false }: { children?: ReactNode; submits?: boolean }) {
  return (
    <Form.Root action={() => {}}>
      <Field.Root name="title" required>
        <Field.Label>Title</Field.Label>
        <TextField defaultValue="Plan" valueCommitAction={() => {}} />
        {children ?? (
          <Field.Error>
            {({ validity }) => (validity.valueMissing ? "タイトルを入力してください" : "?")}
          </Field.Error>
        )}
      </Field.Root>
      {submits && <button type="submit">Send</button>}
    </Form.Root>
  );
}
const field = () => screen.getByRole<HTMLInputElement>("textbox");
async function emptyAndEnter() {
  act(() => field().focus());
  fireEvent.change(field(), { target: { value: "" } });
  await act(async () => void fireEvent.keyDown(field(), { key: "Enter" }));
  await flushTasks();
}

describe("the spoken message", () => {
  it("Enter that commits an invalid text: the words of a function child", async () => {
    render(<Text />);
    await emptyAndEnter();
    expect(said()).toEqual(["タイトルを入力してください"]);
  });

  it("a submission with the focus already in the field, each time", async () => {
    render(<Text submits />);
    act(() => field().focus());
    fireEvent.change(field(), { target: { value: "" } });
    for (let i = 1; i <= 2; i++) {
      await act(async () => field().form!.requestSubmit());
      await flushTasks();
      expect(said()).toEqual(Array(i).fill("タイトルを入力してください"));
    }
  });

  it("without a function: the message, as before", async () => {
    render(
      <Text>
        <Field.Error />
      </Text>,
    );
    await emptyAndEnter();
    expect(said()).toEqual([field().validationMessage]);
  });

  it("an icon alone: the message", async () => {
    render(
      <Text>
        <Field.Error>
          <svg aria-hidden="true">
            <title>Warning</title>
          </svg>
        </Field.Error>
      </Text>,
    );
    await emptyAndEnter();
    expect(said()).toEqual([field().validationMessage]);
  });

  it("a step that validate refuses: what the new number shows, not the text of the one before", async () => {
    render(
      <Field.Root name="n" validate={(value) => (Number(value) > 10 ? `over:${value}` : null)}>
        <NumberField.Root defaultValue={10} valueCommitAction={() => {}}>
          <NumberField.Input aria-label="N" />
        </NumberField.Root>
        <Field.Error>{({ messages }) => <b>{messages.map((m) => `Shown ${m}`)}</b>}</Field.Error>
      </Field.Root>,
    );
    act(() => field().focus());
    await act(async () => void fireEvent.keyDown(field(), { key: "ArrowUp" }));
    await flushTasks();
    expect(said()).toEqual(["11", "Shown over:11"]); // the step itself first
  });
});

it("shownText: blocks apart, inline together, no hidden or aria-hidden content, images by name", () => {
  render(
    <div data-testid="e">
      <span aria-hidden="true">!</span>
      <ul>
        <li>One</li>
        <li>
          T<b>w</b>o
        </li>
      </ul>
      <span hidden>no</span>
      <span style={{ visibility: "hidden" }}>no</span>
      a<br />b <img alt="Picture" /> <i role="img" aria-label="Icon" />
    </div>,
  );
  expect(shownText(screen.getByTestId("e"))).toBe("One Two a b Picture Icon");
});
