// A library dialog hides the popover parts before its show (conventions 3.9.2.4, #311): every
// `showModal()` / `show()` the library calls is preceded by a plain `hidePopover()` on each
// library popover part shown as `auto` or `hint` that is not around the dialog, so each part
// reports its dismissal in every engine (WebKit's own hide inside the show fires no event). Rows
// H1 to H11 of the changelog entry "2026-12-12, #311"; R6 is in
// internal/overlay/fact-order.browser.test.tsx. No engine branch except H8 and H9, the gap left
// to the platform (a dialog the library does not show, or a walk stopped by a foreign popover).
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { addStyle, onCleanup, quietPeriod, settle, sleep } from "../__tests__/browser-helpers.js";
import { user } from "../__tests__/browser-user.js";
import { dialogShowFiresPopoverEvents, supportsPopoverHint } from "../__tests__/engine.js";
import { AlertDialog } from "../alert-dialog/index.js";
import { Combobox } from "../combobox/index.js";
import { Drawer } from "../drawer/index.js";
import { HoverCard } from "../hover-card/index.js";
import { Menu } from "../menu/index.js";
import { NavigationMenu } from "../navigation-menu/index.js";
import { Popover } from "../popover/index.js";
import { createToastManager, Toast } from "../toast/index.js";
import type { ToastViewportState } from "../toast/index.js";
import { Dialog } from "./index.js";
import { byKind } from "../__tests__/by-kind.js";

const byId = (id: string) => screen.getByTestId(id);
const shown = (id: string) => {
  const element = byId(id);
  return element.hasAttribute("popover")
    ? element.matches(":popover-open")
    : (element as HTMLDialogElement).open;
};
const dialogOpen = () =>
  (document.querySelector('[data-testid="dialog"]') as HTMLDialogElement | null)?.open ?? false;

interface Told {
  readonly name: string;
  readonly open: boolean;
  readonly reason: string;
  readonly event: Event | undefined;
  /** Whether the Dialog was open when the handler ran. */
  readonly dialogOpen: boolean;
}

type Handler = (
  open: boolean,
  details: { readonly reason: string; readonly event?: Event | undefined },
) => void;

/** One shared log of what each part was told, in order. */
function tellLog() {
  const told: Told[] = [];
  const handler =
    (name: string): Handler =>
    (open, details) => {
      told.push({
        name,
        open,
        reason: details.reason,
        event: details.event,
        dialogOpen: dialogOpen(),
      });
    };
  return { told, handler };
}

const isClosingBeforeToggle = (event: Event | undefined) =>
  event?.type === "beforetoggle" && (event as ToggleEvent).newState === "closed";

beforeEach(() => {
  addStyle(`
    [popover] { margin: 0; padding: 8px; border: 1px solid; }
    dialog { margin: 80px auto auto; padding: 16px; }
  `);
});

/** The Dialog opened from outside any popover, by a timer (a server event, a timeout). */
function useTimerDialog() {
  const [open, setOpen] = useState(false);
  const dialog = (modal: boolean, content: ReactNode = null) => (
    <Dialog.Root
      open={open}

      openChangeAction={byKind((next) => setOpen(next), setOpen)}
      modal={modal}
    >
      <Dialog.Popup data-testid="dialog" aria-label="Notice">
        {content}
        <Dialog.Close data-testid="dialog-close">OK</Dialog.Close>
      </Dialog.Popup>
    </Dialog.Root>
  );
  return { dialog, open: () => setTimeout(() => setOpen(true), 0) };
}

let openDialogLater: () => void = () => {};

async function openFromTimer(): Promise<void> {
  await act(async () => {
    openDialogLater();
    await sleep(0);
  });
  await settle(() => expect(dialogOpen()).toBe(true));
}

