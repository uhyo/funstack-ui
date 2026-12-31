// #247: the show order of nested popups (layer-gate.ts, design/nested-popups.md 1). The jsdom shims
// do not run the show half of "hide all popovers until",
// so these rows pin the order of the platform calls: a popup open on mount inside a container
// that opens in the same commit is shown after the container. The effect of the wrong order (the
// nested popup hidden and a dismissal reported) is in nested-open-on-mount.browser.test.tsx.
import { act, render, screen } from "@testing-library/react";
import { Activity } from "react";
import { describe, expect, it, vi } from "vitest";
import { onCleanup } from "../../__tests__/cleanups.js";
import { flushTasks } from "../../__tests__/helpers.js";
import { Combobox } from "../../combobox/index.js";
import { Dialog } from "../../dialog/index.js";
import { Menu } from "../../menu/index.js";
import { NavigationMenu } from "../../navigation-menu/index.js";
import { Popover } from "../../popover/index.js";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createLayerGate,
  createPanelGate,
  hideLayer,
  HIDDEN_ATTRIBUTE_PANEL,
} from "./layer-gate.js";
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

  it("markReturning marks only a popup that was shown since it was committed open (#278)", () => {
    let shown = false;
    const gate = createLayerGate(
      { current: element("popup") },
      driver(() => shown),
    );
    // Never shown (it waits in a closed panel).
    gate.commit(true);
    gate.markReturning();
    expect(gate.returning()).toBe(false);
    // Shown by the library, then hidden by something else (a fact).
    gate.shown();
    gate.markReturning();
    expect(gate.returning()).toBe(true);
    // Committed closed and open again: a new open, not shown yet.
    gate.commit(false);
    expect(gate.returning()).toBe(false);
    gate.commit(true);
    gate.markReturning();
    expect(gate.returning()).toBe(false);
    // Found shown by a run (opened natively before hydration), then hidden.
    shown = true;
    gate.commit(true);
    shown = false;
    gate.markReturning();
    expect(gate.returning()).toBe(true);
  });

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

