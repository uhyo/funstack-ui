// #259: panels are layers. `Accordion.Panel`, `Collapsible.Panel` (a closed `<details>`) and a
// `Tabs.Panel` with `keepMounted="until-found"` hide content whose effects keep running, so a
// popup inside cannot notice; the platform leaves it in the top layer, not rendered, taking the
// next Escape (a modal Dialog keeping the page inert). Each panel gives its content a gate
// (layer-gate.ts `usePanelLayer`; nested-popups.md 4): a popup open inside steps
// out when the panel closes, open in state and reported to nobody, and comes back without moving
// focus when it opens (a modal Dialog takes focus); a popup open on mount inside a closed panel is
// shown when it opens. In library mode and in JS-free mode (the browser toggles the `<details>`).
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { addStyle, flushFor, settle } from "../../__tests__/browser-helpers.js";
import { Accordion } from "../../accordion/index.js";
import { Collapsible } from "../../collapsible/index.js";
import { Combobox } from "../../combobox/index.js";
import { Dialog } from "../../dialog/index.js";
import { Menu } from "../../menu/index.js";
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

interface NestedCase {
  readonly name: string;
  readonly render: (onOpenChange: OnOpenChange, defaultOpen?: boolean) => ReactNode;
  readonly modal?: boolean;
  /** `"closes"`: a menu closes, reported as a dismissal, instead of stepping out (#263). */
  readonly whenHidden?: WhenHidden;
}

