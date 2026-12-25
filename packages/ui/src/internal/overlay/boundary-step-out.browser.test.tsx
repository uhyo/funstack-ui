// #259: an `<Activity>` or Suspense boundary that hides content already shown (a `keepMounted`
// Tabs.Panel switched away, a fallback shown again, the consumer's own boundary) takes a library
// popup open inside it out of the top layer, open in state and reported to nobody, and shows it
// again when it comes back, without moving focus (a modal Dialog takes focus). The Popup notices
// by itself: its layout effects are cleaned up and stay disconnected through the commit
// (use-apply-open-state.ts, nested-popups.md 3). Before #259 the popup stayed
// in the top layer, `display: none` on an ancestor: invisible, taking the next Escape (which hid
// it with no callback, its listeners detached), and a modal Dialog kept the page inert.
import { act, render, screen } from "@testing-library/react";
import { Activity, StrictMode, Suspense, use, useState } from "react";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import {
  flushFor,
  leaveActEnvironment,
  onCleanup,
  settle,
  sleep,
} from "../../__tests__/browser-helpers.js";
import { Collapsible } from "../../collapsible/index.js";
import { Combobox } from "../../combobox/index.js";
import { Dialog } from "../../dialog/index.js";
import { HoverCard } from "../../hover-card/index.js";
import { Menu } from "../../menu/index.js";
import { MultiSelect } from "../../multi-select/index.js";
import { NavigationMenu } from "../../navigation-menu/index.js";
import { Popover } from "../../popover/index.js";
import { Tabs } from "../../tabs/index.js";
import type { WhenHidden } from "./layer-gate.js";

type OnOpenChange = (open: boolean, details: { reason: string; event?: Event }) => void;

const byId = (id: string) => screen.getByTestId(id);
const query = (id: string) => screen.queryByTestId(id);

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
  /** A modal dialog takes focus when it comes back. */
  readonly modal?: boolean;
  /** Focus moved to a tab closes it by its own rule (a Menu's focus leaving). */
  readonly closesOnFocusLeave?: boolean;
  /** `"closes"`: a menu closes, reported as a dismissal, instead of stepping out (#263). */
  readonly whenHidden?: WhenHidden;
}

const POPOVER: NestedCase = {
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
};

const dialogCase = (modal: boolean): NestedCase => ({
  name: modal ? "modal Dialog" : "non-modal Dialog",
  modal,
  render: (onOpenChange) => (
    <Dialog.Root defaultOpen modal={modal} onOpenChange={onOpenChange}>
      <Dialog.Trigger data-testid="inner-trigger">Details</Dialog.Trigger>
      <Dialog.Popup data-testid="inner">
        <Dialog.Title>Details</Dialog.Title>
        <button type="button" data-testid="inner-button">
          OK
        </button>
      </Dialog.Popup>
    </Dialog.Root>
  ),
});

const MENU: NestedCase = {
  name: "Menu",
  closesOnFocusLeave: true,
  whenHidden: "closes",
  render: (onOpenChange) => (
    <Menu.Root defaultOpen onOpenChange={onOpenChange}>
      <Menu.Trigger data-testid="inner-trigger">Actions</Menu.Trigger>
      <Menu.Popup data-testid="inner">
        <Menu.Item>Rename</Menu.Item>
      </Menu.Popup>
    </Menu.Root>
  ),
};

const NESTED: readonly NestedCase[] = [
  POPOVER,
  {
    name: "Combobox",
    whenHidden: "closes",
    render: (onOpenChange) => (
      <Combobox.Root defaultOpen onOpenChange={onOpenChange}>
        <Combobox.Label>Command</Combobox.Label>
        <Combobox.Input data-testid="inner-trigger" />
        <Combobox.Popup data-testid="inner">
          <Combobox.List>
            <Combobox.Option value="copy">Copy</Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    ),
  },
  MENU,
  {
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
          </MultiSelect.List>
        </MultiSelect.Popup>
      </MultiSelect.Root>
    ),
  },
  {
    name: "HoverCard",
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
        <HoverCard.Popup data-testid="inner">Ada Lovelace</HoverCard.Popup>
      </HoverCard.Root>
    ),
  },
  {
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
  dialogCase(false),
  dialogCase(true),
];

