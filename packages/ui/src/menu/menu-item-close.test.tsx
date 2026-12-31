// Menu tests (jsdom) of design/components/menu.md 2.3: a menu closes when an item is chosen, the
// Root is pending for the item's action, and the closed Popup keeps the item while its action is
// unsettled. Focus and the top layer are in menu-item-close.browser.test.tsx.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  deferred,
  errorProbe,
  ErrorWatch,
  expectNotPending,
  expectPending,
  expectReported,
  flushTasks,
  setupUser,
} from "../__tests__/helpers.js";
import { Harness, isOpen, item, openMenu, popup, trigger } from "../__tests__/menu-harness.js";
import type { OpenAction } from "../__tests__/menu-harness.js";
import { Menubar } from "../menubar/index.js";
import { Menu } from "./index.js";
import type { MenuItemProps, MenuRootProps, MenuRootState } from "./index.js";

const saved = () => screen.queryByTestId("archive");

/** "Archive" with `action`, and "Rename" with `rename`. */
function rows(action: MenuItemProps["action"], props?: Partial<MenuItemProps>, rename = vi.fn()) {
  return (
    <>
      <Menu.Item data-testid="archive" action={action} {...props}>
        Archive
      </Menu.Item>
      <Menu.Item data-testid="rename" action={rename}>
        Rename
      </Menu.Item>
    </>
  );
}

async function click(id: string) {
  await act(async () => void fireEvent.click(item(id)));
  await flushTasks(2);
}

async function reopen() {
  await act(async () => void fireEvent.click(trigger()));
  await flushTasks(2);
  expect(isOpen()).toBe(true);
}

describe("the close at the activation", () => {
  it.each([true, false])(
    "asks for the close in the event, after the action's synchronous part (async: %s)",
    async (isAsync) => {
      const save = deferred();
      const log: string[] = [];
      const user = setupUser();
      const openChange = vi.fn<OpenAction>((next, details) => {
        if (!next) log.push(`close ${details.reason} ${details.event?.type}`);
      });
      const action = () => {
        log.push("action");
        return isAsync ? save.promise : undefined;
      };
      render(<Harness root={{ openChangeAction: openChange }} content={rows(action as never)} />);
      await openMenu(user);
      await act(async () => {
        fireEvent.click(item("archive"));
        log.push("event over");
      });
      expect(log).toEqual(["action", "close activate click", "event over"]);
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      await act(async () => save.resolve());
      await flushTasks(2);
      expect(log).toHaveLength(3);
      expect(isOpen()).toBe(false);
    },
  );

  it.each(["Enter", " "])("closes for the key %j too", async (key) => {
    const save = deferred();
    render(<Harness root={{ defaultOpen: true }} content={rows(() => save.promise)} />);
    await flushTasks(2);
    await act(async () => void fireEvent.keyDown(item("archive"), { key }));
    await flushTasks(2);
    expect(isOpen()).toBe(false);
  });

  it.each(["throws", "rejects"])(
    "an action that %s is reported; the menu stays closed",
    async (how) => {
      const user = setupUser();
      const errors = errorProbe();
      const error = new Error("offline");
      const openChange = vi.fn<OpenAction>();
      const save = deferred();
      const action = () => {
        if (how === "throws") throw error;
        return save.promise;
      };
      render(
        <Harness
          errors={errors}
          root={{ openChangeAction: openChange }}
          content={rows(action as never)}
        />,
      );
      await openMenu(user);
      await click("archive");
      expect(isOpen()).toBe(false);
      if (how === "rejects") await act(async () => save.reject(error));
      await flushTasks(2);
      expectReported(errors, error);
      expect(isOpen()).toBe(false);
      expectNotPending(trigger());
      expect(openChange.mock.calls.map(([next]) => next)).toEqual([true, false]);
    },
  );

  it("details.reject() reports nothing and does not reopen", async () => {
    const user = setupUser();
    const errors = errorProbe();
    const save = deferred();
    render(
      <Harness
        errors={errors}
        content={rows(async (details) => {
          await save.promise;
          details.reject();
        })}
      />,
    );
    await openMenu(user);
    await click("archive");
    await act(async () => save.resolve());
    await flushTasks(2);
    expect(isOpen()).toBe(false);
    expectReported(errors);
    expectNotPending(trigger());
  });

  it("an openChangeAction(false) that rejects leaves the menu open, and the action runs on", async () => {
    const user = setupUser();
    const errors = errorProbe();
    const error = new Error("no");
    const save = deferred();
    const leave = deferred();
    render(
      <Harness
        errors={errors}
        root={{ openChangeAction: (next) => (next ? undefined : leave.promise) }}
        content={rows(() => save.promise)}
      />,
    );
    await openMenu(user);
    await click("archive");
    expect(isOpen()).toBe(true);
    await act(async () => leave.reject(error));
    await flushTasks(2);
    expect(isOpen()).toBe(true);
    expectReported(errors, error);
    expectPending(item("archive"));
    await act(async () => save.resolve());
    await flushTasks(2);
    expectNotPending(item("archive"));
    expect(isOpen()).toBe(true);
  });

  it("an awaited close closes when it resolves, not when the action does", async () => {
    const user = setupUser();
    const save = deferred();
    const leave = deferred();
    function Controlled() {
      const [open, setOpen] = useState(false);
      const change = async (next: boolean) => {
        if (!next) await leave.promise;
        setOpen(next);
      };
      return (
        <Harness root={{ open, openChangeAction: change }} content={rows(() => save.promise)} />
      );
    }
    render(<Controlled />);
    await openMenu(user);
    await click("archive");
    expect(isOpen()).toBe(true);
    await act(async () => leave.resolve());
    await flushTasks(2);
    expect(isOpen()).toBe(false);
    expectPending(trigger());
    await act(async () => save.resolve());
    await flushTasks(2);
    expectNotPending(trigger());
    expect(saved()).toBeNull();
  });
});

