// Conventions 3.9.4: a popup that its parent keeps open comes back after a dismissal without taking
// focus from where the user is by then, and neither does a popup inside it. Focus goes back in only
// if it was in there and has not moved to another element since. Real pointer and keys, outside
// React's act environment; idle, and with a save pending, which delays the return.
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { userEvent } from "vitest/browser";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  leaveActEnvironment,
  onCleanup,
  quietPeriod,
  sleep,
} from "../../__tests__/browser-helpers.js";
import { Button } from "../../button/index.js";
import { Dialog } from "../../dialog/index.js";
import { Menu } from "../../menu/index.js";
import { Popover } from "../../popover/index.js";

const byId = (id: string) => screen.getByTestId(id);
const isShown = (id: string) =>
  screen.queryByTestId(id)?.matches(":popover-open, dialog[open]") ?? false;

type Refusing =
  | { readonly open: true; readonly openChangeAction: () => void }
  | { readonly open: true; readonly onOpenChange: () => void };
const refusing: Record<string, Refusing> = {
  openChangeAction: { open: true, openChangeAction: () => {} },
  onOpenChange: { open: true, onOpenChange: () => {} },
};

const field = <input data-testid="field" aria-label="Name" />;
/** The outer popup with a field of its own first, which an initial focus would take. */
const stacks: Record<string, (root: Refusing) => ReactNode> = {
  "Popover > non-modal Dialog": (root) => (
    <Popover.Root {...root}>
      <Popover.Popup data-testid="outer" aria-label="Filters">
        <input aria-label="First" />
        <Dialog.Root defaultOpen modal={false}>
          <Dialog.Popup data-testid="inner" aria-label="Details">
            <input aria-label="Second" />
            {field}
          </Dialog.Popup>
        </Dialog.Root>
      </Popover.Popup>
    </Popover.Root>
  ),
  "Popover > Popover": (root) => (
    <Popover.Root {...root}>
      <Popover.Popup data-testid="outer" aria-label="Filters">
        <input aria-label="First" />
        <Popover.Root {...root}>
          <Popover.Popup data-testid="inner" aria-label="Dates">
            <input aria-label="Second" />
            {field}
          </Popover.Popup>
        </Popover.Root>
      </Popover.Popup>
    </Popover.Root>
  ),
  "non-modal Dialog > Popover": (root) => (
    <Dialog.Root {...root} modal={false}>
      <Dialog.Popup data-testid="outer" aria-label="Edit" lightDismiss>
        <input aria-label="First" />
        <Popover.Root {...root}>
          <Popover.Popup data-testid="inner" aria-label="Dates">
            <input aria-label="Second" />
            {field}
          </Popover.Popup>
        </Popover.Root>
      </Dialog.Popup>
    </Dialog.Root>
  ),
  "Menu > submenu": (root) => (
    <Menu.Root {...root}>
      <Menu.Trigger>Actions</Menu.Trigger>
      <Menu.Popup data-testid="outer">
        <Menu.Item>Rename</Menu.Item>
        <Menu.Root {...root}>
          <Menu.SubmenuTrigger>Move to</Menu.SubmenuTrigger>
          <Menu.Popup data-testid="inner">
            <Menu.Item>Inbox</Menu.Item>
            <Menu.Item data-testid="field">Archive</Menu.Item>
          </Menu.Popup>
        </Menu.Root>
      </Menu.Popup>
    </Menu.Root>
  ),
};

let endSave = () => {};

async function openStack(stack: string, root: Refusing): Promise<void> {
  onCleanup(() => endSave());
  render(
    <>
      <Button data-testid="save" action={() => new Promise<void>((resolve) => (endSave = resolve))}>
        Save
      </Button>
      {stacks[stack]!(root)}
      <input
        data-testid="outside"
        aria-label="Search"
        style={{ position: "fixed", left: 0, bottom: 0 }}
      />
      <div
        data-testid="empty"
        style={{ position: "fixed", right: 0, bottom: 0, width: 40, height: 40 }}
      />
    </>,
  );
  await expect.poll(() => isShown("outer") && isShown("inner")).toBe(true);
  await sleep(50);
  byId("field").focus();
  expect(byId("field")).toHaveFocus();
}

beforeEach(() => {
  leaveActEnvironment();
  vi.spyOn(console, "info").mockImplementation(() => {});
});

describe("a popup that comes back after a refused dismissal (3.9.4)", () => {
  for (const stack of Object.keys(stacks))
    for (const prop of Object.keys(refusing))
      for (const during of ["idle", "a save"] as const) {
        const start = async () => {
          await openStack(stack, refusing[prop]!);
          if (during === "a save") {
            // Not a press: nothing is dismissed by it.
            byId("save").click();
            await expect.poll(() => byId("save").hasAttribute("data-pending")).toBe(true);
          }
        };
        const back = async () => {
          endSave();
          await expect.poll(() => isShown("outer") && isShown("inner")).toBe(true);
          await quietPeriod(60, "a late focus move");
        };

        it(`${stack}, ${prop}, ${during}: the user types in a field outside, and goes on typing there`, async () => {
          await start();
          const outside = byId("outside") as HTMLInputElement;
          await userEvent.click(outside);
          await userEvent.keyboard("ab");
          await back();
          await userEvent.keyboard("cd");
          expect(outside).toHaveFocus();
          expect(outside.value).toBe("abcd");
        });

        it(`${stack}, ${prop}, ${during}: a press on the empty page, focus goes back to where it was`, async () => {
          await start();
          await userEvent.click(byId("empty"));
          await back();
          expect(byId("field")).toHaveFocus();
        });
      }

  it("a field outside that lost focus again is where the user went: focus stays on the page", async () => {
    await openStack("Popover > non-modal Dialog", refusing.onOpenChange!);
    byId("save").click();
    await expect.poll(() => byId("save").hasAttribute("data-pending")).toBe(true);
    await userEvent.click(byId("outside"));
    await userEvent.click(byId("empty"));
    endSave();
    await expect.poll(() => isShown("outer") && isShown("inner")).toBe(true);
    await quietPeriod(60, "a late focus move");
    expect(document.body).toHaveFocus();
  });

  it("a modal Dialog takes focus, and a non-modal one inside it does not take it from there", async () => {
    render(
      <Dialog.Root {...refusing.onOpenChange!}>
        <Dialog.Popup data-testid="outer" aria-label="Edit">
          <input data-testid="first" aria-label="First" />
          <Dialog.Root defaultOpen modal={false}>
            <Dialog.Popup data-testid="inner" aria-label="Dates">
              {field}
            </Dialog.Popup>
          </Dialog.Root>
        </Dialog.Popup>
      </Dialog.Root>,
    );
    await expect.poll(() => isShown("outer") && isShown("inner")).toBe(true);
    byId("first").focus();
    const closed = vi.fn();
    byId("outer").addEventListener("close", closed);
    (byId("outer") as HTMLDialogElement).close();
    await expect.poll(() => closed.mock.calls.length).toBe(1);
    await expect.poll(() => isShown("outer") && isShown("inner")).toBe(true);
    await quietPeriod(60, "a late focus move");
    expect(byId("first")).toHaveFocus();
  });
});
