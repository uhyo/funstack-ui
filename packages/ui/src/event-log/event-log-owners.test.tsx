// The event log across owners (#288, conventions 16.5, testing.md 10.1 "Event log"), jsdom: the
// rows the shared open-state suite does not reach. The context menu and a submenu are `Menu`
// Roots too; a `Menu.Item` action logs nothing, only the close the library asks for; a value pick
// of Combobox or MultiSelect is an entry of its own next to the popup's (#293). The shared rows run per
// owner in `__tests__/overlay-event-log-suite.tsx`; HoverCard's are in hover-card.test.tsx.
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { flushTasks, setupUser } from "../__tests__/helpers.js";
import { Combobox } from "../combobox/index.js";
import { Menu } from "../menu/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { EventLogProvider } from "./index.js";
import type { EventLogEntry } from "./index.js";

type Row = Pick<EventLogEntry, "kind" | "component" | "value" | "reason">;

function logger() {
  const log = vi.fn<(entry: EventLogEntry) => void>();
  const rows = (): Row[] =>
    log.mock.calls.map(([e]) => ({
      kind: e.kind,
      component: e.component,
      value: e.value,
      reason: e.reason,
    }));
  return { log, rows };
}

describe("Menu", () => {
  it("a Menu.Item action is not logged; the close the library asks for after it is", async () => {
    const user = setupUser();
    const { log, rows } = logger();
    const action = vi.fn();
    render(
      <EventLogProvider onEvent={log}>
        <Menu.Root openChangeAction={() => {}}>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Popup aria-label="Actions">
            <Menu.Item action={action}>Rename</Menu.Item>
          </Menu.Popup>
        </Menu.Root>
      </EventLogProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Actions" }));
    await flushTasks(2);
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    await flushTasks(2);
    expect(action).toHaveBeenCalledTimes(1);
    expect(rows()).toEqual([
      { kind: "request", component: "Menu", value: true, reason: "activate" },
      { kind: "request", component: "Menu", value: false, reason: "activate" },
    ]);
  });

  it("a submenu Root logs as 'Menu'", async () => {
    const user = setupUser();
    const { log, rows } = logger();
    render(
      <EventLogProvider onEvent={log}>
        <Menu.Root>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Popup aria-label="Actions">
            <Menu.Root>
              <Menu.SubmenuTrigger data-testid="move">Move to</Menu.SubmenuTrigger>
              <Menu.Popup aria-label="Move to">
                <Menu.Item>Inbox</Menu.Item>
              </Menu.Popup>
            </Menu.Root>
          </Menu.Popup>
        </Menu.Root>
      </EventLogProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Actions" }));
    await flushTasks(2);
    act(() => screen.getByTestId("move").focus());
    await user.keyboard("{ArrowRight}");
    await flushTasks(2);
    expect(rows()).toEqual([
      { kind: "request", component: "Menu", value: true, reason: "activate" },
      { kind: "request", component: "Menu", value: true, reason: "activate" },
    ]);
  });

  it("a context menu Root logs as 'Menu'", async () => {
    const { log, rows } = logger();
    render(
      <EventLogProvider onEvent={log}>
        <Menu.Root>
          <Menu.ContextTrigger data-testid="region">report.pdf</Menu.ContextTrigger>
          <Menu.Popup aria-label="File">
            <Menu.Item>Rename</Menu.Item>
          </Menu.Popup>
        </Menu.Root>
      </EventLogProvider>,
    );
    const init: PointerEventInit = {
      bubbles: true,
      cancelable: true,
      composed: true,
      clientX: 10,
      clientY: 10,
      button: 2,
      buttons: 2,
      pointerId: 1,
      pointerType: "mouse",
      isPrimary: true,
    };
    await act(async () => {
      screen.getByTestId("region").dispatchEvent(new PointerEvent("pointerdown", init));
    });
    await act(async () => {
      screen.getByTestId("region").dispatchEvent(new PointerEvent("contextmenu", init));
    });
    await flushTasks(2);
    expect(rows()).toEqual([
      { kind: "request", component: "Menu", value: true, reason: "activate" },
    ]);
  });
});

describe("two states, two entries (16.5)", () => {
  it("Combobox: a pick logs the value, then the close the library asks for", async () => {
    const user = setupUser();
    const { log, rows } = logger();
    const valueChangeAction = vi.fn();
    render(
      <EventLogProvider onEvent={log}>
        <Combobox.Root valueChangeAction={valueChangeAction}>
          <Combobox.Label>Drink</Combobox.Label>
          <Combobox.Input />
          <Combobox.Popup>
            <Combobox.List>
              <Combobox.Option value="tea">Tea</Combobox.Option>
              <Combobox.Option value="coffee">Coffee</Combobox.Option>
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Root>
      </EventLogProvider>,
    );
    await user.click(screen.getByRole("combobox", { name: "Drink" }));
    await user.keyboard("{ArrowDown}");
    await flushTasks(2);
    const opened = log.mock.calls.length;
    expect(rows().every((r) => r.component === "Combobox" && r.value === true)).toBe(true);
    await user.click(screen.getByRole("option", { name: "Tea" }));
    await flushTasks(2);
    expect(valueChangeAction).toHaveBeenCalledTimes(1);
    expect(rows().slice(opened)).toEqual([
      { kind: "request", component: "Combobox", value: "tea", reason: "activate" },
      { kind: "request", component: "Combobox", value: false, reason: "activate" },
    ]);
  });

  it("MultiSelect: a pick logs the value only (the listbox stays open)", async () => {
    const user = setupUser();
    const { log, rows } = logger();
    const valueChangeAction = vi.fn();
    render(
      <EventLogProvider onEvent={log}>
        <MultiSelect.Root defaultValue={[]} valueChangeAction={valueChangeAction}>
          <MultiSelect.Label>Toppings</MultiSelect.Label>
          <MultiSelect.Trigger>
            <MultiSelect.Value placeholder="Choose" />
          </MultiSelect.Trigger>
          <MultiSelect.Popup>
            <MultiSelect.List>
              <MultiSelect.Option value="ham">Ham</MultiSelect.Option>
              <MultiSelect.Option value="olive">Olive</MultiSelect.Option>
            </MultiSelect.List>
          </MultiSelect.Popup>
        </MultiSelect.Root>
      </EventLogProvider>,
    );
    await user.click(screen.getByRole("combobox", { name: /Toppings/ }));
    await flushTasks(2);
    expect(rows()).toEqual([
      { kind: "request", component: "MultiSelect", value: true, reason: "activate" },
    ]);
    await user.click(screen.getByRole("option", { name: "Ham" }));
    await flushTasks(2);
    expect(valueChangeAction).toHaveBeenCalledTimes(1);
    expect(rows().slice(1)).toEqual([
      { kind: "request", component: "MultiSelect", value: ["ham"], reason: "activate" },
    ]);
  });
});
