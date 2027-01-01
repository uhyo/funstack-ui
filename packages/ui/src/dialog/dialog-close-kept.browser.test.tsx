// A Dialog inside a popover part that one press closes with it (#303; conventions 3.9.2.1,
// 3.9.16.2.1, design/components/dialog.md 2.5), with real input in Chromium, Firefox and WebKit.
// The popover's `toggle` and the dialog's `close` have no order in HTML: Chromium fires the
// `close` first, Firefox (and WebKit) the `toggle`, which hides (`keepMounted`) or unmounts the
// Dialog before its `close`. The Popup's `close` listener stays on the element until that event,
// so both facts are told in every engine, Popover then Dialog, and the Dialog is never stuck. No
// engine branch in any row. The gesture is a left click outside both (rows 9: a right or middle
// click, #306): not Escape, which
// Playwright's Firefox sends from page script, with microtasks that do not have real Firefox
// timing. The jsdom rows (an `<Activity>` hide, an unmount, the step out, a remount) are in
// dialog-close-kept.test.tsx.
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import { createPortal } from "react-dom";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { centre, mouse, touch } from "../__tests__/browser-commands.js";
import { addStyle, onCleanup, quietPeriod, settle } from "../__tests__/browser-helpers.js";
import { user } from "../__tests__/browser-user.js";
import { browserName } from "../__tests__/engine.js";
import { Drawer } from "../drawer/index.js";
import { EventLogProvider } from "../event-log/index.js";
import type { EventLogEntry } from "../event-log/index.js";
import { Popover } from "../popover/index.js";
import { Dialog } from "./index.js";
import { byKind } from "../__tests__/by-kind.js";

const byId = (id: string) => screen.getByTestId(id);
const query = (id: string) => screen.queryByTestId(id);
const shown = (id: string) => {
  const element = query(id);
  if (element === null) return false;
  return element.hasAttribute("popover")
    ? element.matches(":popover-open")
    : (element as HTMLDialogElement).open;
};

interface Details {
  readonly reason: string;
  readonly event?: Event | undefined;
}
type Handler = (open: boolean, details: Details) => void;

/** A shared log of closes, `[component, reason, event type]`, in the order they were told. */
function closes() {
  const order: [string, string, string | undefined][] = [];
  const handler =
    (name: string) =>
    (open: boolean, details: Details): void => {
      if (!open) order.push([name, details.reason, details.event?.type]);
    };
  return { order, handler };
}

beforeEach(() => {
  const suppress = (event: MouseEvent) => event.preventDefault();
  window.addEventListener("contextmenu", suppress);
  onCleanup(() => window.removeEventListener("contextmenu", suppress));
  // A middle click must not start autoscroll or paste anywhere.
  const noAux = (event: MouseEvent) => {
    if (event.button === 1) event.preventDefault();
  };
  window.addEventListener("mousedown", noAux);
  window.addEventListener("auxclick", noAux);
  onCleanup(() => {
    window.removeEventListener("mousedown", noAux);
    window.removeEventListener("auxclick", noAux);
  });
  addStyle(`
    [data-testid="outside"] { position: fixed; left: 0; bottom: 0; width: 120px; height: 40px; }
    [popover] { margin: 0; padding: 8px; border: 1px solid; }
    dialog { margin: 80px auto auto; padding: 16px; }
  `);
});

afterEach(async () => {
  await mouse.releaseHeld();
  await touch.releaseHeld();
});

async function clickOutside(button: "left" | "right" | "middle" = "left"): Promise<void> {
  const { x, y } = centre(byId("outside"));
  await act(async () => {
    await mouse.click(x, y, button);
  });
}

/** Waits for the closes of one gesture, then for anything late. */
async function settleCloses(order: readonly unknown[], count: number): Promise<void> {
  await settle(() => expect(order).toHaveLength(count));
  await quietPeriod(150, "a late or second fact");
}

const bothFacts = (event = "close") => [
  ["Popover", "dismiss", "beforetoggle"],
  ["Dialog", "dismiss", event],
];

/**
 * An uncontrolled Popover, open, with a non-modal `lightDismiss` Dialog inside. The Dialog is
 * open (`defaultOpen`) unless `dialogOpen` controls it.
 */
