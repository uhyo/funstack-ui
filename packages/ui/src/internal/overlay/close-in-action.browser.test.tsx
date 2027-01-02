// An app that hides a popup itself inside an action of its own (#380): in the synchronous part of
// an action React makes every `setState` a transition update and holds it, so the fact's writes were
// held too and the popup came back at the `toggle`, until the action had ended. Conventions 3.9.3.
import { act, render, screen } from "@testing-library/react";
import { startTransition, useState } from "react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { addStyle, flushFor, settle } from "../../__tests__/browser-helpers.js";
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
