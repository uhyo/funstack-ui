// #259: a popover container the library closes steps out what is open inside it, as a dialog
// container does (#258): no `onOpenChange` for the nested popup, open in state, shown again with
// the container (conventions 3.9.16; layer-gate.ts, use-apply-open-state.ts). Before #259 the
// container's `hidePopover()` ran "hide all popovers until", which hid the nested `auto` popovers
// first with their own `toggle`: a `"dismiss"` when their listeners heard it, nothing (and the
// popup back at the reopen) when the close commit had already hidden the content.
//
// Also pinned here: the hides the platform makes itself stay facts of every popup they hide
// (Escape, a press outside, a press on the container's Close part).
import { act, render, screen } from "@testing-library/react";
import { Activity, useState } from "react";
import type { ReactNode, ViewTransitionClass } from "react";
import { describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { addStyle, flushFor, settle } from "../../__tests__/browser-helpers.js";
import { browserName } from "../../__tests__/engine.js";
import { Combobox } from "../../combobox/index.js";
import { Dialog } from "../../dialog/index.js";
import { Drawer } from "../../drawer/index.js";
import { HoverCard } from "../../hover-card/index.js";
import { Menu } from "../../menu/index.js";
import { MultiSelect } from "../../multi-select/index.js";
import { NavigationMenu } from "../../navigation-menu/index.js";
import { Popover } from "../../popover/index.js";
import type { WhenHidden } from "./layer-gate.js";

type OnOpenChange = (open: boolean, details: { reason: string; event?: Event }) => void;

const outer = () => screen.getByTestId("outer");
const innerQuery = () => screen.queryByTestId("inner");
const innerTrigger = () => screen.getByTestId("inner-trigger");

/** In the top layer: a dialog's `open`, a popover's `:popover-open`. */
function isShown(element: HTMLElement | null): boolean {
  if (element === null) return false;
  if (element instanceof HTMLDialogElement && !element.hasAttribute("popover")) return element.open;
  return element.matches(":popover-open");
}

/** The point at the centre of `element` hits it: nothing shown later covers it. */
function onTop(element: HTMLElement): boolean {
  const rect = element.getBoundingClientRect();
  if (rect.width === 0) return false;
  const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
  return element.contains(hit);
}

interface NestedCase {
  readonly name: string;
  readonly render: (onOpenChange: OnOpenChange) => ReactNode;
  /** `"closes"`: a menu closes, reported as a dismissal, instead of stepping out (#263). */
  readonly whenHidden?: WhenHidden;
}

const NESTED: Record<string, NestedCase> = {
  Popover: {
    name: "Popover",
    render: (onOpenChange) => (
      <Popover.Root defaultOpen onOpenChange={onOpenChange}>
        <Popover.Trigger data-testid="inner-trigger">Dates</Popover.Trigger>
        <Popover.Popup data-testid="inner">
          <Popover.Title>Dates</Popover.Title>
          <button type="button" data-testid="inner-button">
            Apply
          </button>
        </Popover.Popup>
      </Popover.Root>
    ),
  },
  Combobox: {
    name: "Combobox",
    whenHidden: "closes",
    render: (onOpenChange) => (
      <Combobox.Root defaultOpen onOpenChange={onOpenChange}>
        <Combobox.Label>Command</Combobox.Label>
        <Combobox.Input data-testid="inner-trigger" />
        <Combobox.Popup data-testid="inner">
          <Combobox.List>
            <Combobox.Option value="copy">Copy</Combobox.Option>
            <Combobox.Option value="paste">Paste</Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    ),
  },
  MultiSelect: {
    name: "MultiSelect",
    whenHidden: "closes",
    render: (onOpenChange) => (
      <MultiSelect.Root defaultOpen onOpenChange={onOpenChange}>
        <MultiSelect.Label>Toppings</MultiSelect.Label>
        <MultiSelect.Trigger data-testid="inner-trigger">
          <MultiSelect.Value placeholder="Choose" />
        </MultiSelect.Trigger>
        <MultiSelect.Popup data-testid="inner">
          <MultiSelect.List>
            <MultiSelect.Option value="olive">Olive</MultiSelect.Option>
            <MultiSelect.Option value="ham">Ham</MultiSelect.Option>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    ),
  },
  Menu: {
    name: "root Menu",
    whenHidden: "closes",
    render: (onOpenChange) => (
      <Menu.Root defaultOpen onOpenChange={onOpenChange}>
        <Menu.Trigger data-testid="inner-trigger">Actions</Menu.Trigger>
        <Menu.Popup data-testid="inner">
          <Menu.Item>Rename</Menu.Item>
          <Menu.Item>Delete</Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    ),
  },
  HoverCard: {
    name: "hint HoverCard",
    whenHidden: "closes",
    render: (onOpenChange) => (
      <HoverCard.Root defaultOpen onOpenChange={onOpenChange}>
        <HoverCard.Trigger
          href="#ada"
          data-testid="inner-trigger"
          onClick={(event) => event.preventDefault()}
        >
          @ada
        </HoverCard.Trigger>
        <HoverCard.Popup data-testid="inner" experimental_hint>
          Ada Lovelace
        </HoverCard.Popup>
      </HoverCard.Root>
    ),
  },
  NavigationMenu: {
    name: "NavigationMenu panel",
    whenHidden: "closes",
    render: (onOpenChange) => (
      <NavigationMenu.Root aria-label="Site">
        <NavigationMenu.List>
          <NavigationMenu.Item defaultOpen onOpenChange={onOpenChange}>
            <NavigationMenu.Trigger data-testid="inner-trigger">Products</NavigationMenu.Trigger>
            <NavigationMenu.Popup data-testid="inner">
              <NavigationMenu.Link href="#analytics">Analytics</NavigationMenu.Link>
            </NavigationMenu.Popup>
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu.Root>
    ),
  },
  NonModalDialog: {
    name: "non-modal Dialog",
    render: (onOpenChange) => (
      <Dialog.Root defaultOpen modal={false} onOpenChange={onOpenChange}>
        <Dialog.Trigger data-testid="inner-trigger">Details</Dialog.Trigger>
        <Dialog.Popup data-testid="inner">
          <Dialog.Title>Details</Dialog.Title>
          <button type="button" data-testid="inner-button">
            OK
          </button>
        </Dialog.Popup>
      </Dialog.Root>
    ),
  },
  ModalDialog: {
    name: "modal Dialog",
    render: (onOpenChange) => (
      <Dialog.Root defaultOpen onOpenChange={onOpenChange}>
        <Dialog.Trigger data-testid="inner-trigger">Details</Dialog.Trigger>
        <Dialog.Popup data-testid="inner">
          <Dialog.Title>Details</Dialog.Title>
          <button type="button" data-testid="inner-button">
            OK
          </button>
        </Dialog.Popup>
      </Dialog.Root>
    ),
  },
};

interface ContainerProps {
  readonly open: boolean;
  readonly setOpen: (open: boolean) => void;
  readonly keepMounted: boolean;
  readonly transition: ViewTransitionClass | undefined;
  readonly children: ReactNode;
}

interface ContainerCase {
  readonly name: string;
  readonly render: (props: ContainerProps) => ReactNode;
  readonly nested: readonly NestedCase[];
}

const CONTAINERS: readonly ContainerCase[] = [
  {
    name: "Popover",
    render: ({ open, setOpen, keepMounted, transition, children }) => (
      <Popover.Root open={open} onOpenChange={setOpen} openChangeAction={setOpen}>
        <Popover.Trigger data-testid="outer-trigger">Filters</Popover.Trigger>
        <Popover.Popup data-testid="outer" keepMounted={keepMounted} transition={transition}>
          <Popover.Title>Filters</Popover.Title>
          {children}
          <Popover.Close data-testid="outer-close">Done</Popover.Close>
        </Popover.Popup>
      </Popover.Root>
    ),
    nested: Object.values(NESTED),
  },
  {
    name: "root Menu.Popup",
    render: ({ open, setOpen, keepMounted, transition, children }) => (
      <Menu.Root open={open} onOpenChange={setOpen} openChangeAction={setOpen}>
        <Menu.Trigger data-testid="outer-trigger">More</Menu.Trigger>
        <Menu.Popup data-testid="outer" keepMounted={keepMounted} transition={transition}>
          <Menu.Item>Rename</Menu.Item>
          {children}
        </Menu.Popup>
      </Menu.Root>
    ),
    nested: [NESTED.Popover!, NESTED.ModalDialog!],
  },
  ...[false, true].map((hint): ContainerCase => ({
    name: hint ? "hint HoverCard" : "manual HoverCard",
    render: ({ open, setOpen, keepMounted, transition, children }) => (
      <HoverCard.Root open={open} onOpenChange={setOpen} openChangeAction={setOpen}>
        <HoverCard.Trigger
          href="#outer"
          data-testid="outer-trigger"
          onClick={(event) => event.preventDefault()}
        >
          @outer
        </HoverCard.Trigger>
        <HoverCard.Popup
          data-testid="outer"
          keepMounted={keepMounted}
          transition={transition}
          experimental_hint={hint}
        >
          {children}
        </HoverCard.Popup>
      </HoverCard.Root>
    ),
    nested: [NESTED.Popover!, NESTED.Combobox!],
  })),
  {
    name: "NavigationMenu.Item panel",
    render: ({ open, setOpen, keepMounted, transition, children }) => (
      <NavigationMenu.Root aria-label="Main">
        <NavigationMenu.List>
          <NavigationMenu.Item open={open} onOpenChange={setOpen} openChangeAction={setOpen}>
            <NavigationMenu.Trigger data-testid="outer-trigger">Products</NavigationMenu.Trigger>
            <NavigationMenu.Popup
              data-testid="outer"
              keepMounted={keepMounted}
              transition={transition}
            >
              {children}
            </NavigationMenu.Popup>
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu.Root>
    ),
    nested: [NESTED.Popover!, NESTED.ModalDialog!],
  },
];

/** A 300 ms CSS exit on the container. */
const EXIT_CSS = `
[data-testid="outer"] {
  opacity: 0;
  transition: opacity 300ms, display 300ms allow-discrete, overlay 300ms allow-discrete;
}
[data-testid="outer"]:popover-open { opacity: 1; }
@starting-style { [data-testid="outer"]:popover-open { opacity: 0; } }
`;

type Exit = "none" | "css" | "transition";

/** Renders the container open, `inner` created once (a re-render does not re-render it). */
function setup(
  container: ContainerCase,
  inner: ReactNode,
  options: { keepMounted: boolean; exit: Exit; onOuter?: (open: boolean) => void },
) {
  if (options.exit === "css") addStyle(EXIT_CSS);
  const control: { setOpen: (open: boolean) => void } = { setOpen: () => {} };
  function Harness() {
    const [open, setOpen] = useState(true);
    control.setOpen = setOpen;
    return (
      <>
        <button type="button" data-testid="outside">
          Outside
        </button>
        {container.render({
          open,
          setOpen: (next) => {
            options.onOuter?.(next);
            setOpen(next);
          },
          keepMounted: options.keepMounted,
          transition: options.exit === "transition" ? "none" : undefined,
          children: inner,
        })}
      </>
    );
  }
  render(<Harness />);
  return {
    setOpen: (open: boolean) => act(async () => control.setOpen(open)),
  };
}

/** Escape where the nested popup takes it: focus inside it first (else its trigger). */
async function escapeInner(): Promise<void> {
  const inner = innerQuery();
  const focusable = inner?.querySelector<HTMLElement>("button, a[href], [role^='menuitem']");
  if (focusable != null) focusable.focus();
  await userEvent.keyboard("{Escape}");
}

for (const container of CONTAINERS) {
  for (const keepMounted of [false, true]) {
    for (const exit of ["none", "css", "transition"] as const) {
      const variant = `${keepMounted ? "keepMounted" : "unmounting"}, ${
        exit === "none" ? "no exit" : exit === "css" ? "CSS exit" : 'transition="none"'
      }`;
      describe(`a ${container.name} (${variant}) closed through its state with a popup open inside (#259)`, () => {
        for (const nested of container.nested) {
          if (nested.whenHidden === "closes") {
            it(`${nested.name}: closes with it, one dismissal; ${keepMounted ? "closed" : "remounted open"} at the reopen (#263)`, async () => {
              const onOpenChange = vi.fn<OnOpenChange>();
              const { setOpen } = setup(container, nested.render(onOpenChange), {
                keepMounted,
                exit,
              });
              await settle(() => {
                expect(isShown(outer())).toBe(true);
                expect(isShown(innerQuery())).toBe(true);
              });
              await setOpen(false);
              await settle(() => expect(isShown(outer())).toBe(false));
              await flushFor(exit === "css" ? 450 : 50);
              expect(isShown(innerQuery())).toBe(false);
              // Reported closed once, whether its content was kept or unmounted with the
              // container's (a controlled Menu is told, and stays closed at the reopen).
              expect(onOpenChange).toHaveBeenCalledTimes(1);
              expect(onOpenChange).toHaveBeenCalledWith(
                false,
                expect.objectContaining({ reason: "dismiss" }),
              );
              if (keepMounted) expect(innerTrigger()).not.toHaveAttribute("data-open");
              await setOpen(true);
              await settle(() => expect(isShown(outer())).toBe(true));
              await flushFor(0);
              expect(onOpenChange).toHaveBeenCalledTimes(1);
              // Kept, it stays closed; unmounted, its `defaultOpen` opens it again (a new open).
              expect(isShown(innerQuery())).toBe(!keepMounted);
            });
            continue;
          }
          it(`${nested.name}: hidden with it, no call; shown again on top at the reopen; an Escape then is reported once`, async () => {
            const onOpenChange = vi.fn<OnOpenChange>();
            const { setOpen } = setup(container, nested.render(onOpenChange), {
              keepMounted,
              exit,
            });
            await settle(() => {
              expect(isShown(outer())).toBe(true);
              expect(isShown(innerQuery())).toBe(true);
            });
            await setOpen(false);
            await settle(() => expect(isShown(outer())).toBe(false));
            // Past the exit and every queued `toggle` / `close` task.
            await flushFor(exit === "css" ? 450 : 50);
            expect(isShown(innerQuery())).toBe(false);
            expect(onOpenChange).not.toHaveBeenCalled();
            // Still open in state while its content is kept.
            if (keepMounted) expect(innerTrigger()).toHaveAttribute("data-open");
            await setOpen(true);
            await settle(() => {
              expect(isShown(outer())).toBe(true);
              expect(isShown(innerQuery())).toBe(true);
            });
            await flushFor(0);
            expect(onOpenChange).not.toHaveBeenCalled();
            expect(innerTrigger()).toHaveAttribute("data-open");
            expect(onTop(innerQuery()!)).toBe(true);
            await escapeInner();
            await settle(() => expect(onOpenChange).toHaveBeenCalled());
            await flushFor(0);
            expect(onOpenChange).toHaveBeenCalledTimes(1);
            expect(onOpenChange).toHaveBeenCalledWith(
              false,
              expect.objectContaining({ reason: "dismiss" }),
            );
            expect(isShown(innerQuery())).toBe(false);
          });
        }
      });
    }
  }
}

describe("a Popover container closed from the keyboard with a popup open inside (#259)", () => {
  const ways = {
    "its Close part": () => screen.getByTestId("outer-close"),
    "its Trigger": () => screen.getByTestId("outer-trigger"),
  };
  for (const [way, part] of Object.entries(ways)) {
    for (const nested of [NESTED.Popover!, NESTED.NonModalDialog!]) {
      for (const keepMounted of [false, true]) {
        it(`${way} (Enter), ${nested.name}${keepMounted ? ", keepMounted" : ""}: no call; back at the next open`, async () => {
          const onOpenChange = vi.fn<OnOpenChange>();
          const onOuter = vi.fn();
          const { setOpen } = setup(CONTAINERS[0]!, nested.render(onOpenChange), {
            keepMounted,
            exit: "none",
            onOuter,
          });
          await settle(() => expect(isShown(innerQuery())).toBe(true));
          // A keyboard activation: no press lands outside the nested popup.
          part().focus();
          await userEvent.keyboard("{Enter}");
          await settle(() => expect(isShown(outer())).toBe(false));
          await flushFor(50);
          expect(onOuter).toHaveBeenCalledWith(false);
          expect(isShown(innerQuery())).toBe(false);
          expect(onOpenChange).not.toHaveBeenCalled();
          await setOpen(true);
          await settle(() => expect(isShown(innerQuery())).toBe(true));
          await flushFor(0);
          expect(onOpenChange).not.toHaveBeenCalled();
          expect(onTop(innerQuery()!)).toBe(true);
        });
      }
    }
  }
});

describe("a Popover container reopened during its CSS exit (#258 case 2, a popover container)", () => {
  for (const keepMounted of [false, true]) {
    for (const nested of [NESTED.Popover!, NESTED.ModalDialog!]) {
      it(`${nested.name}${keepMounted ? ", keepMounted" : ""}: shown again, no dismissal`, async () => {
        const onOpenChange = vi.fn<OnOpenChange>();
        const { setOpen } = setup(CONTAINERS[0]!, nested.render(onOpenChange), {
          keepMounted,
          exit: "css",
        });
        await settle(() => expect(isShown(innerQuery())).toBe(true));
        await setOpen(false);
        await settle(() => expect(isShown(outer())).toBe(false));
        // Measured: Chromium runs the exit and holds the content; the reopen lands inside it.
        if (browserName === "chromium") expect(outer().getAnimations().length).toBeGreaterThan(0);
        await setOpen(true);
        await settle(() => {
          expect(isShown(outer())).toBe(true);
          expect(isShown(innerQuery())).toBe(true);
        });
        await flushFor(450);
        expect(onOpenChange).not.toHaveBeenCalled();
        expect(isShown(innerQuery())).toBe(true);
        expect(onTop(innerQuery()!)).toBe(true);
      });
    }
  }
});

describe("focus when a container closes with focus in the nested popup (#259)", () => {
  for (const keepMounted of [false, true]) {
    it(`Popover in a Popover${keepMounted ? " (keepMounted)" : ""}: focus ends on the container's Trigger`, async () => {
      const onOpenChange = vi.fn<OnOpenChange>();
      const { setOpen } = setup(CONTAINERS[0]!, NESTED.Popover!.render(onOpenChange), {
        keepMounted,
        exit: "none",
      });
      await settle(() => expect(isShown(innerQuery())).toBe(true));
      screen.getByTestId("inner-button").focus();
      await setOpen(false);
      await settle(() => expect(isShown(outer())).toBe(false));
      await flushFor(50);
      expect(document.activeElement).toBe(screen.getByTestId("outer-trigger"));
      expect(onOpenChange).not.toHaveBeenCalled();
    });
  }

  const containers = {
    Popover: CONTAINERS[0]!,
    Dialog: {
      name: "Dialog",
      render: ({ open, setOpen, keepMounted, transition, children }: ContainerProps) => (
        <Dialog.Root open={open} onOpenChange={setOpen} openChangeAction={setOpen}>
          <Dialog.Trigger data-testid="outer-trigger">Palette</Dialog.Trigger>
          <Dialog.Popup data-testid="outer" keepMounted={keepMounted} transition={transition}>
            <Dialog.Title>Palette</Dialog.Title>
            {children}
          </Dialog.Popup>
        </Dialog.Root>
      ),
      nested: [],
    } satisfies ContainerCase,
  };
  for (const [containerName, container] of Object.entries(containers)) {
    for (const nested of [NESTED.Menu!, NESTED.Combobox!]) {
      it(`${nested.name} with focus inside, in a keepMounted ${containerName}: closes (one dismissal), focus out of the container (#263)`, async () => {
        const onOpenChange = vi.fn<OnOpenChange>();
        const { setOpen } = setup(container, nested.render(onOpenChange), {
          keepMounted: true,
          exit: "none",
        });
        await settle(() => expect(isShown(innerQuery())).toBe(true));
        // Focus where it holds the popup open: a menu item; the Combobox's input.
        const focus =
          innerQuery()!.querySelector<HTMLElement>("[role^='menuitem']") ?? innerTrigger();
        focus.focus();
        await flushFor(0);
        expect(isShown(innerQuery())).toBe(true);
        await setOpen(false);
        await settle(() => expect(isShown(outer())).toBe(false));
        await flushFor(50);
        expect(onOpenChange).toHaveBeenCalledTimes(1);
        expect(onOpenChange).toHaveBeenCalledWith(
          false,
          expect.objectContaining({ reason: "dismiss" }),
        );
        expect(innerTrigger()).not.toHaveAttribute("data-open");
        // The guarantee (conventions 3.9.16.5, Focus): focus does not stay
        // inside what hid; a Popover container ends on its Trigger. Where a Dialog container
        // leaves it is the platform's and differs by engine.
        expect(outer().contains(document.activeElement)).toBe(false);
        if (containerName === "Popover") {
          expect(document.activeElement).toBe(screen.getByTestId("outer-trigger"));
        }
        await setOpen(true);
        await settle(() => expect(isShown(outer())).toBe(true));
        await flushFor(0);
        expect(isShown(innerQuery())).toBe(false);
        expect(onOpenChange).toHaveBeenCalledTimes(1);
      });
    }
  }

  it("a Combobox's text follows only the browser's focusout: the close itself reverts nothing (#263)", async () => {
    // Inside an <Activity> that hides, no focusout reaches the input before the close; the
    // typed text must still be there at the reveal (the close changes the open state only).
    const onOpenChange = vi.fn<OnOpenChange>();
    const control = { setMode: (_mode: "visible" | "hidden") => {} };
    function Harness() {
      const [mode, setMode] = useState<"visible" | "hidden">("visible");
      control.setMode = setMode;
      return (
        <Activity mode={mode}>
          <Combobox.Root defaultOpen onOpenChange={onOpenChange}>
            <Combobox.Label>Command</Combobox.Label>
            <Combobox.Input data-testid="inner-trigger" />
            <Combobox.Popup data-testid="inner">
              <Combobox.List>
                <Combobox.Option value="copy">Copy</Combobox.Option>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Root>
        </Activity>
      );
    }
    render(<Harness />);
    await settle(() => expect(isShown(innerQuery())).toBe(true));
    const input = innerTrigger() as HTMLInputElement;
    // Typed without a focus move into the input: no focusout can follow from the hide.
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "co");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => control.setMode("hidden"));
    await settle(() => expect(onOpenChange).toHaveBeenCalledTimes(1));
    expect(isShown(innerQuery())).toBe(false);
    await act(async () => control.setMode("visible"));
    await flushFor(50);
    expect(isShown(innerQuery())).toBe(false);
    expect((innerTrigger() as HTMLInputElement).value).toBe("co");
    expect(onOpenChange).toHaveBeenCalledTimes(1);
  });

  for (const refuse of [false, true]) {
    it(`a NavigationMenu panel with focus inside, in a Drawer closed through its state: one dismissal, no openChangeAction(false)${refuse ? "; refused, shown again at the reopen without moving focus" : ""} (#263)`, async () => {
      const action = vi.fn<OnOpenChange>();
      const onOpenChange = vi.fn<OnOpenChange>();
      const control: { setOpen: (open: boolean) => void } = { setOpen: () => {} };
      function Harness() {
        const [open, setOpen] = useState(false);
        const [panel, setPanel] = useState(true);
        control.setOpen = setOpen;
        return (
          <>
            <button type="button" data-testid="opener">
              Open
            </button>
            <Drawer.Root open={open} onOpenChange={setOpen}>
              <Drawer.Popup data-testid="outer" keepMounted>
                <Drawer.Title>Site</Drawer.Title>
                <NavigationMenu.Root aria-label="Main">
                  <NavigationMenu.List>
                    <NavigationMenu.Item
                      open={panel}
                      onOpenChange={(next, details) => {
                        onOpenChange(next, details);
                        if (!refuse) setPanel(next);
                      }}
                      openChangeAction={(next, details) => {
                        action(next, details);
                        setPanel(next);
                      }}
                    >
                      <NavigationMenu.Trigger data-testid="inner-trigger">
                        Products
                      </NavigationMenu.Trigger>
                      <NavigationMenu.Popup data-testid="inner">
                        <NavigationMenu.Link href="#analytics" data-testid="inner-link">
                          Analytics
                        </NavigationMenu.Link>
                      </NavigationMenu.Popup>
                    </NavigationMenu.Item>
                  </NavigationMenu.List>
                </NavigationMenu.Root>
              </Drawer.Popup>
            </Drawer.Root>
          </>
        );
      }
      render(<Harness />);
      // The opener holds focus when the Drawer opens: its close returns focus there, outside the
      // NavigationMenu.Item, which is the item's focus-leave rule (a `focusout` to an element
      // outside it). The panel was already closed by the Drawer's walk (focus held it open, the
      // hide took focus away): that focus move must not ask for a second close.
      screen.getByTestId("opener").focus();
      await act(async () => control.setOpen(true));
      await settle(() => expect(isShown(innerQuery())).toBe(true));
      screen.getByTestId("inner-link").focus();
      await act(async () => control.setOpen(false));
      await settle(() => expect(isShown(outer())).toBe(false));
      await flushFor(50);
      expect(document.activeElement).toBe(screen.getByTestId("opener"));
      expect(action).not.toHaveBeenCalled();
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenCalledWith(
        false,
        expect.objectContaining({ reason: "dismiss" }),
      );
      expect(isShown(innerQuery())).toBe(false);
      await act(async () => control.setOpen(true));
      await settle(() => expect(isShown(outer())).toBe(true));
      await flushFor(50);
      expect(action).not.toHaveBeenCalled();
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      if (refuse) {
        // The parent kept it open: shown again with the Drawer, as a refused re-open.
        expect(isShown(innerQuery())).toBe(true);
        expect(innerQuery()!.contains(document.activeElement)).toBe(false);
      } else {
        expect(isShown(innerQuery())).toBe(false);
      }
    });
  }

  it("a panel closed in state while stepped out is not stepped out at its next pending open: focus leaving cancels it (review of #259, S1)", async () => {
    const action = vi.fn<OnOpenChange>();
    const control = { setOpen: (_: boolean) => {}, setPanel: (_: boolean) => {} };
    let resolve: () => void = () => {};
    function Harness() {
      const [open, setOpen] = useState(false);
      const [panel, setPanel] = useState(true);
      control.setOpen = setOpen;
      control.setPanel = setPanel;
      return (
        <>
          <button type="button" data-testid="opener">
            Open
          </button>
          <Drawer.Root open={open} onOpenChange={setOpen}>
            <Drawer.Popup data-testid="outer" keepMounted>
              <Drawer.Title>Site</Drawer.Title>
              <button type="button" data-testid="elsewhere">
                Elsewhere
              </button>
              <NavigationMenu.Root aria-label="Main">
                <NavigationMenu.List>
                  <NavigationMenu.Item
                    open={panel}
                    onOpenChange={(next) => setPanel(next)}
                    openChangeAction={async (next, details) => {
                      action(next, details);
                      if (next) await new Promise<void>((r) => (resolve = r));
                      setPanel(next);
                    }}
                  >
                    <NavigationMenu.Trigger data-testid="inner-trigger">
                      Products
                    </NavigationMenu.Trigger>
                    <NavigationMenu.Popup data-testid="inner">
                      <NavigationMenu.Link href="#a">A</NavigationMenu.Link>
                    </NavigationMenu.Popup>
                  </NavigationMenu.Item>
                </NavigationMenu.List>
              </NavigationMenu.Root>
            </Drawer.Popup>
          </Drawer.Root>
        </>
      );
    }
    render(<Harness />);
    screen.getByTestId("opener").focus();
    await act(async () => control.setOpen(true));
    await settle(() => expect(isShown(innerQuery())).toBe(true));
    await act(async () => control.setOpen(false));
    await settle(() => expect(isShown(outer())).toBe(false));
    await flushFor(20);
    // The consumer closes the panel in state while it is out (a route change).
    await act(async () => control.setPanel(false));
    await act(async () => control.setOpen(true));
    await settle(() => expect(isShown(outer())).toBe(true));
    await flushFor(20);
    expect(isShown(innerQuery())).toBe(false);
    // An open by the Trigger, still pending; then focus leaves the item.
    screen.getByTestId("inner-trigger").focus();
    await act(async () => screen.getByTestId("inner-trigger").click());
    await flushFor(20);
    expect(action).toHaveBeenCalledWith(true, expect.anything());
    await act(async () => screen.getByTestId("elsewhere").focus());
    await flushFor(20);
    expect(screen.getByTestId("inner-trigger")).not.toHaveAttribute("data-open");
    await act(async () => resolve());
    await flushFor(20);
    expect(action.mock.calls.map((call) => call[0])).toEqual([true, false]);
    expect(isShown(innerQuery())).toBe(false);
  });
});

