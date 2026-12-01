// #247: the show order of nested popups (layer-gate.ts, design/components/popover.md 2.5 "after
// the enclosing layer"). The jsdom shims do not run the show half of "hide all popovers until",
// so these rows pin the order of the platform calls: a popup open on mount inside a container
// that opens in the same commit is shown after the container. The effect of the wrong order (the
// nested popup hidden and a dismissal reported) is in nested-open-on-mount.browser.test.tsx.
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { onCleanup } from "../../__tests__/cleanups.js";
import { flushTasks } from "../../__tests__/helpers.js";
import { Combobox } from "../../combobox/index.js";
import { Dialog } from "../../dialog/index.js";
import { Menu } from "../../menu/index.js";
import { Popover } from "../../popover/index.js";
import { createLayerGate } from "./layer-gate.js";

/** Records the test id of every element the platform is asked to show, in call order. */
function recordShows(): string[] {
  const calls: string[] = [];
  const name = (element: HTMLElement) => element.dataset.testid ?? element.tagName;
  const showPopover = HTMLElement.prototype.showPopover;
  const showModal = HTMLDialogElement.prototype.showModal;
  const show = HTMLDialogElement.prototype.show;
  HTMLElement.prototype.showPopover = function (this: HTMLElement, ...args) {
    calls.push(name(this));
    return showPopover.apply(this, args);
  };
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    calls.push(name(this));
    return showModal.call(this);
  };
  HTMLDialogElement.prototype.show = function (this: HTMLDialogElement) {
    calls.push(name(this));
    return show.call(this);
  };
  onCleanup(() => {
    HTMLElement.prototype.showPopover = showPopover;
    HTMLDialogElement.prototype.showModal = showModal;
    HTMLDialogElement.prototype.show = show;
  });
  return calls;
}

function Palette({
  open,
  inner,
  onInnerOpenChange,
}: {
  open: { defaultOpen: true } | { open: boolean };
  inner: { defaultOpen: true } | { open: boolean };
  onInnerOpenChange?: () => void;
}) {
  return (
    <Dialog.Root {...open} onOpenChange={() => {}}>
      <Dialog.Trigger data-testid="trigger">Open</Dialog.Trigger>
      <Dialog.Popup data-testid="dialog">
        <Dialog.Title>Palette</Dialog.Title>
        <Combobox.Root {...inner} onOpenChange={onInnerOpenChange}>
          <Combobox.Label>Command</Combobox.Label>
          <Combobox.Input />
          <Combobox.Popup data-testid="listbox">
            <Combobox.List>
              <Combobox.Option value="copy">Copy</Combobox.Option>
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Root>
      </Dialog.Popup>
    </Dialog.Root>
  );
}

describe("nested popups are shown after their container (#247)", () => {
  it("both defaultOpen: the dialog's showModal() comes before the listbox's showPopover()", async () => {
    const calls = recordShows();
    const onOpenChange = vi.fn();
    render(
      <Palette
        open={{ defaultOpen: true }}
        inner={{ defaultOpen: true }}
        onInnerOpenChange={onOpenChange}
      />,
    );
    await act(flushTasks);
    expect(calls).toEqual(["dialog", "listbox"]);
    expect(screen.getByTestId("dialog")).toHaveProperty("open", true);
    expect(screen.getByTestId("listbox").matches(":popover-open")).toBe(true);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("one controlled update opens both: the same order", async () => {
    const calls = recordShows();
    const noop = () => {};
    const { rerender } = render(
      <Palette open={{ open: false }} inner={{ open: false }} onInnerOpenChange={noop} />,
    );
    rerender(<Palette open={{ open: true }} inner={{ open: true }} onInnerOpenChange={noop} />);
    await act(flushTasks);
    expect(calls).toEqual(["dialog", "listbox"]);
  });

  it("a nested popup inside an open dialog shows at once", async () => {
    const calls = recordShows();
    const noop = () => {};
    const { rerender } = render(
      <Palette open={{ defaultOpen: true }} inner={{ open: false }} onInnerOpenChange={noop} />,
    );
    await act(flushTasks);
    expect(calls).toEqual(["dialog"]);
    rerender(
      <Palette open={{ defaultOpen: true }} inner={{ open: true }} onInnerOpenChange={noop} />,
    );
    expect(calls).toEqual(["dialog", "listbox"]);
  });

  it("three levels: Popover > Popover > Menu, all defaultOpen, outermost first", async () => {
    const calls = recordShows();
    render(
      <Popover.Root defaultOpen>
        <Popover.Trigger>Outer</Popover.Trigger>
        <Popover.Popup data-testid="outer">
          <Popover.Title>Outer</Popover.Title>
          <Popover.Root defaultOpen>
            <Popover.Trigger>Inner</Popover.Trigger>
            <Popover.Popup data-testid="inner">
              <Popover.Title>Inner</Popover.Title>
              <Menu.Root defaultOpen>
                <Menu.Trigger>Actions</Menu.Trigger>
                <Menu.Popup data-testid="menu">
                  <Menu.Item>Rename</Menu.Item>
                </Menu.Popup>
              </Menu.Root>
            </Popover.Popup>
          </Popover.Root>
        </Popover.Popup>
      </Popover.Root>,
    );
    await act(flushTasks);
    expect(calls).toEqual(["outer", "inner", "menu"]);
    for (const id of ["outer", "inner", "menu"]) {
      expect(screen.getByTestId(id).matches(":popover-open")).toBe(true);
    }
  });
});

describe("createLayerGate", () => {
  it("runs queued shows after the layer is shown, once, and keeps them while it is hidden", () => {
    const element = document.createElement("div");
    document.body.append(element);
    onCleanup(() => element.remove());
    let shown = false;
    const gate = createLayerGate({ current: element }, { current: () => shown });
    const run = vi.fn();
    gate.afterShow(run);
    gate.flush();
    expect(run).not.toHaveBeenCalled();
    shown = true;
    gate.flush();
    gate.flush();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("a cancelled entry never runs", () => {
    const gate = createLayerGate({ current: document.body }, { current: () => true });
    const run = vi.fn();
    const cancel = gate.afterShow(run);
    cancel();
    gate.flush();
    expect(run).not.toHaveBeenCalled();
  });
});
