// `onOpenChange` is no prop of this library (conventions 2.1). A JavaScript caller gets one
// development message (3.9.13), and the function is never called.
import { act, render, screen } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { AlertDialog } from "../alert-dialog/index.js";
import { Combobox } from "../combobox/index.js";
import { DatePicker } from "../date-picker/index.js";
import { Dialog } from "../dialog/index.js";
import { Drawer } from "../drawer/index.js";
import { HoverCard } from "../hover-card/index.js";
import { Menu } from "../menu/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { NavigationMenu } from "../navigation-menu/index.js";
import { Popover } from "../popover/index.js";
import { flushTasks, silenceErrors } from "./helpers.js";
import { hasTemporal } from "./temporal.js";

/** The owner as a JavaScript caller sees it: any prop. */
type Loose = ComponentType<Record<string, unknown>>;

const owners: readonly {
  name: string;
  Owner: unknown;
  children: ReactNode;
  wrap?: (owner: ReactNode) => ReactNode;
}[] = [
  {
    name: "Popover.Root",
    Owner: Popover.Root,
    children: <Popover.Popup data-testid="popup" aria-label="p" />,
  },
  ...(hasTemporal
    ? [
        {
          name: "DatePicker.Root",
          Owner: DatePicker.Root,
          children: (
            <>
              <DatePicker.Input aria-label="d" />
              <DatePicker.Popup data-testid="popup" aria-label="d" />
            </>
          ),
        },
      ]
    : []),
  {
    name: "Menu.Root",
    Owner: Menu.Root,
    children: (
      <Menu.Popup data-testid="popup" aria-label="m">
        <Menu.Item>Rename</Menu.Item>
      </Menu.Popup>
    ),
  },
  {
    name: "Combobox.Root",
    Owner: Combobox.Root,
    children: (
      <>
        <Combobox.Input aria-label="c" />
        <Combobox.Popup data-testid="popup">
          <Combobox.List aria-label="l">
            <Combobox.Option value="a">A</Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </>
    ),
  },
  {
    name: "MultiSelect.Root",
    Owner: MultiSelect.Root,
    children: (
      <>
        <MultiSelect.Trigger aria-label="s">Pick</MultiSelect.Trigger>
        <MultiSelect.Popup data-testid="popup">
          <MultiSelect.List aria-label="l">
            <MultiSelect.Option value="a">A</MultiSelect.Option>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </>
    ),
  },
  {
    name: "Dialog.Root",
    Owner: Dialog.Root,
    children: <Dialog.Popup data-testid="popup" aria-label="d" />,
  },
  {
    name: "AlertDialog.Root",
    Owner: AlertDialog.Root,
    children: (
      <AlertDialog.Popup data-testid="popup">
        <AlertDialog.Title>Delete?</AlertDialog.Title>
        <AlertDialog.Description>Gone for good.</AlertDialog.Description>
        <AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
      </AlertDialog.Popup>
    ),
  },
  {
    name: "Drawer.Root",
    Owner: Drawer.Root,
    children: (
      <Drawer.Popup data-testid="popup" aria-label="d">
        <Drawer.Close>Close</Drawer.Close>
      </Drawer.Popup>
    ),
  },
  {
    name: "HoverCard.Root",
    Owner: HoverCard.Root,
    children: (
      <>
        <HoverCard.Trigger href="#ada">Ada</HoverCard.Trigger>
        <HoverCard.Popup data-testid="popup">card</HoverCard.Popup>
      </>
    ),
  },
  {
    name: "NavigationMenu.Item",
    Owner: NavigationMenu.Item,
    children: (
      <>
        <NavigationMenu.Trigger>Products</NavigationMenu.Trigger>
        <NavigationMenu.Popup data-testid="popup">links</NavigationMenu.Popup>
      </>
    ),
    wrap: (owner) => (
      <NavigationMenu.Root aria-label="Main">
        <NavigationMenu.List>{owner}</NavigationMenu.List>
      </NavigationMenu.Root>
    ),
  },
];

describe("onOpenChange is not a prop", () => {
  for (const { name, Owner, children, wrap = (owner: ReactNode) => owner } of owners) {
    const Root = Owner as Loose;
    const scene = (props: Record<string, unknown>) => wrap(<Root {...props}>{children}</Root>);

    /** Dismisses the popup as the platform does. */
    async function dismiss() {
      const popup = screen.getByTestId("popup");
      await act(async () => {
        if (popup instanceof HTMLDialogElement) popup.close();
        else popup.hidePopover();
      });
      await flushTasks(2);
    }

    for (const [label, props] of [
      ["controlled", { open: true }],
      ["uncontrolled", { defaultOpen: true }],
    ] as const)
      it(`${name}, ${label}: one message naming openChangeAction; the function is never called`, async () => {
        const errors = silenceErrors();
        const onOpenChange = vi.fn();
        const view = render(scene({ ...props, onOpenChange }));
        await flushTasks(2);
        await dismiss();
        view.rerender(scene({ ...props, onOpenChange }));
        await flushTasks(2);
        const messages = errors.mock.calls.map((args) => args.map(String).join(" "));
        // No other message either: not the one for a controlled `open` alone, and not React's for
        // an unknown prop on an element.
        expect(messages).toHaveLength(1);
        expect(messages[0]).toContain(`${name}: \`onOpenChange\` is not a prop of this library`);
        expect(messages[0]).toContain("`openChangeAction`");
        expect(onOpenChange).not.toHaveBeenCalled();
      });

    it(`${name}: no message without it`, async () => {
      const errors = silenceErrors();
      render(scene({ defaultOpen: true }));
      await flushTasks(2);
      await dismiss();
      expect(errors).not.toHaveBeenCalled();
    });
  }
});