/** H1, H2: the popover parts a Dialog opened from outside hides. */
const parts: readonly {
  readonly name: string;
  readonly render: (onFact: Handler) => ReactNode;
  /** Opens the part with real input (`null`: open at mount). */
  readonly open: (() => Promise<void>) | null;
}[] = [
  {
    name: "Popover",
    render: (onFact) => (
      <Popover.Root openChangeAction={byKind(undefined, onFact)}>
        <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
        <Popover.Popup data-testid="popup" aria-label="Filters">
          filters
        </Popover.Popup>
      </Popover.Root>
    ),
    open: () => user.click(byId("trigger")),
  },
  {
    name: "Menu",
    render: (onFact) => (
      <Menu.Root openChangeAction={byKind(undefined, onFact)}>
        <Menu.Trigger data-testid="trigger">Actions</Menu.Trigger>
        <Menu.Popup data-testid="popup">
          <Menu.Item>Rename</Menu.Item>
        </Menu.Popup>
      </Menu.Root>
    ),
    open: () => user.click(byId("trigger")),
  },
  {
    name: "Combobox",
    render: (onFact) => (
      <Combobox.Root defaultOpen openChangeAction={byKind(undefined, onFact)}>
        <Combobox.Label>Country</Combobox.Label>
        <Combobox.Input data-testid="trigger" />
        <Combobox.Popup data-testid="popup">
          <Combobox.List>
            <Combobox.Option value="fr">France</Combobox.Option>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Root>
    ),
    open: null,
  },
  {
    name: "NavigationMenu panel",
    render: (onFact) => (
      <NavigationMenu.Root aria-label="Main">
        <NavigationMenu.List>
          <NavigationMenu.Item openChangeAction={byKind(undefined, onFact)}>
            <NavigationMenu.Trigger data-testid="trigger">Products</NavigationMenu.Trigger>
            <NavigationMenu.Popup data-testid="popup">
              <NavigationMenu.Link href="#a">Analytics</NavigationMenu.Link>
            </NavigationMenu.Popup>
          </NavigationMenu.Item>
        </NavigationMenu.List>
      </NavigationMenu.Root>
    ),
    open: () => user.click(byId("trigger")),
  },
];

describe("a library Dialog opened from outside hides the open popover parts first (H1, H2)", () => {
  for (const part of parts) {
    for (const modal of [true, false]) {
      it(`${part.name}, ${modal ? "modal" : "non-modal"} Dialog: told once before the Dialog is open, hidden, the Trigger follows`, async () => {
        const { told, handler } = tellLog();
        function App() {
          const timer = useTimerDialog();
          openDialogLater = timer.open;
          return (
            <>
              {part.render(handler(part.name))}
              {timer.dialog(modal)}
            </>
          );
        }
        render(<App />);
        if (part.open !== null) await part.open();
        await settle(() => expect(shown("popup")).toBe(true));
        expect(byId("trigger")).toHaveAttribute("data-open");
        told.length = 0;
        await openFromTimer();
        await settle(() => expect(byId("trigger")).not.toHaveAttribute("data-open"));
        expect(shown("popup")).toBe(false);
        await quietPeriod(100, "a second fact");
        expect(told).toHaveLength(1);
        const [fact] = told;
        expect(fact).toMatchObject({ open: false, reason: "dismiss", dialogOpen: false });
        expect(isClosingBeforeToggle(fact?.event)).toBe(true);
        // Closed in state: one press on the Trigger opens it again.
        await user.click(byId("dialog-close"));
        await settle(() => expect(dialogOpen()).toBe(false));
        if (part.name === "Combobox") return;
        await user.click(byId("trigger"));
        await settle(() => expect(shown("popup")).toBe(true));
        expect(byId("trigger")).toHaveAttribute("data-open");
      });
    }
  }
});