describe("the platform's own hides stay facts of every popup they hide (#259)", () => {
  function nestedPopovers(onOuter: OnOpenChange, onInner: OnOpenChange) {
    render(
      <>
        <button type="button" data-testid="outside" style={{ margin: 200 }}>
          Outside
        </button>
        <Popover.Root defaultOpen onOpenChange={onOuter}>
          <Popover.Trigger data-testid="outer-trigger">Filters</Popover.Trigger>
          <Popover.Popup data-testid="outer" keepMounted>
            <Popover.Title>Filters</Popover.Title>
            <Popover.Root defaultOpen onOpenChange={onInner}>
              <Popover.Trigger data-testid="inner-trigger">Dates</Popover.Trigger>
              <Popover.Popup data-testid="inner">
                <Popover.Title>Dates</Popover.Title>
                <button type="button" data-testid="inner-button">
                  Apply
                </button>
              </Popover.Popup>
            </Popover.Root>
            <Popover.Close data-testid="outer-close">Done</Popover.Close>
          </Popover.Popup>
        </Popover.Root>
      </>,
    );
  }

  it("Escape reports the inner popover only", async () => {
    const onOuter = vi.fn<OnOpenChange>();
    const onInner = vi.fn<OnOpenChange>();
    nestedPopovers(onOuter, onInner);
    await settle(() => expect(isShown(innerQuery())).toBe(true));
    // A user activation first, so the two close watchers are not one group.
    await userEvent.click(screen.getByTestId("inner-button"));
    await userEvent.keyboard("{Escape}");
    await settle(() => expect(onInner).toHaveBeenCalledTimes(1));
    await flushFor(0);
    expect(onInner).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "dismiss" }));
    expect(onOuter).not.toHaveBeenCalled();
    expect(isShown(outer())).toBe(true);
  });

  it("a press outside both reports both, the inner first", async () => {
    const order: string[] = [];
    const onOuter = vi.fn<OnOpenChange>(() => order.push("outer"));
    const onInner = vi.fn<OnOpenChange>(() => order.push("inner"));
    nestedPopovers(onOuter, onInner);
    await settle(() => expect(isShown(innerQuery())).toBe(true));
    await userEvent.click(screen.getByTestId("outside"));
    await settle(() => expect(order).toEqual(["inner", "outer"]));
    expect(onInner).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "dismiss" }));
    expect(onOuter).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "dismiss" }));
  });

  it("the outer Close part pressed with the pointer: the inner is dismissed (light dismiss), then the outer closes on request", async () => {
    const onOuter = vi.fn<OnOpenChange>();
    const onInner = vi.fn<OnOpenChange>();
    nestedPopovers(onOuter, onInner);
    await settle(() => expect(isShown(innerQuery())).toBe(true));
    await userEvent.click(screen.getByTestId("outer-close"));
    await settle(() => expect(isShown(outer())).toBe(false));
    await flushFor(50);
    expect(onInner).toHaveBeenCalledTimes(1);
    expect(onInner).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "dismiss" }));
    // The outer's close was the Close part's request, not a fact.
    expect(onOuter).not.toHaveBeenCalled();
  });

  for (const nested of [NESTED.HoverCard!, NESTED.NonModalDialog!]) {
    const manual = nested === NESTED.HoverCard;
    it(`a ${manual ? "manual HoverCard" : "non-modal Dialog"} inside a Popover dismissed by a press outside: no call, back at the reopen`, async () => {
      const onInner = vi.fn<OnOpenChange>();
      const onOuter = vi.fn<OnOpenChange>();
      const inner = manual ? (
        <HoverCard.Root defaultOpen onOpenChange={onInner}>
          <HoverCard.Trigger
            href="#ada"
            data-testid="inner-trigger"
            onClick={(event) => event.preventDefault()}
          >
            @ada
          </HoverCard.Trigger>
          <HoverCard.Popup data-testid="inner">Ada Lovelace</HoverCard.Popup>
        </HoverCard.Root>
      ) : (
        nested.render(onInner)
      );
      const { setOpen } = setup(CONTAINERS[0]!, inner, {
        keepMounted: true,
        exit: "none",
        onOuter: (open) => onOuter(open, { reason: "" }),
      });
      await settle(() => expect(isShown(innerQuery())).toBe(true));
      await userEvent.click(screen.getByTestId("outside"));
      await settle(() => expect(isShown(outer())).toBe(false));
      await flushFor(50);
      expect(onOuter).toHaveBeenCalledWith(false, expect.anything());
      expect(isShown(innerQuery())).toBe(false);
      if (manual) {
        // The platform leaves a `manual` popover shown, but a HoverCard's own rule closes it on
        // a press outside it (hover-card.md 2.4): its fact, once. It does not come back.
        expect(onInner).toHaveBeenCalledTimes(1);
        expect(onInner).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "dismiss" }));
        return;
      }
      expect(onInner).not.toHaveBeenCalled();
      await setOpen(true);
      await settle(() => expect(isShown(innerQuery())).toBe(true));
      await flushFor(0);
      expect(onInner).not.toHaveBeenCalled();
    });
  }
});
