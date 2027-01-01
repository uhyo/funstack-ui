// A popup inside the `<label>` of its Trigger (conventions 3.9.2.5): the browser forwards a click in the
// popup to the Trigger, which the user did not click.
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { leaveActEnvironment, quietPeriod } from "../../__tests__/browser-helpers.js";
import { user } from "../../__tests__/browser-user.js";
import { Combobox } from "../../combobox/index.js";
import { Dialog } from "../../dialog/index.js";
import { MultiSelect } from "../../multi-select/index.js";
import { NavigationMenu } from "../../navigation-menu/index.js";
import { Popover } from "../../popover/index.js";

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
const quiet = () => quietPeriod(150, "the forwarded click opens or closes the popup");

describe("Combobox with openOnClick", () => {
  function setup(first?: ReactNode) {
    render(
      <label>
        <span data-testid="text">Fruit</span>
        <Combobox.Root
          openOnClick
          openChangeAction={(next) => ask(next)}
          valueChangeAction={(next) => pick(next)}
        >
          {first}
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

  it.each([
    ["Clear", <Combobox.Clear key="1" aria-label="Clear" />],
    ["Trigger", <Combobox.Trigger key="2" aria-label="Show all" />],
  ])("a %s before the Input: a pick is not cleared, and nothing opens", async (_part, first) => {
    setup(first);
    await open("input");
    await user.click(el("apple"));
    await quiet();
    expect(pick.mock.calls).toEqual([["apple"]]);
    expect(el("input")).toHaveValue("Apple");
    expect(asked()).toEqual([true, false]);
    expect(isOpen()).toBe(false);
  });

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

const MODES = [
  ["JS-free", {}],
  ["library", { defaultOpen: false }],
] as const;
const clicked = vi.fn();
const trigger = { "data-testid": "trigger", onClick: clicked, children: "Open" };
const content = <p data-testid="text">Some text</p>;

describe.each(MODES)("%s mode", (_mode, root) => {
  const popover = (children: ReactNode) => (
    <label>
      Options
      <Popover.Root {...root}>
        <Popover.Trigger {...trigger} />
        <Popover.Popup data-testid="popup">{children}</Popover.Popup>
      </Popover.Root>
    </label>
  );

  async function openAndClick(id: string) {
    await open("trigger");
    clicked.mockClear();
    await user.click(el(id));
    await quiet();
  }

  it("Popover: a click on its text leaves it open, and the Trigger still closes it", async () => {
    render(popover(content));
    await openAndClick("text");
    expect(isOpen()).toBe(true);
    expect(clicked).not.toHaveBeenCalled();
    await user.click(el("trigger"));
    await expect.poll(isOpen).toBe(false);
    expect(clicked).toHaveBeenCalledTimes(1);
  });

  it("Popover: content that clicks the Trigger closes it", async () => {
    render(
      popover(
        <p data-testid="text" onClick={() => el("trigger").click()}>
          Done
        </p>,
      ),
    );
    await openAndClick("text");
    expect(isOpen()).toBe(false);
  });

  it("NavigationMenu: a click on the panel's text leaves it open", async () => {
    render(
      <label>
        Site
        <NavigationMenu.Root aria-label="Site">
          <NavigationMenu.List>
            <NavigationMenu.Item {...root}>
              <NavigationMenu.Trigger {...trigger} />
              <NavigationMenu.Popup data-testid="popup">{content}</NavigationMenu.Popup>
            </NavigationMenu.Item>
          </NavigationMenu.List>
        </NavigationMenu.Root>
      </label>,
    );
    await openAndClick("text");
    expect(isOpen()).toBe(true);
  });

  it("Dialog: a press on the backdrop closes it, and nothing opens it again", async () => {
    render(
      <label>
        Profile
        <Dialog.Root {...root}>
          <Dialog.Trigger {...trigger} />
          <Dialog.Popup data-testid="popup" aria-label="Profile" lightDismiss>
            {content}
          </Dialog.Popup>
        </Dialog.Root>
      </label>,
    );
    const dialog = () => screen.getByTestId<HTMLDialogElement>("popup");
    await user.click(el("trigger"));
    await expect.poll(() => dialog().open).toBe(true);
    clicked.mockClear();
    await user.click(document.documentElement, { position: { x: 3, y: 3 }, force: true });
    await quiet();
    expect(dialog().open).toBe(false);
    expect(clicked).not.toHaveBeenCalled();
  });
});
