// #333: a press on a popup while a view transition animates it. The browser does not hit-test an
// element it paints as a snapshot, so the press lands on `<html>` (conventions 5.1, "Input during
// a view transition"), and light dismiss would close the popup. The library ends the transition at
// the press instead (conventions 3.9.19): the popup stays open. With a mouse the click goes to the
// popup itself, since the press did not begin on the item; the next one reaches it. Measurements:
// memo/developer/issue-333.md.
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { startTransition, Suspense, use, useState, ViewTransition } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mouse, touch } from "../../__tests__/browser-commands.js";
import {
  addStyle,
  leaveActEnvironment,
  onCleanup,
  sleep,
} from "../../__tests__/browser-helpers.js";
import { browserName } from "../../__tests__/engine.js";
import { AlertDialog } from "../../alert-dialog/index.js";
import { Combobox } from "../../combobox/index.js";
import { Dialog } from "../../dialog/index.js";
import { Drawer } from "../../drawer/index.js";
import { HoverCard } from "../../hover-card/index.js";
import { Menu } from "../../menu/index.js";
import { MultiSelect } from "../../multi-select/index.js";
import { NavigationMenu } from "../../navigation-menu/index.js";
import { Popover } from "../../popover/index.js";
import { byKind } from "../../__tests__/by-kind.js";

// The item's centre: inside the popup, and over the page's own button behind it.
const ITEM = [200, 195] as const;

const CSS = `
  .trigger { position: fixed; left: 10px; top: 10px; width: 60px; height: 30px; padding: 0; }
  /* Over the library's own placement: the popup covers the same box in every engine. */
  .popup {
    position: fixed !important; position-area: none !important; position-try: none !important;
    inset: 120px auto auto 100px !important; margin: 0 !important; align-self: auto !important;
    justify-self: auto !important; box-sizing: border-box; width: 200px !important;
    height: 150px !important; padding: 0 !important; border: 0; transition: none !important;
  }
  .item { position: absolute; left: 50px; top: 50px; width: 100px; height: 50px; padding: 0; }
  .behind { position: fixed; left: 100px; top: 120px; width: 200px; height: 150px; }
  .input { position: fixed; left: 100px; top: 10px; }
  .other { position: fixed; left: 320px; top: 10px; }
  /* Long, so that the press always lands inside it; each test cuts it at its end. */
  ::view-transition-old(*), ::view-transition-new(*) { animation: 5s both press-fade; }
  @keyframes press-fade { from { opacity: 0.5; } }
`;
const PAGE_POLICY = `
  ::view-transition { pointer-events: none; }
  ::view-transition-group(*) { pointer-events: auto; }
  ::view-transition-group(root) { pointer-events: none; }
`;

const byId = (id: string) => screen.getByTestId(id);
const isOpen = (id = "popup") => byId(id).matches(":popover-open, dialog[open]");

interface Calls {
  readonly fact: (open: boolean, details: { readonly reason: string }) => void;
  readonly item: () => void;
  readonly behind: () => void;
}

const popupProps = { "data-testid": "popup", className: "popup", transition: "pop" } as const;
const triggerProps = { "data-testid": "trigger", className: "trigger" } as const;
const itemProps = { "data-testid": "item", className: "item" } as const;

const itemButton = (item: () => void) => (
  <button {...itemProps} onClick={item}>
    Item
  </button>
);

