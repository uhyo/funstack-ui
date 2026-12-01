// #259: a popup in JS-free mode has no state but the DOM. Inside a layer, a panel or a boundary
// that hides, it is hidden with it (`hidePopover()` / `close()`), which closes it: the Trigger
// loses `data-open` and it is not shown again when its surroundings come back (popover.md 2.5,
// "A Popup in JS-free mode"). Before #259 it stayed in the top layer, not rendered, taking the
// next Escape (a modal dialog keeping the page inert). Menu has no JS-free mode; NavigationMenu's
// panel stands in for a menu-like popup.
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { flushFor, settle } from "../../__tests__/browser-helpers.js";
import { Collapsible } from "../../collapsible/index.js";
import { Dialog } from "../../dialog/index.js";
import { NavigationMenu } from "../../navigation-menu/index.js";
import { Popover } from "../../popover/index.js";
import { Tabs } from "../../tabs/index.js";

const byId = (id: string) => screen.getByTestId(id);

/** In the top layer: a dialog's `open`, a popover's `:popover-open`. */
function isShown(element: HTMLElement): boolean {
  if (element instanceof HTMLDialogElement && !element.hasAttribute("popover")) return element.open;
  return element.matches(":popover-open");
}

interface JsFreeCase {
  readonly name: string;
  readonly render: () => ReactNode;
}

const JS_FREE: readonly JsFreeCase[] = [
  {
    name: "Popover",
    render: () => (
      <Popover.Root>
        <Popover.Trigger data-testid="inner-trigger">Dates</Popover.Trigger>
        <Popover.Popup data-testid="inner">
          <Popover.Title>Dates</Popover.Title>
        </Popover.Popup>
      </Popover.Root>
    ),
  },
  {
    name: "NavigationMenu panel",
    render: () => (
      <NavigationMenu.Root aria-label="Main">
        <NavigationMenu.List>
          <NavigationMenu.Item>
            <NavigationMenu.Trigger data-testid="inner-trigger">Products</NavigationMenu.Trigger>
            <NavigationMenu.Popup data-testid="inner">
              <NavigationMenu.Link href="#analytics">Analytics</NavigationMenu.Link>
            </NavigationMenu.Popup>
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu.Root>
    ),
  },
  ...[false, true].map((modal): JsFreeCase => ({
    name: modal ? "modal Dialog" : "non-modal Dialog",
    render: () => (
      <Dialog.Root modal={modal}>
        <Dialog.Trigger data-testid="inner-trigger">Details</Dialog.Trigger>
        <Dialog.Popup data-testid="inner">
          <Dialog.Title>Details</Dialog.Title>
        </Dialog.Popup>
      </Dialog.Root>
    ),
  })),
];

interface Surroundings {
  readonly name: string;
  readonly render: (inner: ReactNode) => ReactNode;
  readonly hide: () => Promise<void>;
  readonly show: () => Promise<void>;
}

const control = { set: (_open: boolean) => {} };
const setTo = (open: boolean) => async () => {
  await act(async () => control.set(open));
};

function KeptDialog({ inner }: { inner: ReactNode }) {
  const [open, setOpen] = useState(true);
  control.set = setOpen;
  return (
    <Dialog.Root open={open} modal={false} onOpenChange={setOpen}>
      <Dialog.Popup data-testid="outer" keepMounted>
        <Dialog.Title>Settings</Dialog.Title>
        {inner}
      </Dialog.Popup>
    </Dialog.Root>
  );
}

function KeptTabs({ inner }: { inner: ReactNode }) {
  const [value, setValue] = useState("a");
  control.set = (open) => setValue(open ? "a" : "b");
  return (
    <Tabs.Root value={value} valueChangeAction={setValue}>
      <Tabs.List>
        <Tabs.Tab value="a">A</Tabs.Tab>
        <Tabs.Tab value="b">B</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="a" keepMounted>
        {inner}
      </Tabs.Panel>
      <Tabs.Panel value="b" keepMounted>
        B
      </Tabs.Panel>
    </Tabs.Root>
  );
}

const SURROUNDINGS: readonly Surroundings[] = [
  {
    name: "a keepMounted Dialog that closes",
    render: (inner) => <KeptDialog inner={inner} />,
    hide: setTo(false),
    show: setTo(true),
  },
  {
    name: "a kept Tabs panel switched away",
    render: (inner) => <KeptTabs inner={inner} />,
    hide: setTo(false),
    show: setTo(true),
  },
  {
    name: "a Collapsible that closes",
    render: (inner) => (
      <Collapsible.Root defaultOpen>
        <Collapsible.Trigger data-testid="panel-trigger">More</Collapsible.Trigger>
        <Collapsible.Panel>{inner}</Collapsible.Panel>
      </Collapsible.Root>
    ),
    hide: async () => {
      await act(async () => byId("panel-trigger").click());
    },
    show: async () => {
      await act(async () => byId("panel-trigger").click());
    },
  },
];

for (const surroundings of SURROUNDINGS) {
  describe(`a JS-free popup open inside ${surroundings.name} (#259)`, () => {
    for (const jsFree of JS_FREE) {
      it(`${jsFree.name}: closed with it, and not shown again`, async () => {
        render(<>{surroundings.render(jsFree.render())}</>);
        await userEvent.click(byId("inner-trigger"));
        await settle(() => expect(isShown(byId("inner"))).toBe(true));
        expect(byId("inner-trigger")).toHaveAttribute("data-open");
        await surroundings.hide();
        await flushFor(50);
        expect(isShown(byId("inner"))).toBe(false);
        expect(document.querySelector(":modal")).toBeNull();
        await surroundings.show();
        await flushFor(50);
        expect(isShown(byId("inner"))).toBe(false);
        expect(byId("inner-trigger")).not.toHaveAttribute("data-open");
      });
    }
  });
}
