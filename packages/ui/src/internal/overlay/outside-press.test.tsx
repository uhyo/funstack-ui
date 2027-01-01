// The shared outside right- and middle-click close (conventions 3.9.17, #281) through the
// components that use it: Popover and NavigationMenu (and Menu, whose own rows are in
// menu.test.tsx), nesting, invokers and JS-free mode; and the same close of a `lightDismiss`
// Dialog or Drawer (dialog.md 7, #292). jsdom has no light dismiss, so every close seen here is
// the library's. Real presses in three engines: outside-press.browser.test.tsx.
import { act, render, screen } from "@testing-library/react";
import { createPortal } from "react-dom";
import { describe, expect, it, vi } from "vitest";
import { AlertHarness } from "../../__tests__/alert-dialog-harness.js";
import type { AlertActionFn } from "../../__tests__/alert-dialog-harness.js";
import { Harness as DialogHarness } from "../../__tests__/dialog-harness.js";
import type { ActionFn as DialogFact } from "../../__tests__/dialog-harness.js";
import { DrawerHarness } from "../../__tests__/drawer-harness.js";
import type { DrawerActionFn } from "../../__tests__/drawer-harness.js";
import { flushTasks, setupUser } from "../../__tests__/helpers.js";
import { gainInterest } from "../../__tests__/interest-shim.js";
import { Menu } from "../../menu/index.js";
import type { MenuOpenChangeDetails } from "../../menu/index.js";
import { NavigationMenu } from "../../navigation-menu/index.js";
import type { NavigationMenuOpenChangeDetails } from "../../navigation-menu/index.js";
import { Popover } from "../../popover/index.js";
import type { PopoverOpenChangeDetails } from "../../popover/index.js";
import { byKind } from "../../__tests__/by-kind.js";

const byId = (id: string) => screen.getByTestId(id);
const isOpen = (id: string) => byId(id).matches(":popover-open");

const contextMenu = () =>
  new PointerEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, buttons: 2 });
const middleDown = () =>
  new PointerEvent("pointerdown", { bubbles: true, cancelable: true, button: 1, buttons: 4 });
const primaryDown = () =>
  new PointerEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, buttons: 1 });

function press(id: string, event: Event): Event {
  act(() => {
    byId(id).dispatchEvent(event);
  });
  return event;
}

type PopoverFact = (next: boolean, details: PopoverOpenChangeDetails) => void;

function PopoverTree({ onFact }: { onFact?: PopoverFact | undefined }) {
  return (
    <>
      <button type="button" data-testid="outside">
        Outside
      </button>
      <Popover.Root openChangeAction={byKind(undefined, onFact ?? (() => {}))}>
        <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
        <Popover.Popup data-testid="popup" aria-label="Filters">
          <span data-testid="inside">content</span>
        </Popover.Popup>
      </Popover.Root>
    </>
  );
}

async function open(user: ReturnType<typeof setupUser>, trigger: string, popup: string) {
  await user.click(byId(trigger));
  await flushTasks(2);
  expect(isOpen(popup)).toBe(true);
}