const parts = {
  Popover: ({ fact, item }: Calls) => (
    <Popover.Root openChangeAction={byKind(undefined, fact)}>
      <Popover.Trigger {...triggerProps}>Open</Popover.Trigger>
      <Popover.Popup {...popupProps} aria-label="Popup">
        {itemButton(item)}
      </Popover.Popup>
    </Popover.Root>
  ),
  Menu: ({ fact, item }: Calls) => (
    <Menu.Root openChangeAction={byKind(undefined, fact)}>
      <Menu.Trigger {...triggerProps}>Open</Menu.Trigger>
      <Menu.Popup {...popupProps}>
        <Menu.Item {...itemProps} action={item}>
          Item
        </Menu.Item>
      </Menu.Popup>
    </Menu.Root>
  ),
  MultiSelect: ({ fact, item }: Calls) => (
    <MultiSelect.Root openChangeAction={byKind(undefined, fact)} valueChangeAction={item}>
      <MultiSelect.Trigger {...triggerProps} aria-label="Toppings">
        Open
      </MultiSelect.Trigger>
      <MultiSelect.Popup {...popupProps}>
        <MultiSelect.List>
          <MultiSelect.Option {...itemProps} value="a">
            Item
          </MultiSelect.Option>
        </MultiSelect.List>
      </MultiSelect.Popup>
    </MultiSelect.Root>
  ),
  Combobox: ({ fact, item }: Calls) => (
    <Combobox.Root openChangeAction={byKind(undefined, fact)} valueChangeAction={item}>
      <Combobox.Input aria-label="Country" className="input" />
      <Combobox.Trigger {...triggerProps} aria-label="Show all">
        Open
      </Combobox.Trigger>
      <Combobox.Popup {...popupProps}>
        <Combobox.List>
          <Combobox.Option {...itemProps} value="a">
            Item
          </Combobox.Option>
        </Combobox.List>
      </Combobox.Popup>
    </Combobox.Root>
  ),
  NavigationMenu: ({ fact, item }: Calls) => (
    <NavigationMenu.Root aria-label="Main">
      <NavigationMenu.List>
        <NavigationMenu.Item openChangeAction={byKind(undefined, fact)}>
          <NavigationMenu.Trigger {...triggerProps}>Open</NavigationMenu.Trigger>
          <NavigationMenu.Popup {...popupProps}>{itemButton(item)}</NavigationMenu.Popup>
        </NavigationMenu.Item>
      </NavigationMenu.List>
    </NavigationMenu.Root>
  ),
  Dialog: ({ fact, item }: Calls) => (
    <Dialog.Root modal={false} openChangeAction={byKind(undefined, fact)}>
      <Dialog.Trigger {...triggerProps}>Open</Dialog.Trigger>
      <Dialog.Popup {...popupProps} aria-label="Popup" lightDismiss>
        {itemButton(item)}
      </Dialog.Popup>
    </Dialog.Root>
  ),
  "Dialog, native closedby": ({ fact, item }: Calls) => (
    <Dialog.Root modal={false} openChangeAction={byKind(undefined, fact)}>
      <Dialog.Trigger {...triggerProps}>Open</Dialog.Trigger>
      <Dialog.Popup {...popupProps} aria-label="Popup" lightDismiss experimental_closedBy>
        {itemButton(item)}
      </Dialog.Popup>
    </Dialog.Root>
  ),
  "modal Dialog": ({ fact, item }: Calls) => (
    <Dialog.Root openChangeAction={byKind(undefined, fact)}>
      <Dialog.Trigger {...triggerProps}>Open</Dialog.Trigger>
      <Dialog.Popup {...popupProps} aria-label="Popup" lightDismiss>
        {itemButton(item)}
      </Dialog.Popup>
    </Dialog.Root>
  ),
  AlertDialog: ({ fact, item }: Calls) => (
    <AlertDialog.Root openChangeAction={byKind(undefined, fact)}>
      <AlertDialog.Trigger {...triggerProps}>Open</AlertDialog.Trigger>
      <AlertDialog.Popup {...popupProps} aria-label="Popup" aria-describedby="none">
        {itemButton(item)}
      </AlertDialog.Popup>
    </AlertDialog.Root>
  ),
  Drawer: ({ fact, item }: Calls) => (
    <Drawer.Root openChangeAction={byKind(undefined, fact)}>
      <Drawer.Trigger {...triggerProps}>Open</Drawer.Trigger>
      <Drawer.Popup {...popupProps} aria-label="Popup" lightDismiss side="left">
        {itemButton(item)}
      </Drawer.Popup>
    </Drawer.Root>
  ),
  HoverCard: ({ fact, item }: Calls) => (
    <HoverCard.Root open openChangeAction={fact}>
      <HoverCard.Trigger {...triggerProps} href="#card">
        Open
      </HoverCard.Trigger>
      <HoverCard.Popup {...popupProps}>{itemButton(item)}</HoverCard.Popup>
    </HoverCard.Root>
  ),
} satisfies Record<string, (calls: Calls) => ReactNode>;
type Part = keyof typeof parts;
const opensByClick = (Object.keys(parts) as Part[]).filter((part) => part !== "HoverCard");

let bump: () => void;
function Other() {
  const [count, setCount] = useState(0);
  bump = () => startTransition(() => setCount((c) => c + 1));
  return (
    <ViewTransition default="other">
      <i className="other">{count}</i>
    </ViewTransition>
  );
}

function setup(part: Part, css = "") {
  addStyle(CSS + css);
  const calls = { fact: vi.fn(), item: vi.fn(), behind: vi.fn() };
  render(
    <>
      <button className="behind" onClick={calls.behind}>
        Behind
      </button>
      <Other />
      {parts[part](calls)}
    </>,
  );
  return calls;
}

