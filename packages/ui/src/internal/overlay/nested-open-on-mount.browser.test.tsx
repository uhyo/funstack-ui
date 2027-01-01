// #247: a popover-based popup that is open when its containing layer is shown. The library shows
// a nested popup in its layout effect, which runs before its ancestor's (children first); the
// ancestor's `showModal()` / `show()` / `showPopover()` then runs the HTML "hide all popovers
// until" steps and hid the nested `auto` (or `hint`) popover, reported as a dismissal. Rows: every
// popover part with `defaultOpen`, or a controlled `open` that is `true` on mount, inside a modal
// Dialog, an AlertDialog, a Drawer, a non-modal Dialog and a Popover; the container opened by its
// Trigger, by its own `defaultOpen` (same commit as the nested popup) and by one controlled update
// that opens both.
import { act, render, screen } from "@testing-library/react";
import { StrictMode, Suspense, useLayoutEffect } from "react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { flushFor, onCleanup, settle } from "../../__tests__/browser-helpers.js";
import { createSuspender } from "../../__tests__/helpers.js";
import { AlertDialog } from "../../alert-dialog/index.js";
import { Combobox } from "../../combobox/index.js";
import { Dialog } from "../../dialog/index.js";
import { Drawer } from "../../drawer/index.js";
import { HoverCard } from "../../hover-card/index.js";
import { Menu } from "../../menu/index.js";
import { MultiSelect } from "../../multi-select/index.js";
import { NavigationMenu } from "../../navigation-menu/index.js";
import { Popover } from "../../popover/index.js";
import { byKind } from "../../__tests__/by-kind.js";

type OpenChange = (open: boolean, details: { reason: string }) => void;

interface InnerProps {
  /** `defaultOpen` (uncontrolled) or `open` (controlled). */
  readonly open: { defaultOpen: true } | { open: boolean };
  readonly onFact: OpenChange;
}

interface InnerCase {
  readonly name: string;
  readonly render: (props: InnerProps) => ReactNode;
  /** Whether the nested popup is expected open (the DOM truth). */
  readonly shown: () => boolean;
}

const innerPopup = () => screen.getByTestId("inner-popup");
const innerTrigger = () => screen.getByTestId("inner-trigger");

/**
 * The nested popup is shown, and every surface says so: the Trigger's `data-open` (optimistic
 * state) and, where the part renders it, `aria-expanded` (the `shown` mirror). A state / DOM split
 * fails here.
 */
function innerOpen(): boolean {
  const trigger = innerTrigger();
  const expanded = trigger.getAttribute("aria-expanded");
  return (
    innerPopup().matches(":popover-open") &&
    trigger.hasAttribute("data-open") &&
    (expanded === null || expanded === "true")
  );
}

/**
 * Counts the `toggle` events of the nested popup (a document capture listener: `toggle` does not
 * bubble, and the popup mounts later).
 */
function watchInnerToggles(): { readonly count: () => number } {
  let count = 0;
  const listener = (event: Event) => {
    if (
      event.target instanceof Element &&
      event.target.getAttribute("data-testid") === "inner-popup"
    ) {
      count += 1;
    }
  };
  document.addEventListener("toggle", listener, true);
  onCleanup(() => document.removeEventListener("toggle", listener, true));
  return { count: () => count };
}

