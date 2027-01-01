// The outside right- and middle-click close (conventions 3.9.17, #281; Dialog and Drawer
// `lightDismiss`, dialog.md 7, #292) with real presses in Chromium, Firefox and WebKit
// (Playwright's `page.mouse`, `mouse` in src/__tests__/browser-commands.ts): Chromium's
// click-based light dismiss ignores those buttons, Firefox's and WebKit's (popover and
// `closedby="any"`) do not (the "platform" rows pin what each engine does on its
// own). Every engine must end the same way: the popup hidden, its Root told once, `"dismiss"`,
// with the `contextmenu` (or the middle button's `pointerdown`) as `details.event`, and a press
// on the popup or its Trigger leaving it open. Menu's own rows are in
// menu-context-trigger.browser.test.tsx.
//
// Every native context menu is suppressed by a window listener (bubble, after the library's
// document listener has seen the event), so a headless engine never opens its own menu over the
// page.
import { act, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { centre, mouse } from "../../__tests__/browser-commands.js";
import { addStyle, onCleanup, quietPeriod, settle } from "../../__tests__/browser-helpers.js";
import { user } from "../../__tests__/browser-user.js";
import {
  browserName,
  supportsDialogClosedBy,
  supportsInterestFor,
} from "../../__tests__/engine.js";
import { Dialog } from "../../dialog/index.js";
import type { DialogOpenChangeDetails } from "../../dialog/index.js";
import { Drawer } from "../../drawer/index.js";
import { Menu } from "../../menu/index.js";
import type { MenuOpenChangeDetails } from "../../menu/index.js";
import { NavigationMenu } from "../../navigation-menu/index.js";
import type { NavigationMenuOpenChangeDetails } from "../../navigation-menu/index.js";
import { Popover } from "../../popover/index.js";
import type { PopoverOpenChangeDetails } from "../../popover/index.js";
import { byKind } from "../../__tests__/by-kind.js";

type Fact = (
  next: boolean,
  details:
    | PopoverOpenChangeDetails
    | NavigationMenuOpenChangeDetails
    | MenuOpenChangeDetails
    | DialogOpenChangeDetails,
) => void;
type Button = "right" | "middle";

const byId = (id: string) => screen.getByTestId(id);
const isOpen = (id: string | Element) => {
  const element = typeof id === "string" ? byId(id) : id;
  // Popover's Popup is a `<dialog popover>`: the popover state, not `open`, for those.
  return element.hasAttribute("popover")
    ? element.matches(":popover-open")
    : (element as HTMLDialogElement).open;
};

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
  `);
});

afterEach(async () => {
  await mouse.releaseHeld();
});

async function pressAt(id: string, button: Button): Promise<void> {
  const { x, y } = centre(byId(id));
  await act(async () => {
    await mouse.click(x, y, button);
  });
}

/**
 * The popup is hidden, and `fact` was told once: `"dismiss"`, named by the press, or by one of
 * `others` (a close that came first: focus leaving a Menu).
 */
async function expectClosedBy(
  fact: ReturnType<typeof vi.fn<Fact>>,
  popup: string | Element,
  button: Button,
  others: readonly string[] = [],
) {
  await expect.poll(() => isOpen(popup)).toBe(false);
  await settle(() => expect(fact).toHaveBeenCalled());
  // A second report (Firefox's or WebKit's light dismiss after the library's close) would come
  // within a task.
  await quietPeriod(100, "a second report of the same press");
  expect(fact).toHaveBeenCalledTimes(1);
  const [next, details] = fact.mock.calls[0]!;
  expect(next).toBe(false);
  expect(details.reason).toBe("dismiss");
  expect([button === "right" ? "contextmenu" : "pointerdown", ...others]).toContain(
    details.event?.type,
  );
}

function PopoverTree({ onFact }: { onFact: Fact }) {
  return (
    <>
      <div data-testid="outside" />
      <Popover.Root openChangeAction={byKind(undefined, onFact)}>
        <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
        <Popover.Popup data-testid="popup" aria-label="Filters">
          <span data-testid="inside">content</span>
        </Popover.Popup>
      </Popover.Root>
    </>
  );
}

async function openWith(trigger: string, popup: string) {
  await user.click(byId(trigger));
  await expect.poll(() => isOpen(popup)).toBe(true);
}

describe("Popover (#281)", () => {
  for (const button of ["right", "middle"] as const) {
    it(`a ${button}-click outside closes it: one 'dismiss' fact named by the press`, async () => {
      const fact = vi.fn<Fact>();
      render(<PopoverTree onFact={fact} />);
      await openWith("trigger", "popup");
      await pressAt("outside", button);
      await expectClosedBy(fact, "popup", button);
    });
  }

  it("a right-click inside the popup or on its Trigger keeps it open", async () => {
    const fact = vi.fn<Fact>();
    render(<PopoverTree onFact={fact} />);
    await openWith("trigger", "popup");
    await pressAt("inside", "right");
    await pressAt("trigger", "right");
    await quietPeriod(100, "a close of the popup");
    expect(isOpen("popup")).toBe(true);
    expect(fact).not.toHaveBeenCalled();
  });

  it("JS-free mode: a right-click outside hides it", async () => {
    render(
      <>
        <div data-testid="outside" />
        <Popover.Root>
          <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
          <Popover.Popup data-testid="popup" aria-label="Filters">
            content
          </Popover.Popup>
        </Popover.Root>
      </>,
    );
    await openWith("trigger", "popup");
    await pressAt("outside", "right");
    await expect.poll(() => isOpen("popup")).toBe(false);
  });
});

describe("NavigationMenu (#281)", () => {
  function NavTree({ onFact }: { onFact: Fact }) {
    return (
      <>
        <div data-testid="outside" />
        <NavigationMenu.Root aria-label="Main">
          <NavigationMenu.List>
            <NavigationMenu.Item openChangeAction={byKind(undefined, onFact)}>
              <NavigationMenu.Trigger data-testid="trigger">Products</NavigationMenu.Trigger>
              <NavigationMenu.Popup data-testid="popup">
                <NavigationMenu.Link data-testid="link" href="#analytics">
                  Analytics
                </NavigationMenu.Link>
              </NavigationMenu.Popup>
            </NavigationMenu.Item>
          </NavigationMenu.List>
        </NavigationMenu.Root>
      </>
    );
  }

  for (const button of ["right", "middle"] as const) {
    it(`a ${button}-click outside closes the panel: one 'dismiss' fact named by the press`, async () => {
      const fact = vi.fn<Fact>();
      render(<NavTree onFact={fact} />);
      await openWith("trigger", "popup");
      await pressAt("outside", button);
      await expectClosedBy(fact, "popup", button);
    });
  }

  it("a right-click on a link in the panel or on its Trigger keeps it open", async () => {
    const fact = vi.fn<Fact>();
    render(<NavTree onFact={fact} />);
    await openWith("trigger", "popup");
    await pressAt("link", "right");
    await pressAt("trigger", "right");
    await quietPeriod(100, "a close of the panel");
    expect(isOpen("popup")).toBe(true);
    expect(fact).not.toHaveBeenCalled();
  });
});

describe("nesting (#281)", () => {
  function NestedTree({ outer, inner }: { outer: Fact; inner: Fact }) {
    return (
      <>
        <div data-testid="outside" />
        <Popover.Root openChangeAction={byKind(undefined, outer)}>
          <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
          <Popover.Popup data-testid="popup" aria-label="Filters">
            <p data-testid="inside">Sort the list</p>
            <Menu.Root openChangeAction={byKind(undefined, inner)}>
              <Menu.Trigger data-testid="menu-trigger">Sort</Menu.Trigger>
              <Menu.Popup data-testid="menu" aria-label="Sort">
                <Menu.Item data-testid="item">Name</Menu.Item>
              </Menu.Popup>
            </Menu.Root>
          </Popover.Popup>
        </Popover.Root>
      </>
    );
  }

  it("a right-click outside a Menu in a Popover closes both, each named by the contextmenu", async () => {
    const outer = vi.fn<Fact>();
    const inner = vi.fn<Fact>();
    render(<NestedTree outer={outer} inner={inner} />);
    await openWith("trigger", "popup");
    await openWith("menu-trigger", "menu");
    const menu = byId("menu");
    const popup = byId("popup");
    await pressAt("outside", "right");
    // The Menu closes first: by its own focus-leaving rule where the press moved focus, else by
    // the right-click (innermost first); either way before the Popover's hide could step it out.
    await expectClosedBy(inner, menu, "right", ["focusout"]);
    await expectClosedBy(outer, popup, "right");
  });

  it("a right-click in the Popover outside the Menu closes the Menu only", async () => {
    const outer = vi.fn<Fact>();
    const inner = vi.fn<Fact>();
    render(<NestedTree outer={outer} inner={inner} />);
    await openWith("trigger", "popup");
    await openWith("menu-trigger", "menu");
    const menu = byId("menu");
    await pressAt("inside", "right");
    await expectClosedBy(inner, menu, "right", ["focusout"]);
    expect(isOpen("popup")).toBe(true);
    expect(outer).not.toHaveBeenCalled();
  });
});

describe("interest invokers and the source the show used (#281, review R1 / R2)", () => {
  function InterestTree({ onFact }: { onFact: Fact }) {
    return (
      <>
        <div data-testid="outside" />
        <Popover.Root openChangeAction={byKind(undefined, onFact)}>
          <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
          <Popover.experimental_InterestTrigger
            data-testid="interest"
            style={{ marginInlineStart: 40 }}
          >
            Preview
          </Popover.experimental_InterestTrigger>
          <Popover.Popup data-testid="popup" aria-label="Preview">
            content
          </Popover.Popup>
        </Popover.Root>
      </>
    );
  }

  // The library spares the element in every engine (the `interestfor` attribute is written
  // wherever the part renders). Firefox and WebKit have no `interestfor`, so for their own light
  // dismiss, which takes the right button, the element is outside: it hides the popup at
  // `pointerup` and its closing `beforetoggle` reports it (the part does nothing there anyway; popover.md 2.9).
  it("a right-click on the InterestTrigger of a Trigger-opened Popover: open where interestfor exists, else the engine's light dismiss closes it", async () => {
    const fact = vi.fn<Fact>();
    render(<InterestTree onFact={fact} />);
    byId("interest").style.setProperty("interest-delay", "0s");
    await openWith("trigger", "popup");
    await pressAt("interest", "right");
    await quietPeriod(100, "a close of the popup");
    if (!supportsInterestFor) {
      expect(isOpen("popup")).toBe(false);
      expect(fact).toHaveBeenCalledTimes(1);
      expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
      expect(fact.mock.calls[0]![1].event?.type).toBe("beforetoggle");
    } else {
      expect(isOpen("popup")).toBe(true);
      expect(fact).not.toHaveBeenCalled();
    }
  });

  it.runIf(supportsInterestFor)(
    "Chromium: a right-click on the InterestTrigger keeps the Popover its interest opened",
    async () => {
      const fact = vi.fn<Fact>();
      render(<InterestTree onFact={fact} />);
      byId("interest").style.setProperty("interest-delay", "0s");
      await user.hover(byId("interest"));
      await expect.poll(() => isOpen("popup")).toBe(true);
      await pressAt("interest", "right");
      await quietPeriod(100, "a close of the popup");
      expect(isOpen("popup")).toBe(true);
      expect(fact).not.toHaveBeenCalled();
    },
  );

  it.runIf(supportsInterestFor)(
    "Chromium: a Popover opened by interest from inside an outer one, rendered elsewhere, is nested through that element",
    async () => {
      const outer = vi.fn<Fact>();
      const inner = vi.fn<Fact>();
      render(
        <>
          <div data-testid="outside" />
          <Popover.Root openChangeAction={byKind(undefined, outer)}>
            <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
            <Popover.Popup data-testid="popup" aria-label="Filters">
              <Popover.Root openChangeAction={byKind(undefined, inner)}>
                <Popover.experimental_InterestTrigger data-testid="interest">
                  Preview
                </Popover.experimental_InterestTrigger>
                {createPortal(
                  <Popover.Popup
                    data-testid="inner"
                    aria-label="Preview"
                    side={null}
                    style={{ position: "fixed", insetInlineEnd: 0, insetBlockStart: 0 }}
                  >
                    <p data-testid="inner-content">preview</p>
                  </Popover.Popup>,
                  document.body,
                )}
              </Popover.Root>
            </Popover.Popup>
          </Popover.Root>
        </>,
      );
      await openWith("trigger", "popup");
      byId("interest").style.setProperty("interest-delay", "0s");
      await user.hover(byId("interest"));
      await expect.poll(() => isOpen("inner")).toBe(true);
      // Pointer onto the inner popup: interest holds while it is over its target.
      await user.hover(byId("inner-content"));
      await pressAt("inner-content", "right");
      await quietPeriod(100, "a close of either popup");
      expect(isOpen("inner")).toBe(true);
      expect(isOpen("popup")).toBe(true);
      expect(outer).not.toHaveBeenCalled();
      expect(inner).not.toHaveBeenCalled();
    },
  );
});

// What each engine does on its own (no library): the reason for 3.9.17 and for Dialog's rows
// below (#292). Chromium's light dismiss is click-based for popovers and `closedby="any"`
// dialogs alike; Firefox's and WebKit's take the right and middle buttons for both. Safari 27.0
// has no `closedby` (the dialog rows skip where `closedBy` is missing); Playwright's WebKit
// build has it (CI, 2026-12-07: the rows run there and it closes).
describe("the platform: a right- or middle-click outside, no library (#292)", () => {
  const closesNatively = browserName !== "chromium";

  for (const button of ["right", "middle"] as const) {
    it(`an auto popover: ${button}-click outside ${closesNatively ? "closes" : "keeps"} it`, async () => {
      render(
        <>
          <div data-testid="outside" />
          <div data-testid="native" popover="auto">
            native
          </div>
        </>,
      );
      byId("native").showPopover();
      await pressAt("outside", button);
      await quietPeriod(100, "the engine's light dismiss");
      expect(isOpen("native")).toBe(!closesNatively);
    });

    for (const modal of [true, false]) {
      it.runIf(supportsDialogClosedBy)(
        `a ${modal ? "modal" : "non-modal"} closedby="any" dialog: ${button}-click outside ${closesNatively ? "closes" : "keeps"} it`,
        async () => {
          render(
            <>
              <div data-testid="outside" />
              <dialog data-testid="native" closedby="any">
                native
              </dialog>
            </>,
          );
          const dialog = byId("native") as HTMLDialogElement;
          if (modal) dialog.showModal();
          else dialog.show();
          await pressAt("outside", button);
          await quietPeriod(100, "the engine's light dismiss");
          expect(dialog.open).toBe(!closesNatively);
        },
      );
    }
  }
});

describe("Dialog and Drawer lightDismiss (#292)", () => {
  function DialogTree({
    onFact,
    modal,
    closedBy,
    inside,
  }: {
    onFact: Fact;
    modal: boolean;
    closedBy: boolean;
    inside?: ReactNode;
  }) {
    return (
      <>
        <div data-testid="outside" />
        <Dialog.Root openChangeAction={byKind(undefined, onFact)} modal={modal}>
          <Dialog.Trigger data-testid="trigger">Help</Dialog.Trigger>
          <Dialog.Popup
            data-testid="popup"
            aria-label="Help"
            lightDismiss
            experimental_closedBy={closedBy}
            style={{ margin: 0, insetInlineStart: 200, insetBlockStart: 40 }}
          >
            <p data-testid="inside">Help text</p>
            {inside}
          </Dialog.Popup>
        </Dialog.Root>
      </>
    );
  }

  async function openDialog() {
    await user.click(byId("trigger"));
    await expect.poll(() => isOpen("popup")).toBe(true);
  }

  for (const modal of [true, false]) {
    for (const closedBy of [false, true]) {
      const variant = `${modal ? "modal" : "non-modal"}${closedBy ? ", experimental_closedBy" : ""}`;
      for (const button of ["right", "middle"] as const) {
        // Outside a modal dialog the press lands on its ::backdrop.
        it(`${variant}: a ${button}-click outside closes it: one 'dismiss' fact named by the press`, async () => {
          const fact = vi.fn<Fact>();
          render(<DialogTree onFact={fact} modal={modal} closedBy={closedBy} />);
          await openDialog();
          await pressAt("outside", button);
          await expectClosedBy(fact, "popup", button);
        });
      }

      it(`${variant}: a right- or middle-click inside keeps it open`, async () => {
        const fact = vi.fn<Fact>();
        render(<DialogTree onFact={fact} modal={modal} closedBy={closedBy} />);
        await openDialog();
        await pressAt("inside", "right");
        await pressAt("inside", "middle");
        await quietPeriod(100, "a close of the dialog");
        expect(isOpen("popup")).toBe(true);
        expect(fact).not.toHaveBeenCalled();
      });
    }
  }

  // The Popover closes first (innermost first: the Dialog is in the same registry, #306) and
  // records the press. Its fact is told at its closing `beforetoggle`, synchronously inside that
  // hide (conventions 3.9.2.1, #295), so it reports before the Dialog's `close` in every engine.
  // The reverse stack, a Dialog in a Popover, is in dialog/dialog-close-kept.browser.test.tsx
  // (rows 9 to 14).
  it("a Popover inside a non-modal Dialog: a right-click outside both closes both; the Dialog is named by the contextmenu", async () => {
    const outer = vi.fn<Fact>();
    const inner = vi.fn<Fact>();
    render(
      <DialogTree
        onFact={outer}
        modal={false}
        closedBy={false}
        inside={
          <Popover.Root openChangeAction={byKind(undefined, inner)}>
            <Popover.Trigger data-testid="inner-trigger">Filters</Popover.Trigger>
            <Popover.Popup data-testid="inner" aria-label="Filters">
              filters
            </Popover.Popup>
          </Popover.Root>
        }
      />,
    );
    await openDialog();
    await openWith("inner-trigger", "inner");
    const popover = byId("inner");
    await pressAt("outside", "right");
    await expect.poll(() => isOpen(popover)).toBe(false);
    await expectClosedBy(outer, "popup", "right");
    await expectClosedBy(inner, popover, "right");
    expect(inner.mock.invocationCallOrder[0]!).toBeLessThan(outer.mock.invocationCallOrder[0]!);
  });

  it("Drawer (modal: lightDismiss by default): a right-click on the backdrop closes it", async () => {
    const fact = vi.fn<Fact>();
    render(
      <>
        <div data-testid="outside" />
        <Drawer.Root openChangeAction={byKind(undefined, fact)}>
          <Drawer.Trigger data-testid="trigger">Cart</Drawer.Trigger>
          <Drawer.Popup data-testid="popup" aria-label="Cart" side="right">
            cart
          </Drawer.Popup>
        </Drawer.Root>
      </>,
    );
    await openDialog();
    await pressAt("outside", "right");
    await expectClosedBy(fact, "popup", "right");
  });
});
