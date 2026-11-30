// #206, testing.md 10.1 "Not held" (browser half), and the dogfood run 7 scenario
// (memo/product-owner/dogfood-7-friction.md finding 1): while an awaited save is pending
// elsewhere, an uncontrolled owner with no action prop shows its content at once (the urgent
// path of conventions 2.3), and its view transition carries the dispatch's types on the deferred
// commit (conventions 5.1, internal-hooks.md 3.4, "The companion transition").
//
// The rows run outside React's act environment: the deferred render, the companion transition
// and the view transition all land on their own schedule, which is what is measured.
import { render, screen } from "@testing-library/react";
import { useState, useTransition } from "react";
import type { ReactNode } from "react";
import { userEvent } from "vitest/browser";
import { describe, expect, it } from "vitest";
import { Accordion } from "../accordion/index.js";
import { AlertDialog } from "../alert-dialog/index.js";
import { Button } from "../button/index.js";
import { Collapsible } from "../collapsible/index.js";
import { Combobox } from "../combobox/index.js";
import { Dialog } from "../dialog/index.js";
import { Drawer } from "../drawer/index.js";
import { HoverCard } from "../hover-card/index.js";
import { Menu } from "../menu/index.js";
import { Menubar } from "../menubar/index.js";
import { MultiSelect } from "../multi-select/index.js";
import { NavigationMenu } from "../navigation-menu/index.js";
import { Popover } from "../popover/index.js";
import { Tabs } from "../tabs/index.js";
import { leaveActEnvironment, sleep, spyViewTransitions } from "./browser-helpers.js";
import { deferred } from "./helpers.js";
import type { Deferred } from "./helpers.js";

const $ = (testId: string) => screen.queryByTestId(testId);
const popoverOpen = (testId: string) => $(testId)?.matches(":popover-open") ?? false;
const dialogOpen = (testId: string) => ($(testId) as HTMLDialogElement | null)?.open ?? false;