const POPOVER: NestedCase = {
  name: "Popover",
  render: (onOpenChange, defaultOpen = true) => (
    <Popover.Root defaultOpen={defaultOpen} onOpenChange={onOpenChange}>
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
  render: (onOpenChange, defaultOpen = true) => (
    <Dialog.Root defaultOpen={defaultOpen} modal={modal} onOpenChange={onOpenChange}>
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
  {
    name: "Menu",
    whenHidden: "closes",
    render: (onOpenChange) => (
      <Menu.Root defaultOpen onOpenChange={onOpenChange}>
        <Menu.Trigger data-testid="inner-trigger">Actions</Menu.Trigger>
        <Menu.Popup data-testid="inner">
          <Menu.Item>Rename</Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    ),
  },
  dialogCase(false),
  dialogCase(true),
];

interface PanelCase {
  readonly name: string;
  /** Renders the panel open (unless `startClosed`), with `inner` inside it. */
  readonly render: (inner: ReactNode, startClosed: boolean) => ReactNode;
  /** Closes it, then opens it again; neither moves focus nor presses outside the popup. */
  readonly close: () => Promise<void>;
  readonly open: () => Promise<void>;
  readonly jsFree?: boolean;
}

const control = { set: (_value: string | null) => {} };

/** A click that is no press (`click()`): no light dismiss of the popup open inside. */
const clickOf = (id: string) => async () => {
  await act(async () => byId(id).click());
};
const setTo = (value: string | null) => async () => {
  await act(async () => control.set(value));
};

const PANELS: readonly PanelCase[] = [
  {
    name: "Collapsible.Panel closed by its Trigger",
    render: (inner, startClosed) => (
      <Collapsible.Root defaultOpen={!startClosed}>
        <Collapsible.Trigger data-testid="panel-trigger">More</Collapsible.Trigger>
        <Collapsible.Panel>{inner}</Collapsible.Panel>
      </Collapsible.Root>
    ),
    close: clickOf("panel-trigger"),
    open: clickOf("panel-trigger"),
  },
  {
    name: "Collapsible.Panel in JS-free mode (the browser toggles the <details>)",
    jsFree: true,
    // Closed at first: in JS-free mode the server renders it closed and the browser owns it.
    render: (inner) => (
      <Collapsible.Root>
        <Collapsible.Trigger data-testid="panel-trigger">More</Collapsible.Trigger>
        <Collapsible.Panel>{inner}</Collapsible.Panel>
      </Collapsible.Root>
    ),
    close: clickOf("panel-trigger"),
    open: clickOf("panel-trigger"),
  },
  {
    name: "Accordion.Panel closed by its Trigger",
    render: (inner, startClosed) => (
      <Accordion.Root defaultValue={startClosed ? [] : ["a"]}>
        <Accordion.Item value="a">
          <Accordion.Trigger data-testid="panel-trigger">A</Accordion.Trigger>
          <Accordion.Panel>{inner}</Accordion.Panel>
        </Accordion.Item>
      </Accordion.Root>
    ),
    close: clickOf("panel-trigger"),
    open: clickOf("panel-trigger"),
  },
  {
    name: "Accordion.Panel closed by another item opening (exclusive)",
    render: function Exclusive(inner, startClosed) {
      return <ExclusiveAccordion inner={inner} startClosed={startClosed} />;
    },
    close: clickOf("other-trigger"),
    open: clickOf("panel-trigger"),
  },
  {
    name: "Accordion.Panel closed by the controlled value",
    render: (inner, startClosed) => <ControlledAccordion inner={inner} startClosed={startClosed} />,
    close: setTo(null),
    open: setTo("a"),
  },
  {
    name: "Accordion.Panel in JS-free mode",
    jsFree: true,
    render: (inner) => (
      <Accordion.Root>
        <Accordion.Item value="a">
          <Accordion.Trigger data-testid="panel-trigger">A</Accordion.Trigger>
          <Accordion.Panel>{inner}</Accordion.Panel>
        </Accordion.Item>
      </Accordion.Root>
    ),
    close: clickOf("panel-trigger"),
    open: clickOf("panel-trigger"),
  },
  {
    name: 'Tabs.Panel keepMounted="until-found" switched away',
    render: (inner, startClosed) => <UntilFoundTabs inner={inner} startClosed={startClosed} />,
    close: setTo("b"),
    open: setTo("a"),
  },
];

function ExclusiveAccordion({ inner, startClosed }: { inner: ReactNode; startClosed: boolean }) {
  return (
    <Accordion.Root exclusive defaultValue={startClosed ? null : "a"}>
      <Accordion.Item value="a">
        <Accordion.Trigger data-testid="panel-trigger">A</Accordion.Trigger>
        <Accordion.Panel>{inner}</Accordion.Panel>
      </Accordion.Item>
      <Accordion.Item value="b">
        <Accordion.Trigger data-testid="other-trigger">B</Accordion.Trigger>
        <Accordion.Panel>Beta</Accordion.Panel>
      </Accordion.Item>
    </Accordion.Root>
  );
}

function ControlledAccordion({ inner, startClosed }: { inner: ReactNode; startClosed: boolean }) {
  const [value, setValue] = useState<string | null>(startClosed ? null : "a");
  control.set = setValue;
  return (
    <Accordion.Root exclusive value={value} valueChangeAction={setValue}>
      <Accordion.Item value="a">
        <Accordion.Trigger data-testid="panel-trigger">A</Accordion.Trigger>
        <Accordion.Panel>{inner}</Accordion.Panel>
      </Accordion.Item>
    </Accordion.Root>
  );
}

function UntilFoundTabs({ inner, startClosed }: { inner: ReactNode; startClosed: boolean }) {
  const [value, setValue] = useState(startClosed ? "b" : "a");
  control.set = (next) => setValue(next ?? "a");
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
      <Tabs.Panel value="a" keepMounted="until-found" data-testid="panel-a">
        {inner}
      </Tabs.Panel>
      <Tabs.Panel value="b" keepMounted="until-found">
        <button type="button">In B</button>
      </Tabs.Panel>
    </Tabs.Root>
  );
}

function harness(panel: PanelCase, inner: ReactNode, startClosed = false) {
  render(
    <>
      <button type="button" data-testid="elsewhere">
        Elsewhere
      </button>
      {panel.render(inner, startClosed)}
    </>,
  );
}

for (const panel of PANELS) {
  describe(`a popup open inside a ${panel.name} (#259)`, () => {
    for (const nested of NESTED) {
      if (nested.whenHidden === "closes") {
        it(`${nested.name}: closes with the panel, one dismissal; still closed when it opens (#263)`, async () => {
          const onOpenChange = vi.fn<OnOpenChange>();
          harness(panel, nested.render(onOpenChange));
          if (panel.jsFree === true) await panel.open();
          await settle(() => expect(isShown(query("inner"))).toBe(true));
          await panel.close();
          await settle(() => expect(onOpenChange).toHaveBeenCalledTimes(1));
          expect(onOpenChange).toHaveBeenCalledWith(
            false,
            expect.objectContaining({ reason: "dismiss" }),
          );
          expect(isShown(query("inner"))).toBe(false);
          expect(byId("inner-trigger")).not.toHaveAttribute("data-open");
          byId("elsewhere").focus();
          await panel.open();
          await flushFor(100);
          expect(isShown(query("inner"))).toBe(false);
          expect(onOpenChange).toHaveBeenCalledTimes(1);
          expect(document.activeElement).toBe(byId("elsewhere"));
        });
        continue;
      }
      it(`${nested.name}: steps out with the panel, no call; back without moving focus`, async () => {
        const onOpenChange = vi.fn<OnOpenChange>();
        harness(panel, nested.render(onOpenChange));
        // A JS-free panel starts closed (the server renders it so): the user opens it first.
        if (panel.jsFree === true) await panel.open();
        await settle(() => expect(isShown(query("inner"))).toBe(true));
        await panel.close();
        await flushFor(50);
        expect(isShown(query("inner"))).toBe(false);
        expect(document.querySelector(":modal")).toBeNull();
        expect(byId("inner-trigger")).toHaveAttribute("data-open");
        expect(onOpenChange).not.toHaveBeenCalled();
        // An Escape reaches no invisible popup.
        byId("elsewhere").focus();
        await userEvent.keyboard("{Escape}");
        await flushFor(50);
        expect(onOpenChange).not.toHaveBeenCalled();
        byId("elsewhere").focus();
        await panel.open();
        await settle(() => expect(isShown(query("inner"))).toBe(true));
        await flushFor(50);
        expect(onOpenChange).not.toHaveBeenCalled();
        if (nested.modal === true) {
          expect(byId("inner").matches(":modal")).toBe(true);
          expect(byId("inner").contains(document.activeElement)).toBe(true);
        } else {
          expect(document.activeElement).toBe(byId("elsewhere"));
        }
      });
    }

    for (const nested of [POPOVER, dialogCase(true)]) {
      it(`a ${nested.name} open on mount in the closed panel: not shown until the panel opens, then as at a first open (initial focus)`, async () => {
        const onOpenChange = vi.fn<OnOpenChange>();
        harness(panel, nested.render(onOpenChange), true);
        await flushFor(50);
        expect(isShown(query("inner"))).toBe(false);
        expect(document.querySelector(":modal")).toBeNull();
        expect(byId("inner-trigger")).toHaveAttribute("data-open");
        await panel.open();
        await settle(() => expect(isShown(query("inner"))).toBe(true));
        await flushFor(50);
        expect(onOpenChange).not.toHaveBeenCalled();
        // Not a return: the first show, with the platform's focusing steps.
        expect(byId("inner").contains(document.activeElement)).toBe(true);
      });
    }
  });
}

describe("panels revealed by the platform (#259)", () => {
  it("a <details> opened by script (as find-in-page does): the popup inside comes back", async () => {
    const onOpenChange = vi.fn<OnOpenChange>();
    harness(PANELS[0]!, POPOVER.render(onOpenChange));
    await settle(() => expect(isShown(query("inner"))).toBe(true));
    await PANELS[0]!.close();
    await flushFor(50);
    expect(isShown(query("inner"))).toBe(false);
    const details = byId("panel-trigger").closest("details")!;
    await act(async () => {
      details.open = true;
    });
    await settle(() => expect(isShown(query("inner"))).toBe(true));
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("an until-found Tabs.Panel revealed by beforematch: the popup inside comes back", async () => {
    const onOpenChange = vi.fn<OnOpenChange>();
    harness(PANELS[6]!, POPOVER.render(onOpenChange));
    await settle(() => expect(isShown(query("inner"))).toBe(true));
    await PANELS[6]!.close();
    await flushFor(50);
    expect(isShown(query("inner"))).toBe(false);
    // What the browser does for find-in-page: `beforematch` (its listeners and their microtasks
    // run), then the attribute goes, in a later step (review of #259, N1).
    const hidden = byId("panel-a");
    await act(async () => {
      hidden.dispatchEvent(new Event("beforematch", { bubbles: true }));
    });
    await act(async () => {
      hidden.removeAttribute("hidden");
    });
    await settle(() => expect(isShown(query("inner"))).toBe(true));
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe("a panel inside a popup, and a panel's CSS close (#259)", () => {
  it("a panel open inside a Dialog that is closed: nothing inside is shown until the Dialog is", async () => {
    const onOpenChange = vi.fn<OnOpenChange>();
    const dialog = { setOpen: (_open: boolean) => {} };
    function Host() {
      const [open, setOpen] = useState(false);
      dialog.setOpen = setOpen;
      return (
        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Popup data-testid="outer" keepMounted>
            <Dialog.Title>Settings</Dialog.Title>
            <Collapsible.Root defaultOpen>
              <Collapsible.Trigger>More</Collapsible.Trigger>
              <Collapsible.Panel>{POPOVER.render(onOpenChange)}</Collapsible.Panel>
            </Collapsible.Root>
          </Dialog.Popup>
        </Dialog.Root>
      );
    }
    render(<Host />);
    await flushFor(50);
    expect(isShown(query("inner"))).toBe(false);
    await act(async () => dialog.setOpen(true));
    await settle(() => {
      expect((byId("outer") as HTMLDialogElement).open).toBe(true);
      expect(isShown(query("inner"))).toBe(true);
    });
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("a popup that re-renders in the commit that closes its panel still returns without moving focus", async () => {
    // Its own apply effect runs before the panel's walk and finds the panel closed: it steps
    // out and waits on the panel's queue; the panel's next open shows it as a return.
    const onOpenChange = vi.fn<OnOpenChange>();
    const collapsible = { setOpen: (_open: boolean) => {} };
    function Host() {
      const [open, setOpen] = useState(true);
      collapsible.setOpen = setOpen;
      return (
        <>
          <button type="button" data-testid="elsewhere">
            Elsewhere
          </button>
          <Collapsible.Root open={open} openChangeAction={setOpen}>
            <Collapsible.Trigger>More</Collapsible.Trigger>
            <Collapsible.Panel>
              <Popover.Root defaultOpen onOpenChange={onOpenChange}>
                <Popover.Trigger data-testid="inner-trigger">Dates</Popover.Trigger>
                <Popover.Popup data-testid="inner">
                  <Popover.Title>Dates</Popover.Title>
                  <button type="button">{open ? "Apply" : "Apply (hidden)"}</button>
                </Popover.Popup>
              </Popover.Root>
            </Collapsible.Panel>
          </Collapsible.Root>
        </>
      );
    }
    render(<Host />);
    await settle(() => expect(isShown(query("inner"))).toBe(true));
    await act(async () => collapsible.setOpen(false));
    await flushFor(50);
    expect(isShown(query("inner"))).toBe(false);
    byId("elsewhere").focus();
    await act(async () => collapsible.setOpen(true));
    await settle(() => expect(isShown(query("inner"))).toBe(true));
    await flushFor(50);
    expect(document.activeElement).toBe(byId("elsewhere"));
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("a popup whose close is still held when its panel closes and opens again is not shown again (#279)", async () => {
    // The panel opens with no commit of the popup: its `rejoin` decides alone, and must see that
    // the request in flight asks for the close (conventions 3.9.15).
    let resolve = () => {};
    render(
      <Collapsible.Root defaultOpen>
        <Collapsible.Trigger>More</Collapsible.Trigger>
        <Collapsible.Panel data-testid="panel">
          <Popover.Root
            defaultOpen
            openChangeAction={async (open) => {
              if (!open) await new Promise<void>((r) => (resolve = r));
            }}
          >
            <Popover.Trigger>Dates</Popover.Trigger>
            <Popover.Popup data-testid="inner">
              <Popover.Title>Dates</Popover.Title>
              <Popover.Close data-testid="close">Close</Popover.Close>
            </Popover.Popup>
          </Popover.Root>
        </Collapsible.Panel>
      </Collapsible.Root>,
    );
    await settle(() => expect(isShown(query("inner"))).toBe(true));
    await act(async () => byId("close").click());
    await flushFor(50);
    // Held: the popup stays until the action settles.
    expect(isShown(query("inner"))).toBe(true);
    const details = byId("panel").closest("details")!;
    await act(async () => {
      details.open = false;
    });
    await settle(() => expect(isShown(query("inner"))).toBe(false));
    await flushFor(50);
    await act(async () => {
      details.open = true;
    });
    await flushFor(50);
    expect(isShown(query("inner"))).toBe(false);
    await act(async () => resolve());
    await flushFor(50);
    expect(isShown(query("inner"))).toBe(false);
  });

  it("during the panel's CSS close animation the popup is already out", async () => {
    addStyle(`
      details { interpolate-size: allow-keywords; }
      details::details-content {
        block-size: 0; overflow: clip;
        transition: block-size 400ms, content-visibility 400ms allow-discrete;
      }
      details[open]::details-content { block-size: auto; }
    `);
    const onOpenChange = vi.fn<OnOpenChange>();
    harness(PANELS[0]!, POPOVER.render(onOpenChange));
    await settle(() => expect(isShown(query("inner"))).toBe(true));
    await PANELS[0]!.close();
    await flushFor(20);
    expect(isShown(query("inner"))).toBe(false);
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
