// #259: a menu that closes, for any cause, closes its open submenus as a fact (design 7, "A menu
// closes its submenus"; conventions 3.9.16, "Parts of one widget close together"): exactly one
// a `"dismiss"` fact on each submenu Root, whether the submenu's
// `toggle` is heard (the parent's `hidePopover()` hides it) or the close commit already hid the
// content (`transition` on the root Popup: no event, `details.event` is `undefined`). The menu
// reopens at its first level. Before #259 the `transition` cells reported nothing, and a
// `keepMounted` menu reopened with the submenu shown. A menu never only steps out (#263): one in a
// Dialog that closes closes too, and its submenus with it.
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { flushFor, settle } from "../__tests__/browser-helpers.js";
import { Collapsible } from "../collapsible/index.js";
import { Dialog } from "../dialog/index.js";
import { Menu } from "./index.js";
import { byKind } from "../__tests__/by-kind.js";

type OpenChange = (open: boolean, details: { reason: string; event?: Event }) => void;

const byId = (id: string) => screen.getByTestId(id);
const shown = (id: string) => screen.queryByTestId(id)?.matches(":popover-open") ?? false;

interface HarnessOptions {
  readonly keepMounted: boolean;
  readonly transition: boolean;
  readonly controlled: boolean;
  readonly onSub: OpenChange;
  readonly onSubSub?: OpenChange;
}

/** A submenu Root, controlled (adopting every change) or uncontrolled, starting closed. */
function Sub({
  controlled,
  onFact,
  children,
}: {
  controlled: boolean;
  onFact: OpenChange;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const props = controlled
    ? {
        open,
        openChangeAction: byKind(
          setOpen,
          (next: boolean, details: { reason: string; event?: Event }) => {
            onFact(next, details);
            setOpen(next);
          },
        ),
      }
    : { openChangeAction: byKind(undefined, onFact) };
  return <Menu.Root {...props}>{children}</Menu.Root>;
}

const control = { setRootOpen: (_open: boolean) => {} };

function Harness({ keepMounted, transition, controlled, onSub, onSubSub }: HarnessOptions) {
  const [open, setOpen] = useState(false);
  control.setRootOpen = setOpen;
  return (
    <>
      <button type="button" data-testid="outside">
        Outside
      </button>
      <Menu.Root open={open} openChangeAction={setOpen}>
        <Menu.Trigger data-testid="trigger">More</Menu.Trigger>
        <Menu.Popup
          data-testid="root"
          keepMounted={keepMounted}
          transition={transition ? "none" : undefined}
        >
          <Menu.Item data-testid="first">Rename</Menu.Item>
          <Sub controlled={controlled} onFact={onSub}>
            <Menu.SubmenuTrigger data-testid="sub-trigger">Move to</Menu.SubmenuTrigger>
            <Menu.Popup data-testid="sub">
              <Menu.Item data-testid="sub-item">Inbox</Menu.Item>
              {onSubSub !== undefined && (
                <Sub controlled={controlled} onFact={onSubSub}>
                  <Menu.SubmenuTrigger data-testid="sub-sub-trigger">Archive</Menu.SubmenuTrigger>
                  <Menu.Popup data-testid="sub-sub">
                    <Menu.Item data-testid="sub-sub-item">2025</Menu.Item>
                  </Menu.Popup>
                </Sub>
              )}
            </Menu.Popup>
          </Sub>
        </Menu.Popup>
      </Menu.Root>
    </>
  );
}

/** Opens the root by its Trigger, then the submenu (and the second level) from the keyboard. */
async function openToSubmenu(levels: 1 | 2): Promise<void> {
  await userEvent.click(byId("trigger"));
  await settle(() => expect(byId("first")).toHaveFocus());
  await userEvent.keyboard("{ArrowDown}{ArrowRight}");
  await settle(() => expect(byId("sub-item")).toHaveFocus());
  if (levels === 2) {
    await userEvent.keyboard("{ArrowDown}{ArrowRight}");
    await settle(() => expect(byId("sub-sub-item")).toHaveFocus());
  }
}

type Cause =
  | "item activation"
  | "the Trigger"
  | "open={false}"
  | "Tab-out"
  | "a right-click outside";

const CAUSES: Record<Cause, (levels: 1 | 2) => Promise<void>> = {
  "item activation": async () => {
    await userEvent.keyboard("{Enter}");
  },
  "the Trigger": async () => {
    await userEvent.click(byId("trigger"));
  },
  "open={false}": async () => {
    await act(async () => control.setRootOpen(false));
  },
  "Tab-out": async () => {
    byId("outside").focus();
  },
  "a right-click outside": async () => {
    await act(async () => {
      byId("outside").dispatchEvent(
        new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 }),
      );
    });
  },
};