/** Waits until a view transition paints its snapshots. */
async function animating() {
  await vi.waitFor(() => expect(document.activeViewTransition).toBeTruthy());
  await document.activeViewTransition!.ready;
  await sleep(50);
  // The press is meant for the item: it is where the rows press.
  const box = byId("item").getBoundingClientRect();
  expect([box.x + box.width / 2, box.y + box.height / 2]).toEqual([...ITEM]);
}

/**
 * Cuts every view transition still running (the close may start one) and lets React finish.
 * Only once `ready`: React reports a transition cut before that as an error.
 */
async function finish() {
  for (let quiet = 0; quiet < 2; quiet++) {
    await sleep(60);
    const running = document.activeViewTransition;
    if (!running) continue;
    quiet = -1;
    await running.ready;
    running.skipTransition();
    await running.finished;
  }
}

async function openAndRest() {
  byId("trigger").click();
  await animating();
  await finish();
  expect(isOpen()).toBe(true);
}

/** The targets of every `pointerdown` from here on. */
function recordPresses(): (EventTarget | null)[] {
  const targets: (EventTarget | null)[] = [];
  const record = (event: Event) => void targets.push(event.target);
  window.addEventListener("pointerdown", record, true);
  onCleanup(() => window.removeEventListener("pointerdown", record, true));
  return targets;
}

beforeEach(() => {
  leaveActEnvironment();
});
// A transition of 5 s left running would be the next row's.
afterEach(finish);

/** One click: nothing closed, nothing pressed; the next click acts on the item. */
async function expectSaved(part: Part, calls: ReturnType<typeof setup>) {
  expect(isOpen()).toBe(true);
  expect(calls.fact).not.toHaveBeenCalled();
  expect(calls.behind).not.toHaveBeenCalled();
  expect(calls.item).not.toHaveBeenCalled();
  if (part === "MultiSelect" || part === "Combobox") {
    expect(screen.getByRole("combobox")).toHaveAttribute("aria-expanded", "true");
  }
  await mouse.click(...ITEM);
  await vi.waitFor(() => expect(calls.item).toHaveBeenCalledTimes(1));
  // Picking an item closes these.
  if (part !== "Menu" && part !== "Combobox") expect(isOpen()).toBe(true);
}

describe("a press on a popup while its own opening animates (#333)", () => {
  it.each(opensByClick)("%s: ends the transition, the popup stays open", async (part) => {
    const calls = setup(part);
    byId("trigger").click();
    await animating();
    const transition = document.activeViewTransition!;
    const focused = document.activeElement;
    await mouse.click(...ITEM);
    await transition.finished;
    await finish();
    expect(document.activeElement).toBe(focused);
    await expectSaved(part, calls);
  });

  it.each(["Popover", "Dialog"] as const)(
    "%s: with the page-policy CSS of conventions 5.1 too",
    async (part) => {
      const calls = setup(part, PAGE_POLICY);
      byId("trigger").click();
      await animating();
      await mouse.click(...ITEM);
      await finish();
      await expectSaved(part, calls);
    },
  );

  it.each(["Popover", "Menu", "NavigationMenu", "Dialog", "MultiSelect"] as const)(
    "%s: the middle and the right button leave it open",
    async (part) => {
      const menus: (EventTarget | null)[] = [];
      const noMenu = (event: Event) => {
        event.preventDefault();
        menus.push(event.target);
      };
      window.addEventListener("contextmenu", noMenu);
      onCleanup(() => window.removeEventListener("contextmenu", noMenu));
      const calls = setup(part);
      byId("trigger").click();
      await animating();
      await mouse.click(...ITEM, "middle");
      await finish();
      expect(isOpen()).toBe(true);
      document.startViewTransition(() => {});
      await animating();
      await mouse.click(...ITEM, "right");
      await finish();
      expect(isOpen()).toBe(true);
      expect(menus).toEqual([byId("item")]);
      expect(calls.fact).not.toHaveBeenCalled();
    },
  );

  it.runIf(browserName === "chromium").each(["Popover", "MultiSelect", "Dialog"] as const)(
    "%s: a tap reaches the item at once",
    async (part) => {
      onCleanup(() => void touch.releaseHeld());
      const calls = setup(part);
      byId("trigger").click();
      await animating();
      await touch.start(...ITEM);
      await touch.end();
      await vi.waitFor(() => expect(calls.item).toHaveBeenCalledTimes(1));
      await finish();
      expect(isOpen()).toBe(true);
    },
  );

  it.each(["Popover", "Menu", "Combobox", "Dialog"] as const)(
    "%s: released outside, it stays open too",
    async (part) => {
      const calls = setup(part);
      byId("trigger").click();
      await animating();
      await mouse.down(...ITEM);
      await mouse.up(330, 400);
      await finish();
      await expectSaved(part, calls);
    },
  );

  it("a press outside still closes it", async () => {
    const calls = setup("Popover");
    byId("trigger").click();
    await animating();
    await mouse.click(330, 400);
    await finish();
    expect(isOpen()).toBe(false);
    expect(calls.fact.mock.calls.map(([open, { reason }]) => [open, reason])).toEqual([
      [false, "dismiss"],
    ]);
  });
});

