// Menu tests (jsdom), mapped to design/components/menu.md section 13.1: Menu.Item actions,
// re-entry, whilePending and details.reject() (the header of menu.test.tsx has the N/A rows).
// Split by topic from menu.test.tsx, whose header lists what only the browser tests cover;
// the harness is src/__tests__/menu-harness.tsx.
import { act, fireEvent, render } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Rejectable } from "../internal/types.js";
import {
  deferred,
  expectNotPending,
  expectPending,
  renderBoth,
  setupUser,
  flushTasks,
  recordClicks,
  errorProbe,
  ErrorWatch,
  expectReported,
} from "../__tests__/helpers.js";
import type { ErrorProbe } from "../__tests__/helpers.js";
import { Menu } from "./index.js";
import type { MenuItemActionDetails, MenuItemState, MenuRootProps } from "./index.js";
import { spyHide } from "../__tests__/overlay-helpers.js";
import { Harness, trigger, popup, item, isOpen, openMenu } from "../__tests__/menu-harness.js";
import type { OpenAction } from "../__tests__/menu-harness.js";
import { byKind } from "../__tests__/by-kind.js";

afterEach(() => {
  vi.useRealTimers();
});

describe("Menu.Item actions", () => {
  it("click: action receives (details) with the click; the menu closes ('activate')", async () => {
    const user = setupUser();
    const action = vi.fn<(details: MenuItemActionDetails) => void>();
    const openChange = vi.fn<OpenAction>();
    const hide = spyHide();
    render(
      <Harness
        root={{ openChangeAction: openChange }}
        content={
          <Menu.Item data-testid="rename" action={action}>
            Rename
          </Menu.Item>
        }
      />,
    );
    await openMenu(user);
    await user.click(item("rename"));
    await flushTasks(2);
    expect(action).toHaveBeenCalledTimes(1);
    expect(action.mock.calls[0]).toHaveLength(1);
    const details = action.mock.calls[0]![0];
    expect(details.event!.type).toBe("click");
    // `event` is virtual: a Server Function never receives it.
    expect(Object.keys(details)).toEqual([]);
    expect(openChange.mock.calls.at(-1)![0]).toBe(false);
    expect(openChange.mock.calls.at(-1)![1].reason).toBe("activate");
    expect(hide).toHaveBeenCalledTimes(1);
    expect(isOpen()).toBe(false);
  });

  it("Enter and Space activate once each, through a click on the item (keydown prevented)", async () => {
    const user = setupUser();
    const action = vi.fn<(details: MenuItemActionDetails) => void>();
    render(
      <Harness
        content={
          <Menu.Item data-testid="rename" action={action} closeOnActivate={false}>
            Rename
          </Menu.Item>
        }
      />,
    );
    await openMenu(user);
    item("rename").focus();
    const clicks = vi.fn();
    item("rename").addEventListener("click", clicks);
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(action).toHaveBeenCalledTimes(2);
    expect(action.mock.calls[0]![0].event!.type).toBe("click");
    expect(clicks).toHaveBeenCalledTimes(2);
    expect(fireEvent.keyDown(item("rename"), { key: "Enter" })).toBe(false);
  });

  it("an action-less item only closes", async () => {
    const user = setupUser();
    render(<Harness />);
    await openMenu(user);
    await user.click(item("rename"));
    await flushTasks(2);
    expect(isOpen()).toBe(false);
  });

  it("a disabled item never activates", async () => {
    const user = setupUser();
    const action = vi.fn();
    render(
      <Harness
        content={
          <Menu.Item data-testid="rename" action={action} disabled>
            Rename
          </Menu.Item>
        }
      />,
    );
    await openMenu(user);
    await user.click(item("rename"));
    item("rename").focus();
    await user.keyboard("{Enter} ");
    await flushTasks(2);
    expect(action).not.toHaveBeenCalled();
    expect(isOpen()).toBe(true);
  });

  it("closeOnActivate={false} keeps the menu open", async () => {
    const user = setupUser();
    const action = vi.fn();
    const hide = spyHide();
    render(
      <Harness
        content={
          <Menu.Item data-testid="refresh" action={action} closeOnActivate={false}>
            Refresh
          </Menu.Item>
        }
      />,
    );
    await openMenu(user);
    await user.click(item("refresh"));
    await flushTasks(2);
    expect(action).toHaveBeenCalledTimes(1);
    expect(hide).not.toHaveBeenCalled();
    expect(isOpen()).toBe(true);
  });

  renderBoth("async item action", (mode) => {
    function Archive({ action }: { action: () => unknown }) {
      const [open, setOpen] = useState(false);
      const root: Partial<MenuRootProps> =
        mode === "controlled"
          ? {
              open,
              // Not in a transition of the parent's: React would hold it for the item's action.
              openChangeAction: setOpen,
            }
          : {};
      return (
        <Harness
          root={root}
          content={
            <>
              <Menu.Item data-testid="archive" action={action}>
                {({ pending }: MenuItemState) => (pending ? "Archiving…" : "Archive")}
              </Menu.Item>
              <Menu.Item data-testid="other">Other</Menu.Item>
            </>
          }
        />
      );
    }

    it("the menu closes at the activation; data-pending on the Trigger, and on the item when opened again", async () => {
      const user = setupUser();
      const work = deferred();
      const hide = spyHide();
      render(<Archive action={() => work.promise} />);
      await openMenu(user);
      await user.click(item("archive"));
      await flushTasks(2);
      expect(hide).toHaveBeenCalledTimes(1);
      expect(isOpen()).toBe(false);
      expectPending(trigger());
      await openMenu(user);
      expectPending(item("archive"));
      expect(item("archive")).toHaveTextContent("Archiving…");
      expectNotPending(item("other"));
      await act(async () => work.resolve());
      await flushTasks(2);
      expectNotPending(trigger());
      expect(item("archive")).toHaveTextContent("Archive");
      expect(hide).toHaveBeenCalledTimes(1);
      expect(isOpen()).toBe(true);
    });

    it("a rejection is reported; the menu stays closed", async () => {
      const user = setupUser();
      const errors = errorProbe();
      const hide = spyHide();
      render(
        <Harness
          content={
            <ErrorWatch probe={errors}>
              <Menu.Item
                data-testid="archive"
                action={async () => {
                  throw new Error("archive failed");
                }}
              >
                Archive
              </Menu.Item>
            </ErrorWatch>
          }
        />,
      );
      await openMenu(user);
      await user.click(item("archive"));
      await flushTasks(2);
      expectReported(errors, expect.objectContaining({ message: "archive failed" }));
      expect(hide).toHaveBeenCalledTimes(1);
      expect(isOpen()).toBe(false);
      expectNotPending(trigger());
    });

    // #148, menu.md 2.4
    it("Escape while a keep-open item's action runs: the fact closes the menu at once; no request", async () => {
      const user = setupUser();
      const work = deferred();
      const openChange = vi.fn<OpenAction>();
      const fact = vi.fn<OpenAction>();
      render(
        <Harness
          root={{ openChangeAction: byKind(openChange, fact) }}
          content={
            <Menu.Item data-testid="archive" closeOnActivate={false} action={() => work.promise}>
              Archive
            </Menu.Item>
          }
        />,
      );
      await openMenu(user);
      await user.click(item("archive"));
      await act(async () => popup().hidePopover());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expect(fact.mock.calls.map(([next, d]) => [next, d.reason])).toEqual([[false, "dismiss"]]);
      // The item's action, not the close, is pending on the Trigger.
      expectPending(trigger());
      expect(trigger()).not.toHaveAttribute("data-open");
      await act(async () => work.resolve());
      await flushTasks(2);
      expect(openChange.mock.calls.map(([next]) => next)).toEqual([true]);
      expectNotPending(trigger());
      expect(isOpen()).toBe(false);
    });
  });

  // #81
  describe("re-entry (design/components/button.md 16.4)", () => {
    it("opened again: a second Enter, Space and click while pending are ignored and cancelled; no second close", async () => {
      const user = setupUser();
      const work = deferred();
      const action = vi.fn(() => work.promise);
      const openChange = vi.fn<OpenAction>();
      const hide = spyHide();
      render(
        <Harness
          root={{ openChangeAction: openChange }}
          content={
            <Menu.Item data-testid="archive" action={action}>
              Archive
            </Menu.Item>
          }
        />,
      );
      await openMenu(user);
      const archive = item("archive");
      expect(archive).not.toHaveAttribute("aria-disabled");
      const clicks = recordClicks();
      await user.click(archive);
      // The popup's `toggle` first: before it, a press on the Trigger does nothing (conventions 3.9.2.2).
      await flushTasks(2);
      await openMenu(user);
      expect(item("archive")).toBe(archive);
      clicks.length = 1;
      archive.focus();
      await user.keyboard("{Enter}");
      await user.keyboard(" ");
      await user.click(archive);
      expect(action).toHaveBeenCalledTimes(1);
      // The first click was not cancelled; Enter and Space reach the item through its click.
      expect(clicks).toEqual([false, true, true, true]);
      expect(archive).toHaveAttribute("aria-disabled", "true");
      expectPending(archive);
      expect(archive).not.toHaveAttribute("data-disabled");
      expect(archive).toHaveFocus();
      expect(isOpen()).toBe(true);
      await act(async () => work.resolve());
      await flushTasks(2);
      expect(openChange.mock.calls.filter(([next]) => !next)).toHaveLength(1);
      expect(hide).toHaveBeenCalledTimes(1);
      // Settled in an open menu: the same item, idle.
      expect(isOpen()).toBe(true);
      expect(item("archive")).toBe(archive);
      expect(item("archive")).not.toHaveAttribute("aria-disabled");
      expectNotPending(item("archive"));
    });

    it("two activations in one task call the action once", async () => {
      const user = setupUser();
      const work = deferred();
      const action = vi.fn(() => work.promise);
      render(
        <Harness
          content={
            <Menu.Item data-testid="archive" action={action}>
              Archive
            </Menu.Item>
          }
        />,
      );
      await openMenu(user);
      let second = true;
      act(() => {
        fireEvent.click(item("archive"));
        second = fireEvent.click(item("archive"));
      });
      expect(action).toHaveBeenCalledTimes(1);
      expect(second).toBe(false); // cancelled
      await act(async () => work.resolve());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
    });

    it("closeOnActivate={false}: the second activation is ignored; after settle the next one runs", async () => {
      const user = setupUser();
      const runs = [deferred(), deferred()];
      let call = 0;
      const action = vi.fn(() => runs[call++]!.promise);
      render(
        <Harness
          content={
            <Menu.Item data-testid="refresh" action={action} closeOnActivate={false}>
              Refresh
            </Menu.Item>
          }
        />,
      );
      await openMenu(user);
      const refresh = item("refresh");
      refresh.focus();
      await user.keyboard("{Enter}");
      await user.keyboard("{Enter}");
      expect(action).toHaveBeenCalledTimes(1);
      expect(refresh).toHaveAttribute("aria-disabled", "true");
      expectPending(refresh);
      await act(async () => runs[0]!.resolve());
      await flushTasks(2);
      expect(refresh).not.toHaveAttribute("aria-disabled");
      expectNotPending(refresh);
      expect(isOpen()).toBe(true);
      await user.keyboard("{Enter}");
      expect(action).toHaveBeenCalledTimes(2);
      await act(async () => runs[1]!.resolve());
    });

    it("a pending item is still an enabled item for the arrows, Home / End and typeahead", async () => {
      const user = setupUser();
      const work = deferred();
      render(
        <Harness
          content={
            <>
              <Menu.Item
                data-testid="refresh"
                action={() => work.promise}
                closeOnActivate={false}
                whilePending="ignore"
              >
                Refresh
              </Menu.Item>
              <Menu.Item data-testid="rename">Rename</Menu.Item>
              <Menu.Item data-testid="delete">Delete</Menu.Item>
            </>
          }
        />,
      );
      await openMenu(user);
      await user.click(item("refresh"));
      expect(item("refresh")).toHaveAttribute("aria-disabled", "true");
      item("refresh").focus();
      await user.keyboard("{ArrowDown}");
      expect(item("rename")).toHaveFocus();
      await user.keyboard("{ArrowUp}");
      expect(item("refresh")).toHaveFocus();
      await user.keyboard("{End}");
      expect(item("delete")).toHaveFocus();
      await user.keyboard("{Home}");
      expect(item("refresh")).toHaveFocus();
      item("delete").focus();
      await user.keyboard("r");
      expect(item("refresh")).toHaveFocus();
      expectPending(item("refresh"));
      await act(async () => work.resolve());
    });

    it("a rejection is reported; the menu stays open, focus stays on the item, and it runs again", async () => {
      const user = setupUser();
      const errors = errorProbe();
      const runs = [deferred(), deferred()];
      let call = 0;
      render(
        <Harness
          content={
            <ErrorWatch probe={errors}>
              <Menu.Item
                data-testid="archive"
                closeOnActivate={false}
                action={() => runs[call++]!.promise}
              >
                Archive
              </Menu.Item>
            </ErrorWatch>
          }
        />,
      );
      await openMenu(user);
      await user.click(item("archive"));
      await act(async () => runs[0]!.reject(new Error("first failed")));
      await flushTasks(2);
      expectReported(errors, expect.objectContaining({ message: "first failed" }));
      expect(errors.reported.mock.calls[0]![1]).toEqual({ component: "Menu", scope: [] });
      expect(isOpen()).toBe(true);
      expect(document.activeElement).toBe(item("archive"));
      expectNotPending(item("archive"));
      await user.click(item("archive"));
      expect(call).toBe(2);
      await act(async () => runs[1]!.resolve());
    });
  });

  // #146, conventions 2.5.1: the default is "ignore" for every item (#329); "run" mode overlaps runs.
  describe("whilePending (#146)", () => {
    it('closeOnActivate={false} with whilePending="run" runs every activation: no aria-disabled, pending until both settle', async () => {
      const user = setupUser();
      const runs = [deferred(), deferred()];
      let call = 0;
      const action = vi.fn(() => runs[call++]!.promise);
      const hide = spyHide();
      render(
        <Harness
          content={
            <Menu.Item
              data-testid="zoom"
              action={action}
              closeOnActivate={false}
              whilePending="run"
            >
              Zoom in
            </Menu.Item>
          }
        />,
      );
      await openMenu(user);
      const zoom = item("zoom");
      zoom.focus();
      const clicks = recordClicks();
      await user.keyboard("{Enter}");
      await user.keyboard("{Enter}");
      expect(action).toHaveBeenCalledTimes(2);
      expect(clicks).toEqual([false, false]);
      expect(zoom).not.toHaveAttribute("aria-disabled");
      expectPending(zoom);
      await act(async () => runs[1]!.resolve());
      expectPending(zoom);
      expect(zoom).not.toHaveAttribute("aria-disabled");
      await act(async () => runs[0]!.resolve());
      await flushTasks(2);
      expectNotPending(zoom);
      expect(hide).not.toHaveBeenCalled();
      expect(isOpen()).toBe(true);
    });

    it('a closing item with whilePending="run": two calls, one close', async () => {
      const user = setupUser();
      const runs = [deferred(), deferred()];
      let call = 0;
      const action = vi.fn(() => runs[call++]!.promise);
      const openChange = vi.fn<OpenAction>();
      const hide = spyHide();
      render(
        <Harness
          root={{ openChangeAction: openChange }}
          content={
            <Menu.Item data-testid="log" action={action} whilePending="run">
              Log
            </Menu.Item>
          }
        />,
      );
      await openMenu(user);
      let second = false;
      act(() => {
        fireEvent.click(item("log"));
        second = fireEvent.click(item("log"));
      });
      expect(second).toBe(true); // not cancelled
      expect(action).toHaveBeenCalledTimes(2);
      expect(item("log")).not.toHaveAttribute("aria-disabled");
      await act(async () => runs[0]!.resolve());
      await act(async () => runs[1]!.resolve());
      await flushTasks(2);
      expect(openChange.mock.calls.filter(([next]) => !next)).toHaveLength(1);
      expect(hide).toHaveBeenCalledTimes(1);
      expect(isOpen()).toBe(false);
    });

    it("without action: data-pending while the Root's close is awaited, no aria-disabled (#183)", async () => {
      const user = setupUser();
      const openChange = vi.fn<OpenAction>();
      const hide = spyHide();
      render(
        <Harness
          root={{ openChangeAction: openChange }}
          content={
            <Menu.Item data-testid="plain" whilePending="ignore">
              Plain
            </Menu.Item>
          }
        />,
      );
      await openMenu(user);
      const closing = deferred();
      openChange.mockImplementation((next) => (next ? undefined : closing.promise));
      const plain = item("plain");
      await user.click(plain);
      await flushTasks(2);
      // Conventions 4.3: the item the user acted on shows the wait; nothing of its own is in
      // flight to ignore, so `whilePending` resolves to "run" (2.5.1) and no aria-disabled.
      expectPending(plain);
      expect(plain).not.toHaveAttribute("aria-disabled");
      expect(isOpen()).toBe(true);
      expect(openChange.mock.calls.map(([next]) => next)).toEqual([true, false]);
      await act(async () => closing.resolve());
      await flushTasks(2);
      expect(hide).toHaveBeenCalledTimes(1);
      expect(isOpen()).toBe(false);
    });

    it("without action: the close is requested during the click's dispatch (#183)", async () => {
      const user = setupUser();
      const phases: number[] = [];
      const openChange = vi.fn<OpenAction>((next, details) => {
        if (!next) phases.push(details.event!.eventPhase);
      });
      render(
        <Harness
          root={{ openChangeAction: openChange }}
          content={<Menu.Item data-testid="plain">Plain</Menu.Item>}
        />,
      );
      await openMenu(user);
      await user.click(item("plain"));
      await flushTasks(2);
      // The synchronous prefix of `openChangeAction(false)` ran inside the event dispatch, as
      // for a Close part without `action`.
      expect(phases).toHaveLength(1);
      expect(phases[0]).not.toBe(Event.NONE);
      expect(isOpen()).toBe(false);
    });

    it("closeOnActivate={false} ignores a second activation by default, as a closing item", async () => {
      const user = setupUser();
      const work = deferred();
      const action = vi.fn(() => work.promise);
      render(
        <Harness
          content={
            <Menu.Item data-testid="keep" action={action} closeOnActivate={false}>
              Keep
            </Menu.Item>
          }
        />,
      );
      await openMenu(user);
      await user.click(item("keep"));
      await user.click(item("keep"));
      expect(action).toHaveBeenCalledTimes(1);
      expect(item("keep")).toHaveAttribute("aria-disabled", "true");
      await act(async () => work.resolve());
    });

    function KeepOpen({
      runs,
      errors,
    }: {
      runs: { promise: Promise<void> }[];
      errors: ErrorProbe;
    }) {
      let call = 0;
      return (
        <Harness
          content={
            <ErrorWatch probe={errors}>
              <Menu.Item
                data-testid="zoom"
                closeOnActivate={false}
                whilePending="run"
                action={() => runs[call++]!.promise}
              >
                Zoom in
              </Menu.Item>
            </ErrorWatch>
          }
        />
      );
    }

    it.each([
      ["while the newer run is pending", false],
      ["after the newer run resolved", true],
    ] as const)('"run": an older run rejecting %s is reported', async (_l, newerFirst) => {
      const user = setupUser();
      const errors = errorProbe();
      const runs = [deferred(), deferred()];
      render(<KeepOpen runs={runs} errors={errors} />);
      await openMenu(user);
      await user.click(item("zoom"));
      await user.click(item("zoom"));
      if (newerFirst) await act(async () => runs[1]!.resolve());
      const older = new Error("older");
      await act(async () => runs[0]!.reject(older));
      if (!newerFirst) await act(async () => runs[1]!.resolve());
      expectReported(errors, older);
      expectNotPending(item("zoom"));
    });

    it('"run": the latest run rejecting is reported; the menu stays open', async () => {
      const user = setupUser();
      const errors = errorProbe();
      const runs = [deferred(), deferred()];
      render(<KeepOpen runs={runs} errors={errors} />);
      await openMenu(user);
      await user.click(item("zoom"));
      await user.click(item("zoom"));
      const latest = new Error("latest");
      await act(async () => runs[1]!.reject(latest));
      await act(async () => runs[0]!.resolve());
      expectReported(errors, latest);
      expect(isOpen()).toBe(true);
    });

    it('"run" on a closing item: the first run resolves, the latest rejects: reported, the menu stays closed', async () => {
      const user = setupUser();
      const errors = errorProbe();
      const runs = [deferred(), deferred()];
      let call = 0;
      render(
        <Harness
          content={
            <ErrorWatch probe={errors}>
              <Menu.Item data-testid="log" whilePending="run" action={() => runs[call++]!.promise}>
                Log
              </Menu.Item>
            </ErrorWatch>
          }
        />,
      );
      await openMenu(user);
      await user.click(item("log"));
      // The popup's `toggle` first: before it, a press on the Trigger does nothing (conventions 3.9.2.2).
      await flushTasks(2);
      await openMenu(user);
      await user.click(item("log"));
      expect(call).toBe(2);
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      await act(async () => runs[0]!.resolve());
      await flushTasks(2);
      // Pending until the last run in flight is over.
      expectPending(trigger());
      const late = new Error("late");
      await act(async () => runs[1]!.reject(late));
      await flushTasks(2);
      expectReported(errors, late);
      expectNotPending(trigger());
      expect(isOpen()).toBe(false);
    });

    it('"run" on a closing item: the latest resolves first, an older run rejects later: reported, pending until then', async () => {
      const user = setupUser();
      const errors = errorProbe();
      const runs = [deferred(), deferred()];
      let call = 0;
      render(
        <Harness
          content={
            <ErrorWatch probe={errors}>
              <Menu.Item data-testid="log" whilePending="run" action={() => runs[call++]!.promise}>
                Log
              </Menu.Item>
            </ErrorWatch>
          }
        />,
      );
      await openMenu(user);
      await user.click(item("log"));
      // The popup's `toggle` first: before it, a press on the Trigger does nothing (conventions 3.9.2.2).
      await flushTasks(2);
      await openMenu(user);
      await user.click(item("log"));
      await act(async () => runs[1]!.resolve());
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      expectPending(trigger());
      const older = new Error("older");
      await act(async () => runs[0]!.reject(older));
      await flushTasks(2);
      expectReported(errors, older);
      expectNotPending(trigger());
      expect(isOpen()).toBe(false);
    });
  });

  it("render={<a href />}: Enter clicks the link (activation through onClick)", async () => {
    const user = setupUser();
    const action = vi.fn<(details: MenuItemActionDetails) => void>();
    render(
      <Harness
        content={
          <Menu.Item data-testid="link" render={<a href="#new" />} action={action}>
            New
          </Menu.Item>
        }
      />,
    );
    await openMenu(user);
    const link = item("link");
    expect(link.tagName).toBe("A");
    expect(link).not.toHaveAttribute("type");
    expect(link).toHaveAttribute("role", "menuitem");
    link.focus();
    await user.keyboard("{Enter}");
    await flushTasks(2);
    expect(action).toHaveBeenCalledTimes(1);
    expect(action.mock.calls[0]![0].event!.type).toBe("click");
    expect(isOpen()).toBe(false);
  });

  it("an action that settles after the menu was opened again does not close it", async () => {
    const user = setupUser();
    const work = deferred();
    render(
      <Harness
        popup={{ keepMounted: true }}
        content={
          <>
            <Menu.Item data-testid="archive" action={() => work.promise}>
              Archive
            </Menu.Item>
            <Menu.CheckboxItem data-testid="box" closeOnActivate>
              Compact
            </Menu.CheckboxItem>
          </>
        }
      />,
    );
    await openMenu(user);
    await user.click(item("archive"));
    await flushTasks(2);
    expect(isOpen()).toBe(false);
    await openMenu(user);
    await act(async () => work.resolve());
    await flushTasks(2);
    expect(isOpen()).toBe(true);
  });

  it("pointermove focuses the item (no-op when already focused)", async () => {
    const user = setupUser();
    render(<Harness />);
    await openMenu(user);
    expect(item("rename")).toHaveFocus();
    fireEvent.pointerMove(item("duplicate"), { pointerType: "mouse" });
    expect(item("duplicate")).toHaveFocus();
    const focus = vi.spyOn(item("duplicate"), "focus");
    fireEvent.pointerMove(item("duplicate"), { pointerType: "mouse" });
    expect(focus).not.toHaveBeenCalled();
    fireEvent.pointerMove(item("archive"), { pointerType: "mouse" });
    expect(item("archive")).toHaveFocus();
  });
});