const INNER: readonly InnerCase[] = [
  {
    name: "Combobox",
    render: ({ open, onFact }) => (
      <Combobox.Root {...open} openChangeAction={byKind(undefined, onFact)}>
        <Combobox.Label>Command</Combobox.Label>
        <Combobox.Input data-testid="inner-trigger" />
        <Combobox.Popup data-testid="inner-popup">
          <Combobox.List>
            <Combobox.Option value="copy">Copy</Combobox.Option>
            <Combobox.Option value="paste">Paste</Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    ),
    shown: innerOpen,
  },
  {
    name: "MultiSelect",
    render: ({ open, onFact }) => (
      <MultiSelect.Root {...open} openChangeAction={byKind(undefined, onFact)}>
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
    shown: innerOpen,
  },
  {
    name: "Menu",
    render: ({ open, onFact }) => (
      <Menu.Root {...open} openChangeAction={byKind(undefined, onFact)}>
        <Menu.Trigger data-testid="inner-trigger">Actions</Menu.Trigger>
        <Menu.Popup data-testid="inner-popup">
          <Menu.Item>Rename</Menu.Item>
          <Menu.Item>Delete</Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    ),
    shown: innerOpen,
  },
  {
    name: "Popover",
    render: ({ open, onFact }) => (
      <Popover.Root {...open} openChangeAction={byKind(undefined, onFact)}>
        <Popover.Trigger data-testid="inner-trigger">Filters</Popover.Trigger>
        <Popover.Popup data-testid="inner-popup">
          <Popover.Title>Filters</Popover.Title>
          <button type="button">Apply</button>
        </Popover.Popup>
      </Popover.Root>
    ),
    shown: innerOpen,
  },
  {
    name: "NavigationMenu.Item",
    render: ({ open, onFact }) => (
      <NavigationMenu.Root aria-label="Main">
        <NavigationMenu.List>
          <NavigationMenu.Item {...open} openChangeAction={byKind(undefined, onFact)}>
            <NavigationMenu.Trigger data-testid="inner-trigger">Products</NavigationMenu.Trigger>
            <NavigationMenu.Popup data-testid="inner-popup">
              <NavigationMenu.Link href="#a">Analytics</NavigationMenu.Link>
            </NavigationMenu.Popup>
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu.Root>
    ),
    shown: innerOpen,
  },
  {
    // `popover="hint"`: hidden by a container's show too. Where `hint` is unknown
    // (`supportsPopoverHint` false, Safari 27.0) it is `manual`, which nothing hides: the row
    // asserts the same outcome there and does not discriminate.
    name: "HoverCard (experimental_hint)",
    render: ({ open, onFact }) => (
      <HoverCard.Root {...open} openChangeAction={byKind(undefined, onFact)}>
        <HoverCard.Trigger data-testid="inner-trigger" href="#profile">
          Profile
        </HoverCard.Trigger>
        <HoverCard.Popup data-testid="inner-popup" experimental_hint>
          Card
        </HoverCard.Popup>
      </HoverCard.Root>
    ),
    shown: innerOpen,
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
      <Dialog.Root {...open} openChangeAction={byKind(undefined, noop)}>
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
      <AlertDialog.Root {...open} openChangeAction={byKind(undefined, noop)}>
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
      <Drawer.Root {...open} openChangeAction={byKind(undefined, noop)}>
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
      <Dialog.Root {...open} modal={false} openChangeAction={byKind(undefined, noop)}>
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
      <Popover.Root {...open} openChangeAction={byKind(undefined, noop)}>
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

/**
 * The nested popup and its container are both open, and no dismissal was reported. `toggles`
 * must have been created before the popup was shown: the check waits until its `toggle` task ran
 * (the task that would carry a hide's fact), then one more task, before the negative assertion.
 */
async function expectBothOpen(
  container: ContainerCase,
  inner: InnerCase,
  onFact: ReturnType<typeof vi.fn>,
  toggles: { readonly count: () => number },
): Promise<void> {
  await settle(() => {
    expect(container.shown()).toBe(true);
    expect(inner.shown()).toBe(true);
    expect(toggles.count()).toBeGreaterThan(0);
  });
  await flushFor(0);
  expect(onFact).not.toHaveBeenCalled();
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
          const toggles = watchInnerToggles();
          const onFact = vi.fn<OpenChange>();
          render(
            container.render({
              open: {},
              children: inner.render({ open: { defaultOpen: true }, onFact }),
            }),
          );
          await act(async () => {
            screen.getByTestId("outer-trigger").click();
          });
          await expectBothOpen(container, inner, onFact, toggles);
        });

        it("both defaultOpen (one commit)", async () => {
          const toggles = watchInnerToggles();
          const onFact = vi.fn<OpenChange>();
          render(
            container.render({
              open: { defaultOpen: true },
              children: inner.render({ open: { defaultOpen: true }, onFact }),
            }),
          );
          await expectBothOpen(container, inner, onFact, toggles);
        });

        it("both controlled, opened by one update", async () => {
          const toggles = watchInnerToggles();
          const onFact = vi.fn<OpenChange>();
          const both = (open: boolean) =>
            container.render({
              open: { open },
              children: inner.render({ open: { open }, onFact }),
            });
          const { rerender } = render(both(false));
          rerender(both(true));
          await expectBothOpen(container, inner, onFact, toggles);
        });
      });
    }
  });
}