describe("a press on an open popup while something else animates (#333)", () => {
  it("another React boundary: the item is clicked, the transition goes on", async () => {
    const calls = setup("Popover");
    await openAndRest();
    bump();
    await animating();
    const transition = document.activeViewTransition;
    await mouse.click(...ITEM);
    expect(calls.item).toHaveBeenCalledTimes(1);
    expect(document.activeViewTransition).toBe(transition);
    await finish();
    expect(isOpen()).toBe(true);
  });

  it.each(Object.keys(parts) as Part[])(
    "%s: the app's own transition ends, with its `finished`",
    async (part) => {
      const calls = setup(part);
      if (part === "HoverCard") {
        await vi.waitFor(() => expect(isOpen()).toBe(true));
        await finish();
      } else {
        await openAndRest();
      }
      const finished = vi.fn();
      const transition = document.startViewTransition(() => {});
      void transition.finished.then(finished);
      await animating();
      const presses = recordPresses();
      // Read first: picking it may close the popup.
      const item = byId("item");
      await mouse.click(...ITEM);
      if (presses[0] === item) {
        // Firefox: a modal dialog is hit through the app's transition.
        expect(calls.item).toHaveBeenCalledTimes(1);
        await finish();
        return;
      }
      await vi.waitFor(() => expect(finished).toHaveBeenCalledTimes(1));
      await finish();
      await expectSaved(part, calls);
    },
  );

  // Chromium sends a press during the update callback to `<html>`; Firefox and WebKit still hit
  // the page, so there the item is clicked.
  it.each(["Popover", "Menu", "Combobox", "MultiSelect", "Dialog"] as const)(
    "%s: a click while the app's update callback runs is not one outside",
    async (part) => {
      const calls = setup(part);
      await openAndRest();
      const transition = document.startViewTransition(() => sleep(400));
      const failed = vi.fn();
      transition.ready.catch(failed);
      await sleep(80);
      const presses = recordPresses();
      // Read first: picking it may close the popup.
      const item = byId("item");
      await mouse.click(...ITEM);
      if (presses[0] === item) {
        await vi.waitFor(() => expect(calls.item).toHaveBeenCalledTimes(1));
        return;
      }
      await transition.finished;
      await finish();
      expect(failed).not.toHaveBeenCalled();
      await expectSaved(part, calls);
    },
  );

  // React starts the next transition commit when the one that was cut has finished: the release
  // finds its snapshots.
  it.each(["fixed", "in flow"] as const)(
    "a queued transition commit (%s) starts before the release: the popup stays open",
    async (layout) => {
      addStyle(CSS);
      const facts = vi.fn();
      const item = vi.fn();
      let grow: () => void;
      function Queued() {
        const [size, setSize] = useState(20);
        grow = () => startTransition(() => setSize((current) => current + 60));
        return (
          <ViewTransition default="other">
            <div style={{ height: size, ...(layout === "fixed" ? { position: "fixed" } : {}) }}>
              {size}
            </div>
          </ViewTransition>
        );
      }
      render(
        <>
          <Queued />
          <Popover.Root openChangeAction={byKind(undefined, facts)}>
            <Popover.Trigger {...triggerProps}>Open</Popover.Trigger>
            <Popover.Popup {...popupProps} aria-label="Popup">
              <Queued />
              {itemButton(item)}
            </Popover.Popup>
          </Popover.Root>
        </>,
      );
      byId("trigger").click();
      await animating();
      grow!();
      await sleep(30);
      const first = document.activeViewTransition;
      await mouse.down(...ITEM);
      await vi.waitFor(() => {
        expect(document.activeViewTransition).toBeTruthy();
        expect(document.activeViewTransition).not.toBe(first);
      });
      await document.activeViewTransition!.ready;
      await sleep(50);
      await mouse.up(...ITEM);
      await finish();
      expect(isOpen()).toBe(true);
      expect(facts).not.toHaveBeenCalled();
      await mouse.click(...ITEM);
      await vi.waitFor(() => expect(item).toHaveBeenCalledTimes(1));
    },
  );

  it.each(browserName === "chromium" ? ["mouse", "touch"] : ["mouse"])(
    "content that a Suspense boundary reveals during the press (%s)",
    async (pointer) => {
      onCleanup(() => void touch.releaseHeld());
      // The popup grows with its content, so the whole page is captured for the reveal.
      addStyle(
        `${CSS} .popup.grows { height: auto !important; } .grows div { padding-top: 110px; }`,
      );
      const facts = vi.fn();
      let reveal: (text: string) => void;
      const text = new Promise<string>((resolve) => {
        reveal = resolve;
      });
      const Late = () => <p style={{ height: 80 }}>{use(text)}</p>;
      render(
        <Popover.Root openChangeAction={byKind(undefined, facts)}>
          <Popover.Trigger {...triggerProps}>Open</Popover.Trigger>
          <Popover.Popup {...popupProps} className="popup grows" aria-label="Popup">
            <ViewTransition default="other">
              <div>
                {itemButton(() => {})}
                <Suspense fallback={<p>Loading</p>}>
                  <Late />
                </Suspense>
              </div>
            </ViewTransition>
          </Popover.Popup>
        </Popover.Root>,
      );
      byId("trigger").click();
      await animating();
      reveal!("Done");
      await sleep(50);
      if (pointer === "touch") await touch.start(...ITEM);
      else await mouse.down(...ITEM);
      await vi.waitFor(() => expect(screen.getByText("Done")).toBeInTheDocument());
      await sleep(100);
      if (pointer === "touch") await touch.end();
      else await mouse.up(...ITEM);
      await finish();
      expect(isOpen()).toBe(true);
      expect(facts).not.toHaveBeenCalled();
    },
  );

  // Chromium decides a tap's light dismiss by the point of the release, whatever captured the
  // pointer: the queued transition must be gone by then.
  describe.runIf(browserName === "chromium")("a tap, with a transition commit queued", () => {
    let grow: () => void;
    function Queued() {
      const [size, setSize] = useState(20);
      grow = () => startTransition(() => setSize((current) => current + 60));
      return (
        <ViewTransition default="other">
          <div style={{ height: size }}>{size}</div>
        </ViewTransition>
      );
    }

    it.each(
      (["Popover", "Menu", "MultiSelect", "Combobox"] as const).flatMap((part) =>
        [0, 60, 120, 300].map((hold) => [part, hold] as const),
      ),
    )("%s, held for %i ms: the item is picked", async (part, hold) => {
      onCleanup(() => void touch.releaseHeld());
      addStyle(CSS);
      const calls = { fact: vi.fn(), item: vi.fn(), behind: vi.fn() };
      render(
        <>
          <Queued />
          {parts[part](calls)}
        </>,
      );
      byId("trigger").click();
      await animating();
      grow!();
      await sleep(30);
      await touch.start(...ITEM);
      await sleep(hold);
      await touch.end();
      await sleep(100);
      await finish();
      expect(calls.fact).not.toHaveBeenCalled();
      expect(calls.item).toHaveBeenCalledTimes(1);
    });
  });

  it("a finger whose release is never heard: transitions run again after a second", async () => {
    setup("Popover");
    await openAndRest();
    document.startViewTransition(() => {});
    await animating();
    document.documentElement.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        composed: true,
        isPrimary: true,
        pointerId: 12345,
        pointerType: "touch",
        clientX: ITEM[0],
        clientY: ITEM[1],
      }),
    );
    await sleep(100);
    const during = document.startViewTransition(() => {});
    await during.finished;
    await sleep(1000);
    const later = document.startViewTransition(() => {});
    await animating();
    await sleep(100);
    expect(document.activeViewTransition).toBe(later);
    expect(isOpen()).toBe(true);
  });

  it("a press outside after it, and a press with no release, act as usual", async () => {
    const calls = setup("Popover");
    await openAndRest();
    document.startViewTransition(() => {});
    await animating();
    // A script's press: no pointer behind it, no release.
    document.documentElement.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        composed: true,
        isPrimary: true,
        pointerId: 12345,
        clientX: ITEM[0],
        clientY: ITEM[1],
      }),
    );
    await finish();
    expect(isOpen()).toBe(true);
    // Later transitions run to their end.
    const later = document.startViewTransition(() => {});
    await animating();
    expect(document.activeViewTransition).toBe(later);
    await finish();
    await mouse.click(330, 400);
    expect(isOpen()).toBe(false);
    expect(calls.fact).toHaveBeenCalledTimes(1);
  });

  it("a form control in the popup keeps its value and focus, and submits it", async () => {
    addStyle(CSS);
    const submitted = vi.fn();
    render(
      <Popover.Root openChangeAction={() => {}}>
        <Popover.Trigger {...triggerProps}>Open</Popover.Trigger>
        <Popover.Popup {...popupProps} aria-label="Popup">
          <form
            action={(data) => {
              submitted(data.get("name"));
            }}
          >
            <input data-testid="name" name="name" aria-label="Name" />
            <button {...itemProps}>Save</button>
          </form>
        </Popover.Popup>
      </Popover.Root>,
    );
    await openAndRest();
    const name = byId("name") as HTMLInputElement;
    name.focus();
    document.execCommand("insertText", false, "Ada");
    document.startViewTransition(() => {});
    await animating();
    await mouse.click(...ITEM);
    await finish();
    expect(name.value).toBe("Ada");
    expect(document.activeElement).toBe(name);
    expect(submitted).not.toHaveBeenCalled();
    await mouse.click(...ITEM);
    await vi.waitFor(() => expect(submitted).toHaveBeenCalledWith("Ada"));
  });
});