// #207 (conventions 2.4.1): an item's action that called `details.reject()`: nothing is thrown or
// reported, and a checkable item rolls back. The close does not depend on it (menu.md 2.3).
describe("details.reject() in menu items", () => {
  function stubReport() {
    const reportError = vi.fn();
    vi.stubGlobal("reportError", reportError);
    return reportError;
  }

  it("Menu.Item: the menu closes, nothing is reported; the next activation runs", async () => {
    const user = setupUser();
    const reportError = stubReport();
    const errors = errorProbe();
    let call = 0;
    const action = vi.fn((details: MenuItemActionDetails & Rejectable) => {
      if (call++ === 0) details.reject();
    });
    render(
      <Harness
        errors={errors}
        content={
          <Menu.Item data-testid="rename" action={action}>
            Rename
          </Menu.Item>
        }
      />,
    );
    await openMenu(user);
    await user.click(item("rename"));
    await flushTasks(2);
    expect(action).toHaveBeenCalledTimes(1);
    expect(isOpen()).toBe(false);
    expectReported(errors);
    expect(reportError).not.toHaveBeenCalled();
    expectNotPending(trigger());
    await openMenu(user);
    await user.click(item("rename"));
    await flushTasks(2);
    expect(action).toHaveBeenCalledTimes(2);
    expect(isOpen()).toBe(false);
  });

  it("Menu.CheckboxItem: the check rolls back and the menu stays open", async () => {
    const user = setupUser();
    const reportError = stubReport();
    const errors = errorProbe();
    const d = deferred();
    render(
      <Harness
        errors={errors}
        content={
          <Menu.CheckboxItem
            data-testid="box"
            defaultChecked={false}
            checkedChangeAction={async (_next, details) => {
              await d.promise;
              details.reject();
            }}
          >
            Compact
          </Menu.CheckboxItem>
        }
      />,
    );
    await openMenu(user);
    await user.click(item("box"));
    expect(item("box")).toHaveAttribute("aria-checked", "true");
    await act(async () => d.resolve());
    await flushTasks(2);
    expect(item("box")).toHaveAttribute("aria-checked", "false");
    expect(isOpen()).toBe(true);
    expectReported(errors);
    expect(reportError).not.toHaveBeenCalled();
  });

  it("Menu.RadioGroup: the selection rolls back and the menu stays open", async () => {
    const user = setupUser();
    const reportError = stubReport();
    const errors = errorProbe();
    render(
      <Harness
        errors={errors}
        content={
          <Menu.RadioGroup
            defaultValue="name"
            valueChangeAction={(_next, details) => details.reject()}
          >
            <Menu.RadioItem data-testid="by-name" value="name">
              Name
            </Menu.RadioItem>
            <Menu.RadioItem data-testid="by-date" value="date">
              Date
            </Menu.RadioItem>
          </Menu.RadioGroup>
        }
      />,
    );
    await openMenu(user);
    await user.click(item("by-date"));
    await flushTasks(2);
    expect(item("by-name")).toHaveAttribute("aria-checked", "true");
    expect(item("by-date")).toHaveAttribute("aria-checked", "false");
    expect(isOpen()).toBe(true);
    expectReported(errors);
    expect(reportError).not.toHaveBeenCalled();
  });
});
