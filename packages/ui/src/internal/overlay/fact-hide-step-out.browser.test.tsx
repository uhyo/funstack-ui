// #259: the fact hides the library performs on a layer go through one helper (`hideLayer`,
// layer-gate.ts) that steps out what is shown inside first (nested-popups.md 2.4). The container's
// own hide is still the fact its `toggle` reports;
// a Popover open inside it is not reported (before #259, "hide all popovers until" hid it with a
// `toggle` its listener reported as `"dismiss"`) and comes back with the container.
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { centre, mouse } from "../../__tests__/browser-commands.js";
import { flushFor, settle } from "../../__tests__/browser-helpers.js";
import { Combobox } from "../../combobox/index.js";
import { HoverCard } from "../../hover-card/index.js";
import { Menu } from "../../menu/index.js";
import { Menubar } from "../../menubar/index.js";
import { MultiSelect } from "../../multi-select/index.js";
import { NavigationMenu } from "../../navigation-menu/index.js";
import { Popover } from "../../popover/index.js";
import { byKind } from "../../__tests__/by-kind.js";

type OpenChange = (open: boolean, details: { reason: string; event?: Event }) => void;

const byId = (id: string) => screen.getByTestId(id);
const shown = (id: string) => screen.queryByTestId(id)?.matches(":popover-open") ?? false;

/** The nested popup of every row: a Popover open on mount, its facts spied on. */
function NestedPopover({ onFact }: { onFact: OpenChange }) {
  return (
    <Popover.Root defaultOpen openChangeAction={byKind(undefined, onFact)}>
      <Popover.Trigger data-testid="inner-trigger">Dates</Popover.Trigger>
      <Popover.Popup data-testid="inner">
        <Popover.Title>Dates</Popover.Title>
        <button type="button" data-testid="inner-button">
          Apply
        </button>
      </Popover.Popup>
    </Popover.Root>
  );
}

/** A nested Combobox open on mount: its show moves no focus (a HoverCard keeps its interest). */
function NestedCombobox({ onFact }: { onFact: OpenChange }) {
  return (
    <Combobox.Root defaultOpen openChangeAction={byKind(undefined, onFact)}>
      <Combobox.Label>Command</Combobox.Label>
      <Combobox.Input data-testid="inner-trigger" />
      <Combobox.Popup data-testid="inner">
        <Combobox.List>
          <Combobox.Option value="copy">Copy</Combobox.Option>
        </Combobox.List>
      </Combobox.Popup>
    </Combobox.Root>
  );
}

const outsideButton = (
  <button type="button" data-testid="outside" style={{ position: "fixed", left: 0, bottom: 0 }}>
    Outside
  </button>
);

/** The container closed as a fact, `"dismiss"`; the nested popup hidden with it, unreported. */
async function expectSteppedOut(outer: OpenChange, inner: OpenChange, container: string) {
  await settle(() => expect(shown(container)).toBe(false));
  await flushFor(50);
  expect(outer).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "dismiss" }));
  expect(shown("inner")).toBe(false);
  expect(inner).not.toHaveBeenCalled();
  expect(byId("inner-trigger")).toHaveAttribute("data-open");
}

