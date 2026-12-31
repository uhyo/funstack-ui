// A reset of the form while a consumer's `<Activity>` hides the control (internal-hooks.md 3.8
// rule 11): handled when the control is shown again.
import { cleanup, render } from "@testing-library/react";
import { Activity, useState } from "react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { leaveActEnvironment, sleep } from "../../__tests__/browser-helpers.js";
import { Checkbox } from "../../checkbox/index.js";
import { CheckboxGroup } from "../../checkbox-group/index.js";
import { Combobox } from "../../combobox/index.js";
import { Listbox } from "../../listbox/index.js";
import { NumberField } from "../../number-field/index.js";
import { OTPField } from "../../otp-field/index.js";
import { RadioGroup } from "../../radio-group/index.js";
import { Select } from "../../select/index.js";
import { Slider } from "../../slider/index.js";
import { Switch } from "../../switch/index.js";
import { TextField } from "../../text-field/index.js";

let show!: (mode: "visible" | "hidden" | "gone") => void;
function App({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<"visible" | "hidden" | "gone">("visible");
  show = setMode;
  return (
    <form>
      <button type="reset">reset</button>
      <Activity mode={mode === "visible" ? "visible" : "hidden"}>
        <div data-testid="box">{mode !== "gone" && children}</div>
      </Activity>
    </form>
  );
}

const query = <E extends HTMLElement = HTMLInputElement>(selector: string) =>
  document.querySelector<E>(selector)!;
const posted = () => [...new FormData(query<HTMLFormElement>("form"))].map(([, v]) => String(v));
const OPTIONS = ["1", "2", "3"];
const rows: [name: string, ui: ReactNode, edit: () => Promise<void>, edited: string[]][] = [
  [
    "TextField",
    <TextField name="x" aria-label="x" defaultValue="1" data-testid="x" />,
    () => userEvent.fill(query("[data-testid=x]"), "2"),
    ["2"],
  ],
  [
    "NumberField",
    <NumberField.Root name="x" defaultValue={1}>
      <NumberField.Input aria-label="x" data-testid="x" />
    </NumberField.Root>,
    async () => {
      await userEvent.fill(query("[data-testid=x]"), "2");
      query("[data-testid=x]").blur();
    },
    ["2"],
  ],
  [
    "OTPField",
    <OTPField.Root length={2} name="x" defaultValue="1">
      <OTPField.Input aria-label="x" data-testid="x" />
      <OTPField.Slot index={0}>0</OTPField.Slot>
      <OTPField.Slot index={1}>0</OTPField.Slot>
    </OTPField.Root>,
    () => userEvent.fill(query("[data-testid=x]"), "2"),
    ["2"],
  ],
  [
    "Slider",
    <Slider.Root defaultValue={1}>
      <Slider.Track>
        <Slider.Thumb aria-label="x" name="x" />
      </Slider.Track>
    </Slider.Root>,
    async () => {
      query("input[type=range]").focus();
      await userEvent.keyboard("{ArrowRight}");
    },
    ["2"],
  ],
  [
    "Select",
    <Select.Root aria-label="x" name="x" defaultValue="1" data-testid="x">
      {OPTIONS.map((o) => (
        <Select.Option key={o} value={o}>
          {o}
        </Select.Option>
      ))}
    </Select.Root>,
    () => userEvent.selectOptions(query("[data-testid=x]"), "2"),
    ["2"],
  ],
  [
    "Combobox",
    <Combobox.Root name="x" defaultValue="1">
      <Combobox.Input aria-label="x" data-testid="x" />
      <Combobox.Popup>
        <Combobox.List aria-label="list">
          {OPTIONS.map((o) => (
            <Combobox.Option key={o} value={o}>
              {o}
            </Combobox.Option>
          ))}
        </Combobox.List>
      </Combobox.Popup>
    </Combobox.Root>,
    async () => {
      await userEvent.click(query("[data-testid=x]"));
      await userEvent.keyboard("{ArrowDown}");
      await expect.poll(() => query("[role=option]:nth-of-type(2)")).not.toBeNull();
      await userEvent.click(query("[role=option]:nth-of-type(2)"));
    },
    ["2"],
  ],
  [
    "Listbox",
    <Listbox.Root name="x" defaultValue="1">
      <Listbox.List aria-label="x">
        {OPTIONS.map((o) => (
          <Listbox.Option key={o} value={o}>
            {o}
          </Listbox.Option>
        ))}
      </Listbox.List>
    </Listbox.Root>,
    () => userEvent.click(query("[role=option]:nth-of-type(2)")),
    ["2"],
  ],
  [
    "RadioGroup",
    <RadioGroup.Root aria-label="x" name="x" defaultValue="1">
      {OPTIONS.map((o) => (
        <RadioGroup.Item key={o} value={o} aria-label={o} />
      ))}
    </RadioGroup.Root>,
    () => userEvent.click(query("input[value='2']")),
    ["2"],
  ],
  [
    "CheckboxGroup",
    <CheckboxGroup.Root aria-label="x" name="x" defaultValue={["1"]}>
      {OPTIONS.map((o) => (
        <CheckboxGroup.Item key={o} value={o} aria-label={o} />
      ))}
    </CheckboxGroup.Root>,
    () => userEvent.click(query("input[value='2']")),
    ["1", "2"],
  ],
  [
    "Checkbox and Switch",
    <>
      <Checkbox name="x" value="1" aria-label="x" defaultChecked data-testid="x" />
      <Switch name="y" value="2" aria-label="y" data-testid="y" />
    </>,
    async () => {
      await userEvent.click(query("[data-testid=x]"));
      await userEvent.click(query("[data-testid=y]"));
    },
    ["2"],
  ],
];

beforeEach(leaveActEnvironment);

const hide = async () => {
  show("hidden");
  await expect.poll(() => query("[data-testid=box]").checkVisibility()).toBe(false);
  await sleep(30);
};
const reveal = async () => {
  show("visible");
  await expect.poll(() => query("[data-testid=box]").checkVisibility()).toBe(true);
  await sleep(50);
};

describe.each(rows)("%s", (_name, ui, edit, edited) => {
  it("at its default when it is shown again, once; a cancelled reset does nothing", async () => {
    render(<App>{ui}</App>);
    await edit();
    await expect.poll(posted).toEqual(edited);
    const form = query<HTMLFormElement>("form");
    await hide();
    form.addEventListener("reset", (event) => event.preventDefault(), { once: true });
    form.reset();
    await reveal();
    expect(posted()).toEqual(edited);
    await hide();
    form.reset();
    await reveal();
    await expect.poll(posted).toEqual(["1"]);
    // Handled: another hide and reveal without a reset keeps the next edit.
    await edit();
    await expect.poll(posted).toEqual(edited);
    await hide();
    await reveal();
    expect(posted()).toEqual(edited);
  });

  it("no listener is left on the form after an unmount", async () => {
    const listeners = new Set<unknown>();
    const add = vi.spyOn(HTMLFormElement.prototype, "addEventListener");
    const remove = vi.spyOn(HTMLFormElement.prototype, "removeEventListener");
    add.mockImplementation(function (this: HTMLFormElement, type, listener, options) {
      if (type === "reset") listeners.add(listener);
      EventTarget.prototype.addEventListener.call(this, type, listener, options);
    });
    remove.mockImplementation(function (this: HTMLFormElement, type, listener, options) {
      if (type === "reset") listeners.delete(listener);
      EventTarget.prototype.removeEventListener.call(this, type, listener, options);
    });
    try {
      render(<App>{ui}</App>);
      await sleep(30);
      const shown = listeners.size;
      expect(shown).toBeGreaterThan(0);
      await hide();
      expect(listeners.size).toBeGreaterThan(0);
      await reveal();
      expect(listeners.size).toBe(shown);
      await hide();
      show("gone");
      await expect.poll(() => listeners.size).toBe(0);
      await reveal();
      expect(listeners.size).toBe(shown);
      cleanup();
      expect(listeners.size).toBe(0);
    } finally {
      add.mockRestore();
      remove.mockRestore();
    }
  });
});

it("the action is told of the reset once", async () => {
  const calls: unknown[] = [];
  render(
    <App>
      <Checkbox
        name="x"
        aria-label="x"
        data-testid="x"
        checkedChangeAction={(next, details) => void calls.push([next, details.reason])}
      />
    </App>,
  );
  await userEvent.click(query("[data-testid=x]"));
  await hide();
  query<HTMLFormElement>("form").reset();
  await reveal();
  expect(calls).toEqual([
    [true, "activate"],
    [false, "platform"],
  ]);
});