describe("Popover: a right- or middle-click outside closes it (#281)", () => {
  it("a right-click outside: a 'dismiss' fact named by the contextmenu, reported once", async () => {
    const user = setupUser();
    const fact = vi.fn<PopoverFact>();
    render(<PopoverTree onFact={fact} />);
    await open(user, "trigger", "popup");
    const event = press("outside", contextMenu());
    expect(isOpen("popup")).toBe(false);
    // Nothing prevented: the browser's own context menu still opens.
    expect(event.defaultPrevented).toBe(false);
    await flushTasks(2);
    expect(fact.mock.calls).toEqual([[false, expect.objectContaining({ reason: "dismiss" })]]);
    expect(fact.mock.calls[0]![1].event).toBe(event);
  });

  it("a middle-button pointerdown outside: the same, named by the pointerdown", async () => {
    const user = setupUser();
    const fact = vi.fn<PopoverFact>();
    render(<PopoverTree onFact={fact} />);
    await open(user, "trigger", "popup");
    const event = press("outside", middleDown());
    expect(isOpen("popup")).toBe(false);
    await flushTasks(2);
    expect(fact).toHaveBeenCalledTimes(1);
    expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
    expect(fact.mock.calls[0]![1].event).toBe(event);
  });

  it("a primary pointerdown outside is left to light dismiss; a second right-click finds nothing", async () => {
    const user = setupUser();
    const fact = vi.fn<PopoverFact>();
    render(<PopoverTree onFact={fact} />);
    await open(user, "trigger", "popup");
    press("outside", primaryDown());
    expect(isOpen("popup")).toBe(true);
    press("outside", contextMenu());
    press("outside", contextMenu());
    await flushTasks(2);
    expect(fact).toHaveBeenCalledTimes(1);
  });

  it("a right-click inside the popup, on its Trigger or on a foreign invoker of it: still open", async () => {
    const user = setupUser();
    const fact = vi.fn<PopoverFact>();
    render(<PopoverTree onFact={fact} />);
    await open(user, "trigger", "popup");
    press("inside", contextMenu());
    press("popup", middleDown());
    // The invoker relationship spares it, as light dismiss does.
    press("trigger", contextMenu());
    byId("outside").setAttribute("popovertarget", byId("popup").id);
    press("outside", contextMenu());
    await flushTasks(2);
    expect(isOpen("popup")).toBe(true);
    expect(fact).not.toHaveBeenCalled();
  });

  it("a right-click after the close does nothing (the listener left with the popup)", async () => {
    const user = setupUser();
    const fact = vi.fn<PopoverFact>();
    const { unmount } = render(<PopoverTree onFact={fact} />);
    await open(user, "trigger", "popup");
    await user.click(byId("trigger"));
    await flushTasks(2);
    expect(isOpen("popup")).toBe(false);
    const hide = vi.spyOn(byId("popup"), "hidePopover");
    press("outside", contextMenu());
    expect(hide).not.toHaveBeenCalled();
    unmount();
    document.dispatchEvent(contextMenu());
    expect(fact).not.toHaveBeenCalled();
  });

  it("JS-free mode: a right-click outside hides it (nothing to report)", async () => {
    const user = setupUser();
    render(
      <>
        <button type="button" data-testid="outside">
          Outside
        </button>
        <Popover.Root>
          <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
          <Popover.Popup data-testid="popup" aria-label="Filters">
            content
          </Popover.Popup>
        </Popover.Root>
      </>,
    );
    await open(user, "trigger", "popup");
    press("outside", contextMenu());
    expect(isOpen("popup")).toBe(false);
    await flushTasks(2);
    // The `toggle` still writes the Trigger's styling hook.
    expect(byId("trigger")).not.toHaveAttribute("data-open");
  });
});

type NavFact = (next: boolean, details: NavigationMenuOpenChangeDetails) => void;