function Stack({
  onPopover,
  onDialog,
  popoverKeepMounted = false,
  dialogKeepMounted = false,
  closedBy = false,
  dialogOpen,
}: {
  onPopover: Handler;
  onDialog: Handler;
  popoverKeepMounted?: boolean;
  dialogKeepMounted?: boolean;
  closedBy?: boolean;
  dialogOpen?: { readonly open: boolean; readonly setOpen: (open: boolean) => void };
}) {
  const dialogProps =
    dialogOpen === undefined
      ? { defaultOpen: true, openChangeAction: byKind(undefined, onDialog) }
      : {
          open: dialogOpen.open,
          openChangeAction: byKind(
            (open: boolean) => dialogOpen.setOpen(open),
            (open: boolean, details: Details) => {
              dialogOpen.setOpen(open);
              onDialog(open, details);
            },
          ),
        };
  return (
    <>
      <div data-testid="outside" />
      <Popover.Root defaultOpen openChangeAction={byKind(undefined, onPopover)}>
        <Popover.Trigger data-testid="popover-trigger">Tools</Popover.Trigger>
        <Popover.Popup data-testid="popover" aria-label="Tools" keepMounted={popoverKeepMounted}>
          <Dialog.Root {...dialogProps} modal={false}>
            <Dialog.Trigger data-testid="dialog-trigger">Notes</Dialog.Trigger>
            <Dialog.Popup
              data-testid="dialog"
              aria-label="Notes"
              lightDismiss
              keepMounted={dialogKeepMounted}
              experimental_closedBy={closedBy}
            >
              notes
            </Dialog.Popup>
          </Dialog.Root>
        </Popover.Popup>
      </Popover.Root>
    </>
  );
}