describe("closing walks and the fact-hide helper (#259)", () => {
  /** A connected element with a test id, removed after the row. */
  function element(id: string): HTMLElement {
    const node = document.createElement("div");
    node.dataset.testid = id;
    document.body.append(node);
    onCleanup(() => node.remove());
    return node;
  }

  /**
   * A gate over a fresh element, shown while its id is in `shown`, recording into `log`. `kind`:
   * a popup that returns (`"popup"`), a menu (`"menu"`: `"closes"`, #263) or a submenu
   * (`"submenu"`: `"closes-with-layer"`). (A popup that closes with its layer but steps out
   * otherwise, the submenu before #263, is no longer expressible: `WhenHidden` has no such kind.)
   */
  function layer(
    id: string,
    shown: Set<string>,
    log: string[],
    kind: "popup" | "menu" | "submenu" = "popup",
  ): ReturnType<typeof createLayerGate> {
    const node = element(id);
    const gate = createLayerGate(
      { current: node },
      {
        current: {
          isShown: () => shown.has(id),
          stepOut: () => {
            log.push(`step out ${id}`);
            shown.delete(id);
          },
          hiddenByLayerShow: true,
          close:
            kind === "popup"
              ? undefined
              : (_element, isShown, direct) => {
                  log.push(`close ${id}${isShown ? "" : " (hidden)"}${direct ? " directly" : ""}`);
                  shown.delete(id);
                },
          whenHidden: () => (kind === "submenu" ? "closes-with-layer" : "closes"),
        },
      },
    );
    gate.see(node);
    return gate;
  }

  it("a closing walk closes a 'closes with its layer' popup and steps out the others, the deepest first", () => {
    const shown = new Set(["menu", "submenu", "popover", "inner"]);
    const log: string[] = [];
    const menu = layer("menu", shown, log);
    const submenu = layer("submenu", shown, log, "submenu");
    const popover = layer("popover", shown, log);
    const inner = layer("inner", shown, log);
    menu.adopt(submenu);
    menu.adopt(popover);
    // A popover inside the submenu steps out before the submenu closes.
    submenu.adopt(inner);
    menu.closeNested();
    expect(log).toEqual(["step out inner", "close submenu", "step out popover"]);
    expect(submenu.steppedOut()).toBe(false);
    expect(popover.steppedOut()).toBe(true);
  });

  it("a stepping walk steps out both when neither closes when hidden", () => {
    const shown = new Set(["menu", "first", "popover"]);
    const log: string[] = [];
    const menu = layer("menu", shown, log);
    const first = layer("first", shown, log);
    const popover = layer("popover", shown, log);
    menu.adopt(first);
    menu.adopt(popover);
    menu.stepOutNested(false);
    expect(log).toEqual(["step out first", "step out popover"]);
    expect(first.steppedOut()).toBe(true);
    // Shown again: no longer stepped out.
    shown.add("first");
    first.shown();
    expect(first.steppedOut()).toBe(false);
  });

  it("a menu never steps out: a step out asked of it closes it directly, its submenu directly first (#263)", () => {
    const shown = new Set(["menu", "submenu", "popover"]);
    const log: string[] = [];
    const menu = layer("menu", shown, log, "menu");
    const submenu = layer("submenu", shown, log, "submenu");
    const popover = layer("popover", shown, log);
    menu.adopt(submenu);
    menu.adopt(popover);
    // A panel that closes, or a boundary that hid it, asks the menu to step out.
    menu.stepOut(false);
    expect(log).toEqual(["close submenu directly", "step out popover", "close menu directly"]);
    // Hidden with its surroundings while open in state, until shown again or found closed: a
    // controlled parent may refuse the close, and the pending-open closes must not act on it.
    expect(menu.steppedOut()).toBe(true);
    expect(submenu.steppedOut()).toBe(true);
    menu.shown();
    expect(menu.steppedOut()).toBe(false);
  });

  it("a popup that closes only sometimes (an interest Popover) is asked when the step out comes (#263)", () => {
    const shown = new Set(["dialog", "popover"]);
    const log: string[] = [];
    const node = element("popover");
    let interest = false;
    const popover = createLayerGate(
      { current: node },
      {
        current: {
          isShown: () => shown.has("popover"),
          stepOut: () => {
            log.push("step out popover");
            shown.delete("popover");
          },
          hiddenByLayerShow: true,
          close: (_element, _shown, direct) => {
            log.push(`close popover${direct ? " directly" : ""}`);
            shown.delete("popover");
          },
          whenHidden: () => (interest ? "closes" : "returns"),
        },
      },
    );
    popover.see(node);
    const dialog = layer("dialog", shown, log);
    dialog.adopt(popover);
    dialog.closeNested();
    expect(log).toEqual(["step out popover"]);
    shown.add("popover");
    interest = true;
    dialog.closeNested();
    expect(log).toEqual(["step out popover", "close popover directly"]);
  });

  it("a container's closing walk closes a menu inside it directly, and its submenu (#263)", () => {
    const shown = new Set(["dialog", "menu", "submenu"]);
    const log: string[] = [];
    const dialog = layer("dialog", shown, log);
    const menu = layer("menu", shown, log, "menu");
    const submenu = layer("submenu", shown, log, "submenu");
    dialog.adopt(menu);
    menu.adopt(submenu);
    dialog.closeNested();
    expect(log).toEqual(["close submenu directly", "close menu directly"]);
  });

  it("a menu's own closing walk leaves its submenu to the menu's hide: not direct (#259)", () => {
    const shown = new Set(["menu", "submenu"]);
    const log: string[] = [];
    const menu = layer("menu", shown, log, "menu");
    const submenu = layer("submenu", shown, log, "submenu");
    menu.adopt(submenu);
    menu.closeNested();
    expect(log).toEqual(["close submenu"]);
  });

  it("a panel that closes closes the menu inside it (#263)", () => {
    const shown = new Set(["menu"]);
    const log: string[] = [];
    const panelElement = element("panel");
    let open = true;
    const panel = createPanelGate(() => open);
    panel.setElement(panelElement);
    const menu = layer("menu", shown, log, "menu");
    panel.adopt(menu);
    panel.sync();
    open = false;
    panel.sync();
    expect(log).toEqual(["close menu directly"]);
  });

  it("a closing walk reaches a hidden submenu too (it may still be open in state)", () => {
    const shown = new Set<string>();
    const log: string[] = [];
    const menu = layer("menu", shown, log);
    const submenu = layer("submenu", shown, log, "submenu");
    menu.adopt(submenu);
    menu.closeNested();
    expect(log).toEqual(["close submenu (hidden)"]);
  });

  it("hideLayer steps out what is shown inside before the hide", () => {
    const shown = new Set(["outer", "inner"]);
    const log: string[] = [];
    const outer = layer("outer", shown, log);
    const inner = layer("inner", shown, log);
    outer.adopt(inner);
    const node = screen.getByTestId("outer");
    node.hidePopover = () => log.push("hidePopover outer");
    hideLayer(node);
    expect(log).toEqual(["step out inner", "hidePopover outer"]);
    // An element without a gate (JS-free mode) is only hidden.
    const plain = element("plain");
    plain.hidePopover = () => log.push("hidePopover plain");
    hideLayer(plain);
    expect(log.at(-1)).toBe("hidePopover plain");
  });

  it("closedOrRemoved: closed, or removed with the layers around it up to a closed one", () => {
    const shown = new Set(["menu", "submenu"]);
    const log: string[] = [];
    const menu = layer("menu", shown, log);
    const submenu = layer("submenu", shown, log);
    submenu.setOuter(menu);
    menu.commit(true);
    expect(submenu.closedOrRemoved()).toBe(false);
    screen.getByTestId("submenu").remove();
    // Removed while its menu is shown (the consumer unmounted it): not a close.
    expect(submenu.closedOrRemoved()).toBe(false);
    // The menu only stepped out (hidden, still open in state): a removal, not a close
    // (review of #259, N2).
    shown.delete("menu");
    expect(submenu.closedOrRemoved()).toBe(false);
    menu.commit(false);
    expect(submenu.closedOrRemoved()).toBe(true);
    // The whole tree left the page: nothing closed in the document.
    screen.getByTestId("menu").remove();
    expect(submenu.closedOrRemoved()).toBe(false);
  });
});