/** Closes that the library makes as a request: with `transition`, no `toggle` is heard. */
const REQUESTS: readonly Cause[] = ["item activation", "open={false}"];

for (const keepMounted of [false, true]) {
  for (const transition of [false, true]) {
    for (const controlled of [false, true]) {
      const variant = [
        keepMounted ? "keepMounted" : "unmounting",
        transition ? 'transition="none"' : "no transition",
        controlled ? "controlled submenu" : "uncontrolled submenu",
      ].join(", ");
      describe(`a root menu closed with its submenu open (${variant}) (#259)`, () => {
        for (const [cause, close] of Object.entries(CAUSES) as [Cause, () => Promise<void>][]) {
          it(`${cause}: one 'dismiss' on the submenu Root; reopened at the first level`, async () => {
            const onSub = vi.fn<OpenChange>();
            render(<Harness {...{ keepMounted, transition, controlled, onSub }} />);
            await openToSubmenu(1);
            await close();
            await settle(() => expect(shown("root")).toBe(false));
            await flushFor(50);
            expect(shown("sub")).toBe(false);
            expect(onSub).toHaveBeenCalledTimes(1);
            const [open, details] = onSub.mock.calls[0]!;
            expect(open).toBe(false);
            expect(details.reason).toBe("dismiss");
            if (transition && REQUESTS.includes(cause)) expect(details.event).toBeUndefined();
            if (cause === "Tab-out" || cause === "a right-click outside") {
              expect(details.event).toBeInstanceOf(Event);
            }
            await userEvent.click(byId("trigger"));
            await settle(() => expect(byId("first")).toHaveFocus());
            await flushFor(50);
            expect(shown("root")).toBe(true);
            expect(shown("sub")).toBe(false);
            expect(byId("first")).toHaveFocus();
            expect(onSub).toHaveBeenCalledTimes(1);
          });
        }
      });
    }
  }
}

describe("two levels of submenus: one call each (#259)", () => {
  for (const keepMounted of [false, true]) {
    for (const transition of [false, true]) {
      for (const cause of ["item activation", "open={false}"] as const) {
        it(`${cause}, ${keepMounted ? "keepMounted" : "unmounting"}${transition ? ', transition="none"' : ""}`, async () => {
          const onSub = vi.fn<OpenChange>();
          const onSubSub = vi.fn<OpenChange>();
          render(
            <Harness
              keepMounted={keepMounted}
              transition={transition}
              controlled={false}
              onSub={onSub}
              onSubSub={onSubSub}
            />,
          );
          await openToSubmenu(2);
          await CAUSES[cause](2);
          await settle(() => expect(shown("root")).toBe(false));
          await flushFor(50);
          for (const spy of [onSub, onSubSub]) {
            expect(spy).toHaveBeenCalledTimes(1);
            expect(spy).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "dismiss" }));
          }
          await userEvent.click(byId("trigger"));
          await settle(() => expect(byId("first")).toHaveFocus());
          await flushFor(50);
          expect(shown("sub")).toBe(false);
          expect(screen.queryByTestId("sub-sub")?.matches(":popover-open") ?? false).toBe(false);
        });
      }
    }
  }
});