describe("a dialog's close is heard after its popover part hid or removed it (#303)", () => {
  for (const closedBy of [false, true]) {
    it(`row ${closedBy ? 3 : 1}: a non-modal lightDismiss Dialog inside a Popover${closedBy ? " (experimental_closedBy)" : ""}, a click outside both: Popover, then Dialog with its close event`, async () => {
      const { order, handler } = closes();
      render(
        <Stack onPopover={handler("Popover")} onDialog={handler("Dialog")} closedBy={closedBy} />,
      );
      await settle(() => expect(shown("dialog")).toBe(true));
      await clickOutside();
      await settleCloses(order, 2);
      expect(order).toEqual(bothFacts());
      expect(shown("popover")).toBe(false);
    });
  }

  it("row 2: the Dialog controlled above the Popover: the parent hears false; the Popover opens again without it", async () => {
    const { order, handler } = closes();
    function Controlled() {
      const [open, setOpen] = useState(true);
      return (
        <Stack
          onPopover={handler("Popover")}
          onDialog={handler("Dialog")}
          dialogOpen={{ open, setOpen }}
        />
      );
    }
    render(<Controlled />);
    await settle(() => expect(shown("dialog")).toBe(true));
    await clickOutside();
    await settleCloses(order, 2);
    expect(order).toEqual(bothFacts());
    await user.click(byId("popover-trigger"));
    await settle(() => expect(shown("popover")).toBe(true));
    await quietPeriod(150, "the Dialog shown again");
    expect(shown("dialog")).toBe(false);
    expect(byId("dialog-trigger")).not.toHaveAttribute("data-open");
  });

  for (const dialogKeepMounted of [false, true]) {
    it(`row ${dialogKeepMounted ? 5 : 4}: a keepMounted Popover${dialogKeepMounted ? " and a keepMounted Dialog" : ""}: both facts; the Dialog does not come back with the Popover; its Trigger opens it`, async () => {
      const { order, handler } = closes();
      render(
        <Stack
          onPopover={handler("Popover")}
          onDialog={handler("Dialog")}
          popoverKeepMounted
          dialogKeepMounted={dialogKeepMounted}
        />,
      );
      await settle(() => expect(shown("dialog")).toBe(true));
      await clickOutside();
      await settleCloses(order, 2);
      expect(order).toEqual(bothFacts());
      expect(byId("dialog-trigger")).not.toHaveAttribute("data-open");
      await user.click(byId("popover-trigger"));
      await settle(() => expect(shown("popover")).toBe(true));
      await quietPeriod(150, "the Dialog shown again");
      expect(shown("dialog")).toBe(false);
      await user.click(byId("dialog-trigger"));
      await settle(() => expect(shown("dialog")).toBe(true));
      expect(byId("dialog-trigger")).toHaveAttribute("data-open");
      expect(order).toHaveLength(2);
    });
  }

  it("row 7: a JS-free Dialog inside a library Popover, under a provider, a click outside both: the Popover's close, then the Dialog's", async () => {
    const entries: [string, string, unknown, string][] = [];
    const log = (e: EventLogEntry) => {
      entries.push([e.component, e.kind, e.value, e.reason]);
    };
    render(
      <EventLogProvider onEvent={log}>
        <div data-testid="outside" />
        <Popover.Root defaultOpen>
          <Popover.Trigger>Tools</Popover.Trigger>
          <Popover.Popup data-testid="popover" aria-label="Tools">
            <Dialog.Root modal={false}>
              <Dialog.Trigger data-testid="dialog-trigger">Notes</Dialog.Trigger>
              <Dialog.Popup data-testid="dialog" aria-label="Notes" lightDismiss>
                notes
              </Dialog.Popup>
            </Dialog.Root>
          </Popover.Popup>
        </Popover.Root>
      </EventLogProvider>,
    );
    await settle(() => expect(shown("popover")).toBe(true));
    await user.click(byId("dialog-trigger"));
    await settle(() => expect(shown("dialog")).toBe(true));
    entries.length = 0;
    await clickOutside();
    await settleCloses(entries, 2);
    expect(entries).toEqual([
      ["Popover", "fact", false, "dismiss"],
      ["Dialog", "fact", false, "dismiss"],
    ]);
  });

  it("row 8: a non-modal Drawer in a keepMounted Popover: both facts; the Drawer does not come back; its Trigger opens it", async () => {
    const { order, handler } = closes();
    render(
      <>
        <div data-testid="outside" />
        <Popover.Root defaultOpen openChangeAction={byKind(undefined, handler("Popover"))}>
          <Popover.Trigger data-testid="popover-trigger">Tools</Popover.Trigger>
          <Popover.Popup data-testid="popover" aria-label="Tools" keepMounted>
            <Drawer.Root
              defaultOpen
              modal={false}
              openChangeAction={byKind(undefined, handler("Dialog"))}
            >
              <Drawer.Trigger data-testid="dialog-trigger">Filters</Drawer.Trigger>
              <Drawer.Popup data-testid="dialog" aria-label="Filters" lightDismiss>
                filters
              </Drawer.Popup>
            </Drawer.Root>
          </Popover.Popup>
        </Popover.Root>
      </>,
    );
    await settle(() => expect(shown("dialog")).toBe(true));
    await clickOutside();
    await settleCloses(order, 2);
    expect(order).toEqual(bothFacts());
    await user.click(byId("popover-trigger"));
    await settle(() => expect(shown("popover")).toBe(true));
    await quietPeriod(150, "the Drawer shown again");
    expect(shown("dialog")).toBe(false);
    await user.click(byId("dialog-trigger"));
    await settle(() => expect(shown("dialog")).toBe(true));
  });

  // A right or middle click outside both (#292, #306). The Dialog joins the outside press's
  // registry (`outside-press.ts`), so it is dismissed (a fact, named by the press) before the
  // Popover's hide, which would otherwise step it out with no fact and bring it back with the
  // Popover. Popover's fact first (synchronous in the press), the Dialog's at its `close`.
  for (const button of ["right", "middle"] as const) {
    const type = button === "right" ? "contextmenu" : "pointerdown";
    for (const popoverKeepMounted of [false, true]) {
      // An uncontrolled Dialog in an unmounting Popover mounts again with its `defaultOpen`.
      for (const controlled of popoverKeepMounted ? [true, false] : [true]) {
        it(`row 9: a ${button} click outside both, ${popoverKeepMounted ? "keepMounted" : "unmounting"} Popover, Dialog ${controlled ? "controlled above" : "uncontrolled"}: both facts, named by the ${type}; the Dialog does not come back (#306)`, async () => {
          const { order, handler } = closes();
          function Harness() {
            const [open, setOpen] = useState(true);
            return (
              <Stack
                onPopover={handler("Popover")}
                onDialog={handler("Dialog")}
                popoverKeepMounted={popoverKeepMounted}
                dialogOpen={controlled ? { open, setOpen } : undefined}
              />
            );
          }
          render(<Harness />);
          await settle(() => expect(shown("dialog")).toBe(true));
          await clickOutside(button);
          await settleCloses(order, 2);
          expect(order).toEqual([
            ["Popover", "dismiss", type],
            ["Dialog", "dismiss", type],
          ]);
          expect(shown("popover")).toBe(false);
          await user.click(byId("popover-trigger"));
          await settle(() => expect(shown("popover")).toBe(true));
          await quietPeriod(150, "the Dialog shown again");
          expect(shown("dialog")).toBe(false);
          expect(byId("dialog-trigger")).not.toHaveAttribute("data-open");
          expect(order).toHaveLength(2);
        });
      }
    }
  }

  it("row 11: a right click outside both, experimental_closedBy: both facts, named by the contextmenu (#306)", async () => {
    const { order, handler } = closes();
    render(<Stack onPopover={handler("Popover")} onDialog={handler("Dialog")} closedBy />);
    await settle(() => expect(shown("dialog")).toBe(true));
    await clickOutside("right");
    await settleCloses(order, 2);
    expect(order).toEqual([
      ["Popover", "dismiss", "contextmenu"],
      ["Dialog", "dismiss", "contextmenu"],
    ]);
  });

  it("row 12: a non-modal Drawer in a keepMounted Popover, a right click outside both: both facts; the Drawer does not come back (#306)", async () => {
    const { order, handler } = closes();
    render(
      <>
        <div data-testid="outside" />
        <Popover.Root defaultOpen openChangeAction={byKind(undefined, handler("Popover"))}>
          <Popover.Trigger data-testid="popover-trigger">Tools</Popover.Trigger>
          <Popover.Popup data-testid="popover" aria-label="Tools" keepMounted>
            <Drawer.Root
              defaultOpen
              modal={false}
              openChangeAction={byKind(undefined, handler("Dialog"))}
            >
              <Drawer.Trigger data-testid="dialog-trigger">Filters</Drawer.Trigger>
              <Drawer.Popup data-testid="dialog" aria-label="Filters" lightDismiss>
                filters
              </Drawer.Popup>
            </Drawer.Root>
          </Popover.Popup>
        </Popover.Root>
      </>,
    );
    await settle(() => expect(shown("dialog")).toBe(true));
    await clickOutside("right");
    await settleCloses(order, 2);
    expect(order).toEqual([
      ["Popover", "dismiss", "contextmenu"],
      ["Dialog", "dismiss", "contextmenu"],
    ]);
    await user.click(byId("popover-trigger"));
    await settle(() => expect(shown("popover")).toBe(true));
    await quietPeriod(150, "the Drawer shown again");
    expect(shown("dialog")).toBe(false);
  });

  // The Dialog joins the registry after the Popover here: the order comes from the nesting, not
  // from the order of registration.
  it("row 13: the Dialog opened by its Trigger in the open Popover, a right click outside both: both facts (#306)", async () => {
    const { order, handler } = closes();
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <Stack
          onPopover={handler("Popover")}
          onDialog={handler("Dialog")}
          dialogOpen={{ open, setOpen }}
        />
      );
    }
    render(<Harness />);
    await settle(() => expect(shown("popover")).toBe(true));
    await user.click(byId("dialog-trigger"));
    await settle(() => expect(shown("dialog")).toBe(true));
    await clickOutside("right");
    await settleCloses(order, 2);
    expect(order).toEqual([
      ["Popover", "dismiss", "contextmenu"],
      ["Dialog", "dismiss", "contextmenu"],
    ]);
    await user.click(byId("popover-trigger"));
    await settle(() => expect(shown("popover")).toBe(true));
    await quietPeriod(150, "the Dialog shown again");
    expect(shown("dialog")).toBe(false);
  });

  // A Popover whose Trigger is in a non-modal Dialog and whose Popup is rendered outside it: a
  // press in the Popover's popup is outside the Dialog for every button, as for the `click` and
  // native `closedby="any"` (the composed path, not the nesting of the Popover; review-306 S1).
  for (const button of ["left", "right", "middle"] as const) {
    const type = { left: "close", right: "contextmenu", middle: "pointerdown" }[button];
    it(`row 14: a Popover opened from inside the Dialog, rendered outside it, a ${button} click in its popup: the Dialog closes, named by the ${type}`, async () => {
      const { order, handler } = closes();
      render(
        <Dialog.Root
          defaultOpen
          modal={false}
          openChangeAction={byKind(undefined, handler("Dialog"))}
        >
          <Dialog.Popup data-testid="dialog" aria-label="Notes" lightDismiss>
            <Popover.Root defaultOpen openChangeAction={byKind(undefined, handler("Popover"))}>
              <Popover.Trigger>Tools</Popover.Trigger>
              {createPortal(
                <Popover.Popup data-testid="popover" aria-label="Tools">
                  <span data-testid="in-popover">tools</span>
                </Popover.Popup>,
                document.body,
              )}
            </Popover.Root>
          </Dialog.Popup>
        </Dialog.Root>,
      );
      await settle(() => expect(shown("dialog")).toBe(true));
      await settle(() => expect(shown("popover")).toBe(true));
      const { x, y } = centre(byId("in-popover"));
      await act(async () => {
        await mouse.click(x, y, button);
      });
      await settle(() => expect(order.filter(([name]) => name === "Dialog")).toHaveLength(1));
      await quietPeriod(150, "a late or second fact");
      expect(order.filter(([name]) => name === "Dialog")).toEqual([["Dialog", "dismiss", type]]);
      expect(shown("dialog")).toBe(false);
    });
  }

  // Real touch in Chromium only. Chromium fires the dialog's `close` before the popover's
  // `toggle`, so this row does not reach the kept listener; it pins that a tap reports both.
  describe.runIf(browserName === "chromium")("touch", () => {
    it("row 10: a tap outside both: Popover, then Dialog", async () => {
      const { order, handler } = closes();
      render(<Stack onPopover={handler("Popover")} onDialog={handler("Dialog")} />);
      await settle(() => expect(shown("dialog")).toBe(true));
      const { x, y } = centre(byId("outside"));
      await act(async () => {
        await touch.start(x, y);
        await touch.end();
      });
      await settleCloses(order, 2);
      expect(order).toEqual(bothFacts());
    });
  });
});