/** A Popover for the rows below: controlled when `open` is given, else `defaultOpen`. */
function InnerPopover({ open, onFact }: { open?: boolean; onFact: OpenChange }) {
  const state = open === undefined ? { defaultOpen: true } : { open };
  return (
    <Popover.Root {...state} openChangeAction={byKind(undefined, onFact)}>
      <Popover.Trigger data-testid="inner-trigger">Filters</Popover.Trigger>
      <Popover.Popup data-testid="inner-popup">
        <Popover.Title>Filters</Popover.Title>
        <button type="button">Apply</button>
      </Popover.Popup>
    </Popover.Root>
  );
}

const dialogShown = () => (outer() as HTMLDialogElement).matches(":modal");

describe("nested popups: the gate's edges (#247 review)", () => {
  it("StrictMode: a Dialog and a Combobox, both defaultOpen, are both shown with no dismissal", async () => {
    const toggles = watchInnerToggles();
    const onFact = vi.fn<OpenChange>();
    render(
      <StrictMode>
        {CONTAINERS[0]!.render({
          open: { defaultOpen: true },
          children: INNER[0]!.render({ open: { defaultOpen: true }, onFact }),
        })}
      </StrictMode>,
    );
    await expectBothOpen(CONTAINERS[0]!, INNER[0]!, onFact, toggles);
  });

  for (const containerIndex of [0, 4]) {
    const container = CONTAINERS[containerIndex]!;
    it(`a Suspense reveal inside an open ${container.name} shows a popup opened while it was hidden (S1)`, async () => {
      // The container's ref is re-attached after its children's layout effects in the reveal
      // commit: the nested apply effect must still see the container as shown, and show in that
      // commit. A later render would show it too, so the row reads the DOM at the end of the
      // reveal commit's layout phase (a layout effect after the container, in the boundary).
      const { Suspender, resolve } = createSuspender();
      const atCommit: boolean[] = [];
      function CommitProbe() {
        useLayoutEffect(() => {
          const popup = document.querySelector('[data-testid="inner-popup"]');
          atCommit.push(popup !== null && popup.matches(":popover-open"));
        });
        return null;
      }
      resolve("a");
      const toggles = watchInnerToggles();
      const onFact = vi.fn<OpenChange>();
      function Harness({ suspend, inner }: { suspend: string; inner: boolean }) {
        return (
          <Suspense fallback={<p data-testid="fallback">Loading</p>}>
            {container.render({
              open: { defaultOpen: true },
              children: (
                <>
                  <Suspender value={suspend} />
                  <InnerPopover open={inner} onFact={onFact} />
                </>
              ),
            })}
            <CommitProbe />
          </Suspense>
        );
      }
      const { rerender } = render(<Harness suspend="a" inner={false} />);
      await settle(() => expect(container.shown()).toBe(true));
      // An urgent update that suspends: the fallback replaces the shown content.
      rerender(<Harness suspend="b" inner={false} />);
      await settle(() => expect(screen.getByTestId("fallback")).toBeVisible());
      rerender(<Harness suspend="b" inner />);
      const before = atCommit.length;
      await act(async () => resolve("b"));
      // The reveal commit (the probe's effect reappears in it) already shows the nested popup.
      expect(atCommit.length).toBeGreaterThan(before);
      expect(atCommit[before]).toBe(true);
      await expectBothOpen(
        container,
        { name: "Popover", render: () => null, shown: innerOpen },
        onFact,
        toggles,
      );
    });
  }

  it("a keepMounted Dialog reopened with a nested popup still open: shown again, no dismissal (S2)", async () => {
    const onFact = vi.fn<OpenChange>();
    function Harness({ open }: { open: boolean }) {
      return (
        <Dialog.Root open={open} openChangeAction={noop}>
          <Dialog.Popup data-testid="outer-popup" keepMounted>
            <Dialog.Title>Palette</Dialog.Title>
            <InnerPopover onFact={onFact} />
          </Dialog.Popup>
        </Dialog.Root>
      );
    }
    const { rerender } = render(<Harness open />);
    await settle(() => {
      expect(dialogShown()).toBe(true);
      expect(innerOpen()).toBe(true);
    });
    rerender(<Harness open={false} />);
    await settle(() => expect((outer() as HTMLDialogElement).open).toBe(false));
    // `close()` hides no popover; the dialog steps the nested one out (#258), open in state.
    expect(innerPopup().matches(":popover-open")).toBe(false);
    expect(innerTrigger()).toHaveAttribute("data-open");
    const toggles = watchInnerToggles();
    rerender(<Harness open />);
    await settle(() => {
      expect(dialogShown()).toBe(true);
      expect(innerOpen()).toBe(true);
      expect(toggles.count()).toBeGreaterThan(0);
    });
    await flushFor(0);
    expect(onFact).not.toHaveBeenCalled();
    expect(innerOpen()).toBe(true);
    // Above the dialog: the point at its centre hits it.
    const rect = innerPopup().getBoundingClientRect();
    const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    expect(innerPopup().contains(hit)).toBe(true);
  });

  it("a queued show is cancelled when the nested popup closes before its container shows", async () => {
    // A script hides the container (a fact its parent refuses: it is shown again in the task of
    // its `toggle`). In the same task the nested Popover is opened, which queues (the container
    // is hidden), then closed again before the container is shown.
    const onFact = vi.fn<OpenChange>();
    const onOuterOpenChange = vi.fn<OpenChange>();
    function Harness({ inner }: { inner: boolean }) {
      return (
        <Popover.Root open openChangeAction={onOuterOpenChange}>
          <Popover.Trigger>Outer</Popover.Trigger>
          <Popover.Popup data-testid="outer-popup">
            <Popover.Title>Outer</Popover.Title>
            <InnerPopover open={inner} onFact={onFact} />
          </Popover.Popup>
        </Popover.Root>
      );
    }
    const outerShown = () => outer().matches(":popover-open");
    const { rerender } = render(<Harness inner={false} />);
    await settle(() => expect(outerShown()).toBe(true));
    // A stale show would be undone by the nested apply effect it re-renders, but not before the
    // popup was shown: count its `beforetoggle` events (none may come).
    let innerEvents = 0;
    innerPopup().addEventListener("beforetoggle", () => (innerEvents += 1));
    // In one task: each `rerender` commits before it returns (a synchronous `act`), and the
    // container's `toggle` task comes after both.
    outer().hidePopover();
    rerender(<Harness inner />);
    expect(outerShown()).toBe(false);
    expect(innerPopup().matches(":popover-open")).toBe(false);
    rerender(<Harness inner={false} />);
    await settle(() => {
      expect(onOuterOpenChange).toHaveBeenCalledTimes(1);
      expect(outerShown()).toBe(true);
    });
    await flushFor(0);
    expect(innerEvents).toBe(0);
    expect(innerPopup().matches(":popover-open")).toBe(false);
    expect(innerTrigger()).not.toHaveAttribute("data-open");
    expect(onFact).not.toHaveBeenCalled();
  });

  it("a Menu open on mount takes focus from the Dialog's initialFocus (N1)", async () => {
    render(
      <Dialog.Root defaultOpen openChangeAction={byKind(undefined, noop)}>
        <Dialog.Popup data-testid="outer-popup" initialFocus="#palette-name">
          <Dialog.Title>Palette</Dialog.Title>
          <input id="palette-name" aria-label="Name" />
          <Menu.Root defaultOpen>
            <Menu.Trigger>Actions</Menu.Trigger>
            <Menu.Popup data-testid="inner-popup">
              <Menu.Item data-testid="first-item">Rename</Menu.Item>
              <Menu.Item>Delete</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        </Dialog.Popup>
      </Dialog.Root>,
    );
    await settle(() => {
      expect(dialogShown()).toBe(true);
      expect(innerPopup().matches(":popover-open")).toBe(true);
    });
    expect(document.activeElement).toBe(screen.getByTestId("first-item"));
  });

  it("a Menu open on mount takes focus from AlertDialog's default Cancel (N1)", async () => {
    render(
      <AlertDialog.Root defaultOpen openChangeAction={byKind(undefined, noop)}>
        <AlertDialog.Popup data-testid="outer-popup">
          <AlertDialog.Title>Confirm</AlertDialog.Title>
          <Menu.Root defaultOpen>
            <Menu.Trigger>Actions</Menu.Trigger>
            <Menu.Popup data-testid="inner-popup">
              <Menu.Item data-testid="first-item">Rename</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
          <AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
        </AlertDialog.Popup>
      </AlertDialog.Root>,
    );
    await settle(() => {
      expect(dialogShown()).toBe(true);
      expect(innerPopup().matches(":popover-open")).toBe(true);
    });
    expect(document.activeElement).toBe(screen.getByTestId("first-item"));
  });
});