type Hider = "the value" | "an arrow key on the tab" | "a consumer <Activity>";
type Container = "the page" | "a Dialog" | "a Popover";

const control = { setValue: (_value: string) => {} };

/** Tab "a" holds `inner`; tab "b" is empty. Switched through `control.setValue`. */
function Panels({ hider, inner }: { hider: Hider; inner: ReactNode }) {
  const [value, setValue] = useState("a");
  control.setValue = setValue;
  const list = (
    <Tabs.List>
      <Tabs.Tab value="a" data-testid="tab-a">
        A
      </Tabs.Tab>
      <Tabs.Tab value="b" data-testid="tab-b">
        B
      </Tabs.Tab>
    </Tabs.List>
  );
  if (hider === "a consumer <Activity>") {
    return (
      <Tabs.Root value={value} valueChangeAction={setValue}>
        {list}
        <Activity mode={value === "a" ? "visible" : "hidden"}>
          <div>{inner}</div>
        </Activity>
      </Tabs.Root>
    );
  }
  return (
    <Tabs.Root value={value} valueChangeAction={setValue}>
      {list}
      <Tabs.Panel value="a" keepMounted>
        {inner}
      </Tabs.Panel>
      <Tabs.Panel value="b" keepMounted>
        <button type="button">In B</button>
      </Tabs.Panel>
    </Tabs.Root>
  );
}

function inContainer(container: Container, content: ReactNode): ReactNode {
  if (container === "a Dialog") {
    return (
      <Dialog.Root defaultOpen modal={false}>
        <Dialog.Popup data-testid="outer">
          <Dialog.Title>Settings</Dialog.Title>
          {content}
        </Dialog.Popup>
      </Dialog.Root>
    );
  }
  if (container === "a Popover") {
    return (
      <Popover.Root defaultOpen>
        <Popover.Trigger data-testid="outer-trigger">Settings</Popover.Trigger>
        <Popover.Popup data-testid="outer">
          <Popover.Title>Settings</Popover.Title>
          {content}
        </Popover.Popup>
      </Popover.Root>
    );
  }
  return content;
}

/** Switches to tab `value` by `hider`; an arrow key is pressed on the selected tab. */
async function select(hider: Hider, value: "a" | "b"): Promise<void> {
  if (hider === "an arrow key on the tab") {
    byId(value === "a" ? "tab-b" : "tab-a").focus();
    await userEvent.keyboard(value === "a" ? "{ArrowLeft}" : "{ArrowRight}");
    return;
  }
  await act(async () => control.setValue(value));
}

const HIDERS: readonly Hider[] = ["the value", "an arrow key on the tab", "a consumer <Activity>"];
const CONTAINERS: readonly Container[] = ["the page", "a Dialog", "a Popover"];