describe("focus inside a part the Dialog hides (H3)", () => {
  for (const modal of [true, false]) {
    it(`${modal ? "modal" : "non-modal"}: the Dialog's close returns focus to the Popover's Trigger`, async () => {
      function App() {
        const timer = useTimerDialog();
        openDialogLater = timer.open;
        return (
          <>
            <Popover.Root>
              <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
              <Popover.Popup data-testid="popup" aria-label="Filters">
                <button type="button" data-testid="inside">
                  Apply
                </button>
              </Popover.Popup>
            </Popover.Root>
            {timer.dialog(modal)}
          </>
        );
      }
      render(<App />);
      await user.click(byId("trigger"));
      await settle(() => expect(shown("popup")).toBe(true));
      act(() => byId("inside").focus());
      expect(byId("inside")).toHaveFocus();
      await openFromTimer();
      expect(shown("popup")).toBe(false);
      await user.click(byId("dialog-close"));
      await settle(() => expect(dialogOpen()).toBe(false));
      expect(byId("trigger")).toHaveFocus();
    });
  }
});

describe("what is around the dialog stays (H4, H5, H6)", () => {
  for (const modal of [true, false]) {
    it(`H4: a ${modal ? "modal" : "non-modal"} Dialog in a Popover's content, opened by its Trigger there: the Popover stays shown, told nothing`, async () => {
      const { told, handler } = tellLog();
      render(
        <Popover.Root openChangeAction={byKind(undefined, handler("Popover"))}>
          <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
          <Popover.Popup data-testid="popup" aria-label="Filters">
            <Dialog.Root defaultOpen={false} modal={modal}>
              <Dialog.Trigger data-testid="dialog-trigger">Details</Dialog.Trigger>
              <Dialog.Popup data-testid="dialog" aria-label="Details">
                <Dialog.Close data-testid="dialog-close">OK</Dialog.Close>
              </Dialog.Popup>
            </Dialog.Root>
          </Popover.Popup>
        </Popover.Root>,
      );
      await user.click(byId("trigger"));
      await settle(() => expect(shown("popup")).toBe(true));
      told.length = 0;
      await user.click(byId("dialog-trigger"));
      await settle(() => expect(dialogOpen()).toBe(true));
      await quietPeriod(100, "a hide of the Popover");
      expect(shown("popup")).toBe(true);
      expect(byId("trigger")).toHaveAttribute("data-open");
      expect(told).toEqual([]);
    });
  }

  it("H5: a Dialog in Popover B, nested in A by its source only: neither is hidden or told", async () => {
    const { told, handler } = tellLog();
    render(
      <Popover.Root openChangeAction={byKind(undefined, handler("A"))}>
        <Popover.Trigger data-testid="a-trigger">Tools</Popover.Trigger>
        <Popover.Popup data-testid="a" aria-label="Tools">
          <Popover.Root openChangeAction={byKind(undefined, handler("B"))}>
            <Popover.Trigger data-testid="b-trigger">More</Popover.Trigger>
            {/* B's Popup outside A's popup element: the platform nests it by its `source`. */}
            {createPortal(
              <Popover.Popup data-testid="b" aria-label="More">
                <Dialog.Root defaultOpen={false}>
                  <Dialog.Trigger data-testid="dialog-trigger">Details</Dialog.Trigger>
                  <Dialog.Popup data-testid="dialog" aria-label="Details">
                    <Dialog.Close>OK</Dialog.Close>
                  </Dialog.Popup>
                </Dialog.Root>
              </Popover.Popup>,
              document.body,
            )}
          </Popover.Root>
        </Popover.Popup>
      </Popover.Root>,
    );
    await user.click(byId("a-trigger"));
    await settle(() => expect(shown("a")).toBe(true));
    await user.click(byId("b-trigger"));
    await settle(() => expect(shown("b")).toBe(true));
    expect(byId("a").contains(byId("b"))).toBe(false);
    expect(shown("a")).toBe(true);
    told.length = 0;
    await user.click(byId("dialog-trigger"));
    await settle(() => expect(dialogOpen()).toBe(true));
    await quietPeriod(100, "a hide of A or B");
    expect(shown("a")).toBe(true);
    expect(shown("b")).toBe(true);
    expect(told).toEqual([]);
  });

  it("H6: a Combobox listbox open in a Popover next to a Dialog that opens: the listbox told once and hidden, the Popover untouched", async () => {
    const { told, handler } = tellLog();
    function App() {
      const timer = useTimerDialog();
      openDialogLater = timer.open;
      return (
        <Popover.Root openChangeAction={byKind(undefined, handler("Popover"))}>
          <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
          <Popover.Popup data-testid="popup" aria-label="Filters">
            <Combobox.Root defaultOpen openChangeAction={byKind(undefined, handler("Combobox"))}>
              <Combobox.Label>Country</Combobox.Label>
              <Combobox.Input data-testid="input" />
              <Combobox.Popup data-testid="listbox">
                <Combobox.List>
                  <Combobox.Option value="fr">France</Combobox.Option>
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Root>
            {timer.dialog(true)}
          </Popover.Popup>
        </Popover.Root>
      );
    }
    render(<App />);
    await user.click(byId("trigger"));
    await settle(() => expect(shown("listbox")).toBe(true));
    told.length = 0;
    await openFromTimer();
    await settle(() => expect(byId("input")).not.toHaveAttribute("data-open"));
    expect(shown("listbox")).toBe(false);
    await quietPeriod(100, "a hide of the Popover");
    expect(shown("popup")).toBe(true);
    expect(byId("trigger")).toHaveAttribute("data-open");
    expect(told.map(({ name, open, reason }) => [name, open, reason])).toEqual([
      ["Combobox", false, "dismiss"],
    ]);
  });
});

