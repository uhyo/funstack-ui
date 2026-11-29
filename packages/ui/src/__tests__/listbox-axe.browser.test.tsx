// axe over Combobox and MultiSelect, closed and open, in a real engine (#236, conventions 1.1.1):
// closed, the List is not rendered, and no element (the Combobox Trigger `button` included, which
// axe's collapsed-combobox exemption does not cover) names it in `aria-controls`; open, the Input,
// the Trigger and the MultiSelect Trigger name the rendered List. Runs on all three engines.
import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { axeViolations } from "./axe.js";
import { onCleanup, settle } from "./browser-helpers.js";
import { user } from "./browser-user.js";
import { Combobox } from "../combobox/index.js";
import { MultiSelect } from "../multi-select/index.js";

const FRUITS = ["Apple", "Banana", "Cherry"];

function ComboboxBox() {
  return (
    <div data-testid="box">
      <Combobox.Root>
        <Combobox.Label>Fruit</Combobox.Label>
        <Combobox.Input data-testid="input" />
        <Combobox.Trigger data-testid="trigger" aria-label="Show fruits">
          ▾
        </Combobox.Trigger>
        <Combobox.Popup data-testid="popup">
          <Combobox.List>
            {({ query }) =>
              FRUITS.filter((f) => f.toLowerCase().includes(query.toLowerCase())).map((f) => (
                <Combobox.Option key={f} value={f.toLowerCase()}>
                  {f}
                </Combobox.Option>
              ))
            }
          </Combobox.List>
          <Combobox.Empty>No fruit</Combobox.Empty>
        </Combobox.Popup>
      </Combobox.Root>
    </div>
  );
}

function MultiSelectBox() {
  return (
    <div data-testid="box">
      <MultiSelect.Root>
        <MultiSelect.Label>Fruits</MultiSelect.Label>
        <MultiSelect.Trigger data-testid="trigger">
          <MultiSelect.Value placeholder="None" />
        </MultiSelect.Trigger>
        <MultiSelect.Popup data-testid="popup">
          <MultiSelect.List>
            {FRUITS.map((f) => (
              <MultiSelect.Option key={f} value={f.toLowerCase()}>
                {f}
              </MultiSelect.Option>
            ))}
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    </div>
  );
}

const popup = () => screen.getByTestId("popup");
const list = () => screen.getByRole("listbox");

describe("Combobox and MultiSelect: axe, closed and open (#236)", () => {
  it.each([
    ["Combobox", ComboboxBox],
    ["MultiSelect", MultiSelectBox],
  ] as const)(
    "%s: closed server HTML (a page never hydrated) has no aria-controls and no violation",
    async (_name, Box) => {
      const container = document.createElement("div");
      container.innerHTML = renderToString(<Box />);
      document.body.append(container);
      onCleanup(() => container.remove());
      expect(container.querySelector("[role=listbox]")).toBeNull();
      expect(container.querySelector("[aria-controls]")).toBeNull();
      expect(await axeViolations(container)).toEqual([]);
    },
  );

  it("Combobox: no violation closed (nothing names the unrendered List) or open", async () => {
    render(<ComboboxBox />);
    const input = screen.getByTestId("input");
    const trigger = screen.getByTestId("trigger");
    await settle(() => expect(trigger).toHaveAttribute("popovertarget"));
    expect(input).not.toHaveAttribute("aria-controls");
    expect(trigger).not.toHaveAttribute("aria-controls");
    expect(await axeViolations(document.body)).toEqual([]);

    await user.click(trigger);
    await settle(() => expect(popup().matches(":popover-open")).toBe(true));
    await settle(() => expect(input).toHaveAttribute("aria-expanded", "true"));
    expect(input).toHaveAttribute("aria-controls", list().id);
    expect(trigger).toHaveAttribute("aria-controls", list().id);
    expect(await axeViolations(document.body)).toEqual([]);

    await user.click(trigger);
    await settle(() => expect(screen.queryByRole("listbox")).toBeNull());
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(input).not.toHaveAttribute("aria-controls");
    expect(trigger).not.toHaveAttribute("aria-controls");
    expect(await axeViolations(document.body)).toEqual([]);
  });

  it("MultiSelect: no violation closed (nothing names the unrendered List) or open", async () => {
    render(<MultiSelectBox />);
    const trigger = screen.getByTestId("trigger");
    await settle(() => expect(trigger).toHaveAttribute("popovertarget"));
    expect(trigger).not.toHaveAttribute("aria-controls");
    expect(await axeViolations(document.body)).toEqual([]);

    await user.click(trigger);
    await settle(() => expect(popup().matches(":popover-open")).toBe(true));
    await settle(() => expect(trigger).toHaveAttribute("aria-expanded", "true"));
    expect(trigger).toHaveAttribute("aria-controls", list().id);
    expect(await axeViolations(document.body)).toEqual([]);

    await user.keyboard("{Escape}");
    await settle(() => expect(screen.queryByRole("listbox")).toBeNull());
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).not.toHaveAttribute("aria-controls");
    expect(await axeViolations(document.body)).toEqual([]);
  });
});
