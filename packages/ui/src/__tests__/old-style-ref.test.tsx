// #243 (conventions 1.4 "Merged refs"): a `render` element whose component merges refs
// React-18-style (react-router's `Link`: a new function per render, no cleanup) makes React call
// the part's merged ref with `null` and then the element on every re-render. The part's internal
// cleanup-style refs must see neither: no throw, no dev warning, no second setup, no leaked
// listener. Rows with a faithful fake (`OldStyleRef`) and with the real react-router `Link`.
import { act, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter, Link } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { HoverCard } from "../hover-card/index.js";
import { Menu } from "../menu/index.js";
import { NavigationMenu } from "../navigation-menu/index.js";
import { Popover } from "../popover/index.js";
import { Tooltip } from "../tooltip/index.js";
import { OldStyleRef, sawNull, trackListeners } from "./old-style-ref.js";
import { flushTasks, setupUser } from "./helpers.js";

/**
 * Mounts `ui(0)`, then re-renders it with `n` = 1..`times` (each a new element tree, so every
 * part and its render element re-renders), flushing microtasks after each. Returns the console
 * spies and the listener tracker, started before the mount.
 */
async function mountAndRerender(ui: (n: number) => ReactElement, times = 4) {
  const error = vi.spyOn(console, "error");
  const warn = vi.spyOn(console, "warn");
  const listeners = trackListeners();
  const result = render(ui(0));
  await flushTasks(2);
  const afterMount = listeners.count();
  for (let n = 1; n <= times; n++) {
    result.rerender(ui(n));
    await flushTasks(2);
  }
  return { error, warn, listeners, afterMount, result };
}

function expectClean(run: Awaited<ReturnType<typeof mountAndRerender>>, node: Element): void {
  expect(sawNull.has(node)).toBe(true);
  expect(run.error).not.toHaveBeenCalled();
  expect(run.warn).not.toHaveBeenCalled();
  expect(run.listeners.count()).toBe(run.afterMount);
}

describe("a render element that merges refs old-style (#243)", () => {
  it("NavigationMenu.Link: no throw, one click listener, one close per activation", async () => {
    const action = vi.fn();
    const ui = (n: number) => (
      <NavigationMenu.Root aria-label="Main">
        <NavigationMenu.List>
          <NavigationMenu.Item defaultOpen openChangeAction={action}>
            <NavigationMenu.Trigger>Products</NavigationMenu.Trigger>
            <NavigationMenu.Popup keepMounted>
              <NavigationMenu.Link
                render={<OldStyleRef tag="a" data-n={n} />}
                href="#a"
                data-testid="nav-link"
              >
                Analytics
              </NavigationMenu.Link>
            </NavigationMenu.Popup>
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu.Root>
    );
    const run = await mountAndRerender(ui);
    const link = screen.getByTestId("nav-link");
    expectClean(run, link);
    expect(run.listeners.count(link)).toBe(1);

    // One close per activation: a duplicated listener would request it twice.
    const user = setupUser();
    await user.click(link);
    expect(action).toHaveBeenCalledTimes(1);
    expect(action).toHaveBeenLastCalledWith(false, expect.objectContaining({ reason: "activate" }));
  });

  it("HoverCard.Trigger: no throw, no false 'second Trigger' warning, listeners not duplicated", async () => {
    const ui = (n: number) => (
      <HoverCard.Root>
        <HoverCard.Trigger render={<OldStyleRef tag="a" data-n={n} />} href="#profile">
          Profile
        </HoverCard.Trigger>
        <HoverCard.Popup>Card</HoverCard.Popup>
      </HoverCard.Root>
    );
    const run = await mountAndRerender(ui);
    expectClean(run, screen.getByRole("link", { name: "Profile" }));
  });

  it("Popover.Trigger: no throw, no false 'second Trigger' warning, still opens the popup", async () => {
    const ui = (n: number) => (
      <Popover.Root defaultOpen={false}>
        <Popover.Trigger render={<OldStyleRef tag="button" data-n={n} />}>Open</Popover.Trigger>
        <Popover.Popup aria-label="Body">Body</Popover.Popup>
      </Popover.Root>
    );
    const run = await mountAndRerender(ui);
    const trigger = screen.getByRole("button", { name: "Open" });
    expectClean(run, trigger);
    const user = setupUser();
    await user.click(trigger);
    expect(screen.getByRole("dialog", { name: "Body" })).toBeInTheDocument();
  });

  it("Menu.Item and Tooltip.Trigger (refs without DOM setup) stay clean too", async () => {
    const ui = (n: number) => (
      <>
        <Menu.Root defaultOpen>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Popup keepMounted aria-label="Actions">
            <Menu.Item render={<OldStyleRef tag="div" data-n={n} />}>Open</Menu.Item>
          </Menu.Popup>
        </Menu.Root>
        <Tooltip.Root>
          <Tooltip.Trigger render={<OldStyleRef tag="button" data-n={n} />}>Bold</Tooltip.Trigger>
          <Tooltip.Popup>Bold text</Tooltip.Popup>
        </Tooltip.Root>
      </>
    );
    const run = await mountAndRerender(ui);
    expectClean(run, screen.getByRole("menuitem", { name: "Open" }));
    expectClean(run, screen.getByRole("button", { name: "Bold" }));
  });

  it("a consumer ref passed with the part's ref sees one attach and one detach", async () => {
    const consumer = vi.fn();
    const ui = (n: number) => (
      <Popover.Root>
        <Popover.Trigger ref={consumer} render={<OldStyleRef tag="button" data-n={n} />}>
          Open
        </Popover.Trigger>
        <Popover.Popup aria-label="Body">Body</Popover.Popup>
      </Popover.Root>
    );
    const run = await mountAndRerender(ui);
    const trigger = screen.getByRole("button", { name: "Open" });
    expect(consumer.mock.calls).toEqual([[trigger]]);
    run.result.unmount();
    await act(async () => {});
    expect(consumer.mock.calls).toEqual([[trigger], [null]]);
  });

  it("switching the render element to another node detaches the old one first", async () => {
    const error = vi.spyOn(console, "error");
    const listeners = trackListeners();
    const ui = (tag: string) => (
      <HoverCard.Root>
        <HoverCard.Trigger render={<OldStyleRef key={tag} tag={tag} />} href="#p" tabIndex={0}>
          Profile
        </HoverCard.Trigger>
        <HoverCard.Popup>Card</HoverCard.Popup>
      </HoverCard.Root>
    );
    const result = render(ui("a"));
    await act(async () => {});
    const first = screen.getByText("Profile");
    const count = listeners.count();
    result.rerender(ui("span"));
    await act(async () => {});
    const second = screen.getByText("Profile");
    expect(second).not.toBe(first);
    expect(listeners.count(first)).toBe(0);
    expect(listeners.count()).toBe(count);
    expect(error).not.toHaveBeenCalled();
  });
});

