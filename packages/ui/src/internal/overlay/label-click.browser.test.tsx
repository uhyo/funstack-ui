// A listbox popup inside the `<label>` of its control (combobox.md 8): the browser forwards a click in
// the popup to the control, which the user did not click.
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { leaveActEnvironment, quietPeriod } from "../../__tests__/browser-helpers.js";
import { user } from "../../__tests__/browser-user.js";
import { Combobox } from "../../combobox/index.js";
import { MultiSelect } from "../../multi-select/index.js";

const el = (id: string) => screen.getByTestId(id);
const isOpen = () => el("popup").matches(":popover-open");
const ask = vi.fn<(open: boolean) => void>();
const pick = vi.fn<(value: unknown) => void>();
const asked = () => ask.mock.calls.map(([open]) => open);

beforeEach(() => {
  leaveActEnvironment();
  ask.mockClear();
  pick.mockClear();
});

async function open(control: string) {
  await user.click(el(control));
  await expect.poll(isOpen).toBe(true);
}
const quiet = () => quietPeriod(150, "the forwarded click opens or closes the listbox");

describe("Combobox with openOnClick", () => {
  function setup() {
    render(
      <label>
        <span data-testid="text">Fruit</span>
        <Combobox.Root
          openOnClick
          openChangeAction={(next) => ask(next)}
          valueChangeAction={(next) => pick(next)}
        >
          <Combobox.Input data-testid="input" />
          <Combobox.Popup data-testid="popup">
            <Combobox.List>
              <Combobox.Option value="apple" data-testid="apple">
                Apple
              </Combobox.Option>
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Root>
      </label>,
    );
  }

  it("stays closed after a pick, and the next click opens it", async () => {
    setup();
    await open("input");
    await user.click(el("apple"));
    await quiet();
    expect(pick.mock.calls).toEqual([["apple"]]);
    expect(asked()).toEqual([true, false]);
    expect(isOpen()).toBe(false);
    await open("text");
    expect(asked()).toEqual([true, false, true]);
  });
});

it("MultiSelect: stays open after each pick and after a click on a group's name", async () => {
  render(
    <label>
      Fruit
      <MultiSelect.Root
        openChangeAction={(next) => ask(next)}
        valueChangeAction={(next) => pick(next)}
      >
        <MultiSelect.Trigger data-testid="trigger">
          <MultiSelect.Value placeholder="none" />
        </MultiSelect.Trigger>
        <MultiSelect.Popup data-testid="popup">
          <MultiSelect.List>
            <MultiSelect.Group>
              <MultiSelect.GroupLabel data-testid="group">Red</MultiSelect.GroupLabel>
              <MultiSelect.Option value="apple" data-testid="apple">
                Apple
              </MultiSelect.Option>
              <MultiSelect.Option value="cherry" data-testid="cherry">
                Cherry
              </MultiSelect.Option>
            </MultiSelect.Group>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    </label>,
  );
  await open("trigger");
  for (const id of ["apple", "group", "cherry"]) {
    await user.click(el(id));
    await quiet();
    expect(isOpen()).toBe(true);
  }
  expect(pick.mock.calls).toEqual([[["apple"]], [["apple", "cherry"]]]);
  await user.click(el("trigger"));
  await expect.poll(isOpen).toBe(false);
  expect(asked()).toEqual([true, false]);
});
