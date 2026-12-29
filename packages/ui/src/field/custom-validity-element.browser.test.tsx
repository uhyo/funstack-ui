// A Field's `validate` on MultiSelect and Listbox that are not `required`, in real engines (#334):
// when the error shows, compared with CheckboxGroup, whose checkboxes have the platform's own user
// validity; and a real submission. The other rows are in custom-validity-element.test.tsx.
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { user } from "../__tests__/browser-user.js";
import { flushTasks } from "../__tests__/helpers.js";
import { CheckboxGroup } from "../checkbox-group/index.js";
import { Listbox } from "../listbox/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { Field } from "./index.js";

const kinds: readonly (readonly [string, "checkbox" | "option", ReactNode])[] = [
  [
    "CheckboxGroup",
    "checkbox",
    <CheckboxGroup.Root key="c">
      <CheckboxGroup.Item value="a" aria-label="a" />
      <CheckboxGroup.Item value="b" aria-label="b" />
    </CheckboxGroup.Root>,
  ],
  [
    "MultiSelect",
    "option",
    <MultiSelect.Root key="m">
      <MultiSelect.Trigger data-testid="trigger">
        <MultiSelect.Value placeholder="None" />
      </MultiSelect.Trigger>
      <MultiSelect.Popup>
        <MultiSelect.List>
          <MultiSelect.Option value="a">a</MultiSelect.Option>
          <MultiSelect.Option value="b">b</MultiSelect.Option>
        </MultiSelect.List>
      </MultiSelect.Popup>
    </MultiSelect.Root>,
  ],
  [
    "Listbox",
    "option",
    <Listbox.Root key="l" selectionMode="multiple">
      <Listbox.List data-testid="list">
        <Listbox.Option value="a">a</Listbox.Option>
        <Listbox.Option value="b">b</Listbox.Option>
      </Listbox.List>
    </Listbox.Root>,
  ],
];

it.each(kinds)(
  "%s: the error from the first refused pick on; a submission is blocked",
  async (name, role, ui) => {
    const submit = vi.fn();
    render(
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit(new FormData(event.currentTarget).getAll("n"));
        }}
      >
        <button type="submit">Send</button>
        <Field.Root
          name="n"
          validate={(_, data) => (data.getAll("n").length < 2 ? "Two, please." : null)}
        >
          <Field.Error data-testid="error" />
          <Field.Label>N</Field.Label>
          {ui}
        </Field.Root>
      </form>,
    );
    const error = () => screen.queryByTestId("error");
    const pick = async (value: string) => {
      if (name === "MultiSelect" && screen.queryByRole("option", { name: value }) === null) {
        await user.click(screen.getByTestId("trigger"));
        await flushTasks(2);
      }
      await user.click(screen.getByRole(role, { name: value }));
      await flushTasks(3);
    };
    await flushTasks(2);
    expect(error()).toBeNull();
    await user.click(screen.getByText("Send"));
    await flushTasks(3);
    expect(submit).not.toHaveBeenCalled();
    expect(error()).toHaveTextContent("Two, please.");
    expect(document.activeElement).not.toBe(screen.getByText("Send"));
    await pick("a");
    await pick("b");
    expect(error()).toBeNull();
    await pick("b");
    expect(error()).toHaveTextContent("Two, please.");
    await pick("b");
    expect(error()).toBeNull();
    if (name === "MultiSelect") await user.keyboard("{Escape}");
    await user.click(screen.getByText("Send"));
    await flushTasks(3);
    expect(submit.mock.calls).toEqual([[["a", "b"]]]);
  },
);

it.each(kinds)("%s: a refused pick with no submission before it", async (name, role, ui) => {
  render(
    <Field.Root name="n" validate={(_, data) => (data.has("n") ? "None, please." : null)}>
      <Field.Label>N</Field.Label>
      {ui}
      <Field.Error data-testid="error" />
    </Field.Root>,
  );
  if (name === "MultiSelect") await user.click(screen.getByTestId("trigger"));
  await flushTasks(2);
  await user.click(screen.getByRole(role, { name: "a" }));
  await flushTasks(3);
  expect(screen.getByTestId("error")).toHaveTextContent("None, please.");
});