/** Polls `check` once per frame; the time it first passed, or `null` after `timeout` ms. */
async function shownWithin(check: () => boolean, timeout: number): Promise<number | null> {
  const start = performance.now();
  while (performance.now() - start < timeout) {
    if (check()) return performance.now() - start;
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
  return null;
}

describe("dogfood run 7: an unrelated popup opens while a 1.5 s save is pending (#206)", () => {
  const SAVE_MS = 1500;

  function Scene() {
    const [text, setText] = useState("");
    return (
      <div>
        <Button data-testid="save" action={() => sleep(SAVE_MS)}>
          Save
        </Button>
        <Combobox.Root inputValue={text} onInputValueChange={setText}>
          <Combobox.Input data-testid="combo-input" aria-label="Command" />
          <Combobox.Popup data-testid="combo-popup">
            <Combobox.List>
              {({ query }) =>
                ["alpha", "beta"]
                  .filter((s) => s.includes(query))
                  .map((s) => (
                    <Combobox.Option key={s} value={s}>
                      {s}
                    </Combobox.Option>
                  ))
              }
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Root>
        <Collapsible.Root defaultOpen={false} data-testid="col">
          <Collapsible.Trigger data-testid="col-trigger">More</Collapsible.Trigger>
          <Collapsible.Panel>
            <span data-testid="col-content">More content</span>
          </Collapsible.Panel>
        </Collapsible.Root>
        <NavigationMenu.Root aria-label="Site">
          <NavigationMenu.List>
            <NavigationMenu.Item defaultOpen={false}>
              <NavigationMenu.Trigger data-testid="nav-trigger">Docs</NavigationMenu.Trigger>
              <NavigationMenu.Popup data-testid="nav-popup">
                <NavigationMenu.Link href="#guide">Guide</NavigationMenu.Link>
              </NavigationMenu.Popup>
            </NavigationMenu.Item>
          </NavigationMenu.List>
        </NavigationMenu.Root>
        <Menubar aria-label="App">
          <Menu.Root>
            <Menu.Trigger data-testid="bar-trigger">File</Menu.Trigger>
            <Menu.Popup data-testid="bar-popup">
              <Menu.Item>New</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        </Menubar>
      </div>
    );
  }

  const victims: Record<string, { open: () => Promise<void> | void; shown: () => boolean }> = {
    "Combobox listbox": {
      open: async () => {
        $("combo-input")!.focus();
        await userEvent.keyboard("a");
      },
      shown: () => popoverOpen("combo-popup"),
    },
    Collapsible: {
      open: () => $("col-trigger")!.click(),
      shown: () => $("col-content")?.checkVisibility() ?? false,
    },
    "NavigationMenu panel": {
      open: () => $("nav-trigger")!.click(),
      shown: () => popoverOpen("nav-popup"),
    },
    "Menubar menu": {
      open: () => $("bar-trigger")!.click(),
      shown: () => popoverOpen("bar-popup"),
    },
  };

  for (const [name, victim] of Object.entries(victims))
    it(`${name}: shown while the save is still pending`, async () => {
      leaveActEnvironment();
      const view = render(<Scene />);
      await sleep(50);
      $("save")!.click();
      await sleep(100);
      expect($("save")).toHaveAttribute("data-pending");
      await victim.open();
      // Before this change the popup came about 1.4 s later, when the save settled.
      const after = await shownWithin(victim.shown, SAVE_MS + 1000);
      const savePending = $("save")!.hasAttribute("data-pending");
      expect(after).not.toBeNull();
      expect(savePending).toBe(true);
      // Leave nothing pending for the next row: React's entangled lane is module-wide.
      await shownWithin(() => !$("save")!.hasAttribute("data-pending"), SAVE_MS + 1000);
      view.unmount();
    });
});

/** An unrelated async action (the app's own `useTransition`), pending until `work` settles. */
function Unrelated({ work }: { work: Deferred<void> }) {
  const [busy, start] = useTransition();
  return (
    <button
      type="button"
      data-testid="unrelated"
      data-busy={busy ? "" : undefined}
      onClick={() => start(() => work.promise)}
    >
      Unrelated
    </button>
  );
}

interface Scene {
  /** Renders the owner, uncontrolled with no action prop; `transition` on its content part. */
  readonly render: (transition: string | undefined) => ReactNode;
  readonly open: () => Promise<void> | void;
  readonly shown: () => boolean;
  /** The public types of the open (the instance type is checked separately). */
  readonly types: readonly string[];
  /** Runs before the row unmounts. */
  readonly cleanup?: () => Promise<void>;
}

const scenes: Record<string, Scene> = {
  "Tabs.Panel": {
    render: (transition) => (
      <Tabs.Root defaultValue="a">
        <Tabs.List>
          <Tabs.Tab value="a">A</Tabs.Tab>
          <Tabs.Tab value="b" data-testid="open">
            B
          </Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="a" transition={transition}>
          a
        </Tabs.Panel>
        <Tabs.Panel value="b" transition={transition}>
          <span data-testid="content">b</span>
        </Tabs.Panel>
      </Tabs.Root>
    ),
    open: () => $("open")!.click(),
    shown: () => $("content") !== null,
    types: ["fsui-tabs", "fsui-tabs-next"],
  },
  "Accordion.Panel": {
    render: (transition) => (
      <Accordion.Root defaultValue={[]}>
        <Accordion.Item value="a">
          <Accordion.Trigger data-testid="open">A</Accordion.Trigger>
          <Accordion.Panel transition={transition}>
            <span data-testid="content">Alpha</span>
          </Accordion.Panel>
        </Accordion.Item>
      </Accordion.Root>
    ),
    open: () => $("open")!.click(),
    shown: () => $("content")?.checkVisibility() ?? false,
    types: ["fsui-accordion", "fsui-accordion-open"],
  },
  "Collapsible.Panel": {
    render: (transition) => (
      <Collapsible.Root defaultOpen={false}>
        <Collapsible.Trigger data-testid="open">More</Collapsible.Trigger>
        <Collapsible.Panel transition={transition}>
          <span data-testid="content">More content</span>
        </Collapsible.Panel>
      </Collapsible.Root>
    ),
    open: () => $("open")!.click(),
    shown: () => $("content")?.checkVisibility() ?? false,
    types: ["fsui-collapsible", "fsui-collapsible-open"],
  },
  "Popover.Popup": {
    render: (transition) => (
      <Popover.Root defaultOpen={false}>
        <Popover.Trigger data-testid="open">Filters</Popover.Trigger>
        <Popover.Popup data-testid="popup" transition={transition}>
          Filters
        </Popover.Popup>
      </Popover.Root>
    ),
    open: () => $("open")!.click(),
    shown: () => popoverOpen("popup"),
    types: ["fsui-popover", "fsui-popover-open"],
  },
  "Dialog.Popup": {
    render: (transition) => (
      <Dialog.Root defaultOpen={false}>
        <Dialog.Trigger data-testid="open">Edit</Dialog.Trigger>
        <Dialog.Popup data-testid="popup" transition={transition}>
          <Dialog.Title>Edit</Dialog.Title>
        </Dialog.Popup>
      </Dialog.Root>
    ),
    open: () => $("open")!.click(),
    shown: () => dialogOpen("popup"),
    types: ["fsui-dialog", "fsui-dialog-open"],
  },
  "AlertDialog.Popup": {
    render: (transition) => (
      <AlertDialog.Root defaultOpen={false}>
        <AlertDialog.Trigger data-testid="open">Delete</AlertDialog.Trigger>
        <AlertDialog.Popup data-testid="popup" transition={transition}>
          <AlertDialog.Title>Delete?</AlertDialog.Title>
          <AlertDialog.Description>Gone for good.</AlertDialog.Description>
          <AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
          <AlertDialog.Action>Delete</AlertDialog.Action>
        </AlertDialog.Popup>
      </AlertDialog.Root>
    ),
    open: () => $("open")!.click(),
    shown: () => dialogOpen("popup"),
    // AlertDialog is a Dialog (alert-dialog.md): the same kinds.
    types: ["fsui-dialog", "fsui-dialog-open"],
  },
  "Drawer.Popup": {
    render: (transition) => (
      <Drawer.Root defaultOpen={false}>
        <Drawer.Trigger data-testid="open">Cart</Drawer.Trigger>
        <Drawer.Popup data-testid="popup" transition={transition}>
          <Drawer.Title>Cart</Drawer.Title>
          <Drawer.Close>Close</Drawer.Close>
        </Drawer.Popup>
      </Drawer.Root>
    ),
    open: () => $("open")!.click(),
    shown: () => dialogOpen("popup"),
    types: ["fsui-drawer", "fsui-drawer-open"],
  },
  "Menu.Popup": {
    render: (transition) => (
      <Menu.Root>
        <Menu.Trigger data-testid="open">File</Menu.Trigger>
        <Menu.Popup data-testid="popup" transition={transition}>
          <Menu.Item>New</Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    ),
    open: () => $("open")!.click(),
    shown: () => popoverOpen("popup"),
    types: ["fsui-menu", "fsui-menu-open"],
  },
  "Combobox.Popup": {
    render: (transition) => (
      <Combobox.Root>
        <Combobox.Input data-testid="open" aria-label="Fruit" />
        <Combobox.Popup data-testid="popup" transition={transition}>
          <Combobox.List>
            <Combobox.Option value="apple">apple</Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    ),
    open: async () => {
      $("open")!.focus();
      await userEvent.keyboard("a");
    },
    shown: () => popoverOpen("popup"),
    types: ["fsui-combobox", "fsui-combobox-open"],
  },
  "MultiSelect.Popup": {
    render: (transition) => (
      <MultiSelect.Root name="toppings">
        <MultiSelect.Label>Toppings</MultiSelect.Label>
        <MultiSelect.Trigger data-testid="open">
          <MultiSelect.Value placeholder="Choose" />
        </MultiSelect.Trigger>
        <MultiSelect.Popup data-testid="popup" transition={transition}>
          <MultiSelect.List>
            <MultiSelect.Option value="cheese">Cheese</MultiSelect.Option>
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    ),
    open: () => $("open")!.click(),
    shown: () => popoverOpen("popup"),
    types: ["fsui-multi-select", "fsui-multi-select-open"],
  },
  "HoverCard.Popup": {
    render: (transition) => (
      <HoverCard.Root delay={0}>
        <HoverCard.Trigger
          data-testid="open"
          href="#ada"
          onClick={(event) => event.preventDefault()}
          style={{ display: "inline-block", width: 100, height: 24 }}
        >
          @ada
        </HoverCard.Trigger>
        <HoverCard.Popup data-testid="popup" transition={transition}>
          Ada Lovelace
        </HoverCard.Popup>
      </HoverCard.Root>
    ),
    open: () => userEvent.hover($("open")!),
    // A card mounted under the pointer the row left on its Trigger opens at once: move it away.
    cleanup: () => userEvent.unhover($("open")!),
    shown: () => popoverOpen("popup"),
    types: ["fsui-hover-card", "fsui-hover-card-open"],
  },
  "NavigationMenu.Popup": {
    render: (transition) => (
      <NavigationMenu.Root aria-label="Site">
        <NavigationMenu.List>
          <NavigationMenu.Item defaultOpen={false}>
            <NavigationMenu.Trigger data-testid="open">Docs</NavigationMenu.Trigger>
            <NavigationMenu.Popup data-testid="popup" transition={transition}>
              <NavigationMenu.Link href="#guide">Guide</NavigationMenu.Link>
            </NavigationMenu.Popup>
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu.Root>
    ),
    open: () => $("open")!.click(),
    shown: () => popoverOpen("popup"),
    types: ["fsui-navigation-menu", "fsui-navigation-menu-open"],
  },
};

/** The `types` of a `startViewTransition` call, or `null` for a callback-only call. */
function typesOf(arg: unknown): string[] | null {
  if (typeof arg !== "object" || arg === null || !("types" in arg)) return null;
  const types = (arg as { types?: Iterable<string> }).types;
  return types ? [...types] : null;
}

describe("not held: the urgent path's view transition (#206, testing.md 10.1)", () => {
  for (const [name, scene] of Object.entries(scenes))
    for (const busy of [false, true])
      describe(`${name}${busy ? ", an unrelated action pending" : ""}`, () => {
        it("one view transition with the dispatch's types and the instance type; none when the unrelated action ends", async () => {
          leaveActEnvironment();
          const work = deferred();
          const view = render(
            <>
              <Unrelated work={work} />
              {scene.render("fade")}
            </>,
          );
          await sleep(50);
          if (busy) $("unrelated")!.click();
          await sleep(20);
          const calls: (string[] | null)[] = [];
          const spy = spyViewTransitions((arg) => calls.push(typesOf(arg)));
          await scene.open();
          expect(await shownWithin(scene.shown, 1500)).not.toBeNull();
          if (busy) expect($("unrelated")).toHaveAttribute("data-busy");
          await sleep(300);
          expect(calls).toHaveLength(1);
          const types = calls[0] ?? [];
          for (const type of scene.types) expect(types).toContain(type);
          expect(types.filter((type) => type.startsWith("fsui-i-"))).toHaveLength(1);
          const before = calls.length;
          work.resolve();
          await sleep(300);
          expect($("unrelated")).not.toHaveAttribute("data-busy");
          expect(calls.slice(before)).toEqual([]);
          spy.restore();
          await scene.cleanup?.();
          view.unmount();
        });

        it("no view transition with `transition` absent", async () => {
          leaveActEnvironment();
          const work = deferred();
          const view = render(
            <>
              <Unrelated work={work} />
              {scene.render(undefined)}
            </>,
          );
          await sleep(50);
          if (busy) $("unrelated")!.click();
          await sleep(20);
          const spy = spyViewTransitions();
          await scene.open();
          expect(await shownWithin(scene.shown, 1500)).not.toBeNull();
          work.resolve();
          await sleep(300);
          expect(spy.calls()).toBe(0);
          spy.restore();
          await scene.cleanup?.();
          view.unmount();
        });
      });
});