// What the docs recommended before #333. It stays in apps that copied it.
describe("with only `::view-transition { pointer-events: none }`: the press falls through", () => {
  const ONE_RULE = "::view-transition { pointer-events: none; }";

  it.each(opensByClick)("%s: stays open, what is behind is not pressed", async (part) => {
    const calls = setup(part, ONE_RULE);
    const pressed = vi.fn();
    const behind = screen.getByText("Behind");
    for (const type of ["pointerdown", "mousedown"]) behind.addEventListener(type, pressed);
    byId("trigger").click();
    await animating();
    const focused = document.activeElement;
    await mouse.click(...ITEM);
    await finish();
    expect(pressed).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(focused);
    await expectSaved(part, calls);
  });

  it("the middle button", async () => {
    const calls = setup("Popover", ONE_RULE);
    byId("trigger").click();
    await animating();
    await mouse.click(...ITEM, "middle");
    await finish();
    expect(isOpen()).toBe(true);
    expect(calls.fact).not.toHaveBeenCalled();
  });

  it.runIf(browserName === "chromium")("a tap reaches the item, not what is behind", async () => {
    onCleanup(() => void touch.releaseHeld());
    const calls = setup("Popover", ONE_RULE);
    byId("trigger").click();
    await animating();
    await touch.start(...ITEM);
    await touch.end();
    await vi.waitFor(() => expect(calls.item).toHaveBeenCalledTimes(1));
    await finish();
    expect(isOpen()).toBe(true);
    expect(calls.behind).not.toHaveBeenCalled();
  });

  /** Something of the page over the popup, in the top layer. */
  function putOnTop() {
    const clicked = vi.fn();
    const toast = document.createElement("button");
    toast.popover = "manual";
    toast.style.cssText =
      "position: fixed; inset: 170px auto auto 150px; margin: 0; width: 100px; height: 50px";
    toast.addEventListener("click", clicked);
    document.body.append(toast);
    onCleanup(() => toast.remove());
    toast.showPopover();
    return clicked;
  }

  it("something above the popup gets its click while the popup animates", async () => {
    const calls = setup("Dialog", ONE_RULE);
    byId("trigger").click();
    await animating();
    const clicked = putOnTop();
    await mouse.click(...ITEM);
    expect(clicked).toHaveBeenCalledTimes(1);
    expect(calls.item).not.toHaveBeenCalled();
  });

  it("something above a popup at rest gets its click, and the transition goes on", async () => {
    setup("Popover", ONE_RULE);
    await openAndRest();
    const clicked = putOnTop();
    bump();
    await animating();
    const skip = vi.spyOn(document.activeViewTransition!, "skipTransition");
    await mouse.click(...ITEM);
    expect(clicked).toHaveBeenCalledTimes(1);
    expect(skip).not.toHaveBeenCalled();
  });

  it("a submenu over its menu: the menu's item behind it is not picked", async () => {
    addStyle(CSS + ONE_RULE);
    const [below, item] = [vi.fn(), vi.fn()];
    render(
      <Menu.Root>
        <Menu.Trigger {...triggerProps}>Open</Menu.Trigger>
        <Menu.Popup {...popupProps}>
          <Menu.Item className="item" action={below}>
            Below
          </Menu.Item>
          <Menu.Root>
            <Menu.SubmenuTrigger data-testid="sub">More</Menu.SubmenuTrigger>
            <Menu.Popup {...popupProps} data-testid="inner">
              <Menu.Item {...itemProps} action={item}>
                Item
              </Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        </Menu.Popup>
      </Menu.Root>,
    );
    byId("trigger").click();
    await vi.waitFor(() => expect(isOpen()).toBe(true));
    await finish();
    byId("sub").click();
    await animating();
    await mouse.click(...ITEM);
    await finish();
    expect([isOpen(), isOpen("inner")]).toEqual([true, true]);
    expect(below).not.toHaveBeenCalled();
    await mouse.click(...ITEM);
    await vi.waitFor(() => expect(item).toHaveBeenCalledTimes(1));
  });
});

