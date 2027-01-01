// The focus return at an overlay's close when what it goes to became disabled while the overlay
// was open (trial 13: a bulk "Cancel" whose action clears the selection its Trigger needs). A
// natively disabled button takes no focus: it would fall to `<body>` (conventions 3.6).
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactElement, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { AlertDialog } from "../alert-dialog/index.js";
import { Button } from "../button/index.js";
import { Dialog } from "../dialog/index.js";
import { Drawer } from "../drawer/index.js";
import { Menu } from "../menu/index.js";
import { Menubar } from "../menubar/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { NavigationMenu } from "../navigation-menu/index.js";
import { Popover } from "../popover/index.js";
import { sleep } from "./browser-helpers.js";
import { user } from "./browser-user.js";

const trigger = () => screen.getByTestId("trigger");
const popup = () => screen.getByTestId("popup");
const isShown = (element: Element) =>
  element.matches(":popover-open") || (element as HTMLDialogElement).open === true;

async function shown(open: boolean): Promise<void> {
  await vi.waitFor(() => expect(isShown(popup())).toBe(open));
  // The close's `toggle` / `close` event is a task of its own.
  await act(() => sleep(50));
}

function expectKept(element: HTMLElement): void {
  expect(document.activeElement).toBe(element);
  expect(element).toHaveAttribute("aria-disabled", "true");
  expect(element.matches(":disabled")).toBe(false);
  expect(element).toHaveAttribute("data-disabled");
}

let disable: (disabled: boolean) => void;

/** `children(disabled)`, and `disable` to change it from outside while the overlay is open. */
function Scene({ children }: { children: (disabled: boolean) => ReactNode }) {
  const [disabled, setDisabled] = useState(false);
  disable = setDisabled;
  return (
    <>
      {children(disabled)}
      <button type="button" data-testid="after">
        After
      </button>
    </>
  );
}

const overlays: Record<string, (disabled: boolean) => ReactElement> = {
  Dialog: (disabled) => (
    <Dialog.Root defaultOpen={false}>
      <Dialog.Trigger data-testid="trigger" disabled={disabled}>
        Open
      </Dialog.Trigger>
      <Dialog.Popup data-testid="popup" aria-label="Popup">
        <button type="button">Inside</button>
      </Dialog.Popup>
    </Dialog.Root>
  ),
  "Dialog, JS-free": (disabled) => (
    <Dialog.Root>
      <Dialog.Trigger data-testid="trigger" disabled={disabled}>
        Open
      </Dialog.Trigger>
      <Dialog.Popup data-testid="popup" aria-label="Popup">
        <button type="button">Inside</button>
      </Dialog.Popup>
    </Dialog.Root>
  ),
  "Dialog, JS-free, render={<Button />}": (disabled) => (
    <Dialog.Root>
      <Dialog.Trigger data-testid="trigger" disabled={disabled} render={<Button />}>
        Open
      </Dialog.Trigger>
      <Dialog.Popup data-testid="popup" aria-label="Popup">
        <button type="button">Inside</button>
      </Dialog.Popup>
    </Dialog.Root>
  ),
  "Dialog, modal={false}": (disabled) => (
    <Dialog.Root defaultOpen={false} modal={false}>
      <Dialog.Trigger data-testid="trigger" disabled={disabled}>
        Open
      </Dialog.Trigger>
      <Dialog.Popup data-testid="popup" aria-label="Popup">
        <button type="button">Inside</button>
      </Dialog.Popup>
    </Dialog.Root>
  ),
  "Dialog, render={<Button />}": (disabled) => (
    <Dialog.Root defaultOpen={false}>
      <Dialog.Trigger data-testid="trigger" disabled={disabled} render={<Button />}>
        Open
      </Dialog.Trigger>
      <Dialog.Popup data-testid="popup" aria-label="Popup">
        <button type="button">Inside</button>
      </Dialog.Popup>
    </Dialog.Root>
  ),
  AlertDialog: (disabled) => (
    <AlertDialog.Root defaultOpen={false}>
      <AlertDialog.Trigger data-testid="trigger" disabled={disabled}>
        Open
      </AlertDialog.Trigger>
      <AlertDialog.Popup data-testid="popup" aria-label="Popup">
        <AlertDialog.Cancel>Keep</AlertDialog.Cancel>
      </AlertDialog.Popup>
    </AlertDialog.Root>
  ),
  Drawer: (disabled) => (
    <Drawer.Root defaultOpen={false}>
      <Drawer.Trigger data-testid="trigger" disabled={disabled}>
        Open
      </Drawer.Trigger>
      <Drawer.Popup data-testid="popup" aria-label="Popup">
        <button type="button">Inside</button>
      </Drawer.Popup>
    </Drawer.Root>
  ),
  Popover: (disabled) => (
    <Popover.Root defaultOpen={false}>
      <Popover.Trigger data-testid="trigger" disabled={disabled}>
        Open
      </Popover.Trigger>
      <Popover.Popup data-testid="popup" aria-label="Popup">
        <button type="button" autoFocus>
          Inside
        </button>
      </Popover.Popup>
    </Popover.Root>
  ),
  Menu: (disabled) => (
    <Menu.Root>
      <Menu.Trigger data-testid="trigger" disabled={disabled}>
        Open
      </Menu.Trigger>
      <Menu.Popup data-testid="popup">
        <Menu.Item>One</Menu.Item>
      </Menu.Popup>
    </Menu.Root>
  ),
  "Menu in a Menubar": (disabled) => (
    <Menubar aria-label="Bar">
      <Menu.Root>
        <Menu.Trigger data-testid="trigger" disabled={disabled}>
          Open
        </Menu.Trigger>
        <Menu.Popup data-testid="popup">
          <Menu.Item>One</Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    </Menubar>
  ),
  NavigationMenu: (disabled) => (
    <NavigationMenu.Root aria-label="Site">
      <NavigationMenu.List>
        <NavigationMenu.Item defaultOpen={false}>
          <NavigationMenu.Trigger data-testid="trigger" disabled={disabled}>
            Open
          </NavigationMenu.Trigger>
          <NavigationMenu.Popup data-testid="popup">
            <a href="#x" autoFocus>
              Inside
            </a>
          </NavigationMenu.Popup>
        </NavigationMenu.Item>
      </NavigationMenu.List>
    </NavigationMenu.Root>
  ),
};