describe("a menu closes when what is around it hides (#263)", () => {
  type OnOpenChange = (open: boolean, details: { reason: string }) => void;

  function Actions({ onOpenChange }: { onOpenChange: OnOpenChange }) {
    return (
      <Menu.Root defaultOpen onOpenChange={onOpenChange}>
        <Menu.Trigger data-testid="menu-trigger">Actions</Menu.Trigger>
        <Menu.Popup data-testid="menu">
          <Menu.Item>Rename</Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    );
  }

  it("a keepMounted Popover closed through its state: one dismissal, closed at the reopen", async () => {
    const onOpenChange = vi.fn<OnOpenChange>();
    const onPopover = vi.fn<OnOpenChange>();
    const ui = (open: boolean) => (
      <Popover.Root open={open} onOpenChange={onPopover}>
        <Popover.Trigger>Filters</Popover.Trigger>
        <Popover.Popup data-testid="popover" keepMounted>
          <Popover.Title>Filters</Popover.Title>
          <Actions onOpenChange={onOpenChange} />
        </Popover.Popup>
      </Popover.Root>
    );
    const { rerender } = render(ui(true));
    await act(flushTasks);
    expect(screen.getByTestId("menu").matches(":popover-open")).toBe(true);
    rerender(ui(false));
    await act(flushTasks);
    expect(screen.getByTestId("menu").matches(":popover-open")).toBe(false);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "dismiss" }),
    );
    expect(screen.getByTestId("menu-trigger")).not.toHaveAttribute("data-open");
    rerender(ui(true));
    await act(flushTasks);
    expect(screen.getByTestId("popover").matches(":popover-open")).toBe(true);
    expect(screen.getByTestId("menu").matches(":popover-open")).toBe(false);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    // The container's own state was the parent's: nothing reported for it.
    expect(onPopover).not.toHaveBeenCalled();
  });

  it("a consumer <Activity> that hides it: one dismissal, still closed when visible again", async () => {
    const onOpenChange = vi.fn<OnOpenChange>();
    const ui = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <Actions onOpenChange={onOpenChange} />
      </Activity>
    );
    const { rerender } = render(ui("visible"));
    await act(flushTasks);
    expect(screen.getByTestId("menu").matches(":popover-open")).toBe(true);
    rerender(ui("hidden"));
    await act(flushTasks);
    expect(screen.getByTestId("menu").matches(":popover-open")).toBe(false);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "dismiss" }),
    );
    rerender(ui("visible"));
    await act(flushTasks);
    expect(screen.getByTestId("menu").matches(":popover-open")).toBe(false);
    expect(screen.getByTestId("menu-trigger")).not.toHaveAttribute("data-open");
    expect(onOpenChange).toHaveBeenCalledTimes(1);
  });

  it("a Popover beside it keeps stepping out: no call, back with its container", async () => {
    const onOpenChange = vi.fn<OnOpenChange>();
    const ui = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <Popover.Root defaultOpen onOpenChange={onOpenChange}>
          <Popover.Trigger>Dates</Popover.Trigger>
          <Popover.Popup data-testid="dates">
            <Popover.Title>Dates</Popover.Title>
          </Popover.Popup>
        </Popover.Root>
      </Activity>
    );
    const { rerender } = render(ui("visible"));
    await act(flushTasks);
    rerender(ui("hidden"));
    await act(flushTasks);
    expect(screen.getByTestId("dates").matches(":popover-open")).toBe(false);
    rerender(ui("visible"));
    await act(flushTasks);
    expect(screen.getByTestId("dates").matches(":popover-open")).toBe(true);
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe("an open after a close that came while stepped out (review of #259, S1; #278)", () => {
  it("a NavigationMenu panel closed by a boundary, opened again by its Trigger: focus leaving cancels the pending open", async () => {
    // The boundary hides it once (no second walk finds it hidden), so only the commit that finds
    // it closed ends "stepped out"; still set, the pending open would be left to open.
    const action = vi.fn<(open: boolean) => void>();
    let resolve = () => {};
    const ui = (mode: "visible" | "hidden") => (
      <>
        <button type="button" data-testid="elsewhere">
          Elsewhere
        </button>
        <Activity mode={mode}>
          <NavigationMenu.Root aria-label="Main">
            <NavigationMenu.List>
              <NavigationMenu.Item
                defaultOpen
                openChangeAction={async (open) => {
                  action(open);
                  if (open) await new Promise<void>((r) => (resolve = r));
                }}
              >
                <NavigationMenu.Trigger data-testid="trigger">Products</NavigationMenu.Trigger>
                <NavigationMenu.Popup data-testid="panel">
                  <NavigationMenu.Link href="#a">A</NavigationMenu.Link>
                </NavigationMenu.Popup>
              </NavigationMenu.Item>
            </NavigationMenu.List>
          </NavigationMenu.Root>
        </Activity>
      </>
    );
    const { rerender } = render(ui("visible"));
    await act(flushTasks);
    expect(screen.getByTestId("panel").matches(":popover-open")).toBe(true);
    rerender(ui("hidden"));
    await act(flushTasks);
    expect(screen.getByTestId("panel").matches(":popover-open")).toBe(false);
    // The boundary's close, a fact, told to the only callback (conventions 3.9.1).
    expect(action.mock.calls).toEqual([[false]]);
    action.mockClear();
    rerender(ui("visible"));
    await act(flushTasks);
    const trigger = screen.getByTestId("trigger");
    act(() => trigger.focus());
    await act(async () => trigger.click());
    expect(action.mock.calls).toEqual([[true]]);
    await act(async () => screen.getByTestId("elsewhere").focus());
    await act(async () => resolve());
    await act(flushTasks);
    expect(action.mock.calls).toEqual([[true], [false]]);
    expect(screen.getByTestId("panel").matches(":popover-open")).toBe(false);
  });
});

describe("the gate of a panel layer (#259)", () => {
  function setup() {
    const node = document.createElement("div");
    document.body.append(node);
    onCleanup(() => node.remove());
    let open = false;
    let outerShown = true;
    const outer = createLayerGate(
      { current: document.body },
      driver(() => outerShown),
    );
    const panel = createPanelGate(() => open);
    panel.setElement(node);
    panel.setOuter(outer);
    return {
      panel,
      setOpen: (next: boolean) => (open = next),
      setOuterShown: (next: boolean) => (outerShown = next),
    };
  }

  it("is shown only while it is open and its own layer is shown", () => {
    const { panel, setOpen, setOuterShown } = setup();
    expect(panel.isShown()).toBe(false);
    setOpen(true);
    expect(panel.isShown()).toBe(true);
    setOuterShown(false);
    expect(panel.isShown()).toBe(false);
    // A panel closes nothing of its own.
    expect(panel.closedOrRemoved()).toBe(false);
  });

  it("an until-found panel walks when the attribute goes, not at `beforematch` (review of #259, N1)", async () => {
    const node = document.createElement("div");
    node.setAttribute("hidden", "until-found");
    document.body.append(node);
    onCleanup(() => node.remove());
    const walks: boolean[] = [];
    const stop = HIDDEN_ATTRIBUTE_PANEL.watch(node, () =>
      walks.push(HIDDEN_ATTRIBUTE_PANEL.isOpen(node)),
    );
    onCleanup(stop);
    // The browser's order: the event first (its listeners run, microtasks included), then the
    // attribute is removed.
    node.dispatchEvent(new Event("beforematch"));
    await Promise.resolve();
    expect(walks).toEqual([]);
    node.removeAttribute("hidden");
    await Promise.resolve();
    expect(walks).toEqual([true]);
  });

  it("holds back a queued show until it opens, then runs it as a first open (not quietly)", () => {
    const { panel, setOpen } = setup();
    const quietAtRun: boolean[] = [];
    panel.afterShow(() => quietAtRun.push(panel.returnsQuietly()));
    panel.sync();
    expect(quietAtRun).toEqual([]);
    setOpen(true);
    panel.sync();
    // The run reads `returnsQuietly()`: true, so a popup that returns is quiet; a first open is
    // told apart by the popup itself (it was not stepped out).
    expect(quietAtRun).toEqual([true]);
    expect(panel.returnsQuietly()).toBe(false);
    panel.sync();
    expect(quietAtRun).toEqual([true]);
  });

  it("passes a step out and a rejoin on to the popups inside; a closing panel steps them out", () => {
    const { panel, setOpen } = setup();
    setOpen(true);
    panel.sync();
    const calls: string[] = [];
    const nested = {
      connected: () => true,
      stepOut: (popoversOnly: boolean) => calls.push(`step out ${popoversOnly}`),
      rejoin: () => calls.push(`rejoin quiet=${panel.returnsQuietly()}`),
    };
    panel.adopt(nested);
    panel.stepOut(true);
    panel.rejoin();
    expect(calls).toEqual(["step out true", "rejoin quiet=false"]);
    calls.length = 0;
    setOpen(false);
    panel.sync();
    expect(calls).toEqual(["step out false"]);
    calls.length = 0;
    // Opening again: the popups inside re-join, quietly.
    setOpen(true);
    panel.sync();
    expect(calls).toEqual(["rejoin quiet=true"]);
    // A rejoin asked while it is closed does nothing.
    calls.length = 0;
    setOpen(false);
    panel.sync();
    calls.length = 0;
    panel.rejoin();
    expect(calls).toEqual([]);
  });
});

describe("no library-mode hidePopover() on a layer outside the helper (#259)", () => {
  // nested-popups.md 2.4, "Every hide, not only the apply effect's": a library hide of a layer that
  // bypasses `hideLayer` would let "hide all popovers until" dismiss the popups inside it. Every
  // `hidePopover()` / `togglePopover()` call that remains is counted per file, with the reason it
  // may stay (review of #259, N3: a new call in a listed file fails too).
  //
  // Limit: a dialog's `close()` / `requestClose()` is not counted. A dialog's library close runs
  // in its apply effect after the walk; its fact closes (`requestClose()`, a Drawer's swipe, the
  // JS dismissals) step out what is inside in the commit that adopts the fact (3.9.16), and
  // `close()` hides no popover, so there is nothing for "hide all popovers until" to dismiss.
  const allowed: Record<string, { readonly calls: number; readonly why: string }> = {
    "internal/overlay/layer-gate.ts": { calls: 1, why: "the helper itself" },
    "internal/overlay/use-popover-popup.ts": {
      calls: 3,
      why: "the apply effect's own hide and the step out (the walk ran before both), JS-free mode",
    },
    "internal/overlay/dialog-show-hides.ts": {
      calls: 1,
      why: "a library dialog's show hides other stacks: the platform's hide by hand, not a layer hidden by its owner (conventions 3.9.2.4, 3.9.16.2.2)",
    },
    "popover/popover-close.tsx": { calls: 1, why: "JS-free mode (no layer)" },
    "navigation-menu/navigation-menu-link.tsx": { calls: 1, why: "JS-free mode (no layer)" },
    "tooltip/use-tooltip-interaction.ts": { calls: 3, why: "a Tooltip is not a layer" },
    "toast/toast-viewport.tsx": { calls: 2, why: "the toast region is not a layer" },
  };
  it("every call is the helper's or counted", () => {
    const src = join(dirname(fileURLToPath(import.meta.url)), "../..");
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return entry.name === "__tests__" ? [] : walk(path);
        return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
      });
    const found: Record<string, number> = {};
    for (const file of walk(src)) {
      const code = readFileSync(file, "utf8")
        .split("\n")
        .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
        .join("\n");
      const calls = code.match(/\.(hidePopover|togglePopover)\(/g)?.length ?? 0;
      if (calls > 0) found[relative(src, file).split(sep).join("/")] = calls;
    }
    expect(found).toEqual(
      Object.fromEntries(Object.entries(allowed).map(([file, { calls }]) => [file, calls])),
    );
  });
});
