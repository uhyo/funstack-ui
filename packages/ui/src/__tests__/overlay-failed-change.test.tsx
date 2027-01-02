// A failed `openChangeAction` while another action is pending (conventions 2.5 rule 7): the change
// leaves the screen at once, so the next activation asks for the same change again. React holds the
// optimistic value until the other action has settled too.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AlertDialog } from "../alert-dialog/index.js";
import { Button } from "../button/index.js";
import { Combobox } from "../combobox/index.js";
import { DatePicker } from "../date-picker/index.js";
import { Dialog } from "../dialog/index.js";
import { Drawer } from "../drawer/index.js";
import { HoverCard } from "../hover-card/index.js";
import { Menu } from "../menu/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { NavigationMenu } from "../navigation-menu/index.js";
import { Popover } from "../popover/index.js";
import { deferred, ErrorWatch, errorProbe, expectReported, flushTasks } from "./helpers.js";
import type { Deferred } from "./helpers.js";
import { hasTemporal } from "./temporal.js";

interface OpenProps {
  readonly open?: boolean;
  readonly defaultOpen?: boolean;
  readonly openChangeAction: (
    next: boolean,
    details: { readonly reject: () => void },
  ) => Promise<void> | void;
}

interface Overlay {
  readonly name: string;
  readonly ui: (props: OpenProps) => ReactNode;
  /** Asks for an open. Default: a click on `trigger`. */
  readonly open?: () => void;
  /** Asks for a close. Default: a click on `close`. `null`: every close is a fact (3.9.2). */
  readonly close?: (() => void) | null;
}

const part = (id: string): HTMLElement => screen.getByTestId(id);
const click = (id: string) => (): void => void fireEvent.click(part(id));

const overlays: readonly Overlay[] = [
  ...(hasTemporal
    ? [
        {
          name: "DatePicker",
          ui: (props) => (
            <DatePicker.Root locale="en-US" {...props}>
              <DatePicker.Input aria-label="P" />
              <DatePicker.Trigger data-testid="trigger">Open</DatePicker.Trigger>
              <DatePicker.Popup aria-label="P" data-testid="popup" />
            </DatePicker.Root>
          ),
          close: click("trigger"),
        } satisfies Overlay,
      ]
    : []),
  {
    name: "Dialog",
    ui: (props) => (
      <Dialog.Root {...props}>
        <Dialog.Trigger data-testid="trigger">Open</Dialog.Trigger>
        <Dialog.Popup aria-label="P" data-testid="popup">
          <Dialog.Close data-testid="close">Close</Dialog.Close>
        </Dialog.Popup>
      </Dialog.Root>
    ),
  },
  {
    name: "AlertDialog",
    ui: (props) => (
      <AlertDialog.Root {...props}>
        <AlertDialog.Trigger data-testid="trigger">Open</AlertDialog.Trigger>
        <AlertDialog.Popup data-testid="popup">
          <AlertDialog.Title>Delete?</AlertDialog.Title>
          <AlertDialog.Description>It is gone then.</AlertDialog.Description>
          <AlertDialog.Cancel data-testid="close">Cancel</AlertDialog.Cancel>
        </AlertDialog.Popup>
      </AlertDialog.Root>
    ),
  },
  {
    name: "Drawer",
    ui: (props) => (
      <Drawer.Root {...props}>
        <Drawer.Trigger data-testid="trigger">Open</Drawer.Trigger>
        <Drawer.Popup aria-label="P" data-testid="popup">
          <Drawer.Close data-testid="close">Close</Drawer.Close>
        </Drawer.Popup>
      </Drawer.Root>
    ),
  },
  {
    name: "Popover",
    ui: (props) => (
      <Popover.Root {...props}>
        <Popover.Trigger data-testid="trigger">Open</Popover.Trigger>
        <Popover.Popup aria-label="P" data-testid="popup">
          <Popover.Close data-testid="close">Close</Popover.Close>
        </Popover.Popup>
      </Popover.Root>
    ),
  },
  {
    name: "Menu",
    ui: (props) => (
      <Menu.Root {...props}>
        <Menu.Trigger data-testid="trigger">Open</Menu.Trigger>
        <Menu.Popup data-testid="popup">
          <Menu.Item data-testid="close">Go</Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    ),
  },
  {
    name: "a submenu",
    ui: (props) => (
      <Menu.Root defaultOpen>
        <Menu.Trigger>Menu</Menu.Trigger>
        <Menu.Popup>
          <Menu.Root {...props}>
            <Menu.SubmenuTrigger data-testid="trigger">More</Menu.SubmenuTrigger>
            <Menu.Popup data-testid="popup">
              <Menu.Item data-testid="close">Go</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        </Menu.Popup>
      </Menu.Root>
    ),
    close: () => {
      part("close").focus();
      fireEvent.keyDown(part("close"), { key: "ArrowLeft" });
    },
  },
  {
    name: "Combobox",
    ui: (props) => (
      <Combobox.Root defaultValue={null} {...props}>
        <Combobox.Input aria-label="Fruit" />
        <Combobox.Trigger data-testid="trigger">Open</Combobox.Trigger>
        <Combobox.Popup data-testid="popup">
          <Combobox.List aria-label="Fruit">
            <Combobox.Option value="a">A</Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    ),
    close: click("trigger"),
  },
  {
    name: "MultiSelect",
    ui: (props) => (
      <MultiSelect.Root {...props}>
        <MultiSelect.Trigger aria-label="Fruit" data-testid="trigger">
          <MultiSelect.Value placeholder="Choose" />
        </MultiSelect.Trigger>
        <MultiSelect.Popup data-testid="popup">
          <MultiSelect.List aria-label="Fruit">
            <MultiSelect.Option value="a">A</MultiSelect.Option>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    ),
    close: click("trigger"),
  },
  {
    name: "NavigationMenu.Item",
    ui: (props) => (
      <NavigationMenu.Root aria-label="Site">
        <NavigationMenu.List>
          <NavigationMenu.Item {...props}>
            <NavigationMenu.Trigger data-testid="trigger">Docs</NavigationMenu.Trigger>
            <NavigationMenu.Popup data-testid="popup">Panel</NavigationMenu.Popup>
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu.Root>
    ),
    close: click("trigger"),
  },
  {
    name: "HoverCard",
    ui: (props) => (
      <HoverCard.Root delay={0} closeDelay={0} {...props}>
        <HoverCard.Trigger href="#a" data-testid="trigger">
          Ada
        </HoverCard.Trigger>
        <HoverCard.Popup data-testid="popup">Card</HoverCard.Popup>
      </HoverCard.Root>
    ),
    open: () => {
      part("trigger").blur();
      part("trigger").focus();
    },
    close: null,
  },
];

