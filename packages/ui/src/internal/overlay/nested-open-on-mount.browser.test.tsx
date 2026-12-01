// #247: a popover-based popup that is open when its containing layer is shown. The library shows
// a nested popup in its layout effect, which runs before its ancestor's (children first); the
// ancestor's `showModal()` / `show()` / `showPopover()` then runs the HTML "hide all popovers
// until" steps and hid the nested `auto` (or `hint`) popover, reported as a dismissal. Rows: every
// popover part with `defaultOpen`, or a controlled `open` that is `true` on mount, inside a modal
// Dialog, an AlertDialog, a Drawer, a non-modal Dialog and a Popover; the container opened by its
// Trigger, by its own `defaultOpen` (same commit as the nested popup) and by one controlled update
// that opens both.
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { flushFor, settle } from "../../__tests__/browser-helpers.js";
import { AlertDialog } from "../../alert-dialog/index.js";
import { Combobox } from "../../combobox/index.js";
import { Dialog } from "../../dialog/index.js";
import { Drawer } from "../../drawer/index.js";
import { HoverCard } from "../../hover-card/index.js";
import { Menu } from "../../menu/index.js";
import { MultiSelect } from "../../multi-select/index.js";
import { NavigationMenu } from "../../navigation-menu/index.js";
import { Popover } from "../../popover/index.js";

type OnOpenChange = (open: boolean, details: { reason: string }) => void;

interface InnerProps {
  /** `defaultOpen` (uncontrolled) or `open` (controlled). */
  readonly open: { defaultOpen: true } | { open: boolean };
  readonly onOpenChange: OnOpenChange;
}

interface InnerCase {
  readonly name: string;
  readonly render: (props: InnerProps) => ReactNode;
  /** Whether the nested popup is expected open (the DOM truth). */
  readonly shown: () => boolean;
}

const innerPopup = () => screen.getByTestId("inner-popup");
const innerShown = () => innerPopup().matches(":popover-open");

const INNER: readonly InnerCase[] = [
  {
    name: "Combobox",
    render: ({ open, onOpenChange }) => (
      <Combobox.Root {...open} onOpenChange={onOpenChange}>
        <Combobox.Label>Command</Combobox.Label>
        <Combobox.Input data-testid="inner-input" />
        <Combobox.Popup data-testid="inner-popup">
          <Combobox.List>
            <Combobox.Option value="copy">Copy</Combobox.Option>
            <Combobox.Option value="paste">Paste</Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    ),
    shown: () =>
      innerShown() && screen.getByTestId("inner-input").getAttribute("aria-expanded") === "true",
  },
  {
    name: "MultiSelect",
    render: ({ open, onOpenChange }) => (
      <MultiSelect.Root {...open} onOpenChange={onOpenChange}>
        <MultiSelect.Label>Toppings</MultiSelect.Label>
        <MultiSelect.Trigger data-testid="inner-trigger">
          <MultiSelect.Value placeholder="Choose" />
        </MultiSelect.Trigger>
        <MultiSelect.Popup data-testid="inner-popup">
          <MultiSelect.List>
            <MultiSelect.Option value="ham">Ham</MultiSelect.Option>
            <MultiSelect.Option value="egg">Egg</MultiSelect.Option>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    ),
    shown: () =>
      innerShown() && screen.getByTestId("inner-trigger").getAttribute("aria-expanded") === "true",
  },
  {
    name: "Menu",
    render: ({ open, onOpenChange }) => (
      <Menu.Root {...open} onOpenChange={onOpenChange}>
        <Menu.Trigger>Actions</Menu.Trigger>
        <Menu.Popup data-testid="inner-popup">
          <Menu.Item>Rename</Menu.Item>
          <Menu.Item>Delete</Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    ),
    shown: innerShown,
  },
  {
    name: "Popover",
    render: ({ open, onOpenChange }) => (
      <Popover.Root {...open} onOpenChange={onOpenChange}>
        <Popover.Trigger>Filters</Popover.Trigger>
        <Popover.Popup data-testid="inner-popup">
          <Popover.Title>Filters</Popover.Title>
          <button type="button">Apply</button>
        </Popover.Popup>
      </Popover.Root>
    ),
    shown: innerShown,
  },
  {
    name: "NavigationMenu.Item",
    render: ({ open, onOpenChange }) => (
      <NavigationMenu.Root aria-label="Main">
        <NavigationMenu.List>
          <NavigationMenu.Item {...open} onOpenChange={onOpenChange}>
            <NavigationMenu.Trigger>Products</NavigationMenu.Trigger>
            <NavigationMenu.Popup data-testid="inner-popup">
              <NavigationMenu.Link href="#a">Analytics</NavigationMenu.Link>
            </NavigationMenu.Popup>
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu.Root>
    ),
    shown: innerShown,
  },
  {
    // `popover="hint"`: hidden by a container's show too. Where `hint` is unknown
    // (`supportsPopoverHint` false, Safari 27.0) it is `manual`, which nothing hides: the row
    // asserts the same outcome there and does not discriminate.
    name: "HoverCard (experimental_hint)",
    render: ({ open, onOpenChange }) => (
      <HoverCard.Root {...open} onOpenChange={onOpenChange}>
        <HoverCard.Trigger href="#profile">Profile</HoverCard.Trigger>
        <HoverCard.Popup data-testid="inner-popup" experimental_hint>
          Card
        </HoverCard.Popup>
      </HoverCard.Root>
    ),
    shown: innerShown,
  },
];

