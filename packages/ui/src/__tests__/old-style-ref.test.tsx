// #243 (conventions 1.4 "Merged refs"): a `render` element whose component merges refs
// React-18-style (react-router's `Link`: a new function per render, no cleanup) makes React call
// the part's merged ref with `null` and then the element on every re-render. The part's internal
// cleanup-style refs must see neither: no throw, no dev warning, no second setup, no leaked
// listener. Rows with a faithful fake (`OldStyleRef`) and with the real react-router `Link`.
import { act, render, screen } from "@testing-library/react";
import { Activity, StrictMode, Suspense, use, useMemo, useState } from "react";
import type { ReactElement } from "react";
import { MemoryRouter, Link } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { HoverCard } from "../hover-card/index.js";
import { Menu } from "../menu/index.js";
import { NavigationMenu } from "../navigation-menu/index.js";
import { Popover } from "../popover/index.js";
import { Tooltip } from "../tooltip/index.js";
import { useMergedRefs } from "../internal/use-merged-refs.js";
import { useRender } from "../internal/use-render.js";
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

/**
 * Mounts a HoverCard whose Trigger is keyed, then remounts the Trigger (a new `key`) while the
 * Root stays (review of #243, B1). Returns the listener counts and the console errors.
 */
async function swapHoverCardTrigger(element: ReactElement<Record<never, never>>) {
  const error = vi.spyOn(console, "error");
  const listeners = trackListeners();
  let swap!: () => void;
  function App() {
    const [k, setK] = useState(0);
    swap = () => setK((v) => v + 1);
    return (
      <HoverCard.Root>
        <HoverCard.Trigger key={k} render={element} href="#p" data-testid="t">
          Profile {k}
        </HoverCard.Trigger>
        <HoverCard.Popup>Card</HoverCard.Popup>
      </HoverCard.Root>
    );
  }
  const result = render(<App />);
  await flushTasks(2);
  const first = screen.getByTestId("t");
  const before = listeners.count(first);
  act(() => swap());
  await flushTasks(2);
  const second = screen.getByTestId("t");
  const counts = {
    before,
    after: listeners.count(second),
    old: listeners.count(first),
    replaced: second !== first,
  };
  const errors = [...error.mock.calls];
  result.unmount();
  vi.restoreAllMocks();
  return { counts, errors };
}

/** A HoverCard with `element` as the Trigger's render element, as a function of `n`. */
const card = (element: ReactElement<Record<never, never>>) => (n: number) => (
  <HoverCard.Root>
    <HoverCard.Trigger render={element} href="#p" data-testid="t" data-n={n}>
      Profile
    </HoverCard.Trigger>
    <HoverCard.Popup>Card</HoverCard.Popup>
  </HoverCard.Root>
);

/** The listener count of a host `<a>` Trigger: the reference for the old-style rows. */
async function hostCount(): Promise<number> {
  const listeners = trackListeners();
  const result = render(card(<a />)(0));
  await flushTasks(2);
  const count = listeners.count(screen.getByTestId("t"));
  result.unmount();
  vi.restoreAllMocks();
  return count;
}

