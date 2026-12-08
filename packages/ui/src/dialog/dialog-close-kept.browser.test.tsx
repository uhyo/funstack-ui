// A Dialog inside a popover part that one press closes with it (#303; conventions 3.9.2.1,
// 3.9.16.2.1, design/components/dialog.md 2.5), with real input in Chromium, Firefox and WebKit.
// The popover's `toggle` and the dialog's `close` have no order in HTML: Chromium fires the
// `close` first, Firefox (and WebKit) the `toggle`, which hides (`keepMounted`) or unmounts the
// Dialog before its `close`. The Popup's `close` listener stays on the element until that event,
// so both facts are told in every engine, Popover then Dialog, and the Dialog is never stuck. No
// engine branch in any row. The gesture is a left click outside both: not Escape, which
// Playwright's Firefox sends from page script, with microtasks that do not have real Firefox
// timing. The jsdom rows (an `<Activity>` hide, an unmount, the step out, a remount) are in
// dialog-close-kept.test.tsx.
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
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

async function clickOutside(button: "left" | "right" = "left"): Promise<void> {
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
      ? { defaultOpen: true, onOpenChange: onDialog }
      : {
          open: dialogOpen.open,
          onOpenChange: (open: boolean, details: Details) => {
            dialogOpen.setOpen(open);
            onDialog(open, details);
          },
          openChangeAction: (open: boolean) => dialogOpen.setOpen(open),
        };
  return (
    <>
      <div data-testid="outside" />
      <Popover.Root defaultOpen onOpenChange={onPopover}>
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
        <Popover.Root defaultOpen onOpenChange={handler("Popover")}>
          <Popover.Trigger data-testid="popover-trigger">Tools</Popover.Trigger>
          <Popover.Popup data-testid="popover" aria-label="Tools" keepMounted>
            <Drawer.Root defaultOpen modal={false} onOpenChange={handler("Dialog")}>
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

  // Measured, not the plan's expectation: the Popover's right-click close (conventions 3.9.17)
  // steps the popups shown inside it out first (`hideLayer`), synchronously in the same
  // `contextmenu` dispatch, before the Dialog's own `contextmenu` listener runs, which then
  // finds the dialog closed. So the Dialog is stepped out (#258), not dismissed: no fact, still
  // open in state, and it comes back when the Popover opens again. A known exception to
  // conventions 3.9.16.2.1 ("a press outside both": both facts) and 3.9.17 (a `lightDismiss`
  // Dialog closes on a right or middle click outside), tracked in #306. Not this issue's path
  // (no close of the Dialog's own is waiting); pinned so the fix of #306 shows here.
  it("row 9: a right click outside both (#292), keepMounted Popover: the Popover's fact; the Dialog steps out and comes back with it", async () => {
    const { order, handler } = closes();
    render(
      <Stack onPopover={handler("Popover")} onDialog={handler("Dialog")} popoverKeepMounted />,
    );
    await settle(() => expect(shown("dialog")).toBe(true));
    await clickOutside("right");
    await settleCloses(order, 1);
    expect(order).toEqual([["Popover", "dismiss", "contextmenu"]]);
    expect(shown("dialog")).toBe(false);
    expect(byId("dialog-trigger")).toHaveAttribute("data-open");
    await user.click(byId("popover-trigger"));
    await settle(() => expect(shown("dialog")).toBe(true));
    expect(order).toHaveLength(1);
  });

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