describe("the Root is pending for an item's action", () => {
  it("the Trigger and state.pending, until the promise settles", async () => {
    const user = setupUser();
    const save = deferred();
    const states: boolean[] = [];
    render(
      <Menu.Root>
        {(state: MenuRootState) => {
          states.push(state.pending);
          return (
            <>
              <Menu.Trigger data-testid="trigger">
                {({ pending }) => (pending ? "Saving" : "Actions")}
              </Menu.Trigger>
              <Menu.Popup data-testid="popup">{rows(() => save.promise)}</Menu.Popup>
            </>
          );
        }}
      </Menu.Root>,
    );
    await openMenu(user);
    expectNotPending(trigger());
    await click("archive");
    expectPending(trigger());
    expect(trigger()).toHaveTextContent("Saving");
    expect(trigger()).not.toHaveAttribute("data-open");
    expect(states.at(-1)).toBe(true);
    await act(async () => save.resolve());
    await flushTasks(2);
    expectNotPending(trigger());
    expect(trigger()).toHaveTextContent("Actions");
    expect(states.at(-1)).toBe(false);
  });

  it("two items at once: pending until the last has settled", async () => {
    const user = setupUser();
    const saves = [deferred(), deferred()];
    render(
      <Harness
        content={rows(
          () => saves[0]!.promise,
          {},
          vi.fn(() => saves[1]!.promise),
        )}
      />,
    );
    await openMenu(user);
    await click("archive");
    await reopen();
    await click("rename");
    await act(async () => saves[1]!.resolve());
    await flushTasks(2);
    expectPending(trigger());
    expect(saved()).not.toBeNull();
    await act(async () => saves[0]!.resolve());
    await flushTasks(2);
    expectNotPending(trigger());
    expect(saved()).toBeNull();
  });

  it("every Root on the path of a submenu item, and no other", async () => {
    const save = deferred();
    const submenu = (id: string, content: ReactNode) => (
      <Menu.Root>
        <Menu.SubmenuTrigger data-testid={id}>{id}</Menu.SubmenuTrigger>
        <Menu.Popup>{content}</Menu.Popup>
      </Menu.Root>
    );
    render(
      <Harness
        content={
          <>
            {submenu(
              "move",
              submenu(
                "deep",
                rows(() => save.promise),
              ),
            )}
            {submenu("other", <Menu.Item>Nothing</Menu.Item>)}
          </>
        }
      />,
    );
    await reopen();
    await click("move");
    await click("deep");
    await click("archive");
    expect(isOpen()).toBe(false);
    expectPending(trigger());
    await reopen();
    expectPending(item("move"));
    expectNotPending(item("other"));
    // The submenu closed with its menu; its item is kept.
    await click("move");
    expectPending(item("deep"));
    await click("deep");
    expectPending(item("archive"));
    expect(item("archive")).toHaveAttribute("aria-disabled", "true");
    await act(async () => save.resolve());
    await flushTasks(2);
    for (const id of ["move", "deep", "archive"]) expectNotPending(item(id));
    expectNotPending(trigger());
  });

  it("in a Menubar, that menu's Trigger only", async () => {
    const save = deferred();
    render(
      <Menubar aria-label="App" data-testid="bar">
        <Menu.Root>
          <Menu.Trigger data-testid="trigger">File</Menu.Trigger>
          <Menu.Popup data-testid="popup">{rows(() => save.promise)}</Menu.Popup>
        </Menu.Root>
        <Menu.Root>
          <Menu.Trigger data-testid="edit">Edit</Menu.Trigger>
          <Menu.Popup>
            <Menu.Item>Undo</Menu.Item>
          </Menu.Popup>
        </Menu.Root>
      </Menubar>,
    );
    await reopen();
    await click("archive");
    expectPending(trigger());
    expectNotPending(item("edit"));
    expectNotPending(item("bar"));
    await act(async () => save.resolve());
    await flushTasks(2);
    expectNotPending(trigger());
  });

  it("not for a synchronous action, whose content unmounts with the close", async () => {
    const user = setupUser();
    const pending: boolean[] = [];
    render(
      <Harness
        root={{
          children: (state: MenuRootState) => {
            pending.push(state.pending);
            return (
              <>
                <Menu.Trigger data-testid="trigger">Actions</Menu.Trigger>
                <Menu.Popup data-testid="popup">
                  {rows(() => {}, { closeOnActivate: false })}
                </Menu.Popup>
              </>
            );
          },
        }}
      />,
    );
    await openMenu(user);
    pending.length = 0;
    await click("archive");
    expect(pending).not.toContain(true);
    await click("rename");
    expect(isOpen()).toBe(false);
    expectNotPending(trigger());
    expect(saved()).toBeNull();
  });
});