it("H7: a Menu with an open submenu, a Dialog opened from outside: the submenu told before the menu, each once", async () => {
  const { told, handler } = tellLog();
  function App() {
    const timer = useTimerDialog();
    openDialogLater = timer.open;
    return (
      <>
        <Menu.Root defaultOpen openChangeAction={byKind(undefined, handler("Menu"))}>
          <Menu.Trigger data-testid="trigger">Actions</Menu.Trigger>
          <Menu.Popup data-testid="menu">
            <Menu.Item>Rename</Menu.Item>
            <Menu.Root defaultOpen openChangeAction={byKind(undefined, handler("submenu"))}>
              <Menu.SubmenuTrigger>Move to</Menu.SubmenuTrigger>
              <Menu.Popup data-testid="sub">
                <Menu.Item>Inbox</Menu.Item>
              </Menu.Popup>
            </Menu.Root>
          </Menu.Popup>
        </Menu.Root>
        {timer.dialog(true)}
      </>
    );
  }
  render(<App />);
  await settle(() => expect(shown("sub")).toBe(true));
  await openFromTimer();
  await settle(() => expect(byId("trigger")).not.toHaveAttribute("data-open"));
  expect(shown("menu")).toBe(false);
  // Hidden, or unmounted with the menu's content.
  expect(screen.queryByTestId("sub")?.matches(":popover-open") ?? false).toBe(false);
  await quietPeriod(100, "a second fact");
  expect(
    told.map(({ name, open, reason, dialogOpen }) => [name, open, reason, dialogOpen]),
  ).toEqual([
    ["submenu", false, "dismiss", false],
    ["Menu", false, "dismiss", false],
  ]);
});

