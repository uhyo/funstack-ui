// A script's check while the user types a text that the next commit settles (field-form.md 2.5, 7.1):
// it is no refused submission, so no error shows until there is one.
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { leaveActEnvironment, quietPeriod } from "../__tests__/browser-helpers.js";
import { Combobox } from "../combobox/index.js";
import { DateField } from "../date-field/index.js";
import { Form } from "../form/index.js";
import { NumberField } from "../number-field/index.js";
import { Field } from "./index.js";

beforeEach(() => {
  leaveActEnvironment();
});

const hasTemporal = "Temporal" in globalThis;
const rows: [name: string, unfinished: string, ui: ReactNode][] = [
  [
    "Combobox",
    "zz",
    <Combobox.Root key="c" defaultValue="a" defaultInputValue="Apple">
      <Combobox.Input data-testid="input" aria-label="C" />
    </Combobox.Root>,
  ],
  [
    "NumberField",
    "12a",
    <NumberField.Root key="n" locale="en-US" defaultValue={5}>
      <NumberField.Input data-testid="input" aria-label="C" />
    </NumberField.Root>,
  ],
];
if (hasTemporal) {
  rows.push([
    "DateField",
    "1/2/27",
    <DateField.Root key="d" locale="en-US">
      <DateField.Input data-testid="input" aria-label="C" />
    </DateField.Root>,
  ]);
}

it.each(rows)(
  "%s: checkValidity() at every input shows nothing, a submission does",
  async (_, text, ui) => {
    const onAction = vi.fn();
    const checks = vi.fn();
    render(
      <Form.Root
        data-testid="form"
        action={onAction}
        onInput={(event) => checks(event.currentTarget.checkValidity())}
      >
        <Field.Root name="x">
          {ui}
          <Field.Error data-testid="error" />
        </Field.Root>
        <button type="button">Elsewhere</button>
      </Form.Root>,
    );
    const input = screen.getByTestId<HTMLInputElement>("input");
    // The user has been in the field before, so `:user-invalid` follows every key.
    await userEvent.fill(input, text);
    await userEvent.click(screen.getByText("Elsewhere"));
    checks.mockClear();
    await userEvent.fill(input, text);
    await quietPeriod(60, "the error shows");
    expect(checks).toHaveBeenLastCalledWith(false);
    expect(screen.queryByTestId("error")).toBeNull();
    expect(input.value).toBe(text);
    screen.getByTestId<HTMLFormElement>("form").requestSubmit();
    await vi.waitFor(() => expect(screen.getByTestId("error")).not.toBeEmptyDOMElement());
    expect(onAction).not.toHaveBeenCalled();
  },
);