describe("the item is kept while its action runs", () => {
  it.each([undefined, "none"] as const)(
    "opened again: pending, ignored by click, Enter and Space; another item runs (transition: %s)",
    async (transition) => {
      const user = setupUser();
      const saves = [deferred(), deferred()];
      let call = 0;
      const action = vi.fn(() => saves[call++]!.promise);
      const rename = vi.fn();
      const openChange = vi.fn<OpenAction>();
      render(
        <Harness
          root={{ openChangeAction: openChange }}
          popup={{ transition }}
          content={rows(action, {}, rename)}
        />,
      );
      await openMenu(user);
      await click("archive");
      const element = item("archive");
      await reopen();
      expect(item("archive")).toBe(element);
      expectPending(element);
      expect(element).toHaveAttribute("aria-disabled", "true");
      expect(element).not.toHaveAttribute("data-disabled");
      await act(async () => void expect(fireEvent.click(element)).toBe(false));
      await act(async () => void fireEvent.keyDown(element, { key: "Enter" }));
      await act(async () => void fireEvent.keyDown(element, { key: " " }));
      await flushTasks(2);
      expect(action).toHaveBeenCalledTimes(1);
      expect(isOpen()).toBe(true);

      await click("rename");
      expect(rename).toHaveBeenCalledTimes(1);
      expect(isOpen()).toBe(false);

      // Settles while open: an ordinary item again, still mounted.
      await reopen();
      await act(async () => saves[0]!.resolve());
      await flushTasks(2);
      expect(isOpen()).toBe(true);
      expect(item("archive")).toBe(element);
      expectNotPending(element);
      expect(element).not.toHaveAttribute("aria-disabled");
      await click("archive");
      expect(action).toHaveBeenCalledTimes(2);
      expect(isOpen()).toBe(false);
      await act(async () => saves[1]!.resolve());
      await flushTasks(2);
      expect(saved()).toBeNull();
    },
  );

  it("the content unmounts, with its effects, when the action has settled and not at the close", async () => {
    const user = setupUser();
    const save = deferred();
    const log: string[] = [];
    function Probe() {
      useEffect(() => {
        log.push("on");
        return () => void log.push("off");
      }, []);
      return null;
    }
    render(
      <Harness
        content={
          <>
            <Probe />
            {rows(() => save.promise)}
          </>
        }
      />,
    );
    await openMenu(user);
    await click("archive");
    expect(isOpen()).toBe(false);
    expect(log).toEqual(["on"]);
    expect(saved()).not.toBeNull();
    await act(async () => save.resolve());
    await flushTasks(2);
    expect(saved()).toBeNull();
    expect(log).toEqual(["on", "off"]);
  });

  it("the item does not mount again when its action begins or ends", async () => {
    const user = setupUser();
    const save = deferred();
    const mounts = vi.fn();
    function Probe() {
      useEffect(() => void mounts(), []);
      return null;
    }
    render(
      <Harness
        content={
          <>
            <Probe />
            {rows(() => save.promise, { closeOnActivate: false })}
          </>
        }
      />,
    );
    await openMenu(user);
    const element = item("archive");
    await click("archive");
    await act(async () => save.resolve());
    await flushTasks(2);
    expect(item("archive")).toBe(element);
    expect(mounts).toHaveBeenCalledTimes(1);
  });

  it("a run that failed releases the item, in a menu opened again meanwhile", async () => {
    const saves = [deferred(), deferred()];
    let call = 0;
    const action = vi.fn(() => saves[call++]!.promise);
    const errors = errorProbe();
    render(<Harness errors={errors} content={rows(action)} />);
    await reopen();
    await click("archive");
    await reopen();
    const error = new Error("offline");
    await act(async () => saves[0]!.reject(error));
    await flushTasks(2);
    expectReported(errors, error);
    expect(isOpen()).toBe(true);
    expect(item("archive")).not.toHaveAttribute("aria-disabled");
    expectNotPending(item("archive"));
    await click("archive");
    expect(action).toHaveBeenCalledTimes(2);
  });

  it("a submenu closed with its menu tells it once, and is closed when the menu opens again", async () => {
    const save = deferred();
    const facts = vi.fn();
    render(
      <Harness
        content={
          <Menu.Root onOpenChange={(open, { reason }) => facts(open, reason)}>
            <Menu.SubmenuTrigger data-testid="move">Move</Menu.SubmenuTrigger>
            <Menu.Popup data-testid="sub">{rows(() => save.promise)}</Menu.Popup>
          </Menu.Root>
        }
      />,
    );
    await reopen();
    await click("move");
    expect(isOpen(item("sub"))).toBe(true);
    await click("archive");
    await reopen();
    expect(isOpen(item("sub"))).toBe(false);
    expect(item("move")).not.toHaveAttribute("data-open");
    expect(facts.mock.calls).toEqual([[false, "dismiss"]]);
  });

  it("keepMounted: the content stays after the settle too", async () => {
    const user = setupUser();
    const save = deferred();
    render(<Harness popup={{ keepMounted: true }} content={rows(() => save.promise)} />);
    await openMenu(user);
    await click("archive");
    expectPending(trigger());
    await act(async () => save.resolve());
    await flushTasks(2);
    expect(saved()).not.toBeNull();
    expectNotPending(trigger());
  });

  it('whilePending="run": opened again, it runs and closes again, without aria-disabled', async () => {
    const user = setupUser();
    const saves = [deferred(), deferred()];
    let call = 0;
    const action = vi.fn(() => saves[call++]!.promise);
    render(<Harness content={rows(action, { whilePending: "run" })} />);
    await openMenu(user);
    await click("archive");
    await reopen();
    expectPending(item("archive"));
    expect(item("archive")).not.toHaveAttribute("aria-disabled");
    await click("archive");
    expect(action).toHaveBeenCalledTimes(2);
    expect(isOpen()).toBe(false);
    await act(async () => saves[1]!.resolve());
    await flushTasks(2);
    expectPending(trigger());
    await act(async () => saves[0]!.resolve());
    await flushTasks(2);
    expectNotPending(trigger());
  });

  it("closeOnActivate={false}: dismissed during the run and opened again, it still ignores", async () => {
    const user = setupUser();
    const save = deferred();
    const action = vi.fn(() => save.promise);
    render(<Harness content={rows(action, { closeOnActivate: false })} />);
    await openMenu(user);
    await click("archive");
    expect(isOpen()).toBe(true);
    expectPending(trigger());
    await act(async () => popup().hidePopover());
    await flushTasks(2);
    expect(isOpen()).toBe(false);
    await reopen();
    expect(item("archive")).toHaveAttribute("aria-disabled", "true");
    await click("archive");
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("an action that removes the Root runs to its end, and its failure is reported", async () => {
    const user = setupUser();
    const errors = errorProbe();
    const save = deferred();
    const error = new Error("offline");
    function Row() {
      const [shown, setShown] = useState(true);
      if (!shown) return null;
      return (
        <Harness
          content={rows(() => {
            // Outside the action's transition: the row goes at once.
            queueMicrotask(() => setShown(false));
            return save.promise;
          })}
        />
      );
    }
    render(
      <ErrorWatch probe={errors}>
        <Row />
      </ErrorWatch>,
    );
    await openMenu(user);
    await click("archive");
    expect(screen.queryByTestId("trigger")).toBeNull();
    await act(async () => save.reject(error));
    await flushTasks(2);
    expectReported(errors, error);
  });
});

describe("checkable items with closeOnActivate", () => {
  const checkbox = (save: () => unknown) => (
    <Menu.CheckboxItem
      data-testid="archive"
      closeOnActivate
      checkedChangeAction={save as () => Promise<void>}
    >
      Grid
    </Menu.CheckboxItem>
  );
  const radio = (save: () => unknown) => (
    <Menu.RadioGroup valueChangeAction={save as () => Promise<void>}>
      <Menu.RadioItem data-testid="archive" value="a" closeOnActivate>
        A
      </Menu.RadioItem>
    </Menu.RadioGroup>
  );
  const kinds = [
    ["CheckboxItem", checkbox],
    ["RadioItem", radio],
  ] as const;

  it.each(kinds)("%s closes at the activation; the value commits", async (_name, ui) => {
    const save = deferred();
    const log: string[] = [];
    render(
      <Harness
        root={{ openChangeAction: (next) => void log.push(`open ${next}`) }}
        content={ui(() => {
          log.push("action");
          return save.promise;
        })}
      />,
    );
    await reopen();
    log.length = 0;
    await act(async () => {
      fireEvent.click(item("archive"));
      log.push("event over");
    });
    expect(log).toEqual(["action", "open false", "event over"]);
    await flushTasks(2);
    expect(isOpen()).toBe(false);
    expectPending(trigger());
    await reopen();
    expect(item("archive")).toHaveAttribute("aria-checked", "true");
    expectPending(item("archive"));
    await act(async () => save.resolve());
    await flushTasks(2);
    expectNotPending(trigger());
    expectNotPending(item("archive"));
    expect(item("archive")).toHaveAttribute("aria-checked", "true");
  });

  it.each(kinds)("%s: settled while the menu is closed (keepMounted)", async (_name, ui) => {
    for (const outcome of ["resolves", "rejects"] as const) {
      const save = deferred();
      const errors = errorProbe();
      const error = new Error("offline");
      const view = render(
        <Harness errors={errors} popup={{ keepMounted: true }} content={ui(() => save.promise)} />,
      );
      await reopen();
      await click("archive");
      await act(async () => (outcome === "resolves" ? save.resolve() : save.reject(error)));
      await flushTasks(2);
      expect(isOpen()).toBe(false);
      await reopen();
      expect(item("archive")).toHaveAttribute("aria-checked", String(outcome === "resolves"));
      expectReported(errors, ...(outcome === "resolves" ? [] : [error]));
      view.unmount();
    }
  });

  it("a keep-open item, the menu dismissed during its action: the value commits", async () => {
    const save = deferred();
    render(
      <Harness
        content={
          <Menu.CheckboxItem data-testid="archive" checkedChangeAction={() => save.promise}>
            Grid
          </Menu.CheckboxItem>
        }
      />,
    );
    await reopen();
    await click("archive");
    expectPending(trigger());
    await act(async () => popup().hidePopover());
    await flushTasks(2);
    expectPending(trigger());
    await reopen();
    await act(async () => save.resolve());
    await flushTasks(2);
    expect(item("archive")).toHaveAttribute("aria-checked", "true");
    expectNotPending(trigger());
  });

  it("controlled without an action, and the selected RadioItem, close too", async () => {
    render(
      <Harness
        content={
          <>
            <Menu.CheckboxItem data-testid="check" checked={false} closeOnActivate>
              Grid
            </Menu.CheckboxItem>
            <Menu.RadioGroup defaultValue="a">
              <Menu.RadioItem data-testid="radio" value="a" closeOnActivate>
                A
              </Menu.RadioItem>
            </Menu.RadioGroup>
          </>
        }
      />,
    );
    for (const id of ["check", "radio"]) {
      await reopen();
      await click(id);
      expect(isOpen()).toBe(false);
      expectNotPending(trigger());
    }
  });
});

describe("a context menu", () => {
  function ContextHarness({
    root,
    withTrigger = false,
    children,
  }: {
    root?: Partial<MenuRootProps>;
    withTrigger?: boolean;
    children: ReactNode;
  }) {
    return (
      <Menu.Root {...root}>
        <Menu.ContextTrigger data-testid="region">
          Rows
          {withTrigger && <Menu.Trigger data-testid="trigger">More</Menu.Trigger>}
        </Menu.ContextTrigger>
        <Menu.Popup data-testid="popup" aria-label="Row">
          {children}
        </Menu.Popup>
      </Menu.Root>
    );
  }
  async function rightClick(x: number) {
    await act(async () => {
      item("region").dispatchEvent(
        new PointerEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          clientX: x,
          clientY: 10,
          button: 2,
          pointerId: 1,
          pointerType: "mouse",
        }),
      );
    });
    await flushTasks(2);
    expect(isOpen()).toBe(true);
  }
  const setup = () => {
    const saves = [deferred(), deferred(), deferred()];
    let call = 0;
    return { saves, action: vi.fn(() => saves[call++]!.promise) };
  };

  it("opened again during the save: pending, not aria-disabled, and it runs", async () => {
    const { saves, action } = setup();
    render(<ContextHarness>{rows(action)}</ContextHarness>);
    await rightClick(10);
    await click("archive");
    expect(isOpen()).toBe(false);
    expectPending(item("region"));
    await rightClick(50);
    expectPending(item("archive"));
    expect(item("archive")).not.toHaveAttribute("aria-disabled");
    await click("archive");
    expect(action).toHaveBeenCalledTimes(2);
    await act(async () => saves[1]!.resolve());
    await flushTasks(2);
    expectPending(item("region"));
    await act(async () => saves[0]!.resolve());
    await flushTasks(2);
    expectNotPending(item("region"));
  });

  it("moved during a keep-open item's save, it runs for the new place, once", async () => {
    const { saves, action } = setup();
    render(<ContextHarness>{rows(action, { closeOnActivate: false })}</ContextHarness>);
    await rightClick(10);
    await click("archive");
    await click("archive");
    expect(action).toHaveBeenCalledTimes(1);
    expect(item("archive")).toHaveAttribute("aria-disabled", "true");
    await rightClick(50);
    expectPending(item("archive"));
    expect(item("archive")).not.toHaveAttribute("aria-disabled");
    await click("archive");
    await click("archive");
    expect(action).toHaveBeenCalledTimes(2);
    expect(item("archive")).toHaveAttribute("aria-disabled", "true");
    // The run of this place is over; the other place's does not count.
    await act(async () => saves[1]!.resolve());
    await flushTasks(2);
    expect(item("archive")).not.toHaveAttribute("aria-disabled");
    expectPending(item("archive"));
    await click("archive");
    expect(action).toHaveBeenCalledTimes(3);
    // The other place's run ends; this one's still ignores.
    await act(async () => saves[0]!.resolve());
    await flushTasks(2);
    expect(item("archive")).toHaveAttribute("aria-disabled", "true");
  });

  it("an item of a submenu follows the place of its root menu", async () => {
    const { action } = setup();
    render(
      <ContextHarness>
        <Menu.Root>
          <Menu.SubmenuTrigger data-testid="move">Move</Menu.SubmenuTrigger>
          <Menu.Popup>{rows(action)}</Menu.Popup>
        </Menu.Root>
      </ContextHarness>,
    );
    for (const x of [10, 50]) {
      await rightClick(x);
      await click("move");
      expect(item("archive")).not.toHaveAttribute("aria-disabled");
      await click("archive");
    }
    expect(action).toHaveBeenCalledTimes(2);
  });

  it("opened by the Trigger, the guard holds", async () => {
    const { action } = setup();
    render(<ContextHarness withTrigger>{rows(action)}</ContextHarness>);
    await rightClick(10);
    await click("archive");
    expectPending(trigger());
    await reopen();
    expect(item("archive")).toHaveAttribute("aria-disabled", "true");
    await click("archive");
    expect(action).toHaveBeenCalledTimes(1);
  });
});