describe("remounts and lifecycles under an old-style ref merger (#243 review)", () => {
  it("a keyed HoverCard.Trigger remount: no 'second Trigger' warning, the new one has its listeners", async () => {
    const host = await swapHoverCardTrigger(<a />);
    const old = await swapHoverCardTrigger(<OldStyleRef tag="a" />);
    expect(host.counts.replaced).toBe(true);
    expect(host.counts.after).toBeGreaterThan(0);
    // The same listeners as with a host <a>, and none left on the removed element.
    expect(old.counts).toEqual(host.counts);
    expect(old.errors).toEqual([]);
  });

  it("a keyed Popover.Trigger remount: no 'second Trigger' warning, the new one still opens", async () => {
    const error = vi.spyOn(console, "error");
    let swap!: () => void;
    function App() {
      const [k, setK] = useState(0);
      swap = () => setK((v) => v + 1);
      return (
        <Popover.Root defaultOpen={false}>
          <Popover.Trigger key={k} render={<OldStyleRef tag="button" />}>
            Open {k}
          </Popover.Trigger>
          <Popover.Popup aria-label="Body">Body</Popover.Popup>
        </Popover.Root>
      );
    }
    render(<App />);
    await flushTasks(2);
    act(() => swap());
    await flushTasks(2);
    expect(error).not.toHaveBeenCalled();
    await setupUser().click(screen.getByRole("button", { name: "Open 1" }));
    expect(screen.getByRole("dialog", { name: "Body" })).toBeInTheDocument();
  });

  it("a useState setter as the part's ref ends with the new element after a render-element swap", async () => {
    // The pattern of `setElement` in menu-popup.tsx and multi-select-popup.tsx: one merged ref,
    // the render element replaced by another (a new node through the same ref).
    let seen: Element | null = null;
    function Part({ tag }: { tag: string }) {
      const [element, setElement] = useState<Element | null>(null);
      seen = element;
      const ref = useMergedRefs<Element | null>(setElement);
      return <OldStyleRef key={tag} tag={tag} ref={ref} data-testid="part" />;
    }
    const result = render(<Part tag="div" />);
    await flushTasks(2);
    expect(seen).toBe(screen.getByTestId("part"));
    result.rerender(<Part tag="section" />);
    await flushTasks(2);
    const node = screen.getByTestId("part");
    expect(node.localName).toBe("section");
    expect(seen).toBe(node);
  });

  it("an inner ref that changes identity on the same element keeps the new registration", async () => {
    // A registration with a guarded cleanup, like `registerTrigger`: the old ref's cleanup must
    // run before the new ref's setup, or it clears the new registration.
    const registry: { current: Element | null } = { current: null };
    const register = () => (node: Element | null) => {
      if (node === null) throw new Error("called with null");
      registry.current = node;
      return () => {
        if (registry.current === node) registry.current = null;
      };
    };
    function Part({ version }: { version: number }) {
      // oxlint-disable-next-line react-hooks/exhaustive-deps -- a new ref per version
      const ref = useMemo(register, [version]);
      return useRender({
        defaultElement: "div",
        render: <OldStyleRef tag="div" data-testid="part" />,
        state: {},
        className: undefined,
        style: undefined,
        children: undefined,
        props: {},
        ref,
      });
    }
    const result = render(<Part version={0} />);
    await flushTasks(2);
    const node = screen.getByTestId("part");
    expect(registry.current).toBe(node);
    result.rerender(<Part version={1} />);
    await flushTasks(2);
    expect(screen.getByTestId("part")).toBe(node);
    expect(registry.current).toBe(node);
  });

  it("StrictMode: the double attach coalesces, the Trigger has a host Trigger's listeners", async () => {
    const expected = await hostCount();
    const error = vi.spyOn(console, "error");
    const listeners = trackListeners();
    const ui = card(<OldStyleRef tag="a" />);
    const result = render(<StrictMode>{ui(0)}</StrictMode>);
    await flushTasks(2);
    for (let n = 1; n <= 3; n++) {
      result.rerender(<StrictMode>{ui(n)}</StrictMode>);
      await flushTasks(2);
    }
    expect(listeners.count(screen.getByTestId("t"))).toBe(expected);
    expect(error).not.toHaveBeenCalled();
  });

  it("Activity hidden then visible: detached while hidden, attached once again when shown", async () => {
    const expected = await hostCount();
    const error = vi.spyOn(console, "error");
    const listeners = trackListeners();
    const ui = (mode: "visible" | "hidden", n: number) => (
      <Activity mode={mode}>{card(<OldStyleRef tag="a" />)(n)}</Activity>
    );
    const result = render(ui("visible", 0));
    await flushTasks(2);
    const node = screen.getByTestId("t");
    expect(listeners.count(node)).toBe(expected);
    result.rerender(ui("hidden", 1));
    await flushTasks(2);
    expect(listeners.count(node)).toBe(0);
    result.rerender(ui("visible", 2));
    await flushTasks(2);
    result.rerender(ui("visible", 3));
    await flushTasks(2);
    expect(listeners.count(screen.getByTestId("t"))).toBe(expected);
    expect(error).not.toHaveBeenCalled();
  });

  it("a Suspense re-suspend hides and restores the Trigger as with a host Trigger", async () => {
    /** Listener counts on the Trigger: mounted, while the boundary shows its fallback, restored. */
    async function cycle(element: ReactElement<Record<never, never>>) {
      const error = vi.spyOn(console, "error");
      const listeners = trackListeners();
      let pending: Promise<void> | null = null;
      let resolve!: () => void;
      function Gate() {
        if (pending !== null) use(pending);
        return null;
      }
      const ui = (n: number) => (
        <Suspense fallback={<p>Loading</p>}>
          {card(element)(n)}
          <Gate />
        </Suspense>
      );
      const result = render(ui(0));
      await flushTasks(2);
      const node = screen.getByTestId("t");
      const counts = [listeners.count(node)];
      pending = new Promise<void>((r) => (resolve = r));
      result.rerender(ui(1));
      await flushTasks(2);
      expect(screen.getByText("Loading")).toBeInTheDocument();
      counts.push(listeners.count(node));
      await act(async () => {
        const settled = pending;
        pending = null;
        resolve();
        await settled;
      });
      result.rerender(ui(2));
      await flushTasks(2);
      expect(screen.getByTestId("t")).toBe(node);
      counts.push(listeners.count(node));
      const errors = [...error.mock.calls];
      result.unmount();
      vi.restoreAllMocks();
      return { counts, errors };
    }
    const host = await cycle(<a />);
    const old = await cycle(<OldStyleRef tag="a" />);
    expect(host.counts[0]).toBeGreaterThan(0);
    expect(old.counts).toEqual(host.counts);
    expect(old.errors).toEqual([]);
  });

  it("an unmount inside the microtask window removes every listener and detaches the consumer ref once", async () => {
    const error = vi.spyOn(console, "error");
    const listeners = trackListeners();
    const consumer = vi.fn();
    const ui = (n: number) => (
      <HoverCard.Root>
        <HoverCard.Trigger ref={consumer} render={<OldStyleRef tag="a" />} href="#p" data-n={n}>
          Profile
        </HoverCard.Trigger>
        <HoverCard.Popup>Card</HoverCard.Popup>
      </HoverCard.Root>
    );
    const result = render(ui(0));
    await flushTasks(2);
    const node = screen.getByText("Profile");
    // The re-render leaves a pending detach; the unmount comes before its microtask.
    result.rerender(ui(1));
    result.unmount();
    await flushTasks(2);
    expect(listeners.count(node)).toBe(0);
    expect(consumer.mock.calls).toEqual([[node], [null]]);
    expect(error).not.toHaveBeenCalled();
  });
});