for (const container of CONTAINERS) {
  for (const hider of HIDERS) {
    describe(`a boundary hides a popup open inside it: ${hider}, on ${container} (#259)`, () => {
      for (const nested of NESTED) {
        // The modal dialog makes the tabs inert; a Menu closes when focus goes to the tab (its own
        // rule): neither can be switched from the keyboard.
        if (hider === "an arrow key on the tab" && (nested.modal || nested.closesOnFocusLeave)) {
          continue;
        }
        if (nested.whenHidden === "closes") {
          it(`${nested.name}: closes, one dismissal; still closed when shown again (#263)`, async () => {
            const onOpenChange = vi.fn<OnOpenChange>();
            render(
              inContainer(container, <Panels hider={hider} inner={nested.render(onOpenChange)} />),
            );
            await settle(() => expect(isShown(query("inner"))).toBe(true));
            await select(hider, "b");
            await settle(() => expect(onOpenChange).toHaveBeenCalledTimes(1));
            expect(onOpenChange).toHaveBeenCalledWith(
              false,
              expect.objectContaining({ reason: "dismiss" }),
            );
            expect(isShown(query("inner"))).toBe(false);
            expect(byId("inner-trigger")).not.toHaveAttribute("data-open");
            if (container !== "the page") expect(isShown(query("outer"))).toBe(true);
            byId("tab-a").focus();
            await select(hider, "a");
            await flushFor(100);
            expect(isShown(query("inner"))).toBe(false);
            expect(byId("inner-trigger")).not.toHaveAttribute("data-open");
            expect(onOpenChange).toHaveBeenCalledTimes(1);
            expect(document.activeElement).toBe(byId("tab-a"));
          });
          continue;
        }
        it(`${nested.name}: steps out, no call; back without moving focus`, async () => {
          const onOpenChange = vi.fn<OnOpenChange>();
          render(
            inContainer(container, <Panels hider={hider} inner={nested.render(onOpenChange)} />),
          );
          await settle(() => expect(isShown(query("inner"))).toBe(true));
          if (container !== "the page") expect(isShown(query("outer"))).toBe(true);
          await select(hider, "b");
          await flushFor(50);
          // Out of the top layer, the page not inert, still open in state.
          expect(isShown(query("inner"))).toBe(false);
          expect(document.querySelector(":modal")).toBeNull();
          expect(byId("inner-trigger")).toHaveAttribute("data-open");
          expect(onOpenChange).not.toHaveBeenCalled();
          if (container === "the page") {
            // An Escape reaches no invisible popup.
            await userEvent.keyboard("{Escape}");
            await flushFor(50);
            expect(onOpenChange).not.toHaveBeenCalled();
            expect(byId("inner-trigger")).toHaveAttribute("data-open");
          }
          if (container !== "the page") expect(isShown(query("outer"))).toBe(true);
          // Focus somewhere outside the popup when it comes back: on the tab that is pressed.
          if (hider !== "an arrow key on the tab") byId("tab-a").focus();
          await select(hider, "a");
          if (hider === "an arrow key on the tab") expect(byId("tab-a")).toHaveFocus();
          const focused = document.activeElement;
          await settle(() => expect(isShown(query("inner"))).toBe(true));
          await flushFor(50);
          expect(onOpenChange).not.toHaveBeenCalled();
          if (nested.modal === true) {
            expect(byId("inner").matches(":modal")).toBe(true);
            expect(byId("inner").contains(document.activeElement)).toBe(true);
          } else {
            expect(document.activeElement).toBe(focused);
          }
          // A non-modal dialog is not in the top layer: it is laid out inside its container.
          if (nested.name !== "non-modal Dialog") expect(onTop(byId("inner"))).toBe(true);
        });
      }
    });
  }
}