function NavTree({ onFact }: { onFact?: NavFact | undefined }) {
  return (
    <>
      <button type="button" data-testid="outside">
        Outside
      </button>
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

describe("NavigationMenu: a right- or middle-click outside closes the panel (#281)", () => {
  it("a right-click outside: a 'dismiss' fact named by the contextmenu; inside and the Trigger keep it", async () => {
    const user = setupUser();
    const fact = vi.fn<NavFact>();
    render(<NavTree onFact={fact} />);
    await open(user, "trigger", "popup");
    press("link", contextMenu());
    press("trigger", contextMenu());
    expect(isOpen("popup")).toBe(true);
    const event = press("outside", contextMenu());
    expect(isOpen("popup")).toBe(false);
    await flushTasks(2);
    expect(fact.mock.calls).toEqual([[false, expect.objectContaining({ reason: "dismiss" })]]);
    expect(fact.mock.calls[0]![1].event).toBe(event);
  });

  it("a middle-button pointerdown outside closes it, named by the pointerdown", async () => {
    const user = setupUser();
    const fact = vi.fn<NavFact>();
    render(<NavTree onFact={fact} />);
    await open(user, "trigger", "popup");
    const event = press("outside", middleDown());
    expect(isOpen("popup")).toBe(false);
    await flushTasks(2);
    expect(fact.mock.calls).toEqual([[false, expect.objectContaining({ reason: "dismiss" })]]);
    expect(fact.mock.calls[0]![1].event).toBe(event);
  });

  it("JS-free mode: a right-click outside hides the panel", async () => {
    const user = setupUser();
    render(<NavTree />);
    await open(user, "trigger", "popup");
    press("outside", contextMenu());
    expect(isOpen("popup")).toBe(false);
  });
});

type MenuFact = (next: boolean, details: MenuOpenChangeDetails) => void;

describe("nesting: innermost first, each Root named by the press (#281)", () => {
  function NestedTree({ outer, inner }: { outer: PopoverFact; inner: MenuFact }) {
    return (
      <>
        <button type="button" data-testid="outside">
          Outside
        </button>
        <Popover.Root openChangeAction={byKind(undefined, outer)}>
          <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
          <Popover.Popup data-testid="popup" aria-label="Filters">
            <span data-testid="inside">content</span>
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

  it("a right-click outside both: the Menu and the Popover each report the contextmenu", async () => {
    const user = setupUser();
    const outer = vi.fn<PopoverFact>();
    const inner = vi.fn<MenuFact>();
    render(<NestedTree outer={outer} inner={inner} />);
    await open(user, "trigger", "popup");
    await open(user, "menu-trigger", "menu");
    const hides: string[] = [];
    for (const id of ["popup", "menu"]) {
      const element = byId(id);
      const original = element.hidePopover.bind(element);
      vi.spyOn(element, "hidePopover").mockImplementation(() => {
        hides.push(id);
        original();
      });
    }
    const event = press("outside", contextMenu());
    expect(isOpen("popup")).toBe(false);
    expect(isOpen("menu")).toBe(false);
    // The Menu is hidden by its own close, before the Popover's hide would close it with nothing
    // recorded.
    expect(hides).toEqual(["menu", "popup"]);
    await flushTasks(2);
    expect(inner.mock.calls).toEqual([[false, expect.objectContaining({ reason: "dismiss" })]]);
    expect(inner.mock.calls[0]![1].event).toBe(event);
    expect(outer.mock.calls).toEqual([[false, expect.objectContaining({ reason: "dismiss" })]]);
    expect(outer.mock.calls[0]![1].event).toBe(event);
  });

  it("a right-click inside the Popover but outside the Menu closes the Menu only", async () => {
    const user = setupUser();
    const outer = vi.fn<PopoverFact>();
    const inner = vi.fn<MenuFact>();
    render(<NestedTree outer={outer} inner={inner} />);
    await open(user, "trigger", "popup");
    await open(user, "menu-trigger", "menu");
    const event = press("inside", contextMenu());
    expect(isOpen("menu")).toBe(false);
    expect(isOpen("popup")).toBe(true);
    await flushTasks(2);
    expect(inner.mock.calls[0]![1].event).toBe(event);
    expect(outer).not.toHaveBeenCalled();
  });

  it("a Popover nested through its Trigger but rendered elsewhere: a right-click in it keeps both", async () => {
    const user = setupUser();
    const outer = vi.fn<PopoverFact>();
    const inner = vi.fn<PopoverFact>();
    render(
      <>
        <button type="button" data-testid="outside">
          Outside
        </button>
        <Popover.Root openChangeAction={byKind(undefined, outer)}>
          <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
          <Popover.Popup data-testid="popup" aria-label="Filters">
            <Popover.Root openChangeAction={byKind(undefined, inner)}>
              <Popover.Trigger data-testid="inner-trigger">Dates</Popover.Trigger>
              {createPortal(
                <Popover.Popup data-testid="inner" aria-label="Dates">
                  <span data-testid="inner-content">dates</span>
                </Popover.Popup>,
                document.body,
              )}
            </Popover.Root>
          </Popover.Popup>
        </Popover.Root>
      </>,
    );
    await open(user, "trigger", "popup");
    await open(user, "inner-trigger", "inner");
    expect(byId("popup").contains(byId("inner"))).toBe(false);
    press("inner-content", contextMenu());
    expect(isOpen("inner")).toBe(true);
    expect(isOpen("popup")).toBe(true);
    const event = press("outside", contextMenu());
    expect(isOpen("inner")).toBe(false);
    expect(isOpen("popup")).toBe(false);
    await flushTasks(2);
    expect(inner.mock.calls).toEqual([[false, expect.objectContaining({ reason: "dismiss" })]]);
    expect(inner.mock.calls[0]![1].event).toBe(event);
    expect(outer.mock.calls[0]![1].event).toBe(event);
  });
});

describe("shadow DOM: the real target, not the retargeted host (#281)", () => {
  it("a Popover inside a shadow root: a right-click inside it keeps it, one beside it closes it", async () => {
    const user = setupUser();
    const fact = vi.fn<PopoverFact>();
    const host = document.createElement("div");
    document.body.append(host);
    const shadow = host.attachShadow({ mode: "open" });
    const container = document.createElement("div");
    shadow.append(container);
    try {
      render(
        <>
          <button type="button" data-testid="shadow-outside">
            Beside
          </button>
          <Popover.Root openChangeAction={byKind(undefined, fact)}>
            <Popover.Trigger data-testid="shadow-trigger">Filters</Popover.Trigger>
            <Popover.Popup data-testid="shadow-popup" aria-label="Filters">
              <span data-testid="shadow-inside">content</span>
            </Popover.Popup>
          </Popover.Root>
        </>,
        { container },
      );
      const inShadow = (id: string) => shadow.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;
      const composed = () =>
        new PointerEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          composed: true,
          button: 2,
          buttons: 2,
        });
      await user.click(inShadow("shadow-trigger"));
      await flushTasks(2);
      const popup = inShadow("shadow-popup");
      expect(popup.matches(":popover-open")).toBe(true);
      // At the document the target is the host, outside the popup: only the composed path tells.
      act(() => {
        inShadow("shadow-inside").dispatchEvent(composed());
      });
      expect(popup.matches(":popover-open")).toBe(true);
      const event = composed();
      act(() => {
        inShadow("shadow-outside").dispatchEvent(event);
      });
      expect(popup.matches(":popover-open")).toBe(false);
      await flushTasks(2);
      expect(fact).toHaveBeenCalledTimes(1);
      expect(fact.mock.calls[0]![1].event).toBe(event);
    } finally {
      host.remove();
    }
  });
});

describe("interest invokers and the source the show used (#281, review R1 / R2)", () => {
  it("a right-click on the InterestTrigger keeps an interest-opened Popover open", async () => {
    const fact = vi.fn<PopoverFact>();
    render(
      <>
        <button type="button" data-testid="outside">
          Outside
        </button>
        <Popover.Root openChangeAction={byKind(undefined, fact)}>
          <Popover.experimental_InterestTrigger data-testid="interest">
            Preview
          </Popover.experimental_InterestTrigger>
          <Popover.Popup data-testid="popup" aria-label="Preview">
            content
          </Popover.Popup>
        </Popover.Root>
      </>,
    );
    await act(async () => gainInterest(byId("popup"), byId("interest")));
    await flushTasks(2);
    expect(isOpen("popup")).toBe(true);
    // The pointer is on it, interest holds: a right-click there is not outside (light dismiss
    // counts an interest invoker in the popover's ancestry).
    press("interest", contextMenu());
    press("interest", middleDown());
    expect(isOpen("popup")).toBe(true);
    const event = press("outside", contextMenu());
    expect(isOpen("popup")).toBe(false);
    await flushTasks(2);
    expect(fact).toHaveBeenCalledTimes(1);
    expect(fact.mock.calls[0]![1].event).toBe(event);
  });

  it.each(["a", "area"] as const)(
    "a consumer's <%s href interestfor> naming the Popup is spared too; without href it is not",
    async (tag) => {
      const user = setupUser();
      render(<PopoverTree />);
      await open(user, "trigger", "popup");
      const link = document.createElement(tag);
      link.setAttribute("data-testid", "link");
      link.setAttribute("href", "#preview");
      link.setAttribute("interestfor", byId("popup").id);
      const holder = tag === "area" ? document.createElement("map") : document.body;
      holder.append(link);
      if (holder !== document.body) document.body.append(holder);
      try {
        press("link", contextMenu());
        expect(isOpen("popup")).toBe(true);
        link.removeAttribute("href");
        press("link", contextMenu());
        expect(isOpen("popup")).toBe(false);
      } finally {
        (holder === document.body ? link : holder).remove();
      }
    },
  );

  it("NavigationMenu: an interestfor button naming the panel is spared", async () => {
    const user = setupUser();
    const fact = vi.fn<NavFact>();
    render(<NavTree onFact={fact} />);
    await open(user, "trigger", "popup");
    byId("outside").setAttribute("interestfor", byId("popup").id);
    press("outside", contextMenu());
    expect(isOpen("popup")).toBe(true);
    byId("outside").removeAttribute("interestfor");
    press("outside", contextMenu());
    expect(isOpen("popup")).toBe(false);
  });

  // Review 281 survivor 2 (#292): only an `interestfor` naming this popup spares the element.
  it.each(["Popover", "NavigationMenu"] as const)(
    "%s: an interestfor button naming a different id is not spared",
    async (component) => {
      const user = setupUser();
      const fact = vi.fn<PopoverFact & NavFact>();
      render(
        <>
          <span id="elsewhere">elsewhere</span>
          {component === "Popover" ? <PopoverTree onFact={fact} /> : <NavTree onFact={fact} />}
        </>,
      );
      await open(user, "trigger", "popup");
      byId("outside").setAttribute("interestfor", "elsewhere");
      const event = press("outside", contextMenu());
      expect(isOpen("popup")).toBe(false);
      await flushTasks(2);
      expect(fact).toHaveBeenCalledTimes(1);
      expect(fact.mock.calls[0]![1].event).toBe(event);
    },
  );

  it("a Popover opened by interest from inside an outer one, rendered elsewhere: nested through that element", async () => {
    const user = setupUser();
    const outer = vi.fn<PopoverFact>();
    const inner = vi.fn<PopoverFact>();
    render(
      <>
        <button type="button" data-testid="outside">
          Outside
        </button>
        <Popover.Root openChangeAction={byKind(undefined, outer)}>
          <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
          <Popover.Popup data-testid="popup" aria-label="Filters">
            <Popover.Root openChangeAction={byKind(undefined, inner)}>
              <Popover.experimental_InterestTrigger data-testid="interest">
                Preview
              </Popover.experimental_InterestTrigger>
              {createPortal(
                <Popover.Popup data-testid="inner" aria-label="Preview">
                  <span data-testid="inner-content">preview</span>
                </Popover.Popup>,
                document.body,
              )}
            </Popover.Root>
          </Popover.Popup>
        </Popover.Root>
      </>,
    );
    await open(user, "trigger", "popup");
    await act(async () => gainInterest(byId("inner"), byId("interest")));
    await flushTasks(2);
    expect(isOpen("inner")).toBe(true);
    // The inner Root has no Trigger: only the source the show used (the element with interest,
    // inside the outer popup) nests it.
    press("inner-content", contextMenu());
    expect(isOpen("inner")).toBe(true);
    expect(isOpen("popup")).toBe(true);
    const event = press("outside", contextMenu());
    expect(isOpen("inner")).toBe(false);
    expect(isOpen("popup")).toBe(false);
    await flushTasks(2);
    expect(inner.mock.calls[0]![1].event).toBe(event);
    expect(outer.mock.calls[0]![1].event).toBe(event);
  });

  // Review 281 survivor 1 (#292): a popup found shown when its ref attaches (opened before
  // hydration) had no show of the library's, so the Trigger stands in for its source. jsdom
  // cannot hydrate a portal, so the row reaches the same attach path on the client: a sibling's
  // ref, which runs before the Popup's, shows it (with the Trigger as the browser's source) before
  // the library listens to it.
  it("a nested Popover found shown at attach, rendered elsewhere: nested through its Trigger", async () => {
    const user = setupUser();
    const outer = vi.fn<PopoverFact>();
    const inner = vi.fn<PopoverFact>();
    const showEarly = (element: HTMLElement | null) => {
      const popup = document.querySelector<HTMLElement>('[data-testid="inner"]');
      if (element !== null && popup !== null && !popup.matches(":popover-open")) {
        popup.showPopover({ source: byId("inner-trigger") } as ShowPopoverOptions);
      }
    };
    function Tree({ mounted }: { mounted: boolean }) {
      return (
        <>
          <button type="button" data-testid="outside">
            Outside
          </button>
          <Popover.Root openChangeAction={byKind(undefined, outer)}>
            <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
            <Popover.Popup data-testid="popup" aria-label="Filters">
              <Popover.Root openChangeAction={byKind(undefined, inner)}>
                <Popover.Trigger data-testid="inner-trigger">Dates</Popover.Trigger>
                {mounted &&
                  createPortal(
                    <>
                      <span ref={showEarly} />
                      <Popover.Popup data-testid="inner" aria-label="Dates">
                        <span data-testid="inner-content">dates</span>
                      </Popover.Popup>
                    </>,
                    document.body,
                  )}
              </Popover.Root>
            </Popover.Popup>
          </Popover.Root>
        </>
      );
    }
    const { rerender } = render(<Tree mounted={false} />);
    await open(user, "trigger", "popup");
    rerender(<Tree mounted />);
    await flushTasks(2);
    expect(isOpen("inner")).toBe(true);
    expect(isOpen("popup")).toBe(true);
    expect(byId("popup").contains(byId("inner"))).toBe(false);
    // The library saw no show: only the Trigger fallback nests it in the outer popup.
    press("inner-content", contextMenu());
    expect(isOpen("inner")).toBe(true);
    expect(isOpen("popup")).toBe(true);
    const event = press("outside", contextMenu());
    expect(isOpen("inner")).toBe(false);
    expect(isOpen("popup")).toBe(false);
    await flushTasks(2);
    expect(outer).toHaveBeenCalledTimes(1);
    expect(outer.mock.calls[0]![1].event).toBe(event);
  });

  it("JS-free mode: a nested Popover shown by a foreign invoker inside the outer one is nested through it", async () => {
    const user = setupUser();
    render(
      <>
        <button type="button" data-testid="outside">
          Outside
        </button>
        <Popover.Root>
          <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
          <Popover.Popup data-testid="popup" aria-label="Filters">
            <Popover.Root>
              <button type="button" data-testid="foreign">
                Dates
              </button>
              {createPortal(
                <Popover.Popup data-testid="inner" aria-label="Dates">
                  <span data-testid="inner-content">dates</span>
                </Popover.Popup>,
                document.body,
              )}
            </Popover.Root>
          </Popover.Popup>
        </Popover.Root>
      </>,
    );
    await open(user, "trigger", "popup");
    // The browser's own show, with the consumer's button as its source.
    act(() => {
      byId("inner").showPopover({ source: byId("foreign") } as ShowPopoverOptions);
    });
    await flushTasks(2);
    expect(isOpen("inner")).toBe(true);
    press("inner-content", contextMenu());
    expect(isOpen("inner")).toBe(true);
    expect(isOpen("popup")).toBe(true);
  });
});

describe("Dialog lightDismiss: a right- or middle-click outside closes it (#292)", () => {
  /** A press on the ::backdrop: on the dialog itself, outside its border box. */
  const onBackdrop = <T extends MouseEventInit>(init: T): T => ({
    ...init,
    clientX: -20,
    clientY: -20,
  });
  const backdropContextMenu = () =>
    new PointerEvent("contextmenu", onBackdrop({ bubbles: true, cancelable: true, button: 2 }));
  const backdropMiddleDown = () =>
    new PointerEvent(
      "pointerdown",
      onBackdrop({ bubbles: true, cancelable: true, button: 1, buttons: 4 }),
    );

  function dispatch(target: Element, event: Event): Event {
    act(() => {
      target.dispatchEvent(event);
    });
    return event;
  }

  async function openDialog(user: ReturnType<typeof setupUser>) {
    await user.click(byId("trigger"));
    // The `toggle` task attaches a non-modal dialog's document listeners.
    await flushTasks(2);
    expect((byId("popup") as HTMLDialogElement).open).toBe(true);
  }

  // jsdom has no `closedBy`: the flag keeps the JS baseline, and the listener is the same with
  // native `closedby="any"` (the browser rows cover that path).
  describe.each([
    ["modal", true],
    ["non-modal", false],
  ] as const)("%s", (_label, modal) => {
    const outside = (make: "right" | "middle"): [Element, Event] =>
      modal
        ? [byId("popup"), make === "right" ? backdropContextMenu() : backdropMiddleDown()]
        : [byId("outside"), make === "right" ? contextMenu() : middleDown()];

    function Tree({ fact, lightDismiss = true }: { fact: DialogFact; lightDismiss?: boolean }) {
      return (
        <>
          <button type="button" data-testid="outside">
            Outside
          </button>
          <DialogHarness
            mode="uncontrolled"
            fact={fact}
            modal={modal}
            popup={{ lightDismiss, experimental_closedBy: true }}
          />
        </>
      );
    }

    it.each(["right", "middle"] as const)(
      "a %s-click outside: a 'dismiss' fact named by the press, not prevented",
      async (button) => {
        const user = setupUser();
        const fact = vi.fn<DialogFact>();
        render(<Tree fact={fact} />);
        await openDialog(user);
        const [target, event] = outside(button);
        dispatch(target, event);
        expect((byId("popup") as HTMLDialogElement).open).toBe(false);
        expect(event.defaultPrevented).toBe(false);
        await flushTasks(2);
        expect(fact).toHaveBeenCalledTimes(1);
        expect(fact.mock.calls[0]![0]).toBe(false);
        expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
        expect(fact.mock.calls[0]![1].event).toBe(event);
      },
    );

    it("a right- or middle-click inside, or a primary press outside: still open", async () => {
      const user = setupUser();
      const fact = vi.fn<DialogFact>();
      render(<Tree fact={fact} />);
      await openDialog(user);
      press("content", contextMenu());
      press("content", middleDown());
      press("outside", primaryDown());
      if (modal) dispatch(byId("popup"), new PointerEvent("contextmenu", { bubbles: true }));
      await flushTasks(2);
      expect((byId("popup") as HTMLDialogElement).open).toBe(true);
      expect(fact).not.toHaveBeenCalled();
    });

    it("without lightDismiss: nothing closes", async () => {
      const user = setupUser();
      const fact = vi.fn<DialogFact>();
      render(<Tree fact={fact} lightDismiss={false} />);
      await openDialog(user);
      for (const button of ["right", "middle"] as const) dispatch(...outside(button));
      await flushTasks(2);
      expect((byId("popup") as HTMLDialogElement).open).toBe(true);
      expect(fact).not.toHaveBeenCalled();
    });
  });

  // As the `click` light dismiss (#116): the Trigger of a non-modal dialog is outside it.
  it("non-modal: a right-click on the Trigger closes it", async () => {
    const user = setupUser();
    const fact = vi.fn<DialogFact>();
    render(
      <DialogHarness
        mode="uncontrolled"
        fact={fact}
        modal={false}
        popup={{ lightDismiss: true }}
      />,
    );
    await openDialog(user);
    const event = press("trigger", contextMenu());
    expect((byId("popup") as HTMLDialogElement).open).toBe(false);
    await flushTasks(2);
    expect(fact).toHaveBeenCalledTimes(1);
    expect(fact.mock.calls[0]![1].event).toBe(event);
  });

  // Review 291 F1: `contains` stops at a shadow boundary; the composed path does not.
  it.each(["open", "closed"] as const)(
    "non-modal: a right- or middle-click in a shadow root (mode %s) inside the dialog keeps it open",
    async (mode) => {
      const user = setupUser();
      const fact = vi.fn<DialogFact>();
      let inner: HTMLButtonElement | null = null;
      const attach = (host: HTMLSpanElement | null) => {
        if (host === null || host.shadowRoot !== null || inner !== null) return;
        const shadow = host.attachShadow({ mode });
        inner = document.createElement("button");
        shadow.append(inner);
      };
      render(
        <>
          <button type="button" data-testid="outside">
            Outside
          </button>
          <DialogHarness
            mode="uncontrolled"
            fact={fact}
            modal={false}
            popup={{ lightDismiss: true }}
            content={<span data-testid="host" ref={attach} />}
          />
        </>,
      );
      await openDialog(user);
      expect(inner).not.toBeNull();
      const composed = (init: PointerEventInit, type: string) =>
        new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, ...init });
      act(() => {
        inner!.dispatchEvent(composed({ button: 2 }, "contextmenu"));
        inner!.dispatchEvent(composed({ button: 1, buttons: 4 }, "pointerdown"));
      });
      await flushTasks(2);
      expect((byId("popup") as HTMLDialogElement).open).toBe(true);
      expect(fact).not.toHaveBeenCalled();
      const event = press("outside", contextMenu());
      expect((byId("popup") as HTMLDialogElement).open).toBe(false);
      await flushTasks(2);
      expect(fact.mock.calls[0]![1].event).toBe(event);
    },
  );

  // The document listeners, as for popover parts (#306): the middle `pointerdown` is heard in the
  // capture phase, before a handler in the page could stop it; the `contextmenu` in the bubble
  // phase, after a region's own handler, which can stop it.
  it("non-modal: a middle pointerdown stopped inside the page still closes it; a stopped contextmenu does not", async () => {
    const user = setupUser();
    const fact = vi.fn<DialogFact>();
    render(
      <>
        <button type="button" data-testid="outside">
          Outside
        </button>
        <DialogHarness
          mode="uncontrolled"
          fact={fact}
          modal={false}
          popup={{ lightDismiss: true }}
        />
      </>,
    );
    const stop = (event: Event) => event.stopPropagation();
    byId("outside").addEventListener("pointerdown", stop);
    byId("outside").addEventListener("contextmenu", stop);
    await openDialog(user);
    press("outside", contextMenu());
    await flushTasks(2);
    expect((byId("popup") as HTMLDialogElement).open).toBe(true);
    expect(fact).not.toHaveBeenCalled();
    const event = press("outside", middleDown());
    expect((byId("popup") as HTMLDialogElement).open).toBe(false);
    await flushTasks(2);
    expect(fact).toHaveBeenCalledTimes(1);
    expect(fact.mock.calls[0]![1].event).toBe(event);
  });

  it("a right-click after the close does nothing (the document listeners left with it)", async () => {
    const user = setupUser();
    const fact = vi.fn<DialogFact>();
    render(
      <DialogHarness
        mode="uncontrolled"
        fact={fact}
        modal={false}
        popup={{ lightDismiss: true }}
      />,
    );
    await openDialog(user);
    await user.click(byId("close"));
    await flushTasks(2);
    expect((byId("popup") as HTMLDialogElement).open).toBe(false);
    const requestClose = vi.spyOn(byId("popup") as HTMLDialogElement, "requestClose");
    document.body.dispatchEvent(contextMenu());
    expect(requestClose).not.toHaveBeenCalled();
    expect(fact).not.toHaveBeenCalled();
  });

  // Innermost first: the Dialog is in the same registry, ordered by nesting (#306), so the
  // Popover records the press before the dialog's close.
  it("a Popover inside a non-modal Dialog: a right-click outside closes the Popover first, each named by it", async () => {
    const user = setupUser();
    const outer = vi.fn<DialogFact>();
    const inner = vi.fn<PopoverFact>();
    render(
      <>
        <button type="button" data-testid="outside">
          Outside
        </button>
        <DialogHarness
          mode="uncontrolled"
          fact={outer}
          modal={false}
          popup={{ lightDismiss: true }}
          content={
            <Popover.Root openChangeAction={byKind(undefined, inner)}>
              <Popover.Trigger data-testid="inner-trigger">Filters</Popover.Trigger>
              <Popover.Popup data-testid="inner" aria-label="Filters">
                filters
              </Popover.Popup>
            </Popover.Root>
          }
        />
      </>,
    );
    await openDialog(user);
    await open(user, "inner-trigger", "inner");
    const order: string[] = [];
    const popover = byId("inner");
    const hide = popover.hidePopover.bind(popover);
    vi.spyOn(popover, "hidePopover").mockImplementation(() => {
      order.push("popover");
      hide();
    });
    const dialog = byId("popup") as HTMLDialogElement;
    const requestClose = dialog.requestClose.bind(dialog);
    vi.spyOn(dialog, "requestClose").mockImplementation((value?: string) => {
      order.push("dialog");
      requestClose(value);
    });
    const event = press("outside", contextMenu());
    expect(order).toEqual(["popover", "dialog"]);
    await flushTasks(2);
    expect(inner.mock.calls).toEqual([[false, expect.objectContaining({ reason: "dismiss" })]]);
    expect(inner.mock.calls[0]![1].event).toBe(event);
    expect(outer.mock.calls).toEqual([[false, expect.objectContaining({ reason: "dismiss" })]]);
    expect(outer.mock.calls[0]![1].event).toBe(event);
  });

  it("Drawer (lightDismiss by default when modal): a right-click on the backdrop closes it", async () => {
    const user = setupUser();
    const fact = vi.fn<DrawerActionFn>();
    render(<DrawerHarness mode="uncontrolled" fact={fact} />);
    await openDialog(user);
    const event = dispatch(byId("popup"), backdropContextMenu());
    expect((byId("popup") as HTMLDialogElement).open).toBe(false);
    await flushTasks(2);
    expect(fact).toHaveBeenCalledTimes(1);
    expect(fact.mock.calls[0]![1].reason).toBe("dismiss");
    expect(fact.mock.calls[0]![1].event).toBe(event);
  });

  it("AlertDialog (no light dismiss): a right- or middle-click on the backdrop does nothing", async () => {
    const user = setupUser();
    const fact = vi.fn<AlertActionFn>();
    render(<AlertHarness mode="uncontrolled" fact={fact} />);
    await openDialog(user);
    dispatch(byId("popup"), backdropContextMenu());
    dispatch(byId("popup"), backdropMiddleDown());
    await flushTasks(2);
    expect((byId("popup") as HTMLDialogElement).open).toBe(true);
    expect(fact).not.toHaveBeenCalled();
  });
});
