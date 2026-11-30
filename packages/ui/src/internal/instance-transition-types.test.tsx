// The internal instance types (conventions 5.1, "The instance type", #242): the dispatch that
// changes an owner's state adds the owner's `fsui-i-…` type next to the public types, and no
// other dispatch does (an overlay's value dispatch, a `Menu.CheckboxItem`). The public types of
// each component are pinned by its own `*-transition-types` file. See
// __tests__/transition-type-spy.ts.
import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { deferred, flushTasks, setupUser } from "../__tests__/helpers.js";
import { addTransitionTypeSpy, recordedInstanceTypes } from "../__tests__/transition-type-spy.js";
import { Accordion } from "../accordion/index.js";
import { Button } from "../button/index.js";
import { Collapsible } from "../collapsible/index.js";
import { Dialog } from "../dialog/index.js";
import { Menu } from "../menu/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { Tabs } from "../tabs/index.js";

vi.mock("react", async (importOriginal) => {
  const { withTransitionTypeSpy } = await import("../__tests__/transition-type-spy.js");
  return withTransitionTypeSpy(await importOriginal<typeof import("react")>());
});

beforeEach(() => {
  addTransitionTypeSpy.mockClear();
});

/** The distinct instance types recorded since the last clear. */
const distinct = () => [...new Set(recordedInstanceTypes())];

describe("instance transition types", () => {
  it("Dialog: the open and the close add the Root's one type; two Dialogs have two", async () => {
    const user = setupUser();
    render(
      <>
        {(["a", "b"] as const).map((v) => (
          <Dialog.Root key={v} defaultOpen={false}>
            <Dialog.Trigger data-testid={`trigger-${v}`}>{v}</Dialog.Trigger>
            <Dialog.Popup aria-label={v}>
              <Dialog.Close data-testid={`close-${v}`}>Close</Dialog.Close>
            </Dialog.Popup>
          </Dialog.Root>
        ))}
      </>,
    );
    await user.click(screen.getByTestId("trigger-a"));
    await flushTasks(2);
    const [a] = distinct();
    expect(recordedInstanceTypes()).toEqual([a]);
    expect(a).toMatch(/^fsui-i-[A-Za-z0-9_-]+$/);
    addTransitionTypeSpy.mockClear();
    await user.click(screen.getByTestId("close-a"));
    await flushTasks(2);
    expect(distinct()).toEqual([a]);
    addTransitionTypeSpy.mockClear();
    await user.click(screen.getByTestId("trigger-b"));
    await flushTasks(2);
    expect(distinct()).toHaveLength(1);
    expect(distinct()[0]).not.toBe(a);
  });

  it("MultiSelect: the open adds the Root's type; a value dispatch that keeps it open adds none", async () => {
    const user = setupUser();
    render(
      <MultiSelect.Root name="t" defaultValue={[]}>
        <MultiSelect.Trigger aria-label="Toppings" data-testid="trigger" />
        <MultiSelect.Popup>
          <MultiSelect.List aria-label="Toppings">
            <MultiSelect.Option value="ham">Ham</MultiSelect.Option>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>,
    );
    await user.click(screen.getByTestId("trigger"));
    await flushTasks(2);
    expect(distinct()).toHaveLength(1);
    addTransitionTypeSpy.mockClear();
    await user.click(screen.getByText("Ham"));
    await flushTasks(2);
    expect(recordedInstanceTypes()).toEqual([]);
  });

  it("Menu: the open adds the Root's type; a CheckboxItem dispatch adds none", async () => {
    const user = setupUser();
    render(
      <Menu.Root>
        <Menu.Trigger data-testid="trigger">View</Menu.Trigger>
        <Menu.Popup>
          <Menu.CheckboxItem defaultChecked={false} closeOnActivate={false} data-testid="check">
            Wrap
          </Menu.CheckboxItem>
        </Menu.Popup>
      </Menu.Root>,
    );
    await user.click(screen.getByTestId("trigger"));
    await flushTasks(2);
    expect(distinct()).toHaveLength(1);
    addTransitionTypeSpy.mockClear();
    await user.click(screen.getByTestId("check"));
    await flushTasks(2);
    expect(recordedInstanceTypes()).toEqual([]);
  });

  it("Accordion: one type per item in added and removed; an exclusive switch adds both items'", async () => {
    const user = setupUser();
    render(
      <Accordion.Root exclusive defaultValue={null}>
        {(["a", "b"] as const).map((v) => (
          <Accordion.Item key={v} value={v}>
            <Accordion.Trigger data-testid={`trigger-${v}`}>{v}</Accordion.Trigger>
            <Accordion.Panel>{v}</Accordion.Panel>
          </Accordion.Item>
        ))}
      </Accordion.Root>,
    );
    await user.click(screen.getByTestId("trigger-a"));
    await flushTasks(2);
    const [a] = distinct();
    expect(recordedInstanceTypes()).toEqual([a]);
    addTransitionTypeSpy.mockClear();
    await user.click(screen.getByTestId("trigger-b"));
    await flushTasks(2);
    const both = distinct();
    expect(both).toHaveLength(2);
    expect(both).toContain(a);
  });

  it("Tabs: a switch adds the Root's type; two Tabs have two", async () => {
    const user = setupUser();
    render(
      <>
        {(["x", "y"] as const).map((t) => (
          <Tabs.Root key={t} defaultValue="a">
            <Tabs.List aria-label={t}>
              <Tabs.Tab value="a">A</Tabs.Tab>
              <Tabs.Tab value="b" data-testid={`${t}-b`}>
                B
              </Tabs.Tab>
            </Tabs.List>
          </Tabs.Root>
        ))}
      </>,
    );
    await user.click(screen.getByTestId("x-b"));
    await flushTasks(2);
    const [x] = distinct();
    expect(recordedInstanceTypes()).toEqual([x]);
    addTransitionTypeSpy.mockClear();
    await user.click(screen.getByTestId("y-b"));
    await flushTasks(2);
    expect(distinct()).toHaveLength(1);
    expect(distinct()[0]).not.toBe(x);
  });

  it("Collapsible: an open adds the Root's type", async () => {
    const user = setupUser();
    render(
      <Collapsible.Root defaultOpen={false}>
        <Collapsible.Trigger data-testid="trigger">Details</Collapsible.Trigger>
        <Collapsible.Panel>Body</Collapsible.Panel>
      </Collapsible.Root>,
    );
    await user.click(screen.getByTestId("trigger"));
    await flushTasks(2);
    expect(distinct()).toHaveLength(1);
  });

  it("Button: a run adds the Button's type with fsui-button, both times; another Button has its own", async () => {
    const user = setupUser();
    const d = deferred();
    render(
      <>
        <Button action={() => d.promise}>One</Button>
        <Button action={async () => {}}>Two</Button>
        <Button>Plain</Button>
      </>,
    );
    await user.click(screen.getByRole("button", { name: "One" }));
    const [one] = distinct();
    expect(recordedInstanceTypes()).toEqual([one]);
    await act(async () => d.resolve());
    expect(recordedInstanceTypes()).toEqual([one, one]);
    addTransitionTypeSpy.mockClear();
    await user.click(screen.getByRole("button", { name: "Two" }));
    await flushTasks(2);
    expect(distinct()).toHaveLength(1);
    expect(distinct()[0]).not.toBe(one);
    addTransitionTypeSpy.mockClear();
    await user.click(screen.getByRole("button", { name: "Plain" }));
    expect(recordedInstanceTypes()).toEqual([]);
  });
});