describe("a popup that came back after a boundary (#259)", () => {
  for (const nested of [POPOVER, dialogCase(false)]) {
    it(`${nested.name}: a dismissal after coming back is reported once`, async () => {
      const onOpenChange = vi.fn<OnOpenChange>();
      render(<Panels hider="the value" inner={nested.render(onOpenChange)} />);
      await settle(() => expect(isShown(query("inner"))).toBe(true));
      await select("the value", "b");
      await flushFor(50);
      await select("the value", "a");
      await settle(() => expect(isShown(query("inner"))).toBe(true));
      await flushFor(50);
      byId("inner-button").focus();
      await userEvent.keyboard("{Escape}");
      await settle(() => expect(onOpenChange).toHaveBeenCalled());
      await flushFor(50);
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenCalledWith(
        false,
        expect.objectContaining({ reason: "dismiss" }),
      );
      expect(isShown(query("inner"))).toBe(false);
    });
  }

  it("closed through its state while hidden: stays closed at the reveal", async () => {
    const onOpenChange = vi.fn<OnOpenChange>();
    const inner = { setOpen: (_open: boolean) => {} };
    function Controlled() {
      const [open, setOpen] = useState(true);
      inner.setOpen = setOpen;
      return (
        <Popover.Root open={open} onOpenChange={onOpenChange}>
          <Popover.Trigger data-testid="inner-trigger">Dates</Popover.Trigger>
          <Popover.Popup data-testid="inner">
            <Popover.Title>Dates</Popover.Title>
          </Popover.Popup>
        </Popover.Root>
      );
    }
    render(<Panels hider="the value" inner={<Controlled />} />);
    await settle(() => expect(isShown(query("inner"))).toBe(true));
    await select("the value", "b");
    await flushFor(50);
    await act(async () => inner.setOpen(false));
    await select("the value", "a");
    await flushFor(100);
    expect(isShown(query("inner"))).toBe(false);
    expect(byId("inner-trigger")).not.toHaveAttribute("data-open");
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("closed through its state while hidden, opened again after the reveal: an open, with initial focus (review of #259, S1; #278)", async () => {
    const inner = { setOpen: (_open: boolean) => {} };
    function Controlled() {
      const [open, setOpen] = useState(true);
      inner.setOpen = setOpen;
      return (
        <Popover.Root open={open} onOpenChange={setOpen}>
          <Popover.Trigger data-testid="inner-trigger">Dates</Popover.Trigger>
          <Popover.Popup data-testid="inner">
            <Popover.Title>Dates</Popover.Title>
            <button type="button">Apply</button>
          </Popover.Popup>
        </Popover.Root>
      );
    }
    render(<Panels hider="the value" inner={<Controlled />} />);
    await settle(() => expect(isShown(query("inner"))).toBe(true));
    await select("the value", "b");
    await settle(() => expect(isShown(query("inner"))).toBe(false));
    await act(async () => inner.setOpen(false));
    await select("the value", "a");
    await flushFor(50);
    expect(isShown(query("inner"))).toBe(false);
    byId("tab-a").focus();
    await act(async () => inner.setOpen(true));
    await settle(() => expect(isShown(query("inner"))).toBe(true));
    // The step out ended with the committed close: this is no return.
    expect(byId("inner").contains(document.activeElement)).toBe(true);
  });

  it("hidden by a script, the boundary hidden inside that hide, the dismissal refused: what is open inside it comes back without moving focus too (#278)", async () => {
    // At the end-of-commit check the popup is committed open but hidden already (its hide was not
    // a step out): the reveal is a return all the same, for the dialog inside it as well.
    const onOpenChange = vi.fn<OnOpenChange>();
    const onDialog = vi.fn<OnOpenChange>();
    const boundary = { setHidden: (_hidden: boolean) => {} };
    function Host() {
      const [hidden, setHidden] = useState(false);
      boundary.setHidden = setHidden;
      return (
        <>
          <button type="button" data-testid="elsewhere">
            Elsewhere
          </button>
          <Activity mode={hidden ? "hidden" : "visible"}>
            <Popover.Root
              open
              onOpenChange={(open, details) => {
                onOpenChange(open, details);
                flushSync(() => setHidden(true));
              }}
            >
              <Popover.Trigger data-testid="inner-trigger">Dates</Popover.Trigger>
              <Popover.Popup data-testid="inner">
                <Popover.Title>Dates</Popover.Title>
                <Dialog.Root defaultOpen modal={false} onOpenChange={onDialog}>
                  <Dialog.Popup data-testid="dialog">
                    <Dialog.Title>Details</Dialog.Title>
                    <button type="button">OK</button>
                  </Dialog.Popup>
                </Dialog.Root>
              </Popover.Popup>
            </Popover.Root>
          </Activity>
        </>
      );
    }
    render(<Host />);
    await settle(() => {
      expect(isShown(query("inner"))).toBe(true);
      expect(isShown(query("dialog"))).toBe(true);
    });
    await act(async () => byId("inner").hidePopover());
    await flushFor(50);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(isShown(query("inner"))).toBe(false);
    expect(isShown(query("dialog"))).toBe(false);
    byId("elsewhere").focus();
    await act(async () => boundary.setHidden(false));
    await settle(() => {
      expect(isShown(query("inner"))).toBe(true);
      expect(isShown(query("dialog"))).toBe(true);
    });
    await flushFor(50);
    expect(document.activeElement).toBe(byId("elsewhere"));
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onDialog).not.toHaveBeenCalled();
  });

  it("open in a closed panel, never shown, when a boundary hides and shows it: a first open when the panel opens, with initial focus (#278)", async () => {
    const collapsible = { setOpen: (_open: boolean) => {} };
    function Section() {
      const [open, setOpen] = useState(false);
      collapsible.setOpen = setOpen;
      return (
        <Collapsible.Root open={open} openChangeAction={setOpen}>
          <Collapsible.Trigger>More</Collapsible.Trigger>
          <Collapsible.Panel>{POPOVER.render(() => {})}</Collapsible.Panel>
        </Collapsible.Root>
      );
    }
    render(<Panels hider="the value" inner={<Section />} />);
    await flushFor(50);
    expect(isShown(query("inner"))).toBe(false);
    await select("the value", "b");
    await flushFor(50);
    await select("the value", "a");
    await flushFor(50);
    expect(isShown(query("inner"))).toBe(false);
    byId("tab-a").focus();
    await act(async () => collapsible.setOpen(true));
    await settle(() => expect(isShown(query("inner"))).toBe(true));
    expect(byId("inner").contains(document.activeElement)).toBe(true);
  });

  it("two levels (a Popover in a Popover in the panel): both back, the inner on top, focus unchanged", async () => {
    const onOuter = vi.fn<OnOpenChange>();
    const onInner = vi.fn<OnOpenChange>();
    render(
      <Panels
        hider="the value"
        inner={
          <Popover.Root defaultOpen onOpenChange={onOuter}>
            <Popover.Trigger data-testid="middle-trigger">Filters</Popover.Trigger>
            <Popover.Popup data-testid="middle">
              <Popover.Title>Filters</Popover.Title>
              {POPOVER.render(onInner)}
            </Popover.Popup>
          </Popover.Root>
        }
      />,
    );
    await settle(() => expect(isShown(query("inner"))).toBe(true));
    await select("the value", "b");
    await flushFor(50);
    expect(isShown(query("middle"))).toBe(false);
    expect(isShown(query("inner"))).toBe(false);
    byId("tab-a").focus();
    await select("the value", "a");
    await settle(() => {
      expect(isShown(query("middle"))).toBe(true);
      expect(isShown(query("inner"))).toBe(true);
    });
    await flushFor(50);
    expect(document.activeElement).toBe(byId("tab-a"));
    expect(onTop(byId("inner"))).toBe(true);
    expect(onOuter).not.toHaveBeenCalled();
    expect(onInner).not.toHaveBeenCalled();
  });

  it("one commit hides one panel's popup and reveals another's: both end as declared", async () => {
    const onA = vi.fn<OnOpenChange>();
    const onB = vi.fn<OnOpenChange>();
    const popover = (id: string, onOpenChange: OnOpenChange) => (
      <Popover.Root defaultOpen onOpenChange={onOpenChange}>
        <Popover.Trigger data-testid={`${id}-trigger`}>{id}</Popover.Trigger>
        <Popover.Popup data-testid={id}>
          <Popover.Title>{id}</Popover.Title>
        </Popover.Popup>
      </Popover.Root>
    );
    function TwoPanels() {
      const [value, setValue] = useState("a");
      control.setValue = setValue;
      return (
        <Tabs.Root value={value} valueChangeAction={setValue}>
          <Tabs.List>
            <Tabs.Tab value="a" data-testid="tab-a">
              A
            </Tabs.Tab>
            <Tabs.Tab value="b" data-testid="tab-b">
              B
            </Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="a" keepMounted>
            {popover("pa", onA)}
          </Tabs.Panel>
          <Tabs.Panel value="b" keepMounted>
            {popover("pb", onB)}
          </Tabs.Panel>
        </Tabs.Root>
      );
    }
    render(<TwoPanels />);
    await settle(() => expect(isShown(query("pa"))).toBe(true));
    expect(isShown(query("pb"))).toBe(false);
    for (const [selected, other] of [
      ["b", "a"],
      ["a", "b"],
      ["b", "a"],
    ] as const) {
      await act(async () => control.setValue(selected));
      await settle(() => {
        expect(isShown(query(`p${selected}`))).toBe(true);
        expect(isShown(query(`p${other}`))).toBe(false);
      });
    }
    await flushFor(50);
    expect(onA).not.toHaveBeenCalled();
    expect(onB).not.toHaveBeenCalled();
    expect(byId("pa-trigger")).toHaveAttribute("data-open");
    expect(byId("pb-trigger")).toHaveAttribute("data-open");
  });

  it("mounted hidden with defaultOpen and never shown: shown at the first reveal with its initial focus", async () => {
    function StartsOnB() {
      const [value, setValue] = useState("b");
      control.setValue = setValue;
      return (
        <Tabs.Root value={value} valueChangeAction={setValue}>
          <Tabs.List>
            <Tabs.Tab value="a" data-testid="tab-a">
              A
            </Tabs.Tab>
            <Tabs.Tab value="b" data-testid="tab-b">
              B
            </Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="a" keepMounted>
            {POPOVER.render(() => {})}
          </Tabs.Panel>
          <Tabs.Panel value="b" keepMounted>
            <button type="button">In B</button>
          </Tabs.Panel>
        </Tabs.Root>
      );
    }
    render(<StartsOnB />);
    await flushFor(50);
    expect(isShown(query("inner"))).toBe(false);
    byId("tab-a").focus();
    await act(async () => control.setValue("a"));
    await settle(() => expect(isShown(query("inner"))).toBe(true));
    // A first open, not a return: the platform's focusing steps ran.
    expect(byId("inner").contains(document.activeElement)).toBe(true);
  });

  it("a submenu open in a root Menu in a panel switched away: both close, one dismissal each, neither back (#263)", async () => {
    const onRoot = vi.fn<OnOpenChange>();
    const onSub = vi.fn<OnOpenChange>();
    render(
      <Panels
        hider="the value"
        inner={
          <Menu.Root defaultOpen onOpenChange={onRoot}>
            <Menu.Trigger data-testid="inner-trigger">More</Menu.Trigger>
            <Menu.Popup data-testid="root">
              <Menu.Item>Rename</Menu.Item>
              <Menu.Root defaultOpen onOpenChange={onSub}>
                <Menu.SubmenuTrigger>Move to</Menu.SubmenuTrigger>
                <Menu.Popup data-testid="sub">
                  <Menu.Item>Inbox</Menu.Item>
                </Menu.Popup>
              </Menu.Root>
            </Menu.Popup>
          </Menu.Root>
        }
      />,
    );
    await settle(() => expect(isShown(query("sub"))).toBe(true));
    await select("the value", "b");
    await settle(() => {
      expect(onRoot).toHaveBeenCalledTimes(1);
      expect(onSub).toHaveBeenCalledTimes(1);
    });
    expect(onRoot).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "dismiss" }));
    expect(onSub).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "dismiss" }));
    expect(isShown(query("root"))).toBe(false);
    expect(isShown(query("sub"))).toBe(false);
    await select("the value", "a");
    await flushFor(100);
    expect(isShown(query("root"))).toBe(false);
    expect(query("sub")).toBeNull();
    expect(onRoot).toHaveBeenCalledTimes(1);
    expect(onSub).toHaveBeenCalledTimes(1);
  });

  it("a controlled Menu whose parent keeps it open: the dismissal is reported, and it comes back without moving focus (#263)", async () => {
    const onOpenChange = vi.fn<OnOpenChange>();
    render(
      <Panels
        hider="a consumer <Activity>"
        inner={
          <Menu.Root open onOpenChange={onOpenChange}>
            <Menu.Trigger data-testid="inner-trigger">Actions</Menu.Trigger>
            <Menu.Popup data-testid="inner">
              <Menu.Item>Rename</Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        }
      />,
    );
    await settle(() => expect(isShown(query("inner"))).toBe(true));
    await select("a consumer <Activity>", "b");
    await settle(() => expect(onOpenChange).toHaveBeenCalledTimes(1));
    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "dismiss" }),
    );
    expect(isShown(query("inner"))).toBe(false);
    byId("tab-a").focus();
    await select("a consumer <Activity>", "a");
    await settle(() => expect(isShown(query("inner"))).toBe(true));
    await flushFor(50);
    // The parent's `open` decided: shown again, with no focus move and no second report.
    expect(document.activeElement).toBe(byId("tab-a"));
    expect(onOpenChange).toHaveBeenCalledTimes(1);
  });

  it("a submenu hidden by a boundary inside its shown menu closes alone (#263)", async () => {
    const onRoot = vi.fn<OnOpenChange>();
    const onSub = vi.fn<OnOpenChange>();
    const hide = { set: (_hidden: boolean) => {} };
    function Host() {
      const [hidden, setHidden] = useState(false);
      hide.set = setHidden;
      return (
        <Menu.Root defaultOpen onOpenChange={onRoot}>
          <Menu.Trigger data-testid="inner-trigger">More</Menu.Trigger>
          <Menu.Popup data-testid="root">
            <Menu.Item>Rename</Menu.Item>
            <Activity mode={hidden ? "hidden" : "visible"}>
              <Menu.Root defaultOpen onOpenChange={onSub}>
                <Menu.SubmenuTrigger>Move to</Menu.SubmenuTrigger>
                <Menu.Popup data-testid="sub">
                  <Menu.Item>Inbox</Menu.Item>
                </Menu.Popup>
              </Menu.Root>
            </Activity>
          </Menu.Popup>
        </Menu.Root>
      );
    }
    render(<Host />);
    await settle(() => expect(isShown(query("sub"))).toBe(true));
    await act(async () => hide.set(true));
    await settle(() => expect(onSub).toHaveBeenCalledTimes(1));
    expect(onSub).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "dismiss" }));
    expect(isShown(query("sub"))).toBe(false);
    expect(isShown(query("root"))).toBe(true);
    await act(async () => hide.set(false));
    await flushFor(100);
    expect(isShown(query("sub"))).toBe(false);
    expect(isShown(query("root"))).toBe(true);
    expect(onSub).toHaveBeenCalledTimes(1);
    expect(onRoot).not.toHaveBeenCalled();
  });
});