describe("what the library does not hide (H8, H9, H11)", () => {
  it("H8: a consumer's own popover around the Dialog stops the walk: the consumer's popover stays shown, a library Popover around it too", async () => {
    const { told, handler } = tellLog();
    function App() {
      const timer = useTimerDialog();
      openDialogLater = timer.open;
      return (
        <Popover.Root openChangeAction={byKind(undefined, handler("outer"))}>
          <Popover.Trigger data-testid="outer-trigger">Workspace</Popover.Trigger>
          <Popover.Popup data-testid="outer" aria-label="Workspace">
            <div popover="auto" data-testid="consumer">
              <Popover.Root openChangeAction={byKind(undefined, handler("inner"))}>
                <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
                <Popover.Popup data-testid="popup" aria-label="Filters">
                  filters
                </Popover.Popup>
              </Popover.Root>
              {timer.dialog(true)}
            </div>
          </Popover.Popup>
        </Popover.Root>
      );
    }
    render(<App />);
    await user.click(byId("outer-trigger"));
    await settle(() => expect(shown("outer")).toBe(true));
    act(() => byId("consumer").showPopover());
    await user.click(byId("trigger"));
    await settle(() => expect(shown("popup")).toBe(true));
    expect(shown("consumer")).toBe(true);
    told.length = 0;
    await openFromTimer();
    // The platform hides the library Popover (above the consumer's popover).
    expect(shown("popup")).toBe(false);
    await quietPeriod(100, "a hide of the consumer's popover");
    expect(shown("consumer")).toBe(true);
    expect(shown("outer")).toBe(true);
    expect(byId("outer-trigger")).toHaveAttribute("data-open");
    if (dialogShowFiresPopoverEvents) {
      expect(told.map(({ name, open, reason }) => [name, open, reason])).toEqual([
        ["inner", false, "dismiss"],
      ]);
      // Told inside the platform's hide: the dialog is open by then.
      expect(told[0]?.dialogOpen).toBe(true);
      expect(byId("trigger")).not.toHaveAttribute("data-open");
    } else {
      // The gap of conventions 3.9.2.1: hidden by the platform with no event.
      expect(told).toEqual([]);
      expect(byId("trigger")).toHaveAttribute("data-open");
    }
  });

  it("H9: a consumer's <dialog> showModal() over an open library Popover: left to the platform", async () => {
    const { told, handler } = tellLog();
    render(
      <>
        <Popover.Root openChangeAction={byKind(undefined, handler("Popover"))}>
          <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
          <Popover.Popup data-testid="popup" aria-label="Filters">
            filters
          </Popover.Popup>
        </Popover.Root>
        <dialog data-testid="dialog">plain</dialog>
      </>,
    );
    const consumerDialog = byId("dialog") as HTMLDialogElement;
    onCleanup(() => {
      if (consumerDialog.open) consumerDialog.close();
    });
    await user.click(byId("trigger"));
    await settle(() => expect(shown("popup")).toBe(true));
    told.length = 0;
    act(() => consumerDialog.showModal());
    expect(shown("popup")).toBe(false);
    await quietPeriod(100, "a fact");
    if (dialogShowFiresPopoverEvents) {
      expect(told.map(({ name, open, reason }) => [name, open, reason])).toEqual([
        ["Popover", false, "dismiss"],
      ]);
      expect(byId("trigger")).not.toHaveAttribute("data-open");
    } else {
      // Pinned so that the row turns when WebKit fires the events.
      expect(told).toEqual([]);
      expect(byId("trigger")).toHaveAttribute("data-open");
    }
  });

  it("H11: a default HoverCard (manual) and a toast shown, a Dialog opened: both stay shown, nothing told", async () => {
    const { told, handler } = tellLog();
    const manager = createToastManager();
    function App() {
      const timer = useTimerDialog();
      openDialogLater = timer.open;
      return (
        <>
          <HoverCard.Root defaultOpen openChangeAction={byKind(undefined, handler("HoverCard"))}>
            <HoverCard.Trigger data-testid="card-trigger" href="#profile">
              Profile
            </HoverCard.Trigger>
            <HoverCard.Popup data-testid="card">Card</HoverCard.Popup>
          </HoverCard.Root>
          <Toast.Viewport manager={manager} data-testid="region">
            {({ toasts }: ToastViewportState) =>
              toasts.map((t) => (
                <Toast.Root key={t.id} toast={t} data-testid="toast">
                  <Toast.Title />
                </Toast.Root>
              ))
            }
          </Toast.Viewport>
          {timer.dialog(true)}
        </>
      );
    }
    render(<App />);
    await act(async () => {
      manager({ title: "Saved", duration: null });
      await sleep(0);
    });
    await settle(() => {
      expect(shown("card")).toBe(true);
      expect(shown("region")).toBe(true);
    });
    expect(byId("card").popover).toBe("manual");
    told.length = 0;
    await openFromTimer();
    await quietPeriod(100, "a hide of the card or the region");
    expect(shown("card")).toBe(true);
    expect(shown("region")).toBe(true);
    expect(byId("toast")).toBeInTheDocument();
    expect(told).toEqual([]);
  });
});