interface ContainerProps {
  readonly open: { defaultOpen: true } | { open: boolean } | Record<string, never>;
  readonly children: ReactNode;
}

interface ContainerCase {
  readonly name: string;
  readonly render: (props: ContainerProps) => ReactNode;
  /** The container's element is open. */
  readonly shown: () => boolean;
}

const outer = () => screen.getByTestId("outer-popup");
const noop = () => {};

const CONTAINERS: readonly ContainerCase[] = [
  {
    name: "modal Dialog",
    render: ({ open, children }) => (
      <Dialog.Root {...open} onOpenChange={noop}>
        <Dialog.Trigger data-testid="outer-trigger">Open</Dialog.Trigger>
        <Dialog.Popup data-testid="outer-popup">
          <Dialog.Title>Palette</Dialog.Title>
          {children}
        </Dialog.Popup>
      </Dialog.Root>
    ),
    shown: () => (outer() as HTMLDialogElement).matches(":modal"),
  },
  {
    name: "AlertDialog",
    render: ({ open, children }) => (
      <AlertDialog.Root {...open} onOpenChange={noop}>
        <AlertDialog.Trigger data-testid="outer-trigger">Open</AlertDialog.Trigger>
        <AlertDialog.Popup data-testid="outer-popup">
          <AlertDialog.Title>Confirm</AlertDialog.Title>
          {children}
          <AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
        </AlertDialog.Popup>
      </AlertDialog.Root>
    ),
    shown: () => (outer() as HTMLDialogElement).matches(":modal"),
  },
  {
    name: "Drawer",
    render: ({ open, children }) => (
      <Drawer.Root {...open} onOpenChange={noop}>
        <Drawer.Trigger data-testid="outer-trigger">Open</Drawer.Trigger>
        <Drawer.Popup data-testid="outer-popup">
          <Drawer.Title>Filters</Drawer.Title>
          {children}
        </Drawer.Popup>
      </Drawer.Root>
    ),
    shown: () => (outer() as HTMLDialogElement).matches(":modal"),
  },
  {
    name: "non-modal Dialog",
    render: ({ open, children }) => (
      <Dialog.Root {...open} modal={false} onOpenChange={noop}>
        <Dialog.Trigger data-testid="outer-trigger">Open</Dialog.Trigger>
        <Dialog.Popup data-testid="outer-popup">
          <Dialog.Title>Palette</Dialog.Title>
          {children}
        </Dialog.Popup>
      </Dialog.Root>
    ),
    shown: () => (outer() as HTMLDialogElement).open,
  },
  {
    name: "Popover",
    render: ({ open, children }) => (
      <Popover.Root {...open} onOpenChange={noop}>
        <Popover.Trigger data-testid="outer-trigger">Open</Popover.Trigger>
        <Popover.Popup data-testid="outer-popup">
          <Popover.Title>Outer</Popover.Title>
          {children}
        </Popover.Popup>
      </Popover.Root>
    ),
    shown: () => outer().matches(":popover-open"),
  },
];

/** The nested popup and its container are both open, and no dismissal was reported. */
async function expectBothOpen(
  container: ContainerCase,
  inner: InnerCase,
  onOpenChange: ReturnType<typeof vi.fn>,
): Promise<void> {
  await settle(() => {
    expect(container.shown()).toBe(true);
    expect(inner.shown()).toBe(true);
  });
  // The hide's `toggle` would arrive a task later: give it time to land.
  await flushFor(50);
  expect(onOpenChange).not.toHaveBeenCalled();
  expect(container.shown()).toBe(true);
  expect(inner.shown()).toBe(true);
  // Shown after its container, so above it in the top layer: the point at its centre hits it
  // (a modal dialog shown later would cover it and make it inert).
  const rect = innerPopup().getBoundingClientRect();
  expect(rect.width).toBeGreaterThan(0);
  const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
  expect(innerPopup().contains(hit)).toBe(true);
}

for (const container of CONTAINERS) {
  describe(`a popup open on mount inside a ${container.name} (#247)`, () => {
    for (const inner of INNER) {
      describe(inner.name, () => {
        it("opened by the container's Trigger: the nested defaultOpen popup is shown, no dismissal", async () => {
          const onOpenChange = vi.fn<OnOpenChange>();
          render(
            container.render({
              open: {},
              children: inner.render({ open: { defaultOpen: true }, onOpenChange }),
            }),
          );
          await act(async () => {
            screen.getByTestId("outer-trigger").click();
          });
          await expectBothOpen(container, inner, onOpenChange);
        });

        it("both defaultOpen (one commit)", async () => {
          const onOpenChange = vi.fn<OnOpenChange>();
          render(
            container.render({
              open: { defaultOpen: true },
              children: inner.render({ open: { defaultOpen: true }, onOpenChange }),
            }),
          );
          await expectBothOpen(container, inner, onOpenChange);
        });

        it("both controlled, opened by one update", async () => {
          const onOpenChange = vi.fn<OnOpenChange>();
          let openBoth = () => {};
          function Harness() {
            const [open, setOpen] = useState(false);
            openBoth = () => setOpen(true);
            return container.render({
              open: { open },
              children: inner.render({ open: { open }, onOpenChange }),
            });
          }
          render(<Harness />);
          await act(async () => {
            openBoth();
          });
          await expectBothOpen(container, inner, onOpenChange);
        });
      });
    }
  });
}