describe("StrictMode and unmounting (#259: the check runs at the end of the commit)", () => {
  it("a defaultOpen Popover in StrictMode: one toggle, and its initial focus", async () => {
    let toggles = 0;
    const count = (event: Event) => {
      if ((event.target as Element).getAttribute?.("data-testid") === "inner") toggles += 1;
    };
    document.addEventListener("toggle", count, true);
    onCleanup(() => document.removeEventListener("toggle", count, true));
    render(<StrictMode>{POPOVER.render(() => {})}</StrictMode>);
    await settle(() => expect(isShown(query("inner"))).toBe(true));
    await flushFor(50);
    expect(toggles).toBe(1);
    expect(byId("inner").contains(document.activeElement)).toBe(true);
  });

  it("a Popup unmounted while open fires no beforetoggle", async () => {
    let beforeToggles = 0;
    const count = (event: Event) => {
      if ((event.target as Element).getAttribute?.("data-testid") === "inner") beforeToggles += 1;
    };
    document.addEventListener("beforetoggle", count, true);
    onCleanup(() => document.removeEventListener("beforetoggle", count, true));
    const control = { setShown: (_shown: boolean) => {} };
    function Host() {
      const [shown, setShown] = useState(true);
      control.setShown = setShown;
      return shown ? POPOVER.render(() => {}) : null;
    }
    render(<Host />);
    await settle(() => expect(isShown(query("inner"))).toBe(true));
    beforeToggles = 0;
    await act(async () => control.setShown(false));
    await flushFor(50);
    expect(query("inner")).toBeNull();
    expect(beforeToggles).toBe(0);
  });
});