it("H10: a JS-free non-modal Dialog's Trigger pressed while a JS-free Popover is open: the Popover's Trigger loses data-open", async () => {
  render(
    <>
      <Popover.Root>
        <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
        <Popover.Popup data-testid="popup" aria-label="Filters">
          filters
        </Popover.Popup>
      </Popover.Root>
      <Dialog.Root modal={false}>
        <Dialog.Trigger data-testid="dialog-trigger">Details</Dialog.Trigger>
        <Dialog.Popup data-testid="dialog" aria-label="Details">
          <Dialog.Close>OK</Dialog.Close>
        </Dialog.Popup>
      </Dialog.Root>
    </>,
  );
  await user.click(byId("trigger"));
  await settle(() => expect(shown("popup")).toBe(true));
  expect(byId("trigger")).toHaveAttribute("data-open");
  // Whether the dialog was open at the Popover's closing `beforetoggle`: the library's hide runs
  // before `show()` (every engine); the platform's own, inside it (Chromium, Firefox).
  const dialogOpenAtHide: boolean[] = [];
  const onBeforeToggle = (event: Event) => {
    if ((event as ToggleEvent).newState === "closed") dialogOpenAtHide.push(dialogOpen());
  };
  const popup = byId("popup");
  popup.addEventListener("beforetoggle", onBeforeToggle);
  onCleanup(() => popup.removeEventListener("beforetoggle", onBeforeToggle));
  // By keyboard: a pointer press outside would light-dismiss the Popover first.
  act(() => byId("dialog-trigger").focus());
  expect(shown("popup")).toBe(true);
  await user.keyboard("{Enter}");
  await settle(() => expect(dialogOpen()).toBe(true));
  expect(shown("popup")).toBe(false);
  await settle(() => expect(byId("trigger")).not.toHaveAttribute("data-open"));
  expect(dialogOpenAtHide).toEqual([false]);
});

describe("the other library dialogs (H1 for AlertDialog and Drawer)", () => {
  const dialogs: readonly {
    readonly name: string;
    readonly render: (open: boolean, setOpen: (open: boolean) => void) => ReactNode;
  }[] = [
    {
      name: "AlertDialog",
      render: (open, setOpen) => (
        <AlertDialog.Root open={open} openChangeAction={setOpen}>
          <AlertDialog.Popup data-testid="dialog">
            <AlertDialog.Title>Discard?</AlertDialog.Title>
            <AlertDialog.Description>The draft is lost.</AlertDialog.Description>
            <AlertDialog.Cancel data-testid="dialog-close">Cancel</AlertDialog.Cancel>
          </AlertDialog.Popup>
        </AlertDialog.Root>
      ),
    },
    {
      name: "Drawer",
      render: (open, setOpen) => (
        <Drawer.Root open={open} openChangeAction={setOpen}>
          <Drawer.Popup data-testid="dialog">
            <Drawer.Title>Filters</Drawer.Title>
            <Drawer.Close data-testid="dialog-close">Done</Drawer.Close>
          </Drawer.Popup>
        </Drawer.Root>
      ),
    },
  ];
  for (const dialog of dialogs) {
    it(`${dialog.name} opened from outside: an open Popover told once before it is open, hidden, its Trigger follows`, async () => {
      const { told, handler } = tellLog();
      function App() {
        const [open, setOpen] = useState(false);
        openDialogLater = () => setTimeout(() => setOpen(true), 0);
        return (
          <>
            <Popover.Root openChangeAction={byKind(undefined, handler("Popover"))}>
              <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
              <Popover.Popup data-testid="popup" aria-label="Filters">
                filters
              </Popover.Popup>
            </Popover.Root>
            {dialog.render(open, setOpen)}
          </>
        );
      }
      render(<App />);
      await user.click(byId("trigger"));
      await settle(() => expect(shown("popup")).toBe(true));
      told.length = 0;
      await openFromTimer();
      await settle(() => expect(byId("trigger")).not.toHaveAttribute("data-open"));
      expect(shown("popup")).toBe(false);
      await quietPeriod(100, "a second fact");
      expect(told).toHaveLength(1);
      expect(told[0]).toMatchObject({ open: false, reason: "dismiss", dialogOpen: false });
      expect(isClosingBeforeToggle(told[0]?.event)).toBe(true);
    });
  }
});

