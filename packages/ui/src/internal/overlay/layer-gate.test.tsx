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
import type { LayerDriver } from "./layer-gate.js";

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

/** A driver ref with `isShown`; `stepOut` records nothing unless given. */
function driver(
  isShown: () => boolean,
  stepOut: (element: HTMLElement) => void = () => {},
  hiddenByLayerShow = true,
): { current: LayerDriver<HTMLElement> } {
  return { current: { isShown, stepOut, hiddenByLayerShow } };
}

describe("createLayerGate", () => {
  it("runs queued shows after the layer is shown, once, and keeps them while it is hidden", () => {
    const element = document.createElement("div");
    document.body.append(element);
    onCleanup(() => element.remove());
    let shown = false;
    const gate = createLayerGate(
      { current: element },
      driver(() => shown),
    );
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
    const gate = createLayerGate(
      { current: document.body },
      driver(() => true),
    );
    const run = vi.fn();
    const cancel = gate.afterShow(run);
    cancel();
    gate.flush();
    expect(run).not.toHaveBeenCalled();
  });

  /** A connected element with a test id, removed after the row. */
  function element(id: string): HTMLElement {
    const node = document.createElement("div");
    node.dataset.testid = id;
    document.body.append(node);
    onCleanup(() => node.remove());
    return node;
  }

  it("stepOutNested steps the deepest popups out first, and only shown ones (#258)", () => {
    const shown = new Set(["inner", "deepest", "dialog"]);
    const steps: string[] = [];
    const make = (id: string, hiddenByLayerShow = true) =>
      createLayerGate(
        { current: element(id) },
        driver(
          () => shown.has(id),
          (node) => {
            steps.push(node.dataset.testid ?? "");
            shown.delete(id);
          },
          hiddenByLayerShow,
        ),
      );
    const outer = make("outer");
    const inner = make("inner");
    const deepest = make("deepest");
    const dialog = make("dialog", false);
    const hidden = make("hidden");
    outer.adopt(inner);
    outer.adopt(dialog);
    outer.adopt(hidden);
    inner.adopt(deepest);
    // Before the layer's show: popovers only, a dialog passed through.
    outer.stepOutNested(true);
    expect(steps).toEqual(["deepest", "inner"]);
    // At the layer's hide: dialogs too.
    outer.stepOutNested(false);
    expect(steps).toEqual(["deepest", "inner", "dialog"]);
  });

  it("rejoinNested runs the rejoin each nested popup left, and drops a removed one (#258)", () => {
    const outer = createLayerGate(
      { current: element("outer") },
      driver(() => true),
    );
    const kept = createLayerGate(
      { current: element("kept") },
      driver(() => false),
    );
    const goneElement = element("gone");
    const gone = createLayerGate(
      { current: goneElement },
      driver(() => false),
    );
    const disconnected = createLayerGate(
      { current: element("disconnected") },
      driver(() => false),
    );
    const rejoins: string[] = [];
    kept.setRejoin(() => rejoins.push("kept"));
    gone.setRejoin(() => rejoins.push("gone"));
    outer.adopt(kept);
    outer.adopt(gone);
    outer.adopt(disconnected);
    // An effect cleanup clears it (a hidden <Activity>): nothing to run.
    disconnected.setRejoin(null);
    goneElement.remove();
    outer.rejoinNested();
    expect(rejoins).toEqual(["kept"]);
    expect(kept.connected()).toBe(true);
    expect(gone.connected()).toBe(false);
  });

  it("adopt prunes the gates of removed elements while the layer stays shown (#258 review, S2)", () => {
    const outer = createLayerGate(
      { current: element("outer") },
      driver(() => true),
    );
    // Nested Popups mounting and unmounting one after another while the layer stays shown (a
    // Menu per row of a list in an open Drawer): fake layers that count the walks' visits.
    let removedVisits = 0;
    for (let i = 0; i < 1000; i++) {
      outer.adopt({
        connected: () => {
          removedVisits += 1;
          return false;
        },
        stepOut: () => {},
        rejoin: () => {},
      });
    }
    const visitsWhileAdopting = removedVisits;
    removedVisits = 0;
    const rejoin = vi.fn();
    outer.adopt({ connected: () => true, stepOut: () => {}, rejoin });
    outer.rejoinNested();
    expect(rejoin).toHaveBeenCalledTimes(1);
    // The walk visits only what the last amortised prune left: a bounded number.
    expect(removedVisits).toBeLessThan(32);
    // Amortised: about one visit per adopt.
    expect(visitsWhileAdopting).toBeLessThan(2000);
  });
});