describe("a Suspense fallback shown again over a popup (#259)", () => {
  // Mounted with `createRoot` outside React's act environment: under Testing Library's `render`
  // the retry of a resolved `use()` does not come (memo/architect/257-notes.md).
  function Data({ promise, children }: { promise: Promise<void>; children: ReactNode }) {
    use(promise);
    return children;
  }

  it("Menu: closes at the fallback, one dismissal, still closed at the reveal (#263)", async () => {
    leaveActEnvironment();
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    onCleanup(() => {
      root.unmount();
      host.remove();
    });
    const onOpenChange = vi.fn<OnOpenChange>();
    const inner = MENU.render(onOpenChange);
    let resolve: () => void = () => {};
    const app = (promise: Promise<void>) => (
      <Suspense fallback={<p data-testid="fallback">Loading</p>}>
        <Data promise={promise}>{inner}</Data>
      </Suspense>
    );
    flushSync(() => root.render(app(Promise.resolve())));
    await expect.poll(() => isShown(query("inner"))).toBe(true);
    await sleep(50);
    const pending = new Promise<void>((r) => (resolve = r));
    flushSync(() => root.render(app(pending)));
    await expect.poll(() => query("fallback") !== null).toBe(true);
    await expect.poll(() => onOpenChange.mock.calls.length).toBe(1);
    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "dismiss" }),
    );
    expect(isShown(query("inner"))).toBe(false);
    resolve();
    await expect.poll(() => query("fallback")).toBeNull();
    await sleep(100);
    expect(isShown(query("inner"))).toBe(false);
    expect(byId("inner-trigger")).not.toHaveAttribute("data-open");
    expect(onOpenChange).toHaveBeenCalledTimes(1);
  });

  for (const nested of [POPOVER, dialogCase(false), dialogCase(true)]) {
    it(`${nested.name}: steps out at the fallback, back at the reveal without moving focus`, async () => {
      leaveActEnvironment();
      const host = document.body.appendChild(document.createElement("div"));
      const root = createRoot(host);
      onCleanup(() => {
        root.unmount();
        host.remove();
      });
      const onOpenChange = vi.fn<OnOpenChange>();
      const inner = nested.render(onOpenChange);
      let resolve: () => void = () => {};
      const app = (promise: Promise<void>) => (
        <>
          <button type="button" data-testid="elsewhere">
            Elsewhere
          </button>
          <Suspense fallback={<p data-testid="fallback">Loading</p>}>
            <Data promise={promise}>{inner}</Data>
          </Suspense>
        </>
      );
      flushSync(() => root.render(app(Promise.resolve())));
      await expect.poll(() => isShown(query("inner"))).toBe(true);
      await sleep(50);
      // An urgent update that suspends: the fallback hides the content already shown.
      const pending = new Promise<void>((r) => (resolve = r));
      flushSync(() => root.render(app(pending)));
      await expect.poll(() => query("fallback") !== null).toBe(true);
      await sleep(50);
      expect(isShown(query("inner"))).toBe(false);
      expect(document.querySelector(":modal")).toBeNull();
      expect(onOpenChange).not.toHaveBeenCalled();
      byId("elsewhere").focus();
      resolve();
      await expect.poll(() => isShown(query("inner"))).toBe(true);
      await sleep(50);
      expect(onOpenChange).not.toHaveBeenCalled();
      if (nested.modal === true) {
        expect(byId("inner").contains(document.activeElement)).toBe(true);
      } else {
        expect(document.activeElement).toBe(byId("elsewhere"));
      }
    });
  }
});