it("a HoverCard with experimental_hint open, a Dialog opened: hidden and told first where `hint` exists, left shown where it reads `manual`", async () => {
  const { told, handler } = tellLog();
  function App() {
    const timer = useTimerDialog();
    openDialogLater = timer.open;
    return (
      <>
        <HoverCard.Root defaultOpen openChangeAction={byKind(undefined, handler("HoverCard"))}>
          <HoverCard.Trigger data-testid="trigger" href="#profile">
            Profile
          </HoverCard.Trigger>
          <HoverCard.Popup data-testid="card" experimental_hint>
            Card
          </HoverCard.Popup>
        </HoverCard.Root>
        {timer.dialog(true)}
      </>
    );
  }
  render(<App />);
  await settle(() => expect(shown("card")).toBe(true));
  told.length = 0;
  await openFromTimer();
  await quietPeriod(100, "a second fact");
  if (supportsPopoverHint) {
    expect(shown("card")).toBe(false);
    expect(
      told.map(({ name, open, reason, dialogOpen }) => [name, open, reason, dialogOpen]),
    ).toEqual([["HoverCard", false, "dismiss", false]]);
  } else {
    // Safari 27.0: `hint` is `manual`, which a dialog never hides.
    expect(shown("card")).toBe(true);
    expect(told).toEqual([]);
  }
});

/** A host whose open shadow root renders `children` (a portal into the shadow tree). */
function ShadowHost({ children }: { readonly children: ReactNode }) {
  const [root, setRoot] = useState<ShadowRoot | null>(null);
  return (
    <div
      data-testid="host"
      ref={(element) => {
        if (element !== null && root === null) {
          setRoot(element.shadowRoot ?? element.attachShadow({ mode: "open" }));
        }
      }}
    >
      {root !== null && createPortal(children, root)}
    </div>
  );
}

it("a Dialog rendered into a shadow root inside a Popover's content, opened: the Popover is around it (flat tree), stays shown, told nothing", async () => {
  const { told, handler } = tellLog();
  render(
    <Popover.Root openChangeAction={byKind(undefined, handler("Popover"))}>
      <Popover.Trigger data-testid="trigger">Filters</Popover.Trigger>
      <Popover.Popup data-testid="popup" aria-label="Filters">
        <Dialog.Root defaultOpen={false}>
          <Dialog.Trigger data-testid="dialog-trigger">Details</Dialog.Trigger>
          <ShadowHost>
            <Dialog.Popup aria-label="Details">
              <Dialog.Close>OK</Dialog.Close>
            </Dialog.Popup>
          </ShadowHost>
        </Dialog.Root>
      </Popover.Popup>
    </Popover.Root>,
  );
  await user.click(byId("trigger"));
  await settle(() => expect(shown("popup")).toBe(true));
  const shadowDialog = () => byId("host").shadowRoot?.querySelector("dialog")?.open ?? false;
  told.length = 0;
  await user.click(byId("dialog-trigger"));
  await settle(() => expect(shadowDialog()).toBe(true));
  await quietPeriod(100, "a hide of the Popover");
  expect(shown("popup")).toBe(true);
  expect(byId("trigger")).toHaveAttribute("data-open");
  expect(told).toEqual([]);
});
