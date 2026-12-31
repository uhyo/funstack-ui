// The write after an async action (conventions 2.3), in a browser: an uncontrolled Dialog that opens
// and closes while a Button saves. The focus, the view transition with its types, and no frame
// with the old state.
import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Button } from "../button/index.js";
import { Dialog } from "../dialog/index.js";
import { Tabs } from "../tabs/index.js";
import { leaveActEnvironment, sleep, spyViewTransitions } from "./browser-helpers.js";
import { onCleanup } from "./cleanups.js";
import { deferred } from "./helpers.js";

/** The `types` of each view transition. */
function recordTypes(): string[][] {
  const calls: string[][] = [];
  const spy = spyViewTransitions((arg) =>
    calls.push([...((arg as { types?: Iterable<string> } | undefined)?.types ?? [])]),
  );
  onCleanup(() => spy.restore());
  return calls;
}

it.each(["before", "after"] as const)(
  "an uncontrolled Dialog opens after its async action; a Button's save started %s it",
  async (when) => {
    onCleanup(leaveActEnvironment());
    const save = deferred();
    render(
      <>
        <Button action={() => save.promise}>Save</Button>
        <Dialog.Root defaultOpen={false} openChangeAction={() => sleep(50)}>
          <Dialog.Trigger>Edit</Dialog.Trigger>
          <Dialog.Popup data-testid="popup" transition="fade">
            <Dialog.Title>Title</Dialog.Title>
            <input aria-label="Name" />
            <Dialog.Close>Done</Dialog.Close>
          </Dialog.Popup>
        </Dialog.Root>
      </>,
    );
    await sleep(50);
    if (when === "before") screen.getByText("Save").click();
    await sleep(20);
    const types = recordTypes();
    const popup = () => screen.queryByTestId<HTMLDialogElement>("popup");
    screen.getByText("Edit").focus();
    screen.getByText("Edit").click();
    if (when === "after") {
      await sleep(20);
      screen.getByText("Save").click();
    }
    await vi.waitFor(() => expect(popup()?.open).toBe(true));
    await sleep(300);
    expect(popup()!.contains(document.activeElement)).toBe(true);
    expect(types).toHaveLength(1);
    expect(types[0]).toEqual(expect.arrayContaining(["fsui-dialog", "fsui-dialog-open"]));
    screen.getByText("Done").click();
    await vi.waitFor(() => expect(popup()?.open ?? false).toBe(false));
    await sleep(300);
    expect(document.activeElement).toBe(screen.getByText("Edit"));
    expect(types).toHaveLength(2);
    expect(types[1]).toEqual(expect.arrayContaining(["fsui-dialog", "fsui-dialog-close"]));
    expect(screen.getByText("Save")).toHaveAttribute("data-pending");
    // The end of the save changes nothing.
    save.resolve();
    await vi.waitFor(() => expect(screen.getByText("Save")).not.toHaveAttribute("data-pending"));
    await sleep(100);
    expect(popup()?.open ?? false).toBe(false);
    expect(types).toHaveLength(2);
    expect(document.activeElement).toBe(screen.getByText("Edit"));
  },
);

it("uncontrolled Tabs with an async valueChangeAction, while a Button in the panel saves", async () => {
  onCleanup(leaveActEnvironment());
  const save = deferred();
  render(
    <Tabs.Root defaultValue="a" valueChangeAction={() => sleep(50)}>
      <Tabs.List aria-label="T">
        <Tabs.Tab value="a">Tab a</Tabs.Tab>
        <Tabs.Tab value="b">Tab b</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="a">
        <Button action={() => save.promise}>Save</Button>
      </Tabs.Panel>
      <Tabs.Panel value="b">
        <p data-testid="b">b</p>
      </Tabs.Panel>
    </Tabs.Root>,
  );
  await sleep(50);
  screen.getByText("Save").click();
  await sleep(20);
  const selected: (string | null)[] = [];
  const tab = screen.getByText("Tab b");
  tab.click();
  let watching = true;
  const watch = () => {
    selected.push(tab.getAttribute("aria-selected"));
    if (watching) requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
  await vi.waitFor(() => expect(screen.queryByTestId("b")?.checkVisibility()).toBe(true));
  await sleep(100);
  save.resolve();
  await sleep(100);
  watching = false;
  expect(new Set(selected)).toEqual(new Set(["true"]));
  expect(document.querySelector("[data-pending]")).toBeNull();
});
