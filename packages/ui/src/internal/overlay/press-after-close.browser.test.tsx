// A press on a Trigger after the library's own hide and before the popup's `toggle`, which the
// browser queues (conventions 3.9.2.2, #348): it opens the popup again. The other half of the rule,
// the click of a light dismiss, is in the rows of a non-button Trigger of each component.
import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { Combobox } from "../../combobox/index.js";
import { Menu } from "../../menu/index.js";
import { MultiSelect } from "../../multi-select/index.js";
import { Popover } from "../../popover/index.js";
import { leaveActEnvironment, quietPeriod } from "../../__tests__/browser-helpers.js";

const el = (id: string): HTMLElement => screen.getByTestId(id);
const isOpen = () => el("popup").matches(":popover-open");

type Ask = (open: boolean) => void;

const owners: readonly [string, (ask: Ask) => ReactNode, close: () => void][] = [
  [
    "Popover, its Close",
    (ask) => (
      <Popover.Root defaultOpen={false} openChangeAction={ask}>
        <Popover.Trigger data-testid="trigger">Open</Popover.Trigger>
        <Popover.Popup aria-label="Popover" data-testid="popup">
          <Popover.Close data-testid="close">Close</Popover.Close>
        </Popover.Popup>
      </Popover.Root>
    ),
    () => el("close").click(),
  ],
  [
    "Menu, an item",
    (ask) => (
      <Menu.Root openChangeAction={ask}>
        <Menu.Trigger data-testid="trigger">Open</Menu.Trigger>
        <Menu.Popup data-testid="popup">
          <Menu.Item data-testid="close" action={() => {}}>
            Archive
          </Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    ),
    () => el("close").click(),
  ],
  [
    "MultiSelect, its Trigger",
    (ask) => (
      <MultiSelect.Root openChangeAction={ask}>
        <MultiSelect.Trigger data-testid="trigger" aria-label="Fruit" />
        <MultiSelect.Popup data-testid="popup">
          <MultiSelect.List>
            <MultiSelect.Option value="apple">Apple</MultiSelect.Option>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    ),
    () => el("trigger").click(),
  ],
  [
    "Combobox, its Trigger",
    (ask) => (
      <Combobox.Root openChangeAction={ask}>
        <Combobox.Input aria-label="Fruit" />
        <Combobox.Trigger data-testid="trigger" aria-label="Open" />
        <Combobox.Popup data-testid="popup">
          <Combobox.List>
            <Combobox.Option value="apple">Apple</Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    ),
    () => el("trigger").click(),
  ],
];

beforeEach(() => {
  leaveActEnvironment();
});

it.each(owners)("%s: a press before the `toggle` opens it again", async (_name, ui, close) => {
  const asked: boolean[] = [];
  render(ui((open) => void asked.push(open)));
  el("trigger").click();
  await vi.waitFor(() => expect(isOpen()).toBe(true));
  await quietPeriod(50, "the opening `toggle`");

  const popup = el("popup");
  const seen: string[] = [];
  popup.addEventListener("toggle", () => seen.push("toggle"));
  popup.addEventListener(
    "beforetoggle",
    () =>
      // After the hide, in the same task.
      queueMicrotask(() => {
        seen.push(popup.matches(":popover-open") ? "press, shown" : "press, hidden");
        el("trigger").click();
      }),
    { once: true },
  );
  close();
  await vi.waitFor(() => expect(seen).toContain("toggle"));
  expect(seen[0]).toBe("press, hidden");
  await vi.waitFor(() => expect(asked).toEqual([true, false, true]));
  await vi.waitFor(() => expect(isOpen()).toBe(true));
  await quietPeriod(100, "the popup closes again");
  expect(isOpen()).toBe(true);
  // The Trigger still closes it.
  el("trigger").click();
  await vi.waitFor(() => expect(isOpen()).toBe(false));
});