describe("which popup the press is on", () => {
  const inner = { ...popupProps, "data-testid": "inner", className: "popup inner" };

  it("a submenu over its menu: both stay open", async () => {
    addStyle(CSS);
    const item = vi.fn();
    render(
      <Menu.Root>
        <Menu.Trigger {...triggerProps}>Open</Menu.Trigger>
        <Menu.Popup {...popupProps}>
          <Menu.Root>
            <Menu.SubmenuTrigger data-testid="sub">More</Menu.SubmenuTrigger>
            <Menu.Popup {...inner}>
              <Menu.Item {...itemProps} action={item}>
                Item
              </Menu.Item>
            </Menu.Popup>
          </Menu.Root>
        </Menu.Popup>
      </Menu.Root>,
    );
    byId("trigger").click();
    await vi.waitFor(() => expect(isOpen()).toBe(true));
    await finish();
    byId("sub").click();
    await vi.waitFor(() => expect(isOpen("inner")).toBe(true));
    await finish();
    document.startViewTransition(() => {});
    await animating();
    await mouse.click(...ITEM);
    await finish();
    expect([isOpen(), isOpen("inner")]).toEqual([true, true]);
    await mouse.click(...ITEM);
    await vi.waitFor(() => expect(item).toHaveBeenCalledTimes(1));
  });

  it.each([true, false])(
    "a Popover from inside a Dialog (modal: %s) that sticks out of it: neither closes",
    async (modal) => {
      addStyle(`${CSS} .outer { position: fixed; inset: 60px auto auto 20px; margin: 0;
        width: 110px; height: 100px; padding: 0; border: 0; }`);
      const facts = vi.fn();
      render(
        <Dialog.Root modal={modal} defaultOpen openChangeAction={byKind(undefined, facts)}>
          <Dialog.Popup data-testid="outer" className="outer" aria-label="Outer" lightDismiss>
            <Popover.Root openChangeAction={byKind(undefined, facts)}>
              <Popover.Trigger data-testid="trigger">Open</Popover.Trigger>
              <Popover.Popup {...popupProps} aria-label="Popup">
                {itemButton(() => {})}
              </Popover.Popup>
            </Popover.Root>
          </Dialog.Popup>
        </Dialog.Root>,
      );
      await vi.waitFor(() => expect(isOpen("outer")).toBe(true));
      for (const button of ["left", "middle"] as const) {
        byId("trigger").click();
        await animating();
        await mouse.click(...ITEM, button);
        await finish();
        expect([isOpen(), isOpen("outer")]).toEqual([true, true]);
        expect(facts).not.toHaveBeenCalled();
        byId("trigger").click();
        await vi.waitFor(() => expect(isOpen()).toBe(false));
        await finish();
      }
    },
  );

  it.each(browserName === "chromium" ? ["mouse", "touch"] : ["mouse"])(
    "a Popover in a modal Drawer: a drag from it does not swipe the Drawer (%s)",
    async (pointer) => {
      onCleanup(() => void touch.releaseHeld());
      addStyle(`${CSS} .drawer { position: fixed; inset: 0 auto 0 0; margin: 0; width: 350px;
      height: 100%; max-height: none; padding: 0; border: 0; transition: none; }`);
      const facts = vi.fn();
      render(
        <Drawer.Root defaultOpen openChangeAction={facts}>
          <Drawer.Popup
            data-testid="outer"
            className="drawer"
            aria-label="Drawer"
            side="left"
            swipeDismiss
          >
            <Popover.Root openChangeAction={byKind(undefined, facts)}>
              <Popover.Trigger {...triggerProps}>Open</Popover.Trigger>
              <Popover.Popup {...popupProps} aria-label="Popup">
                {itemButton(() => {})}
              </Popover.Popup>
            </Popover.Root>
          </Drawer.Popup>
        </Drawer.Root>,
      );
      await vi.waitFor(() => expect(isOpen("outer")).toBe(true));
      await finish();
      byId("trigger").click();
      await animating();
      if (pointer === "touch") {
        await touch.start(...ITEM);
        for (const x of [150, 100, 50, 5]) await touch.move(x, ITEM[1]);
        await touch.end();
      } else {
        await mouse.down(...ITEM);
        await mouse.up(5, ITEM[1], "left", 10);
      }
      await finish();
      expect([isOpen(), isOpen("outer")]).toEqual([true, true]);
      expect(facts).not.toHaveBeenCalled();
    },
  );

  it("two popups that overlap: the press counts for the one on top", async () => {
    addStyle(CSS);
    const top = vi.fn();
    render(
      <>
        <Dialog.Root defaultOpen modal={false}>
          <Dialog.Popup {...popupProps} aria-label="Below" lightDismiss>
            Below
          </Dialog.Popup>
        </Dialog.Root>
        <Popover.Root openChangeAction={() => {}}>
          <Popover.Trigger {...triggerProps}>Open</Popover.Trigger>
          <Popover.Popup {...inner} aria-label="Top">
            {itemButton(top)}
          </Popover.Popup>
        </Popover.Root>
      </>,
    );
    await vi.waitFor(() => expect(isOpen()).toBe(true));
    byId("trigger").click();
    await animating();
    // The Dialog's own light dismiss: the popover is not in it, so this is a press outside.
    await mouse.click(...ITEM);
    await finish();
    expect([isOpen(), isOpen("inner")]).toEqual([false, true]);
    await mouse.click(...ITEM);
    await vi.waitFor(() => expect(top).toHaveBeenCalledTimes(1));
  });

  it("a scaled popup: its painted box counts", async () => {
    const calls = setup("Popover", ".popup { transform: scale(0.5); transform-origin: 0 0; }");
    byId("trigger").click();
    await document.activeViewTransition?.ready;
    await vi.waitFor(() => expect(isOpen()).toBe(true));
    await sleep(100);
    // The item, at half the size.
    await mouse.click(150, 157);
    await finish();
    expect(isOpen()).toBe(true);
    // Inside the layout box only.
    document.startViewTransition(() => {});
    await vi.waitFor(() => expect(document.activeViewTransition).toBeTruthy());
    await document.activeViewTransition!.ready;
    await sleep(50);
    await mouse.click(280, 250);
    await finish();
    expect(isOpen()).toBe(false);
    expect(calls.fact).toHaveBeenCalledTimes(1);
  });

  it("the cut-off corner of a rounded popup is outside", async () => {
    const calls = setup("Popover", ".popup { border-radius: 75px; }");
    byId("trigger").click();
    await animating();
    await mouse.click(103, 123);
    await finish();
    expect(isOpen()).toBe(false);
    expect(calls.fact).toHaveBeenCalledTimes(1);
  });

  it.each(["open", "closed"] as const)("in a shadow root (%s)", async (mode) => {
    const host = document.createElement("div");
    document.body.append(host);
    onCleanup(() => host.remove());
    const shadow = host.attachShadow({ mode });
    const style = document.createElement("style");
    style.textContent = CSS;
    const container = document.createElement("div");
    shadow.append(style, container);
    addStyle(CSS);
    const calls = { fact: vi.fn(), item: vi.fn(), behind: vi.fn() };
    render(<>{parts.Popover(calls)}</>, { container });
    const inShadow = (id: string) => shadow.querySelector<HTMLElement>(`[data-testid=${id}]`)!;
    inShadow("trigger").click();
    await vi.waitFor(() => expect(inShadow("popup").matches(":popover-open")).toBe(true));
    await finish();
    for (const button of ["left", "middle"] as const) {
      const transition = document.startViewTransition(() => {});
      await transition.ready;
      await sleep(50);
      await mouse.click(...ITEM, button);
      await transition.finished;
      expect(inShadow("popup").matches(":popover-open")).toBe(true);
    }
    expect(calls.fact).not.toHaveBeenCalled();
    await mouse.click(...ITEM);
    await vi.waitFor(() => expect(calls.item).toHaveBeenCalledTimes(1));
  });
});

it("without `document.activeViewTransition` nothing changes: the press closes the popup", async () => {
  const calls = setup("Popover");
  byId("trigger").click();
  await animating();
  const running = document.activeViewTransition!;
  Object.defineProperty(document, "activeViewTransition", { configurable: true, value: undefined });
  try {
    await mouse.click(...ITEM);
    await vi.waitFor(() => expect(calls.fact).toHaveBeenCalledTimes(1));
    expect(isOpen()).toBe(false);
  } finally {
    delete (document as { activeViewTransition?: unknown }).activeViewTransition;
  }
  running.skipTransition();
  await finish();
});