describe("a menu closes with what is around it, and its submenus with it (#263)", () => {
  for (const transition of [false, true]) {
    it(`a root Menu with a submenu open inside a keepMounted Dialog that closes${transition ? ' (transition="none")' : ""}: one dismissal each, neither back`, async () => {
      const onRoot = vi.fn<OpenChange>();
      const onSub = vi.fn<OpenChange>();
      const dialog = { setOpen: (_open: boolean) => {} };
      const inner = (
        <Menu.Root defaultOpen openChangeAction={byKind(undefined, onRoot)}>
          <Menu.Trigger data-testid="trigger">More</Menu.Trigger>
          <Menu.Popup data-testid="root">
            <Menu.Item data-testid="first">Rename</Menu.Item>
            <Menu.Root defaultOpen openChangeAction={byKind(undefined, onSub)}>
              <Menu.SubmenuTrigger data-testid="sub-trigger">Move to</Menu.SubmenuTrigger>
              <Menu.Popup data-testid="sub">
                <Menu.Item data-testid="sub-item">Inbox</Menu.Item>
              </Menu.Popup>
            </Menu.Root>
          </Menu.Popup>
        </Menu.Root>
      );
      function Outer() {
        const [open, setOpen] = useState(true);
        dialog.setOpen = setOpen;
        return (
          <Dialog.Root open={open} openChangeAction={setOpen}>
            <Dialog.Popup
              data-testid="dialog"
              keepMounted
              transition={transition ? "none" : undefined}
            >
              <Dialog.Title>Palette</Dialog.Title>
              {inner}
            </Dialog.Popup>
          </Dialog.Root>
        );
      }
      render(<Outer />);
      await settle(() => expect(shown("sub")).toBe(true));
      await act(async () => dialog.setOpen(false));
      await settle(() => expect((byId("dialog") as HTMLDialogElement).open).toBe(false));
      await flushFor(50);
      expect(shown("root")).toBe(false);
      expect(shown("sub")).toBe(false);
      expect(onRoot).toHaveBeenCalledTimes(1);
      expect(onRoot).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "dismiss" }));
      expect(onSub).toHaveBeenCalledTimes(1);
      expect(onSub).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "dismiss" }));
      expect(byId("trigger")).not.toHaveAttribute("data-open");
      await act(async () => dialog.setOpen(true));
      await settle(() => expect((byId("dialog") as HTMLDialogElement).open).toBe(true));
      await flushFor(50);
      expect(shown("root")).toBe(false);
      expect(shown("sub")).toBe(false);
      expect(onRoot).toHaveBeenCalledTimes(1);
      expect(onSub).toHaveBeenCalledTimes(1);
    });
  }
});

describe("a submenu removed after its menu closed with a panel (review of #259, N2; #263)", () => {
  it("a root Menu in a Collapsible that closes: the submenu reported once, at the close; its removal then adds nothing", async () => {
    const onSub = vi.fn<OpenChange>();
    const host = { setShowSub: (_show: boolean) => {}, setPanel: (_open: boolean) => {} };
    function Host() {
      const [showSub, setShowSub] = useState(true);
      const [panel, setPanel] = useState(true);
      host.setShowSub = setShowSub;
      host.setPanel = setPanel;
      return (
        <Collapsible.Root open={panel} openChangeAction={setPanel}>
          <Collapsible.Trigger>More</Collapsible.Trigger>
          <Collapsible.Panel>
            <Menu.Root defaultOpen>
              <Menu.Trigger data-testid="trigger">More</Menu.Trigger>
              <Menu.Popup data-testid="root">
                <Menu.Item>Rename</Menu.Item>
                {showSub && (
                  <Menu.Root defaultOpen openChangeAction={byKind(undefined, onSub)}>
                    <Menu.SubmenuTrigger>Move to</Menu.SubmenuTrigger>
                    <Menu.Popup data-testid="sub">
                      <Menu.Item>Inbox</Menu.Item>
                    </Menu.Popup>
                  </Menu.Root>
                )}
              </Menu.Popup>
            </Menu.Root>
          </Collapsible.Panel>
        </Collapsible.Root>
      );
    }
    render(<Host />);
    await settle(() => expect(shown("sub")).toBe(true));
    await act(async () => host.setPanel(false));
    await flushFor(50);
    expect(shown("root")).toBe(false);
    expect(shown("sub")).toBe(false);
    expect(onSub).toHaveBeenCalledTimes(1);
    await act(async () => host.setShowSub(false));
    await flushFor(50);
    expect(screen.queryByTestId("sub")).toBeNull();
    expect(onSub).toHaveBeenCalledTimes(1);
  });
});