describe("the real react-router Link as a render element (#243)", () => {
  it("NavigationMenu.Link, HoverCard.Trigger, Popover.Trigger, Menu.Item, Tooltip.Trigger", async () => {
    const ui = (n: number) => (
      <MemoryRouter>
        <NavigationMenu.Root aria-label="Main" data-n={n}>
          <NavigationMenu.List>
            <NavigationMenu.Item defaultOpen>
              <NavigationMenu.Trigger>Products</NavigationMenu.Trigger>
              <NavigationMenu.Popup keepMounted>
                <NavigationMenu.Link data-testid="nav-link" render={<Link to="/a" />}>
                  Analytics
                </NavigationMenu.Link>
              </NavigationMenu.Popup>
            </NavigationMenu.Item>
          </NavigationMenu.List>
        </NavigationMenu.Root>
        <HoverCard.Root>
          <HoverCard.Trigger render={<Link to="/profile" />}>Profile</HoverCard.Trigger>
          <HoverCard.Popup>Card</HoverCard.Popup>
        </HoverCard.Root>
        <Popover.Root defaultOpen={false}>
          <Popover.Trigger render={<Link to="/settings" />}>Settings</Popover.Trigger>
          <Popover.Popup aria-label="Body">Body</Popover.Popup>
        </Popover.Root>
        <Menu.Root defaultOpen>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Popup keepMounted aria-label="Actions">
            <Menu.Item render={<Link to="/users" />}>Users</Menu.Item>
          </Menu.Popup>
        </Menu.Root>
        <Tooltip.Root>
          <Tooltip.Trigger render={<Link to="/help" />}>Help</Tooltip.Trigger>
          <Tooltip.Popup>Help text</Tooltip.Popup>
        </Tooltip.Root>
      </MemoryRouter>
    );
    const run = await mountAndRerender(ui);
    // The one expected warning: a Popover.Trigger that renders a link (design/components/popover.md).
    expect(run.error.mock.calls).toEqual([
      [expect.stringMatching(/^Popover\.Trigger: rendered a <a>\. Only a <button>/)],
    ]);
    expect(run.warn).not.toHaveBeenCalled();
    expect(run.listeners.count()).toBe(run.afterMount);
    const link = screen.getByTestId("nav-link");
    expect(run.listeners.count(link)).toBe(1);
    expect(screen.getByRole("link", { name: "Profile" })).toHaveAttribute("href", "/profile");
  });
});