describe("a fact hide the library performs steps out what is open inside (#259)", () => {
  function menu(onOuter: OpenChange, onInner: OpenChange, keepMounted = true) {
    function Harness() {
      const [open, setOpen] = useState(true);
      return (
        <>
          {outsideButton}
          <Menu.Root
            open={open}
            openChangeAction={byKind(setOpen, (next, details) => {
              onOuter(next, details);
              setOpen(next);
            })}
          >
            <Menu.Trigger data-testid="outer-trigger">More</Menu.Trigger>
            <Menu.Popup data-testid="outer" keepMounted={keepMounted}>
              <Menu.Item data-testid="rename">Rename</Menu.Item>
              <NestedPopover onFact={onInner} />
            </Menu.Popup>
          </Menu.Root>
        </>
      );
    }
    render(<Harness />);
  }

  it("Menu: focus leaving the menu (Tab-out)", async () => {
    const onOuter = vi.fn<OpenChange>();
    const onInner = vi.fn<OpenChange>();
    menu(onOuter, onInner);
    await settle(() => expect(shown("inner")).toBe(true));
    byId("rename").focus();
    byId("outside").focus();
    await expectSteppedOut(onOuter, onInner, "outer");
    // Back with the menu's next show, on top.
    await userEvent.click(byId("outer-trigger"));
    await settle(() => expect(shown("inner")).toBe(true));
    await flushFor(0);
    expect(onInner).not.toHaveBeenCalled();
  });

  // Not a step out since #281: the nested Popover closes on the right-click outside it too
  // (conventions 3.9.17), innermost first, each Root naming the `contextmenu`, as for a press
  // outside the whole stack (3.9.16.2).
  it("Menu: a right-click outside closes the nested Popover first, each its own fact", async () => {
    const onOuter = vi.fn<OpenChange>();
    const onInner = vi.fn<OpenChange>();
    menu(onOuter, onInner);
    await settle(() => expect(shown("inner")).toBe(true));
    const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 });
    await act(async () => {
      byId("outside").dispatchEvent(event);
    });
    await settle(() => expect(shown("outer")).toBe(false));
    await flushFor(50);
    expect(shown("inner")).toBe(false);
    expect(onOuter.mock.calls).toEqual([[false, expect.objectContaining({ reason: "dismiss" })]]);
    expect(onOuter.mock.calls[0]![1].event).toBe(event);
    expect(onInner.mock.calls).toEqual([[false, expect.objectContaining({ reason: "dismiss" })]]);
    expect(onInner.mock.calls[0]![1].event).toBe(event);
    expect(byId("inner-trigger")).not.toHaveAttribute("data-open");
  });

  describe("context menu", () => {
    function contextMenu(onOuter: OpenChange, onInner: OpenChange) {
      render(
        <>
          <Menu.Root openChangeAction={byKind(undefined, onOuter)}>
            <Menu.ContextTrigger
              data-testid="region"
              style={{ position: "fixed", left: 0, top: 0, right: 0, bottom: 60 }}
            >
              Region
            </Menu.ContextTrigger>
            <Menu.Popup data-testid="outer" aria-label="Actions" keepMounted>
              <Menu.Item data-testid="rename">Rename</Menu.Item>
              <NestedPopover onFact={onInner} />
            </Menu.Popup>
          </Menu.Root>
          <div style={{ height: 4000 }} />
        </>,
      );
    }
    const rightClick = (x: number, y: number) =>
      act(async () => {
        byId("region").dispatchEvent(
          new MouseEvent("contextmenu", {
            bubbles: true,
            cancelable: true,
            button: 2,
            clientX: x,
            clientY: y,
          }),
        );
      });

    it("a move: the content is new, and its nested popup opens anew, untold", async () => {
      const onOuter = vi.fn<OpenChange>();
      const onInner = vi.fn<OpenChange>();
      contextMenu(onOuter, onInner);
      await rightClick(100, 100);
      await settle(() => expect(shown("inner")).toBe(true));
      byId("rename").focus();
      const inner = byId("inner");
      const before = byId("outer").getBoundingClientRect();
      await rightClick(240, 220);
      await settle(() => expect(byId("outer").getBoundingClientRect().left).not.toBe(before.left));
      await flushFor(50);
      expect(shown("outer")).toBe(true);
      expect(onOuter).not.toHaveBeenCalled();
      expect(onInner).not.toHaveBeenCalled();
      expect(shown("inner")).toBe(true);
      expect(byId("inner")).not.toBe(inner);
      // On the menu's first item, or in the popover, which takes the initial focus at an open as it
      // did at the first one (WebKit).
      expect(byId("outer").contains(document.activeElement)).toBe(true);
    });

    it("a scroll of the page closes a point menu", async () => {
      const onOuter = vi.fn<OpenChange>();
      const onInner = vi.fn<OpenChange>();
      contextMenu(onOuter, onInner);
      await rightClick(100, 100);
      await settle(() => expect(shown("inner")).toBe(true));
      // Close-on-scroll is armed after a frame without a scroll.
      await act(async () => {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        await new Promise((resolve) => requestAnimationFrame(resolve));
      });
      await act(async () => window.scrollTo(0, 200));
      try {
        await expectSteppedOut(onOuter, onInner, "outer");
      } finally {
        window.scrollTo(0, 0);
      }
    });
  });

  it("Combobox: focus leaving (a Popover rendered in the listbox popup)", async () => {
    const onOuter = vi.fn<OpenChange>();
    const onInner = vi.fn<OpenChange>();
    render(
      <>
        {outsideButton}
        <Combobox.Root defaultOpen openChangeAction={byKind(undefined, onOuter)}>
          <Combobox.Label>Command</Combobox.Label>
          <Combobox.Input data-testid="outer-trigger" />
          <Combobox.Popup data-testid="outer" keepMounted>
            <Combobox.List>
              <Combobox.Option value="copy">Copy</Combobox.Option>
            </Combobox.List>
            <NestedPopover onFact={onInner} />
          </Combobox.Popup>
        </Combobox.Root>
      </>,
    );
    await settle(() => expect(shown("inner")).toBe(true));
    byId("outer-trigger").focus();
    await flushFor(0);
    byId("outside").focus();
    await expectSteppedOut(onOuter, onInner, "outer");
  });

  it("MultiSelect: focus leaving (a Popover rendered in the listbox popup)", async () => {
    const onOuter = vi.fn<OpenChange>();
    const onInner = vi.fn<OpenChange>();
    render(
      <>
        {outsideButton}
        <MultiSelect.Root defaultOpen openChangeAction={byKind(undefined, onOuter)}>
          <MultiSelect.Label>Toppings</MultiSelect.Label>
          <MultiSelect.Trigger data-testid="outer-trigger">
            <MultiSelect.Value placeholder="Choose" />
          </MultiSelect.Trigger>
          <MultiSelect.Popup data-testid="outer" keepMounted>
            <MultiSelect.List>
              <MultiSelect.Option value="olive">Olive</MultiSelect.Option>
            </MultiSelect.List>
            <NestedPopover onFact={onInner} />
          </MultiSelect.Popup>
        </MultiSelect.Root>
      </>,
    );
    await settle(() => expect(shown("inner")).toBe(true));
    byId("outer-trigger").focus();
    await flushFor(0);
    byId("outside").focus();
    await expectSteppedOut(onOuter, onInner, "outer");
  });

  for (const hint of [false, true]) {
    describe(`a ${hint ? "hint" : "manual"} HoverCard`, () => {
      function hoverCard(onOuter: OpenChange, onInner: OpenChange) {
        render(
          <div style={{ padding: 80 }}>
            <button type="button" data-testid="outside" style={{ margin: 200 }}>
              Outside
            </button>
            <HoverCard.Root
              delay={20}
              closeDelay={50}
              openChangeAction={byKind(undefined, onOuter)}
            >
              <HoverCard.Trigger
                href="#ada"
                data-testid="outer-trigger"
                onClick={(event) => event.preventDefault()}
                style={{ display: "inline-block", width: 100, height: 24 }}
              >
                @ada
              </HoverCard.Trigger>
              <HoverCard.Popup
                data-testid="outer"
                keepMounted
                experimental_hint={hint}
                style={{ margin: 0, padding: 8, width: 240 }}
              >
                <NestedCombobox onFact={onInner} />
              </HoverCard.Popup>
            </HoverCard.Root>
          </div>,
        );
      }

      it("lost interest: the card's fact; the Combobox inside closes with it, once (#263)", async () => {
        // A Combobox listbox is held open by focus in its input: it closes rather than step out
        // (conventions 3.9.16.1), still through the one helper.
        const onOuter = vi.fn<OpenChange>();
        const onInner = vi.fn<OpenChange>();
        hoverCard(onOuter, onInner);
        const at = centre(byId("outer-trigger"));
        await act(async () => mouse.move(at.x, at.y));
        await settle(() => expect(shown("inner")).toBe(true));
        const away = centre(byId("outside"));
        await act(async () => mouse.move(away.x, away.y));
        await settle(() => expect(shown("outer")).toBe(false));
        await flushFor(50);
        expect(onOuter).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "dismiss" }));
        expect(shown("inner")).toBe(false);
        expect(onInner).toHaveBeenCalledTimes(1);
        expect(onInner).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "dismiss" }));
        expect(byId("inner-trigger")).not.toHaveAttribute("data-open");
        await act(async () => mouse.move(at.x, at.y));
        await settle(() => expect(shown("outer")).toBe(true));
        await flushFor(50);
        expect(shown("inner")).toBe(false);
        expect(onInner).toHaveBeenCalledTimes(1);
        await act(async () => mouse.move(away.x, away.y));
      });
    });
  }

  it("NavigationMenu: focus leaving the item", async () => {
    const onOuter = vi.fn<OpenChange>();
    const onInner = vi.fn<OpenChange>();
    render(
      <>
        {outsideButton}
        <NavigationMenu.Root aria-label="Main">
          <NavigationMenu.List>
            <NavigationMenu.Item defaultOpen openChangeAction={byKind(undefined, onOuter)}>
              <NavigationMenu.Trigger data-testid="outer-trigger">Products</NavigationMenu.Trigger>
              <NavigationMenu.Popup data-testid="outer" keepMounted>
                <NestedPopover onFact={onInner} />
              </NavigationMenu.Popup>
            </NavigationMenu.Item>
          </NavigationMenu.List>
        </NavigationMenu.Root>
      </>,
    );
    await settle(() => expect(shown("inner")).toBe(true));
    byId("inner-button").focus();
    byId("outside").focus();
    await expectSteppedOut(onOuter, onInner, "outer");
  });

  it("Menubar: moving to the next menu closes the open one", async () => {
    const onOuter = vi.fn<OpenChange>();
    const onInner = vi.fn<OpenChange>();
    render(
      <Menubar aria-label="Application">
        <Menu.Root defaultOpen openChangeAction={byKind(undefined, onOuter)}>
          <Menu.Trigger data-testid="outer-trigger">File</Menu.Trigger>
          <Menu.Popup data-testid="outer" keepMounted>
            <Menu.Item data-testid="new">New</Menu.Item>
            <NestedPopover onFact={onInner} />
          </Menu.Popup>
        </Menu.Root>
        <Menu.Root>
          <Menu.Trigger data-testid="edit">Edit</Menu.Trigger>
          <Menu.Popup data-testid="edit-popup">
            <Menu.Item>Undo</Menu.Item>
          </Menu.Popup>
        </Menu.Root>
      </Menubar>,
    );
    await settle(() => expect(shown("inner")).toBe(true));
    byId("new").focus();
    await userEvent.keyboard("{ArrowRight}");
    await settle(() => expect(shown("edit-popup")).toBe(true));
    await expectSteppedOut(onOuter, onInner, "outer");
    await userEvent.keyboard("{ArrowLeft}");
    await settle(() => expect(shown("inner")).toBe(true));
    await flushFor(0);
    expect(onInner).not.toHaveBeenCalled();
  });
});
