// An announced validation message is the text that Field.Error shows (#386, field-form.md 2.5): real
// keys, a real submission, and a press of a step button, which holds the error before it (2.4.1).
import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { user } from "../__tests__/browser-user.js";
import { onCleanup } from "../__tests__/browser-helpers.js";
import { flushTasks } from "../__tests__/helpers.js";
import { settle } from "../__tests__/browser-helpers.js";
import { Form } from "../form/index.js";
import { NumberField } from "../number-field/index.js";
import { TextField } from "../text-field/index.js";
import { Field } from "./index.js";

const spoken = vi.fn<(message: string) => void>();
beforeEach(() => {
  spoken.mockClear();
  const own = Object.getOwnPropertyDescriptor(Element.prototype, "ariaNotify");
  Object.defineProperty(Element.prototype, "ariaNotify", { value: spoken, configurable: true });
  onCleanup(() => {
    if (own !== undefined) Object.defineProperty(Element.prototype, "ariaNotify", own);
    else delete (Element.prototype as { ariaNotify?: unknown }).ariaNotify;
  });
});
const said = () => spoken.mock.calls.map(([message]) => message);
const field = () => screen.getByRole<HTMLInputElement>("textbox");

it.each([
  ["commits", false],
  ["submits the form", true],
])("Enter that %s: the app's words, once", async (_, submits) => {
  render(
    <Form.Root action={() => {}}>
      <Field.Root name="title" required>
        <Field.Label>Title</Field.Label>
        <TextField defaultValue="Plan" {...(!submits && { valueCommitAction: () => {} })} />
        <Field.Error>{({ validity }) => (validity.valueMissing ? "Titel fehlt" : "?")}</Field.Error>
      </Field.Root>
      {submits && <button type="submit">Send</button>}
    </Form.Root>,
  );
  await user.click(field());
  await user.clear(field());
  await user.keyboard("{Enter}");
  await settle(() => expect(said()).toEqual(["Titel fehlt"]));
  await flushTasks(2);
  expect(said()).toEqual(["Titel fehlt"]);
});

it("a press of the step button: the error of the number it ends on", async () => {
  render(
    <Field.Root name="n" validate={(value) => (Number(value) > 10 ? `over:${value}` : null)}>
      <NumberField.Root defaultValue={10} valueCommitAction={() => {}}>
        <NumberField.Input aria-label="N" />
        <NumberField.Increment>+</NumberField.Increment>
      </NumberField.Root>
      <Field.Error>{({ messages }) => `Shown ${messages.join(" ")}`}</Field.Error>
    </Field.Root>,
  );
  await user.click(screen.getByText("+"));
  await settle(() => expect(said().at(-1)).toBe("Shown over:11"));
  expect(screen.getByText("Shown over:11")).toBeVisible();
});