const looksOpen = (): boolean => part("trigger").hasAttribute("data-open");
const isShown = (): boolean => {
  const popup = screen.queryByTestId("popup");
  return popup !== null && (popup.matches(":popover-open") || popup.matches("dialog[open]"));
};

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => {});
});

const offline = new Error("offline");
const FAILURES = {
  "a rejection": (answer: Deferred<void>) => answer.reject(offline),
  "details.reject()": (answer: Deferred<void>) => answer.resolve(),
} as const;

/** Renders `overlay` next to a Button whose action stays pending. */
async function setup(
  overlay: Overlay,
  mode: "controlled" | "uncontrolled",
  initial: boolean,
  failure: keyof typeof FAILURES,
) {
  const other = deferred();
  const probe = errorProbe();
  const calls: boolean[] = [];
  const answers: Deferred<void>[] = [];
  function App(): ReactNode {
    const [open, setOpen] = useState(initial);
    return (
      <ErrorWatch probe={probe}>
        <Button action={() => other.promise}>Other</Button>
        {overlay.ui({
          ...(mode === "controlled" ? { open } : { defaultOpen: initial }),
          openChangeAction: async (next, details) => {
            calls.push(next);
            const answer = deferred();
            answers.push(answer);
            await answer.promise;
            // The first call fails, the next one succeeds.
            if (answers.length === 1) details.reject();
            else setOpen(next);
          },
        })}
      </ErrorWatch>
    );
  }
  render(<App />);
  await flushTasks(3);
  await act(async () => void fireEvent.click(screen.getByText("Other")));
  const ask = async (next: boolean): Promise<void> => {
    await act(async () =>
      (next ? (overlay.open ?? click("trigger")) : (overlay.close ?? click("close")))(),
    );
    await flushTasks(3);
  };
  return {
    calls,
    ask,
    fail: async () => {
      await act(async () => FAILURES[failure](answers[0]!));
      await flushTasks(3);
      expectReported(probe, ...(failure === "a rejection" ? [offline] : []));
    },
    succeed: async () => {
      await act(async () => answers.at(-1)!.resolve());
      await flushTasks(3);
    },
    endOther: async () => {
      await act(async () => other.resolve());
      await flushTasks(3);
    },
  };
}

describe.each(overlays)("$name: a failed change while another action is pending", (overlay) => {
  describe.each(["controlled", "uncontrolled"] as const)("%s", (mode) => {
    describe.each(Object.keys(FAILURES) as (keyof typeof FAILURES)[])("%s", (failure) => {
      it.each(overlay.close === null ? [true] : [true, false])(
        "openChangeAction(%s) is undone at once and asked again",
        async (next) => {
          const { calls, ask, fail, succeed, endOther } = await setup(
            overlay,
            mode,
            !next,
            failure,
          );
          expect(isShown()).toBe(!next);
          await ask(next);
          expect(calls).toEqual([next]);
          expect(looksOpen()).toBe(next);
          await fail();
          expect(looksOpen()).toBe(!next);
          expect(isShown()).toBe(!next);
          await ask(next);
          expect(calls).toEqual([next, next]);
          expect(looksOpen()).toBe(next);
          await succeed();
          await endOther();
          expect(looksOpen()).toBe(next);
          expect(isShown()).toBe(next);
          expect(calls).toEqual([next, next]);
        },
      );
    });
  });
});
