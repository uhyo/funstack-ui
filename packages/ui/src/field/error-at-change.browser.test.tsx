// The error of a Field at the user's change (#334, field-form.md 2.2): it follows the value at once, in
// both directions, with real clicks and keys. A valid pick never shows one, not even for one commit:
// an error that appears and goes moves the page, and the next click misses.
import { act, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { onCleanup } from "../__tests__/browser-helpers.js";
import { user } from "../__tests__/browser-user.js";
import { flushTasks } from "../__tests__/helpers.js";
import { Checkbox } from "../checkbox/index.js";
import { CheckboxGroup } from "../checkbox-group/index.js";
import { Combobox } from "../combobox/index.js";
import { Listbox } from "../listbox/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { RadioGroup } from "../radio-group/index.js";
import { Select } from "../select/index.js";
import { Switch } from "../switch/index.js";
import { Field } from "./index.js";

type Input = "mouse" | "keyboard";
interface Kind {
  readonly name: string;
  readonly ui: ReactNode;
  /** Picks `a`, or removes it. */
  readonly toggle: (input: Input) => Promise<unknown>;
  readonly multiple?: true;
}

const at = (role: string, name: string) => screen.getByRole(role, { name });
const focusOn = (element: HTMLElement) => act(() => element.focus());

const listOptions = ["a", "b"].map((v) => (
  <Listbox.Option key={v} value={v}>
    {v}
  </Listbox.Option>
));
const toggleOption = async (input: Input) => {
  if (input === "mouse") return user.click(at("option", "a"));
  if (!at("option", "a").contains(document.activeElement)) focusOn(screen.getByRole("listbox"));
  await user.keyboard(" ");
};

const comboParts = (
  <>
    <Combobox.Input data-testid="combo" />
    <Combobox.Popup>
      <Combobox.List>
        <Combobox.Option value="a">a</Combobox.Option>
      </Combobox.List>
    </Combobox.Popup>
  </>
);

const kinds: readonly Kind[] = [
  {
    name: "Listbox, single",
    ui: (
      <Listbox.Root>
        <Listbox.List>{listOptions}</Listbox.List>
      </Listbox.Root>
    ),
    toggle: toggleOption,
  },
  {
    name: "Listbox, multiple",
    ui: (
      <Listbox.Root selectionMode="multiple">
        <Listbox.List>{listOptions}</Listbox.List>
      </Listbox.Root>
    ),
    toggle: toggleOption,
    multiple: true,
  },
  {
    name: "MultiSelect",
    ui: (
      <MultiSelect.Root>
        <MultiSelect.Trigger data-testid="trigger">
          <MultiSelect.Value placeholder="None" />
        </MultiSelect.Trigger>
        <MultiSelect.Popup>
          <MultiSelect.List>
            <MultiSelect.Option value="a">a</MultiSelect.Option>
            <MultiSelect.Option value="b">b</MultiSelect.Option>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    ),
    toggle: async (input) => {
      const trigger = screen.getByTestId("trigger");
      if (input === "mouse") {
        await user.click(trigger);
        await user.click(at("option", "a"));
      } else {
        focusOn(trigger);
        await user.keyboard("{Enter}");
        await flushTasks(1);
        await user.keyboard(" ");
      }
      await user.keyboard("{Escape}");
    },
    multiple: true,
  },
  ...[false, true].map((multiple): Kind => ({
    name: `Combobox${multiple ? ", multiple" : ""}`,
    ui: multiple ? (
      <Combobox.Root multiple>{comboParts}</Combobox.Root>
    ) : (
      <Combobox.Root>{comboParts}</Combobox.Root>
    ),
    toggle: async (input) => {
      focusOn(screen.getByTestId("combo"));
      await user.keyboard("{ArrowDown}");
      await flushTasks(1);
      if (input === "mouse") await user.click(at("option", "a"));
      else await user.keyboard("{Enter}");
      await user.keyboard("{Escape}");
    },
  })),
  {
    name: "CheckboxGroup",
    ui: (
      <CheckboxGroup.Root>
        <CheckboxGroup.Item value="a" aria-label="a" />
        <CheckboxGroup.Item value="b" aria-label="b" />
      </CheckboxGroup.Root>
    ),
    toggle: async (input) => {
      if (input === "mouse") return user.click(at("checkbox", "a"));
      focusOn(at("checkbox", "a"));
      await user.keyboard(" ");
    },
    multiple: true,
  },
  {
    name: "RadioGroup",
    ui: (
      <RadioGroup.Root>
        <RadioGroup.Item value="a" aria-label="a" />
        <RadioGroup.Item value="b" aria-label="b" />
      </RadioGroup.Root>
    ),
    toggle: async (input) => {
      if (input === "mouse") return user.click(at("radio", "a"));
      focusOn(at("radio", "a"));
      await user.keyboard(" ");
    },
  },
  {
    name: "Select",
    ui: (
      <Select.Root defaultValue="">
        <Select.Option value="">None</Select.Option>
        <Select.Option value="a">a</Select.Option>
      </Select.Root>
    ),
    toggle: () => userEvent.selectOptions(screen.getByRole("combobox"), "a"),
  },
  ...[Checkbox, Switch].map((Part, i): Kind => ({
    name: i === 0 ? "Checkbox" : "Switch",
    ui: <Part value="a" data-testid="box" />,
    toggle: async (input) => {
      if (input === "mouse") return user.click(screen.getByTestId("box"));
      focusOn(screen.getByTestId("box"));
      await user.keyboard(" ");
    },
    multiple: true,
  })),
];

const rules = {
  required: { required: true },
  validate: { validate: (value: string) => (value === "" ? "Pick one." : null) },
} as const;

describe.each(kinds)("$name", ({ ui, toggle, multiple }) => {
  for (const rule of ["required", "validate"] as const)
    for (const input of ["mouse", "keyboard"] as const)
      describe(`${rule}, ${input}`, () => {
        const error = () => screen.queryByTestId("error");
        const save = () => user.click(screen.getByText("Save"));

        function setup() {
          const submit = vi.fn();
          const { container } = render(
            <form
              onSubmit={(event) => {
                event.preventDefault();
                submit(new FormData(event.currentTarget).getAll("n"));
              }}
            >
              <Field.Root name="n" {...rules[rule]}>
                <Field.Label>N</Field.Label>
                {ui}
                <Field.Error data-testid="error" style={{ blockSize: 200 }} />
              </Field.Root>
              <button type="submit">Save</button>
            </form>,
          );
          /** Every error that was in the document at the end of some commit. */
          const seen: string[] = [];
          const observer = new MutationObserver((records) => {
            for (const { addedNodes } of records)
              for (const node of addedNodes)
                if (node instanceof HTMLElement && node.dataset["testid"] === "error")
                  seen.push(node.textContent);
          });
          observer.observe(container, { childList: true, subtree: true });
          onCleanup(() => observer.disconnect());
          return { submit, seen };
        }

        it("the first pick is valid: no error at any time, and the first click on Save submits", async () => {
          const { submit, seen } = setup();
          await flushTasks(2);
          await toggle(input);
          await save();
          await flushTasks(2);
          expect(seen).toEqual([]);
          expect(submit.mock.calls).toEqual([[["a"]]]);
        });

        it("after a blocked submission: the pick takes the error away at once", async () => {
          const { submit } = setup();
          await save();
          await flushTasks(2);
          expect(submit).not.toHaveBeenCalled();
          expect(error()).not.toBeNull();
          await toggle(input);
          await flushTasks(2);
          expect(error()).toBeNull();
          await save();
          await flushTasks(2);
          expect(submit.mock.calls).toEqual([[["a"]]]);
        });

        it.runIf(multiple)("the last pick removed: the error, until the next pick", async () => {
          setup();
          await toggle(input);
          await flushTasks(2);
          expect(error()).toBeNull();
          await toggle(input);
          await flushTasks(2);
          expect(error()).not.toBeNull();
          await toggle(input);
          await flushTasks(2);
          expect(error()).toBeNull();
        });
      });
});
