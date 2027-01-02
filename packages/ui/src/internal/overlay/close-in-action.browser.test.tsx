// An app that hides a popup itself inside an action of its own (#380): in the synchronous part of
// an action React makes every `setState` a transition update and holds it, so the fact's writes were
// held too and the popup came back at the `toggle`, until the action had ended. Conventions 3.9.3.
import { act, cleanup, render, screen } from "@testing-library/react";
import { startTransition, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import {
  addStyle,
  flushFor,
  leaveActEnvironment,
  onCleanup,
  settle,
  sleep,
} from "../../__tests__/browser-helpers.js";
import { deferred, errorProbe, ErrorWatch, expectReported } from "../../__tests__/helpers.js";
import type { Deferred } from "../../__tests__/helpers.js";
import { AlertDialog } from "../../alert-dialog/index.js";
import { Button } from "../../button/index.js";
import { Combobox } from "../../combobox/index.js";
import { DatePicker } from "../../date-picker/index.js";
import { Dialog } from "../../dialog/index.js";
import { Drawer } from "../../drawer/index.js";
import { HoverCard } from "../../hover-card/index.js";
import { Menu } from "../../menu/index.js";
import { MultiSelect } from "../../multi-select/index.js";
import { NavigationMenu } from "../../navigation-menu/index.js";
import { Popover } from "../../popover/index.js";

interface Details {
  readonly kind: "request" | "fact";
  readonly reason: string;
  readonly reject: () => void;
}

interface RootProps {
  readonly open?: boolean;
  readonly defaultOpen?: boolean;
  readonly openChangeAction?: (next: boolean, details: Details) => void | Promise<void>;
}

const popupProps = { "data-testid": "popup", "aria-label": "popup" };
const triggerProps = { "data-testid": "trigger", children: "Trigger" };

const popovers: Record<string, (root: RootProps, body: ReactNode) => ReactNode> = {
  Popover: (root, body) => (
    <Popover.Root {...root}>
      <Popover.Trigger {...triggerProps} />
      <Popover.Popup {...popupProps}>{body}</Popover.Popup>
    </Popover.Root>
  ),
  Menu: (root) => (
    <Menu.Root {...root}>
      <Menu.Trigger {...triggerProps} />
      <Menu.Popup {...popupProps}>
        <Menu.Item>One</Menu.Item>
      </Menu.Popup>
    </Menu.Root>
  ),
  HoverCard: (root, body) => (
    <HoverCard.Root {...root}>
      <HoverCard.Trigger {...triggerProps} href="#card" />
      <HoverCard.Popup {...popupProps}>{body}</HoverCard.Popup>
    </HoverCard.Root>
  ),
  Combobox: (root) => (
    <Combobox.Root {...root}>
      <Combobox.Input data-testid="trigger" aria-label="Fruit" />
      <Combobox.Popup {...popupProps}>
        <Combobox.List>
          <Combobox.Option value="one">One</Combobox.Option>
        </Combobox.List>
      </Combobox.Popup>
    </Combobox.Root>
  ),
  MultiSelect: (root) => (
    <MultiSelect.Root {...root}>
      <MultiSelect.Trigger {...triggerProps} />
      <MultiSelect.Popup {...popupProps}>
        <MultiSelect.Option value="one">One</MultiSelect.Option>
      </MultiSelect.Popup>
    </MultiSelect.Root>
  ),
  NavigationMenu: (root, body) => (
    <NavigationMenu.Root aria-label="Site">
      <NavigationMenu.List>
        <NavigationMenu.Item {...root}>
          <NavigationMenu.Trigger {...triggerProps} />
          <NavigationMenu.Popup {...popupProps}>{body}</NavigationMenu.Popup>
        </NavigationMenu.Item>
      </NavigationMenu.List>
    </NavigationMenu.Root>
  ),
  DatePicker: (root, body) => (
    <DatePicker.Root {...root}>
      <DatePicker.Input aria-label="Date" />
      <DatePicker.Trigger {...triggerProps} />
      <DatePicker.Popup {...popupProps}>{body}</DatePicker.Popup>
    </DatePicker.Root>
  ),
};

const dialogs: typeof popovers = {
  Dialog: (root, body) => (
    <Dialog.Root {...root}>
      <Dialog.Trigger {...triggerProps} />
      <Dialog.Popup {...popupProps}>{body}</Dialog.Popup>
    </Dialog.Root>
  ),
  AlertDialog: (root, body) => (
    <AlertDialog.Root {...root}>
      <AlertDialog.Trigger {...triggerProps} />
      <AlertDialog.Popup {...popupProps} aria-describedby="text">
        {body}
      </AlertDialog.Popup>
    </AlertDialog.Root>
  ),
  Drawer: (root, body) => (
    <Drawer.Root {...root}>
      <Drawer.Trigger {...triggerProps} />
      <Drawer.Popup {...popupProps}>{body}</Drawer.Popup>
    </Drawer.Root>
  ),
};

const popup = () => screen.getByTestId("popup");
const trigger = () => screen.getByTestId("trigger");
const isShown = () =>
  popup().matches(popup().hasAttribute("popover") ? ":popover-open" : "dialog[open]");

/** What the owner of `open` does; the uncontrolled ones first. */
type Mode = "no action" | "action" | "adopts" | "adopts late" | "keeps" | "rejects" | "no callback";

function Owner({
  mode,
  calls,
  children,
}: {
  readonly mode: Mode;
  readonly calls: string[];
  readonly children: (root: RootProps) => ReactNode;
}) {
  const [open, setOpen] = useState(true);
  const openChangeAction: RootProps["openChangeAction"] = (next, details) => {
    calls.push(`${next} ${details.kind} ${details.reason}`);
    if (mode === "adopts") setOpen(next);
    if (mode === "adopts late") return Promise.resolve().then(() => setOpen(next));
    if (mode === "rejects") details.reject();
  };
  if (mode === "no action") return children({ defaultOpen: true });
  if (mode === "action") return children({ defaultOpen: true, openChangeAction });
  return children(mode === "no callback" ? { open } : { open, openChangeAction });
}

interface Opened {
  readonly calls: string[];
  /** The shows of the popup since it was first shown. */
  readonly shows: () => number;
  /** The app's save, which every action awaits. */
  readonly save: Deferred<void>;
}

async function opened(mode: Mode, children: (root: RootProps) => ReactNode): Promise<Opened> {
  const calls: string[] = [];
  render(
    <Owner mode={mode} calls={calls}>
      {children}
    </Owner>,
  );
  await settle(() => expect(isShown()).toBe(true));
  await flushFor();
  let shows = 0;
  popup().addEventListener("beforetoggle", (event) => {
    if (event.target === popup() && event.newState === "open") shows += 1;
  });
  return { calls, shows: () => shows, save: deferred() };
}

/** Hidden, and never shown again, while the action is pending and after it. */
async function expectStaysClosed({ shows, save }: Opened): Promise<void> {
  await flushFor(100);
  expect(shows()).toBe(0);
  expect(isShown()).toBe(false);
  expect(trigger()).not.toHaveAttribute("data-open");
  await act(async () => save.resolve());
  await flushFor(50);
  expect(shows()).toBe(0);
  expect(isShown()).toBe(false);
}

const hide = () => popup().hidePopover();
/** Rendered before the next task, whatever lane React would pick. */
const flushSyncSoon = (update: () => void) => queueMicrotask(() => flushSync(update));
/** A `popovertargetaction="hide"` button that the action clicks. */
const clickInvoker = () => {
  const button = document.createElement("button");
  button.popoverTargetElement = popup();
  button.popoverTargetAction = "hide";
  popup().append(button);
  button.click();
  button.remove();
};

describe("hidden by the app in the synchronous part of its action: stays closed", () => {
  for (const [name, part] of Object.entries(popovers))
    for (const mode of ["no action", "action", "adopts", "adopts late"] as const)
      it(`${name}, ${mode}`, async () => {
        const row = await opened(mode, (root) => part(root, "Text"));
        await act(async () =>
          startTransition(async () => {
            hide();
            await row.save.promise;
          }),
        );
        await expectStaysClosed(row);
        expect(row.calls).toEqual(mode === "no action" ? [] : ["false fact dismiss"]);
      });

  for (const mode of ["no action", "action", "adopts"] as const) {
    it(`by an invoker the action clicks, ${mode}`, async () => {
      const row = await opened(mode, (root) => popovers.Popover!(root, "Text"));
      await act(async () =>
        startTransition(async () => {
          clickInvoker();
          await row.save.promise;
        }),
      );
      await expectStaysClosed(row);
      expect(row.calls).toEqual(mode === "no action" ? [] : ["false fact activate"]);
    });

    it(`in the action of a library Button inside, ${mode}`, async () => {
      let save!: Promise<void>;
      const row = await opened(mode, (root) =>
        popovers.Popover!(
          root,
          <Button
            data-testid="save"
            action={async () => {
              hide();
              await save;
            }}
          >
            Save
          </Button>,
        ),
      );
      save = row.save.promise;
      await act(async () => screen.getByTestId("save").click());
      await expectStaysClosed(row);
    });

    it(`after an await in the action, ${mode}`, async () => {
      const row = await opened(mode, (root) => popovers.Popover!(root, "Text"));
      await act(async () =>
        startTransition(async () => {
          await Promise.resolve();
          hide();
          await row.save.promise;
        }),
      );
      await expectStaysClosed(row);
    });
  }

  for (const [name, part] of Object.entries(dialogs))
    for (const method of ["close", "requestClose"] as const)
      it(`${name}.${method}(), whose fact comes a task later`, async () => {
        const row = await opened("action", (root) => part(root, "Text"));
        await act(async () =>
          startTransition(async () => {
            (popup() as HTMLDialogElement)[method]();
            await row.save.promise;
          }),
        );
        await expectStaysClosed(row);
        expect(row.calls).toEqual(["false fact dismiss"]);
      });

  it("in openChangeAction itself, asked by a Close part", async () => {
    const calls: string[] = [];
    const save = deferred();
    render(
      <Popover.Root
        defaultOpen
        openChangeAction={async (next, { kind }) => {
          calls.push(`${next} ${kind}`);
          hide();
          await save.promise;
        }}
      >
        <Popover.Trigger {...triggerProps} />
        <Popover.Popup {...popupProps}>
          <Popover.Close data-testid="close">Close</Popover.Close>
        </Popover.Popup>
      </Popover.Root>,
    );
    await settle(() => expect(isShown()).toBe(true));
    let shows = 0;
    popup().addEventListener("beforetoggle", (event) => {
      if (event.newState === "open") shows += 1;
    });
    await act(async () => screen.getByTestId("close").click());
    await expectStaysClosed({ calls, shows: () => shows, save });
  });
});

describe("the owner still decides", () => {
  for (const mode of ["keeps", "no callback"] as const)
    it(`a parent that keeps open={true} (${mode}) gets the popup back when the action has ended`, async () => {
      const row = await opened(mode, (root) => popovers.Popover!(root, "Text"));
      await act(async () =>
        startTransition(async () => {
          hide();
          await row.save.promise;
        }),
      );
      await flushFor(100);
      expect(isShown()).toBe(false);
      await act(async () => row.save.resolve());
      await settle(() => expect(isShown()).toBe(true));
      expect(row.shows()).toBe(1);
      expect(trigger()).toHaveAttribute("data-open");
    });

  it("details.reject() brings it back at once", async () => {
    const row = await opened("rejects", (root) => popovers.Popover!(root, "Text"));
    await act(async () =>
      startTransition(async () => {
        hide();
        await row.save.promise;
      }),
    );
    await settle(() => expect(isShown()).toBe(true));
    await act(async () => row.save.resolve());
    await flushFor(50);
    expect(isShown()).toBe(true);
    expect(row.shows()).toBe(1);
  });

  for (const mode of ["no action", "action", "adopts"] as const)
    it(`opened again while the action is pending: shown at once, and still when it has ended (${mode})`, async () => {
      let save!: Promise<void>;
      const row = await opened(mode, (root) => (
        <>
          <Button
            data-testid="save"
            action={async () => {
              hide();
              await save;
            }}
          >
            Save
          </Button>
          {popovers.Popover!(root, "Text")}
        </>
      ));
      save = row.save.promise;
      await act(async () => screen.getByTestId("save").click());
      await flushFor(50);
      expect(isShown()).toBe(false);
      await act(async () => trigger().click());
      await settle(() => expect(isShown()).toBe(true));
      await act(async () => row.save.resolve());
      await flushFor(50);
      expect(isShown()).toBe(true);
      expect(row.shows()).toBe(1);
      expect(trigger()).toHaveAttribute("data-open");
    });

  it("the action fails: reported, and the popup stays closed", async () => {
    const errors = errorProbe();
    const error = new Error("not saved");
    let save!: Promise<void>;
    const row = await opened("action", (root) => (
      <ErrorWatch probe={errors}>
        {popovers.Popover!(
          root,
          <Button
            data-testid="save"
            action={async () => {
              hide();
              await save;
            }}
          >
            Save
          </Button>,
        )}
      </ErrorWatch>
    ));
    save = row.save.promise;
    await act(async () => screen.getByTestId("save").click());
    await act(async () => row.save.reject(error));
    await flushFor(50);
    expect(isShown()).toBe(false);
    expect(row.shows()).toBe(0);
    expectReported(errors, error);
  });
});

for (const transition of [undefined, "none"] as const)
  it(`the content stays for the CSS exit (transition: ${transition})`, async () => {
    addStyle(`[data-testid="popup"] { transition: opacity 300ms, display 300ms allow-discrete, overlay 300ms allow-discrete; }
      [data-testid="popup"]:not(:popover-open) { opacity: 0; }`);
    const row = await opened("no action", (root) => (
      <Popover.Root {...root}>
        <Popover.Trigger {...triggerProps} />
        <Popover.Popup {...popupProps} transition={transition}>
          <p data-testid="text">Text</p>
        </Popover.Popup>
      </Popover.Root>
    ));
    const exits: boolean[] = [];
    // Before the library's listener, which drops the content where the engine has no such exit.
    popup().addEventListener("toggle", () => exits.push(screen.queryByTestId("text") !== null), {
      capture: true,
    });
    await act(async () =>
      startTransition(async () => {
        hide();
        await row.save.promise;
      }),
    );
    await settle(() => expect(screen.queryByTestId("text")).toBeNull());
    expect(exits).toEqual([true]);
    await expectStaysClosed(row);
    expect(screen.queryByTestId("text")).toBeNull();
  });

// Without `act`, which makes React wait with its renders until the interaction is over.
describe("as React renders it in an app", () => {
  /**
   * Mounted open, hidden in an action; that and what follows run outside `act`. `by`: the action is the
   * app's own transition, or that of a library Button, for which no request waits (conventions 2.3).
   */
  async function mounted(
    children: ReactNode,
    by: "transition" | "Button" = "transition",
  ): Promise<() => void> {
    const save = deferred();
    const action = async () => {
      hide();
      await save.promise;
    };
    render(
      <>
        <Button data-testid="save" action={action}>
          Save
        </Button>
        {children}
      </>,
    );
    await settle(() => expect(isShown()).toBe(true));
    await flushFor();
    onCleanup(leaveActEnvironment());
    onCleanup(() => save.resolve());
    if (by === "Button") screen.getByTestId("save").click();
    else startTransition(action);
    return () => save.resolve();
  }
  const isMarkedOpen = () => trigger().hasAttribute("data-open");

  it("the Trigger has no data-open any more at the toggle of the hide", async () => {
    const atToggle: boolean[] = [];
    document.addEventListener("toggle", () => atToggle.push(isMarkedOpen()), { capture: true });
    for (let i = 0; i < 5; i++) {
      const end = await mounted(popovers.Popover!({ defaultOpen: true }, "Text"));
      atToggle.length = 0;
      await expect.poll(() => atToggle.length).toBe(1);
      expect(atToggle).toEqual([false]);
      end();
      cleanup();
    }
  });

  describe("a controlled popup that the app opens again during the action", () => {
    let setOpen!: (open: boolean) => void;
    function App({ late, calls }: { readonly late: boolean; readonly calls: string[] }) {
      const [open, set] = useState(true);
      useEffect(() => void (setOpen = set), []);
      return (
        <Popover.Root
          open={open}
          openChangeAction={async (next, { kind }) => {
            calls.push(`${next} ${kind}`);
            if (late) await null;
            set(next);
          }}
        >
          <Popover.Trigger {...triggerProps} />
          <Popover.Popup {...popupProps}>
            <Popover.Close data-testid="close">Close</Popover.Close>
          </Popover.Popup>
        </Popover.Root>
      );
    }
    const closes = {
      "a Close part": () => screen.getByTestId("close").click(),
      "the Trigger": () => trigger().click(),
      Escape: () => userEvent.keyboard("{Escape}"),
    };
    for (const late of [true, false])
      for (const [by, close] of Object.entries(closes))
        it(`it is open, and ${by} closes it (the parent adopts ${late ? "after an await" : "at once"})`, async () => {
          const calls: string[] = [];
          const end = await mounted(
            <App late={late} calls={calls} />,
            late ? "transition" : "Button",
          );
          await sleep(60);
          expect(isShown()).toBe(false);
          // The state that the parent set at once is held by the action: the app sets it itself.
          if (!late) {
            setOpen(false);
            await sleep(30);
          }
          setOpen(true);
          await expect.poll(isShown).toBe(true);
          await expect.poll(isMarkedOpen).toBe(true);
          await sleep(60);
          expect([isShown(), isMarkedOpen()]).toEqual([true, true]);
          await close();
          await expect.poll(isShown).toBe(false);
          await expect.poll(isMarkedOpen).toBe(false);
          expect(calls).toEqual(["false fact", by === "Escape" ? "false fact" : "false request"]);
          end();
          await sleep(60);
          expect([isShown(), isMarkedOpen()]).toEqual([false, false]);
        });

    it("setOpen(true) while open is still true changes nothing until the action has ended", async () => {
      const end = await mounted(<App late={false} calls={[]} />);
      await sleep(60);
      setOpen(true);
      await sleep(60);
      expect([isShown(), isMarkedOpen()]).toEqual([false, false]);
      end();
      await expect.poll(isShown).toBe(true);
      await expect.poll(isMarkedOpen).toBe(true);
    });
  });

  describe("hidden while a call of openChangeAction runs: closed until the dismissal is told at its turn", () => {
    it.each(["an open that still loads", "a close, and a re-open that waits"])(
      "%s",
      async (which) => {
        const reopens = which !== "an open that still loads";
        const calls: string[] = [];
        const work = deferred();
        const save = deferred();
        onCleanup(() => (work.resolve(), save.resolve()));
        let setOpen!: (open: boolean) => void;
        function App() {
          const [open, set] = useState(reopens);
          useEffect(() => void (setOpen = set), []);
          return (
            <Popover.Root
              open={open}
              openChangeAction={async (next, { kind }) => {
                calls.push(`${next} ${kind}`);
                await null;
                set(next);
                if (kind === "request") await work.promise;
              }}
            >
              <Popover.Trigger {...triggerProps} />
              <Popover.Popup {...popupProps}>
                <Popover.Close data-testid="close">Close</Popover.Close>
              </Popover.Popup>
            </Popover.Root>
          );
        }
        render(<App />);
        if (reopens) await settle(() => expect(isShown()).toBe(true));
        await flushFor();
        onCleanup(leaveActEnvironment());
        if (reopens) {
          screen.getByTestId("close").click();
          trigger().click();
        } else trigger().click();
        await expect.poll(isShown).toBe(true);
        await sleep(60);
        let shows = 0;
        popup().addEventListener("beforetoggle", (event) => {
          if (event.newState === "open") shows += 1;
        });
        startTransition(async () => {
          hide();
          await save.promise;
        });
        await sleep(60);
        // The answer to the call that runs, not to the dismissal.
        setOpen(true);
        await sleep(60);
        expect([isShown(), isMarkedOpen(), shows]).toEqual([false, false, 0]);
        const first = `${!reopens} request`;
        expect(calls).toEqual([first]);
        work.resolve();
        await sleep(60);
        expect(calls).toEqual([first, "false fact"]);
        save.resolve();
        await sleep(60);
        expect([isShown(), isMarkedOpen(), shows]).toEqual([false, false, 0]);
      },
    );
  });

  it("opened again and closed by a part: the content stays until the toggle, whatever renders", async () => {
    let rerender!: (n: number) => void;
    function App() {
      const [n, set] = useState(0);
      useEffect(() => void (rerender = set), []);
      return (
        <Popover.Root defaultOpen>
          <Popover.Trigger {...triggerProps} />
          <Popover.Popup {...popupProps}>
            <p data-testid="text">Text {n}</p>
            <Popover.Close data-testid="close">Close</Popover.Close>
          </Popover.Popup>
        </Popover.Root>
      );
    }
    await mounted(<App />);
    await sleep(60);
    trigger().click();
    await expect.poll(isShown).toBe(true);
    await sleep(60);
    const content: boolean[] = [];
    popup().addEventListener("beforetoggle", () => flushSyncSoon(() => rerender(1)));
    popup().addEventListener("toggle", () => content.push(screen.queryByTestId("text") !== null), {
      capture: true,
    });
    screen.getByTestId("close").click();
    await expect.poll(() => content.length).toBe(1);
    expect(content).toEqual([true]);
  });
});