// Their Trigger is `aria-disabled` whenever it is disabled (conventions 3.6, 3.10).
const focusable = ["Dialog, render={<Button />}", "Menu in a Menubar"];

describe.each(Object.entries(overlays))(
  "%s: disabled while its overlay is open",
  (name, overlay) => {
    it("takes the focus at the close, and is natively disabled after the blur", async () => {
      render(<Scene>{overlay}</Scene>);
      await user.click(trigger());
      await shown(true);
      // Focus inside, also where the engine moved none (WebKit with a link or a plain popover).
      const inside = popup().querySelector<HTMLElement>("button, a, [role=menuitem]")!;
      if (!popup().contains(document.activeElement)) await act(async () => inside.focus());

      await act(async () => disable(true));
      await user.keyboard("{Escape}");
      await shown(false);

      expectKept(trigger());
      await user.keyboard("{Enter}");
      await act(() => sleep(50));
      expect(isShown(popup())).toBe(false);

      await act(async () => screen.getByTestId("after").focus());
      expect(trigger().matches(":disabled")).toBe(!focusable.includes(name));
      expect(document.activeElement).toBe(screen.getByTestId("after"));
    });

    it("takes no focus when the user has put it elsewhere", async () => {
      render(<Scene>{overlay}</Scene>);
      await user.click(trigger());
      await shown(true);
      await act(async () => disable(true));
      // After the library's own listener, which has asked the Trigger already.
      for (const type of ["close", "toggle"]) {
        popup().addEventListener(type, () => screen.getByTestId("after").focus());
      }
      await user.keyboard("{Escape}");
      await shown(false);
      expect(document.activeElement).toBe(screen.getByTestId("after"));
    });

    it("works as before when it is enabled again", async () => {
      render(<Scene>{overlay}</Scene>);
      await user.click(trigger());
      await shown(true);
      await act(async () => disable(true));
      await user.keyboard("{Escape}");
      await shown(false);
      await act(async () => disable(false));
      expect(trigger()).not.toHaveAttribute("aria-disabled");
      await user.click(trigger());
      await shown(true);
    });
  },
);

it("MultiSelect: focus never leaves the Trigger, which keeps it", async () => {
  render(
    <Scene>
      {(disabled) => (
        <MultiSelect.Root disabled={disabled}>
          <MultiSelect.Trigger data-testid="trigger" aria-label="Tags" />
          <MultiSelect.Popup data-testid="popup">
            <MultiSelect.List>
              <MultiSelect.Option value="a">A</MultiSelect.Option>
            </MultiSelect.List>
          </MultiSelect.Popup>
        </MultiSelect.Root>
      )}
    </Scene>,
  );
  await user.click(trigger());
  await shown(true);
  await act(async () => disable(true));
  await user.keyboard("{Escape}");
  await shown(false);
  expectKept(trigger());
});

it("AlertDialog: the action clears the selection its Trigger needs (trial 13)", async () => {
  function Bulk() {
    const [selected, setSelected] = useState(2);
    return (
      <AlertDialog.Root defaultOpen={false}>
        <AlertDialog.Trigger data-testid="trigger" disabled={selected === 0}>
          Cancel {selected} visits
        </AlertDialog.Trigger>
        <AlertDialog.Popup data-testid="popup" aria-label="Sure?">
          <AlertDialog.Cancel>Keep</AlertDialog.Cancel>
          <AlertDialog.Action
            data-testid="confirm"
            action={async () => {
              await sleep(30);
              setSelected(0);
            }}
          >
            Yes
          </AlertDialog.Action>
        </AlertDialog.Popup>
      </AlertDialog.Root>
    );
  }
  render(<Bulk />);
  await user.click(trigger());
  await shown(true);
  await user.click(screen.getByTestId("confirm"));
  await shown(false);
  expect(trigger()).toHaveTextContent("Cancel 0 visits");
  expectKept(trigger());
});

it("a Dialog without a Trigger returns to the Button that opened it", async () => {
  function Controlled({ disabled }: { disabled: boolean }) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Button data-testid="trigger" disabled={disabled} action={() => setOpen(true)}>
          Open
        </Button>
        <Dialog.Root open={open} openChangeAction={setOpen}>
          <Dialog.Popup data-testid="popup" aria-label="Popup">
            <button type="button">Inside</button>
          </Dialog.Popup>
        </Dialog.Root>
      </>
    );
  }
  render(<Scene>{(disabled) => <Controlled disabled={disabled} />}</Scene>);
  // From the keyboard: Safari does not focus a clicked button.
  await act(async () => trigger().focus());
  await user.keyboard("{Enter}");
  await shown(true);
  await act(async () => disable(true));
  await user.keyboard("{Escape}");
  await shown(false);
  expectKept(trigger());
});
